// Besoins nutritionnels journaliers.
// Métabolisme de base : équation de Mifflin-St Jeor (1990)
//   femme : 10 × poids + 6,25 × taille − 5 × âge − 161
//   homme : 10 × poids + 6,25 × taille − 5 × âge + 5
// Dépense totale = métabolisme de base × facteur d'activité.
import { ageFromBirthDate } from './dates.js?v=330';

// Coefficients d'activité classiques (dépense totale / métabolisme de base)
export const PAL = [1.2, 1.375, 1.55, 1.725, 1.9];
export const PAL_LABELS = ['sédentaire', 'activité légère', 'activité modérée', 'activité élevée', 'activité très élevée'];

// Activité de la journée HORS sport (métier, pas, déplacements)
export const DAILY_BONUS = { sedentaire: 0, leger: 0.25, modere: 0.5, actif: 1, tres_actif: 1.5 };

/** Séances par semaine → niveau (0 à 3) */
export function trainingLevel(perWeek) {
  const n = Number(perWeek) || 0;
  if (n <= 0) return 0;
  if (n <= 2) return 1;
  if (n <= 5) return 2;
  return 3;
}

/** Coefficient combiné, sans surestimer les séances : interpolation entre les 5 coefficients */
export function activityFactor(dailyActivity, sessionsPerWeek) {
  const idx = Math.min(4, trainingLevel(sessionsPerWeek) + (DAILY_BONUS[dailyActivity] ?? 0));
  const lo = Math.floor(idx), hi = Math.min(4, lo + 1), t = idx - lo;
  return { factor: Math.round((PAL[lo] + (PAL[hi] - PAL[lo]) * t) * 1000) / 1000, idx };
}

export const NUTRITION_GOALS = {
  seche:    { label: 'Sèche',          kcalFactor: 0.80, proteinPerKg: 2.0, note: 'Déficit de 20 %' },
  recomposition: { label: 'Recompo.',  kcalFactor: 0.90, proteinPerKg: 2.0, note: 'Léger déficit de 10 %' },
  maintien: { label: 'Maintien',       kcalFactor: 1.00, proteinPerKg: 1.6, note: 'Calories d’équilibre' },
  masse:    { label: 'Prise de masse', kcalFactor: 1.10, proteinPerKg: 1.8, note: 'Surplus de 10 %' },
};

export function bmr({ weight, height, age, sex }) {
  const base = 10 * weight + 6.25 * height - 5 * age;
  if (sex === 'femme') return base - 161;
  if (sex === 'homme') return base + 5;
  return base - 78; // « autre » : moyenne des deux formules
}

/**
 * @returns {{missing:string[]}|{bmr,tdee,kcal,protein,fat,carbs,fiber,waterMl,goal,age,factor}}
 */
export function computeNeeds(profile, today, goalKey = profile?.nutrition_goal || 'maintien') {
  const missing = [];
  const weight = Number(profile?.weight_kg);
  const height = Number(profile?.height_cm);
  const age = ageFromBirthDate(profile?.birth_date, today);
  if (!weight) missing.push('poids');
  if (!height) missing.push('taille');
  if (age === null || age === undefined) missing.push('date de naissance');
  if (!profile?.sex) missing.push('sexe');
  if (!profile?.activity_level) missing.push('activité quotidienne');
  if (missing.length) return { missing };

  const goal = NUTRITION_GOALS[goalKey] || NUTRITION_GOALS.maintien;
  const perWeek = Array.isArray(profile.training_weekdays) ? profile.training_weekdays.length : (profile.training_days_per_week || 0);
  const { factor, idx } = activityFactor(profile.activity_level, perWeek);
  const b = bmr({ weight, height, age, sex: profile.sex });
  const tdee = b * factor;
  // Mineur·e : sèche possible mais progressive (déficit limité à 10 %, jamais sous 1,4 × le métabolisme de base)
  const minor = age < 18;
  const kFactor = minor ? Math.max(0.90, goal.kcalFactor) : goal.kcalFactor;
  let computed = Math.round(tdee * kFactor / 10) * 10;
  if (minor && kFactor < 1) computed = Math.max(computed, Math.round((b * 1.4) / 10) * 10);
  const override = Number(profile.calorie_target_override) || null;
  const kcal = override || computed;
  const protein = Math.round(weight * (age < 18 ? Math.min(goal.proteinPerKg, 1.6) : goal.proteinPerKg));
  // Lipides : 0,9 g/kg, et au moins 20 % des calories
  const fat = Math.round(Math.max(weight * 0.9, (kcal * 0.2) / 9));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const fiber = Math.round((kcal / 1000) * 14); // 14 g pour 1 000 kcal
  const waterMl = Math.round((weight * 35) / 50) * 50; // 35 ml/kg
  return { bmr: Math.round(b), tdee: Math.round(tdee), kcal, computed, override, protein, fat, carbs, fiber, waterMl, goal: goalKey, age, factor, palLabel: PAL_LABELS[Math.round(idx)], perWeek, minor };
}
