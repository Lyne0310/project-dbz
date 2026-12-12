import test from 'node:test';
import assert from 'node:assert/strict';
import { personalRecord } from '../../js/logic/training.js';

const sessions = [
  { id: 'a', started_at: '2026-12-01T10:00:00Z', finished_at: '2026-12-01T11:00:00Z' },
  { id: 'live', started_at: '2026-12-12T10:00:00Z', finished_at: null },
];
const past = [
  { session_id: 'a', exercise_id: 'bench', done: true, set_type: 'normale', weight_kg: 100, reps: 5 },
  { session_id: 'a', exercise_id: 'bench', done: true, set_type: 'ratee', weight_kg: 130, reps: 3 },
  { session_id: 'a', exercise_id: 'pompes', done: true, set_type: 'normale', weight_kg: null, reps: 20 },
];
const s = (o) => ({ session_id: 'live', done: true, set_type: 'normale', ...o });

test('record battu sur le 1RM estimé (séries ratées ignorées)', () => {
  const pr = personalRecord(s({ exercise_id: 'bench', weight_kg: 105, reps: 5 }), sessions, past);
  assert.equal(pr.kind, 'e1rm');
  assert.equal(pr.prev, 116.7);
  assert.equal(pr.value, 122.5);
});
test('pas de record si égal ou inférieur', () => {
  assert.equal(personalRecord(s({ exercise_id: 'bench', weight_kg: 100, reps: 5 }), sessions, past), null);
});
test('premier essai : pas de record', () => {
  assert.equal(personalRecord(s({ exercise_id: 'squat', weight_kg: 140, reps: 3 }), sessions, past), null);
});
test('poids du corps : record en répétitions', () => {
  const pr = personalRecord(s({ exercise_id: 'pompes', weight_kg: null, reps: 22 }), sessions, past);
  assert.deepEqual([pr.kind, pr.value, pr.prev], ['reps', 22, 20]);
});
test('série ratée ou non validée : jamais de record', () => {
  assert.equal(personalRecord(s({ exercise_id: 'bench', weight_kg: 120, reps: 5, set_type: 'ratee' }), sessions, past), null);
  assert.equal(personalRecord(s({ exercise_id: 'bench', weight_kg: 120, reps: 5, done: false }), sessions, past), null);
});
