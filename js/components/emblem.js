// Emblème de rang : hexagone biseauté avec reflet, sous-rang en chiffres romains,
// ailes à partir de Diamant, couronne et halo pour les rangs ultimes.

const PAL = {
  bronze: ['#c27a3f', '#8a5326', '#e0a172', '#3a1e08'],
  argent: ['#c0c7d1', '#7f8794', '#eef1f5', '#2a2f38'],
  or: ['#f2c230', '#b8860b', '#fff0a8', '#4a3300'],
  platine: ['#5fd3c6', '#2a8f86', '#c8f5ef', '#0b3a35'],
  diamant: ['#7bb4ff', '#3f7fdc', '#d7e8ff', '#082f57'],
  mythique: ['#bd7dff', '#8a44df', '#ead6ff', '#2a1050'],
  saiyan: ['#ff9a33', '#d45f00', '#ffd9a8', '#3a1800'],
  ssj: ['#ffd21a', '#f0a800', '#fff6b0', '#4a3300'],
  ui: ['#f4f7ff', '#b9c6e6', '#ffffff', '#1a2340'],
};
const WINGS = new Set(['diamant', 'mythique', 'saiyan', 'ssj', 'ui']);
const CROWN = new Set(['saiyan', 'ssj', 'ui']);
const ROMAN = { 1: 'I', 2: 'II', 3: 'III' };

const hex = (r) => `M0 ${-r} L${r * 0.866} ${-r / 2} L${r * 0.866} ${r / 2} L0 ${r} L${-r * 0.866} ${r / 2} L${-r * 0.866} ${-r / 2} Z`;

export function emblemLabel(rank) {
  if (rank.tier === 'ui') return 'UI';
  if (rank.tier === 'ssj') return 'SS';
  if (rank.tier === 'saiyan') return '★';
  return ROMAN[rank.name.split(' ')[1]] || '';
}

let uid = 0;
/** SVG de l'emblème (rank = élément de RANKS) */
export function emblemSVG(rank, size = 48) {
  const [base, dark, light, ink] = PAL[rank.tier] || PAL.bronze;
  const id = `em${++uid}`;
  const outline = rank.tier === 'ui' ? ' stroke="#8ea2cc" stroke-width="1"' : '';
  return `<svg class="emblem-svg tier-${rank.tier}" width="${size}" height="${size}" viewBox="-42 -44 84 84" aria-hidden="true" focusable="false">
    <defs>
      <clipPath id="${id}c"><path d="${hex(27)}"/></clipPath>
      <linearGradient id="${id}g" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    </defs>
    ${CROWN.has(rank.tier) ? `<circle r="40" fill="${base}" opacity=".2" class="em-halo"/>` : ''}
    ${WINGS.has(rank.tier) ? `<path d="M-26-4 L-41-17 L-39 9 Z M26-4 L41-17 L39 9 Z" fill="${light}"${outline}/>` : ''}
    ${CROWN.has(rank.tier) ? `<path d="M-10-38 L-6-31 L0-41 L6-31 L10-38 L10-32 L-10-32 Z" fill="${light}"${outline}/>` : ''}
    <path d="${hex(30)}" fill="${dark}"/>
    <path d="${hex(27)}" fill="${base}"/>
    <path d="M0-27 L23.4-13.5 L0 0 L-23.4-13.5 Z" fill="${light}" opacity=".6"/>
    <g clip-path="url(#${id}c)"><rect class="em-shine" x="-20" y="-30" width="18" height="60" fill="url(#${id}g)" transform="skewX(-20)"/></g>
    <path d="${hex(23)}" fill="none" stroke="${ink}" stroke-opacity=".55" stroke-width="1.5"/>
    <text x="0" y="6.5" text-anchor="middle" font-size="${rank.tier === 'saiyan' ? 19 : 17}" class="em-label" fill="${ink}">${emblemLabel(rank)}</text>
  </svg>`;
}
