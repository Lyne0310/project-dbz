// ACCUEIL — niveau, entraînements de la semaine, calories + eau, 3 objectifs du jour
import * as api from '../data/api.js?v=320';
import { state, subscribe, today, tz, xpTotal, reloadGamification } from '../core/store.js?v=320';
import { icon } from '../core/icons.js?v=320';
import { esc, toast, errorMessage, floatReward, fmtLiters } from '../core/dom.js?v=320';
import { formatLong, isoDow, WEEKDAYS } from '../logic/dates.js?v=320';
import { levelProgress } from '../logic/xp.js?v=320';
import { computeNeeds, NUTRITION_GOALS } from '../logic/nutrition.js?v=320';
import { totals, gauge } from '../logic/food.js?v=320';
import { weekSessions, weekDays, sessionDay } from '../logic/training.js?v=320';
import { renderWaterCard, waterTotal, ringSVG } from '../components/water.js?v=320';

export function render(view) {
  const t = today();
  view.innerHTML = `
    <header class="page-head">
      <div><div class="eyebrow">${esc(formatLong(t))}</div><h1 class="page-title">Accueil</h1></div>
    </header>
    <div class="home-grid">
      <section data-hero></section>
      <section data-week></section>
      <section data-fuel></section>
      <section data-goals></section>
    </div>`;
  const parts = {
    hero: view.querySelector('[data-hero]'), week: view.querySelector('[data-week]'),
    fuel: view.querySelector('[data-fuel]'), goals: view.querySelector('[data-goals]'),
  };
  renderHero(parts.hero);
  renderWeek(parts.week);
  renderFuel(parts.fuel);
  renderGoals(parts.goals);
  reloadGamification().catch(() => {});
  return subscribe((w) => {
    if (w === 'xp' || w === 'profile') { renderHero(parts.hero); renderGoals(parts.goals); }
    if (w === 'water') renderGoals(parts.goals);
    if (w === 'training') { renderWeek(parts.week); renderGoals(parts.goals); }
    if (w === 'profile' || w === 'food') { renderFuel(parts.fuel); renderWeek(parts.week); }
  });
}

function renderHero(host) {
  const lp = levelProgress(xpTotal());
  const name = state.profile?.pseudo || state.session?.user?.email?.split('@')[0] || 'Athlète';
  host.innerHTML = `
    <div class="card hero">
      <div class="hero-row">
        <div style="display:grid;gap:8px;min-width:0">
          <span class="level-chip">${icon('bolt', 14)} Niveau ${lp.level} · ${esc(lp.title)}</span>
          <h2 style="overflow-wrap:anywhere">${esc(name)}</h2>
          <div class="muted small">${lp.xp.toLocaleString('fr-FR')} XP · encore ${lp.toNext.toLocaleString('fr-FR')} XP avant le niveau ${lp.level + 1}</div>
        </div>
        ${ringSVG(lp.pct / 100, String(lp.level), 76)}
      </div>
      <div class="bar" style="margin-top:16px" aria-label="Progression vers le niveau suivant"><i style="width:${lp.pct}%"></i></div>
    </div>`;
}

function renderWeek(host) {
  const t = today();
  const done = weekSessions(state.sessions, t, tz());
  const planned = (state.profile?.training_weekdays || [1, 2, 3, 4, 5]).length;
  const doneDays = new Set(done.map((s) => sessionDay(s, tz())));
  const training = new Set(state.profile?.training_weekdays || [1, 2, 3, 4, 5]);
  host.innerHTML = `
    <div class="card">
      <div class="card-head"><h2 class="card-title">${icon('dumbbell', 18)} Entraînements de la semaine</h2></div>
      <div class="stat-value" data-week-count>${done.length}<small>/ ${planned} prévus</small></div>
      <div class="week-dots">
        ${weekDays(t).map((d, i) => `
          <div class="wd ${doneDays.has(d) ? 'done' : ''} ${d === t ? 'today' : ''} ${training.has(i + 1) ? '' : 'rest'}" title="${WEEKDAYS[i].label}">
            <i>${doneDays.has(d) ? icon('check', 14) : ''}</i><span>${WEEKDAYS[i].short}</span>
          </div>`).join('')}
      </div>
      <div class="stat-note" style="margin-top:10px">${done.length ? `${done.length} séance${done.length > 1 ? 's' : ''} terminée${done.length > 1 ? 's' : ''} depuis lundi` : 'Aucune séance terminée cette semaine'}</div>
    </div>`;
}

function renderFuel(host) {
  const needs = computeNeeds(state.profile, today());
  host.innerHTML = `
    <div class="card">
      <div class="card-head"><h2 class="card-title">${icon('flame', 18)} Calories</h2>
        ${needs.missing ? '' : `<span class="card-sub">${esc(NUTRITION_GOALS[needs.goal].label)}</span>`}</div>
      ${needs.missing
        ? `<div class="inline-empty">${icon('info', 15)}<span>Complétez votre profil (${esc(needs.missing.join(', '))}) dans <a href="#/parametres">Paramètres</a> pour calculer votre quota.</span></div>`
        : (() => {
            const tot = state.foodDay === today() ? totals(state.foodLogs) : { kcal: 0, protein: 0 };
            const g = gauge(tot.kcal, needs.kcal);
            return `<div class="stat-value">${tot.kcal.toLocaleString('fr-FR')}<small>/ ${needs.kcal.toLocaleString('fr-FR')} kcal</small></div>
              <div class="gauge ${g.over ? 'over' : ''}" style="margin-top:8px"><div class="gauge-bar"><i class="gauge-fill" style="width:${g.fill}%"></i><span class="gauge-marker" style="left:${g.marker}%"></span></div>
              <div class="gauge-sub">${g.over ? `Dépassé de <b>${(-g.remaining).toLocaleString('fr-FR')} kcal</b>` : `Reste <b>${g.remaining.toLocaleString('fr-FR')} kcal</b>`} · protéines ${tot.protein} / ${needs.protein} g</div></div>
              <a class="btn btn-ghost btn-sm" href="#/nutrition" style="margin-top:10px">${icon('plus', 15)} Ajouter un repas</a>`;
          })()}
      <div class="divider"></div>
      <div data-water-slot></div>
    </div>`;
  renderWaterCard(host.querySelector('[data-water-slot]'), { compact: true, embedded: true });
}

function goalRows() {
  const t = today();
  const has = (code) => state.checks.some((c) => c.code === code && c.day === t);
  const isTraining = (state.profile?.training_weekdays || [1, 2, 3, 4, 5]).includes(isoDow(t));
  const goal = state.profile?.water_goal_ml || 2500;
  const w = waterTotal();
  const rows = [
    { code: 'water', title: `Boire ${fmtLiters(goal)}`, xp: 10, done: has('water'), auto: true,
      meta: `${fmtLiters(w)} / ${fmtLiters(goal)} — validé automatiquement` },
    { code: 'sleep', title: 'Dormir au moins 7 h', xp: 20, done: has('sleep'), auto: false, meta: 'À cocher le matin' },
  ];
  if (isTraining) rows.push({ code: 'session', title: 'Faire ma séance du jour', xp: 30, done: has('session'), auto: true,
    meta: has('session') ? 'Séance terminée' : 'Auto. en fin de séance' });
  return { rows, isTraining };
}

function renderGoals(host) {
  const { rows, isTraining } = goalRows();
  const done = rows.filter((r) => r.done).length;
  const pct = Math.round((done / rows.length) * 100);
  host.innerHTML = `
    <div class="card goals-card" id="goals">
      <div class="card-head"><h2 class="card-title">${icon('target', 18)} Objectifs du jour</h2></div>
      <div class="goals-progress">
        <div class="gp-text"><span data-progress-label>${done}/${rows.length} objectifs terminés — ${pct} %</span><b>${pct} %</b></div>
        <div class="bar"><i style="width:${pct}%"></i></div>
      </div>
      <ul class="goal-list">
        ${rows.map((r) => `
          <li class="goal ${r.done ? 'done' : ''}" data-goal="${r.code}">
            <button class="goal-check" role="checkbox" aria-checked="${r.done}" aria-label="${esc(r.title)}" ${r.auto ? 'disabled title="Validé automatiquement"' : ''} data-toggle="${r.code}">${icon('check', 17)}</button>
            <div class="goal-main">
              <div class="goal-title">${esc(r.title)}</div>
              <div class="goal-meta"><span>${icon(r.auto ? 'bolt' : 'clock', 13)} ${esc(r.meta)}</span></div>
            </div>
            <span class="xp-tag">+${r.xp} XP</span>
            ${r.code === 'session' && !r.done ? `<a class="btn btn-accent btn-sm" href="#/entrainement">Lancer</a>` : ''}
          </li>`).join('')}
      </ul>
      ${isTraining ? '' : `<p class="muted small" style="margin:12px 2px 4px">${icon('moon', 14, 'inline-ic')} Jour de repos : l’objectif séance ne s’applique pas aujourd’hui.</p>`}
    </div>`;
  host.querySelector('[data-toggle="sleep"]')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const was = btn.getAttribute('aria-checked') === 'true';
    btn.disabled = true;
    btn.setAttribute('aria-checked', String(!was));
    if (!was) btn.classList.add('pop');
    try {
      const res = await api.setSleep(!was);
      if (res?.xp_gained) floatReward(btn, `+${res.xp_gained} XP`);
      const before = goalRows().rows.every((r) => r.done);
      await reloadGamification();
      if (!before && goalRows().rows.every((r) => r.done)) toast('Tous les objectifs du jour sont terminés ! Bonus +25 XP', 'xp', 3800);
    } catch (err) {
      toast(errorMessage(err), 'error');
      renderGoals(host);
    }
  });
}
