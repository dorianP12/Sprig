"""Shane Ducusin
11/13/2026
Proof of Concept

This file adds the new fields, recipes, and sample store prices to an older
Sprig database. It makes a backup first and keeps the existing records.
Close Access and stop the backend before running this file.
"""

import argparse
from datetime import datetime, time
import json
from pathlib import Path
import shutil

from sprig_database import connect_database, database_path, inspect_database, read_date

STORE_PRICE_SQL = """CREATE TABLE [StorePrice] (
    [storePriceID] COUNTER,
    [ingredientID] LONG NOT NULL,
    [storeName] TEXT(100) NOT NULL,
    [price] CURRENCY NOT NULL,
    [packageQuantity] DOUBLE NOT NULL,
    [unitOfMeasure] TEXT(40) NOT NULL,
    [currencyCode] TEXT(3) NOT NULL,
    [priceDate] DATETIME NOT NULL,
    [expiryDate] DATETIME,
    CONSTRAINT [PK_StorePrice] PRIMARY KEY ([storePriceID]),
    CONSTRAINT [FK_StorePrice_IngredientCatalog]
        FOREIGN KEY ([ingredientID]) REFERENCES [IngredientCatalog] ([ingredientID])
)"""


def column_names(cursor, table):
    return {row.column_name.casefold() for row in cursor.columns(table=table)}


def update_schema(path):
    """Add missing fields. Leave existing tables and records in place."""
    with connect_database(path) as conn:
        cursor = conn.cursor()
        tables = {row.table_name.casefold() for row in cursor.tables(tableType="TABLE")}
        required = {"ingredientcatalog", "userinventory", "recipe", "recipeingredient"}
        if not required.issubset(tables):
            raise ValueError("This upgrade needs the original four Sprig tables.")
        if "storeprice" in tables:
            expected = {"storepriceid", "ingredientid", "storename", "price", "packagequantity",
                        "unitofmeasure", "currencycode", "pricedate", "expirydate"}
            if not expected.issubset(column_names(cursor, "StorePrice")):
                raise ValueError("StorePrice already has a different layout. Check it with the team before upgrading.")
        if "expirydate" not in column_names(cursor, "UserInventory"):
            cursor.execute("ALTER TABLE [UserInventory] ADD COLUMN [expiryDate] DATETIME")
        recipe_columns = column_names(cursor, "Recipe")
        for field in ["calories", "protein", "carbs", "fat"]:
            if field not in recipe_columns:
                cursor.execute(f"ALTER TABLE [Recipe] ADD COLUMN [{field}] DOUBLE")
        if "storeprice" not in tables:
            cursor.execute(STORE_PRICE_SQL)


def add_ingredients(cursor, ingredients):
    """Reuse catalog entries that are already there."""
    existing = cursor.execute("SELECT [ingredientID], [name] FROM [IngredientCatalog] ORDER BY [ingredientID]").fetchall()
    ids = {}
    for ingredient_id, name in existing:
        ids.setdefault(name.strip().casefold(), ingredient_id)
    for item in ingredients:
        key = item["name"].strip().casefold()
        if key not in ids:
            cursor.execute("INSERT INTO [IngredientCatalog] ([name], [category]) VALUES (?, ?)",
                           (item["name"], item["category"]))
            ids[key] = int(cursor.execute("SELECT @@IDENTITY").fetchone()[0])
    return ids


def add_recipes(cursor, recipes, ingredient_ids):
    """Add missing recipes and links. Fill nutrition fields that are blank."""
    rows = cursor.execute(
        "SELECT [recipeID], [recipeTitle], [calories], [protein], [carbs], [fat] "
        "FROM [Recipe] ORDER BY [recipeID]"
    ).fetchall()
    existing = {}
    for row in rows:
        existing.setdefault(row[1].strip().casefold(), row)
    pairs = {tuple(row) for row in cursor.execute("SELECT [recipeID], [ingredientID] FROM [RecipeIngredient]").fetchall()}
    fields = ["calories", "protein", "carbs", "fat"]
    for recipe in recipes:
        key = recipe["recipeTitle"].strip().casefold()
        if key in existing:
            old = existing[key]
            recipe_id = old[0]
            for index, field in enumerate(fields, start=2):
                if old[index] is None:
                    cursor.execute(f"UPDATE [Recipe] SET [{field}] = ? WHERE [recipeID] = ?",
                                   (recipe[field], recipe_id))
        else:
            cursor.execute(
                "INSERT INTO [Recipe] ([recipeTitle], [prepTime], [difficulty], [calories], [protein], [carbs], [fat]) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                (recipe["recipeTitle"], recipe["prepTime"], recipe["difficulty"],
                 recipe["calories"], recipe["protein"], recipe["carbs"], recipe["fat"]),
            )
            recipe_id = int(cursor.execute("SELECT @@IDENTITY").fetchone()[0])
        for ingredient in recipe["ingredients"]:
            ingredient_id = ingredient_ids[ingredient["name"].strip().casefold()]
            if (recipe_id, ingredient_id) not in pairs:
                cursor.execute(
                    "INSERT INTO [RecipeIngredient] ([recipeID], [ingredientID], [requiredQuantity], [unitOfMeasure]) "
                    "VALUES (?, ?, ?, ?)",
                    (recipe_id, ingredient_id, ingredient["requiredQuantity"], ingredient["unitOfMeasure"]),
                )
                pairs.add((recipe_id, ingredient_id))


def add_prices(cursor, prices, ingredient_ids):
    """Add the sample offers once. Keep prices that are already saved."""
    existing = cursor.execute(
        "SELECT [ingredientID], [storeName], [packageQuantity], [unitOfMeasure], [currencyCode] FROM [StorePrice]"
    ).fetchall()
    keys = {(row[0], row[1].strip().casefold(), float(row[2]), row[3].strip().casefold(), row[4]) for row in existing}
    for item in prices:
        ingredient_id = ingredient_ids[item["ingredientName"].strip().casefold()]
        key = (ingredient_id, item["storeName"].strip().casefold(), float(item["packageQuantity"]),
               item["unitOfMeasure"].strip().casefold(), item["currencyCode"])
        if key in keys:
            continue
        price_date = datetime.combine(read_date(item["priceDate"]), time.min)
        expiry = read_date(item["expiryDate"])
        if expiry is not None:
            expiry = datetime.combine(expiry, time.min)
        cursor.execute(
            "INSERT INTO [StorePrice] ([ingredientID], [storeName], [price], [packageQuantity], "
            "[unitOfMeasure], [currencyCode], [priceDate], [expiryDate]) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (ingredient_id, item["storeName"], item["price"], item["packageQuantity"],
             item["unitOfMeasure"], item["currencyCode"], price_date, expiry),
        )
        keys.add(key)


def upgrade_database(path=None):
    """Make a backup, update the layout, and add the sample records."""
    path = database_path(path)
    backup_folder = path.parent / "backups"
    backup_folder.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S_%f")
    backup = backup_folder / f"SprigDatabase_before_expansion_{stamp}.accdb"
    shutil.copy2(path, backup)
    print(f"Backup saved: {backup}")
    data_path = Path(__file__).with_name("expansion_data.json")
    data = json.loads(data_path.read_text(encoding="utf-8"))
    update_schema(path)
    with connect_database(path) as conn:
        cursor = conn.cursor()
        ingredient_ids = add_ingredients(cursor, data["IngredientCatalog"])
        add_recipes(cursor, data["Recipe"], ingredient_ids)
        add_prices(cursor, data["StorePrice"], ingredient_ids)
    # Existing pantry dates stay blank if they were unknown. Do not invent them.
    counts = inspect_database(path)
    print(json.dumps(counts, indent=2))
    print("Upgrade complete. Run check_database.py --write-test next.")
    return backup


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", type=Path, help="Path to the team's existing Access file")
    args = parser.parse_args()
    try:
        upgrade_database(args.database)
    except Exception as error:
        print(f"Upgrade stopped: {error}")
        print("If a backup path was printed, keep that file. Correct the issue before running the upgrade again.")
        raise SystemExit(1)
