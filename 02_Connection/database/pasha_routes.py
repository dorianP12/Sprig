"""Shane Ducusin
10/10/2026
Proof of Concept

This file adds the API routes that save a pantry item and load the saved
inventory from Access.

Replace the old /api/test-ingredient route in main.py, then add:
    from pasha_routes import router
    app.include_router(router)

Keep this file, sprig_database.py, and SprigDatabase.accdb beside main.py.
Register these routes once in the existing backend.
"""

import logging
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator

from sprig_database import SprigDatabaseError, add_inventory_item, get_inventory

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


class IngredientInput(BaseModel):
    name: str = Field(min_length=1, max_length=150)

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value


@router.post("/test-ingredient", status_code=200)
def save_ingredient(item: IngredientInput) -> dict[str, Any]:
    try:
        saved = add_inventory_item(item.name)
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
