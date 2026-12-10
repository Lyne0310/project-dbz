// Suivi de l'eau (raccourcis 250 ml → 1 L + quantité personnalisée)
import * as api from '../data/api.js?v=320';
import { state, emit, today, reloadGamification } from '../core/store.js?v=320';
import { icon } from '../core/icons.js?v=320';
import { toast, openModal, errorMessage, fmtLiters, floatReward } from '../core/dom.js?v=320';

export function ringSVG(pct, label, size = 64) {
  const r = 26, c = 2 * Math.PI * r;
  const off = c * (1 - Math.min(1, Math.max(0, pct)));
  return `<div class="ring" style="--size:${size}px">
    <svg viewBox="0 0 64 64"><circle class="ring-bg" cx="32" cy="32" r="${r}" fill="none" stroke-width="7"/>
    <circle class="ring-fg" cx="32" cy="32" r="${r}" fill="none" stroke-width="7" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg>
    <div class="ring-label">${label}</div></div>`;
}

export function waterTotal() {
  return state.water.reduce((a, w) => a + w.amount_ml, 0);
}

async function ensureToday() {
  const t = today();
  if (state.waterDay !== t) {
    state.water = await api.fetchWater(t);
    state.waterDay = t;
  }
}

const hasWaterCheck = () => state.checks.some((c) => c.code === 'water' && c.day === today());

async function syncGoal() {
  const had = hasWaterCheck();
  try { await reloadGamification(); } catch { return; }
  if (!had && hasWaterCheck()) toast('Objectif eau atteint ! +10 XP', 'xp', 3500);
}

/** embedded = true : contenu seul (sans carte), pour l'intégrer dans une autre carte */
export function renderWaterCard(host, { compact = false, embedded = false } = {}) {
  host.dataset.compact = compact ? '1' : '';
  host.dataset.embedded = embedded ? '1' : '';
  const goal = state.profile?.water_goal_ml || 2500;
  const total = waterTotal();
  const pct = total / goal;
  const remaining = Math.max(0, goal - total);
  host.innerHTML = `
    <div class="${embedded ? 'water-embedded' : 'card'}" data-water>
      <div class="card-head" ${embedded ? 'style="margin-bottom:10px"' : ''}>
        <h2 class="card-title">${icon('drop', 18)} Eau</h2>
        <span class="card-sub">Objectif ${fmtLiters(goal)}</span>
      </div>
      <div class="water-wrap">
        ${ringSVG(pct, `${Math.round(pct * 100)}%`, compact ? 64 : 84)}
        <div>
          <div class="stat-value">${fmtLiters(total)}</div>
          <div class="stat-note">${remaining ? `Encore ${fmtLiters(remaining)} pour atteindre l’objectif` : 'Objectif atteint, bravo !'}</div>
        </div>
      </div>
      <div class="water-btns">
        ${[250, 500, 750, 1000].map((ml) => `<button class="btn btn-ghost btn-sm" data-ml="${ml}">+${ml < 1000 ? ml + ' ml' : '1 L'}</button>`).join('')}
        <button class="btn btn-accent btn-sm" data-custom aria-label="Quantité personnalisée">${icon('plus', 16)}</button>
      </div>
      ${state.water.length ? `<div class="water-log">${state.water.map((w) => `
        <span class="water-pill">${w.amount_ml} ml<button data-rm="${w.id}" aria-label="Retirer ${w.amount_ml} ml">${icon('x', 13)}</button></span>`).join('')}</div>` : ''}
    </div>`;

  host.querySelectorAll('[data-ml]').forEach((b) => b.addEventListener('click', () => add(Number(b.dataset.ml), host, b)));
  host.querySelector('[data-custom]').addEventListener('click', async () => {
    const ml = await openModal({
      title: 'Quantité personnalisée',
      body: `<label class="field"><span>Quantité (ml)</span><input name="ml" type="number" inputmode="numeric" min="1" max="5000" step="10" placeholder="330"></label>`,
      actions: [
        { label: 'Annuler', value: null },
        { label: 'Ajouter', kind: 'btn-primary', submit: true, handler: (f) => {
          const v = Math.round(Number(f.ml.value));
          if (!v || v < 1 || v > 5000) { f.ml.classList.add('invalid'); return false; }
          return v;
        } },
      ],
    });
    if (ml) add(ml, host, host.querySelector('[data-custom]'));
  });
  host.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => remove(b.dataset.rm, host)));
}

async function add(ml, host, btn) {
  btn.disabled = true;
  try {
    await ensureToday();
    const row = await api.addWater(today(), ml);
    state.water = [...state.water, row];
    floatReward(btn, `+${ml} ml`);
    emit('water');
    syncGoal();
  } catch (e) {
    toast(errorMessage(e), 'error');
  }
  if (host.isConnected) renderWaterCard(host, opts(host));
}

async function remove(id, host) {
  const prev = state.water;
  state.water = state.water.filter((w) => w.id !== id);
  renderWaterCard(host, opts(host));
  try {
    await api.deleteWater(id);
    emit('water');
    syncGoal();
  } catch (e) {
    state.water = prev;
    toast(errorMessage(e), 'error');
    if (host.isConnected) renderWaterCard(host, opts(host));
  }
}

const opts = (host) => ({ compact: host.dataset.compact === '1', embedded: host.dataset.embedded === '1' });
