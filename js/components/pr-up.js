// Animation « nouveau record » : compteur qui défile de l'ancien au nouveau record, puis tampon « Nouveau record ».
import { esc, prefersReducedMotion } from '../core/dom.js?v=380';

const fmt = (n) => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const round1 = (n) => Math.round(n * 10) / 10;

let audio = null;
function ctx() {
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); return audio; } catch { return null; }
}
function tick(c) {
  const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = 'square'; o.frequency.value = 1800;
  g.gain.setValueAtTime(0.04, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.04);
}
function stamp(c) {
  const t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.25);
  g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.32);
  [523, 659, 784, 1047].forEach((f, i) => {
    const x = c.createOscillator(), y = c.createGain(), s = t + 0.12 + i * 0.06;
    x.type = 'triangle'; x.frequency.value = f;
    y.gain.setValueAtTime(0.0001, s); y.gain.exponentialRampToValueAtTime(0.14, s + 0.02); y.gain.exponentialRampToValueAtTime(0.0001, s + 0.55);
    x.connect(y).connect(c.destination); x.start(s); x.stop(s + 0.6);
  });
}

/** Chiffres du compteur : une tuile par caractère ; celles qui changent basculent */
function paintDigits(host, text, before) {
  const chars = [...text];
  while (host.children.length < chars.length) host.appendChild(Object.assign(document.createElement('span'), { className: 'pr-tile' }));
  while (host.children.length > chars.length) host.lastChild.remove();
  chars.forEach((ch, i) => {
    const el = host.children[i];
    el.classList.toggle('sep', !/\d/.test(ch));
    if (el.textContent !== ch) {
      el.textContent = ch;
      el.classList.remove('flip'); void el.offsetWidth; el.classList.add('flip');
    }
    if (before != null) el.classList.toggle('new', before[i] !== ch);
  });
}

/** pr = résultat de personalRecord(), exName = nom de l'exercice */
export function showPR(pr, exName, { sound = false } = {}) {
  return new Promise((resolve) => {
    const reduced = prefersReducedMotion();
    const reps = pr.kind === 'reps';
    const from = reps ? pr.prev : round1(pr.prev);
    const to = reps ? pr.value : round1(pr.value);
    const gain = round1(to - from);
    const unit = reps ? 'reps' : 'kg';
    const label = reps ? 'Répétitions' : '1RM estimé';
    const detail = reps ? `Avant : ${pr.prev} reps` : `Série : ${fmt(pr.weight)} kg × ${pr.reps}`;
    const el = document.createElement('div');
    el.className = `prup${reduced ? ' reduced' : ''}`;
    el.setAttribute('role', 'alertdialog');
    el.setAttribute('aria-label', `Nouveau record : ${exName}, ${fmt(to)} ${unit}`);
    el.innerHTML = `
      <div class="pr-box">
        <div class="pr-ex">${esc(exName)}</div>
        <div class="pr-lbl">${label}</div>
        <div class="pr-counter"><span class="pr-digits" aria-hidden="true"></span><span class="pr-unit">${unit}</span></div>
        <div class="pr-gain">▲ +${fmt(gain)} ${unit}</div>
        <div class="pr-stamp">Nouveau record</div>
        <div class="pr-detail">${esc(detail)}</div>
        <button type="button" class="btn pr-ok">Continuer</button>
      </div>`;
    document.body.appendChild(el);
    const digits = el.querySelector('.pr-digits');
    const fromText = fmt(from), toText = fmt(to);
    paintDigits(digits, fromText, null);
    if (navigator.vibrate) try { navigator.vibrate([10, 60, 10, 60, 10, 60, 10, 200, 80]); } catch { /* ignore */ }
    const c = sound ? ctx() : null;

    let raf = 0, timer = 0, finished = false;
    const end = () => {
      if (finished) return; finished = true;
      cancelAnimationFrame(raf);
      paintDigits(digits, toText, fromText.padStart(toText.length, ' '));
      el.classList.add('done');
      if (c) setTimeout(() => stamp(c), reduced ? 0 : 380);
    };
    if (reduced) end();
    else {
      const dur = 1300, start = performance.now() + 350;
      let last = fromText;
      const step = (now) => {
        const t = Math.min(1, Math.max(0, (now - start) / dur));
        const e = 1 - Math.pow(1 - t, 3);
        const txt = fmt(reps ? Math.round(from + (to - from) * e) : round1(from + (to - from) * e));
        if (txt !== last) { if (c) tick(c); last = txt; paintDigits(digits, txt, null); }
        if (t < 1) raf = requestAnimationFrame(step); else end();
      };
      raf = requestAnimationFrame(step);
    }

    const close = () => {
      if (!el.isConnected) return;
      cancelAnimationFrame(raf); clearTimeout(timer);
      el.classList.add('out');
      setTimeout(() => { el.remove(); resolve(); }, 300);
    };
    el.querySelector('.pr-ok').addEventListener('click', (e) => { e.stopPropagation(); close(); });
    el.addEventListener('click', () => (finished ? close() : end()));
    timer = setTimeout(close, 7000);
  });
}
