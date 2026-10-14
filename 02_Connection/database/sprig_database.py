"""Shane Ducusin
10/10/2026
Proof of Concept

This file opens the Access database, saves pantry items, and reads the
ingredients and recipes.

Run this on Windows with 64-bit Python and the 64-bit Access ODBC driver.
Keep the database beside this file, or set SPRIG_DB_PATH to its location.
"""

from __future__ import annotations

from contextlib import closing, contextmanager, suppress
import os
from pathlib import Path
import struct
from threading import RLock
from typing import Any, Iterator

DRIVER_NAME = "Microsoft Access Driver (*.mdb, *.accdb)"
DEFAULT_DATABASE = Path(__file__).resolve().with_name("SprigDatabase.accdb")
TABLE_COLUMNS = {
    "IngredientCatalog": ("ingredientID", "name", "category"),
    "UserInventory": ("inventoryID", "ingredientName", "quantity", "unitOfMeasure"),
    "Recipe": ("recipeID", "recipeTitle", "prepTime", "difficulty"),
    "RecipeIngredient": ("recipeIngredientID", "recipeID", "ingredientID", "requiredQuantity", "unitOfMeasure"),
}
RECIPE_INGREDIENT_QUERY = """SELECT
    r.[recipeID], r.[recipeTitle], r.[prepTime], r.[difficulty],
    ri.[recipeIngredientID], i.[ingredientID], i.[name] AS [ingredientName],
    ri.[requiredQuantity], ri.[unitOfMeasure]
FROM ([Recipe] AS r
    INNER JOIN [RecipeIngredient] AS ri ON r.[recipeID] = ri.[recipeID])
    INNER JOIN [IngredientCatalog] AS i ON ri.[ingredientID] = i.[ingredientID]"""
_write_lock = RLock()


class SprigDatabaseError(RuntimeError):
    """Database errors that the API can report with a 503 response."""


class DatabaseSetupError(SprigDatabaseError):
    """The database or driver is missing, or Python has the wrong setup."""


class DatabaseOperationError(SprigDatabaseError):
    """The database could not finish a query or save a change."""


def _load_driver() -> Any:
    if os.name != "nt":
        raise DatabaseSetupError("The Microsoft Access ODBC driver requires Windows.")
    if struct.calcsize("P") * 8 != 64:
        raise DatabaseSetupError("Use 64-bit Python with the requested 64-bit Access driver.")
    try:
        import pyodbc
    except (ImportError, OSError) as exc:
        raise DatabaseSetupError(
            "Install pyodbc in the Python environment that runs your backend: "
            "python -m pip install -r requirements-database.txt"
        ) from exc
    if DRIVER_NAME not in pyodbc.drivers():
        raise DatabaseSetupError(
            f"ODBC driver not found: {DRIVER_NAME}. Install the 64-bit "
            "Microsoft 365 Access Runtime, then restart the backend. "
            "The pyodbc package does not install Microsoft's driver."
        )
    # Turn pooling off so closing a connection releases the database file.
    pyodbc.pooling = False
    return pyodbc


def database_path(path: str | Path | None = None) -> Path:
    value = path if path is not None else os.environ.get("SPRIG_DB_PATH", DEFAULT_DATABASE)
    resolved = Path(value).expanduser().resolve()
    if resolved.suffix.lower() != ".accdb" or not resolved.is_file():
        raise DatabaseSetupError(f"Access database file not found: {resolved}")
    if ";" in str(resolved):
        raise DatabaseSetupError("Use a database path without semicolons in its folder or file name.")
    return resolved


@contextmanager
def connect_database(path: str | Path | None = None) -> Iterator[Any]:
    """Open a connection, save successful changes, then close it.

    Roll back the changes if something fails. Each call uses its own connection.
    Keep connections separate between requests and threads.
    """
    resolved = database_path(path)
    driver = _load_driver()
    conn_str = f"DRIVER={{{DRIVER_NAME}}};DBQ={resolved};"
    try:
        conn = driver.connect(conn_str, autocommit=False, timeout=5)
    except driver.Error as exc:
        raise DatabaseSetupError(f"Could not open Access database: {resolved}. {exc}") from exc
    try:
        yield conn
        conn.commit()
    except BaseException as exc:
        with suppress(driver.Error):
            conn.rollback()
        if isinstance(exc, driver.Error):
            raise DatabaseOperationError(f"Access query or transaction failed: {exc}") from exc
        raise
    finally:
        with suppress(driver.Error):
            conn.close()


def _rows(cursor: Any) -> list[dict[str, Any]]:
    names = [column[0] for column in cursor.description]
    return [dict(zip(names, row)) for row in cursor.fetchall()]


def add_inventory_item(name: str, path: str | Path | None = None) -> dict[str, Any]:
    """Add a pantry item with quantity 1.0 and unit item.

    Entering the same name again adds another row.
    """
    if not isinstance(name, str):
        raise ValueError("Ingredient name must be text.")
    name = name.strip()
    if not name or len(name) > 150:
        raise ValueError("Ingredient name must contain 1 to 150 characters.")
    with _write_lock, connect_database(path) as conn, closing(conn.cursor()) as cursor:
        # Pass the values separately so ingredient names are treated as data.
        cursor.execute(
            "INSERT INTO [UserInventory] ([ingredientName], [quantity], [unitOfMeasure]) "
            "VALUES (?, ?, ?)",
            (name, 1.0, "item"),
        )
        # Read the new AutoNumber ID using the same connection as the insert.
        inventory_id = int(cursor.execute("SELECT @@IDENTITY").fetchone()[0])
        cursor.execute(
            "SELECT * FROM [UserInventory] WHERE [inventoryID] = ?",
            (inventory_id,),
        )
        inserted = _rows(cursor)
        if len(inserted) != 1:
            raise DatabaseOperationError("Could not read the newly inserted inventory row.")
        result = inserted[0]
    # The change is saved before this function returns the new item.
    return result


def get_inventory(path: str | Path | None = None) -> list[dict[str, Any]]:
    with connect_database(path) as conn, closing(conn.cursor()) as cursor:
        cursor.execute("SELECT * FROM [UserInventory] ORDER BY [inventoryID]")
        return _rows(cursor)


def get_ingredients(path: str | Path | None = None) -> list[dict[str, Any]]:
    with connect_database(path) as conn, closing(conn.cursor()) as cursor:
        cursor.execute("SELECT * FROM [IngredientCatalog] ORDER BY [ingredientID]")
        return _rows(cursor)


def get_recipes(path: str | Path | None = None) -> list[dict[str, Any]]:
    with connect_database(path) as conn, closing(conn.cursor()) as cursor:
        cursor.execute("SELECT * FROM [Recipe] ORDER BY [recipeID]")
        return _rows(cursor)


def get_recipe_ingredients(
    recipe_id: int | None = None, path: str | Path | None = None
) -> list[dict[str, Any]]:
    """List the ingredients needed by each recipe.

    Each row includes the ingredient name, amount, and unit. Pass a recipe ID
    to get that recipe's ingredients. Without an ID, return all recipe links.
    An ID that does not exist returns an empty list.
    """
    if recipe_id is not None and (
        isinstance(recipe_id, bool) or not isinstance(recipe_id, int) or recipe_id <= 0
    ):
        raise ValueError("recipe_id must be a positive integer.")
    query = RECIPE_INGREDIENT_QUERY
    params = ()
    if recipe_id is not None:
        query += "\nWHERE r.[recipeID] = ?"
        params = (recipe_id,)
    query += "\nORDER BY r.[recipeID], ri.[recipeIngredientID]"
    with connect_database(path) as conn, closing(conn.cursor()) as cursor:
        cursor.execute(query, params)
        return _rows(cursor)


def inspect_database(path: str | Path | None = None) -> dict[str, int]:
    """Check the required tables and fields, then count their records."""
    counts = {}
    with connect_database(path) as conn, closing(conn.cursor()) as cursor:
        for table, columns in TABLE_COLUMNS.items():
            fields = ", ".join(f"[{column}]" for column in columns)
            cursor.execute(f"SELECT {fields} FROM [{table}] WHERE 1 = 0")
            counts[table] = int(cursor.execute(f"SELECT COUNT(*) FROM [{table}]").fetchone()[0])
    return counts
