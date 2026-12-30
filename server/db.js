import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(here, 'data');
fs.mkdirSync(dataDir, { recursive: true });

const nativeDb = new DatabaseSync(path.join(dataDir, 'nourish.sqlite'));
const db = {
  prepare: nativeDb.prepare.bind(nativeDb),
  exec: nativeDb.exec.bind(nativeDb),
  pragma: (sql) => nativeDb.exec(`PRAGMA ${sql}`),
  transaction: (callback) => (...args) => {
    nativeDb.exec('BEGIN IMMEDIATE');
    try { const result = callback(...args); nativeDb.exec('COMMIT'); return result; }
    catch (error) { nativeDb.exec('ROLLBACK'); throw error; }
  },
};
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    display_name TEXT NOT NULL DEFAULT 'Sam Morgan',
    email TEXT UNIQUE,
    password_hash TEXT,
    password_salt TEXT,
    height_cm REAL,
    age_years INTEGER,
    sex TEXT,
    weight_kg REAL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS goals (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    calories INTEGER NOT NULL DEFAULT 2100,
    water_glasses INTEGER NOT NULL DEFAULT 8,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS meals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    meal_type TEXT NOT NULL DEFAULT 'Meal',
    logged_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    image_name TEXT
  );
  CREATE TABLE IF NOT EXISTS food_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    calories_per_100g REAL,
    protein_per_100g REAL,
    carbs_per_100g REAL,
    fat_per_100g REAL,
    nutrition_source TEXT
  );
  CREATE TABLE IF NOT EXISTS meal_foods (
    meal_id INTEGER NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
    food_item_id INTEGER NOT NULL REFERENCES food_items(id),
    quantity REAL NOT NULL DEFAULT 1,
    unit TEXT NOT NULL DEFAULT 'serving',
    PRIMARY KEY (meal_id, food_item_id)
  );
  CREATE TABLE IF NOT EXISTS nutrition (
    meal_id INTEGER PRIMARY KEY REFERENCES meals(id) ON DELETE CASCADE,
    calories REAL NOT NULL DEFAULT 0,
    protein_g REAL NOT NULL DEFAULT 0,
    carbs_g REAL NOT NULL DEFAULT 0,
    fat_g REAL NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS weight_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    weight_kg REAL NOT NULL,
    logged_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS water_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount_ml INTEGER NOT NULL DEFAULT 250,
    logged_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS contact_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  INSERT OR IGNORE INTO users (id, display_name) VALUES (1, 'Sam Morgan');
  INSERT OR IGNORE INTO goals (user_id, calories, water_glasses) VALUES (1, 2100, 8);
`);

// Add authentication columns when upgrading an older demo database.
const userColumns = new Set(db.prepare('PRAGMA table_info(users)').all().map(column => column.name));
for (const [column, type] of [['email', 'TEXT'], ['password_hash', 'TEXT'], ['password_salt', 'TEXT'], ['height_cm', 'REAL'], ['age_years', 'INTEGER'], ['sex', 'TEXT'], ['weight_kg', 'REAL']]) {
  if (!userColumns.has(column)) db.exec(`ALTER TABLE users ADD COLUMN ${column} ${type}`);
}
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email) WHERE email IS NOT NULL');

// Add nutrition columns to databases created before the food catalog existed.
const foodColumns = new Set(db.prepare('PRAGMA table_info(food_items)').all().map(column => column.name));
for (const [column, type] of [['calories_per_100g', 'REAL'], ['protein_per_100g', 'REAL'], ['carbs_per_100g', 'REAL'], ['fat_per_100g', 'REAL'], ['nutrition_source', 'TEXT']]) {
  if (!foodColumns.has(column)) db.exec(`ALTER TABLE food_items ADD COLUMN ${column} ${type}`);
}
db.prepare(`INSERT INTO food_items
  (name, calories_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g, nutrition_source)
  VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT(name) DO UPDATE SET
    calories_per_100g = COALESCE(food_items.calories_per_100g, excluded.calories_per_100g),
    protein_per_100g = COALESCE(food_items.protein_per_100g, excluded.protein_per_100g),
    carbs_per_100g = COALESCE(food_items.carbs_per_100g, excluded.carbs_per_100g),
    fat_per_100g = COALESCE(food_items.fat_per_100g, excluded.fat_per_100g),
    nutrition_source = COALESCE(food_items.nutrition_source, excluded.nutrition_source)`)
  .run('apple', 52, 0.26, 13.81, 0.17, 'USDA FoodData Central, raw apple with skin; values per 100 g');

if (db.prepare('SELECT COUNT(*) AS count FROM meals WHERE user_id = ?').get(1).count === 0) {
  const insertMeal = db.prepare('INSERT INTO meals (user_id, name, meal_type) VALUES (1, ?, ?)');
  const insertNutrition = db.prepare('INSERT INTO nutrition (meal_id, calories, protein_g, carbs_g, fat_g) VALUES (?, ?, ?, ?, ?)');
  for (const [name, type, calories, protein, carbs, fat] of [
    ['Avocado toast & eggs', 'Breakfast', 420, 22, 38, 19],
    ['Salmon grain bowl', 'Lunch', 645, 42, 58, 24],
  ]) {
    const meal = insertMeal.run(name, type);
    insertNutrition.run(meal.lastInsertRowid, calories, protein, carbs, fat);
  }
  const insertWeight = db.prepare('INSERT INTO weight_logs (user_id, weight_kg) VALUES (1, ?)');
  for (const weight of [69.2, 69.0, 68.8, 68.7, 68.6, 68.4, 68.4]) insertWeight.run(weight);
  const insertWater = db.prepare('INSERT INTO water_logs (user_id, amount_ml) VALUES (1, 250)');
  for (let i = 0; i < 5; i++) insertWater.run();
}

export default db;
