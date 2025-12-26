const axios = require('axios');

// In-memory cache for API results
const ingredientCache = new Map();
const CACHE_TTL = 60 * 60 * 1000; // 1 hour in milliseconds

const ALLERGEN_DATABASE = {
  // Dairy
  'mozzarella cheese': ['milk'], 'mozzarella': ['milk'], 'cheddar': ['milk'],
  'parmesan': ['milk'], 'cheese': ['milk'], 'feta cheese': ['milk'], 'feta': ['milk'],
  'blue cheese': ['milk'], 'cream': ['milk'], 'butter': ['milk'], 'milk': ['milk'],
  'white sauce': ['milk'], 'cream cheese': ['milk'],
  
  // Gluten
  'dough': ['gluten', 'wheat'], 'bread': ['gluten', 'wheat'], 'flour': ['gluten', 'wheat'],
  'pasta': ['gluten', 'wheat'], 'croutons': ['gluten', 'wheat'], 'noodles': ['gluten', 'wheat'],
  'sausage': ['gluten'],
  
  // Eggs
  'egg': ['eggs'], 'eggs': ['eggs'], 'mayonnaise': ['eggs'],
  
  // Fish & Seafood
  'anchovies': ['fish'], 'salmon': ['fish'], 'tuna': ['fish'], 'fish': ['fish'],
  'shrimp': ['shellfish', 'crustaceans'], 'prawns': ['shellfish', 'crustaceans'],
  'crab': ['shellfish', 'crustaceans'], 'lobster': ['shellfish', 'crustaceans'],
  'crab meat': ['shellfish', 'crustaceans'],
  
  // Nuts
  'almonds': ['tree nuts'], 'almond': ['tree nuts'], 'walnuts': ['tree nuts'],
  'cashews': ['tree nuts'], 'cashew': ['tree nuts'], 'hazelnuts': ['tree nuts'],
  'hazelnut': ['tree nuts'], 'pine nuts': ['tree nuts'], 'coconut': ['tree nuts'],
  'peanuts': ['peanuts'], 'peanut': ['peanuts'], 'peanut sauce': ['peanuts'],
  'crushed peanuts': ['peanuts'],
  
  // Soy
  'soy sauce': ['soy', 'wheat', 'gluten'], 'tofu': ['soy'], 'soy': ['soy'],
  
  // Other allergens
  'sesame': ['sesame'], 'hummus': ['sesame'], 'tahini': ['sesame'],
  'celery': ['celery'], 'mustard': ['mustard'],
  'wine': ['sulphites'], 'capers': ['sulphites'],
  
  // No allergens
  'tomato sauce': [], 'tomato': [], 'basil': [], 'oregano': [], 'garlic': [],
  'onion': [], 'onions': [], 'red onions': [], 'green onions': [],
  'mushrooms': [], 'olives': [], 'black olives': [], 'kalamata olives': [],
  'spinach': [], 'lettuce': [], 'cucumber': [], 'cucumbers': [],
  'cherry tomatoes': [], 'bell pepper': [], 'green peppers': [],
  'cilantro': [], 'chicken': [], 'pork': [], 'pepperoni': [],
  'banana': [], 'banana slices': [], 'chocolate chips': [],
  'sunflower seeds': [], 'coconut flakes': [],
  
  // Special cases - explicitly no gluten
  'rice noodles': [], 'rice': [],
  'gluten-free dough': [], 'almond flour crust': ['tree nuts'],
  'cashew cheese': ['tree nuts'], // Plant-based, not milk!
};

class AllergenService {
  normalizeIngredient(ingredient) {
    return ingredient.toLowerCase().trim().replace(/\s+/g, ' ');
  }

  async searchOpenFoodFacts(ingredient) {
    try {
      const response = await axios.get('https://world.openfoodfacts.org/cgi/search.pl', {
        params: {
          search_terms: ingredient,
          search_simple: 1,
          action: 'process',
          json: 1,
          page_size: 5,
          fields: 'allergens_tags'
        },
        timeout: 5000
      });

      const products = response.data?.products || [];
      const allergens = new Set();

      products.forEach(product => {
        if (product.allergens_tags) {
          product.allergens_tags.forEach(tag => {
            const allergen = tag.replace(/^[a-z]{2}:/, '');
            allergens.add(allergen.toLowerCase());
          });
        }
      });

      return { found: products.length > 0, allergens: Array.from(allergens) };
    } catch (error) {
      return { found: false, allergens: [] };
    }
  }

  getLocalAllergens(ingredient) {
    const normalized = this.normalizeIngredient(ingredient);
    
    // Direct match only - more strict, will produce unrecognized ingredients
    if (ALLERGEN_DATABASE.hasOwnProperty(normalized)) {
      return { found: true, allergens: [...ALLERGEN_DATABASE[normalized]] };
    }

    // Partial match - only match if key is fully contained as a word
    // This is stricter: "tomato sauce" won't match "tomato" 
    for (const [key, allergens] of Object.entries(ALLERGEN_DATABASE)) {
      // Only match if the ingredient exactly contains the key (with word boundaries)
      const keyRegex = new RegExp(`\\b${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (keyRegex.test(normalized)) {
        return { found: true, allergens: [...allergens] };
      }
    }

    return { found: false, allergens: [] };
  }

  async getIngredientAllergens(ingredient) {
    const normalized = this.normalizeIngredient(ingredient);
    
    // Check cache first
    const cached = ingredientCache.get(normalized);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return { ...cached.result, ingredient, fromCache: true };
    }

    // Try local database first (no cache needed - instant lookup)
    const localResult = this.getLocalAllergens(normalized);
    if (localResult.found) {
      const result = {
        ingredient,
        allergens: localResult.allergens,
        recognized: true
      };
      // Cache the result
      ingredientCache.set(normalized, { result, timestamp: Date.now() });
      return result;
    }

    // Try API (this is slow - cache is important here!)
    const apiResult = await this.searchOpenFoodFacts(ingredient);
    if (apiResult.found && apiResult.allergens.length > 0) {
      const result = {
        ingredient,
        allergens: apiResult.allergens,
        recognized: true
      };
      // Cache the API result
      ingredientCache.set(normalized, { result, timestamp: Date.now() });
      return result;
    }

    // Cache unrecognized ingredients too (to avoid repeated API calls)
    const result = {
      ingredient,
      allergens: [],
      recognized: false
    };
    ingredientCache.set(normalized, { result, timestamp: Date.now() });
    return result;
  }

  // Clear cache (useful for testing or manual refresh)
  clearCache() {
    ingredientCache.clear();
    console.log('Allergen cache cleared');
  }

  // Get cache stats
  getCacheStats() {
    return {
      size: ingredientCache.size,
      entries: Array.from(ingredientCache.keys())
    };
  }

  normalizeAllergens(allergens) {
    const map = { 'eggs': 'egg', 'tree nuts': 'nuts', 'crustaceans': 'shellfish' };
    const normalized = new Set();
    allergens.forEach(a => normalized.add(map[a.toLowerCase()] || a.toLowerCase()));
    return Array.from(normalized).sort();
  }
}

module.exports = new AllergenService();
