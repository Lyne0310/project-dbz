// Classement par exercice : 21 rangs, de Bronze 1 à Ultra Instinct.
// Seuil = référence (homme 90 kg, 18–29 ans) × coef. poids × coef. sexe × coef. âge × multiplicateur du rang.
// Les coefficients sont des paramètres de calibration du classement, pas des standards biologiques.
import { e1rm, finishedSessions } from './training.js?v=350';

// Échelle exigeante (v2) : Or 3 = 1,20 × la référence, Ultra Instinct = 3,00 ×
export const MAX_LEVEL = 20;
export const RANKS = [
  ['Bronze 1', 'bronze', 0.40], ['Bronze 2', 'bronze', 0.50], ['Bronze 3', 'bronze', 0.60],
  ['Argent 1', 'argent', 0.70], ['Argent 2', 'argent', 0.80], ['Argent 3', 'argent', 0.90],
  ['Or 1', 'or', 1.00], ['Or 2', 'or', 1.10], ['Or 3', 'or', 1.20],
  ['Platine 1', 'platine', 1.30], ['Platine 2', 'platine', 1.40], ['Platine 3', 'platine', 1.50],
  ['Diamant 1', 'diamant', 1.62], ['Diamant 2', 'diamant', 1.74], ['Diamant 3', 'diamant', 1.86],
  ['Mythique 1', 'mythique', 2.00], ['Mythique 2', 'mythique', 2.15], ['Mythique 3', 'mythique', 2.30],
  ['Saiyan', 'saiyan', 2.50], ['Super Saiyan', 'ssj', 2.75], ['Ultra Instinct', 'ui', 3.00],
].map(([name, tier, mult], level) => ({ level, name, tier, mult }));

export const FAMILIES = {
  pectoraux: { label: 'Pectoraux', femme: 0.70 }, dos: { label: 'Dos', femme: 0.70 }, epaules: { label: 'Épaules', femme: 0.65 },
  jambes: { label: 'Jambes', femme: 0.80 }, bras: { label: 'Bras', femme: 0.65 },
};

// kind : 'charge' (charge totale), 'main' (par haltère), 'lest' (charge ajoutée au poids du corps)
// step : incrément de charge disponible. ids : exercices de la bibliothèque comptés pour ce classement.
export const RANKED = [
  { id: 'bench', name: 'Développé couché barre', family: 'pectoraux', ref: 85, kind: 'charge', step: 2.5, ids: ['Barbell_Bench_Press_-_Medium_Grip'] },
  { id: 'incline_bench', name: 'Développé incliné barre', family: 'pectoraux', ref: 70, kind: 'charge', step: 2.5, ids: ['Barbell_Incline_Bench_Press_-_Medium_Grip'] },
  { id: 'incline_db', name: 'Développé incliné haltères', family: 'pectoraux', ref: 28, kind: 'main', step: 1, ids: ['Hammer_Grip_Incline_DB_Bench_Press', 'Incline_Dumbbell_Press'] },
  { id: 'dips', name: 'Dips lestés', family: 'pectoraux', ref: 40, kind: 'lest', step: 2.5, ids: ['Dips_-_Chest_Version', 'Dips_-_Triceps_Version'] },
  { id: 'chest_press', name: 'Chest press', family: 'pectoraux', ref: 110, kind: 'charge', step: 5, machine: true, ids: ['Machine_Bench_Press', 'Leverage_Chest_Press'] },
  { id: 'pullups', name: 'Tractions lestées', family: 'dos', ref: 20, kind: 'lest', step: 2.5, ids: ['Pullups', 'Chin-Up'] },
  { id: 'barbell_row', name: 'Rowing barre', family: 'dos', ref: 70, kind: 'charge', step: 2.5, ids: ['Bent_Over_Barbell_Row'] },
  { id: 'db_row', name: 'Rowing haltère', family: 'dos', ref: 44, kind: 'main', step: 1, ids: ['One-Arm_Dumbbell_Row'] },
  { id: 'tbar_row', name: 'Rowing T-bar', family: 'dos', ref: 110, kind: 'charge', step: 2.5, machine: true, ids: ['Lying_T-Bar_Row', 'T-Bar_Row_with_Handle'] },
  { id: 'deadlift', name: 'Soulevé de terre', family: 'dos', ref: 200, kind: 'charge', step: 2.5, ids: ['Barbell_Deadlift'] },
  { id: 'seated_row', name: 'Tirage horizontal', family: 'dos', ref: 65, kind: 'charge', step: 5, machine: true, ids: ['Seated_Cable_Rows'] },
  { id: 'lat_pulldown', name: 'Tirage vertical', family: 'dos', ref: 70, kind: 'charge', step: 5, machine: true, ids: ['Wide-Grip_Lat_Pulldown', 'Close-Grip_Front_Lat_Pulldown'] },
  { id: 'ohp', name: 'Développé militaire barre', family: 'epaules', ref: 60, kind: 'charge', step: 2.5, ids: ['Standing_Military_Press', 'Seated_Barbell_Military_Press'] },
  { id: 'db_press', name: 'Développé haltères assis', family: 'epaules', ref: 24, kind: 'main', step: 1, ids: ['Dumbbell_Shoulder_Press'] },
  { id: 'arnold', name: 'Arnold press', family: 'epaules', ref: 22, kind: 'main', step: 1, ids: ['Arnold_Dumbbell_Press'] },
  { id: 'squat', name: 'Squat barre', family: 'jambes', ref: 185, kind: 'charge', step: 2.5, ids: ['Barbell_Squat'] },
  { id: 'front_squat', name: 'Front squat', family: 'jambes', ref: 155, kind: 'charge', step: 2.5, ids: ['Front_Barbell_Squat'] },
  { id: 'leg_press', name: 'Presse à cuisses', family: 'jambes', ref: 420, kind: 'charge', step: 5, machine: true, ids: ['Leg_Press'] },
  { id: 'hack_squat', name: 'Hack squat', family: 'jambes', ref: 200, kind: 'charge', step: 5, machine: true, ids: ['Hack_Squat'] },
  { id: 'rdl', name: 'Soulevé de terre roumain', family: 'jambes', ref: 180, kind: 'charge', step: 2.5, ids: ['Romanian_Deadlift'] },
  { id: 'hip_thrust', name: 'Hip thrust', family: 'jambes', ref: 300, kind: 'charge', step: 2.5, ids: ['Barbell_Hip_Thrust'] },
  { id: 'walking_lunge', name: 'Fentes marchées', family: 'jambes', ref: 100, kind: 'charge', step: 2, ids: ['Barbell_Walking_Lunge', 'Dumbbell_Lunges'], perHand: ['Dumbbell_Lunges'] },
  { id: 'close_grip', name: 'Développé couché prise serrée', family: 'bras', ref: 110, kind: 'charge', step: 2.5, ids: ['Close-Grip_Barbell_Bench_Press'] },
  { id: 'barbell_curl', name: 'Curl barre', family: 'bras', ref: 50, kind: 'charge', step: 2.5, ids: ['Barbell_Curl', 'EZ-Bar_Curl'] },
  { id: 'skullcrusher', name: 'Extension triceps barre EZ', family: 'bras', ref: 50, kind: 'charge', step: 2.5, ids: ['EZ-Bar_Skullcrusher'] },
];

export function ageCoef(age) {
  if (age === null || age === undefined) return null;
  if (age < 16) return null; // classement désactivé
  if (age < 18) return 0.75;
  if (age < 30) return 1.00;
  if (age < 40) return 0.98;
  if (age < 50) return 0.94;
  if (age < 60) return 0.88;
  if (age < 70) return 0.80;
  return 0.70;
}

export const weightCoef = (bw) => Math.pow(bw / 90, 0.67);

const roundTo = (v, step) => Math.max(step, Math.round(v / step) * step);

/** Les 19 seuils d'un exercice pour un profil, ou { disabled, reason } */
export function thresholds(ex, { weight, sex, age, refs = {} }) {
  if (!weight) return { disabled: true, reason: 'Renseignez votre poids dans le profil.' };
  if (age === null || age === undefined) return { disabled: true, reason: 'Renseignez votre date de naissance.' };
  const ca = ageCoef(age);
  if (ca === null) return { disabled: true, reason: 'Classement désactivé avant 16 ans.' };
  const cs = sex === 'femme' ? FAMILIES[ex.family].femme : sex === 'homme' ? 1 : (1 + FAMILIES[ex.family].femme) / 2;
  const ref = Number(refs[ex.id]) > 0 ? Number(refs[ex.id]) : ex.ref;
  const base = ref * weightCoef(weight) * cs * ca;
  return { values: RANKS.map((r) => roundTo(base * r.mult, ex.step)), ref, base };
}

/** Meilleure performance (1RM estimé) enregistrée pour un classement */
export function bestPerformance(ex, sessions, sets, bodyweight) {
  const done = new Set(finishedSessions(sessions).map((s) => s.id));
  let best = null;
  for (const x of sets) {
    if (!done.has(x.session_id) || !x.done || x.set_type === 'ratee' || !ex.ids.includes(x.exercise_id) || !x.reps) continue;
    let w = Number(x.weight_kg) || 0;
    let perf;
    if (ex.kind === 'lest') {
      // 1RM estimé sur la charge totale (poids du corps + lest), ramené au lest
      const total = e1rm((bodyweight || 0) + w, x.reps);
      perf = total === null ? null : Math.round((total - (bodyweight || 0)) * 10) / 10;
      if (perf !== null && perf < 0) perf = 0;
    } else {
      if (!w) continue;
      if (ex.perHand?.includes(x.exercise_id)) w *= 2;
      perf = e1rm(w, x.reps);
    }
    if (perf === null) continue;
    if (!best || perf > best.perf) best = { perf, set: x, session_id: x.session_id };
  }
  return best;
}

/** Rang atteint pour une performance (−1 = pas encore classé) */
export function levelFor(perf, values) {
  let lvl = -1;
  values.forEach((v, i) => { if (perf >= v) lvl = i; });
  return lvl;
}

/** Calcul complet pour l'affichage. storedMax : rang le plus haut déjà débloqué (conservé). */
export function rankStatus(ex, profileInfo, sessions, sets, storedMax = -1) {
  const th = thresholds(ex, profileInfo);
  if (th.disabled) return { ex, disabled: true, reason: th.reason };
  const best = bestPerformance(ex, sessions, sets, profileInfo.weight);
  const current = best ? levelFor(best.perf, th.values) : -1;
  const level = Math.max(current, storedMax);
  const next = level < MAX_LEVEL ? th.values[level + 1] : null;
  const prev = level >= 0 ? th.values[level] : 0;
  const pct = next === null ? 100 : best ? Math.max(0, Math.min(100, ((best.perf - prev) / (next - prev)) * 100)) : 0;
  return { ex, values: th.values, ref: th.ref, best, current, level, rank: level >= 0 ? RANKS[level] : null, next, nextRank: level < MAX_LEVEL ? RANKS[level + 1] : null, pct, provisional: !best };
}

export function unitLabel(ex) {
  return ex.kind === 'main' ? 'kg / main' : ex.kind === 'lest' ? 'kg de lest' : 'kg';
}
