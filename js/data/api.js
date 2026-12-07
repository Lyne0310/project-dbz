// Couche d'accès aux données : TOUTES les lectures / écritures passent ici.
// Les vues n'appellent jamais Supabase directement.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY, isConfigured as cfgOk } from '../config.js';

export const isConfigured = cfgOk;

let sb = null;
function client() {
  if (!sb) {
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return sb;
}

const unwrap = ({ data, error }) => {
  if (error) throw error;
  return data;
};

/* ---------------- Authentification ---------------- */
export async function getSession() {
  const { data } = await client().auth.getSession();
  return data.session;
}
export function onAuthChange(cb) {
  return client().auth.onAuthStateChange((event, session) => cb(event, session));
}
export async function signIn(email, password) {
  return unwrap(await client().auth.signInWithPassword({ email, password }));
}
export async function signUp(email, password) {
  const redirect = location.origin + location.pathname;
  return unwrap(await client().auth.signUp({ email, password, options: { emailRedirectTo: redirect } }));
}
export async function signOut() {
  const { error } = await client().auth.signOut();
  if (error) throw error;
}
export async function sendPasswordReset(email) {
  return unwrap(await client().auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
}
export async function updatePassword(password) {
  return unwrap(await client().auth.updateUser({ password }));
}

/* ---------------- Profil ---------------- */
export async function fetchProfile() {
  return unwrap(await client().from('profiles').select('*').single());
}
export async function updateProfile(patch) {
  const session = await getSession();
  return unwrap(await client().from('profiles').update(patch).eq('id', session.user.id).select('*').single());
}

/* ---------------- Objectifs du jour ---------------- */
const GOAL_COLS = 'id,title,due_time,kind,weekdays,goal_date,start_date,end_date,position,created_at';

export async function fetchGoals() {
  return unwrap(await client().from('daily_goals').select(GOAL_COLS).order('position').order('created_at'));
}
export async function fetchCompletions() {
  return unwrap(await client().from('goal_completions').select('goal_id,day,title_snapshot,completed_at').order('day').limit(20000));
}
export async function createGoal(goal) {
  return unwrap(await client().from('daily_goals').insert(goal).select(GOAL_COLS).single());
}
export async function updateGoal(id, patch) {
  return unwrap(await client().from('daily_goals').update(patch).eq('id', id).select(GOAL_COLS).single());
}
export async function deleteGoal(id) {
  return unwrap(await client().rpc('delete_goal', { p_goal_id: id }));
}
export async function toggleGoal(id, day, done) {
  return unwrap(await client().rpc('toggle_goal', { p_goal_id: id, p_day: day, p_done: done }));
}
export async function reorderGoals(ids) {
  return unwrap(await client().rpc('reorder_goals', { p_ids: ids }));
}
export async function refreshToday() {
  return unwrap(await client().rpc('refresh_today'));
}

/* ---------------- Gamification ---------------- */
export async function fetchXpEvents() {
  return unwrap(await client().from('xp_events').select('id,source,amount,day,label,created_at,revoked_at').order('created_at', { ascending: false }).limit(1000));
}
export async function fetchBadges() {
  const [defs, owned] = await Promise.all([
    client().from('badge_definitions').select('*').order('sort_order').then(unwrap),
    client().from('user_badges').select('code,day,earned_at,revoked_at').then(unwrap),
  ]);
  return { defs, owned };
}

/* ---------------- Eau ---------------- */
export async function fetchWater(day) {
  return unwrap(await client().from('water_logs').select('id,day,amount_ml,created_at').eq('day', day).order('created_at'));
}
export async function addWater(day, amount_ml) {
  return unwrap(await client().from('water_logs').insert({ day, amount_ml }).select('id,day,amount_ml,created_at').single());
}
export async function deleteWater(id) {
  const { error } = await client().from('water_logs').delete().eq('id', id);
  if (error) throw error;
}

/* ---------------- Compte ---------------- */
export async function exportAllData() {
  const c = client();
  const [profile, goals, completions, xp, badges, water] = await Promise.all([
    c.from('profiles').select('*').single().then(unwrap),
    c.from('daily_goals').select('*').then(unwrap),
    c.from('goal_completions').select('*').then(unwrap),
    c.from('xp_events').select('*').then(unwrap),
    c.from('user_badges').select('*').then(unwrap),
    c.from('water_logs').select('*').then(unwrap),
  ]);
  return { exported_at: new Date().toISOString(), profile, goals, completions, xp_events: xp, badges, water_logs: water };
}
export async function deleteAccount() {
  unwrap(await client().rpc('delete_my_account'));
  await client().auth.signOut().catch(() => {});
}
