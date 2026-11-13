/*
Shane Ducusin
11/13/2026
Proof of Concept

This query lists each recipe with the ingredients it needs, including the
required amounts and units. Nutrition totals repeat for each recipe.
In Access SQL View, paste the SELECT statement
without this header.
*/

SELECT
    r.[recipeID], r.[recipeTitle], r.[prepTime], r.[difficulty],
    r.[calories], r.[protein], r.[carbs], r.[fat],
    ri.[recipeIngredientID], i.[ingredientID], i.[name] AS [ingredientName],
    ri.[requiredQuantity], ri.[unitOfMeasure]
FROM ([Recipe] AS r
    INNER JOIN [RecipeIngredient] AS ri ON r.[recipeID] = ri.[recipeID])
    INNER JOIN [IngredientCatalog] AS i ON ri.[ingredientID] = i.[ingredientID]
ORDER BY r.[recipeID], ri.[recipeIngredientID];
