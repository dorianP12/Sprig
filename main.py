from fastapi import FastAPI
from pydantic import BaseModel
from typing import List

app = FastAPI(title="Sprig PoC API")

class TestIngredient(BaseModel):
    name: str

class InventoryRequest(BaseModel):
    items: List[str]

# PoC recipe book: each recipe with its FULL ingredient list.
# This stands in for the database for now. When Pasha's pyodbc work is
# ready, only the inside of get_recommendations() changes - the request
# and response shapes below are the locked contract the app depends on.
RECIPE_BOOK = [
    {
        "id": 101,
        "title": "Spinach & Feta Omelette",
        "ingredients": ["Eggs", "Baby Spinach", "Feta Cheese"],
    },
    {
        "id": 102,
        "title": "Garlic Butter Pasta",
        "ingredients": ["Pasta", "Butter", "Garlic"],
    },
]

@app.get("/api/health")
def health_check():
    return {"status": "Sprig backend is running!"}

@app.post("/api/test-ingredient")
def test_ingredient(item: TestIngredient):
    # Minimal PoC response confirming data receipt
    return {
        "status": "success",
        "received": item.name,
        "message": f"Successfully processed '{item.name}' on Python backend!"
    }


@app.post("/api/recommendations")
def get_recommendations(payload: InventoryRequest):
    # Normalize the pantry once (lowercase, trimmed) so matching is fair:
    # "garlic" typed on the phone should match "Garlic" in a recipe.
    pantry_names = {item.strip().lower() for item in payload.items}

    recommendations = []
    for recipe in RECIPE_BOOK:
        on_hand = [ing for ing in recipe["ingredients"] if ing.lower() in pantry_names]
        missing = [ing for ing in recipe["ingredients"] if ing.lower() not in pantry_names]
        # Team formula: matchPercentage = round(onHand / totalRequired * 100)
        match = round(len(on_hand) / len(recipe["ingredients"]) * 100)
        recommendations.append({
            "id": recipe["id"],
            "title": recipe["title"],
            "matchPercentage": match,
            "onHand": on_hand,
            "missing": missing,
        })

    # Best matches first
    recommendations.sort(key=lambda r: r["matchPercentage"], reverse=True)

    return {
        "status": "success",
        "submitted_inventory": payload.items,
        "recommendations": recommendations,
    }
