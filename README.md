# Nourish

Nourish is a nutrition tracking web app. It includes account sign-in, a meal diary, calorie and hydration goals, weight tracking, food photo classification, and an optional AI chat assistant. The interface is built with React and Vite; the API uses Express and a local SQLite database.

## Run locally

Requirements:

- Node.js 22 or later
- Python 3.10-3.12 for the photo classification service

Install the JavaScript and Python dependencies, then start the app:

```powershell
npm install
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm run dev
```

Open the Vite URL shown in the terminal, usually `http://localhost:5173`. The API runs on port 3001 by default. The first API start creates `server/data/nourish.sqlite` and initializes the database.

The photo classification service needs the FoodSeg103 model weights at `server/model/best_model.pth` and the labels in `server/model/category_id.txt`. The weights file is large and is ignored by Git, so it must be provided separately. The web app and API can run without the weights, but photo classification will not be available. The model service runs locally on the CPU.

## Configure the AI assistant

The optional chat assistant sends questions to the Gemini API. Copy `.env.example` to `.env`, set `GEMINI_API_KEY`, and restart the API server:

```env
GEMINI_API_KEY=your_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

Keep `.env` private and do not commit it. API use may incur charges. The assistant can provide inaccurate answers and is not medical advice.

## Food nutrition data

The app uses `server/food_nutrition.csv` to add nutrition entries to SQLite. Each entry should match a label in `server/model/category_id.txt`. Record calories, protein, carbohydrates, and fat per 100 g, and identify the food-data source in the CSV. Nutrition values and food forms should match as closely as possible.

Import the CSV with:

```powershell
npm run import:nutrition
```

The importer writes to `server/data/nourish.sqlite`. Local database files are ignored by Git.

## Deployment

`render.yaml` contains a Render service configuration. It builds the frontend and serves it with the Express API. The configuration disables local photo classification for the hosted service. Set `GEMINI_API_KEY` as a secret in the hosting service if the chat assistant is enabled. Check the hosting provider’s current limits and data-persistence settings before using it with real user data.

## Data and limitations

Each account has its own meals, goals, weight entries, and water logs. Passwords are hashed with Node’s `scrypt`; the server uses an HTTP-only session cookie. The local SQLite database is stored under `server/data/` and is not included in Git.

Calorie targets use the Mifflin–St Jeor equation with a sedentary activity multiplier of 1.2, then round to the nearest 50 kcal. The estimate uses age, sex, height, and weight. It is a general estimate, not medical advice.

The photo model predicts food categories and image area. Image area is not portion weight. Users enter portion grams, and the app estimates nutrition from the matching database entry. The included nutrition CSV has limited starter data; results are only available for foods with entries.

This project is intended for learning and demonstration. Before handling real or sensitive data, review the authentication, hosting, privacy, and security requirements for the intended use.
