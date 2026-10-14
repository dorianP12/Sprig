# Sprig Database

This folder contains the Microsoft Access database for the Sprig proof of concept.
It stores the ingredients, pantry items, and recipes. `RecipeIngredient` connects
each recipe to the ingredients it needs.

The team responsibilities are:

- Shane: database.
- Pasha: Python and FastAPI backend.
- Dorian: React Native and Expo frontend.

## Files

| File | What it does |
| --- | --- |
| `SprigDatabase.accdb` | Stores the tables, relationships, and starter records. |
| `schema.sql` | Shows the table definitions. |
| `starter_data.json` | Lists the starter records. |
| `sprig_database.py` | Opens the Access connection and runs the database queries. |
| `pasha_routes.py` | Contains the two inventory routes to add to the backend. |
| `recipe_ingredient_query.sql` | Lists the ingredients required by each recipe. |
| `expected_recipe_matches.json` | Shows the expected matches for the starter pantry. |
| `Setup-Database.ps1` | Sets up a Python environment and checks the database on Windows. |
| `check_database.py` | Checks the tables, reads records, and tests writes on a copy. |
| `database_verification.json` | Records the baseline checks and database file hash. |
| `tests/test_database_contract.py` | Tests the Python queries and API responses. |

## Tables

| Table | Fields | Starter records |
| --- | --- | ---: |
| IngredientCatalog | ingredientID (AutoNumber, PK), name (Short Text, 150), category (Short Text, 50) | 10 |
| UserInventory | inventoryID (AutoNumber, PK), ingredientName (Short Text, 150), quantity (Number, Double), unitOfMeasure (Short Text, 40) | 8 |
| Recipe | recipeID (AutoNumber, PK), recipeTitle (Short Text, 150), prepTime (Number, Long Integer), difficulty (Short Text, 50) | 3 |
| RecipeIngredient | recipeIngredientID (AutoNumber, PK), recipeID (Number, Long Integer, FK), ingredientID (Number, Long Integer, FK), requiredQuantity (Number, Double), unitOfMeasure (Short Text, 40) | 12 |

Preparation time is stored in whole minutes. The inventory is a shared test
pantry. Access assigns the AutoNumber IDs. Required fields cannot be null,
and text fields cannot contain an empty string.

The database already contains its tables and starter records. `schema.sql`
documents the setup. Only run its CREATE TABLE statements in a new, empty
Access database, one statement at a time in SQL View.

The SQL files have a name, date, and description at the top. When copying a
query into Access SQL View, leave out the header and paste only the CREATE TABLE
or SELECT statement. This keeps the query text usable across Access versions.

## How recipes connect to ingredients

A recipe can use several ingredients. The same ingredient can also be used in
several recipes. `RecipeIngredient` handles this many-to-many relationship.
Each row connects one recipe to one catalog ingredient. It also stores the
amount and unit needed for that recipe.

The relationships are:

- `Recipe.recipeID` connects to `RecipeIngredient.recipeID`.
- `IngredientCatalog.ingredientID` connects to `RecipeIngredient.ingredientID`.

Both relationships enforce referential integrity. A link needs a recipe ID and
an ingredient ID that already exist. The pair of IDs must be unique, so a recipe
cannot list the same catalog ingredient twice.

Before deleting a recipe or catalog ingredient, remove any recipe links that
use it. These relationships do not cascade deletes. In Access, open
**Database Tools > Relationships > All Relationships** to view them.

All three test recipes use the same Olive Oil catalog record, ingredientID 10.
The ingredient is stored once in the catalog and reused through the links.

| Recipe | Ingredients needed |
| --- | --- |
| Tomato Pasta | Tomatoes (2 item), Pasta (200 grams), Olive Oil (1 tablespoon) |
| Chicken and Rice | Chicken (250 grams), Rice (1 cup), Broccoli (1 head), Olive Oil (1 tablespoon) |
| Vegetable Omelet | Eggs (2 item), Spinach (1 cup), Milk (100 millilitres), Onion (1 item), Olive Oil (1 tablespoon) |

## Set up the database on Windows

Use Windows, Python 3.10 or newer, and the Microsoft Access ODBC driver.
Both Python and the driver need to be 64-bit for this setup.

The [Microsoft 365 Access Runtime](https://support.microsoft.com/en-us/access/download-and-install-microsoft-365-access-runtime)
includes the Access Database Engine and ODBC driver. Choose the x64 version.
If Office is already installed, check its architecture and follow Microsoft's
installation instructions. Installing `pyodbc` does not install the Access
driver. They are separate installations.

The older [Access Database Engine 2016 Redistributable](https://www.microsoft.com/en-us/download/details.aspx?id=54920)
is available if the class specifically requires it. Microsoft ended support
for that release on October 14, 2025 and recommends the Microsoft 365 Access
Runtime replacement.

Put the database files in a local folder where files can be saved. Open
PowerShell in that folder and run:

```powershell
powershell -ExecutionPolicy Bypass -File .\Setup-Database.ps1
```

The script creates `.venv`, installs `pyodbc`, checks the tables and recipe
query, and tests inserts and relationships on a temporary copy. The original
database keeps its starter records. It reports a problem if Python has the
wrong architecture or the Access driver is missing.

To run the check again:

```powershell
.\.venv\Scripts\python.exe check_database.py --write-test
```

## Add the database code to the backend

Copy `SprigDatabase.accdb`, `sprig_database.py`, `pasha_routes.py`, and
`requirements-database.txt` beside the backend's `main.py`.
Install `pyodbc` in the Python environment used by the backend:

```powershell
python -m pip install -r requirements-database.txt
```

The route example uses FastAPI and Pydantic 2. Keep the backend's existing
dependency setup. The `.venv` made by the database script is a separate
environment for checking the database.

Replace the old hardcoded `/api/test-ingredient` route. After `app = FastAPI()`
in `main.py`, add:

```python
from pasha_routes import router

app.include_router(router)
```

Register each route once. Each database operation opens its own connection,
saves successful changes, rolls back failed changes, and closes the connection.
The routes use synchronous functions so FastAPI runs the ODBC work in its thread
pool. Writes are coordinated within one process. Use one backend worker for
this local proof of concept.

The driver name is:

```text
Microsoft Access Driver (*.mdb, *.accdb)
```

The code looks for the database beside `sprig_database.py`. To use a different
location, set this before starting the backend:

```powershell
$env:SPRIG_DB_PATH = 'C:\Sprig\SprigDatabase.accdb'
```

## Inventory routes

### POST /api/test-ingredient

The app sends:

```json
{"name": "Tomatoes"}
```

The route adds a new `UserInventory` row with quantity `1.0` and unit `"item"`.
Values are passed as SQL parameters. Entering the same name again adds another
row. A 200 response means the save completed.

The first insert into the untouched starter database returns:

```json
{
  "message": "Tomatoes saved to inventory",
  "name": "Tomatoes",
  "item": {
    "inventoryID": 9,
    "ingredientName": "Tomatoes",
    "quantity": 1.0,
    "unitOfMeasure": "item"
  }
}
```

The example returns `message`, `name`, and `item`. Check these names against
the existing frontend when adding the routes.

### GET /api/inventory

This route returns the saved pantry items as a JSON list, ordered by inventory ID.
Each item has `inventoryID`, `ingredientName`, `quantity`, and `unitOfMeasure`.
The starter database returns eight items. An empty inventory returns `[]`.

A missing, blank, non-text, or overlong ingredient name returns 422. A database
or driver problem returns 503, with the details logged in the backend console.

The frontend can load the inventory at startup and reload it after a successful
POST. Keep the Android emulator address:

```javascript
const API_BASE = "http://10.0.2.2:8000";

async function loadSavedInventory() {
  const response = await fetch(`${API_BASE}/api/inventory`);
  if (!response.ok) throw new Error("Could not load inventory");
  return response.json();
}
```

Use `ingredientName` when displaying these items. The Access database stays on
the Windows computer. The mobile app reads and saves data through the API.

With the backend running, check the routes from that computer:

```powershell
Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/inventory'
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:8000/api/test-ingredient' -ContentType 'application/json' -Body '{"name":"Tomatoes"}'
Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/inventory'
```

The POST command changes the working database. Restart the backend and run
GET again to check that the new item is still saved.

## Recipe matching

`recipe_ingredient_query.sql` joins `Recipe`, `RecipeIngredient`, and
`IngredientCatalog`. It returns one row for each ingredient a recipe needs.
The Python helper runs the same query:

```python
from sprig_database import get_inventory, get_recipe_ingredients

required_rows = get_recipe_ingredients()  # All recipe ingredient links.
one_recipe = get_recipe_ingredients(1)   # Tomato Pasta's ingredients.
inventory_rows = get_inventory()
```

Each result includes `recipeID`, `recipeTitle`, `prepTime`, `difficulty`,
`recipeIngredientID`, `ingredientID`, `ingredientName`, `requiredQuantity`,
and `unitOfMeasure`. The optional recipe ID is passed as a SQL parameter.

The backend matching endpoint still needs to group these rows by recipe,
compare them with the pantry, and return the matching recipe objects.
Use the agreed formula:

```text
matchPercentage = (required ingredients on hand / total required ingredients) * 100
```

Trim ingredient names and compare them without case differences. Count each
required ingredient once. Only pantry rows with a positive quantity count as
on hand. Repeated pantry entries must not raise the percentage.

This checks whether an ingredient is present. It does not check whether the
pantry has enough of it or convert between units. Leave recipes with no linked
ingredients out of the results to avoid dividing by zero.

The starter pantry should give these results:

| Recipe | On hand / required | Match | Missing |
| --- | --- | ---: | --- |
| Tomato Pasta | 3 / 3 | 100% | None |
| Chicken and Rice | 3 / 4 | 75% | Chicken |
| Vegetable Omelet | 4 / 5 | 80% | Spinach |

`expected_recipe_matches.json` uses `recipeID`, `title`, `matchPercentage`,
`onHand`, and `missing`. The last two fields are lists of ingredient names.
Confirm the property names with the frontend during integration. The matching
endpoint's URL is part of the backend work.

## Checks and test limits

`database_verification.json` records the baseline file checks. These include
field types, text lengths, AutoNumber keys, the 33 starter records, and the two
enforced relationships. The checks also confirmed that invalid foreign keys,
duplicate recipe links, and deletes of referenced records were rejected.
A valid new recipe link was still saved after closing and reopening a copy.
The original catalog, pantry, and recipe records and IDs were preserved.

These file checks used Jackcess on Linux. The report does not include a Windows
ODBC or PowerShell run. Use `Setup-Database.ps1` to check the actual Access driver
on the Windows computer.

The 26 Python tests passed. They use a SQLite test database with a fake ODBC
driver to check the Python queries, transactions, validation, and API responses.
They do not test Microsoft's Access ODBC driver. The live backend and emulator
connection need their own integration check.

To run the Python tests in a separate environment:

```powershell
python -m pip install -r requirements-test.txt
python -m unittest discover -s tests -v
```

## Working with the shared database

Coordinate database changes before replacing the team's baseline file. Keep
`schema.sql` and `starter_data.json` in the repository so the setup can be
reviewed as text. Git treats the `.accdb` file as binary.

Access may create an `.laccdb` lock file while the database is open. Keep that
file, `.venv`, Python caches, and local `.env` files out of uploads. The
`.gitignore` contains rules for these local files.

## References

- [pyodbc: connecting to Microsoft Access](https://github.com/mkleehammer/pyodbc/wiki/Connecting-to-Microsoft-Access)
- [Microsoft: retrieving Access AutoNumber values](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/retrieving-identity-or-autonumber-values)
- [Microsoft: Access CREATE TABLE syntax](https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/create-table-statement-microsoft-access-sql)
- [Microsoft: Access table relationships](https://support.microsoft.com/en-us/access/guide-to-table-relationships)
- [Microsoft: foreign keys and referential integrity](https://support.microsoft.com/en-us/access/create-edit-or-delete-a-relationship)
- [Jackcess: creating and reading Access files](https://jackcess.sourceforge.io/cookbook.html)
- [Microsoft: SQL editor and comment support](https://support.microsoft.com/en-us/access/use-the-monaco-sql-query-editor)
