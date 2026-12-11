import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNeeds, bmr } from '../../js/logic/nutrition.js';
import { nutrientsOf, totals, gauge, fromOFF } from '../../js/logic/food.js';
import { e1rm, lastPerformance, weekSessions, setLabel, exerciseHistory, summarizeSession } from '../../js/logic/training.js';
import { filterExercises } from '../../js/logic/exercises.js';
import { readFileSync } from 'node:fs';

test('nutrition : Mifflin-St Jeor', () => {
  assert.equal(bmr({ weight: 56, height: 165, age: 28, sex: 'femme' }), 1290.25);
  assert.equal(bmr({ weight: 80, height: 180, age: 30, sex: 'homme' }), 1780);
  const p = { weight_kg: 56, height_cm: 165, birth_date: '1998-06-01', sex: 'femme', activity_level: 'sedentaire', training_weekdays: [1, 2, 3, 4, 5] };
  assert.equal(computeNeeds(p, '2026-12-08', 'maintien').kcal, 2000);   // 1290 × 1,55
  assert.equal(computeNeeds(p, '2026-12-08', 'recomposition').kcal, 1800);
  assert.equal(computeNeeds(p, '2026-12-08', 'seche').kcal, 1600);
  assert.equal(computeNeeds(p, '2026-12-08', 'masse').kcal, 2200);
  assert.equal(computeNeeds({ ...p, activity_level: 'actif' }, '2026-12-08').factor, 1.725);
  assert.equal(computeNeeds({ ...p, training_weekdays: [] }, '2026-12-08').factor, 1.2);
  assert.equal(computeNeeds({ ...p, calorie_target_override: 1900 }, '2026-12-08').kcal, 1900);
  const minor = computeNeeds({ ...p, birth_date: '2011-01-01' }, '2026-12-08', 'seche');
  assert.ok(minor.minor && minor.kcal >= Math.round(minor.tdee * 0.9 / 10) * 10 && minor.kcal < minor.tdee, 'sèche possible pour un·e mineur·e, déficit limité à 10 %');
  assert.ok(minor.protein <= Math.round(56 * 1.6), 'protéines adaptées');
  const n = computeNeeds(p, '2026-12-08', 'seche');
  assert.ok(Math.abs(n.protein * 4 + n.carbs * 4 + n.fat * 9 - n.kcal) <= 4, 'macros = calories');
  assert.deepEqual(computeNeeds({ weight_kg: 56 }, '2026-12-08').missing, ['taille', 'date de naissance', 'sexe', 'activité quotidienne']);
});

const sessions = [
  { id: 's1', name: 'A', started_at: '2026-12-01T17:00:00Z', finished_at: '2026-12-01T18:10:00Z' },
  { id: 's2', name: 'A', started_at: '2026-12-07T17:00:00Z', finished_at: '2026-12-07T18:00:00Z' },
  { id: 's3', name: 'A', started_at: '2026-12-08T17:00:00Z', finished_at: null },
];
const sets = [
  { session_id: 's1', exercise_id: 'Leg_Press', exercise_name: 'Presse', exercise_order: 1, set_order: 1, weight_kg: 70, reps: 12, done: true, set_type: 'normale' },
  { session_id: 's2', exercise_id: 'Leg_Press', exercise_name: 'Presse', exercise_order: 1, set_order: 1, weight_kg: 80, reps: 12, rpe: 8, done: true, set_type: 'normale' },
  { session_id: 's2', exercise_id: 'Leg_Press', exercise_name: 'Presse', exercise_order: 1, set_order: 2, weight_kg: 100, reps: 3, done: true, set_type: 'ratee' },
  { session_id: 's3', exercise_id: 'Leg_Press', exercise_name: 'Presse', exercise_order: 1, set_order: 1, weight_kg: 85, reps: 10, done: true, set_type: 'normale' },
];

test('entraînement : 1RM, dernière séance, semaine, libellés', () => {
  assert.equal(e1rm(100, 1), 100);
  assert.equal(e1rm(80, 12), 112);
  assert.equal(e1rm(80, 15), null);
  const last = lastPerformance('Leg_Press', sessions, sets, 's3');
  assert.equal(last.session.id, 's2');
  assert.equal(last.sets.length, 2);
  assert.equal(weekSessions(sessions, '2026-12-08', 'Europe/Paris').length, 1); // lundi 7 → s2 ; s3 non terminée
  assert.equal(setLabel(sets[1]), '80 kg × 12 · RPE 8');
  assert.equal(setLabel(sets[2]), '100 kg × 3 (ratée)');
  assert.equal(setLabel({ duration_s: 95, set_type: 'normale' }), '1 min 35 s');
  const h = exerciseHistory('Leg_Press', sessions, sets, 'Europe/Paris');
  assert.deepEqual(h.map((x) => x.maxWeight), [70, 80]); // la série ratée ne compte pas comme record
  const sum = summarizeSession(sessions[1], sets);
  assert.equal(sum.volume, 960);
  assert.equal(sum.minutes, 60);
});

test('bibliothèque : au moins 800 exercices, filtres', () => {
  const list = JSON.parse(readFileSync(new URL('../../data/exercises.json', import.meta.url)));
  assert.ok(list.length >= 800);
  for (const s of ['musculation', 'boxe', 'lutte', 'hyrox']) assert.ok(list.some((e) => e.sport === s), s);
  assert.ok(filterExercises(list, { sport: 'boxe' }).length >= 15);
  assert.ok(filterExercises(list, { muscle: 'fessiers' }).some((e) => e.name === 'Hip thrust barre'));
  assert.ok(filterExercises(list, { query: 'developpe couche' }).some((e) => e.name === 'Développé couché barre'), 'recherche sans accents');
  assert.ok(filterExercises(list, {}).every((e) => !e.en), 'base anglaise masquée par défaut');
  assert.ok(filterExercises(list, { includeEnglish: true }).length > 700);
});

test('aliments : calculs du journal et jauges', () => {
  const poulet = { quantity: 150, unit: 'g', kcal_100: 121, protein_100: 22.5, carbs_100: 0, fat_100: 3.4 };
  const riz = { quantity: 200, unit: 'g', kcal_100: 146, protein_100: 2.9, carbs_100: 31.7, fat_100: 0.6 };
  const hv = { quantity: 100, unit: 'g', kcal_100: 25, protein_100: 1.8, carbs_100: 3.2, fat_100: 0.2 };
  assert.equal(totals([poulet, riz, hv]).kcal, 499);
  assert.equal(nutrientsOf({ quantity: 2, unit: 'unite', unit_grams: 60, kcal_100: 140, protein_100: 12.7 }).kcal, 168);
  const g = gauge(1900, 2800);
  assert.equal(g.remaining, 900); assert.equal(g.over, false); assert.ok(g.marker > g.fill);
  assert.equal(gauge(3000, 2800).over, true);
  assert.equal(fromOFF({ code: '1', product_name_fr: 'X', nutriments: { energy_100g: 418.4 } }).kcal_100, 100);
  assert.equal(fromOFF({ code: '1', product_name: '', nutriments: {} }), null);
});
