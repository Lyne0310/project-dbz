import { getTheme, DEFAULT_THEME, RANK_COLORS } from './themes.js?v=340';

const LS_KEY = 'athletic.theme';
const media = window.matchMedia('(prefers-color-scheme: dark)');
let current = { theme: DEFAULT_THEME, mode: 'dark' };

export function resolveMode(mode) {
  if (mode === 'auto') return media.matches ? 'dark' : 'light';
  return mode === 'light' ? 'light' : 'dark';
}

export function applyTheme(themeId, mode) {
  const theme = getTheme(themeId);
  current = { theme: theme.id, mode: mode || theme.native };
  const scheme = resolveMode(current.mode);
  const p = theme[scheme];
  const root = document.documentElement;
  const vars = {
    '--bg': p.bg, '--bg-2': p.bg2, '--surface': p.surface, '--surface-2': p.surface2,
    '--border': p.border, '--text': p.text, '--muted': p.muted,
    '--accent': p.accent, '--accent-2': p.accent2, '--btn': p.btn, '--on-btn': p.onBtn,
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  for (const [k, v] of Object.entries(RANK_COLORS)) root.style.setProperty(`--rank-${k}`, v);
  root.dataset.scheme = scheme;
  root.dataset.theme = theme.id;
  root.dataset.decor = theme.decor || '';
  root.style.colorScheme = scheme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', p.bg);
  root.style.background = p.bg;
  try { localStorage.setItem(LS_KEY, JSON.stringify({ ...current, bg: p.bg })); } catch { /* stockage indisponible */ }
  return current;
}

export function currentTheme() {
  return { ...current };
}

/** Restaure instantanément le dernier thème (avant même la connexion). */
export function bootTheme() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch { /* ignore */ }
  applyTheme(saved?.theme || DEFAULT_THEME, saved?.mode || 'dark');
}

media.addEventListener?.('change', () => {
  if (current.mode === 'auto') applyTheme(current.theme, 'auto');
});
