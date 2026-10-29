# Sprig — AI-Assisted Meal Planner

Sprig helps you cook with what you already have. Tell Sprig what's in your pantry and it
suggests recipes you can make right now, shows how close each recipe is, and builds a
grocery list (with store price comparison) for whatever you're missing.

Built by **Nimbus Consulting** for CIS-2790 (College of DuPage):
- Dorian — front end (React Native / Expo)
- Pasha — backend (Python / FastAPI)
- Shane — database (Microsoft Access via ODBC)

## How it works
- The app (React Native) talks to a FastAPI backend over HTTP.
- The backend reads/writes a Microsoft Access database (`SprigDatabase.accdb`) with pyodbc.
- Recipe matches are computed on the server: match % = round(ingredients on hand / ingredients required × 100).

## What's in the app
- **Inventory** — your pantry, live from the backend. Add an item and matches update.
- **Recipes** — live recipe matches with match %, prep time, difficulty, and what's on hand vs. missing. Refreshes every time you open the tab.
- **Home, For You, Grocery** — placeholders for the beta (grocery list + store price comparison coming).

## Run it locally (Windows)
Backend:
1. Install Python 3 and the Microsoft Access ODBC driver.
2. `pip install fastapi pydantic pyodbc uvicorn`
3. From the project folder: `uvicorn main_pasha:app --port 8000`
4. Check: open http://localhost:8000/api/health — it reports the database connection and pantry count.

App:
1. Install Node.js, then in the project folder: `npm install`
2. `npx expo start`, press `a` for the Android emulator.
3. The emulator reaches the backend at http://10.0.2.2:8000.

## Notes
- Grocery prices in the beta are clearly labeled sample data (seeded in the database); the comparison logic is real and ready for a live price feed.
- The demo database ships with an 8-item starter pantry and 3 recipes; the catalog grows to about 10 recipes for the beta.
- Resetting the demo database: stop the backend, replace the working `SprigDatabase.accdb` with the pristine copy from `01_Database/database/`, restart the backend.
- Backend entry point is currently `main_pasha.py`; a rename to `main.py` is a possible later cleanup, and the run command above uses the current name.
- A `requirements.txt` for the backend is in progress; until it lands, step 2 above installs the same four packages directly.
