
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

def get_connection():
    """Open a connection to the Sprig Microsoft Access database."""

    if not DATABASE_PATH.is_file():
        raise FileNotFoundError(
            f"Database file not found: {DATABASE_PATH}"
        )

    connection_string = (
        r"DRIVER={Microsoft Access Driver (*.mdb, *.accdb)};"
        f"DBQ={DATABASE_PATH};"
    )

    return pyodbc.connect(connection_string, timeout=5)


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

@app.get("/api/database-inspect")
def inspect_database():
    try:
        with get_connection() as conn:
            cursor = conn.cursor()

            tables = cursor.tables(tableType="TABLE").fetchall()

            database_info = {
                "databasePath": str(DATABASE_PATH.resolve()),
                "tables": {}
            }

            for table in tables:
                table_name = table.table_name

                if table_name.startswith("MSys"):
                    continue

                cursor.execute(
                    f"SELECT COUNT(*) FROM [{table_name}]"
                )
                count = cursor.fetchone()[0]

                columns = cursor.columns(
                    table=table_name
                ).fetchall()

                database_info["tables"][table_name] = {
                    "recordCount": count,
                    "columns": [
                        column.column_name
                        for column in columns
                    ]
                }

            return database_info

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Database inspection failed: {exc}"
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

@app.delete("/api/inventory/{item_id}")
def delete_inventory_item(item_id: int):
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM UserInventory WHERE inventoryID = ?", (item_id,))
        conn.commit()
        return {"message": "Ingredient removed from inventory."}



# --------------------------------------------------
# 8. LOAD ALL RECIPES
# --------------------------------------------------

def fetch_recipes(cursor):
    """Retrieve all recipes and their required ingredients."""

    cursor.execute("""
        SELECT
            R.recipeID,
            R.recipeTitle,
            R.prepTime,
            R.difficulty,
            IC.name AS ingredientName,
            RI.requiredQuantity,
            RI.unitOfMeasure
        FROM
            (Recipe AS R
            LEFT JOIN RecipeIngredient AS RI
                ON R.recipeID = RI.recipeID)
            LEFT JOIN IngredientCatalog AS IC
                ON RI.ingredientID = IC.ingredientID
        ORDER BY R.recipeID
    """)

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
                "requiredIngredientDetails": []
            }

        if row[4] is not None:
            recipes[recipe_id]["requiredIngredients"].append(row[4])

            recipes[recipe_id]["requiredIngredientDetails"].append({
                "ingredientName": row[4],
                "requiredQuantity": row[5],
                "unitOfMeasure": row[6]
            })

    return list(recipes.values())


# --------------------------------------------------
# 9. GET ALL RECIPES
# --------------------------------------------------

@app.get("/api/recipes")
def get_all_recipes():
    """Return all recipes and their ingredients."""

    try:
        with get_connection() as conn:
            cursor = conn.cursor()
            recipes = fetch_recipes(cursor)

        return {
            "totalRecipes": len(recipes),
            "recipes": recipes
        }

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve recipes: {exc}"
        ) from exc


# --------------------------------------------------
# 10. MATCH RECIPES TO INVENTORY
# --------------------------------------------------

@app.get("/api/recipes/matches")
def get_recipe_matches():
    """Return all recipes ranked by inventory match percentage."""

    try:
        with get_connection() as conn:
            cursor = conn.cursor()

            inventory = fetch_inventory(cursor)
            available_names = {
                normalize_name(row["ingredientName"])
                for row in inventory
            }

            recipes = fetch_recipes(cursor)

        results = []

        for recipe in recipes:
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
                "requiredIngredients": recipe["requiredIngredients"],
                "requiredIngredientDetails": recipe["requiredIngredientDetails"]
            })

        results.sort(
            key=lambda recipe: (
                -recipe["matchPercentage"],
                recipe["recipeTitle"].casefold()
            )
        )

        return results
    
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not match recipes: {exc}"
        ) from exc


    