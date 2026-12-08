// NUTRITION — besoins journaliers selon l'objectif + suivi de l'eau
import * as api from '../data/api.js';
import { state, subscribe, emit, today } from '../core/store.js';
import { icon } from '../core/icons.js';
import { esc, toast, errorMessage, fmtLiters } from '../core/dom.js';
import { computeNeeds, NUTRITION_GOALS } from '../logic/nutrition.js';
import { renderWaterCard } from '../components/water.js';

export function render(view) {
  view.innerHTML = `
    <header class="page-head"><div><div class="eyebrow">Alimentation & hydratation</div><h1 class="page-title">Nutrition</h1></div></header>
    <div class="home-layout">
      <section data-needs></section>
      <section data-water></section>
      <section class="span-2">
        <div class="card coming">
          <div class="card-head" style="margin:0"><h2 class="card-title">${icon('nutrition', 18)} Journal alimentaire</h2></div>
          <p class="muted small" style="margin:0">Le suivi des calories et macros consommées (journal par repas, base nutritionnelle) arrivera avec une prochaine étape.</p>
        </div>
      </section>
    </div>`;
  const needsHost = view.querySelector('[data-needs]');
  const waterHost = view.querySelector('[data-water]');
  renderNeeds(needsHost);
  renderWaterCard(waterHost);
  return subscribe((w) => { if (w === 'profile') { renderNeeds(needsHost); renderWaterCard(waterHost); } });
}

function macroBar(label, grams, kcalPerG, total, cls) {
  const kcal = grams * kcalPerG;
  const pct = total ? Math.round((kcal / total) * 100) : 0;
  return `<div class="macro">
    <div class="macro-top"><span>${label}</span><b>${grams} g</b></div>
    <div class="bar thin ${cls}"><i style="width:${pct}%"></i></div>
    <div class="macro-sub">${kcal.toLocaleString('fr-FR')} kcal · ${pct} %</div>
  </div>`;
}

function renderNeeds(host) {
  const goalKey = state.profile?.nutrition_goal || 'maintien';
  const n = computeNeeds(state.profile, today(), goalKey);
  host.innerHTML = `
    <div class="card" data-needs-card>
      <div class="card-head"><h2 class="card-title">${icon('flame', 18)} Besoins journaliers</h2></div>
      <div class="segmented full" data-goals role="group" aria-label="Objectif">
        ${Object.entries(NUTRITION_GOALS).map(([k, g]) => `<button type="button" data-goal="${k}" aria-pressed="${k === goalKey}">${g.label}</button>`).join('')}
      </div>
      ${n.missing ? `
        <div class="empty"><div class="empty-ic">${icon('user', 22)}</div><strong>Profil incomplet</strong>
          <p>Renseignez : ${esc(n.missing.join(', '))}.</p><a class="btn btn-primary" href="#/parametres">Compléter mon profil</a></div>`
      : `
        <div class="kcal-big"><span data-kcal>${n.kcal.toLocaleString('fr-FR')}</span><small>kcal / jour</small></div>
        <div class="muted small center">${esc(NUTRITION_GOALS[goalKey].note)} · maintien ${n.tdee.toLocaleString('fr-FR')} kcal</div>
        <div class="macros">
          ${macroBar('Protéines', n.protein, 4, n.kcal, 'm-p')}
          ${macroBar('Glucides', n.carbs, 4, n.kcal, 'm-c')}
          ${macroBar('Lipides', n.fat, 9, n.kcal, 'm-f')}
        </div>
        <div class="mini-stats" style="margin:14px 0 0">
          <div class="mini-stat"><div class="ms-v">${n.fiber} g</div><div class="ms-l">fibres</div></div>
          <div class="mini-stat"><div class="ms-v">${fmtLiters(n.waterMl)}</div><div class="ms-l">eau conseillée (35 ml/kg)</div></div>
        </div>
        <details class="ex-howto" style="margin-top:14px"><summary>Comment c’est calculé</summary>
          <p class="muted small">Métabolisme de base (Mifflin-St Jeor) : <b>${n.bmr.toLocaleString('fr-FR')} kcal</b> pour ${state.profile.weight_kg} kg, ${state.profile.height_cm} cm, ${n.age} ans.
          × activité ${String(n.factor).replace('.', ',')} = ${n.tdee.toLocaleString('fr-FR')} kcal. Objectif ${esc(NUTRITION_GOALS[goalKey].label.toLowerCase())} : ${esc(NUTRITION_GOALS[goalKey].note.toLowerCase())}.
          Protéines ${String(NUTRITION_GOALS[goalKey].proteinPerKg).replace('.', ',')} g/kg, lipides 0,9 g/kg (minimum 20 % des calories), glucides = le reste, fibres 14 g pour 1 000 kcal.
          Ce sont des estimations de départ : ajustez selon l’évolution de votre poids sur 2 à 3 semaines.</p></details>`}
    </div>`;
  host.querySelectorAll('[data-goal]').forEach((b) => b.addEventListener('click', async () => {
    const k = b.dataset.goal;
    if (k === goalKey) return;
    try {
      state.profile = await api.updateProfile({ nutrition_goal: k });
      emit('profile');
    } catch (e) { toast(errorMessage(e), 'error'); }
  }));
}
