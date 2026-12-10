// Système de thèmes centralisé. Pour ajouter un thème : ajouter une entrée
// avec ses deux palettes (sombre + claire). Toute l'interface lit ces
// variables CSS ; aucune couleur de thème n'est codée en dur ailleurs.
//
// bg / bg2 : fond général (dégradé)    surface / surface2 : cartes
// border : bordures                     text / muted : textes
// accent / accent2 : accents            btn / onBtn : boutons principaux

const T = (bg, bg2, surface, surface2, border, text, muted, accent, accent2, btn, onBtn) =>
  ({ bg, bg2, surface, surface2, border, text, muted, accent, accent2, btn, onBtn });

export const THEMES = [
  {
    id: 'midnight-black', name: 'Midnight Black', native: 'dark',
    description: 'Noir profond, accents métalliques',
    dark:  T('#050506', '#0b0b0d', '#141416', '#1c1c1f', '#26262a', '#f5f5f6', '#9a9aa2', '#a7b0bb', '#d9dde2', '#f4f4f5', '#0a0a0b'),
    light: T('#f3f3f4', '#e9e9ec', '#ffffff', '#f5f5f6', '#e2e2e6', '#0d0d0f', '#5f5f68', '#5b6470', '#2b3038', '#111113', '#ffffff'),
  },
  {
    id: 'dark-red', name: 'Dark Red', native: 'dark',
    description: 'Noir, accents rouge intense',
    dark:  T('#070606', '#120808', '#161414', '#1f1b1b', '#2c2424', '#f7f3f3', '#a39696', '#ff2d3d', '#ff7a6b', '#e01b2c', '#ffffff'),
    light: T('#faf5f5', '#f3e9e9', '#ffffff', '#fbf6f6', '#efdede', '#170b0c', '#6f5a5b', '#d1121f', '#ef4444', '#c8101d', '#ffffff'),
  },
  {
    id: 'ocean-blue', name: 'Ocean Blue', native: 'dark',
    description: 'Bleu nuit, accents bleu électrique',
    dark:  T('#040b17', '#071a33', '#0b1a30', '#10233f', '#1a3156', '#eef5ff', '#8ea6c8', '#2f8cff', '#5ad1ff', '#1f74f0', '#ffffff'),
    light: T('#eef4fc', '#e1ecfa', '#ffffff', '#f4f8fe', '#d7e4f6', '#06142b', '#4f6584', '#1766d6', '#0ea5e9', '#1463d4', '#ffffff'),
  },
  {
    id: 'emerald-green', name: 'Emerald Green', native: 'dark',
    description: 'Noir et vert sombre, accents émeraude',
    dark:  T('#030807', '#06160f', '#0b1b15', '#10251d', '#183628', '#effaf5', '#88a99a', '#1fd39a', '#7ef0c5', '#0fb37f', '#03120c'),
    light: T('#eff8f4', '#e2f2ea', '#ffffff', '#f4fbf8', '#d6ebe1', '#05170f', '#4f6e60', '#059669', '#10b981', '#047857', '#ffffff'),
  },
  {
    id: 'purple-night', name: 'Purple Night', native: 'dark',
    description: 'Violet sombre, accents violet électrique',
    dark:  T('#0b0612', '#170b24', '#1a1026', '#231633', '#33224a', '#f7f2ff', '#a796bd', '#b15cff', '#e38bff', '#9b3cf5', '#ffffff'),
    light: T('#f6f1fc', '#ece2f8', '#ffffff', '#faf6fe', '#e6dbf3', '#170b26', '#67578a', '#8b2fe0', '#c026d3', '#7e22ce', '#ffffff'),
  },
  {
    id: 'gold-elite', name: 'Gold Elite', native: 'dark',
    description: 'Noir, accents dorés',
    dark:  T('#060605', '#0f0d08', '#161512', '#1e1c17', '#2d2a20', '#f8f5ec', '#a8a08b', '#e2b84a', '#f5dc8f', '#d9ad3c', '#151005'),
    light: T('#faf7ef', '#f3ecda', '#ffffff', '#fdfaf2', '#ece2c6', '#1a1608', '#6e664c', '#a87a0d', '#c8961c', '#9c720c', '#ffffff'),
  },
  {
    id: 'arctic-white', name: 'Arctic White', native: 'light',
    description: 'Blanc cassé, accents bleu glacier',
    dark:  T('#071017', '#0c1a24', '#101e29', '#162836', '#21384a', '#eef8fd', '#8ba7b8', '#7dd3fc', '#bae6fd', '#38bdf8', '#03131c'),
    light: T('#f5f6f3', '#ebeef0', '#e8ecef', '#f7f9fa', '#d6dde2', '#0b0f14', '#56616b', '#2a9fd0', '#7cc9e8', '#1e8fc2', '#ffffff'),
  },
  {
    id: 'graphite', name: 'Graphite', native: 'dark',
    description: 'Gris foncé, accents argentés',
    dark:  T('#18191b', '#202124', '#26282b', '#2f3134', '#3c3f43', '#f1f2f3', '#a3a7ad', '#c9ced6', '#eef1f5', '#c3c8cf', '#16171a'),
    light: T('#e9eaec', '#dfe1e4', '#f7f8f9', '#ffffff', '#d2d5d9', '#16171a', '#5c6067', '#6b7280', '#9ca3af', '#4b5058', '#ffffff'),
  },
  {
    id: 'cyber-neon', name: 'Cyber Neon', native: 'dark',
    description: 'Noir, accents cyan et magenta',
    dark:  T('#030308', '#0a0614', '#0b0b12', '#12121c', '#1f1f33', '#f2fbff', '#8d93b3', '#00ecff', '#ff2bd6', '#00e1ff', '#00141a'),
    light: T('#f3f6fb', '#ece9f7', '#ffffff', '#f7f8fd', '#dfe2f1', '#070814', '#545a7a', '#0095b3', '#d4119f', '#0089a8', '#ffffff'),
  },
  {
    id: 'sunset-orange', name: 'Sunset Orange', native: 'dark',
    description: 'Brun très sombre, accents orange et cuivre',
    dark:  T('#0e0805', '#1a0e07', '#1d1612', '#261d17', '#3a2a20', '#fbf3ec', '#b29b8a', '#ff7a1a', '#d9965b', '#f26b0f', '#ffffff'),
    light: T('#fbf4ee', '#f5e7db', '#ffffff', '#fdf8f4', '#efdccb', '#1e1008', '#7a5e4a', '#d4570a', '#b87333', '#c2500a', '#ffffff'),
  },
];

export const DEFAULT_THEME = 'midnight-black';

export function getTheme(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

// Couleurs des rangs RPG : fixes, indépendantes du thème.
export const RANK_COLORS = {
  bronze: '#c27a3f', argent: '#c0c7d1', or: '#f2c230', platine: '#5fd3c6',
  diamant: '#6aa8ff', mythique: '#b46bff', saiyan: '#ffb21e', epique: '#b46bff', monstre: '#ff4d5e', atomique: '#7dff6a',
};
