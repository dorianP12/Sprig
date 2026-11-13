/*
Shane Ducusin
11/13/2026
Proof of Concept

This file defines the five database tables, their keys, and the relationships
that connect recipes to ingredients. In Access SQL View, paste only the
CREATE TABLE statements, one at a time, into a new empty database.
*/

CREATE TABLE [IngredientCatalog] (
    [ingredientID] COUNTER,
    [name] TEXT(150) NOT NULL,
    [category] TEXT(50) NOT NULL,
    CONSTRAINT [PK_IngredientCatalog] PRIMARY KEY ([ingredientID])
);

CREATE TABLE [UserInventory] (
    [inventoryID] COUNTER,
    [ingredientName] TEXT(150) NOT NULL,
    [quantity] DOUBLE NOT NULL,
    [unitOfMeasure] TEXT(40) NOT NULL,
    [expiryDate] DATETIME,
    CONSTRAINT [PK_UserInventory] PRIMARY KEY ([inventoryID])
);

CREATE TABLE [Recipe] (
    [recipeID] COUNTER,
    [recipeTitle] TEXT(150) NOT NULL,
    [prepTime] LONG NOT NULL,
    [difficulty] TEXT(50) NOT NULL,
    [calories] DOUBLE,
    [protein] DOUBLE,
    [carbs] DOUBLE,
    [fat] DOUBLE,
    CONSTRAINT [PK_Recipe] PRIMARY KEY ([recipeID])
);

CREATE TABLE [RecipeIngredient] (
    [recipeIngredientID] COUNTER,
    [recipeID] LONG NOT NULL,
    [ingredientID] LONG NOT NULL,
    [requiredQuantity] DOUBLE NOT NULL,
    [unitOfMeasure] TEXT(40) NOT NULL,
    CONSTRAINT [PK_RecipeIngredient] PRIMARY KEY ([recipeIngredientID]),
    CONSTRAINT [UQ_RecipeIngredient_Recipe_Ingredient] UNIQUE ([recipeID], [ingredientID]),
    CONSTRAINT [FK_RecipeIngredient_Recipe]
        FOREIGN KEY ([recipeID]) REFERENCES [Recipe] ([recipeID]),
    CONSTRAINT [FK_RecipeIngredient_IngredientCatalog]
        FOREIGN KEY ([ingredientID]) REFERENCES [IngredientCatalog] ([ingredientID])
);

CREATE TABLE [StorePrice] (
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
);
