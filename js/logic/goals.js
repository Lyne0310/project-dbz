// Logique des objectifs du jour — miroir exact des règles du serveur
// (fonction SQL goal_active_on) pour l'affichage et les statistiques.
import { addDays, isoDow, rangeDays } from './dates.js?v=320';

export function isActiveOn(goal, day) {
  if (goal.kind === 'once') return goal.goal_date === day;
  if (goal.start_date > day) return false;
  if (goal.end_date && day >= goal.end_date) return false;
  if (goal.weekdays && goal.weekdays.length && !goal.weekdays.includes(isoDow(day))) return false;
  return true;
}

export function goalsForDay(goals, day) {
  return goals
    .filter((g) => isActiveOn(g, day))
    .sort((a, b) => (a.position - b.position) || String(a.created_at).localeCompare(String(b.created_at)));
}

/** Index des validations : Map<jour, Map<goal_id, validation>> */
export function indexCompletions(completions) {
  const idx = new Map();
  for (const c of completions) {
    if (!idx.has(c.day)) idx.set(c.day, new Map());
    idx.get(c.day).set(c.goal_id, c);
  }
  return idx;
}

export function dayStatus(goals, idx, day) {
  const active = goalsForDay(goals, day);
  const done = idx.get(day);
  let n = 0;
  for (const g of active) if (done && done.has(g.id)) n++;
  return { total: active.length, done: n };
}

export function isPerfect(s) {
  return s.total > 0 && s.done === s.total;
}

/** Premier jour où un objectif a existé */
export function firstGoalDay(goals) {
  let min = null;
  for (const g of goals) {
    const d = g.kind === 'once' ? g.goal_date : g.start_date;
    if (d && (!min || d < min)) min = d;
  }
  return min;
}

/**
 * Série de journées parfaites consécutives.
 * Une journée sans objectif est neutre. Si aujourd'hui n'est pas (encore)
 * terminé, la série en cours se compte à partir d'hier.
 */
export function currentStreak(goals, idx, today) {
  const floor = firstGoalDay(goals);
  if (!floor) return 0;
  let d = today;
  if (!isPerfect(dayStatus(goals, idx, today))) d = addDays(today, -1);
  let streak = 0;
  while (d >= floor) {
    const s = dayStatus(goals, idx, d);
    if (s.total === 0) { d = addDays(d, -1); continue; }
    if (s.done === s.total) streak++;
    else break;
    d = addDays(d, -1);
  }
  return streak;
}

export function computeStats(goals, completions, today) {
  const idx = indexCompletions(completions);
  const todayS = dayStatus(goals, idx, today);

  let done7 = 0, total7 = 0;
  for (const d of rangeDays(addDays(today, -6), today)) {
    const s = dayStatus(goals, idx, d);
    done7 += s.done; total7 += s.total;
  }

  const floor = firstGoalDay(goals);
  let perfectDays = 0;
  if (floor && floor <= today) {
    for (const d of rangeDays(floor, today)) if (isPerfect(dayStatus(goals, idx, d))) perfectDays++;
  }

  const series = rangeDays(addDays(today, -29), today).map((day) => {
    const s = dayStatus(goals, idx, day);
    return { day, ...s, rate: s.total ? s.done / s.total : null };
  });

  const avg = (arr) => {
    const v = arr.filter((x) => x.rate !== null);
    return v.length ? v.reduce((a, x) => a + x.rate, 0) / v.length : null;
  };
  const weeks = [0, 1, 2, 3].map((w) => avg(series.slice(series.length - 7 * (w + 1), series.length - 7 * w))).reverse();

  return {
    today: todayS,
    rate7: total7 ? done7 / total7 : null,
    perfectDays,
    streak: currentStreak(goals, idx, today),
    series,
    weeks,
  };
}

export function percent(done, total) {
  return total ? Math.round((done / total) * 100) : 0;
}

export function progressLabel(done, total) {
  const word = total > 1 ? 'objectifs terminés' : 'objectif terminé';
  return `${done}/${total} ${word} — ${percent(done, total)} %`;
}
