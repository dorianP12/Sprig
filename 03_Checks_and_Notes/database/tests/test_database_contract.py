"""Shane Ducusin
10/10/2026
Proof of Concept

This file tests the Python database code and API routes with SQLite test data.

These tests use a fake ODBC driver. They do not open SprigDatabase.accdb or
test Microsoft's Access driver. Use check_database.py on Windows for that.
"""

import json
from contextlib import redirect_stdout
import io
import logging
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import sprig_database as database
import pasha_routes
import check_database
from fastapi import FastAPI
from fastapi.testclient import TestClient


class FakeCursor:
    def __init__(self, conn):
        self.conn = conn
        self.cursor = conn.sql.cursor()

    @property
    def description(self):
        return self.cursor.description

    def execute(self, sql, params=()):
        self.conn.driver.statements.append((sql, tuple(params)))
        if sql == "SELECT @@IDENTITY":
            sql = "SELECT last_insert_rowid()"
        self.cursor.execute(sql, params)
        return self

    def fetchone(self):
        return self.cursor.fetchone()

    def fetchall(self):
        return self.cursor.fetchall()

    def close(self):
        self.cursor.close()


class FakeConnection:
    def __init__(self, driver, path, fail_commit):
        self.driver = driver
        self.sql = sqlite3.connect(path, check_same_thread=False)
        self.sql.execute("PRAGMA foreign_keys = ON")
        self.fail_commit = fail_commit
        self.committed = False
        self.rolled_back = False
        self.closed = False

    def cursor(self):
        return FakeCursor(self)

    def commit(self):
        if self.fail_commit:
            raise sqlite3.OperationalError("Simulated commit failure")
        self.sql.commit()
        self.committed = True

    def rollback(self):
        self.sql.rollback()
        self.rolled_back = True

    def close(self):
        self.sql.close()
        self.closed = True


class FakeDriver:
    Error = sqlite3.Error

    def __init__(self):
        self.connections = []
        self.statements = []
        self.fail_next_commit = False

    def connect(self, conn_str, autocommit, timeout):
        assert conn_str.startswith("DRIVER={Microsoft Access Driver (*.mdb, *.accdb)};")
        assert autocommit is False and timeout == 5
        path = conn_str.split("DBQ=", 1)[1].removesuffix(";")
        conn = FakeConnection(self, path, self.fail_next_commit)
        self.fail_next_commit = False
        self.connections.append(conn)
        return conn


class ContractFixture(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory(prefix="sprig-contract-")
        self.addCleanup(self.folder.cleanup)
        # The .accdb name passes the path check. This file contains SQLite test
        # data and is separate from the real SprigDatabase.accdb.
        self.path = Path(self.folder.name) / "fake-driver.accdb"
        seed = json.loads((ROOT / "starter_data.json").read_text())
        with sqlite3.connect(self.path) as sql:
            sql.execute("PRAGMA foreign_keys = ON")
            sql.executescript(
                "CREATE TABLE IngredientCatalog (ingredientID INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT NOT NULL);"
                "CREATE TABLE UserInventory (inventoryID INTEGER PRIMARY KEY AUTOINCREMENT, ingredientName TEXT NOT NULL, quantity REAL NOT NULL, unitOfMeasure TEXT NOT NULL);"
                "CREATE TABLE Recipe (recipeID INTEGER PRIMARY KEY AUTOINCREMENT, recipeTitle TEXT NOT NULL, prepTime INTEGER NOT NULL, difficulty TEXT NOT NULL);"
                "CREATE TABLE RecipeIngredient (recipeIngredientID INTEGER PRIMARY KEY AUTOINCREMENT, recipeID INTEGER NOT NULL REFERENCES Recipe(recipeID), ingredientID INTEGER NOT NULL REFERENCES IngredientCatalog(ingredientID), requiredQuantity REAL NOT NULL, unitOfMeasure TEXT NOT NULL, UNIQUE(recipeID, ingredientID));"
            )
            for table, records in seed.items():
                columns = list(records[0])
                marks = ", ".join("?" for _ in columns)
                sql.executemany(
                    f"INSERT INTO [{table}] ({', '.join(columns)}) VALUES ({marks})",
                    [tuple(row[c] for c in columns) for row in records],
                )
        self.driver = FakeDriver()
        self.loader_patch = patch.object(database, "_load_driver", return_value=self.driver)
        self.loader_patch.start()
        self.addCleanup(self.loader_patch.stop)
        self.env_patch = patch.dict(os.environ, {"SPRIG_DB_PATH": str(self.path)})
        self.env_patch.start()
        self.addCleanup(self.env_patch.stop)


class DatabaseContractTests(ContractFixture):
    def test_table_fields_and_counts(self):
        self.assertEqual(database.inspect_database(), {"IngredientCatalog": 10, "UserInventory": 8, "Recipe": 3, "RecipeIngredient": 12})

    def test_inventory_has_expected_json_fields_and_numbers(self):
        rows = database.get_inventory()
        self.assertEqual(rows[0], {"inventoryID": 1, "ingredientName": "Tomatoes", "quantity": 4.0, "unitOfMeasure": "item"})
        self.assertIsInstance(rows[0]["inventoryID"], int)
        self.assertIsInstance(rows[0]["quantity"], float)
        json.dumps(rows)

    def test_catalog_and_recipe_reads(self):
        self.assertEqual(len(database.get_ingredients()), 10)
        self.assertEqual(database.get_recipes()[0], {"recipeID": 1, "recipeTitle": "Tomato Pasta", "prepTime": 20, "difficulty": "Easy"})

    def test_insert_commits_and_reads_through_new_connection(self):
        row = database.add_inventory_item("  Tomatoes  ")
        self.assertEqual(row, {"inventoryID": 9, "ingredientName": "Tomatoes", "quantity": 1.0, "unitOfMeasure": "item"})
        self.assertTrue(self.driver.connections[-1].committed)
        self.assertTrue(self.driver.connections[-1].closed)
        self.assertIn(row, database.get_inventory())
        self.assertEqual(len(self.driver.connections), 2)

    def test_repeated_names_create_separate_rows(self):
        first = database.add_inventory_item("Tomatoes")
        second = database.add_inventory_item("Tomatoes")
        self.assertNotEqual(first["inventoryID"], second["inventoryID"])
        self.assertEqual(len(database.get_inventory()), 10)

    def test_apostrophes_and_sql_looking_names_are_bound_as_data(self):
        for name in ["O'Brien's Tomatoes", "Tomatoes'); DROP TABLE Recipe; --"]:
            with self.subTest(name=name):
                row = database.add_inventory_item(name)
                self.assertEqual(row["ingredientName"], name)
                inserts = [(sql, params) for sql, params in self.driver.statements if sql.startswith("INSERT")]
                self.assertNotIn(name, inserts[-1][0])
                self.assertEqual(inserts[-1][1], (name, 1.0, "item"))
        self.assertEqual(len(database.get_recipes()), 3)

    def test_invalid_names_are_rejected_before_connection(self):
        for name in [None, 12, "", "   ", "x" * 151]:
            with self.subTest(name=name), self.assertRaises(ValueError):
                database.add_inventory_item(name)
        self.assertEqual(self.driver.connections, [])

    def test_maximum_length_name_is_saved(self):
        self.assertEqual(database.add_inventory_item("x" * 150)["ingredientName"], "x" * 150)

    def test_commit_failure_rolls_back_and_closes(self):
        self.driver.fail_next_commit = True
        with self.assertRaises(database.DatabaseOperationError):
            database.add_inventory_item("Should roll back")
        failed = self.driver.connections[-1]
        self.assertTrue(failed.rolled_back and failed.closed)
        self.assertEqual(len(database.get_inventory()), 8)

    def test_query_failure_rolls_back_and_closes(self):
        with self.assertRaises(database.DatabaseOperationError):
            with database.connect_database() as conn:
                conn.cursor().execute("SELECT * FROM MissingTable")
        self.assertTrue(self.driver.connections[-1].rolled_back)
        self.assertTrue(self.driver.connections[-1].closed)

    def test_missing_database_gives_setup_error(self):
        with self.assertRaises(database.DatabaseSetupError):
            database.get_inventory(self.path.with_name("missing.accdb"))
        self.assertEqual(self.driver.connections, [])

    def test_empty_inventory_returns_empty_list(self):
        with sqlite3.connect(self.path) as sql:
            sql.execute("DELETE FROM UserInventory")
        self.assertEqual(database.get_inventory(), [])

    def test_recipe_join_returns_catalog_names_quantities_and_units(self):
        rows = database.get_recipe_ingredients()
        self.assertEqual(len(rows), 12)
        self.assertEqual(rows[0], {
            "recipeID": 1, "recipeTitle": "Tomato Pasta", "prepTime": 20,
            "difficulty": "Easy", "recipeIngredientID": 1, "ingredientID": 1,
            "ingredientName": "Tomatoes", "requiredQuantity": 2.0, "unitOfMeasure": "item",
        })
        json.dumps(rows)

    def test_recipe_filter_binds_id_as_parameter(self):
        rows = database.get_recipe_ingredients(2)
        self.assertEqual(len(rows), 4)
        self.assertTrue(all(row["recipeID"] == 2 for row in rows))
        query, params = self.driver.statements[-1]
        self.assertIn("WHERE r.[recipeID] = ?", query)
        self.assertEqual(params, (2,))

    def test_unknown_recipe_returns_empty_list(self):
        self.assertEqual(database.get_recipe_ingredients(999999), [])

    def test_recipe_filter_rejects_nonpositive_and_noninteger_ids(self):
        for recipe_id in [0, -1, True, "1 OR 1=1", 1.5]:
            with self.subTest(recipe_id=recipe_id), self.assertRaises(ValueError):
                database.get_recipe_ingredients(recipe_id)
        self.assertEqual(self.driver.connections, [])

    def test_catalog_ingredient_is_reused_across_recipes(self):
        oil = [row for row in database.get_recipe_ingredients() if row["ingredientName"] == "Olive Oil"]
        self.assertEqual({row["recipeID"] for row in oil}, {1, 2, 3})
        self.assertEqual({row["ingredientID"] for row in oil}, {10})
        self.assertEqual(len(database.get_ingredients()), 10)

    def test_expected_match_fixture_uses_distinct_ingredient_presence(self):
        expected = json.loads((ROOT / "expected_recipe_matches.json").read_text())
        database.add_inventory_item("Tomatoes")  # Repeated names must not raise the match score.
        stock = {row["ingredientName"].strip().casefold() for row in database.get_inventory() if row["quantity"] > 0}
        for recipe in expected:
            required = database.get_recipe_ingredients(recipe["recipeID"])
            on_hand = [r["ingredientName"] for r in required if r["ingredientName"].casefold() in stock]
            missing = [r["ingredientName"] for r in required if r["ingredientName"].casefold() not in stock]
            self.assertEqual(on_hand, recipe["onHand"])
            self.assertEqual(missing, recipe["missing"])
            self.assertEqual(100 * len(on_hand) / len(required), recipe["matchPercentage"])

    def test_relationship_write_check_uses_a_copy_and_leaves_baseline_unchanged(self):
        output = io.StringIO()
        with patch.object(sys, "argv", ["check_database.py", "--write-test"]), redirect_stdout(output):
            self.assertEqual(check_database.main(), 0)
        self.assertIn("Unique recipe/ingredient pair: PASS", output.getvalue())
        self.assertIn("Recipe foreign key: PASS", output.getvalue())
        self.assertIn("Ingredient foreign key: PASS", output.getvalue())
        self.assertEqual(database.inspect_database(), {"IngredientCatalog": 10, "UserInventory": 8, "Recipe": 3, "RecipeIngredient": 12})


class RouteContractTests(ContractFixture):
    def setUp(self):
        super().setUp()
        app = FastAPI()
        app.include_router(pasha_routes.router)
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def test_post_returns_200_and_get_returns_saved_row(self):
        response = self.client.post("/api/test-ingredient", json={"name": "Tomatoes"})
        self.assertEqual(response.status_code, 200)
        row = response.json()["item"]
        self.assertEqual(row["quantity"], 1.0)
        self.assertEqual(row["unitOfMeasure"], "item")
        response = self.client.get("/api/inventory")
        self.assertEqual(response.status_code, 200)
        self.assertIsInstance(response.json(), list)
        self.assertEqual(len(response.json()), 9)
        self.assertIn(row, response.json())

    def test_get_returns_seed_inventory_as_json_list(self):
        response = self.client.get("/api/inventory")
        self.assertEqual(response.status_code, 200)
        self.assertIsInstance(response.json(), list)
        self.assertEqual(len(response.json()), 8)
        self.assertEqual(set(response.json()[0]), set(database.TABLE_COLUMNS["UserInventory"]))

    def test_invalid_requests_return_422_without_insert(self):
        for body in [{}, {"name": "   "}, {"name": "x" * 151}, {"name": 123}, {"name": None}]:
            with self.subTest(body=body):
                self.assertEqual(self.client.post("/api/test-ingredient", json=body).status_code, 422)
        self.assertEqual(len(database.get_inventory()), 8)

    def test_route_trims_name(self):
        response = self.client.post("/api/test-ingredient", json={"name": "  Spinach  "})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["item"]["ingredientName"], "Spinach")

    def test_repeated_post_inserts_again(self):
        first = self.client.post("/api/test-ingredient", json={"name": "Tomatoes"}).json()["item"]
        second = self.client.post("/api/test-ingredient", json={"name": "Tomatoes"}).json()["item"]
        self.assertNotEqual(first["inventoryID"], second["inventoryID"])
        self.assertEqual(len(self.client.get("/api/inventory").json()), 10)

    def test_unavailable_database_returns_503_without_leaking_path(self):
        with patch.object(database, "_load_driver", side_effect=database.DatabaseSetupError("private/file/path")):
            with self.assertLogs(pasha_routes.logger, level=logging.ERROR):
                post = self.client.post("/api/test-ingredient", json={"name": "Tomatoes"})
                get = self.client.get("/api/inventory")
        self.assertEqual(post.status_code, 503)
        self.assertEqual(get.status_code, 503)
        self.assertNotIn("private", post.text + get.text)

    def test_failed_commit_returns_503_and_keeps_original_rows(self):
        self.driver.fail_next_commit = True
        with self.assertLogs(pasha_routes.logger, level=logging.ERROR):
            response = self.client.post("/api/test-ingredient", json={"name": "Failed write"})
        self.assertEqual(response.status_code, 503)
        self.assertEqual(len(database.get_inventory()), 8)


if __name__ == "__main__":
    unittest.main()
