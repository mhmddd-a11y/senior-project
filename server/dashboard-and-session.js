// Shared calculations, dashboard data, and login-session helpers.
import { createHash, randomBytes } from 'node:crypto';
import db from './db.js';

export function getCalorieGoal(height, weight, age, sex) {
  const sexValue = sex === 'male' ? 5 : -161;
  const calories = (10 * weight + 6.25 * height - 5 * age + sexValue) * 1.2;
  return Math.min(10000, Math.max(500, Math.round(calories / 50) * 50));
}

export function getDashboard(userId) {
  const goal = db.prepare('SELECT calories, water_glasses FROM goals WHERE user_id = ?').get(userId);
  const meals = db.prepare(`
    SELECT m.id, m.name, m.meal_type, m.logged_at,
      n.calories AS kcal, n.protein_g AS protein, n.carbs_g AS carbs, n.fat_g AS fat
    FROM meals m JOIN nutrition n ON n.meal_id = m.id
    WHERE m.user_id = ? ORDER BY m.logged_at, m.id
  `).all(userId);
  const weights = db.prepare(`
    SELECT weight_kg AS value, logged_at FROM weight_logs
    WHERE user_id = ? ORDER BY logged_at DESC, id DESC LIMIT 7
  `).all(userId).reverse();
  const water = db.prepare(`
    SELECT COALESCE(SUM(amount_ml), 0) AS ml FROM water_logs
    WHERE user_id = ? AND date(logged_at, 'localtime') = date('now', 'localtime')
  `).get(userId).ml;
  const profile = db.prepare(
    'SELECT height_cm, weight_kg, age_years, sex FROM users WHERE id = ?'
  ).get(userId);
  const latest = db.prepare(`
    SELECT weight_kg AS value FROM weight_logs
    WHERE user_id = ? ORDER BY logged_at DESC, id DESC LIMIT 1
  `).get(userId);
  const weight = profile?.weight_kg != null ? Number(profile.weight_kg) : latest?.value ?? 68.4;

  return {
    goal: goal.calories,
    waterGoal: goal.water_glasses,
    water: Math.floor(water / 250),
    weight,
    heightCm: profile?.height_cm == null ? null : Number(profile.height_cm),
    ageYears: profile?.age_years == null ? null : Number(profile.age_years),
    sex: profile?.sex ?? null,
    profileComplete: profile?.height_cm != null && profile?.weight_kg != null &&
      profile?.age_years != null && profile?.sex != null,
    meals: meals.map(m => ({
      ...m, id: Number(m.id), kcal: Number(m.kcal), protein: Number(m.protein),
      carbs: Number(m.carbs), fat: Number(m.fat),
      details: `${m.meal_type} · ${new Date(m.logged_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`,
      emoji: '🥗',
    })),
    weights: weights.length ? weights.map(p => ({
      value: Number(p.value),
      day: new Date(`${p.logged_at.replace(' ', 'T')}Z`).toLocaleDateString('en', { weekday: 'short' }),
    })) : [{ day: 'Today', value: weight }],
  };
}

export function readToken(req) {
  const cookie = req.headers.cookie?.split(';').map(p => p.trim())
    .find(p => p.startsWith('nourish_session='));
  return cookie?.slice('nourish_session='.length);
}

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export async function startSession(userId, res) {
  const token = randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    .toISOString().slice(0, 19).replace('T', ' ');
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .run(hashToken(token), userId, expires);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie',
    `nourish_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 24 * 60 * 60}${secure}`);
}

