# Sprig Database

This update adds store prices for the Grocery tab, expands the recipe list to
10, and adds calories, protein, carbs, and fat to each test recipe. Pantry items
and store prices now have expiry dates.

Shane handles the database. Pasha handles the backend, and Dorian handles the
frontend. The Python routes in this folder are examples for Pasha to add to the
existing backend.

## What is in the demo database

| Table | Records | What it stores |
| --- | ---: | --- |
| IngredientCatalog | 20 | Ingredient names and categories. |
| UserInventory | 8 | Pantry items, quantities, units, and expiry dates. |
| Recipe | 10 | Recipe names, preparation times, difficulty, and nutrition totals. |
| RecipeIngredient | 40 | The ingredients and amounts needed by each recipe. |
| StorePrice | 60 | Prices for 20 ingredients at three fictional stores. |

The original three recipes, eight pantry rows, and their IDs are kept in the
demo. The recipe links still use the same many-to-many setup. An ingredient
is stored once in the catalog and can be linked to several recipes.

The ten recipes are Tomato Pasta, Chicken and Rice, Vegetable Omelet, Chicken
Pasta, Vegetable Rice, Bean and Rice Bowl, Tuna Sandwich, Yogurt and Banana
Bowl, Baked Potato with Cheese, and Egg and Spinach Toast.

## New fields

`Recipe` has four new Number/Double fields:

- `calories`: the estimated energy total in kcal.
- `protein`: grams of protein.
- `carbs`: grams of carbohydrates.
- `fat`: grams of fat.

These totals are for the **whole recipe**. They are sample estimates for testing.
They have not been checked against a nutrition database. A blank nutrition
field means the value has not been entered.

`UserInventory.expiryDate` is an optional Access Date/Time field. It stores the
food's expiry date. An unknown date stays null. The demo includes one expired
item and a few items due soon so the screen has different cases to display.

`StorePrice` contains:

| Field | Access type | What it means |
| --- | --- | --- |
| storePriceID | AutoNumber, primary key | Identifies the price record. |
| ingredientID | Number, Long Integer, foreign key | Links the price to IngredientCatalog. |
| storeName | Short Text, 100 | Store displaying the price. |
| price | Currency | Price for the listed package. |
| packageQuantity | Number, Double | Size of that package. |
| unitOfMeasure | Short Text, 40 | Unit used for the package size. |
| currencyCode | Short Text, 3 | USD for these sample prices. |
| priceDate | Date/Time | Date the price was recorded. |
| expiryDate | Date/Time, optional | Last date the listed price is valid. |

StorePrice expiry is the **price end date**. It is separate from a food expiry
date. A price stays valid through its end date. A null end date means no end
date was entered. Access rejects a StorePrice ingredient ID that is missing
from the catalog. The relationships do not cascade deletes.

The store names and prices are fictional. The sample date is November 13,
2026. Most offers end November 27, 2026. One old offer has already ended, and
one offer has no end date. Use the package size when comparing prices.
The code does not convert units or calculate a recipe's shopping cost.

## Choose the database to use

The included `SprigDatabase.accdb` is a ready demo based on the last database
package from this project. If the team has added records since that version,
use `upgrade_database.py` on the team's current file. That keeps those records.

Extract the download into a separate folder. Keep the current team database
in its existing location while preparing the update.

## Check the ready demo on Windows

Use 64-bit Python 3.10 or newer and the 64-bit Microsoft Access ODBC driver.
The [Microsoft 365 Access Runtime](https://support.microsoft.com/en-us/access/download-and-install-microsoft-365-access-runtime)
includes that driver. If the previous setup worked on this computer, the same
driver can be used for this update.

Open PowerShell in the complete `database` folder and run:

```powershell
powershell -ExecutionPolicy Bypass -File .\Setup-Database.ps1
```

The script creates a local `.venv` if needed, installs pyodbc, and checks the
database. Its write checks use a temporary copy. It does not install the
Microsoft driver.

To check the file again and save a report:

```powershell
.\.venv\Scripts\python.exe check_database.py --write-test --report database_verification.json
```

This replaces the supplied verification report with the results from the file
checked on this computer. It records the file hash and current row counts.

## Upgrade the team's existing database

Close Access and stop the backend before upgrading. Use the Python environment
from the setup above. Replace the example path with the real file location:

```powershell
.\.venv\Scripts\python.exe upgrade_database.py --database "C:\Sprig\Current\SprigDatabase.accdb"
.\.venv\Scripts\python.exe check_database.py --database "C:\Sprig\Current\SprigDatabase.accdb" --write-test --report database_verification.json
```

The upgrade makes a dated backup beside the current file in a `backups` folder.
It adds the fields and StorePrice table, reuses existing catalog and recipe
records, and adds missing sample records. It finds IDs from the current file
instead of assuming they match the demo IDs.

Existing quantities, recipe links, saved nutrition values, and store prices
are kept. Sample nutrition fills blank fields for matching demo recipe titles.
If a recipe was changed, review its sample nutrition totals. Old pantry expiry
dates stay null when the date was unknown. Enter the actual dates in Access or
through the backend. The upgrade can be run again without adding the same
sample records twice.

If StorePrice already exists with a different set of fields, the script stops
so the team can check that layout before applying this update. The team file
may contain more records than the ready demo.

For the GitHub upload, use the upgraded team file as `SprigDatabase.accdb` in
the first commit folder. Put the Windows check report in the third commit
folder. The three-commit package includes the upload steps.

## Connect the backend

Pasha can copy `sprig_database.py` and `pasha_routes.py` into the existing
backend beside `main.py`, along with the upgraded Access file. Install the
database dependency in the backend's Python environment:

```powershell
python -m pip install -r requirements-database.txt
```

The example uses FastAPI and Pydantic 2. Register the router once after
`app = FastAPI()`:

```python
from pasha_routes import router

app.include_router(router)
```

Replace an older version of these routes when adding this file. Keep one
handler for each path. The database-check `.venv` and the backend environment
are separate. Use one backend worker for this local proof of concept.

The database is read from beside `sprig_database.py`. For a different location:

```powershell
$env:SPRIG_DB_PATH = 'C:\Sprig\Current\SprigDatabase.accdb'
```

The driver name is `Microsoft Access Driver (*.mdb, *.accdb)`. Each operation
opens and closes its own connection. Ingredient names and date filters are
passed as SQL parameters.

## API examples

| Request | What it returns or saves |
| --- | --- |
| POST /api/test-ingredient | Adds one pantry item. expiryDate is optional. |
| GET /api/inventory | Returns all pantry items, including expiryDate. |
| GET /api/recipes | Returns recipes with calories, protein, carbs, and fat. |
| GET /api/store-prices | Returns recorded store offers that have not expired. |
| GET /api/inventory/expiring?days=3 | Returns expired pantry items and items due within three days. |

The original ingredient request still works:

```json
{"name": "Tomatoes"}
```

To include an expiry date:

```json
{"name": "Tomatoes", "expiryDate": "2026-11-20"}
```

Each POST adds a new row with quantity 1.0 and unit `item`. Repeated ingredient
names create separate rows. The response keeps `message`, `name`, and `item`.
The saved item also includes `expiryDate`, or null if the date is unknown.
Dates in JSON use YYYY-MM-DD. Invalid inputs return 422. Database errors return
503 and are logged in the backend console.

Store-price results include `storePriceID`, `ingredientID`, `ingredientName`,
`storeName`, `price`, `packageQuantity`, `unitOfMeasure`, `currencyCode`,
`priceDate`, and `expiryDate`. Currency values are returned as JSON numbers.
Recipe rows use `recipeTitle`. Pasha can map that to `title` when building the
existing recipe-card objects for the frontend.

For a repeatable demo, use these requests:

```text
/api/store-prices?onDate=2026-11-13
/api/store-prices?ingredientID=1&onDate=2026-11-13
/api/store-prices?includeExpired=true&onDate=2026-11-13
/api/inventory/expiring?days=3&onDate=2026-11-13
```

Without onDate, the backend uses today's date. The ready demo has 59 active
offers on November 13 and 60 when expired offers are included. The pantry
expiry request lists Tomatoes, Milk, and Broccoli for that date and three-day
window. Future-dated price records are left out of store-price results.

Keep the Android emulator's API address as `http://10.0.2.2:8000`. The Access
file stays on the Windows computer. The mobile app uses Pasha's API.

## Recipe matching

`get_recipe_ingredients()` joins Recipe, RecipeIngredient, and IngredientCatalog.
It returns each ingredient with the amount and unit required. It also returns
the recipe's nutrition totals. Those totals repeat on each join row. Return
them once per recipe object instead of adding them together across rows.

Pasha's matching code still groups the rows by recipe and builds the frontend's
matching recipe objects. Count each required ingredient once. Match pantry
names after trimming spaces and ignoring case. Only positive quantities count.
Leave pantry items with a known date before the comparison date out of the
on-hand list. Keep a date equal to the comparison date in the list. A null date
means unknown; it does not prove freshness.

```text
matchPercentage = (required ingredients on hand / total required ingredients) * 100
```

`expected_recipe_matches.json` lists the expected results for the ready demo on
November 13, 2026. Tomatoes are expired in that fixture, so Tomato Pasta has
two of its three ingredients on hand and a 66.67% match. Round percentages to
two decimal places. This match checks ingredient presence, not the amount
available or unit conversions.

## Files and checks

`schema.sql` documents the five tables. The database already contains them.
Run CREATE TABLE statements only in a new, empty database, one at a time.
The SQL files have a name, date, and description at the top. When pasting a
query into Access SQL View, copy only the CREATE TABLE or SELECT statement.

`starter_data.json` lists the complete demo records. `expansion_data.json`
contains the records used by the upgrade script, with ingredient names so it
can look up the current IDs.

The supplied `database_verification.json` records the ready demo's file checks.
Jackcess reopened the Access file and checked the five tables, date and
currency values, original record preservation, AutoNumber IDs, and the three
enforced relationships.

The 43 Python tests passed. They check queries, API responses, date handling,
expired-price filtering, backups, and a repeatable upgrade using a SQLite test
database with a fake ODBC driver. They do not test Microsoft's Access driver.
The Windows ODBC upgrade and checks still need to be run on the Windows
computer. The scripts above provide that check.

Optional Python tests in a separate test environment:

```powershell
python -m pip install -r requirements-test.txt
python -m unittest discover -s tests -v
```

Keep local `.venv` folders, Python caches, Access lock files, local `.env`
files, and database backups out of GitHub. The `.gitignore` includes those
rules. Coordinate database changes with the team before merging.

## References

- [Microsoft: ALTER TABLE](https://support.microsoft.com/en-us/access/alter-table-statement)
- [Microsoft: Access SQL CREATE TABLE](https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/create-table-statement-microsoft-access-sql)
- [Microsoft: Access data types](https://support.microsoft.com/en-us/access/introduction-to-data-types-and-field-properties)
- [Microsoft: Access table relationships](https://support.microsoft.com/en-us/access/guide-to-table-relationships)
- [Microsoft: SQL editor comment support](https://support.microsoft.com/en-us/access/use-the-monaco-sql-query-editor)
- [pyodbc: connecting to Microsoft Access](https://github.com/mkleehammer/pyodbc/wiki/Connecting-to-Microsoft-Access)
- [Jackcess: working with Access files](https://jackcess.sourceforge.io/cookbook.html)
