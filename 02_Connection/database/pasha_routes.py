"""Shane Ducusin
11/13/2026
Proof of Concept

This file adds the API routes that save a pantry item and load the saved
inventory from Access. It also reads recipes with nutrition totals, store
prices for the Grocery tab, and pantry expiry dates.

Replace the old /api/test-ingredient route in main.py, then add:
    from pasha_routes import router
    app.include_router(router)

Keep this file, sprig_database.py, and SprigDatabase.accdb beside main.py.
Register these routes once in the existing backend.
"""

import logging
from datetime import date
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field, field_validator

from sprig_database import (
    SprigDatabaseError, add_inventory_item, get_inventory,
    get_recipes, get_store_prices, get_expiring_inventory,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


class IngredientInput(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    expiryDate: date | None = None

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value


@router.post("/test-ingredient", status_code=200)
def save_ingredient(item: IngredientInput) -> dict[str, Any]:
    try:
        saved = add_inventory_item(item.name, expiry_date=item.expiryDate)
    except SprigDatabaseError as exc:
        logger.exception("Unable to save ingredient to Access")
        raise HTTPException(status_code=503, detail="The inventory database is unavailable.") from exc
    return {
        "message": f"{saved['ingredientName']} saved to inventory",
        "name": saved["ingredientName"],
        "item": saved,
    }


@router.get("/inventory", status_code=200)
def load_inventory() -> list[dict[str, Any]]:
    try:
        return get_inventory()
    except SprigDatabaseError as exc:
        logger.exception("Unable to load inventory from Access")
        raise HTTPException(status_code=503, detail="The inventory database is unavailable.") from exc


@router.get("/recipes")
def load_recipes():
    try:
        return get_recipes()
    except SprigDatabaseError as exc:
        logger.exception("Unable to load recipes from Access")
        raise HTTPException(status_code=503, detail="The recipe database is unavailable.") from exc


@router.get("/store-prices")
def load_store_prices(
    ingredientID: int | None = Query(default=None, ge=1),
    includeExpired: bool = False,
    onDate: date | None = None,
):
    try:
        return get_store_prices(
            ingredient_id=ingredientID, include_expired=includeExpired, on_date=onDate,
        )
    except SprigDatabaseError as exc:
        logger.exception("Unable to load store prices from Access")
        raise HTTPException(status_code=503, detail="Store prices are unavailable.") from exc


@router.get("/inventory/expiring")
def load_expiring_inventory(
    days: int = Query(default=3, ge=0, le=365), onDate: date | None = None,
):
    try:
        return get_expiring_inventory(days=days, on_date=onDate)
    except SprigDatabaseError as exc:
        logger.exception("Unable to load pantry expiry dates")
        raise HTTPException(status_code=503, detail="The inventory database is unavailable.") from exc
