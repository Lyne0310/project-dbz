// État global de l'application + notifications de changement.
import * as api from '../data/api.js';
import { todayIn, addDays } from '../logic/dates.js';
import { setCustomPhotos } from '../logic/exercises.js';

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
    const [checks, xpEvents, badges, water, templates, sessions, sets, bodyMetrics, foodLogs, customFoods, photoRows] = await Promise.all([
      api.fetchChecks(addDays(day, -60)), api.fetchXpEvents(), api.fetchBadges(), api.fetchWater(day),
      api.fetchTemplates(), api.fetchSessions(), api.fetchSets(), api.fetchBodyMetrics(),
      api.fetchFoodLogs(day), api.fetchCustomFoods(), api.fetchExercisePhotos(),
    ]);
    const photos = Object.fromEntries(photoRows.map((r) => [r.exercise_id, r.image_data]));
    setCustomPhotos(photos);
    Object.assign(state, { checks, xpEvents, badges, water, waterDay: day, templates, sessions, sets, bodyMetrics, foodLogs, foodDay: day, customFoods, photos, loaded: true });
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
    templates: [], sessions: [], sets: [], bodyMetrics: [], foodLogs: [], foodDay: null, customFoods: [], photos: {}, loaded: false, loadError: null,
  });
}
