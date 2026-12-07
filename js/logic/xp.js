// Niveaux d'athlète. L'XP est attribuée uniquement par le serveur ;
// ce module ne fait que convertir le total en niveau pour l'affichage.
// Niveau L atteint à 50 × L × (L − 1) XP : 0, 100, 300, 600, 1000, 1500…

export function xpForLevel(level) {
  return 50 * level * (level - 1);
}

export function levelFromXp(xp) {
  const x = Math.max(0, xp | 0);
  let level = Math.floor((1 + Math.sqrt(1 + x / 12.5)) / 2);
  while (xpForLevel(level + 1) <= x) level++;
  while (level > 1 && xpForLevel(level) > x) level--;
  return Math.max(1, level);
}

export function levelProgress(xp) {
  const level = levelFromXp(xp);
  const base = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return {
    level,
    xp,
    current: xp - base,
    needed: next - base,
    toNext: next - xp,
    pct: Math.round(((xp - base) / (next - base)) * 100),
    title: levelTitle(level),
  };
}

const TITLES = [
  [1, 'Recrue'], [3, 'Apprenti·e'], [5, 'Athlète'], [8, 'Compétiteur·rice'],
  [12, 'Vétéran·e'], [17, 'Élite'], [23, 'Champion·ne'], [30, 'Légende'],
];

export function levelTitle(level) {
  let t = TITLES[0][1];
  for (const [min, name] of TITLES) if (level >= min) t = name;
  return t;
}
