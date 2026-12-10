// Bibliothèque d'exercices (data/exercises.json), chargée une seule fois.
// Images : free-exercise-db (domaine public), servies par le CDN jsDelivr.
const IMG_BASE = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/';

export const SPORTS = [
  { id: 'musculation', label: 'Musculation' },
  { id: 'boxe', label: 'Boxe' },
  { id: 'lutte', label: 'Lutte' },
  { id: 'hyrox', label: 'Hyrox' },
];

export const MUSCLES = {
  pectoraux: 'Pectoraux', dos: 'Dos', epaules: 'Épaules', trapezes: 'Trapèzes', biceps: 'Biceps', triceps: 'Triceps',
  'avant-bras': 'Avant-bras', abdos: 'Abdominaux', lombaires: 'Lombaires', fessiers: 'Fessiers', quadriceps: 'Quadriceps',
  ischios: 'Ischio-jambiers', adducteurs: 'Adducteurs', abducteurs: 'Abducteurs', mollets: 'Mollets', cou: 'Cou',
  cardio: 'Cardio', 'corps-entier': 'Corps entier',
};

export const METRIC_FIELDS = {
  weight: { key: 'weight_kg', label: 'kg', step: '0.5', mode: 'decimal' },
  reps: { key: 'reps', label: 'rép.', step: '1', mode: 'numeric' },
  time: { key: 'duration_s', label: 'sec', step: '1', mode: 'numeric' },
  distance: { key: 'distance_m', label: 'm', step: '1', mode: 'numeric' },
};

let cache = null;
let byId = null;

export async function loadLibrary(url = 'data/exercises.json') {
  if (cache) return cache;
  const res = await fetch(url, { cache: 'force-cache' });
  if (!res.ok) throw new Error('Bibliothèque d’exercices indisponible');
  cache = await res.json();
  byId = new Map(cache.map((e) => [e.id, e]));
  return cache;
}

export function getExercise(id) {
  return byId?.get(id) || null;
}

let customPhotos = {};
/** Photos personnelles (exercise_id → data URL), prioritaires sur la base libre */
export function setCustomPhotos(map) { customPhotos = map || {}; }
export function hasCustomPhoto(ex) { return !!(ex && customPhotos[ex.id]); }

/** i = 0 : position de départ ; i = 1 : position finale */
export function imageUrl(ex, i = 0) {
  if (!ex) return null;
  if (customPhotos[ex.id]) return i === 0 ? customPhotos[ex.id] : null;
  return ex.images?.[i] ? IMG_BASE + ex.images[i] : null;
}

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function filterExercises(list, { query = '', sport = '', muscle = '', includeEnglish = false } = {}) {
  const q = norm(query).trim();
  const words = q ? q.split(/\s+/) : [];
  return list.filter((e) => {
    if (e.en && !includeEnglish && !q) return false;
    if (sport && e.sport !== sport) return false;
    if (muscle && !(e.muscles || []).includes(muscle) && !(e.secondary || []).includes(muscle)) return false;
    if (words.length) {
      const hay = norm(`${e.name} ${e.equipment} ${(e.muscles || []).map((m) => MUSCLES[m] || m).join(' ')}`);
      if (!words.every((w) => hay.includes(w))) return false;
      if (e.en && !includeEnglish) return true; // la recherche couvre aussi la base anglaise
    }
    return true;
  }).sort((a, b) => (a.en === b.en ? 0 : a.en ? 1 : -1)
    || (!!(a.muscles || []).includes(muscle) === !!(b.muscles || []).includes(muscle) ? 0 : (a.muscles || []).includes(muscle) ? -1 : 1));
}

export function metricOf(ex) {
  return ex?.metric || ['weight', 'reps'];
}
