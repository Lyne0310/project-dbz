import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNeeds, bmr } from '../../js/logic/nutrition.js';
import { e1rm, lastPerformance, weekSessions, setLabel, exerciseHistory, summarizeSession } from '../../js/logic/training.js';
import { filterExercises } from '../../js/logic/exercises.js';
import { readFileSync } from 'node:fs';

test('nutrition : Mifflin-St Jeor', () => {
  assert.equal(bmr({ weight: 56, height: 165, age: 28, sex: 'femme' }), 1290.25);
  assert.equal(bmr({ weight: 80, height: 180, age: 30, sex: 'homme' }), 1780);
  const p = { weight_kg: 56, height_cm: 165, birth_date: '1998-06-01', sex: 'femme', activity_level: 'actif' };
  assert.equal(computeNeeds(p, '2026-12-08', 'maintien').kcal, 2230);
  assert.equal(computeNeeds(p, '2026-12-08', 'seche').kcal, 1780);
  assert.equal(computeNeeds(p, '2026-12-08', 'masse').kcal, 2450);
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
