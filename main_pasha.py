
import os
from pathlib import Path
from typing import Optional
from contextlib import contextmanager

import pyodbc
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field


# --------------------------------------------------
# 1. APPLICATION CONFIGURATION
# --------------------------------------------------

app = FastAPI(
    title="Sprig API",
    description="Backend API for pantry inventory and recipe matching",
    version="0.1.0",
)

DEFAULT_DATABASE_PATH = Path(__file__).resolve().parent / "SprigDatabase.accdb"

DATABASE_PATH = Path(
    os.environ.get("SPRIG_DB_PATH", str(DEFAULT_DATABASE_PATH))
).expanduser()


# --------------------------------------------------
# 2. DATABASE CONNECTION
# --------------------------------------------------

@contextmanager
def get_connection():
    """Open a database connection and always close it."""

    if not DATABASE_PATH.is_file():
        raise FileNotFoundError(
            f"Database file not found: {DATABASE_PATH}"
        )

    connection_string = (
        r"DRIVER={Microsoft Access Driver (*.mdb, *.accdb)};"
        f"DBQ={DATABASE_PATH};"
    )

    conn = pyodbc.connect(connection_string, timeout=5)

    try:
        yield conn
    finally:
        conn.close()

# --------------------------------------------------
# 3. REQUEST MODELS
# --------------------------------------------------

class IngredientInput(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    quantity: float = Field(default=1.0, gt=0)
    unitOfMeasure: str = Field(default="item", min_length=1, max_length=40)


# --------------------------------------------------
# 4. HELPER FUNCTIONS
# --------------------------------------------------

def normalize_name(name: str) -> str:
    """Normalize names for case-insensitive comparisons."""
    return name.strip().casefold()


def fetch_inventory(cursor):
    """Return inventory rows as dictionaries."""

    cursor.execute(
        """
        SELECT inventoryID, ingredientName, quantity, unitOfMeasure
        FROM UserInventory
        ORDER BY inventoryID
        """
    )

    return [
        {
            "inventoryID": row[0],
            "ingredientName": row[1],
            "quantity": row[2],
            "unitOfMeasure": row[3],
        }
        for row in cursor.fetchall()
    ]


# --------------------------------------------------
# 5. HEALTH CHECK
# --------------------------------------------------

@app.get("/api/health")
def health_check():
    """Check whether the API and database are available."""

    try:
        with get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT COUNT(*) FROM UserInventory")
            count = cursor.fetchone()[0]

        return {
            "status": "ok",
            "database": "connected",
            "inventoryCount": count,
        }

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Database connection failed: {exc}",
        ) from exc


# --------------------------------------------------
# 6. ADD AN INGREDIENT
# --------------------------------------------------

@app.post("/api/test-ingredient")
def add_ingredient(item: IngredientInput):
    """Save an ingredient submitted by the mobile application."""

    ingredient_name = item.name.strip()
    unit = item.unitOfMeasure.strip()

    if not ingredient_name or not unit:
        raise HTTPException(
            status_code=422,
            detail="Ingredient name and unit are required.",
        )

    try:
        with get_connection() as conn:
            cursor = conn.cursor()

            # If this ingredient is already in the pantry (ignoring
            # capitalization), add to its quantity instead of a new row.
            inventory = fetch_inventory(cursor)
            existing = next(
                (
                    row for row in inventory
                    if normalize_name(row["ingredientName"]) == normalize_name(ingredient_name)
                    and normalize_name(row["unitOfMeasure"]) == normalize_name(unit)
                ),
                None,
            )

            if existing is not None:
                cursor.execute(
                    "UPDATE UserInventory SET quantity = quantity + ? WHERE inventoryID = ?",
                    (item.quantity, existing["inventoryID"]),
                )
                conn.commit()

                return {
                    "success": True,
                    "message": "Ingredient already in inventory — quantity updated.",
                    "inventoryID": existing["inventoryID"],
                    "ingredientName": existing["ingredientName"],
                    "quantity": existing["quantity"] + item.quantity,
                    "unitOfMeasure": existing["unitOfMeasure"],
                }

            cursor.execute(
                """
                INSERT INTO UserInventory
                    (ingredientName, quantity, unitOfMeasure)
                VALUES (?, ?, ?)
                """,
                (ingredient_name, item.quantity, unit),
            )

            conn.commit()

            cursor.execute("SELECT @@IDENTITY")
            inventory_id = cursor.fetchone()[0]

        return {
            "success": True,
            "message": "Ingredient saved to inventory.",
            "inventoryID": inventory_id,
            "ingredientName": ingredient_name,
            "quantity": item.quantity,
            "unitOfMeasure": unit,
        }

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not save ingredient: {exc}",
        ) from exc

# --------------------------------------------------
# 7. GET THE USER'S INVENTORY
# --------------------------------------------------

@app.get("/api/inventory")
def get_inventory():
    """Return every saved inventory item."""

    try:
        with get_connection() as conn:
            cursor = conn.cursor()
            inventory = fetch_inventory(cursor)

        return inventory

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve inventory: {exc}",
        ) from exc


# --------------------------------------------------
# 8. MATCH RECIPES TO INVENTORY
# --------------------------------------------------

@app.get("/api/recipes/matches")
def get_recipe_matches():
    """
    Return recipes with their matching ingredients,
    missing ingredients, and match percentages.
    """

    try:
        with get_connection() as conn:
            cursor = conn.cursor()

            # Load the user's current inventory.
            inventory = fetch_inventory(cursor)

            # Match by ingredient name, ignoring capitalization.
            # The supplied demo data uses ingredient names consistently.
            available_names = {
                normalize_name(row["ingredientName"])
                for row in inventory
            }

            # Load recipes and their required ingredients.
            cursor.execute(
                """
                SELECT
                    R.recipeID,
                    R.recipeTitle,
                    R.prepTime,
                    R.difficulty,
                    IC.name AS ingredientName
                FROM
                    (Recipe AS R
                    INNER JOIN RecipeIngredient AS RI
                        ON R.recipeID = RI.recipeID)
                    INNER JOIN IngredientCatalog AS IC
                        ON RI.ingredientID = IC.ingredientID
                ORDER BY R.recipeID, IC.name
                """
            )

            rows = cursor.fetchall()

        recipes = {}

        for row in rows:
            recipe_id = row[0]

            if recipe_id not in recipes:
                recipes[recipe_id] = {
                    "recipeID": recipe_id,
                    "recipeTitle": row[1],
                    "prepTime": row[2],
                    "difficulty": row[3],
                    "requiredIngredients": [],
                }

            recipes[recipe_id]["requiredIngredients"].append(row[4])

        results = []

        for recipe in recipes.values():
            required = recipe["requiredIngredients"]

            on_hand = [
                name for name in required
                if normalize_name(name) in available_names
            ]

            missing = [
                name for name in required
                if normalize_name(name) not in available_names
            ]

            total_required = len(required)

            match_percentage = (
                round(len(on_hand) / total_required * 100)
                if total_required > 0
                else 0
            )

            results.append({
                "recipeID": recipe["recipeID"],
                "recipeTitle": recipe["recipeTitle"],
                "prepTime": recipe["prepTime"],
                "difficulty": recipe["difficulty"],
                "matchPercentage": match_percentage,
                "onHand": on_hand,
                "missing": missing,
            })

        # Show the most promising recipes first.
        results.sort(
            key=lambda recipe: (
                -recipe["matchPercentage"],
                recipe["recipeTitle"].casefold(),
            )
        )

        return results

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not match recipes: {exc}",
        ) from exc
    
@app.delete("/api/inventory/{item_id}")
def delete_inventory_item(item_id: int):
    with get_connection() as conn:
        cursor = conn.cursor()
        try:
            cursor.execute(
                "DELETE FROM UserInventory WHERE inventoryID = ?",
                (item_id,)
            )

            if cursor.rowcount == 0:
                raise HTTPException(
                    status_code=404,
                    detail="Inventory item not found"
                )

            conn.commit()

            return {
                "message": "Inventory item deleted successfully",
                "item_id": item_id
            }
        finally:
            cursor.close()

