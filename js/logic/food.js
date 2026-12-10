// Aliments : recherche (Open Food Facts + base CIQUAL locale si présente), calculs.
const OFF = 'https://world.openfoodfacts.org/cgi/search.pl';
const FIELDS = 'code,product_name,product_name_fr,generic_name_fr,brands,nutriments,serving_quantity,serving_size,image_front_small_url';

export const MEALS = [
  { id: 'petit_dejeuner', label: 'Petit-déjeuner' },
  { id: 'dejeuner', label: 'Déjeuner' },
  { id: 'collation', label: 'Collation' },
  { id: 'diner', label: 'Dîner' },
];
export const UNITS = { g: 'g', ml: 'ml', unite: 'unité(s)' };

const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Math.round(Number(v) * 10) / 10);

export function fromOFF(p) {
  const n = p.nutriments || {};
  let kcal = num(n['energy-kcal_100g']);
  if (kcal === null && n.energy_100g) kcal = num(n.energy_100g / 4.184);
  const name = (p.product_name_fr || p.product_name || p.generic_name_fr || '').trim();
  if (!name || kcal === null || kcal > 900) return null;
  const sq = num(p.serving_quantity);
  return {
    source: 'off', source_id: String(p.code || ''), name: name.slice(0, 160), brand: (p.brands || '').split(',')[0].trim().slice(0, 120) || null,
    kcal_100: kcal, protein_100: num(n.proteins_100g) ?? 0, carbs_100: num(n.carbohydrates_100g) ?? 0, fat_100: num(n.fat_100g) ?? 0,
    fiber_100: num(n.fiber_100g), unit_grams: sq && sq > 0 && sq <= 5000 ? sq : null, unit_label: p.serving_size || null,
    image: p.image_front_small_url || null,
  };
}

let lastSearch = 0;
/** Recherche Open Food Facts (limite : environ 10 recherches par minute) */
export async function searchOFF(query, { signal } = {}) {
  const wait = 1200 - (Date.now() - lastSearch);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastSearch = Date.now();
  const url = `${OFF}?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=30&lc=fr&cc=fr&sort_by=unique_scans_n&fields=${FIELDS}`;
  const res = await fetch(url, { signal });
  if (res.status === 429) throw new Error('Trop de recherches d’affilée : patientez quelques secondes.');
  if (!res.ok) throw new Error('Base Open Food Facts indisponible pour le moment.');
  const data = await res.json();
  return (data.products || []).map(fromOFF).filter(Boolean);
}

export const CIQUAL_VERSION = '2025-1';
let ciqual = null;
let ciqualError = null;
/** Base CIQUAL (Anses 2025) : data/ciqual.json. En cas d'échec, on réessaie au prochain appel. */
export async function loadCiqual() {
  if (ciqual) return ciqual;
  try {
    const res = await fetch(`data/ciqual.json?v=${CIQUAL_VERSION}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    ciqual = await res.json();
    ciqualError = null;
  } catch (e) { ciqualError = e; }
  return ciqual;
}
export const ciqualStatus = () => (ciqual ? { ok: true, count: ciqual.length } : { ok: false, error: ciqualError ? String(ciqualError.message || ciqualError) : null });

const norm = (s) => String(s || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[̀-ͯ]/g, '');
const escRe = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Recherche locale, insensible aux accents ; priorité aux noms qui commencent par le mot cherché */
export function searchLocal(list, query, limit = 30) {
  const words = norm(query).split(/[\s,]+/).filter(Boolean);
  if (!words.length || !list) return [];
  const res = words.map((w) => new RegExp(`(^|[\\s,(/'-])${escRe(w)}`));
  const scored = [];
  for (const f of list) {
    const name = norm(f.name);
    const hay = `${name} ${norm(f.brand)}`;
    if (!words.every((w) => hay.includes(w))) continue;
    let score = 0;
    if (words.every((w) => name.includes(w))) score += 3;
    if (name.startsWith(words[0])) score += 4;
    res.forEach((re) => { if (re.test(name)) score += 2; });
    score -= name.length / 60;
    scored.push([score, f]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, limit).map((x) => x[1]);
}

export function gramsOf(entry) {
  const q = Number(entry.quantity) || 0;
  return entry.unit === 'unite' ? q * (Number(entry.unit_grams) || 0) : q; // ml ≈ g (densité 1)
}

export function nutrientsOf(entry) {
  const g = gramsOf(entry) / 100;
  const r = (v) => Math.round((Number(v) || 0) * g * 10) / 10;
  return { kcal: Math.round((Number(entry.kcal_100) || 0) * g), protein: r(entry.protein_100), carbs: r(entry.carbs_100), fat: r(entry.fat_100), fiber: entry.fiber_100 === null || entry.fiber_100 === undefined ? null : r(entry.fiber_100) };
}

export function totals(entries) {
  const t = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  for (const e of entries) { const n = nutrientsOf(e); t.kcal += n.kcal; t.protein += n.protein; t.carbs += n.carbs; t.fat += n.fat; t.fiber += n.fiber || 0; }
  for (const k of ['protein', 'carbs', 'fat', 'fiber']) t[k] = Math.round(t[k] * 10) / 10;
  return t;
}

/** Jauge : position du remplissage et du marqueur d'objectif (0–100 %) */
export function gauge(consumed, goal) {
  const scale = Math.max(goal * 1.2, consumed * 1.05, 1);
  return {
    fill: Math.min(100, (consumed / scale) * 100), marker: (goal / scale) * 100,
    remaining: Math.round((goal - consumed) * 10) / 10, over: consumed > goal, pct: goal ? Math.round((consumed / goal) * 100) : 0,
  };
}
