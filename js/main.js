import { bootTheme, applyTheme } from './theme/theme-manager.js?v=350';
import * as api from './data/api.js?v=350';
import { state, loadAll, subscribe, xpTotal, reset } from './core/store.js?v=350';
import { icon } from './core/icons.js?v=350';
import { esc, errorMessage } from './core/dom.js?v=350';
import { levelProgress } from './logic/xp.js?v=350';
import { renderAuth, renderSetup } from './views/auth.js?v=350';
import * as home from './views/home.js?v=350';
import * as training from './views/training.js?v=350';
import { activeSeconds, fmtClock } from './logic/training.js?v=350';
import * as nutrition from './views/nutrition.js?v=350';
import * as progress from './views/progress.js?v=350';
import * as settings from './views/settings.js?v=350';

bootTheme();

// Pas de zoom sur mobile (pincement et double-tape), y compris sur iOS
['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => document.addEventListener(ev, (e) => e.preventDefault(), { passive: false }));
document.addEventListener('touchmove', (e) => { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });

const ROUTES = [
  { id: 'accueil', label: 'Accueil', icon: 'home', view: home },
  { id: 'entrainement', label: 'Entraînement', icon: 'dumbbell', view: training },
  { id: 'nutrition', label: 'Nutrition', icon: 'nutrition', view: nutrition },
  { id: 'progression', label: 'Progression', icon: 'progress', view: progress },
  { id: 'parametres', label: 'Paramètres', icon: 'settings', view: settings },
];

const root = document.getElementById('app');
let cleanup = null;
let shellMounted = false;
let recovering = false;

function currentRoute() {
  const id = (location.hash.match(/^#\/([a-z]+)/) || [])[1];
  return ROUTES.find((r) => r.id === id) || ROUTES[0];
}

function mountShell() {
  root.innerHTML = `
    <div class="shell">
      <nav class="nav" aria-label="Navigation principale">
        <div class="brand"><div class="brand-mark">P</div>project-dbz</div>
        ${ROUTES.map((r) => `
          <a class="nav-item" href="#/${r.id}" data-route="${r.id}">
            <span class="nav-ic">${icon(r.icon, 22)}</span><span>${r.label}</span>
          </a>`).join('')}
        <div class="side-foot" data-side-foot></div>
      </nav>
      <main class="main" id="view" tabindex="-1"></main>
      <button type="button" class="live-pill" data-live-pill hidden></button>
    </div>`;
  root.querySelector('[data-live-pill]').addEventListener('click', () => {
    training.requestLive();
    if (location.hash === '#/entrainement') renderRoute(); else location.hash = '#/entrainement';
  });
  shellMounted = true;
  updateSideFoot();
}

function updateLivePill() {
  const pill = root.querySelector('[data-live-pill]');
  if (!pill) return;
  const live = state.sessions.find((x) => !x.finished_at);
  const onLive = !!document.querySelector('#view [data-timer]');
  pill.hidden = !live || onLive;
  if (live && !onLive) pill.innerHTML = `${icon('bolt', 16)} <span>Séance en cours · ${esc(live.name)}</span><b>${fmtClock(activeSeconds(live))}</b><span class="lp-go">Reprendre ${icon('right', 15)}</span>`;
}
setInterval(updateLivePill, 1000);
window.addEventListener('dbz:live', () => setTimeout(updateLivePill, 0));

function updateSideFoot() {
  const el = root.querySelector('[data-side-foot]');
  if (!el || !state.profile) return;
  const lp = levelProgress(xpTotal());
  const name = state.profile.pseudo || state.session?.user?.email?.split('@')[0] || 'Athlète';
  el.innerHTML = `
    <a class="user-mini" href="#/progression" style="text-decoration:none;color:inherit">
      <div class="avatar">${esc(name.charAt(0).toUpperCase())}</div>
      <div style="min-width:0;flex:1">
        <div class="um-name">${esc(name)}</div>
        <div class="um-sub">Niveau ${lp.level} · ${lp.title}</div>
        <div class="bar thin" style="margin-top:6px"><i style="width:${lp.pct}%"></i></div>
      </div>
    </a>`;
}

function renderRoute() {
  if (!shellMounted) mountShell();
  const route = currentRoute();
  root.querySelectorAll('[data-route]').forEach((a) => {
    if (a.dataset.route === route.id) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  cleanup?.();
  cleanup = null;
  const view = document.getElementById('view');
  view.scrollTop = 0;
  window.scrollTo(0, 0);
  if (state.loadError) {
    view.innerHTML = `
      <div class="card error-card"><div class="empty">
        <div class="empty-ic">${icon('x')}</div>
        <strong>Impossible de charger vos données</strong>
        <p>${esc(errorMessage(state.loadError))}</p>
        <button class="btn btn-primary" data-retry>Réessayer</button>
      </div></div>`;
    view.querySelector('[data-retry]').addEventListener('click', async () => {
      view.innerHTML = loadingView();
      await loadAll();
    });
    return;
  }
  if (!state.loaded) { view.innerHTML = loadingView(); return; }
  cleanup = route.view.render(view) || null;
  setTimeout(updateLivePill, 0);
  document.title = `${route.label} · project-dbz`;
}

function loadingView() {
  return `
    <div class="page-head"><div><div class="skeleton" style="height:14px;width:140px;margin-bottom:10px"></div><div class="skeleton" style="height:34px;width:220px"></div></div></div>
    <div class="grid"><div class="skeleton" style="height:120px"></div><div class="grid-stats">${'<div class="skeleton" style="height:110px"></div>'.repeat(4)}</div><div class="skeleton" style="height:320px"></div></div>`;
}

async function startApp(session) {
  state.session = session;
  shellMounted = false;
  mountShell();
  renderRoute();
  await loadAll();
}

subscribe((what) => {
  if (!state.session) return;
  if (what === 'all') {
    if (state.profile) applyTheme(state.profile.theme, state.profile.color_mode);
    renderRoute();
  }
  if (what === 'all' || what === 'xp' || what === 'profile') updateSideFoot();
  setTimeout(updateLivePill, 0);
});

window.addEventListener('hashchange', () => { if (state.session && !recovering) renderRoute(); });

async function boot() {
  if (!api.isConfigured()) { renderSetup(root); return; }
  try {
    api.onAuthChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        recovering = true;
        renderAuth(root, { mode: 'new-password' });
        return;
      }
      if (recovering) return;
      if (event === 'SIGNED_IN' && session && !state.session) startApp(session);
      if (event === 'TOKEN_REFRESHED' && session) state.session = session;
      if (event === 'SIGNED_OUT') {
        reset();
        shellMounted = false;
        cleanup?.();
        cleanup = null;
        renderAuth(root);
      }
    });
    const session = await api.getSession();
    if (recovering) return;
    if (session) await startApp(session);
    else renderAuth(root);
  } catch (e) {
    root.innerHTML = `<div class="auth"><div class="card auth-card"><div class="empty"><div class="empty-ic">${icon('x')}</div>
      <strong>Démarrage impossible</strong><p>${esc(errorMessage(e))}</p>
      <button class="btn btn-primary" onclick="location.reload()">Réessayer</button></div></div></div>`;
  }
}

boot();
