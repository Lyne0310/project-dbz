import test from 'node:test';
import assert from 'node:assert/strict';
import { templateChanges, applyTemplateChanges } from '../../js/logic/training.js';

const tpl = { exercises: [
  { exercise_id: 'bench', exercise_name: 'Développé couché', target_sets: 4, target_reps: '8' },
  { exercise_id: 'lat', exercise_name: 'Élévations latérales', target_sets: 4, target_reps: '12' },
  { exercise_id: 'fly', exercise_name: 'Écarté poulie', target_sets: 3, target_reps: '12' },
] };
const mk = (id, name, order, n, reps = [10]) => Array.from({ length: n }, (_, k) => ({ exercise_id: id, exercise_name: name, exercise_order: order, set_order: k + 1, reps: reps[k % reps.length], done: true }));

test('aucun changement : rien à proposer', () => {
  const sets = [...mk('bench', 'B', 1, 4), ...mk('lat', 'L', 2, 4), ...mk('fly', 'F', 3, 3)];
  assert.deepEqual(templateChanges(tpl, sets), []);
});
test('séries non validées ignorées', () => {
  const sets = [...mk('bench', 'B', 1, 4), ...mk('lat', 'L', 2, 4), ...mk('fly', 'F', 3, 3), { exercise_id: 'bench', exercise_order: 1, set_order: 5, done: false }];
  assert.deepEqual(templateChanges(tpl, sets), []);
});
test('ajout, séries en plus / en moins, exercice sauté', () => {
  const sets = [...mk('bench', 'Développé couché', 1, 5), ...mk('dips', 'Dips', 2, 3, [8, 10]), ...mk('lat', 'Élévations latérales', 3, 3)];
  const ch = templateChanges(tpl, sets);
  assert.deepEqual(ch.map((c) => c.type).sort(), ['added', 'removed', 'sets', 'sets']);
  assert.equal(ch.find((c) => c.type === 'added').reps, '8-10');
  const list = applyTemplateChanges(tpl, ch, sets);
  assert.deepEqual(list.map((e) => `${e.exercise_id}:${e.target_sets}`), ['bench:5', 'dips:3', 'lat:3']);
  // sans cocher la suppression, l'exercice sauté reste
  const keep = applyTemplateChanges(tpl, ch.filter((c) => c.type !== 'removed'), sets);
  assert.deepEqual(keep.map((e) => e.exercise_id), ['bench', 'dips', 'lat', 'fly']);
});
