# Allergen Label Generator

A backend service that processes recipes from an Excel file and determines allergens for product labels.

## Features

- Reads recipes from Excel file
- Extracts ingredients for each recipe
- Identifies allergens using local database + Open Food Facts API
- Handles missing/unrecognized ingredients
- Returns structured JSON response

## Project Structure

```
AllergenPestoProject/
├── data/
│   └── Recipes.xlsx        # Input Excel file
├── src/
│   ├── server.js           # Main server
│   ├── services/
│   │   ├── allergenService.js  # Allergen detection
│   │   └── recipeService.js    # Recipe processing
│   └── utils/
│       └── excelReader.js  # Excel file reader
├── package.json
└── README.md
```

## Installation

```bash
cd AllergenPestoProject
npm install
```

## Run the Server

```bash
npm start
```

Server runs on `http://localhost:3000`

## API Endpoint

### POST /process-recipes

Processes recipes from the default Excel file and returns allergen information.

**Request:**
```bash
curl -X POST http://localhost:3000/process-recipes
```

**Response:**
```json
{
  "recipes": [
    {
      "recipe_name": "Margherita",
      "allergens": ["gluten", "milk", "wheat"],
      "flagged_ingredients": {
        "dough": ["gluten", "wheat"],
        "mozzarella cheese": ["milk"]
      },
      "unrecognized_ingredients": [],
      "message": "Processed successfully."
    }
  ]
}
```

## Approach

### Data Processing
1. Read Excel file using `xlsx` library
2. Group ingredients by recipe name
3. Process each ingredient to detect allergens

### Allergen Detection (Multi-layered)
1. **Local Database** (Primary) - Comprehensive mapping of 100+ common ingredients
2. **Open Food Facts API** (Fallback) - For ingredients not in local database
3. **Unrecognized** - Flagged for manual verification

### Edge Cases Handled
- Ingredients with no allergens (tomato sauce, basil, etc.)
- Ambiguous ingredients (partial matching)
- API failures (graceful fallback)
- Missing data in Excel (skipped with warning)

## Potential Improvements

### With More Time
- Add file upload endpoint for custom Excel files
- Implement caching for API responses
- Add more ingredients to local database
- Handle ingredient modifiers (e.g., "gluten-free", "vegan")

### Scaling
- Use Redis for caching across multiple instances
- Implement rate limiting for API protection
- Add database for persistent allergen data
- Use message queues for batch processing

### Additional Features
- Support multiple Excel file formats
- Add confidence scores for allergen detection
- Provide allergen alternatives/substitutes
- Multi-language support

## Technologies

- **Node.js** - Runtime
- **Express** - Web framework
- **xlsx** - Excel file parsing
- **axios** - HTTP client for API calls
