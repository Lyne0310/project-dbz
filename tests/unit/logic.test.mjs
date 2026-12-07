import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, isoDow, diffDays, todayIn, ageFromBirthDate, rangeDays } from '../../js/logic/dates.js';
import { isActiveOn, computeStats, progressLabel, currentStreak, indexCompletions } from '../../js/logic/goals.js';
import { levelFromXp, xpForLevel, levelProgress } from '../../js/logic/xp.js';
import { THEMES } from '../../js/theme/themes.js';

test('dates : calculs sans dérive (passage à l’heure d’hiver/été)', () => {
  assert.equal(addDays('2026-10-24', 2), '2026-10-26');
  assert.equal(addDays('2026-03-28', 2), '2026-03-30');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(isoDow('2026-12-07'), 1); // lundi
  assert.equal(isoDow('2026-12-13'), 7); // dimanche
  assert.equal(diffDays('2026-12-07', '2026-12-01'), 6);
  assert.equal(rangeDays('2026-12-01', '2026-12-03').length, 3);
  assert.equal(todayIn('Europe/Paris', new Date('2026-12-07T23:30:00Z')), '2026-12-08');
  assert.equal(todayIn('America/New_York', new Date('2026-12-07T23:30:00Z')), '2026-12-07');
  assert.equal(ageFromBirthDate('1998-12-08', '2026-12-07'), 27);
  assert.equal(ageFromBirthDate('1998-12-07', '2026-12-07'), 28);
});

const T = '2026-12-07';
const goals = [
  { id: 'a', kind: 'recurring', start_date: '2026-12-01', end_date: null, weekdays: null, position: 1 },
  { id: 'b', kind: 'recurring', start_date: '2026-12-01', end_date: null, weekdays: [1, 3, 5], position: 2 },
  { id: 'c', kind: 'once', goal_date: T, start_date: T, position: 3 },
  { id: 'd', kind: 'recurring', start_date: '2026-12-01', end_date: '2026-12-05', weekdays: null, position: 4 },
];

test('objectifs : jours actifs (récurrents, certains jours, ponctuels, archivés)', () => {
  assert.equal(isActiveOn(goals[0], T), true);
  assert.equal(isActiveOn(goals[0], '2026-11-30'), false);
  assert.equal(isActiveOn(goals[1], T), true);           // lundi
  assert.equal(isActiveOn(goals[1], '2026-12-08'), false); // mardi
  assert.equal(isActiveOn(goals[2], T), true);
  assert.equal(isActiveOn(goals[2], '2026-12-08'), false);
  assert.equal(isActiveOn(goals[3], '2026-12-04'), true);
  assert.equal(isActiveOn(goals[3], '2026-12-05'), false); // fin exclue
});

test('objectifs : compteur « 4/7 objectifs terminés — 57 % »', () => {
  assert.equal(progressLabel(4, 7), '4/7 objectifs terminés — 57 %');
  assert.equal(progressLabel(1, 1), '1/1 objectif terminé — 100 %');
});

test('objectifs : statistiques, journées parfaites et série', () => {
  const c = (goal_id, day) => ({ goal_id, day });
  const completions = [
    // 05/12 (sam) : a + d terminé ? d fini le 05 -> actifs : a seulement
    c('a', '2026-12-05'),
    // 06/12 (dim) : a
    c('a', '2026-12-06'),
    // 07/12 (lun) : a, b (c pas encore)
    c('a', T), c('b', T),
    // 03/12 (jeu) : a, d (b inactif) -> parfait
    c('a', '2026-12-03'), c('d', '2026-12-03'),
  ];
  const s = computeStats(goals, completions, T);
  assert.deepEqual(s.today, { total: 3, done: 2 });
  // aujourd'hui pas fini -> série comptée depuis hier : 06, 05 parfaits, 04 (ven: a,b,d) non
  assert.equal(s.streak, 2);
  assert.equal(s.perfectDays, 3); // 03, 05, 06
  assert.equal(s.series.length, 30);
  assert.equal(s.series.at(-1).day, T);
  const s2 = computeStats(goals, [...completions, c('c', T)], T);
  assert.equal(s2.streak, 3);
  assert.equal(s2.perfectDays, 4);
});

test('série : une journée sans objectif est neutre', () => {
  const g = [{ id: 'w', kind: 'recurring', start_date: '2026-11-30', end_date: null, weekdays: [1, 2, 3, 4, 5], position: 1 }];
  const comp = ['2026-12-03', '2026-12-04', T].map((day) => ({ goal_id: 'w', day }));
  assert.equal(currentStreak(g, indexCompletions(comp), T), 3); // ven, (sam, dim neutres), lun
});

test('XP : niveaux cohérents', () => {
  assert.equal(levelFromXp(0), 1);
  assert.equal(levelFromXp(99), 1);
  assert.equal(levelFromXp(100), 2);
  assert.equal(levelFromXp(299), 2);
  assert.equal(levelFromXp(300), 3);
  for (let L = 1; L < 60; L++) {
    assert.equal(levelFromXp(xpForLevel(L)), L);
    assert.equal(levelFromXp(xpForLevel(L + 1) - 1), L);
  }
  const p = levelProgress(150);
  assert.deepEqual([p.level, p.current, p.needed, p.toNext, p.pct], [2, 50, 200, 150, 25]);
});

test('thèmes : 10 thèmes complets, palettes claire et sombre', () => {
  assert.equal(THEMES.length, 10);
  assert.equal(new Set(THEMES.map((t) => t.id)).size, 10);
  const keys = ['bg', 'bg2', 'surface', 'surface2', 'border', 'text', 'muted', 'accent', 'accent2', 'btn', 'onBtn'];
  for (const t of THEMES) for (const m of ['dark', 'light']) for (const k of keys) assert.match(t[m][k], /^#[0-9a-f]{6}$/i, `${t.id}.${m}.${k}`);
});

// Contraste texte / fond (WCAG AA ≥ 4.5 pour le texte, ≥ 3 pour le texte secondaire)
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
test('thèmes : contrastes lisibles', () => {
  for (const t of THEMES) for (const m of ['dark', 'light']) {
    const p = t[m];
    assert.ok(ratio(p.text, p.surface) >= 7, `${t.id}/${m} texte`);
    assert.ok(ratio(p.muted, p.surface) >= 3.5, `${t.id}/${m} secondaire ${ratio(p.muted, p.surface).toFixed(2)}`);
    assert.ok(ratio(p.onBtn, p.btn) >= 3, `${t.id}/${m} bouton ${ratio(p.onBtn, p.btn).toFixed(2)}`);
  }
});
