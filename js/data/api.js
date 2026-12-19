// Couche d'accès aux données : TOUTES les lectures / écritures passent ici.
// Les vues n'appellent jamais Supabase directement.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY, isConfigured as cfgOk } from '../config.js?v=380';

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
  const tables = ['food_logs', 'custom_foods', 'daily_checks', 'workout_templates', 'template_exercises', 'workout_sessions', 'session_sets', 'body_metrics',
    'xp_events', 'user_badges', 'water_logs', 'daily_goals', 'goal_completions'];
  const [profile, ...rows] = await Promise.all([
    c.from('profiles').select('*').single().then(unwrap),
    ...tables.map((t) => c.from(t).select('*').then(unwrap)),
  ]);
  const out = { exported_at: new Date().toISOString(), profile };
  tables.forEach((t, i) => { out[t] = rows[i]; });
  return out;
}
export async function deleteAccount() {
  unwrap(await client().rpc('delete_my_account'));
  await client().auth.signOut().catch(() => {});
}

/* ---------------- Objectifs fixes du jour ---------------- */
export async function fetchChecks(fromDay) {
  return unwrap(await client().from('daily_checks').select('day,code,completed_at').gte('day', fromDay));
}
export async function setSleep(done) {
  return unwrap(await client().rpc('set_sleep', { p_done: done }));
}

/* ---------------- Modèles de séances ---------------- */
const TPL_COLS = 'id,name,notes,position,created_at,template_exercises(id,exercise_id,exercise_name,position,target_sets,target_reps,notes,show_rpe,show_tempo)';
export async function fetchTemplates() {
  const rows = unwrap(await client().from('workout_templates').select(TPL_COLS).order('position').order('created_at'));
  return rows.map((t) => ({ ...t, exercises: (t.template_exercises || []).sort((a, b) => a.position - b.position) }));
}
/** Crée ou met à jour un modèle et remplace sa liste d'exercices */
export async function saveTemplate({ id, name, notes = null, position = 0 }, exercises) {
  const c = client();
  const tpl = id
    ? unwrap(await c.from('workout_templates').update({ name, notes, updated_at: new Date().toISOString() }).eq('id', id).select('id').single())
    : unwrap(await c.from('workout_templates').insert({ name, notes, position }).select('id').single());
  const { error: delErr } = await c.from('template_exercises').delete().eq('template_id', tpl.id);
  if (delErr) throw delErr;
  if (exercises.length) {
    unwrap(await c.from('template_exercises').insert(exercises.map((e, i) => ({
      template_id: tpl.id, exercise_id: e.exercise_id, exercise_name: e.exercise_name, position: i + 1,
      target_sets: e.target_sets || null, target_reps: e.target_reps || null, notes: e.notes || null,
      show_rpe: e.show_rpe !== false, show_tempo: !!e.show_tempo,
    }))));
  }
  return tpl.id;
}
export async function deleteTemplate(id) {
  const { error } = await client().from('workout_templates').delete().eq('id', id);
  if (error) throw error;
}

/* ---------------- Séances réalisées ---------------- */
const SESS_COLS = 'id,template_id,name,started_at,finished_at,notes,paused_at,paused_ms,time_offset_s';
const SET_COLS = 'id,session_id,exercise_id,exercise_name,exercise_order,set_order,weight_kg,reps,duration_s,distance_m,rpe,tempo,set_type,done,created_at';
export async function fetchSessions() {
  return unwrap(await client().from('workout_sessions').select(SESS_COLS).order('started_at', { ascending: false }).limit(2000));
}
export async function fetchSets() {
  return unwrap(await client().from('session_sets').select(SET_COLS).order('created_at').limit(50000));
}
export async function startSession(name, template_id = null) {
  return unwrap(await client().from('workout_sessions').insert({ name, template_id }).select(SESS_COLS).single());
}
export async function updateSession(id, patch) {
  return unwrap(await client().from('workout_sessions').update(patch).eq('id', id).select(SESS_COLS).single());
}
export async function insertSet(row) {
  return unwrap(await client().from('session_sets').insert(row).select(SET_COLS).single());
}
export async function updateSet(id, patch) {
  return unwrap(await client().from('session_sets').update(patch).eq('id', id).select(SET_COLS).single());
}
export async function deleteSet(id) {
  const { error } = await client().from('session_sets').delete().eq('id', id);
  if (error) throw error;
}
export async function finishSession(id) {
  return unwrap(await client().rpc('finish_session', { p_session_id: id }));
}
export async function deleteSession(id) {
  return unwrap(await client().rpc('delete_session', { p_session_id: id }));
}

/* ---------------- Mesures corporelles ---------------- */
export async function fetchBodyMetrics() {
  return unwrap(await client().from('body_metrics').select('id,day,weight_kg,body_fat_pct,muscle_mass_kg').order('day'));
}
export async function saveBodyMetric(row) {
  return unwrap(await client().from('body_metrics').upsert(row, { onConflict: 'user_id,day' }).select('id,day,weight_kg,body_fat_pct,muscle_mass_kg').single());
}
export async function deleteBodyMetric(id) {
  const { error } = await client().from('body_metrics').delete().eq('id', id);
  if (error) throw error;
}
export async function insertSets(rows) {
  if (!rows.length) return [];
  return unwrap(await client().from('session_sets').insert(rows).select(SET_COLS));
}

/* ---------------- Journal alimentaire ---------------- */
// Compatibilité : tant que la migration 007 (photos) n'est pas lancée, on travaille sans les colonnes photo.
let photoCols = true;
const isMissingPhotoCol = (e) => photoCols && /image_(url|data)/.test(`${e?.message || ''} ${e?.details || ''}`) && ['42703', 'PGRST204', 'PGRST100'].includes(e?.code);
async function compat(run) {
  try { return await run(photoCols); } catch (e) {
    if (!isMissingPhotoCol(e)) throw e;
    photoCols = false;
    return run(false);
  }
}
export const photosAvailable = () => photoCols;
const FOOD_BASE = 'id,day,meal,source,source_id,name,brand,quantity,unit,unit_grams,kcal_100,protein_100,carbs_100,fat_100,fiber_100,created_at';
const foodCols = (p) => (p ? `${FOOD_BASE},image_url` : FOOD_BASE);
const strip = (row, key, p) => { if (p) return row; const { [key]: _, ...rest } = row; return rest; };
export async function fetchFoodLogs(day) {
  return compat(async (p) => unwrap(await client().from('food_logs').select(foodCols(p)).eq('day', day).order('created_at')));
}
export async function fetchRecentFoods() {
  return compat(async (p) => unwrap(await client().from('food_logs').select(foodCols(p)).order('created_at', { ascending: false }).limit(200)));
}
export async function addFoodLog(row) {
  return compat(async (p) => unwrap(await client().from('food_logs').insert(strip(row, 'image_url', p)).select(foodCols(p)).single()));
}
export async function updateFoodLog(id, patch) {
  return compat(async (p) => unwrap(await client().from('food_logs').update(strip(patch, 'image_url', p)).eq('id', id).select(foodCols(p)).single()));
}
export async function deleteFoodLog(id) {
  const { error } = await client().from('food_logs').delete().eq('id', id);
  if (error) throw error;
}
const CF_BASE = 'id,name,brand,kcal_100,protein_100,carbs_100,fat_100,fiber_100,unit_label,unit_grams';
const cfCols = (p) => (p ? `${CF_BASE},image_data` : CF_BASE);
export async function fetchCustomFoods() {
  return compat(async (p) => unwrap(await client().from('custom_foods').select(cfCols(p)).order('name')));
}
export async function createCustomFood(row) {
  return compat(async (p) => unwrap(await client().from('custom_foods').insert(strip(row, 'image_data', p)).select(cfCols(p)).single()));
}
export async function updateCustomFood(id, patch) {
  if (!photoCols) throw new Error('Photos pas encore activées : lancez la migration 007 dans Supabase.');
  return compat(async (p) => {
    if (!p) throw new Error('Photos pas encore activées : lancez la migration 007 dans Supabase.');
    return unwrap(await client().from('custom_foods').update(patch).eq('id', id).select(cfCols(p)).single());
  });
}
export async function deleteCustomFood(id) {
  const { error } = await client().from('custom_foods').delete().eq('id', id);
  if (error) throw error;
}

/* ---------------- Photos personnelles d'exercices ---------------- */
export async function fetchExercisePhotos() {
  return unwrap(await client().from('exercise_photos').select('exercise_id,image_data'));
}
export async function saveExercisePhoto(exercise_id, image_data) {
  return unwrap(await client().from('exercise_photos').upsert({ exercise_id, image_data, updated_at: new Date().toISOString() }, { onConflict: 'user_id,exercise_id' }).select('exercise_id').single());
}
export async function deleteExercisePhoto(exercise_id) {
  const { error } = await client().from('exercise_photos').delete().eq('exercise_id', exercise_id);
  if (error) throw error;
}

/* ---------------- Ordre des séances ---------------- */
export async function reorderTemplates(ids) {
  const c = client();
  for (let i = 0; i < ids.length; i++) {
    const { error } = await c.from('workout_templates').update({ position: i + 1 }).eq('id', ids[i]);
    if (error) throw error;
  }
}

/* ---------------- Rangs ---------------- */
export async function fetchUserRanks() {
  return unwrap(await client().from('user_ranks').select('rank_ex,level,performance,achieved_at,session_id'));
}
export async function insertUserRanks(rows) {
  if (!rows.length) return [];
  return unwrap(await client().from('user_ranks').upsert(rows, { onConflict: 'user_id,rank_ex,level', ignoreDuplicates: true })
    .select('rank_ex,level,performance,achieved_at,session_id'));
}
export async function resetRanksForNewScale() {
  return unwrap(await client().rpc('reset_ranks_for_new_scale'));
}
export async function dropSessionRanks(sessionId) {
  return unwrap(await client().rpc('drop_session_ranks', { p_session_id: sessionId }));
}
