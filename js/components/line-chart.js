// Graphique en courbe SVG, responsive, couleurs du thème.
import { esc } from '../core/dom.js?v=350';
import { formatDayMonth, diffDays } from '../logic/dates.js?v=350';

/**
 * series : [{ label, color?, points: [{ day: 'AAAA-MM-JJ', value }] }]
 * unit   : texte ajouté aux valeurs (« kg », « % »…)
 */
export function lineChartHTML(series, { unit = "", height = 200, digits = 1 } = {}) {
  const all = series.flatMap((s) => s.points);
  if (!all.length) return '';
  const W = 360, H = height, padL = 40, padR = 14, padT = 14, padB = 26;
  const days = all.map((p) => p.day).sort();
  const d0 = days[0], d1 = days[days.length - 1];
  const span = Math.max(1, diffDays(d1, d0));
  let min = Math.min(...all.map((p) => p.value)), max = Math.max(...all.map((p) => p.value));
  if (min === max) { min -= 1; max += 1; }
  const pad = (max - min) * 0.12; min -= pad; max += pad;
  const x = (day) => padL + (all.length === 1 ? (W - padL - padR) / 2 : (diffDays(day, d0) / span) * (W - padL - padR));
  const y = (v) => padT + (1 - (v - min) / (max - min)) * (H - padT - padB);
  const fmt = (v) => Number(v).toLocaleString('fr-FR', { maximumFractionDigits: digits });
  const ticks = [0, 0.5, 1].map((t) => min + t * (max - min));
  const colors = ['var(--accent)', 'var(--accent-2)', 'var(--muted)'];
  return `
    <svg class="line-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map((s) => s.label).join(', '))}">
      ${ticks.map((v) => `<line x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}" class="lc-grid"/>
        <text x="${padL - 6}" y="${y(v) + 4}" text-anchor="end" class="lc-label">${fmt(v)}</text>`).join('')}
      <text x="${padL}" y="${H - 6}" class="lc-label">${esc(formatDayMonth(d0))}</text>
      ${d1 !== d0 ? `<text x="${W - padR}" y="${H - 6}" text-anchor="end" class="lc-label">${esc(formatDayMonth(d1))}</text>` : ''}
      ${series.map((s, i) => {
        const pts = [...s.points].sort((a, b) => a.day.localeCompare(b.day));
        const c = s.color || colors[i % colors.length];
        const path = pts.map((p, j) => `${j ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
        return `<path d="${path}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
          ${pts.map((p) => `<circle cx="${x(p.day).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="3.5" fill="${c}" vector-effect="non-scaling-stroke"><title>${esc(formatDayMonth(p.day))} : ${fmt(p.value)} ${esc(unit)}</title></circle>`).join('')}`;
      }).join('')}
    </svg>
    ${series.length > 1 ? `<div class="lc-legend">${series.map((s, i) => `<span><i style="background:${s.color || colors[i % colors.length]}"></i>${esc(s.label)}</span>`).join('')}</div>` : ''}`;
}
