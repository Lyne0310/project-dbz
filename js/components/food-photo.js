// Vraies photos des aliments :
// - aliment perso : la photo prise par l'utilisatrice (enregistrée dans son compte) ;
// - produit de marque : la photo de l'emballage (Open Food Facts) ;
// - aliment de base (CIQUAL) : une photo libre de droits trouvée sur Wikipédia d'après le nom.
// Si rien ne charge, le pictogramme reste affiché.
import { esc } from '../core/dom.js?v=371';
import { foodEmoji } from '../logic/food-illus.js?v=371';
import { state } from '../core/store.js?v=371';

// Termes de recherche plus précis que le nom (sinon « Poulet » donnerait l'animal)
const TERMS = [
  [/(^|[\s,(])(oeuf|œuf)/, 'œuf de poule aliment'], [/blanc d'oeuf|blanc d'œuf/, 'blanc d’œuf'],
  [/poulet/, 'viande de poulet'], [/dinde/, 'viande de dinde'], [/\bboeuf|bœuf|steak|bavette|entrecôte|rumsteck|faux-filet/, 'viande bovine steak'],
  [/haché/, 'steak haché'], [/veau/, 'viande de veau'], [/porc|côte de porc|filet mignon/, 'viande de porc'], [/agneau|gigot/, 'viande d’agneau'],
  [/jambon/, 'jambon'], [/saumon/, 'saumon fumé assiette'], [/thon/, 'thon en conserve'], [/cabillaud|colin|merlu|lieu/, 'filet de cabillaud'],
  [/crevette/, 'crevettes cuites'], [/\briz\b/, 'riz cuit'], [/pâtes|spaghetti|macaroni|tagliatelle|penne/, 'pâtes alimentaires'],
  [/pomme de terre/, 'pomme de terre'], [/patate douce/, 'patate douce'], [/flocon d'avoine|avoine|porridge/, 'flocons d’avoine'],
  [/lait\b|lait demi|lait entier|lait écrémé/, 'verre de lait'], [/yaourt|yogourt/, 'yaourt'], [/skyr/, 'skyr'], [/fromage blanc/, 'fromage blanc'],
  [/beurre de cacahuète|beurre d'arachide/, 'beurre de cacahuète'], [/beurre/, 'beurre'], [/huile d'olive/, 'huile d’olive'],
  [/whey|protéine en poudre|isolat/, 'protéine de lactosérum'], [/haricot vert/, 'haricot vert'], [/petits pois/, 'petit pois'],
  [/pois chiche/, 'pois chiche'], [/lentille/, 'lentille cultivée'], [/avocat/, 'avocat fruit'], [/orange/, 'orange fruit'],
  [/kiwi/, 'kiwi fruit'], [/pêche/, 'pêche fruit'], [/mûre/, 'mûre fruit'], [/chou-fleur/, 'chou-fleur'], [/salade|laitue/, 'laitue'],
  [/champignon de paris|champignon/, 'champignon de Paris'], [/pain complet/, 'pain complet'], [/baguette|pain blanc|pain courant/, 'baguette de pain'],
  [/café/, 'tasse de café'], [/thé\b/, 'tasse de thé'], [/^eau\b|^eaux?\b/, 'verre d’eau'],
];

/** Terme de recherche Wikipédia pour un aliment de base */
export function photoTerm(f) {
  const n = String(f.name || '').toLowerCase();
  for (const [re, t] of TERMS) if (re.test(n)) return t;
  return n.split(/[,(]/)[0].trim().split(/\s+/).slice(0, 4).join(' ');
}

const CACHE_KEY = 'dbz.foodphotos.v1';
let cache = null;
const getCache = () => {
  if (!cache) { try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch { cache = {}; } }
  return cache;
};
const saveCache = () => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(getCache())); } catch { /* stockage plein */ } };

const pending = new Map();
let running = 0; const queue = [];
function limited(fn) {
  return new Promise((resolve) => {
    const go = async () => { running++; try { resolve(await fn()); } finally { running--; queue.shift()?.(); } };
    if (running < 4) go(); else queue.push(go);
  });
}

/** URL de la photo Wikipédia pour un terme ('' si aucune) */
export function wikiPhoto(term) {
  const c = getCache();
  if (term in c) return Promise.resolve(c[term]);
  if (pending.has(term)) return pending.get(term);
  const p = limited(async () => {
    try {
      const url = `https://fr.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=0&gsrlimit=3`
        + `&gsrsearch=${encodeURIComponent(term)}&prop=pageimages&piprop=thumbnail&pithumbsize=320&pilicense=free`;
      const r = await fetch(url);
      if (!r.ok) return '';
      const pages = Object.values((await r.json())?.query?.pages || {}).sort((a, b) => a.index - b.index);
      const src = pages.find((pg) => pg.thumbnail?.source)?.thumbnail.source || '';
      c[term] = src; saveCache();
      return src;
    } catch { return ''; } // hors ligne : on réessaiera plus tard
  });
  pending.set(term, p);
  p.finally(() => pending.delete(term));
  return p;
}

/** Photo connue directement (sans recherche) */
function directPhoto(f) {
  if (f.image_data) return f.image_data;
  if (f.source === 'custom') {
    const cf = state.customFoods?.find((x) => x.id === f.source_id || x.id === f.id);
    if (cf?.image_data) return cf.image_data;
  }
  return f.image || f.image_url || null;
}

/** Vignette d'un aliment : vraie photo si possible, pictogramme sinon */
export function foodThumb(f, cls = '') {
  const emo = foodEmoji(f);
  const src = directPhoto(f);
  if (src) {
    return `<span class="fthumb ${cls}"><img src="${esc(src)}" alt="" loading="lazy" decoding="async" data-emo="${emo}"></span>`;
  }
  if (f.source === 'custom') return `<span class="fthumb ${cls}"><span class="fthumb-emo" aria-hidden="true">${emo}</span></span>`;
  return `<span class="fthumb ${cls}" data-wiki="${esc(photoTerm(f))}"><span class="fthumb-emo" aria-hidden="true">${emo}</span></span>`;
}

/** Charge les photos Wikipédia et gère les images en erreur dans un bloc affiché */
export function hydrateFoodPhotos(root) {
  root.querySelectorAll('.fthumb img[data-emo]').forEach((img) => {
    img.addEventListener('error', () => { img.replaceWith(Object.assign(document.createElement('span'), { className: 'fthumb-emo', textContent: img.dataset.emo })); }, { once: true });
  });
  root.querySelectorAll('.fthumb[data-wiki]').forEach((el) => {
    const term = el.dataset.wiki;
    el.removeAttribute('data-wiki');
    wikiPhoto(term).then((src) => {
      if (!src || !el.isConnected) return;
      const img = new Image();
      img.alt = ''; img.decoding = 'async';
      img.onload = () => { el.querySelector('.fthumb-emo')?.remove(); el.prepend(img); el.classList.add('loaded'); };
      img.src = src;
    });
  });
}
