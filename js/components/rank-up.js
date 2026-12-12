// Animation plein écran lors d'un nouveau rang (uniquement au moment du déblocage).
import { esc, toast, prefersReducedMotion } from '../core/dom.js?v=350';
import { emblemSVG } from './emblem.js?v=350';

const EPIC = new Set(['saiyan', 'ssj', 'ui']);

function playSound(tier) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = tier === 'ui' ? [523, 659, 784, 1047, 1319, 1568] : tier === 'ssj' ? [392, 523, 659, 784, 1047] : [523, 659, 784];
    const step = tier === 'ui' ? 0.11 : 0.09;
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = EPIC.has(tier) ? 'triangle' : 'sine'; o.frequency.value = f;
      const t = ctx.currentTime + i * step;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.5);
    });
    setTimeout(() => ctx.close(), 2000);
  } catch { /* son indisponible */ }
}

const SHARDS = [[30, -60], [70, 0], [30, 60], [-30, 60], [-70, 0], [-30, -60]];
function emblemBig(rank, previous) {
  const old = previous ? `<span class="ru-old" aria-hidden="true">${SHARDS.map(([x, y], i) =>
    `<span class="ru-shard s${i}" style="--x:${x}px;--y:${y}px">${emblemSVG(previous, 130)}</span>`).join('')}
    <svg class="ru-crack" viewBox="0 0 130 130"><path d="M65 20 L58 48 L70 60 L52 80 L60 110 M70 60 L95 70 L104 92 M58 48 L34 40"/></svg></span>` : '';
  return `<span class="ru-new">${emblemSVG(rank, 130)}</span>${old}`;
}

function showOne(p, sound) {
  return new Promise((resolve) => {
    const tier = p.rank.tier;
    const el = document.createElement('div');
    el.className = `rankup rankup-${tier} ${EPIC.has(tier) ? 'epic' : ''} ${p.previous ? 'has-old' : ''}`;
    el.setAttribute('role', 'alertdialog');
    el.setAttribute('aria-label', `Nouveau rang : ${p.rank.name}, ${p.ex.name}`);
    el.style.setProperty('--rc', `var(--rank-${tier})`);
    el.innerHTML = `
      <div class="ru-aura"></div><div class="ru-rays"></div>
      ${EPIC.has(tier) ? '<div class="ru-sparks">' + Array.from({ length: 24 }, (_, i) => `<i style="--i:${i}"></i>`).join('') + '</div>' : ''}
      <div class="ru-content">
        <div class="ru-kicker">Nouveau rang débloqué</div>
        <div class="ru-emblem">${emblemBig(p.rank, p.previous)}</div>
        <div class="ru-name">${esc(p.rank.name)}</div>
        <div class="ru-ex">${esc(p.ex.name)}${p.previous ? ` · avant : ${esc(p.previous.name)}` : ''}</div>
        <button type="button" class="btn btn-primary ru-ok">Continuer</button>
      </div>`;
    document.body.appendChild(el);
    if (sound) playSound(tier);
    if (navigator.vibrate) try { navigator.vibrate(EPIC.has(tier) ? [60, 40, 60, 40, 160] : [80]); } catch { /* ignore */ }
    const close = () => {
      if (!el.isConnected) return;
      el.classList.add('out');
      setTimeout(() => { el.remove(); resolve(); }, 300);
    };
    el.querySelector('.ru-ok').addEventListener('click', close);
    el.addEventListener('click', (e) => { if (e.target === el) close(); });
    setTimeout(close, prefersReducedMotion() ? 3500 : EPIC.has(tier) ? 6500 : 4500);
  });
}

/** Affiche les promotions une par une, puis une notification pour chacune */
export async function celebrate(promos, { sound = false, preview = false } = {}) {
  const sorted = [...promos].sort((a, b) => b.rank.level - a.rank.level);
  for (const p of sorted.slice(0, 3)) {
    await showOne(p, sound);
    if (!preview) toast(`Rang débloqué : ${p.rank.name} — ${p.ex.name}`, 'badge', 4000);
  }
  for (const p of sorted.slice(3)) toast(`Rang débloqué : ${p.rank.name} — ${p.ex.name}`, 'badge', 4000);
}
