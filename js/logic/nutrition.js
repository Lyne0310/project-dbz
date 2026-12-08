// Besoins nutritionnels journaliers.
// Métabolisme de base : équation de Mifflin-St Jeor (1990)
//   femme : 10 × poids + 6,25 × taille − 5 × âge − 161
//   homme : 10 × poids + 6,25 × taille − 5 × âge + 5
// Dépense totale = métabolisme de base × facteur d'activité.
import { ageFromBirthDate } from './dates.js';

export const ACTIVITY_FACTORS = {
  sedentaire: 1.2, leger: 1.375, modere: 1.55, actif: 1.725, tres_actif: 1.9,
};

export const NUTRITION_GOALS = {
  seche:    { label: 'Sèche',          kcalFactor: 0.80, proteinPerKg: 2.0, note: 'Déficit de 20 %' },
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
  const factor = ACTIVITY_FACTORS[profile.activity_level];
  const b = bmr({ weight, height, age, sex: profile.sex });
  const tdee = b * factor;
  const kcal = Math.round(tdee * goal.kcalFactor / 10) * 10;
  const protein = Math.round(weight * goal.proteinPerKg);
  // Lipides : 0,9 g/kg, et au moins 20 % des calories
  const fat = Math.round(Math.max(weight * 0.9, (kcal * 0.2) / 9));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const fiber = Math.round((kcal / 1000) * 14); // 14 g pour 1 000 kcal
  const waterMl = Math.round((weight * 35) / 50) * 50; // 35 ml/kg
  return { bmr: Math.round(b), tdee: Math.round(tdee), kcal, protein, fat, carbs, fiber, waterMl, goal: goalKey, age, factor };
}
