// ACCUEIL — tableau de bord quotidien + pense-bête
import { state, subscribe, today, xpTotal } from '../core/store.js';
import { icon } from '../core/icons.js';
import { esc, fmtLiters } from '../core/dom.js';
import { formatLong, formatDayMonth } from '../logic/dates.js';
import { computeStats, percent } from '../logic/goals.js';
import { levelProgress } from '../logic/xp.js';
import { renderGoalsPanel, resetGoalsDay } from '../components/goals-panel.js';
import { renderWaterCard, waterTotal, ringSVG } from '../components/water.js';

function greeting() {
  const h = Number(new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', hour12: false, timeZone: state.profile?.timezone || 'Europe/Paris' }).format(new Date()));
  if (h < 5) return 'Bonne nuit';
  if (h < 18) return 'Bonjour';
  return 'Bonsoir';
}

export function render(view) {
  resetGoalsDay();
  const t = today();
  view.innerHTML = `
    <header class="page-head">
      <div>
        <div class="eyebrow">${esc(formatLong(t))}</div>
        <h1 class="page-title">Accueil</h1>
      </div>
    </header>
    <div class="home-layout">
      <section class="span-2" data-hero></section>
      <section class="span-2" data-summary></section>
      <section data-goals></section>
      <div class="stack">
        <section data-stats></section>
        <section data-water></section>
      </div>
    </div>`;

  const hero = view.querySelector('[data-hero]');
  const summary = view.querySelector('[data-summary]');
  const goals = view.querySelector('[data-goals]');
  const stats = view.querySelector('[data-stats]');
  const water = view.querySelector('[data-water]');
  water.dataset.compact = '1';

  const paint = () => {
    renderHero(hero);
    renderSummary(summary);
    renderStats(stats);
  };
  paint();
  renderGoalsPanel(goals);
  renderWaterCard(water, { compact: true });

  return subscribe((what) => {
    if (what === 'goals' || what === 'xp' || what === 'water' || what === 'profile') paint();
  });
}

function renderHero(host) {
  const lp = levelProgress(xpTotal());
  const name = state.profile?.pseudo || 'athlète';
  host.innerHTML = `
    <div class="card hero">
      <div class="hero-row">
        <div style="display:grid;gap:8px;min-width:0">
          <span class="level-chip">${icon('bolt', 14)} Niveau ${lp.level} · ${esc(lp.title)}</span>
          <h2>${greeting()}, ${esc(name)}</h2>
          <div class="muted small">${lp.xp.toLocaleString('fr-FR')} XP · encore ${lp.toNext.toLocaleString('fr-FR')} XP avant le niveau ${lp.level + 1}</div>
        </div>
        ${ringSVG(lp.pct / 100, String(lp.level), 76)}
      </div>
      <div class="bar" style="margin-top:16px" aria-label="Progression vers le niveau suivant"><i style="width:${lp.pct}%"></i></div>
    </div>`;
}

function renderSummary(host) {
  const s = computeStats(state.goals, state.completions, today());
  const goal = state.profile?.water_goal_ml || 2500;
  const w = waterTotal();
  host.innerHTML = `
    <div class="grid-stats">
      <a class="card stat-card" href="#goals" style="text-decoration:none;color:inherit" data-jump-goals>
        <div class="stat-label">${icon('target', 15)} Objectifs</div>
        <div class="stat-value">${s.today.done}<small>/ ${s.today.total}</small></div>
        <div class="bar thin"><i style="width:${percent(s.today.done, s.today.total)}%"></i></div>
        <div class="stat-note">${s.today.total ? `${percent(s.today.done, s.today.total)} % terminés` : 'Aucun objectif aujourd’hui'}</div>
      </a>
      <div class="card stat-card">
        <div class="stat-label">${icon('drop', 15)} Eau</div>
        <div class="stat-value">${fmtLiters(w).replace(' L', '')}<small>/ ${fmtLiters(goal)}</small></div>
        <div class="bar thin"><i style="width:${Math.min(100, percent(w, goal))}%"></i></div>
        <div class="stat-note">${percent(w, goal)} % de l’objectif</div>
      </div>
      <div class="card stat-card">
        <div class="stat-label">${icon('flame', 15)} Calories</div>
        <div class="inline-empty">${icon('info', 15)}<span>Le journal alimentaire arrive avec le module Nutrition.</span></div>
      </div>
      <div class="card stat-card">
        <div class="stat-label">${icon('protein', 15)} Protéines</div>
        <div class="inline-empty">${icon('info', 15)}<span>Suivi des protéines disponible avec le module Nutrition.</span></div>
      </div>
      <div class="card stat-card" style="grid-column:1/-1;min-height:auto">
        <div class="stat-label">${icon('dumbbell', 15)} Entraînement prévu</div>
        <div class="inline-empty">${icon('calendar', 15)}<span>Aucune séance programmée. La création et la planification des séances arrivent avec le module Entraînement.</span></div>
      </div>
    </div>`;
  host.querySelector('[data-jump-goals]').addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('goals')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function renderStats(host) {
  const t = today();
  const s = computeStats(state.goals, state.completions, t);
  const hasData = state.goals.length > 0;
  const fmtRate = (r) => (r === null ? '—' : `${Math.round(r * 100)} %`);
  host.innerHTML = `
    <div class="card">
      <div class="card-head"><h2 class="card-title">${icon('chart', 18)} Régularité</h2><span class="card-sub">30 derniers jours</span></div>
      <div class="mini-stats">
        <div class="mini-stat"><div class="ms-v">${s.today.done}</div><div class="ms-l">terminés aujourd’hui</div></div>
        <div class="mini-stat"><div class="ms-v">${fmtRate(s.rate7)}</div><div class="ms-l">réussite sur 7 jours</div></div>
        <div class="mini-stat"><div class="ms-v">${s.perfectDays}</div><div class="ms-l">journées 100 % réussies</div></div>
        <div class="mini-stat"><div class="ms-v">${s.streak}${s.streak ? ` <span style="font-size:18px">${icon('flame', 18)}</span>` : ''}</div><div class="ms-l">jours parfaits d’affilée</div></div>
      </div>
      ${hasData ? `
        <div class="chart-bars" role="img" aria-label="Taux de réussite quotidien sur 30 jours">
          ${s.series.map((d) => {
            const cls = d.rate === null ? 'none' : d.rate === 1 ? '' : 'partial';
            const h = d.rate === null ? 4 : Math.max(6, Math.round(d.rate * 100));
            return `<div class="cb ${cls} ${d.day === t ? 'today' : ''}" title="${esc(formatDayMonth(d.day))} : ${d.total ? `${d.done}/${d.total}` : 'aucun objectif'}"><i style="height:${h}%"></i></div>`;
          }).join('')}
        </div>
        <div class="chart-axis"><span>${esc(formatDayMonth(s.series[0].day))}</span><span>Aujourd’hui</span></div>
        <div class="weeks">${s.weeks.map((w, i) => `<div class="week"><b>${fmtRate(w)}</b>${i === 3 ? 'cette sem.' : `S-${3 - i}`}</div>`).join('')}</div>
      ` : `<div class="inline-empty">${icon('info', 15)}<span>Vos statistiques apparaîtront dès vos premiers objectifs validés.</span></div>`}
    </div>`;
}
