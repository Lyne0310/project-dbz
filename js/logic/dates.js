// Dates au format ISO « AAAA-MM-JJ », calculées sans dérive de fuseau horaire.

export function todayIn(timeZone = 'Europe/Paris', now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  }
}

const toUTC = (iso) => new Date(`${iso}T00:00:00Z`);
const fromUTC = (d) => d.toISOString().slice(0, 10);

export function addDays(iso, n) {
  const d = toUTC(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUTC(d);
}

/** Jour ISO de la semaine : 1 = lundi … 7 = dimanche */
export function isoDow(iso) {
  const d = toUTC(iso).getUTCDay();
  return d === 0 ? 7 : d;
}

export function diffDays(a, b) {
  return Math.round((toUTC(a) - toUTC(b)) / 86400000);
}

export function rangeDays(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function formatLong(iso) {
  const s = toUTC(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatShort(iso) {
  return toUTC(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function formatDayMonth(iso) {
  return toUTC(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function relativeDayLabel(iso, today) {
  const d = diffDays(iso, today);
  if (d === 0) return "Aujourd'hui";
  if (d === -1) return 'Hier';
  if (d === 1) return 'Demain';
  return formatShort(iso);
}

export function ageFromBirthDate(birth, today) {
  if (!birth) return null;
  const [by, bm, bd] = birth.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age--;
  return age;
}

export const WEEKDAYS = [
  { n: 1, short: 'L', label: 'Lundi' },
  { n: 2, short: 'M', label: 'Mardi' },
  { n: 3, short: 'M', label: 'Mercredi' },
  { n: 4, short: 'J', label: 'Jeudi' },
  { n: 5, short: 'V', label: 'Vendredi' },
  { n: 6, short: 'S', label: 'Samedi' },
  { n: 7, short: 'D', label: 'Dimanche' },
];
