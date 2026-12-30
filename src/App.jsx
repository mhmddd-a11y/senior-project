import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Apple, ArrowDown, ArrowRight, Camera, Check, ChevronDown, CircleHelp, Droplets, Flame, Leaf, LogOut, MessageCircle, Plus, Send, Sparkles, Trash2, Upload, Weight, X } from 'lucide-react';
import axios from 'axios';

const emptyDashboard = { goal: 2100, waterGoal: 8, water: 0, weight: 68.4, meals: [], weights: [], profileComplete: false };
const api = axios.create({ withCredentials: true });
const request = async (url, options = {}) => {
  try {
    const response = await api.request({
      url,
      method: options.method || 'GET',
      headers: options.headers,
      data: options.body instanceof FormData
        ? options.body
        : options.body
          ? JSON.parse(options.body)
          : undefined,
    });
    return response.data;
  } catch (error) {
    throw new Error(error.response?.data?.error || error.message || 'Something went wrong. Please try again.');
  }
};
const num = (value) => Number(value || 0);
const calories = (value) => Math.round(num(value)).toLocaleString();

function ContactForm() {
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  async function submitContact(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setSubmitting(true);
    setFeedback(null);
    try {
      await request('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fields.get('name'),
          email: fields.get('email'),
          message: fields.get('message'),
        }),
      });
      form.reset();
      setFeedback({ type: 'success', text: 'Your message was saved. Thank you for reaching out.' });
    } catch (error) {
      setFeedback({ type: 'error', text: error.message });
    } finally {
      setSubmitting(false);
    }
  }

  return <form className="contact-form" onSubmit={submitContact}>
    <label>Name<input required name="name" maxLength="80" placeholder="Your name"/></label>
    <label>Email<input required type="email" name="email" maxLength="254" placeholder="you@example.com"/></label>
    <label>Message<textarea required name="message" minLength="5" maxLength="5000" rows="5" placeholder="How can we help?"/></label>
    <button className="primary-button" type="submit" disabled={submitting}>{submitting ? 'Savingâ€¦' : 'Send message'} <ArrowRight size={15}/></button>
    {feedback && <p className={`contact-feedback ${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.text}</p>}
  </form>;
}

function PublicPage({ page }) {
  const contact = page === 'contact';
  return <main className="public-page">
    <header className="public-header">
      <a className="brand public-brand" href="/"><span className="brand-icon"><Leaf size={19}/></span>nourish<span className="brand-dot">.</span></a>
      <nav className="public-nav" aria-label="Public navigation">
        <a className={!contact && page === 'about' ? 'active' : ''} href="/about">About</a>
        <a className={contact ? 'active' : ''} href="/contact">Contact</a>
      </nav>
      <a className="secondary-button" href="/">Open app <ArrowRight size={15}/></a>
    </header>
    {contact ? <section className="public-content contact-layout">
      <div>
        <div className="eyebrow">Letâ€™s talk</div>
        <h1>Contact Nourish</h1>
        <p className="public-lede">Have a question, feedback, or a nutrition-project idea? Send us a note.</p>
        <div className="contact-details">
          <div><span>Email</span><a href="mailto:mhmdkanbar42@gmail.com">mhmdkanbar42@gmail.com</a></div>
          <div><span>Based in</span><strong>Lebanon</strong></div>
        </div>
      </div>
      <ContactForm/>
    </section> : <section className="public-content about-layout">
      <div className="about-copy">
        <div className="eyebrow">A calmer way to track</div>
        <h1>Know what nourishes you.</h1>
        <p className="public-lede">Nourish brings meals, hydration, weight, and everyday nutrition into one clear daily view.</p>
        <a className="primary-button" href="/">Start tracking <ArrowRight size={15}/></a>
      </div>
      <div className="about-feature">
        <span className="about-leaf"><Leaf size={28}/></span>
        <blockquote>â€œSmall choices become habits. Habits become a healthier everyday.â€</blockquote>
      </div>
    </section>}
    <footer className="public-footer"><span>Nourish</span><span>Simple tools for mindful nutrition.</span></footer>
  </main>;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [auth, setAuth] = useState({ name: '', email: '', password: '' });
  const [dashboard, setDashboard] = useState(emptyDashboard);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profile, setProfile] = useState({ heightCm: '', weightKg: '', ageYears: '', sex: '' });
  const [weightOpen, setWeightOpen] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [scan, setScan] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [portions, setPortions] = useState({});
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([{ role: 'assistant', content: 'Hi! Ask me a question about food or nutrition.' }]);
  const [chatBusy, setChatBusy] = useState(false);
  const fileInput = useRef(null);
  const uploadInput = useRef(null);
  const messageEnd = useRef(null);
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const activePage = pathname === '/about' ? 'about' : pathname === '/contact' ? 'contact' : pathname === '/progress' ? 'progress' : pathname === '/diary' || pathname === '/food-diary' ? 'diary' : 'today';

  const loadDashboard = async () => {
    const data = await request('/api/dashboard');
    setDashboard(data);
    if (!data.profileComplete) {
      setProfile({ heightCm: data.heightCm ?? '', weightKg: data.weight ?? '', ageYears: data.ageYears ?? '', sex: data.sex ?? '' });
      setProfileOpen(true);
    }
    return data;
  };

  useEffect(() => {
    request('/api/auth/me').then(async result => {
      setUser(result.user);
      await loadDashboard();
    }).catch(err => {
      if (!/sign in|not signed/i.test(err.message)) setError(err.message);
    }).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    messageEnd.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatBusy]);

  const totals = useMemo(() => (dashboard.meals || []).reduce((sum, meal) => ({
    kcal: sum.kcal + num(meal.kcal), protein: sum.protein + num(meal.protein), carbs: sum.carbs + num(meal.carbs), fat: sum.fat + num(meal.fat),
  }), { kcal: 0, protein: 0, carbs: 0, fat: 0 }), [dashboard.meals]);
  const caloriePercent = dashboard.goal ? Math.min(100, Math.round(totals.kcal / dashboard.goal * 100)) : 0;
  const weightHistory = (dashboard.weights || []).slice(-7);
  const weightValues = weightHistory.map(point => num(point.value));
  const weightMin = Math.min(...weightValues);
  const weightSpread = Math.max(...weightValues) - weightMin;
  const weightChartPoints = weightHistory.map((point, index) => {
    const x = weightHistory.length < 2 ? 300 : 30 + index * 540 / (weightHistory.length - 1);
    const y = weightSpread ? 145 - (num(point.value) - weightMin) / weightSpread * 100 : 95;
    return { ...point, x, y };
  });

  async function handleAuth(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const result = await request(`/api/auth/${authMode === 'register' ? 'register' : 'login'}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(auth),
      });
      setUser(result.user); await loadDashboard(); setAuth(current => ({ ...current, password: '' }));
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function logout() {
    await request('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null); setAccountMenuOpen(false); setDashboard(emptyDashboard); setChatMessages([{ role: 'assistant', content: 'Hi! Ask me a question about food or nutrition.' }]);
  }

  async function saveProfile(event) {
    event.preventDefault(); setBusy(true);
    try {
      const result = await request('/api/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ heightCm: Number(profile.heightCm), weightKg: Number(profile.weightKg), ageYears: Number(profile.ageYears), sex: profile.sex }) });
      setDashboard(result.dashboard); setProfileOpen(false); setNotice('Profile saved and calorie goal estimated.');
    } catch (err) { setNotice(err.message); }
    finally { setBusy(false); }
  }

  async function saveWeight(event) {
    event.preventDefault();
    try {
      const result = await request('/api/weight', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ weightKg: Number(weightInput) }) });
      setDashboard(result.dashboard); setWeightOpen(false); setNotice('Weight entry saved.');
    } catch (err) { setNotice(err.message); }
  }

  async function saveGoal(event) {
    event.preventDefault();
    try {
      const result = await request('/api/goals', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ calories: Number(goalInput) }) });
      setDashboard(result.dashboard); setGoalOpen(false); setNotice('Calorie goal updated.');
    } catch (err) { setNotice(err.message); }
  }

  async function logWater(add) {
    try {
      const result = await request(add ? '/api/water' : '/api/water/today', { method: add ? 'POST' : 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(add ? { amountMl: 250 } : { glasses: 1 }) });
      setDashboard(result.dashboard);
    } catch (err) { setNotice(err.message); }
  }

  async function analyzeImage(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setNotice('Choose an image file to scan.'); return; }
    setPhoto(file); setPreview(URL.createObjectURL(file)); setScan(null); setScanning(true); setPortions({});
    try {
      const form = new FormData(); form.append('image', file);
      setScan(await request('/api/analyze', { method: 'POST', body: form }));
    } catch (err) { setNotice(err.message); setPhoto(null); setPreview(''); }
    finally { setScanning(false); }
  }

  async function addScannedMeal() {
    const foods = (scan?.foods || []).filter(food => food.nutrition).map(food => {
      const grams = Number(portions[food.classId] ?? 100); const data = food.nutrition.per100g; const factor = grams / 100;
      return { name: food.name, quantity: grams, unit: 'g', calories: data.calories * factor, protein: data.protein * factor, carbs: data.carbs * factor, fat: data.fat * factor };
    }).filter(food => food.quantity > 0);
    if (!foods.length) { setNotice('No detected foods have nutrition data yet.'); return; }
    const sum = foods.reduce((a, f) => ({ calories: a.calories + f.calories, protein: a.protein + f.protein, carbs: a.carbs + f.carbs, fat: a.fat + f.fat }), { calories: 0, protein: 0, carbs: 0, fat: 0 });
    try {
      const result = await request('/api/meals', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: foods.map(food => food.name).join(' + '), ...sum, foods }) });
      setDashboard(result.dashboard); setScan(null); setPreview(''); setPhoto(null); setNotice('Meal added to your meals.');
    } catch (err) { setNotice(err.message); }
  }

  async function deleteMeal(id) {
    try { const result = await request(`/api/meals/${id}`, { method: 'DELETE' }); setDashboard(result.dashboard); }
    catch (err) { setNotice(err.message); }
  }

  async function sendChat(event) {
    event.preventDefault(); const message = chatInput.trim(); if (!message || chatBusy) return;
    const history = [...chatMessages, { role: 'user', content: message }]; setChatMessages(history); setChatInput(''); setChatBusy(true);
    try {
      const result = await request('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: history.slice(-13) }) });
      setChatMessages(items => [...items, { role: 'assistant', content: result.answer }]);
    } catch (err) { setChatMessages(items => [...items, { role: 'assistant', content: err.message }]); }
    finally { setChatBusy(false); }
  }

  if (loading) return <main className="loading-screen"><Leaf size={25}/> Loading Nourishâ€¦</main>;
  if (!user) return <main className="auth-screen"><div className="auth-layout">
    <aside className="auth-story" aria-labelledby="auth-story-title">
      <div className="auth-story-brand"><span className="auth-story-icon"><Leaf size={18}/></span><span>NOURISH / DAILY WELLNESS</span></div>
      <div className="auth-story-copy"><h2 id="auth-story-title">Care for your <em>everyday.</em></h2><p>Keep meals, water, and progress in one calm place.</p></div>
      <div className="auth-art" aria-hidden="true">
        <div className="auth-art-orbits"/>
        <div className="auth-plate"><div className="auth-plate-food"><i/><i/><i/><i/><i/></div><span className="auth-plate-center"><Leaf size={25}/></span></div>
        <div className="auth-note auth-note-one"><span className="auth-note-icon"><Sparkles size={14}/></span><span><small>ONE DAY AT A TIME</small><strong>Small steps add up</strong></span></div>
        <div className="auth-note auth-note-two"><small>YOUR DAILY RHYTHM</small><span className="auth-note-bars"><i/><i/><i/><i/><i/><i/><i/></span><strong>Progress, at your pace</strong></div>
      </div>
      <div className="auth-story-footer"><span/>A little more balance, every day.</div>
    </aside>
    <form className="auth-card" onSubmit={handleAuth}>
    <a className="brand auth-brand" href="#"><span className="brand-icon"><Leaf size={19}/></span>nourish<span className="brand-dot">.</span></a>
    <div className="eyebrow">Your personal nutrition space</div><h1>{authMode === 'login' ? 'Sign in to your account' : 'Create your account'}</h1>
    <p className="muted">{authMode === 'login' ? 'Sign in to continue your nutrition journey.' : 'Build healthier habits, one meal at a time.'}</p>
    {authMode === 'register' && <label>Full name<input required minLength="2" maxLength="60" autoComplete="name" value={auth.name} onChange={e => setAuth({ ...auth, name: e.target.value })}/></label>}
    <label>Email address<input required type="email" maxLength="254" autoComplete="email" value={auth.email} onChange={e => setAuth({ ...auth, email: e.target.value })}/></label>
    <label>Password<input required type="password" minLength={authMode === 'register' ? 8 : undefined} maxLength="128" autoComplete={authMode === 'register' ? 'new-password' : 'current-password'} value={auth.password} onChange={e => setAuth({ ...auth, password: e.target.value })}/></label>
    {error && <p className="error-message">{error}</p>}<button className="primary-button" disabled={busy}>{busy ? 'Please waitâ€¦' : authMode === 'login' ? 'Sign in' : 'Create account'}<ArrowRight size={16}/></button>
    <p className="auth-switch">{authMode === 'login' ? 'New to Nourish?' : 'Already have an account?'} <button type="button" onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setError(''); }}>{authMode === 'login' ? 'Create an account' : 'Sign in'}</button></p>
    </form>
  </div></main>;

  return <div className="app-shell">
    <aside className="sidebar"><a className="brand" href="/"><span className="brand-icon"><Leaf size={19}/></span>nourish<span className="brand-dot">.</span></a>
      <div className="eyebrow sidebar-label">Your space</div><a className={`side-link ${activePage === 'today' ? 'selected' : ''}`} aria-current={activePage === 'today' ? 'page' : undefined} href="/"><Activity size={17}/>Today</a><a className={`side-link ${activePage === 'progress' ? 'selected' : ''}`} aria-current={activePage === 'progress' ? 'page' : undefined} href="/progress"><Weight size={17}/>Progress</a><a className={`side-link ${activePage === 'diary' ? 'selected' : ''}`} aria-current={activePage === 'diary' ? 'page' : undefined} href="/diary"><Apple size={17}/>Meals</a>
      <a className={`side-link ${activePage === 'about' ? 'selected' : ''}`} aria-current={activePage === 'about' ? 'page' : undefined} href="/about"><CircleHelp size={17}/>About</a><a className={`side-link ${activePage === 'contact' ? 'selected' : ''}`} aria-current={activePage === 'contact' ? 'page' : undefined} href="/contact"><MessageCircle size={17}/>Contact</a>
      <div className="sidebar-bottom"><span className="avatar">{user.name?.slice(0, 1).toUpperCase()}</span><div className="account-name"><strong>{user.name}</strong><small>{user.email}</small></div><button className="icon-button" title="Sign out" onClick={logout}><LogOut size={17}/></button></div>
    </aside>
    <nav className="mobile-nav" aria-label="Main navigation">
      <a className={activePage === 'today' ? 'selected' : ''} aria-current={activePage === 'today' ? 'page' : undefined} href="/"><Activity size={18}/><span>Today</span></a>
      <a className={activePage === 'progress' ? 'selected' : ''} aria-current={activePage === 'progress' ? 'page' : undefined} href="/progress"><Weight size={18}/><span>Progress</span></a>
      <a className={activePage === 'diary' ? 'selected' : ''} aria-current={activePage === 'diary' ? 'page' : undefined} href="/diary"><Apple size={18}/><span>Meals</span></a>
      <a className={activePage === 'about' ? 'selected' : ''} aria-current={activePage === 'about' ? 'page' : undefined} href="/about"><CircleHelp size={18}/><span>About</span></a>
      <a className={activePage === 'contact' ? 'selected' : ''} aria-current={activePage === 'contact' ? 'page' : undefined} href="/contact"><MessageCircle size={18}/><span>Contact</span></a>
    </nav>
    <main className="main-area"><header className="topbar"><span className="breadcrumb">Nourish <span>/</span> {activePage === 'diary' ? 'Meals' : activePage === 'progress' ? 'Progress' : activePage === 'about' ? 'About' : activePage === 'contact' ? 'Contact' : 'Your day'}</span><div className="topbar-right"><span className="today-chip">{new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date())}</span><button className="avatar top-avatar" title="Account menu" aria-label="Account menu" aria-expanded={accountMenuOpen} onClick={() => setAccountMenuOpen(open => !open)}>{user.name?.slice(0, 1).toUpperCase()}</button>{accountMenuOpen && <div className="account-menu"><strong>{user.name}</strong><small>{user.email}</small><button onClick={logout}><LogOut size={15}/> Sign out</button></div>}</div></header>
      <div className="page-content">
        {activePage === 'today' && <><div className="welcome-row"><div><div className="eyebrow">Today</div><h1>Your day</h1><p className="muted">Meals, water, and weight at a glance.</p></div><button className="secondary-button" onClick={() => window.print()}>Print daily summary <ArrowRight size={15}/></button></div>
        <section className="hero-grid">
          <article className="card calorie-card"><div className="card-heading"><div><div className="eyebrow">Today's calories</div><h2>{calories(totals.kcal)} <small>kcal</small></h2></div><div className="calorie-icon"><Flame size={21}/></div></div><div className="progress-track"><span style={{ width: `${caloriePercent}%` }}/></div><div className="calorie-footer"><span>{caloriePercent}% of daily goal &middot; {calories(Math.max(0, dashboard.goal - totals.kcal))} kcal remaining</span><button className="text-button" onClick={() => { setGoalInput(String(dashboard.goal)); setGoalOpen(true); }}>Daily goal: {calories(dashboard.goal)} <ChevronDown size={14}/></button></div>
            <div className="macro-grid">{[['Protein', totals.protein, 120], ['Carbs', totals.carbs, 220], ['Fat', totals.fat, 70]].map(([label, value, target]) => <div className="macro" key={label}><div><span>{label}</span><strong>{num(value).toFixed(0)}<small> / {target}g</small></strong></div><div className="macro-track"><span style={{ width: `${Math.min(100, num(value) / target * 100)}%` }}/></div></div>)}</div>
          </article>
          <article className="card scanner-card"><div className="eyebrow"><Camera size={13}/> Food scanner</div><h2>What's on your plate?</h2><p className="muted">Scan a meal photo and add it to your meals.</p><div className="scanner-actions"><button className="primary-button scan-button" onClick={() => fileInput.current?.click()}><Camera size={17}/> Take a photo</button><button className="secondary-button" onClick={() => uploadInput.current?.click()}><Upload size={16}/> Upload photo</button></div><input ref={fileInput} type="file" accept="image/*" capture="environment" hidden onChange={e => { analyzeImage(e.target.files?.[0]); e.target.value = ''; }}/><input ref={uploadInput} type="file" accept="image/*" hidden onChange={e => { analyzeImage(e.target.files?.[0]); e.target.value = ''; }}/><small className="hint">Photos are analyzed by your local food model.</small></article>
        </section>
        <section className="dashboard-lower-grid">
          <article className="card recent-card">
            <header className="dashboard-card-heading">
              <div><div className="eyebrow">Meals</div><h2>Recent meals</h2></div>
              <a className="text-button" href="/diary">View meals <ArrowRight size={14}/></a>
            </header>
            {dashboard.meals?.length ? <div className="recent-meal-list">{[...dashboard.meals].slice(-3).reverse().map(meal => <div className="recent-meal-row" key={meal.id}><span className="meal-icon"><Apple size={17}/></span><div className="meal-name"><strong>{meal.name}</strong><small>{meal.details}</small></div><strong className="meal-kcal">{calories(meal.kcal)} <small>kcal</small></strong></div>)}</div> : <div className="recent-empty"><span className="meal-icon"><Apple size={17}/></span><div><strong>No meals logged yet</strong><small>Add a meal photo to start today's diary.</small></div><button className="text-button" onClick={() => uploadInput.current?.click()}>Choose a photo <ArrowRight size={14}/></button></div>}
          </article>
          <article className="card habits-card">
            <header className="dashboard-card-heading">
              <div><div className="eyebrow">Your routine</div><h2>Daily habits</h2></div>
              <a className="text-button" href="/progress">Progress <ArrowRight size={14}/></a>
            </header>
            <div className="habit-row">
              <span className="soft-icon"><Droplets size={17}/></span>
              <div className="habit-copy"><div className="habit-meta"><strong>Water</strong><small>{dashboard.water} / {dashboard.waterGoal} glasses</small></div><div className="habit-track"><span style={{ width: `${Math.min(100, dashboard.waterGoal ? dashboard.water / dashboard.waterGoal * 100 : 0)}%` }}/></div></div>
              <button className="habit-add" aria-label="Add a glass of water" onClick={() => logWater(true)}><Plus size={16}/></button>
            </div>
            <div className="habit-row weight-habit">
              <span className="soft-icon"><Weight size={17}/></span>
              <div className="habit-copy"><div className="habit-meta"><strong>Weight</strong><small>{num(dashboard.weight).toFixed(1)} kg</small></div></div>
              <button className="text-button" onClick={() => { setWeightInput(String(dashboard.weight || '')); setWeightOpen(true); }}>Log</button>
            </div>
          </article>
        </section>
        </>}
        {activePage === 'progress' && <><div className="welcome-row"><div><div className="eyebrow">Your health trends</div><h1>Progress</h1><p className="muted">Track your weight and daily hydration.</p></div></div>
        <section className="stats-grid"><article className="card stat-card"><div className="card-heading"><div className="stat-title"><span className="soft-icon"><Weight size={17}/></span><div><h3>Weight</h3><small className="muted">Recent check-ins</small></div></div><button className="text-button" onClick={() => { setWeightInput(String(dashboard.weight || '')); setWeightOpen(true); }}><Plus size={15}/> Log</button></div><div className="stat-value">{num(dashboard.weight).toFixed(1)} <small>kg</small></div><div className="weight-points">{weightHistory.map((point, index) => <span key={index} title={`${point.day}: ${point.value} kg`} style={{ height: `${25 + Math.max(0, Math.min(75, num(point.value) - 50))}%` }}/>)}</div></article>
          <article className="card stat-card"><div className="card-heading"><div className="stat-title"><span className="soft-icon blue"><Droplets size={17}/></span><div><h3>Hydration</h3><small className="muted">A sip at a time</small></div></div><button className="text-button" onClick={() => logWater(true)}><Plus size={15}/> Add water</button></div><div className="stat-value">{dashboard.water} <small>/ {dashboard.waterGoal} glasses</small></div><div className="glass-row">{Array.from({ length: Math.min(12, dashboard.waterGoal || 8) }, (_, i) => <button key={i} className={`glass ${i < dashboard.water ? 'filled' : ''}`} title={i < dashboard.water ? 'Remove one glass' : 'Add one glass'} onClick={() => logWater(i >= dashboard.water)}><Droplets size={17}/></button>)}</div></article></section>
        <section className="card weight-history-card"><header className="weight-history-header"><div><div className="eyebrow">Your recent records</div><h2>Weight over time</h2></div><span className="weight-history-latest"><Weight size={14}/>{num(dashboard.weight).toFixed(1)} kg latest</span></header><div className="weight-chart-wrap"><svg className="weight-chart" viewBox="0 0 600 180" role="img" aria-label="Recent weight values, from oldest to newest"><line x1="30" x2="570" y1="45" y2="45"/><line x1="30" x2="570" y1="95" y2="95"/><line x1="30" x2="570" y1="145" y2="145"/>{weightChartPoints.length > 1 && <polyline points={weightChartPoints.map(point => `${point.x},${point.y}`).join(' ')}/>}{weightChartPoints.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r="5"/> )}</svg><div className="weight-chart-labels">{weightChartPoints.map((point, index) => <span key={index}>{point.day}</span>)}</div></div><p className="weight-history-note">Day-to-day changes are normal. Look for patterns over time.</p></section>
        </>}
        {activePage === 'diary' && <><div className="welcome-row"><div><div className="eyebrow">Meals</div><h1>Meals</h1><p className="muted">Review your meals and add a new entry.</p></div></div>
        <section className="card diary-card"><div className="diary-header"><div><div className="eyebrow">Your meals</div><h2>Meals <span className="count-pill">{dashboard.meals?.length || 0}</span></h2></div><button className="secondary-button" onClick={() => uploadInput.current?.click()}><Plus size={16}/> Add meal</button></div>
          {!dashboard.meals?.length ? <div className="empty-state"><span className="empty-illustration"><Apple size={24}/></span><strong>No meals yet</strong><p className="muted">Scan a meal photo to add your first meal.</p><button className="text-button" onClick={() => uploadInput.current?.click()}>Choose a photo <ArrowRight size={14}/></button></div> : <div className="meal-list">{[...dashboard.meals].slice(-8).reverse().map(meal => <article className="meal-row" key={meal.id}><span className="meal-icon"><Apple size={18}/></span><div className="meal-name"><strong>{meal.name}</strong><small>{meal.details}</small></div><div className="meal-macros"><span>{num(meal.protein).toFixed(0)}g protein</span><span>{num(meal.carbs).toFixed(0)}g carbs</span><span>{num(meal.fat).toFixed(0)}g fat</span></div><strong className="meal-kcal">{calories(meal.kcal)} <small>kcal</small></strong><button className="icon-button delete-button" title="Remove meal" onClick={() => deleteMeal(meal.id)}><Trash2 size={15}/></button></article>)}</div>}
          <div className="diary-footer"><CircleHelp size={15}/> Nutrition values are estimates. Use them as a general guide.</div>
        </section>
        </>}
        {activePage === 'about' && <><div className="welcome-row"><div><div className="eyebrow">A calmer way to track</div><h1>About Nourish</h1><p className="muted">Meals, hydration, weight, and everyday nutrition in one clear daily view.</p></div></div>
          <section className="about-intro-grid">
            <article className="card info-page-card"><span className="about-leaf"><Leaf size={28}/></span><h2>Know what nourishes you.</h2><p className="muted">Nourish helps you understand your everyday habits and build a healthier routine, one small choice at a time.</p></article>
            <article className="card about-rhythm-card"><div className="eyebrow">A steady rhythm</div><h2>Small check-ins add up.</h2><p className="muted">See meals, water, and progress together, then choose the next step that works for you.</p><div className="about-rhythm-art" aria-hidden="true"><span className="about-rhythm-orbit"/><div className="about-rhythm-widget"><small>YOUR ROUTINE</small><div className="about-rhythm-pills"><i/><i/><i/></div><div className="about-rhythm-bars"><i/><i/><i/><i/><i/><i/><i/></div></div><span className="about-rhythm-leaf"><Leaf size={17}/></span></div></article>
          </section>
          <section className="about-feature-grid" aria-label="What you can track">
            <article className="card about-feature-card"><span className="about-feature-icon"><Apple size={18}/></span><h3>Meals</h3><p>Keep meal notes and estimated nutrition together in your diary.</p></article>
            <article className="card about-feature-card"><span className="about-feature-icon hydration"><Droplets size={18}/></span><h3>Hydration</h3><p>Log glasses of water and check in on your daily goal.</p></article>
            <article className="card about-feature-card"><span className="about-feature-icon progress"><Weight size={18}/></span><h3>Progress</h3><p>Record weight check-ins and notice how your routine changes.</p></article>
          </section>
        </>}
        {activePage === 'contact' && <><div className="welcome-row"><div><div className="eyebrow">Letâ€™s talk</div><h1>Contact Nourish</h1><p className="muted">Have a question, feedback, or a nutrition-project idea? Send us a note.</p></div></div><section className="contact-layout app-contact-layout"><div className="contact-side"><div className="contact-details"><div><span>Email</span><a href="mailto:mhmdkanbar42@gmail.com">mhmdkanbar42@gmail.com</a></div><div><span>Based in</span><strong>Lebanon</strong></div></div><div className="contact-art-card" aria-hidden="true"><span className="contact-art-orbit"/><span className="contact-art-bubble"><i/><i/><i/></span><span className="contact-art-leaf contact-art-leaf-one"/><span className="contact-art-leaf contact-art-leaf-two"/><span className="contact-art-dot contact-art-dot-one"/><span className="contact-art-dot contact-art-dot-two"/></div></div><ContactForm/></section></>}
        <footer className="page-footer">Nourish &middot; A calmer way to understand your nutrition</footer>
      </div>
    </main>
    <button className="chat-launcher" aria-label="Open nutrition assistant" onClick={() => setChatOpen(!chatOpen)}><MessageCircle size={21}/></button>
    {chatOpen && <section className="chat-panel"><header className="chat-header"><span className="soft-icon"><Sparkles size={17}/></span><div><strong>Nutrition assistant</strong><small>Ask a question about food</small></div><button className="icon-button" onClick={() => setChatOpen(false)}><X size={17}/></button></header><div className="chat-messages">{chatMessages.map((message, i) => <div key={i} className={`chat-bubble ${message.role}`}>{message.content}</div>)}{chatBusy && <div className="chat-bubble assistant">Thinking...</div>}<div ref={messageEnd}/></div><form className="chat-form" onSubmit={sendChat}><input aria-label="Ask Nourish" placeholder="Message Nourish..." value={chatInput} onChange={e => setChatInput(e.target.value)}/><button className="primary-button" disabled={!chatInput.trim() || chatBusy}><Send size={16}/></button></form><small className="chat-disclaimer">AI answers can be inaccurate and are not medical advice.</small></section>}
    {notice && <div className="toast"><Check size={16}/>{notice}<button className="icon-button" onClick={() => setNotice('')}><X size={14}/></button></div>}
    {scanning && <div className="modal-backdrop"><div className="modal scan-loading"><span className="spinner"/><h2>Scanning your meal...</h2><p className="muted">The local model is identifying food in the photo.</p></div></div>}
    {scan && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setScan(null)}><section className="modal scan-modal"><button className="modal-close" onClick={() => setScan(null)}><X size={18}/></button><div className="scan-preview">{preview && <img src={preview} alt="Meal to scan"/>}</div><div className="eyebrow">Foods detected</div><h2>Your plate, identified</h2><p className="muted">FoodSeg103 estimates from the image. Set each portion in grams.</p><div className="detected-list">{scan.foods?.length ? scan.foods.map(food => <div className="detected-food" key={food.classId}><div><strong>{food.name}</strong><small>{Math.round(food.confidence * 100)}% confidence &middot; {food.areaPercent}% of photo</small></div>{food.nutrition ? <label><input type="number" min="1" max="2000" value={portions[food.classId] ?? 100} onChange={e => setPortions(current => ({ ...current, [food.classId]: e.target.value }))}/> g</label> : <small>Nutrition not in database</small>}</div>) : <p>No food categories detected. Try a clearer photo of the plate.</p>}</div><p className="hint">Image area does not tell us serving weight. Nutrition data is matched by food name.</p><button className="primary-button full-button" disabled={!scan.foods?.some(food => food.nutrition)} onClick={addScannedMeal}><Check size={16}/> Add meal to diary</button></section></div>}
    {profileOpen && <div className="modal-backdrop"><form className="modal small-modal" onSubmit={saveProfile}><div className="eyebrow">Profile setup</div><h2>Set your calorie goal</h2><p className="muted">Enter your details to estimate a daily target.</p><label>Height (cm)<input required type="number" min="50" max="250" value={profile.heightCm} onChange={e => setProfile({ ...profile, heightCm: e.target.value })}/></label><label>Weight (kg)<input required type="number" min="20" max="400" step="0.1" value={profile.weightKg} onChange={e => setProfile({ ...profile, weightKg: e.target.value })}/></label><label>Age (18 to 100)<input required type="number" min="18" max="100" value={profile.ageYears} onChange={e => setProfile({ ...profile, ageYears: e.target.value })}/></label><label>Gender<select required value={profile.sex} onChange={e => setProfile({ ...profile, sex: e.target.value })}><option value="">Choose one</option><option value="female">Female</option><option value="male">Male</option></select></label><p className="hint">Estimate assumes sedentary activity. It is not medical advice.</p><button className="primary-button full-button" disabled={busy}>{busy ? 'Saving...' : 'Save profile and calculate'}</button></form></div>}
    {weightOpen && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setWeightOpen(false)}><form className="modal small-modal" onSubmit={saveWeight}><button type="button" className="modal-close" onClick={() => setWeightOpen(false)}><X size={18}/></button><div className="eyebrow">Progress check-in</div><h2>Log your weight</h2><label>Weight (kg)<input required type="number" min="20" max="400" step="0.1" value={weightInput} onChange={e => setWeightInput(e.target.value)}/></label><button className="primary-button full-button">Save weight</button></form></div>}
    {goalOpen && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setGoalOpen(false)}><form className="modal small-modal" onSubmit={saveGoal}><button type="button" className="modal-close" onClick={() => setGoalOpen(false)}><X size={18}/></button><div className="eyebrow">Your daily target</div><h2>Calorie goal</h2><label>Calories per day<input required type="number" min="500" max="10000" step="50" value={goalInput} onChange={e => setGoalInput(e.target.value)}/></label><button className="primary-button full-button">Save goal</button></form></div>}
  </div>;
}
