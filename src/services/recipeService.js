/**
 * Recipe Processing Service
 * Handles the main business logic for processing recipes and generating allergen labels
 */

const ExcelReader = require('../utils/excelReader');
const allergenService = require('./allergenService');

class RecipeService {
  /**
   * Process a single recipe and identify allergens
   * @param {Object} recipe - Recipe object with name and ingredients
   * @param {Object} options - Processing options
   * @returns {Object} Processed recipe with allergen information
   */
  async processRecipe(recipe, options = {}) {
    const { recipe_name, ingredients } = recipe;
    
    const allergens = new Set();
    const flaggedIngredients = {};
    const unrecognizedIngredients = [];
    const ingredientDetails = [];

    // Process each ingredient
    const ingredientPromises = ingredients.map(async (ingredient) => {
      const result = await allergenService.getIngredientAllergens(ingredient, options);
      return result;
    });

    const results = await Promise.all(ingredientPromises);

    // Aggregate results
    results.forEach((result) => {
      ingredientDetails.push(result);

      if (!result.recognized) {
        unrecognizedIngredients.push(result.ingredient);
      } else if (result.allergens.length > 0) {
        // Add to flagged ingredients
        flaggedIngredients[result.ingredient.toLowerCase()] = result.allergens;
        
        // Add to overall allergens
        result.allergens.forEach(allergen => allergens.add(allergen));
      }
    });

    // Normalize and sort allergens
    const normalizedAllergens = allergenService.normalizeAllergens(Array.from(allergens));

    // Generate appropriate message
    let message;
    if (unrecognizedIngredients.length > 0) {
      message = `Some ingredients were not recognized: ${unrecognizedIngredients.join(', ')}. Please verify allergen information manually.`;
    } else if (normalizedAllergens.length === 0) {
      message = 'No common allergens detected in this recipe.';
    } else {
      message = 'Processed successfully.';
    }

    return {
      recipe_name,
      allergens: normalizedAllergens,
      flagged_ingredients: flaggedIngredients,
      unrecognized_ingredients: unrecognizedIngredients,
      message,
      ingredient_count: ingredients.length,
      details: options.includeDetails ? ingredientDetails : undefined
    };
  }

  /**
   * Process multiple recipes concurrently
   * @param {Array} recipes - Array of recipe objects
   * @param {Object} options - Processing options
   * @returns {Object} Processing results
   */
  async processRecipes(recipes, options = {}) {
    const { concurrency = 5 } = options;
    const results = [];
    const errors = [];

    // Process in batches to avoid overwhelming the API
    for (let i = 0; i < recipes.length; i += concurrency) {
      const batch = recipes.slice(i, i + concurrency);
      
      const batchPromises = batch.map(async (recipe, index) => {
        try {
          const result = await this.processRecipe(recipe, options);
          return { success: true, result, index: i + index };
        } catch (error) {
          return {
            success: false,
            error: {
              recipe_name: recipe.recipe_name,
              message: error.message
            },
            index: i + index
          };
        }
      });

      const batchResults = await Promise.all(batchPromises);
      
      batchResults.forEach(({ success, result, error }) => {
        if (success) {
          results.push(result);
        } else {
          errors.push(error);
        }
      });
    }

    return {
      recipes: results,
      errors: errors.length > 0 ? errors : undefined,
      summary: {
        total_recipes: recipes.length,
        processed: results.length,
        failed: errors.length,
        total_allergens_found: this.countUniqueAllergens(results),
        recipes_with_allergens: results.filter(r => r.allergens.length > 0).length,
        recipes_with_unrecognized: results.filter(r => r.unrecognized_ingredients.length > 0).length
      }
    };
  }

  /**
   * Process recipes from an Excel file
   * @param {string} filePath - Path to Excel file
   * @param {Object} options - Processing options
   * @returns {Object} Processing results
   */
  async processExcelFile(filePath, options = {}) {
    // Validate file first
    const validation = ExcelReader.validateFile(filePath);
    
    if (!validation.valid) {
      throw new Error(`Invalid Excel file: ${validation.error}`);
    }

    // Read and parse recipes
    const recipes = ExcelReader.readRecipes(filePath, options);

    if (recipes.length === 0) {
      throw new Error('No recipes found in the Excel file');
    }

    // Process all recipes
    const results = await this.processRecipes(recipes, options);

    return {
      ...results,
      file_info: {
        path: filePath,
        ...validation.details
      }
    };
  }

  /**
   * Count unique allergens across all recipes
   * @param {Array} processedRecipes - Array of processed recipe results
   * @returns {number} Count of unique allergens
   */
  countUniqueAllergens(processedRecipes) {
    const allAllergens = new Set();
    processedRecipes.forEach(recipe => {
      recipe.allergens.forEach(allergen => allAllergens.add(allergen));
    });
    return allAllergens.size;
  }

  /**
   * Get allergen summary across all recipes
   * @param {Array} processedRecipes - Array of processed recipe results
   * @returns {Object} Allergen summary
   */
  getAllergenSummary(processedRecipes) {
    const allergenCounts = {};
    const allergenRecipes = {};

    processedRecipes.forEach(recipe => {
      recipe.allergens.forEach(allergen => {
        allergenCounts[allergen] = (allergenCounts[allergen] || 0) + 1;
        
        if (!allergenRecipes[allergen]) {
          allergenRecipes[allergen] = [];
        }
        allergenRecipes[allergen].push(recipe.recipe_name);
      });
    });

    return {
      allergen_frequency: allergenCounts,
      allergen_recipes: allergenRecipes,
      most_common: Object.entries(allergenCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([allergen, count]) => ({ allergen, count }))
    };
  }

  /**
   * Process a single ingredient and return allergen info
   * @param {string} ingredient - Ingredient name
   * @param {Object} options - Processing options
   * @returns {Object} Ingredient allergen information
   */
  async processIngredient(ingredient, options = {}) {
    const result = await allergenService.getIngredientAllergens(ingredient, options);
    
    return {
      ingredient: result.ingredient,
      allergens: allergenService.normalizeAllergens(result.allergens),
      recognized: result.recognized,
      source: result.source,
      message: result.recognized 
        ? (result.allergens.length > 0 
          ? `Contains allergens: ${result.allergens.join(', ')}`
          : 'No allergens detected')
        : 'Ingredient not recognized. Please verify manually.'
    };
  }
}

module.exports = new RecipeService();

