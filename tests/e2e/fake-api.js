// Doublure EN MÉMOIRE de js/data/api.js, utilisée UNIQUEMENT par les tests
// navigateur (Playwright la sert à la place du vrai module). Elle reproduit
// les règles du serveur (objectifs fixes, XP, fin de séance) pour tester l'interface.
import { todayIn, isoDow } from '../logic/dates.js';

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
const now = () => new Date().toISOString();
const fresh = () => ({
  session: null,
  profile: {
    id: 'u1', pseudo: null, timezone: 'Europe/Paris', theme: 'midnight-black', color_mode: 'dark', water_goal_ml: 2500,
    training_weekdays: [1, 2, 3, 4, 5, 6, 7], nutrition_goal: 'maintien', rank_refs: {}, rank_sound: false, ranks_scale: 1,
    is_public: false, share_level: false, share_ranks: false, share_records: false, share_stats: false, share_progress: false,
    share_photos: false, share_measurements: false, share_nutrition: false, share_age: false, share_height: false, share_weight: false,
  },
  checks: [], xp: [], badges: [], water: [], templates: [], tplEx: [], sessions: [], sets: [], body: [], food: [], customFoods: [], photos: [], ranks: [],
  defs: [
    { code: 'first_goal', name: 'Premier pas', description: 'Valider un premier objectif du jour.', category: 'objectifs', xp: 10 },
    { code: 'perfect_day', name: 'Journée parfaite', description: 'Terminer tous les objectifs d’une journée.', category: 'objectifs', xp: 20 },
  ],
});
const db = window.__FAKE_DB__ || (window.__FAKE_DB__ = fresh());
try { const s = JSON.parse(sessionStorage.getItem('fakedb') || 'null'); if (s) Object.assign(db, s); } catch {}
const persist = () => { try { sessionStorage.setItem('fakedb', JSON.stringify(db)); } catch {} };
const delay = (v) => new Promise((r) => setTimeout(() => { persist(); r(v === undefined ? undefined : structuredClone(v)); }, 30));
const today = () => todayIn(db.profile.timezone);
let authCb = () => {};

export const isConfigured = () => true;
export async function getSession() { return structuredClone(db.session); }
export function onAuthChange(cb) { authCb = cb; return { data: { subscription: { unsubscribe() {} } } }; }
export async function signIn(email, password) {
  if (password !== 'motdepasse1') throw new Error('Invalid login credentials');
  db.session = { user: { id: 'u1', email } }; persist();
  setTimeout(() => authCb('SIGNED_IN', db.session), 10);
  return { session: db.session };
}
export async function signUp(email) { return { session: null, user: { email } }; }
export async function signOut() { db.session = null; persist(); setTimeout(() => authCb('SIGNED_OUT', null), 10); }
export async function sendPasswordReset() { return {}; }
export async function updatePassword() { return {}; }

export async function fetchProfile() { return delay(db.profile); }
export async function updateProfile(patch) {
  if (patch.pseudo === 'pris') throw new Error('duplicate key value violates unique constraint "profiles_pseudo_key"');
  Object.assign(db.profile, patch); return delay(db.profile);
}

/* ----- XP / objectifs fixes (miroir des fonctions SQL) ----- */
const XP = { water: 10, sleep: 20, session: 30 };
function grant(source, key, amount, day, label) {
  const e = db.xp.find((x) => x.source === source && x.source_key === key);
  if (e) { if (e.revoked_at) { e.revoked_at = null; return true; } return false; }
  db.xp.unshift({ id: uid(), source, source_key: key, amount, day, label, created_at: now(), revoked_at: null });
  return true;
}
function revoke(source, key) { const e = db.xp.find((x) => x.source === source && x.source_key === key && !x.revoked_at); if (e) e.revoked_at = now(); }
function refresh(day) {
  const codes = ['water', 'sleep'].concat(db.profile.training_weekdays.includes(isoDow(day)) ? ['session'] : []);
  const done = codes.filter((c) => db.checks.some((k) => k.day === day && k.code === c)).length;
  if (done > 0 && !db.badges.some((b) => b.code === 'first_goal')) { db.badges.push({ code: 'first_goal', day, earned_at: now(), revoked_at: null }); grant('badge', 'first_goal', 10, day, 'Badge « Premier pas »'); }
  if (done === codes.length) grant('day_complete', day, 25, day, 'Bonus : tous les objectifs du jour terminés');
  else revoke('day_complete', day);
}
function setCheck(code, on) {
  const t = today();
  let gained = false;
  if (on) {
    if (!db.checks.some((c) => c.day === t && c.code === code)) db.checks.push({ day: t, code, completed_at: now() });
    gained = grant('daily', `${code}:${t}`, XP[code], t, `Objectif ${code}`);
  } else {
    db.checks = db.checks.filter((c) => !(c.day === t && c.code === code));
    revoke('daily', `${code}:${t}`);
  }
  refresh(t);
  return gained;
}
function waterTrigger(day) {
  if (day !== today()) return;
  const total = db.water.filter((w) => w.day === day).reduce((a, w) => a + w.amount_ml, 0);
  const has = db.checks.some((c) => c.day === day && c.code === 'water');
  if (total >= db.profile.water_goal_ml && !has) setCheck('water', true);
  if (total < db.profile.water_goal_ml && has) setCheck('water', false);
}
export async function fetchChecks() { return delay(db.checks); }
export async function setSleep(done) { const g = setCheck('sleep', done); return delay({ xp_gained: g ? 20 : 0 }); }
export async function fetchXpEvents() { return delay(db.xp); }
export async function fetchBadges() { return delay({ defs: db.defs, owned: db.badges }); }

/* ----- Eau ----- */
export async function fetchWater(day) { return delay(db.water.filter((w) => w.day === day)); }
export async function addWater(day, amount_ml) { const r = { id: uid(), day, amount_ml, created_at: now() }; db.water.push(r); waterTrigger(day); return delay(r); }
export async function deleteWater(id) { const w = db.water.find((x) => x.id === id); db.water = db.water.filter((x) => x.id !== id); if (w) waterTrigger(w.day); return delay(); }

/* ----- Modèles ----- */
export async function fetchTemplates() {
  return delay([...db.templates].sort((a, b) => a.position - b.position).map((t) => ({ ...t, exercises: db.tplEx.filter((e) => e.template_id === t.id).sort((a, b) => a.position - b.position) })));
}
export async function saveTemplate({ id, name, notes = null, position = 0 }, exercises) {
  let t = id && db.templates.find((x) => x.id === id);
  if (t) Object.assign(t, { name, notes }); else { t = { id: uid(), name, notes, position, created_at: now() }; db.templates.push(t); }
  db.tplEx = db.tplEx.filter((e) => e.template_id !== t.id).concat(exercises.map((e, i) => ({
    id: uid(), template_id: t.id, exercise_id: e.exercise_id, exercise_name: e.exercise_name, position: i + 1, target_sets: e.target_sets || null, target_reps: e.target_reps || null, show_rpe: e.show_rpe !== false, show_tempo: !!e.show_tempo })));
  await delay(); return t.id;
}
export async function deleteTemplate(id) { db.templates = db.templates.filter((t) => t.id !== id); db.tplEx = db.tplEx.filter((e) => e.template_id !== id); return delay(); }

/* ----- Séances ----- */
export async function fetchSessions() { return delay([...db.sessions].sort((a, b) => b.started_at.localeCompare(a.started_at))); }
export async function fetchSets() { return delay(db.sets); }
export async function startSession(name, template_id = null) {
  const s = { id: uid(), name, template_id, started_at: now(), finished_at: null, notes: null, paused_at: null, paused_ms: 0, time_offset_s: 0 }; db.sessions.push(s); return delay(s);
}
export async function updateSession(id, patch) { const s = db.sessions.find((x) => x.id === id); const { started_at, finished_at, ...ok } = patch; Object.assign(s, ok); return delay(s); }
const SET_DEF = { weight_kg: null, reps: null, duration_s: null, distance_m: null, rpe: null, tempo: null, set_type: 'normale', done: false };
export async function insertSet(row) {
  if (row.rpe !== null && row.rpe !== undefined && (row.rpe < 1 || row.rpe > 10)) throw new Error('RPE invalide');
  const r = { ...SET_DEF, ...row, id: uid(), created_at: now() }; db.sets.push(r); return delay(r);
}
export async function insertSets(rows) { const out = []; for (const r of rows) out.push(await insertSet(r)); return out; }
export async function updateSet(id, patch) {
  if (patch.rpe !== null && patch.rpe !== undefined && (patch.rpe < 1 || patch.rpe > 10)) throw new Error('RPE invalide');
  const s = db.sets.find((x) => x.id === id); Object.assign(s, patch); return delay(s);
}
export async function deleteSet(id) { db.sets = db.sets.filter((x) => x.id !== id); return delay(); }
export async function finishSession(id) {
  const s = db.sessions.find((x) => x.id === id);
  if (!db.sets.some((x) => x.session_id === id && x.done)) throw new Error('Validez au moins une série avant de terminer la séance');
  if (s.paused_at) throw new Error('séance en pause');
  if (!s.finished_at) s.finished_at = now();
  const g = todayIn(db.profile.timezone, new Date(s.started_at)) === today() ? setCheck('session', true) : false;
  return delay({ xp_gained: g ? 30 : 0 });
}
export async function deleteSession(id) {
  db.sessions = db.sessions.filter((x) => x.id !== id); db.sets = db.sets.filter((x) => x.session_id !== id);
  db.ranks = db.ranks.filter((r) => r.session_id !== id); // cascade comme en base
  if (!db.sessions.some((s) => s.finished_at && todayIn(db.profile.timezone, new Date(s.started_at)) === today())) {
    if (db.checks.some((c) => c.day === today() && c.code === 'session')) setCheck('session', false);
  }
  return delay();
}

/* ----- Mesures ----- */
export async function fetchBodyMetrics() { return delay([...db.body].sort((a, b) => a.day.localeCompare(b.day))); }
export async function saveBodyMetric(row) {
  let r = db.body.find((x) => x.day === row.day);
  if (r) Object.assign(r, row); else { r = { id: uid(), ...row }; db.body.push(r); }
  return delay(r);
}
export async function deleteBodyMetric(id) { db.body = db.body.filter((x) => x.id !== id); return delay(); }

/* ----- Compte ----- */
export async function exportAllData() { return delay({ profile: db.profile, sessions: db.sessions }); }
export async function deleteAccount() { Object.assign(db, fresh()); await signOut(); }

/* ----- Journal alimentaire ----- */
const MEALS = ['petit_dejeuner', 'dejeuner', 'diner', 'collation'];
function checkFood(r) {
  if (!MEALS.includes(r.meal)) throw new Error('repas invalide');
  if (!(r.quantity > 0)) throw new Error('quantité invalide');
  if (r.unit === 'unite' && !r.unit_grams) throw new Error('poids unité manquant');
}
export async function fetchFoodLogs(day) { return delay(db.food.filter((f) => f.day === day)); }
export async function fetchRecentFoods() { return delay([...db.food].reverse().slice(0, 200)); }
export async function addFoodLog(row) { checkFood(row); const r = { ...row, id: uid(), created_at: now() }; db.food.push(r); return delay(r); }
export async function updateFoodLog(id, patch) { const r = db.food.find((f) => f.id === id); const n = { ...r, ...patch }; checkFood(n); Object.assign(r, patch); return delay(r); }
export async function deleteFoodLog(id) { db.food = db.food.filter((f) => f.id !== id); return delay(); }
export async function fetchCustomFoods() { return delay(db.customFoods); }
export async function createCustomFood(row) { const r = { ...row, id: uid() }; db.customFoods.push(r); return delay(r); }
export async function updateCustomFood(id, patch) { const r = db.customFoods.find((f) => f.id === id); Object.assign(r, patch); return delay({ ...r }); }
export async function deleteCustomFood(id) { db.customFoods = db.customFoods.filter((f) => f.id !== id); return delay(); }
export async function fetchExercisePhotos() { return delay(db.photos); }
export async function saveExercisePhoto(exercise_id, image_data) { db.photos = db.photos.filter((p) => p.exercise_id !== exercise_id).concat([{ exercise_id, image_data }]); return delay({ exercise_id }); }
export async function deleteExercisePhoto(exercise_id) { db.photos = db.photos.filter((p) => p.exercise_id !== exercise_id); return delay(); }
export async function reorderTemplates(ids) { ids.forEach((id, i) => { const t = db.templates.find((x) => x.id === id); if (t) t.position = i + 1; }); db.templates.sort((a, b) => a.position - b.position); return delay(); }

export async function fetchUserRanks() { return delay(db.ranks); }
export async function insertUserRanks(rows) {
  const out = [];
  for (const r of rows) {
    if (db.ranks.some((x) => x.rank_ex === r.rank_ex && x.level === r.level)) continue;
    const row = { ...r, achieved_at: now() }; db.ranks.push(row); out.push(row);
  }
  return delay(out);
}

export async function resetRanksForNewScale() { if ((db.profile.ranks_scale || 1) < 2) { db.ranks = []; db.profile.ranks_scale = 2; } return delay(); }
export async function dropSessionRanks(sessionId) { db.ranks = db.ranks.filter((r) => r.session_id !== sessionId); return delay(); }
