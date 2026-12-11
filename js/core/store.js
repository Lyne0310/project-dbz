// État global de l'application + notifications de changement.
import * as api from '../data/api.js?v=330';
import { todayIn, addDays, ageFromBirthDate } from '../logic/dates.js?v=330';
import { RANKED, RANKS, rankStatus } from '../logic/ranks.js?v=330';
import { setCustomPhotos } from '../logic/exercises.js?v=330';

const listeners = new Set();

export const state = {
  session: null,
  profile: null,
  checks: [],
  xpEvents: [],
  badges: { defs: [], owned: [] },
  water: [],
  waterDay: null,
  templates: [],
  sessions: [],
  sets: [],
  bodyMetrics: [],
  foodLogs: [],
  foodDay: null,
  customFoods: [],
  photos: {},
  userRanks: [],
  loaded: false,
  loadError: null,
};

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function emit(what = 'all') {
  for (const fn of listeners) fn(what);
}

export const tz = () => state.profile?.timezone || 'Europe/Paris';
export function today() {
  return todayIn(tz());
}

export function xpTotal() {
  return state.xpEvents.filter((e) => !e.revoked_at).reduce((a, e) => a + e.amount, 0);
}

export async function loadAll() {
  state.loadError = null;
  try {
    let profile = await api.fetchProfile();
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && profile.timezone !== zone) {
      try { profile = await api.updateProfile({ timezone: zone }); } catch { /* fuseau non reconnu */ }
    }
    state.profile = profile;
    const day = today();
    const [checks, xpEvents, badges, water, templates, sessions, sets, bodyMetrics, foodLogs, customFoods, photoRows, userRanks] = await Promise.all([
      api.fetchChecks(addDays(day, -60)), api.fetchXpEvents(), api.fetchBadges(), api.fetchWater(day),
      api.fetchTemplates(), api.fetchSessions(), api.fetchSets(), api.fetchBodyMetrics(),
      api.fetchFoodLogs(day), api.fetchCustomFoods(), api.fetchExercisePhotos(), api.fetchUserRanks(),
    ]);
    const photos = Object.fromEntries(photoRows.map((r) => [r.exercise_id, r.image_data]));
    setCustomPhotos(photos);
    Object.assign(state, { checks, xpEvents, badges, water, waterDay: day, templates, sessions, sets, bodyMetrics, foodLogs, foodDay: day, customFoods, photos, userRanks, loaded: true });
  } catch (e) {
    state.loadError = e;
  }
  emit('all');
}

export async function reloadGamification() {
  const [xpEvents, badges, checks] = await Promise.all([api.fetchXpEvents(), api.fetchBadges(), api.fetchChecks(addDays(today(), -60))]);
  Object.assign(state, { xpEvents, badges, checks });
  emit('xp');
}

export async function reloadTraining() {
  const [templates, sessions, sets] = await Promise.all([api.fetchTemplates(), api.fetchSessions(), api.fetchSets()]);
  Object.assign(state, { templates, sessions, sets });
  emit('training');
}

export function reset() {
  Object.assign(state, {
    session: null, profile: null, checks: [], xpEvents: [], badges: { defs: [], owned: [] }, water: [], waterDay: null,
    templates: [], sessions: [], sets: [], bodyMetrics: [], foodLogs: [], foodDay: null, customFoods: [], photos: {}, userRanks: [], loaded: false, loadError: null,
  });
}

/* ---------------- Rangs : calcul + déblocage (conservé à vie) ---------------- */

export function rankProfile() {
  const p = state.profile || {};
  return { weight: Number(p.weight_kg) || null, sex: p.sex, age: ageFromBirthDate(p.birth_date, today()), refs: p.rank_refs || {} };
}
export function storedMax(id) {
  return Math.max(-1, ...state.userRanks.filter((r) => r.rank_ex === id).map((r) => r.level));
}
export function allRankStatuses({ includeLive = false } = {}) {
  const info = rankProfile();
  // Pendant une séance, les séries déjà validées comptent tout de suite
  const sessions = includeLive ? state.sessions.map((x) => (x.finished_at ? x : { ...x, finished_at: new Date().toISOString() })) : state.sessions;
  return RANKED.map((ex) => rankStatus(ex, info, sessions, state.sets, storedMax(ex.id)));
}

let migrating = null;
/** Passage unique à la nouvelle échelle de rangs : les anciens rangs sont recalculés */
async function ensureNewScale() {
  if ((state.profile?.ranks_scale ?? 2) >= 2) return;
  if (!migrating) {
    migrating = (async () => {
      await api.resetRanksForNewScale();
      state.userRanks = await api.fetchUserRanks();
      state.profile = { ...state.profile, ranks_scale: 2 };
    })().finally(() => { migrating = null; });
  }
  await migrating;
}

/** Recharge les rangs depuis le serveur (après suppression d'une séance) puis recalcule */
export async function refreshRanks() {
  state.userRanks = await api.fetchUserRanks();
  emit('ranks');
  return syncRanks();
}

/**
 * Enregistre les nouveaux rangs atteints (chacun lié à la séance qui le justifie).
 * Renvoie la liste des promotions : [{ ex, rank, previous }]
 */
export async function syncRanks({ includeLive = false } = {}) {
  await ensureNewScale();
  const rows = [];
  const promos = [];
  for (const st of allRankStatuses({ includeLive })) {
    if (st.disabled || !st.best) continue;
    const prev = storedMax(st.ex.id);
    if (st.current > prev) {
      for (let l = prev + 1; l <= st.current; l++) rows.push({ rank_ex: st.ex.id, level: l, performance: st.best.perf, session_id: st.best.session_id || null });
      promos.push({ ex: st.ex, rank: RANKS[st.current], previous: prev >= 0 ? RANKS[prev] : null });
    }
  }
  if (!rows.length) return [];
  const saved = await api.insertUserRanks(rows);
  state.userRanks = [...state.userRanks, ...(saved?.length ? saved : rows.map((r) => ({ ...r, achieved_at: new Date().toISOString() })))];
  emit('ranks');
  return promos;
}

/** Pendant une séance : retire les rangs de la séance en cours puis recalcule (série décochée / modifiée) */
export async function recheckLiveRanks(sessionId) {
  if (!state.userRanks.some((r) => r.session_id === sessionId)) return [];
  await api.dropSessionRanks(sessionId);
  state.userRanks = state.userRanks.filter((r) => r.session_id !== sessionId);
  return syncRanks({ includeLive: true });
}
