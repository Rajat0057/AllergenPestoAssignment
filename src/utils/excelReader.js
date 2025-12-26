const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');

// Cache for Excel file data
const fileCache = new Map();

class ExcelReader {
  static validateFile(filePath) {
    const absolutePath = path.resolve(filePath);
    
    // Check if file exists
    if (!fs.existsSync(absolutePath)) {
      return { valid: false, error: `File not found: ${absolutePath}` };
    }

    // Check file extension
    const ext = path.extname(absolutePath).toLowerCase();
    if (!['.xlsx', '.xls'].includes(ext)) {
      return { valid: false, error: 'File must be an Excel file (.xlsx or .xls)' };
    }

    try {
      // Try to read the workbook to validate it's a proper Excel file
      const workbook = XLSX.readFile(absolutePath);
      const stats = fs.statSync(absolutePath);
      
      return {
        valid: true,
        details: {
          sheets: workbook.SheetNames.length,
          sheetNames: workbook.SheetNames,
          fileSize: stats.size,
          lastModified: stats.mtime
        }
      };
    } catch (error) {
      return { valid: false, error: `Invalid Excel file: ${error.message}` };
    }
  }

  static readRecipes(filePath) {
    const absolutePath = path.resolve(filePath);
    
    if (!fs.existsSync(absolutePath)) {
      throw new Error(`Excel file not found: ${absolutePath}`);
    }

    // Check cache - invalidate if file was modified
    const stats = fs.statSync(absolutePath);
    const cached = fileCache.get(absolutePath);
    
    if (cached && cached.mtime.getTime() === stats.mtime.getTime()) {
      console.log(`[Cache HIT] Using cached data for ${path.basename(absolutePath)}`);
      return cached.recipes;
    }

    console.log(`[Cache MISS] Reading Excel file: ${path.basename(absolutePath)}`);

    const workbook = XLSX.readFile(absolutePath);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rawData = XLSX.utils.sheet_to_json(sheet);

    if (rawData.length === 0) {
      throw new Error('Excel file is empty');
    }

    // Group ingredients by recipe
    const recipesMap = new Map();

    rawData.forEach(row => {
      const product = row['Product'];
      const ingredient = row['Ingredients'];

      if (!product || !ingredient) return;

      const productName = String(product).trim();
      const ingredientName = String(ingredient).trim();

      if (!recipesMap.has(productName)) {
        recipesMap.set(productName, {
          recipe_name: productName,
          ingredients: []
        });
      }

      const recipe = recipesMap.get(productName);
      if (!recipe.ingredients.includes(ingredientName)) {
        recipe.ingredients.push(ingredientName);
      }
    });

    const recipes = Array.from(recipesMap.values());

    // Cache the result with file modification time
    fileCache.set(absolutePath, { recipes, mtime: stats.mtime });

    return recipes;
  }

  // Clear file cache
  static clearCache() {
    fileCache.clear();
    console.log('Excel file cache cleared');
  }
}

module.exports = ExcelReader;
