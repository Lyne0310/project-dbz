// Doublure EN MÉMOIRE de js/data/api.js, utilisée UNIQUEMENT par les tests
// navigateur (Playwright la sert à la place du vrai module). Elle reproduit
// les règles du serveur (XP, bonus, annulations) pour tester l'interface.
import { isActiveOn, goalsForDay, indexCompletions, dayStatus } from '../logic/goals.js';
import { todayIn } from '../logic/dates.js';

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
const db = window.__FAKE_DB__ || (window.__FAKE_DB__ = {
  session: null,
  profile: {
    id: 'u1', pseudo: null, timezone: 'Europe/Paris', theme: 'midnight-black', color_mode: 'dark', water_goal_ml: 2500,
    is_public: false, share_level: false, share_ranks: false, share_records: false, share_stats: false, share_progress: false,
    share_photos: false, share_measurements: false, share_nutrition: false, share_age: false, share_height: false, share_weight: false,
  },
  goals: [], completions: [], xp: [], badges: [], water: [],
  defs: [
    { code: 'first_goal', name: 'Premier pas', description: 'Valider un premier objectif du jour.', category: 'objectifs', xp: 10 },
    { code: 'perfect_day', name: 'Journée parfaite', description: 'Terminer tous les objectifs d’une journée.', category: 'objectifs', xp: 20 },
    { code: 'streak_3', name: 'Lancé·e', description: '3 journées parfaites consécutives.', category: 'regularite', xp: 30 },
  ],
});
const persist = () => { try { sessionStorage.setItem('fakedb', JSON.stringify(db)); } catch {} };
try { const s = JSON.parse(sessionStorage.getItem('fakedb') || 'null'); if (s) Object.assign(db, s); } catch {}
const delay = (v) => new Promise((r) => setTimeout(() => { persist(); r(structuredClone(v)); }, 40));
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

export async function fetchGoals() { return delay(db.goals); }
export async function fetchCompletions() { return delay(db.completions); }
export async function createGoal(g) {
  const row = { id: uid(), created_at: new Date().toISOString(), end_date: null, weekdays: null, goal_date: null, due_time: null, ...g };
  db.goals.push(row); return delay(row);
}
export async function updateGoal(id, patch) { const g = db.goals.find((x) => x.id === id); Object.assign(g, patch); return delay(g); }
export async function reorderGoals(ids) { ids.forEach((id, i) => { const g = db.goals.find((x) => x.id === id); if (g) g.position = i + 1; }); return delay(null); }

function grant(source, key, amount, day, label) {
  const e = db.xp.find((x) => x.source === source && x.source_key === key);
  if (e) { if (e.revoked_at) { e.revoked_at = null; return true; } return false; }
  db.xp.unshift({ id: uid(), source, source_key: key, amount, day, label, created_at: new Date().toISOString(), revoked_at: null });
  return true;
}
function revoke(source, key) { const e = db.xp.find((x) => x.source === source && x.source_key === key && !x.revoked_at); if (e) e.revoked_at = new Date().toISOString(); }
function badge(code, day) {
  const b = db.badges.find((x) => x.code === code);
  if (b && !b.revoked_at) return false;
  if (b) b.revoked_at = null; else db.badges.push({ code, day, earned_at: new Date().toISOString(), revoked_at: null });
  const d = db.defs.find((x) => x.code === code);
  grant('badge', code, d.xp, day, `Badge « ${d.name} »`);
  return true;
}
function refresh(day) {
  const s = dayStatus(db.goals, indexCompletions(db.completions), day);
  const got = [];
  if (s.done > 0 && badge('first_goal', day)) got.push('first_goal');
  if (s.total > 0 && s.done === s.total) {
    grant('day_complete', day, 25, day, 'Bonus : tous les objectifs du jour terminés');
    if (badge('perfect_day', day)) got.push('perfect_day');
  } else {
    revoke('day_complete', day);
    const b = db.badges.find((x) => x.code === 'perfect_day' && x.day === day && !x.revoked_at);
    if (b) { b.revoked_at = new Date().toISOString(); revoke('badge', 'perfect_day'); }
  }
  return { ...s, badges: got };
}
export async function toggleGoal(id, day, done) {
  const g = db.goals.find((x) => x.id === id);
  if (day > today()) throw new Error('Impossible de valider un objectif dans le futur');
  if (!isActiveOn(g, day)) throw new Error('Cet objectif n’est pas prévu ce jour-là');
  let gained = 0;
  const has = db.completions.some((c) => c.goal_id === id && c.day === day);
  if (done && !has) {
    db.completions.push({ goal_id: id, day, title_snapshot: g.title, completed_at: new Date().toISOString() });
    if (day === today() && grant('goal', `${id}:${day}`, 10, day, `Objectif validé : ${g.title}`)) gained = 10;
  } else if (!done) {
    db.completions = db.completions.filter((c) => !(c.goal_id === id && c.day === day));
    revoke('goal', `${id}:${day}`);
  }
  const res = day === today() ? refresh(day) : { ...dayStatus(db.goals, indexCompletions(db.completions), day), badges: [] };
  return delay({ ...res, xp_gained: gained, xp_total: db.xp.filter((e) => !e.revoked_at).reduce((a, e) => a + e.amount, 0) });
}
export async function deleteGoal(id) {
  const t = today();
  db.completions.filter((c) => c.goal_id === id && c.day >= t).forEach((c) => revoke('goal', `${id}:${c.day}`));
  const hasPast = db.completions.some((c) => c.goal_id === id && c.day < t);
  if (hasPast) { db.completions = db.completions.filter((c) => !(c.goal_id === id && c.day >= t)); db.goals.find((g) => g.id === id).end_date = t; }
  else { db.goals = db.goals.filter((g) => g.id !== id); db.completions = db.completions.filter((c) => c.goal_id !== id); }
  refresh(t);
  return delay({ archived: hasPast });
}
export async function refreshToday() { return delay(refresh(today())); }

export async function fetchXpEvents() { return delay(db.xp); }
export async function fetchBadges() { return delay({ defs: db.defs, owned: db.badges }); }

export async function fetchWater(day) { return delay(db.water.filter((w) => w.day === day)); }
export async function addWater(day, amount_ml) { const r = { id: uid(), day, amount_ml, created_at: new Date().toISOString() }; db.water.push(r); return delay(r); }
export async function deleteWater(id) { db.water = db.water.filter((w) => w.id !== id); return delay(null); }

export async function exportAllData() { return delay({ profile: db.profile, goals: db.goals }); }
export async function deleteAccount() { db.goals = []; await signOut(); }

export const __unused = goalsForDay;
