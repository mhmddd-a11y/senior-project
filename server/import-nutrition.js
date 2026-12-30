import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db from './db.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const csvPath = path.resolve(process.argv[2] || path.join(here, 'food_nutrition.csv'));

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') { field += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { row.push(field.trim()); field = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some(value => value !== '')) rows.push(row);
      row = []; field = '';
    } else field += char;
  }
  if (field || row.length) { row.push(field.trim()); rows.push(row); }
  return rows;
}

if (!fs.existsSync(csvPath)) throw new Error(`CSV file not found: ${csvPath}`);
const [header, ...rows] = parseCsv(fs.readFileSync(csvPath, 'utf8'));
const columns = new Map(header.map((name, index) => [name, index]));
const required = ['name', 'calories_per_100g', 'protein_per_100g', 'carbs_per_100g', 'fat_per_100g', 'source'];
const missing = required.filter(name => !columns.has(name));
if (missing.length) throw new Error(`CSV is missing columns: ${missing.join(', ')}`);

const insertFood = db.prepare(`INSERT INTO food_items
  (name, calories_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g, nutrition_source)
  VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT(name) DO UPDATE SET
    calories_per_100g = excluded.calories_per_100g,
    protein_per_100g = excluded.protein_per_100g,
    carbs_per_100g = excluded.carbs_per_100g,
    fat_per_100g = excluded.fat_per_100g,
    nutrition_source = excluded.nutrition_source`);

let imported = 0;
const saveRows = db.transaction(() => {
  for (const values of rows) {
    const get = name => values[columns.get(name)] ?? '';
    const name = get('name').toLowerCase().trim();
    if (!name) continue;
    const numbers = required.slice(1, 5).map(column => Number(get(column)));
    if (numbers.some(value => !Number.isFinite(value) || value < 0)) throw new Error(`Invalid nutrition numbers for "${name}".`);
    const source = get('source');
    if (!source) throw new Error(`Add a source for "${name}".`);
    insertFood.run(name, ...numbers, source);
    imported++;
  }
});
saveRows();
console.log(`Imported ${imported} foods into ${path.join(here, 'data', 'nourish.sqlite')}`);
