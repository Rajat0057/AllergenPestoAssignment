const express = require('express');
const router = express.Router();
const path = require('path');
const recipeService = require('../services/recipeService');

// POST /process-recipes - Process recipes from Excel file
router.post('/process-recipes', async (req, res, next) => {
  try {
    const filePath = path.join(process.cwd(), 'data', 'Recipes.xlsx');
    const result = await recipeService.processExcelFile(filePath);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

module.exports = router;

