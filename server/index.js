import 'dotenv/config';
import axios from 'axios';
import cors from 'cors';
import express from 'express';
import multer from 'multer';
import path from 'node:path';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import db from './db.js';
import { getCalorieGoal, getDashboard, readToken, hashToken, startSession } from './dashboard-and-session.js';

const app = express();
const port = Number(process.env.PORT || 3001);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });
const passwordHash = promisify(scrypt);
const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');

app.use(cors({ credentials: true, origin: /^http:\/\/(localhost|127\.0\.0\.1):51\d{2}$/ }));
app.use(express.json({ limit: '1mb' }));

// Find the signed-in user from the session cookie.
app.use('/api', (req, _res, next) => {
  const token = readToken(req);
  if (token) {
    const user = db.prepare(`
      SELECT users.id, users.display_name, users.email
      FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = ? AND sessions.expires_at > datetime('now')
    `).get(hashToken(token));
    if (user) req.userId = Number(user.id), req.authUser = {
      id: Number(user.id), name: user.display_name, email: user.email,
    };
  }
  next();
});

function loginRequired(req, res, next) {
  if (!req.userId) return res.status(401).json({ error: 'Please sign in to continue.' });
  next();
}

app.post('/api/auth/register', async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (name.length < 2 || name.length > 60) return res.status(400).json({ error: 'Name must be between 2 and 60 characters.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (password.length < 8 || password.length > 128) return res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
  try {
    const salt = randomBytes(16).toString('hex');
    const hash = (await passwordHash(password, salt, 64)).toString('hex');
    const createUser = db.transaction(() => {
      const result = db.prepare(
        'INSERT INTO users (display_name, email, password_hash, password_salt) VALUES (?, ?, ?, ?)'
      ).run(name, email, hash, salt);
      const userId = Number(result.lastInsertRowid);
      db.prepare('INSERT INTO goals (user_id) VALUES (?)').run(userId);
      return userId;
    });
    const userId = createUser();
    await startSession(userId, res);
    res.status(201).json({ user: { id: userId, name, email } });
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') return res.status(409).json({ error: 'An account with this email already exists.' });
    console.error('Account registration failed:', error.message);
    res.status(500).json({ error: 'Could not create your account. Please try again.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (password.length > 128) return res.status(401).json({ error: 'Email or password is incorrect.' });
  const user = db.prepare(
    'SELECT id, display_name, email, password_hash, password_salt FROM users WHERE email = ?'
  ).get(email);
  if (!user?.password_hash || !user.password_salt) return res.status(401).json({ error: 'Email or password is incorrect.' });
  const entered = await passwordHash(password, user.password_salt, 64);
  const saved = Buffer.from(user.password_hash, 'hex');
  if (entered.length !== saved.length || !timingSafeEqual(entered, saved)) return res.status(401).json({ error: 'Email or password is incorrect.' });
  await startSession(Number(user.id), res);
  res.json({ user: { id: Number(user.id), name: user.display_name, email: user.email } });
});

app.post('/api/auth/logout', (req, res) => {
  const token = readToken(req);
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  res.setHeader('Set-Cookie', 'nourish_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  res.json({ ok: true });
});
app.get('/api/auth/me', (req, res) => req.authUser
  ? res.json({ user: req.authUser }) : res.status(401).json({ error: 'Not signed in.' }));
app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.post('/api/contact', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (name.length < 2 || name.length > 80) return res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (message.length < 5 || message.length > 5000) return res.status(400).json({ error: 'Message must be between 5 and 5,000 characters.' });
  db.prepare('INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)').run(name, email, message);
  res.status(201).json({ ok: true });
});
app.use('/api', loginRequired);
app.get('/api/dashboard', (req, res) => res.json(getDashboard(req.userId)));

app.post('/api/chat', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'Add GEMINI_API_KEY to .env and restart the server.' });
  const messages = req.body.messages;
  if (!Array.isArray(messages) || !messages.length || messages.length > 13) return res.status(400).json({ error: 'Send a message to start chatting.' });
  const input = messages.map(m => ['user', 'assistant'].includes(m?.role) &&
    typeof m.content === 'string' && m.content.trim() && m.content.length <= 4000
    ? { role: m.role, content: m.content.trim() } : null);
  if (input.some(m => !m) || input.at(-1)?.role !== 'user') return res.status(400).json({ error: 'The chat messages are invalid.' });
  try {
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const response = await axios.post(url, {
      systemInstruction: { parts: [{ text: 'You are Nourish, a friendly nutrition assistant. Answer briefly and clearly. Do not diagnose or prescribe. Recommend a health professional for personal medical concerns.' }] },
      contents: input.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      generationConfig: { maxOutputTokens: 500 },
    }, { headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' } });
    const answer = response.data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
    if (!answer) return res.status(502).json({ error: 'The AI assistant returned an empty answer.' });
    res.json({ answer });
  } catch (error) {
    console.error('Gemini chat failed:', error.response?.data?.error?.message || error.message);
    res.status(502).json({ error: 'The AI assistant could not answer right now. Please try again.' });
  }
});

app.get('/api/foods/nutrition', (req, res) => {
  const name = String(req.query.name || '').trim().toLowerCase();
  const food = db.prepare(`
    SELECT name, calories_per_100g AS calories, protein_per_100g AS protein,
      carbs_per_100g AS carbs, fat_per_100g AS fat, nutrition_source AS source
    FROM food_items WHERE lower(name) = ?
  `).get(name);
  if (!food || food.calories == null) return res.status(404).json({ error: 'Nutrition not found for this food yet.' });
  res.json({ ...food, per100g: { calories: food.calories, protein: food.protein, carbs: food.carbs, fat: food.fat } });
});

app.put('/api/goals', (req, res) => {
  const calories = Number(req.body.calories);
  if (!Number.isInteger(calories) || calories < 500 || calories > 10000) return res.status(400).json({ error: 'Calories must be between 500 and 10,000.' });
  db.prepare('UPDATE goals SET calories = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(calories, req.userId);
  res.json({ ok: true, dashboard: getDashboard(req.userId) });
});

app.post('/api/meals', (req, res) => {
  const { name, mealType = 'Meal', calories, protein, carbs, fat, foods = [] } = req.body;
  const values = [Number(calories), Number(protein), Number(carbs), Number(fat)];
  if (typeof name !== 'string' || !name.trim() || values.some(v => !Number.isFinite(v) || v < 0)) return res.status(400).json({ error: 'Provide a meal name and valid nutrition values.' });
  const save = db.transaction(() => {
    const meal = db.prepare('INSERT INTO meals (user_id, name, meal_type) VALUES (?, ?, ?)').run(req.userId, name.trim(), String(mealType).slice(0, 32));
    const mealId = Number(meal.lastInsertRowid);
    db.prepare('INSERT INTO nutrition (meal_id, calories, protein_g, carbs_g, fat_g) VALUES (?, ?, ?, ?, ?)').run(mealId, ...values);
    for (const food of foods) {
      if (typeof food?.name !== 'string' || !food.name.trim()) continue;
      const item = db.prepare('INSERT INTO food_items (name) VALUES (?) ON CONFLICT(name) DO UPDATE SET name = excluded.name RETURNING id').get(food.name.trim());
      db.prepare('INSERT OR REPLACE INTO meal_foods (meal_id, food_item_id, quantity, unit) VALUES (?, ?, ?, ?)').run(mealId, item.id, Number(food.quantity) || 1, String(food.unit || 'serving'));
    }
    return mealId;
  });
  res.status(201).json({ ok: true, id: save(), dashboard: getDashboard(req.userId) });
});

app.delete('/api/meals/:id', (req, res) => {
  const result = db.prepare('DELETE FROM meals WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.userId);
  if (!result.changes) return res.status(404).json({ error: 'Meal not found.' });
  res.json({ ok: true, dashboard: getDashboard(req.userId) });
});

app.post('/api/profile', (req, res) => {
  const height = Number(req.body.heightCm), weight = Number(req.body.weightKg);
  const age = Number(req.body.ageYears), sex = req.body.sex;
  if (!Number.isFinite(height) || height < 50 || height > 250) return res.status(400).json({ error: 'Height must be between 50 and 250 cm.' });
  if (!Number.isFinite(weight) || weight < 20 || weight > 400) return res.status(400).json({ error: 'Weight must be between 20 and 400 kg.' });
  if (!Number.isInteger(age) || age < 18 || age > 100) return res.status(400).json({ error: 'Age must be a whole number between 18 and 100.' });
  if (!['female', 'male'].includes(sex)) return res.status(400).json({ error: 'Choose female or male.' });
  const save = db.transaction(() => {
    const old = db.prepare('SELECT weight_kg FROM users WHERE id = ?').get(req.userId)?.weight_kg;
    db.prepare('UPDATE users SET height_cm = ?, weight_kg = ?, age_years = ?, sex = ? WHERE id = ?').run(height, weight, age, sex, req.userId);
    if (old == null || Number(old) !== weight) db.prepare('INSERT INTO weight_logs (user_id, weight_kg) VALUES (?, ?)').run(req.userId, weight);
    db.prepare('UPDATE goals SET calories = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(getCalorieGoal(height, weight, age, sex), req.userId);
  });
  save();
  res.json({ ok: true, dashboard: getDashboard(req.userId) });
});

app.post('/api/weight', (req, res) => {
  const weight = Number(req.body.weightKg);
  if (!Number.isFinite(weight) || weight < 20 || weight > 400) return res.status(400).json({ error: 'Weight must be between 20 and 400 kg.' });
  const save = db.transaction(() => {
    const profile = db.prepare('SELECT height_cm, weight_kg, age_years, sex FROM users WHERE id = ?').get(req.userId);
    db.prepare('UPDATE users SET weight_kg = ? WHERE id = ?').run(weight, req.userId);
    if (profile.weight_kg == null || Number(profile.weight_kg) !== weight) db.prepare('INSERT INTO weight_logs (user_id, weight_kg) VALUES (?, ?)').run(req.userId, weight);
    if (profile.height_cm != null && profile.age_years != null && profile.sex != null) db.prepare('UPDATE goals SET calories = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(getCalorieGoal(Number(profile.height_cm), weight, Number(profile.age_years), profile.sex), req.userId);
  });
  save();
  res.status(201).json({ ok: true, dashboard: getDashboard(req.userId) });
});

app.post('/api/water', (req, res) => {
  const amount = Number(req.body.amountMl ?? 250);
  if (!Number.isInteger(amount) || amount < 1 || amount > 2000) return res.status(400).json({ error: 'Water amount must be between 1 and 2,000 ml.' });
  db.prepare('INSERT INTO water_logs (user_id, amount_ml) VALUES (?, ?)').run(req.userId, amount);
  res.status(201).json({ ok: true, dashboard: getDashboard(req.userId) });
});

app.delete('/api/water/today', (req, res) => {
  const count = Number(req.body.glasses ?? 1);
  if (!Number.isInteger(count) || count < 1 || count > 32) return res.status(400).json({ error: 'Invalid glass count.' });
  const remove = db.transaction(() => {
    const logs = db.prepare(`
      SELECT id, amount_ml FROM water_logs WHERE user_id = ?
      AND date(logged_at, 'localtime') = date('now', 'localtime') ORDER BY logged_at DESC
    `).all(req.userId);
    let left = count * 250;
    for (const log of logs) {
      if (left <= 0) break;
      db.prepare('DELETE FROM water_logs WHERE id = ?').run(log.id);
      left -= log.amount_ml;
    }
  });
  remove();
  res.json({ ok: true, dashboard: getDashboard(req.userId) });
});

app.post('/api/analyze', upload.single('image'), async (req, res) => {
  if (process.env.ENABLE_FOOD_MODEL === 'false') return res.status(503).json({ error: 'Photo scanning is turned off.' });
  if (!req.file) return res.status(400).json({ error: 'Upload a meal photo first.' });
  try {
    const response = await axios.post('http://127.0.0.1:3002/predict', req.file.buffer, {
      headers: { 'Content-Type': req.file.mimetype },
    });
    const foods = (response.data.foods || []).map(food => {
      const n = db.prepare(`
        SELECT calories_per_100g AS calories, protein_per_100g AS protein,
          carbs_per_100g AS carbs, fat_per_100g AS fat, nutrition_source AS source
        FROM food_items WHERE lower(name) = ?
      `).get(food.name.toLowerCase());
      return { ...food, nutrition: n?.calories == null ? null : {
        per100g: { calories: n.calories, protein: n.protein, carbs: n.carbs, fat: n.fat },
        source: n.source,
      } };
    });
    res.json({ ...response.data, foods, estimate: true });
  } catch (error) {
    if (error.response) return res.status(error.response.status).json(error.response.data);
    console.error('Local model request failed:', error.message);
    res.status(503).json({ error: 'Local food model is not running.' });
  }
});

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(frontend));
  app.get('*', (_req, res, next) => res.sendFile(path.join(frontend, 'index.html'), error => error && next(error)));
}
app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Photo must be smaller than 8 MB.' });
  console.error(error);
  res.status(500).json({ error: 'Unexpected server error.' });
});
app.listen(port, () => console.log(`Nourish API listening on http://localhost:${port}`));
