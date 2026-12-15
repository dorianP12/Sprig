import os
from pathlib import Path
from typing import List, Optional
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
    version="0.2.0",
)

# Assumes this file is stored at: Sprig/backend/main_pasha.py
# The current repository database path is:
# Sprig/01_Database/database/SprigDatabase.accdb
PROJECT_ROOT = Path(__file__).resolve().parent

DEFAULT_DATABASE_PATH = (
    PROJECT_ROOT
    / "01_Database"
    / "database"
    / "SprigDatabase.accdb"
)

DATABASE_PATH = Path(
    os.environ.get(
        "SPRIG_DB_PATH",
        str(DEFAULT_DATABASE_PATH)
    )
).expanduser()


# --------------------------------------------------
# 2. DATABASE CONNECTION
# --------------------------------------------------

@contextmanager
def get_connection():
    """Open the configured Access database and always close the connection."""

    if not DATABASE_PATH.is_file():
        raise FileNotFoundError(
            f"Database file not found: {DATABASE_PATH}. "
            "Check that the updated SprigDatabase.accdb is in "
            "01_Database/database or set SPRIG_DB_PATH."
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


class RecipeIngredientInput(BaseModel):
    """One ingredient selected from IngredientCatalog for a new recipe."""

    ingredientName: str = Field(min_length=1, max_length=150)
    requiredQuantity: float = Field(gt=0)
    unitOfMeasure: str = Field(min_length=1, max_length=40)


class RecipeCreateInput(BaseModel):
    """JSON body accepted by POST /api/recipes."""

    # The API accepts 'title' and maps it to Access's 'recipeTitle' column.
    title: str = Field(min_length=1, max_length=255)
    prepTime: int = Field(ge=0)
    difficulty: str = Field(min_length=1, max_length=50)

    calories: Optional[float] = Field(default=None, ge=0)
    protein: Optional[float] = Field(default=None, ge=0)
    carbs: Optional[float] = Field(default=None, ge=0)
    fat: Optional[float] = Field(default=None, ge=0)
    instructions: Optional[str] = None

    ingredients: List[RecipeIngredientInput] = Field(default_factory=list)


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


def fetch_recipe_matches(cursor, only_recipe_id: Optional[int] = None):
    """Build match results for all recipes, or for one recipe ID.

    The LEFT JOIN is intentional: it keeps a recipe in the result even if
    it currently has no RecipeIngredient rows. There is no TOP 3 or [:3]
    limit, so the endpoint can return the full recipe catalog.
    """

    inventory = fetch_inventory(cursor)
    available_names = {
        normalize_name(row["ingredientName"])
        for row in inventory
        if row.get("ingredientName")
    }

    recipe_filter = "WHERE R.recipeID = ?" if only_recipe_id is not None else ""
    parameters = (only_recipe_id,) if only_recipe_id is not None else ()

    cursor.execute(
        f"""
        SELECT
            R.recipeID,
            R.recipeTitle,
            R.prepTime,
            R.difficulty,
IC.name AS ingredientName,
            R.instructions,
            RI.requiredQuantity,
            RI.unitOfMeasure
        FROM
            (Recipe AS R
            LEFT JOIN RecipeIngredient AS RI
                ON R.recipeID = RI.recipeID)
            LEFT JOIN IngredientCatalog AS IC
                ON RI.ingredientID = IC.ingredientID
        {recipe_filter}
        ORDER BY R.recipeID, IC.name
        """,
        parameters,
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
                "requiredIngredients": [], "instructions": row[5],
"requiredIngredientDetails": [],
            }

        # With LEFT JOIN, ingredientName is None when a recipe has no
        # ingredient rows. Do not count that as a real ingredient.
        if row[4] is not None:
            recipes[recipe_id]["requiredIngredients"].append(row[4])
            recipes[recipe_id]["requiredIngredientDetails"].append(
    {
        "ingredientName": row[4],
        "requiredQuantity": float(row[6]) if row[6] is not None else 0,
        "unitOfMeasure": row[7] or "",
    }
)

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

        # Keep this response shape consistent for both GET matches and POST
        # recipe creation responses.
        results.append(
            {
                "recipeID": recipe["recipeID"],
                "recipeTitle": recipe["recipeTitle"],
                "prepTime": recipe["prepTime"],
                "difficulty": recipe["difficulty"],
                "matchPercentage": match_percentage,
                "onHand": on_hand,
                "missing": missing,
                "instructions": recipe["instructions"],
"requiredIngredients": recipe["requiredIngredients"],
"requiredIngredientDetails": recipe["requiredIngredientDetails"],
            }
        )

    results.sort(
        key=lambda recipe: (
            -recipe["matchPercentage"],
            (recipe["recipeTitle"] or "").casefold(),
        )
    )

    return results


# --------------------------------------------------
# 5. HEALTH CHECK
# --------------------------------------------------

@app.get("/api/health")
def health_check():
    """Check API/database availability and report recipe count."""

    try:
        with get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT COUNT(*) FROM UserInventory")
            inventory_count = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM Recipe")
            recipe_count = cursor.fetchone()[0]

        return {
            "status": "ok",
            "database": "connected",
            "inventoryCount": inventory_count,
            "recipeCount": recipe_count,
        }

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Database connection failed: {exc}",
        ) from exc


# --------------------------------------------------
# 6. ADD AN INGREDIENT TO INVENTORY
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

            cursor.execute("SELECT @@IDENTITY")
            inventory_id = cursor.fetchone()[0]
            conn.commit()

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
# 8. GET RECIPE MATCHES
# --------------------------------------------------

@app.get("/api/recipes/matches")
def get_recipe_matches():
    """Return every recipe with on-hand/missing ingredients and match %."""

    try:
        with get_connection() as conn:
            cursor = conn.cursor()
            return fetch_recipe_matches(cursor)

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not match recipes: {exc}",
        ) from exc


# --------------------------------------------------
# 9. CREATE A RECIPE AND ITS INGREDIENTS
# --------------------------------------------------

@app.post("/api/recipes", status_code=201)
def create_recipe(recipe: RecipeCreateInput):
    """Create a recipe and all its ingredient links in one transaction.

    Request JSON uses 'title'; the Access column is named 'recipeTitle'.
    Access creates recipeID. Every ingredient must reference an existing
    IngredientCatalog. If any step fails, the whole transaction rolls back.
    """

    title = recipe.title.strip()
    difficulty = recipe.difficulty.strip()

    if not title:
        raise HTTPException(status_code=422, detail="Recipe title is required.")
    if not difficulty:
        raise HTTPException(status_code=422, detail="Recipe difficulty is required.")

    cleaned_ingredients = []
    for ingredient in recipe.ingredients:
        name = ingredient.ingredientName.strip()
        unit = ingredient.unitOfMeasure.strip()
        if not name:
            raise HTTPException(
                status_code=422,
                detail="Each ingredient must have a name.",
            )
        if not unit:
            raise HTTPException(
                status_code=422,
                detail="Each ingredient must have a unit of measure.",
            )
        cleaned_ingredients.append((name, ingredient.requiredQuantity, unit))

    try:
        with get_connection() as conn:
            cursor = conn.cursor()

            try:
                # Resolve ingredient names to catalog IDs, creating any
                # missing catalog entries (category 'Other') so users can
                # create recipes with ingredients Sprig has not seen yet.
                cursor.execute("SELECT ingredientID, name FROM IngredientCatalog")
                catalog = {
                    normalize_name(row[1]): row[0]
                    for row in cursor.fetchall()
                    if row[1]
                }
                resolved_ingredients = []
                for name, quantity, unit in cleaned_ingredients:
                    key = normalize_name(name)
                    if key not in catalog:
                        cursor.execute(
                            "INSERT INTO IngredientCatalog (name, category) VALUES (?, ?)",
                            (name, "Other"),
                        )
                        cursor.execute("SELECT @@IDENTITY")
                        catalog[key] = cursor.fetchone()[0]
                    resolved_ingredients.append((catalog[key], quantity, unit))

                # Insert the parent recipe. The Access field is recipeTitle,
                # although the request JSON property is title.
                cursor.execute(
                    """
                    INSERT INTO Recipe
                        (recipeTitle, prepTime, difficulty, calories,
                         protein, carbs, fat, [instructions])
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        title,
                        recipe.prepTime,
                        difficulty,
                        recipe.calories,
                        recipe.protein,
                        recipe.carbs,
                        recipe.fat,
                        recipe.instructions,
                    ),
                )

                # Read the AutoNumber ID immediately on the same connection.
                cursor.execute("SELECT @@IDENTITY")
                new_recipe_id = cursor.fetchone()[0]

                # Insert one relationship row for each selected ingredient.
                for ingredient_id, quantity, unit in resolved_ingredients:
                    cursor.execute(
                        """
                        INSERT INTO RecipeIngredient
                            (recipeID, ingredientID, requiredQuantity, unitOfMeasure)
                        VALUES (?, ?, ?, ?)
                        """,
                        (new_recipe_id, ingredient_id, quantity, unit),
                    )

                # Build the exact same response shape as GET /api/recipes/matches
                # before committing. If this step fails, the transaction rolls back.
                created_recipes = fetch_recipe_matches(cursor, new_recipe_id)
                if not created_recipes:
                    raise RuntimeError("The recipe was inserted but could not be retrieved.")

                created_recipe = created_recipes[0]
                conn.commit()

            except HTTPException:
                conn.rollback()
                raise
            except Exception:
                conn.rollback()
                raise

        return created_recipe

    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not create recipe: {exc}",
        ) from exc


# --------------------------------------------------
# 10. DELETE AN INVENTORY ITEM
# --------------------------------------------------

@app.delete("/api/inventory/{item_id}")
def delete_inventory_item(item_id: int):
    """Delete one inventory row by its ID."""

    try:
        with get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "DELETE FROM UserInventory WHERE inventoryID = ?",
                (item_id,),
            )

            if cursor.rowcount == 0:
                raise HTTPException(
                    status_code=404,
                    detail="Inventory item not found",
                )

            conn.commit()

            return {
                "message": "Inventory item deleted successfully",
                "item_id": item_id,
            }

    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not delete inventory item: {exc}",
        ) from exc
