// Calculs d'entraînement : 1RM estimé, dernières performances, semaine, résumés.
import { addDays, isoDow, todayIn } from './dates.js?v=370';

/** 1RM estimé (formule d'Epley), uniquement pour 1 à 12 répétitions réussies */
export function e1rm(weight, reps) {
  const w = Number(weight), r = Number(reps);
  if (!w || !r || r < 1 || r > 12) return null;
  return r === 1 ? w : Math.round(w * (1 + r / 30) * 10) / 10;
}

export function sessionDay(session, tz) {
  return todayIn(tz, new Date(session.started_at));
}

export function finishedSessions(sessions) {
  return sessions.filter((s) => s.finished_at).sort((a, b) => b.started_at.localeCompare(a.started_at));
}

/** Séances terminées cette semaine (lundi → dimanche) */
export function weekSessions(sessions, today, tz) {
  const monday = addDays(today, 1 - isoDow(today));
  const sunday = addDays(monday, 6);
  return finishedSessions(sessions).filter((s) => {
    const d = sessionDay(s, tz);
    return d >= monday && d <= sunday;
  });
}

export function weekDays(today) {
  const monday = addDays(today, 1 - isoDow(today));
  return [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
}

/** Séries de la dernière séance terminée contenant cet exercice (hors séance en cours) */
export function lastPerformance(exerciseId, sessions, sets, excludeSessionId = null) {
  for (const s of finishedSessions(sessions)) {
    if (s.id === excludeSessionId) continue;
    const list = sets
      .filter((x) => x.session_id === s.id && x.exercise_id === exerciseId && x.done)
      .sort((a, b) => a.set_order - b.set_order);
    if (list.length) return { session: s, sets: list };
  }
  return null;
}

const fmtNum = (n) => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 });

export function fmtDuration(sec) {
  if (sec === null || sec === undefined) return '';
  const m = Math.floor(sec / 60), s = sec % 60;
  return m ? `${m} min${s ? ` ${String(s).padStart(2, '0')} s` : ''}` : `${s} s`;
}

export function fmtDistance(m) {
  if (m === null || m === undefined) return '';
  return m >= 1000 ? `${fmtNum(m / 1000)} km` : `${m} m`;
}

export const SET_TYPES = {
  normale: { label: 'Normale', short: '' },
  degressive: { label: 'Dégressive', short: 'D' },
  ratee: { label: 'Ratée', short: 'R' },
};

/** Texte court d'une série : « 80 kg × 12 · RPE 8 (D) » */
export function setLabel(x) {
  const parts = [];
  if (x.weight_kg !== null && x.weight_kg !== undefined && x.reps) parts.push(`${fmtNum(x.weight_kg)} kg × ${x.reps}`);
  else if (x.reps) parts.push(`${x.reps} rép.`);
  else if (x.weight_kg) parts.push(`${fmtNum(x.weight_kg)} kg`);
  if (x.distance_m) parts.push(fmtDistance(x.distance_m));
  if (x.duration_s) parts.push(fmtDuration(x.duration_s));
  let t = parts.join(' · ') || '—';
  if (x.rpe) t += ` · RPE ${fmtNum(x.rpe)}`;
  if (x.tempo) t += ` · tempo ${x.tempo}`;
  const st = SET_TYPES[x.set_type]?.short;
  if (st) t += ` (${st === 'D' ? 'dégressive' : 'ratée'})`;
  return t;
}

/** Résumé d'une séance pour l'historique */
export function summarizeSession(session, sets) {
  const own = sets.filter((x) => x.session_id === session.id && x.done)
    .sort((a, b) => a.exercise_order - b.exercise_order || a.set_order - b.set_order);
  const byEx = new Map();
  for (const x of own) {
    if (!byEx.has(x.exercise_id)) byEx.set(x.exercise_id, { id: x.exercise_id, name: x.exercise_name, sets: [] });
    byEx.get(x.exercise_id).sets.push(x);
  }
  const volume = own.reduce((a, x) => a + (x.set_type !== 'ratee' && x.weight_kg && x.reps ? x.weight_kg * x.reps : 0), 0);
  const minutes = session.finished_at ? Math.max(1, Math.round(activeSeconds(session) / 60)) : null;
  return { exercises: [...byEx.values()], setCount: own.length, volume: Math.round(volume), minutes };
}

/** Progression d'un exercice : un point par séance terminée */
export function exerciseHistory(exerciseId, sessions, sets, tz) {
  const out = [];
  for (const s of [...finishedSessions(sessions)].reverse()) {
    const list = sets.filter((x) => x.session_id === s.id && x.exercise_id === exerciseId && x.done);
    if (!list.length) continue;
    const ok = list.filter((x) => x.set_type !== 'ratee');
    const best = ok.reduce((b, x) => (!b || (x.weight_kg || 0) > (b.weight_kg || 0) || ((x.weight_kg || 0) === (b.weight_kg || 0) && (x.reps || 0) > (b.reps || 0)) ? x : b), null);
    const bestE1rm = Math.max(0, ...ok.map((x) => e1rm(x.weight_kg, x.reps) || 0)) || null;
    out.push({
      day: sessionDay(s, tz), session: s, sets: list, best,
      maxWeight: Math.max(0, ...ok.map((x) => Number(x.weight_kg) || 0)) || null,
      maxReps: Math.max(0, ...ok.map((x) => x.reps || 0)) || null,
      maxDuration: Math.max(0, ...ok.map((x) => x.duration_s || 0)) || null,
      maxDistance: Math.max(0, ...ok.map((x) => x.distance_m || 0)) || null,
      e1rm: bestE1rm,
    });
  }
  return out;
}

/** Durée active d'une séance en secondes (pauses déduites, corrections ± incluses) */
export function activeSeconds(session, nowMs = Date.now()) {
  const start = new Date(session.started_at).getTime();
  const end = session.finished_at ? new Date(session.finished_at).getTime() : session.paused_at ? new Date(session.paused_at).getTime() : nowMs;
  const pausedOpen = session.finished_at && session.paused_at ? Math.max(0, new Date(session.finished_at).getTime() - new Date(session.paused_at).getTime()) : 0;
  return Math.max(0, Math.round((end - start - (Number(session.paused_ms) || 0) - pausedOpen) / 1000) + (Number(session.time_offset_s) || 0));
}

export function fmtClock(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Nouveau record personnel ? Compare une série validée aux séances terminées précédentes
 * du même exercice. Le tout premier essai n'est pas un record (rien à battre).
 * Retourne null ou { kind: 'e1rm'|'reps', value, prev, weight, reps }.
 */
export function personalRecord(set, sessions, sets) {
  if (!set || !set.done || set.set_type === 'ratee' || !Number(set.reps)) return null;
  const done = new Set(finishedSessions(sessions).filter((s) => s.id !== set.session_id).map((s) => s.id));
  const past = sets.filter((x) => done.has(x.session_id) && x.exercise_id === set.exercise_id && x.done && x.set_type !== 'ratee' && Number(x.reps));
  const w = Number(set.weight_kg) || 0;
  if (w > 0) {
    const value = e1rm(w, set.reps);
    if (value === null) return null;
    const prevs = past.map((x) => e1rm(x.weight_kg, x.reps)).filter((v) => v !== null);
    if (!prevs.length) return null;
    const prev = Math.max(...prevs);
    return value > prev ? { kind: 'e1rm', value, prev, weight: w, reps: Number(set.reps) } : null;
  }
  const prevs = past.filter((x) => !Number(x.weight_kg)).map((x) => Number(x.reps));
  if (!prevs.length) return null;
  const prev = Math.max(...prevs);
  const reps = Number(set.reps);
  return reps > prev ? { kind: 'reps', value: reps, prev, weight: 0, reps } : null;
}

/**
 * Différences entre une séance enregistrée (modèle) et ce qui a été réellement fait.
 * sets = séries validées de la séance. Retourne une liste de changements :
 * { type: 'added', exercise_id, name, sets, reps } | { type: 'sets', exercise_id, name, from, to } | { type: 'removed', exercise_id, name, from }
 */
export function templateChanges(template, sets) {
  if (!template) return [];
  const done = sets.filter((s) => s.done).sort((a, b) => a.exercise_order - b.exercise_order || a.set_order - b.set_order);
  const groups = new Map();
  for (const s of done) {
    if (!groups.has(s.exercise_id)) groups.set(s.exercise_id, { name: s.exercise_name, sets: [] });
    groups.get(s.exercise_id).sets.push(s);
  }
  const inTpl = new Set(template.exercises.map((e) => e.exercise_id));
  const out = [];
  for (const e of template.exercises) {
    const n = groups.get(e.exercise_id)?.sets.length || 0;
    if (!n) out.push({ type: 'removed', exercise_id: e.exercise_id, name: e.exercise_name, from: e.target_sets || null });
    else if (e.target_sets && n !== Number(e.target_sets)) out.push({ type: 'sets', exercise_id: e.exercise_id, name: e.exercise_name, from: Number(e.target_sets), to: n });
  }
  for (const [id, g] of groups) {
    if (inTpl.has(id)) continue;
    const reps = g.sets.map((s) => Number(s.reps)).filter((r) => r > 0);
    const lo = reps.length ? Math.min(...reps) : null, hi = reps.length ? Math.max(...reps) : null;
    out.push({ type: 'added', exercise_id: id, name: g.name, sets: g.sets.length, reps: lo === null ? null : lo === hi ? String(lo) : `${lo}-${hi}` });
  }
  return out;
}

/** Nouvelle liste d'exercices du modèle après application des changements choisis */
export function applyTemplateChanges(template, changes, sets) {
  let list = template.exercises.map((e) => ({ ...e }));
  for (const c of changes) {
    if (c.type === 'removed') list = list.filter((e) => e.exercise_id !== c.exercise_id);
    if (c.type === 'sets') list = list.map((e) => (e.exercise_id === c.exercise_id ? { ...e, target_sets: c.to } : e));
  }
  // ordre réel de la séance, pour placer les exercices ajoutés au bon endroit
  const order = [...new Set(sets.filter((s) => s.done).sort((a, b) => a.exercise_order - b.exercise_order).map((s) => s.exercise_id))];
  for (const c of changes.filter((x) => x.type === 'added')) {
    const item = { exercise_id: c.exercise_id, exercise_name: c.name, target_sets: c.sets, target_reps: c.reps, show_rpe: true, show_tempo: false };
    const before = order.slice(0, order.indexOf(c.exercise_id)).reverse().find((id) => list.some((e) => e.exercise_id === id));
    const at = before ? list.findIndex((e) => e.exercise_id === before) + 1 : 0;
    list.splice(at, 0, item);
  }
  return list;
}
