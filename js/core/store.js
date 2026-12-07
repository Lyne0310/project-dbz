// État global de l'application + notifications de changement.
import * as api from '../data/api.js';
import { todayIn } from '../logic/dates.js';

const listeners = new Set();

export const state = {
  session: null,
  profile: null,
  goals: [],
  completions: [],
  xpEvents: [],
  badges: { defs: [], owned: [] },
  water: [],
  waterDay: null,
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

export function today() {
  return todayIn(state.profile?.timezone || 'Europe/Paris');
}

export function xpTotal() {
  return state.xpEvents.filter((e) => !e.revoked_at).reduce((a, e) => a + e.amount, 0);
}

export async function loadAll() {
  state.loadError = null;
  try {
    let profile = await api.fetchProfile();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && profile.timezone !== tz) {
      try { profile = await api.updateProfile({ timezone: tz }); } catch { /* fuseau non reconnu : on garde l'ancien */ }
    }
    state.profile = profile;
    const day = today();
    const [goals, completions, xpEvents, badges, water] = await Promise.all([
      api.fetchGoals(), api.fetchCompletions(), api.fetchXpEvents(), api.fetchBadges(), api.fetchWater(day),
    ]);
    Object.assign(state, { goals, completions, xpEvents, badges, water, waterDay: day, loaded: true });
  } catch (e) {
    state.loadError = e;
  }
  emit('all');
}

export async function reloadGamification() {
  const [xpEvents, badges] = await Promise.all([api.fetchXpEvents(), api.fetchBadges()]);
  Object.assign(state, { xpEvents, badges });
  emit('xp');
}

export async function reloadGoals() {
  const [goals, completions] = await Promise.all([api.fetchGoals(), api.fetchCompletions()]);
  Object.assign(state, { goals, completions });
  emit('goals');
}

export function reset() {
  Object.assign(state, {
    session: null, profile: null, goals: [], completions: [], xpEvents: [],
    badges: { defs: [], owned: [] }, water: [], waterDay: null, loaded: false, loadError: null,
  });
}
