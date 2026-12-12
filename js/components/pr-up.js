// Animation « nouveau record » : le sol tremble, l'aura du combattant jaillit, flash, puis la carte du record.
import { esc, prefersReducedMotion } from '../core/dom.js?v=340';

const fmt = (n) => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 1 });

const AURA = 'M0-70 L10-42 L24-62 L22-30 L42-44 L32-14 L52-10 L34 8 L46 28 L24 24 L26 48 L10 34 L0 56 L-10 34 L-26 48 L-24 24 L-46 28 L-34 8 L-52-10 L-32-14 L-42-44 L-22-30 L-24-62 L-10-42 Z';
// Combattant original en posture de concentration (poings serrés, jambes écartées)
const FIGHTER = `<circle cx="0" cy="-44" r="10"/>
  <path d="M-19-31 L19-31 L14 6 L-14 6 Z"/>
  <path d="M-19-30 L-32-8 L-27 6 L-21 4 L-24-9 L-13-24 Z M19-30 L32-8 L27 6 L21 4 L24-9 L13-24 Z"/>
  <circle cx="-25" cy="8" r="5"/><circle cx="25" cy="8" r="5"/>
  <path d="M-14 5 L-26 50 L-16 50 L0 16 L16 50 L26 50 L14 5 Z"/>`;

function playSound() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const t0 = ctx.currentTime;
    // Montée en puissance
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(90, t0); o.frequency.exponentialRampToValueAtTime(700, t0 + 1.5);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.07, t0 + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6);
    o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + 1.65);
    // Accord final
    [523, 659, 784, 1047].forEach((f, i) => {
      const x = ctx.createOscillator(); const y = ctx.createGain();
      x.type = 'triangle'; x.frequency.value = f;
      const t = t0 + 1.65 + i * 0.07;
      y.gain.setValueAtTime(0.0001, t); y.gain.exponentialRampToValueAtTime(0.16, t + 0.02); y.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      x.connect(y).connect(ctx.destination); x.start(t); x.stop(t + 0.65);
    });
    setTimeout(() => ctx.close(), 3200);
  } catch { /* son indisponible */ }
}

/** pr = résultat de personalRecord(), exName = nom de l'exercice */
export function showPR(pr, exName, { sound = false } = {}) {
  return new Promise((resolve) => {
    const reduced = prefersReducedMotion();
    const main = pr.kind === 'reps' ? `${pr.reps} reps` : `${fmt(pr.weight)} kg × ${pr.reps}`;
    const gain = pr.kind === 'reps'
      ? `+${pr.value - pr.prev} rep${pr.value - pr.prev > 1 ? 's' : ''} (avant : ${pr.prev})`
      : `1RM estimé ${fmt(pr.value)} kg · +${fmt(Math.round((pr.value - pr.prev) * 10) / 10)} kg`;
    const el = document.createElement('div');
    el.className = `prup${reduced ? ' reduced' : ''}`;
    el.setAttribute('role', 'alertdialog');
    el.setAttribute('aria-label', `Nouveau record : ${exName}, ${main}`);
    el.innerHTML = `
      <div class="pr-stage">
        <div class="pr-kicker">Ta puissance augmente…</div>
        <div class="pr-rocks">${Array.from({ length: 10 }, (_, i) => `<i style="--i:${i};--w:${7 + (i * 3) % 5 * 1.5}px;--h:${6 + (i * 7) % 5 * 1.5}px"></i>`).join('')}</div>
        <svg class="pr-fighter" viewBox="-80 -86 160 150" aria-hidden="true">
          <g class="pr-aura">
            <path class="a1" d="${AURA}" transform="translate(0 -6) scale(1.35)"/>
            <path class="a2" d="${AURA}" transform="translate(0 -6) scale(1.05)"/>
            <path class="a3" d="${AURA}" transform="translate(0 -6) scale(.72)"/>
          </g>
          <g class="pr-bolts"><path d="M-66-46 L-50-28 L-60-22 L-44 0"/><path d="M64-40 L50-24 L60-18 L46 6"/></g>
          <g class="pr-body">${FIGHTER}</g>
          <path class="pr-ground" d="M-70 52 L-26 49 L-10 56 L10 47 L70 52"/>
        </svg>
      </div>
      <div class="pr-flash"></div><div class="pr-lines"></div>
      <div class="pr-card">
        <div class="pr-banner">Nouveau record !</div>
        <div class="pr-ex">${esc(exName)}</div>
        <div class="pr-val">${esc(main)}</div>
        <div class="pr-gain">${esc(gain)}</div>
        <button type="button" class="btn btn-primary pr-ok">Continuer</button>
      </div>`;
    document.body.appendChild(el);
    if (sound) playSound();
    if (navigator.vibrate) try { navigator.vibrate([30, 30, 30, 30, 30, 30, 60, 300, 120]); } catch { /* ignore */ }
    let timer;
    const close = () => {
      if (!el.isConnected) return;
      clearTimeout(timer);
      el.classList.add('out');
      setTimeout(() => { el.remove(); resolve(); }, 300);
    };
    el.querySelector('.pr-ok').addEventListener('click', (e) => { e.stopPropagation(); close(); });
    el.addEventListener('click', close);
    timer = setTimeout(close, reduced ? 3500 : 6000);
  });
}
