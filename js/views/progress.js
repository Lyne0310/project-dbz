// PROGRESSION — niveau, badges et historique des récompenses
import { state, subscribe, xpTotal, reloadGamification } from '../core/store.js';
import { icon } from '../core/icons.js';
import { esc } from '../core/dom.js';
import { levelProgress, xpForLevel } from '../logic/xp.js';

const BADGE_ICONS = { objectifs: 'target', regularite: 'flame' };

export function render(view) {
  view.innerHTML = `
    <header class="page-head"><div><div class="eyebrow">Évolution & récompenses</div><h1 class="page-title">Progression</h1></div></header>
    <div class="home-layout" data-body></div>`;
  const body = view.querySelector('[data-body]');
  const paint = () => paintBody(body);
  paint();
  reloadGamification().catch(() => {});
  return subscribe((w) => { if (w === 'xp' || w === 'goals') paint(); });
}

function paintBody(body) {
  const lp = levelProgress(xpTotal());
  const owned = new Map(state.badges.owned.filter((b) => !b.revoked_at).map((b) => [b.code, b]));
  const events = state.xpEvents;
  const earnedCount = owned.size;

  body.innerHTML = `
    <section class="span-2">
      <div class="card hero">
        <div class="level-big">
          <div class="level-num">${lp.level}</div>
          <div style="flex:1;min-width:0;display:grid;gap:8px">
            <span class="level-chip" style="justify-self:start">${icon('bolt', 14)} ${esc(lp.title)}</span>
            <div class="bar"><i style="width:${lp.pct}%"></i></div>
            <div class="muted small">${lp.xp.toLocaleString('fr-FR')} XP au total · niveau ${lp.level + 1} à ${xpForLevel(lp.level + 1).toLocaleString('fr-FR')} XP</div>
          </div>
        </div>
      </div>
    </section>

    <section>
      <div class="card">
        <div class="card-head"><h2 class="card-title">${icon('medal', 18)} Badges</h2><span class="card-sub">${earnedCount}/${state.badges.defs.length} obtenus</span></div>
        ${state.badges.defs.length ? `<div class="badges-grid">
          ${state.badges.defs.map((d) => {
            const o = owned.get(d.code);
            return `<div class="badge-tile ${o ? '' : 'locked'}">
              <div class="bt-ic">${icon(o ? (BADGE_ICONS[d.category] || 'medal') : 'lock', 20)}</div>
              <div class="bt-name">${esc(d.name)}</div>
              <div class="bt-desc">${esc(d.description)}</div>
              <div class="bt-xp">${o ? `Obtenu le ${new Date(o.earned_at).toLocaleDateString('fr-FR')}` : `+${d.xp} XP`}</div>
            </div>`;
          }).join('')}
        </div>` : `<div class="inline-empty">${icon('info', 15)}<span>Chargement des badges…</span></div>`}
      </div>
    </section>

    <section>
      <div class="card">
        <div class="card-head"><h2 class="card-title">${icon('bolt', 18)} Historique des récompenses</h2></div>
        ${events.length ? `<ul class="xp-list">
          ${events.slice(0, 60).map((e) => `
            <li class="xp-item ${e.revoked_at ? 'revoked' : ''}">
              <div style="min-width:0">
                <div style="font-weight:600;overflow-wrap:anywhere">${esc(e.label)}</div>
                <div class="muted" style="font-size:12px">${new Date(e.created_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${e.revoked_at ? ' · annulée (objectif décoché)' : ''}</div>
              </div>
              <span class="xp-amt">+${e.amount}</span>
            </li>`).join('')}
        </ul>` : `<div class="empty"><div class="empty-ic">${icon('bolt', 22)}</div><strong>Aucune XP pour l’instant</strong><p>Validez vos objectifs du jour depuis l’Accueil pour gagner vos premiers points.</p></div>`}
      </div>
    </section>

    <section class="span-2">
      <div class="card coming">
        <div class="card-head" style="margin:0"><h2 class="card-title">${icon('progress', 18)} Évolution physique</h2></div>
        <p class="muted small" style="margin:0">Poids, mensurations, photos de progression, records et rangs par exercice arriveront avec les étapes suivantes.</p>
      </div>
    </section>`;
}
