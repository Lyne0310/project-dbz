import test from 'node:test';
import assert from 'node:assert/strict';
import { RANKED, RANKS, thresholds, bestPerformance, levelFor, rankStatus, ageCoef, weightCoef } from '../../js/logic/ranks.js';

test('rangs : 25 exercices, 19 rangs, formule', () => {
  assert.equal(RANKED.length, 25);
  assert.equal(RANKS.length, 19);
  assert.equal(RANKS[8].name, 'Or 3'); assert.equal(RANKS[8].mult, 1);
  assert.equal(RANKS[18].name, 'Saiyan');
  for (let i = 1; i < 19; i++) assert.ok(RANKS[i].mult > RANKS[i - 1].mult);
  assert.equal(weightCoef(90), 1);
  assert.deepEqual([ageCoef(15), ageCoef(17), ageCoef(25), ageCoef(35), ageCoef(72)], [null, 0.75, 1, 0.98, 0.7]);
  const bench = RANKED.find((x) => x.id === 'bench');
  assert.equal(thresholds(bench, { weight: 90, sex: 'homme', age: 25 }).values[8], 85);   // référence Or 3
  assert.equal(thresholds(bench, { weight: 56, sex: 'femme', age: 28 }).values[8], 42.5); // 85 × 0,7277 × 0,70 = 43,3 → 42,5
  assert.ok(thresholds(bench, { weight: 56, sex: 'femme', age: 15 }).disabled);
  assert.equal(thresholds(RANKED.find((x) => x.id === 'leg_press'), { weight: 90, sex: 'homme', age: 25, refs: { leg_press: 300 } }).values[8], 300);
});

test('rangs : performance (1RM estimé, lest, séries ratées exclues) et conservation', () => {
  const sessions = [{ id: 's', started_at: '2026-12-01T10:00:00Z', finished_at: '2026-12-01T11:00:00Z' }];
  const sets = [
    { session_id: 's', exercise_id: 'Barbell_Bench_Press_-_Medium_Grip', weight_kg: 40, reps: 5, done: true, set_type: 'normale' },
    { session_id: 's', exercise_id: 'Barbell_Bench_Press_-_Medium_Grip', weight_kg: 60, reps: 1, done: true, set_type: 'ratee' },
    { session_id: 's', exercise_id: 'Pullups', weight_kg: 5, reps: 6, done: true, set_type: 'normale' },
  ];
  const bench = RANKED.find((x) => x.id === 'bench');
  assert.equal(bestPerformance(bench, sessions, sets, 56).perf, 46.7);
  const pull = RANKED.find((x) => x.id === 'pullups');
  assert.equal(bestPerformance(pull, sessions, sets, 56).perf, 17.2); // (56+5)×1,2 − 56
  const info = { weight: 56, sex: 'femme', age: 28 };
  const st = rankStatus(bench, info, sessions, sets);
  assert.equal(st.rank.name, 'Platine 1');
  assert.equal(levelFor(10, st.values), -1);
  const kept = rankStatus(bench, { ...info, weight: 80 }, sessions, sets, st.level);
  assert.equal(kept.rank.name, 'Platine 1', 'un rang obtenu reste acquis');
});
