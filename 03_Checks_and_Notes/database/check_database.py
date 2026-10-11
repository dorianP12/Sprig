"""Shane Ducusin
10/10/2026
Proof of Concept

This file checks the Access connection, tables, and recipe links on Windows.

Use --write-test to test changes on a temporary copy of the database.
"""

import argparse
import json
from pathlib import Path
import shutil
import struct
import sys
import tempfile

from sprig_database import (
    DRIVER_NAME,
    DatabaseOperationError,
    SprigDatabaseError,
    add_inventory_item,
    connect_database,
    database_path,
    get_ingredients,
    get_inventory,
    get_recipe_ingredients,
    get_recipes,
    inspect_database,
)


LINK_INSERT = (
    "INSERT INTO [RecipeIngredient] "
    "([recipeID], [ingredientID], [requiredQuantity], [unitOfMeasure]) "
    "VALUES (?, ?, ?, ?)"
)


def expect_rejection(path, query, params, label):
    try:
        with connect_database(path) as conn:
            conn.cursor().execute(query, params)
    except DatabaseOperationError:
        print(f"{label}: PASS (database rejected the operation)")
        return
    raise AssertionError(f"{label}: database unexpectedly allowed the operation.")


def check_recipe_relationships(path):
    """Check the recipe links on a copy after confirming an insert works."""
    joined = get_recipe_ingredients(path=path)
    recipes = get_recipes(path)
    ingredients = get_ingredients(path)
    assert joined and recipes and ingredients, "Relationship write check requires starter data."
    existing_pairs = {(r["recipeID"], r["ingredientID"]) for r in joined}
    unused = next(
        ((r["recipeID"], i["ingredientID"]) for r in recipes for i in ingredients
         if (r["recipeID"], i["ingredientID"]) not in existing_pairs),
        None,
    )
    assert unused is not None, "Relationship write check needs an unused recipe/ingredient pair."
    recipe_id, ingredient_id = unused
    with connect_database(path) as conn:
        cursor = conn.cursor()
        cursor.execute(LINK_INSERT, (recipe_id, ingredient_id, 1.0, "item"))
        new_id = int(cursor.execute("SELECT @@IDENTITY").fetchone()[0])
    saved = get_recipe_ingredients(recipe_id, path)
    assert any(r["recipeIngredientID"] == new_id for r in saved), "New recipe link did not persist."
    print("Recipe link insert and new-connection join read-back: PASS")

    missing_recipe = max(r["recipeID"] for r in recipes) + 1000
    missing_ingredient = max(i["ingredientID"] for i in ingredients) + 1000
    expect_rejection(path, LINK_INSERT, (missing_recipe, ingredient_id, 1.0, "item"), "Recipe foreign key")
    expect_rejection(path, LINK_INSERT, (recipe_id, missing_ingredient, 1.0, "item"), "Ingredient foreign key")
    expect_rejection(path, LINK_INSERT, (recipe_id, ingredient_id, 1.0, "item"), "Unique recipe/ingredient pair")
    expect_rejection(path, "DELETE FROM [Recipe] WHERE [recipeID] = ?", (recipe_id,), "Referenced recipe deletion")
    expect_rejection(path, "DELETE FROM [IngredientCatalog] WHERE [ingredientID] = ?", (ingredient_id,), "Referenced ingredient deletion")
    assert len(get_recipe_ingredients(path=path)) == len(joined) + 1


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", type=Path, help="Override SprigDatabase.accdb path")
    parser.add_argument("--write-test", action="store_true", help="Test insert/read-back on a copy")
    args = parser.parse_args()
    print(f"Python: {sys.executable} ({struct.calcsize('P') * 8}-bit)")
    print(f"Expected driver: {DRIVER_NAME}")
    try:
        path = database_path(args.database)
        counts = inspect_database(path)
        print(f"Database: {path}")
        print("Table/field checks: PASS")
        print(json.dumps(counts, indent=2))
        print("Inventory sample:")
        print(json.dumps(get_inventory(path)[:2], indent=2))
        print("Joined recipe ingredient sample:")
        print(json.dumps(get_recipe_ingredients(path=path)[:3], indent=2))
        if args.write_test:
            # Test the writes on a copy so the starter database stays the same.
            with tempfile.TemporaryDirectory(prefix="sprig-odbc-check-") as folder:
                test_path = Path(folder) / "SprigDatabase.accdb"
                shutil.copy2(path, test_path)
                before = len(get_inventory(test_path))
                inserted = add_inventory_item("ODBC Check O'Brien", test_path)
                saved = get_inventory(test_path)  # Read again through a new connection.
                assert len(saved) == before + 1, "Row count did not increase."
                assert inserted in saved, "Committed row did not persist."
                assert inserted["quantity"] == 1.0 and inserted["unitOfMeasure"] == "item"
                again = add_inventory_item("ODBC Check O'Brien", test_path)
                assert again["inventoryID"] != inserted["inventoryID"], "AutoNumber did not advance."
                assert len(get_inventory(test_path)) == before + 2, "Repeated name was not inserted."
                print("Insert, AutoNumber, duplicate-name, and new-connection read-back: PASS")
                check_recipe_relationships(test_path)
        print("Windows Access ODBC check: PASS")
        return 0
    except (SprigDatabaseError, AssertionError, OSError) as exc:
        print(f"CHECK FAILED: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
