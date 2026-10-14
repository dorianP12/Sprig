/*
Shane Ducusin
10/10/2026
Proof of Concept

This file defines the four database tables, their keys, and the relationships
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
    CONSTRAINT [PK_UserInventory] PRIMARY KEY ([inventoryID])
);

CREATE TABLE [Recipe] (
    [recipeID] COUNTER,
    [recipeTitle] TEXT(150) NOT NULL,
    [prepTime] LONG NOT NULL,
    [difficulty] TEXT(50) NOT NULL,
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
