// ENTRAÎNEMENT — séances (modèles), bibliothèque d'exercices, séance en direct
import * as api from '../data/api.js?v=371';
import { state, subscribe, tz, reloadTraining, reloadGamification, syncRanks, refreshRanks, recheckLiveRanks } from '../core/store.js?v=371';
import { celebrate } from '../components/rank-up.js?v=371';
import { showPR } from '../components/pr-up.js?v=371';
import { icon } from '../core/icons.js?v=371';
import { esc, toast, openModal, confirmDialog, errorMessage, floatReward } from '../core/dom.js?v=371';
import { loadLibrary, getExercise, imageUrl, metricOf, METRIC_FIELDS } from '../logic/exercises.js?v=371';
import { templateChanges, applyTemplateChanges, personalRecord, lastPerformance, setLabel, sessionDay, finishedSessions, SET_TYPES, activeSeconds, fmtClock } from '../logic/training.js?v=371';
import { formatShort } from '../logic/dates.js?v=371';
import { pickExercises, showExerciseDetail, filtersHTML, bindFilters, resultsHTML } from '../components/exercise-picker.js?v=371';

const TEMPO_RE = /^[0-9X]{1,2}([-/ ]?[0-9X]{1,2}){0,3}$/;
const TYPE_SHORT = { normale: 'Norm.', degressive: 'Dégr.', ratee: 'Ratée' };
let tab = 'seances';
let showLive = false;
let reorderTpl = false;

/** Ouvre directement la séance en cours (raccourci en bas de l'écran) */
export function requestLive() { showLive = true; }
const libFilters = { query: '', sport: '', muscle: '', includeEnglish: false, list: [] };

const activeSession = () => state.sessions.find((s) => !s.finished_at) || null;

export function render(view) {
  let disposed = false;
  let timer = null;
  const paint = () => {
    if (disposed) return;
    clearInterval(timer);
    const live = activeSession();
    if (showLive && live) { paintLive(view, live); timer = setInterval(() => updateElapsed(view), 1000); }
    else { showLive = false; paintList(view); }
  };
  view.innerHTML = `<div class="skeleton" style="height:200px"></div>`;
  loadLibrary().then(paint).catch((e) => {
    view.innerHTML = `<div class="card error-card"><div class="empty"><div class="empty-ic">${icon('x')}</div><strong>Bibliothèque indisponible</strong><p>${esc(errorMessage(e))}</p></div></div>`;
  });
  const unsub = subscribe((w) => { if (w === 'training' || w === 'all') paint(); });
  return () => { disposed = true; clearInterval(timer); unsub(); };
}

/* =============================== LISTE =============================== */
function paintList(view) {
  const live = activeSession();
  view.innerHTML = `
    <header class="page-head"><div><div class="eyebrow">Musculation · Boxe · Lutte · Hyrox</div><h1 class="page-title">Entraînement</h1></div></header>
    ${live ? `
      <div class="card live-banner">
        <div><div class="card-title">${icon('bolt', 18)} Séance en cours</div><div class="muted small">${esc(live.name)} · commencée à ${new Date(live.started_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</div></div>
        <button class="btn btn-primary" data-resume>Reprendre</button>
      </div>` : ''}
    <div class="segmented full" style="margin:4px 0 14px" role="tablist">
      <button type="button" role="tab" data-tab="seances" aria-pressed="${tab === 'seances'}">${icon('calendar', 16)} Mes séances</button>
      <button type="button" role="tab" data-tab="exercices" aria-pressed="${tab === 'exercices'}">${icon('dumbbell', 16)} Exercices</button>
    </div>
    <div data-body></div>`;
  view.querySelector('[data-resume]')?.addEventListener('click', () => { showLive = true; render$(view); });
  view.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; paintList(view); }));
  const body = view.querySelector('[data-body]');
  if (tab === 'seances') paintTemplates(body, view); else paintLibrary(body);
}

function render$(view) {
  const live = activeSession();
  if (showLive && live) paintLive(view, live); else paintList(view);
}

function lastDoneDate(templateId) {
  const s = finishedSessions(state.sessions).find((x) => x.template_id === templateId);
  return s ? formatShort(sessionDay(s, tz())) : null;
}

function paintTemplates(body, view) {
  const tpls = state.templates;
  body.innerHTML = `
    <div class="btn-row">
      <button class="btn btn-primary" data-new>${icon('plus', 18)} Créer une séance</button>
      <button class="btn btn-ghost" data-free>${icon('bolt', 17)} Séance libre</button>
      ${tpls.length > 1 ? `<button class="btn btn-ghost" data-reorder aria-pressed="${reorderTpl}">${icon(reorderTpl ? 'check' : 'sort', 17)} ${reorderTpl ? 'Terminé' : 'Réorganiser'}</button>` : ''}
    </div>
    ${tpls.length ? `<div class="tpl-grid">${tpls.map((t) => {
      const last = lastDoneDate(t.id);
      return `
      <div class="card tpl-card" data-tpl="${t.id}">
        <div class="tpl-head">
          <div style="min-width:0"><h3 class="tpl-name">${esc(t.name)}</h3>
          <div class="muted small">${t.exercises.length} exercice${t.exercises.length > 1 ? 's' : ''}${last ? ` · dernière fois ${esc(last)}` : ''}</div></div>
          ${reorderTpl ? `<div class="ex-card-tools">
            <button class="icon-btn" data-tpl-move="${t.id}" data-dir="-1" aria-label="Monter" ${tpls.indexOf(t) === 0 ? 'disabled' : ''}>${icon('up', 17)}</button>
            <button class="icon-btn" data-tpl-move="${t.id}" data-dir="1" aria-label="Descendre" ${tpls.indexOf(t) === tpls.length - 1 ? 'disabled' : ''}>${icon('down', 17)}</button></div>`
          : `<button class="icon-btn" data-menu="${t.id}" aria-label="Options">${icon('more', 18)}</button>`}
        </div>
        <div class="tpl-ex">${t.exercises.slice(0, 6).map((e) => `<span class="tag">${esc(e.exercise_name)}</span>`).join('')}${t.exercises.length > 6 ? `<span class="tag">+${t.exercises.length - 6}</span>` : ''}</div>
        <button class="btn btn-primary btn-block" data-start="${t.id}">${icon('bolt', 17)} Lancer la séance</button>
      </div>`;
    }).join('')}</div>` : `
      <div class="card"><div class="empty">
        <div class="empty-ic">${icon('dumbbell', 22)}</div><strong>Aucune séance enregistrée</strong>
        <p>Créez votre première séance avec les exercices de votre choix, ou lancez une séance libre.</p>
      </div></div>`}`;

  body.querySelector('[data-new]').addEventListener('click', () => editTemplate(null));
  body.querySelector('[data-reorder]')?.addEventListener('click', () => { reorderTpl = !reorderTpl; paintTemplates(body, view); });
  body.querySelectorAll('[data-tpl-move]').forEach((b) => b.addEventListener('click', async () => {
    const ids = state.templates.map((t) => t.id);
    const i = ids.indexOf(b.dataset.tplMove), j = i + Number(b.dataset.dir);
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    const prev = state.templates;
    state.templates = ids.map((id, k) => ({ ...prev.find((t) => t.id === id), position: k + 1 }));
    paintTemplates(body, view);
    try { await api.reorderTemplates(ids); } catch (e) { state.templates = prev; paintTemplates(body, view); toast(errorMessage(e), 'error'); }
  }));
  body.querySelector('[data-free]').addEventListener('click', () => start(view, null));
  body.querySelectorAll('[data-start]').forEach((b) => b.addEventListener('click', () => start(view, state.templates.find((t) => t.id === b.dataset.start))));
  body.querySelectorAll('[data-menu]').forEach((b) => b.addEventListener('click', () => templateMenu(state.templates.find((t) => t.id === b.dataset.menu))));
}

async function templateMenu(t) {
  const choice = await openModal({
    title: t.name,
    body: `<div class="menu-list">
      <button type="button" class="menu-item" data-c="edit">${icon('edit', 18)} Modifier</button>
      <button type="button" class="menu-item" data-c="dup">${icon('repeat', 18)} Dupliquer</button>
      <button type="button" class="menu-item danger" data-c="del">${icon('trash', 18)} Supprimer</button></div>`,
    actions: [{ label: 'Fermer', value: null }],
    onMount: (form, close) => form.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => close(b.dataset.c))),
  });
  try {
    if (choice === 'edit') editTemplate(t);
    if (choice === 'dup') {
      await api.saveTemplate({ name: `${t.name} (copie)`.slice(0, 80), notes: t.notes, position: state.templates.length + 1 }, t.exercises);
      await reloadTraining();
      toast('Séance dupliquée', 'success');
    }
    if (choice === 'del') {
      const ok = await confirmDialog({ title: 'Supprimer cette séance ?', message: `« ${esc(t.name)} » sera supprimée. Votre historique d’entraînement est conservé.`, confirmLabel: 'Supprimer', danger: true });
      if (!ok) return;
      await api.deleteTemplate(t.id);
      await reloadTraining();
      toast('Séance supprimée', 'success');
    }
  } catch (e) { toast(errorMessage(e), 'error'); }
}

function editTemplate(t) {
  let items = (t?.exercises || []).map((e) => ({ ...e }));
  const rowsHTML = () => items.length ? items.map((e, i) => {
    const ex = getExercise(e.exercise_id);
    const img = imageUrl(ex);
    return `
    <li class="tpl-item" data-i="${i}">
      <div class="ex-thumb sm">${img ? `<img src="${img}" alt="" loading="lazy" onerror="this.remove()">` : icon('dumbbell', 16)}</div>
      <div class="tpl-item-main">
        <div class="ex-name">${esc(e.exercise_name)}</div>
        <div class="tpl-targets">
          <label>Séries <input type="number" inputmode="numeric" min="1" max="30" data-sets value="${e.target_sets || ''}" placeholder="3"></label>
          <label>Rép. <input type="text" maxlength="20" data-reps value="${esc(e.target_reps || '')}" placeholder="8-12"></label>
          <label class="check-inline"><input type="checkbox" data-show-rpe ${e.show_rpe !== false ? 'checked' : ''}> RPE</label>
          <label class="check-inline"><input type="checkbox" data-show-tempo ${e.show_tempo ? 'checked' : ''}> Tempo</label>
        </div>
      </div>
      <div class="tpl-item-actions">
        <button type="button" class="icon-btn" data-up aria-label="Monter" ${i === 0 ? 'disabled' : ''}>${icon('up', 17)}</button>
        <button type="button" class="icon-btn" data-down aria-label="Descendre" ${i === items.length - 1 ? 'disabled' : ''}>${icon('down', 17)}</button>
        <button type="button" class="icon-btn" data-rm aria-label="Retirer">${icon('x', 17)}</button>
      </div>
    </li>`;
  }).join('') : `<li class="inline-empty" style="padding:8px 0">${icon('info', 15)}<span>Ajoutez des exercices depuis la bibliothèque.</span></li>`;

  openModal({
    title: t ? 'Modifier la séance' : 'Nouvelle séance', wide: true,
    body: `
      <label class="field"><span>Nom de la séance</span><input name="name" maxlength="80" placeholder="Ex. Jambes / fessiers" value="${esc(t?.name || '')}" autocomplete="off"></label>
      <div class="field"><span>Exercices</span><ul class="tpl-items" data-items></ul></div>
      <button type="button" class="btn btn-accent" data-add>${icon('plus', 17)} Ajouter des exercices</button>
      <div class="form-msg error" data-err hidden></div>`,
    actions: [
      { label: 'Annuler', value: null },
      { label: 'Enregistrer', kind: 'btn-primary', submit: true, handler: async (form) => {
        const err = form.querySelector('[data-err]');
        const name = form.name.value.trim();
        if (!name) { form.name.classList.add('invalid'); form.name.focus(); return false; }
        if (!items.length) { err.textContent = 'Ajoutez au moins un exercice.'; err.hidden = false; return false; }
        const btn = form.querySelector('button[type=submit]');
        btn.disabled = true;
        try {
          await api.saveTemplate({ id: t?.id, name, notes: t?.notes || null, position: t?.position ?? state.templates.length + 1 }, items);
          await reloadTraining();
          toast(t ? 'Séance modifiée' : 'Séance créée', 'success');
          return true;
        } catch (e) { err.textContent = errorMessage(e); err.hidden = false; btn.disabled = false; return false; }
      } },
    ],
    onMount: (form) => {
      const list = form.querySelector('[data-items]');
      const paint = () => {
        list.innerHTML = rowsHTML();
        list.querySelectorAll('[data-i]').forEach((li) => {
          const i = Number(li.dataset.i);
          li.querySelector('[data-sets]').addEventListener('input', (e) => { const n = parseInt(e.target.value, 10); items[i].target_sets = n >= 1 && n <= 30 ? n : null; });
          li.querySelector('[data-reps]').addEventListener('input', (e) => { items[i].target_reps = e.target.value.trim() || null; });
          li.querySelector('[data-show-rpe]').addEventListener('change', (e) => { items[i].show_rpe = e.target.checked; });
          li.querySelector('[data-show-tempo]').addEventListener('change', (e) => { items[i].show_tempo = e.target.checked; });
          li.querySelector('[data-up]').addEventListener('click', () => { [items[i - 1], items[i]] = [items[i], items[i - 1]]; paint(); });
          li.querySelector('[data-down]').addEventListener('click', () => { [items[i + 1], items[i]] = [items[i], items[i + 1]]; paint(); });
          li.querySelector('[data-rm]').addEventListener('click', () => { items.splice(i, 1); paint(); });
        });
      };
      form.querySelector('[data-add]').addEventListener('click', async () => {
        const picked = await pickExercises();
        if (picked) {
          items = items.concat(picked.map((e) => ({ exercise_id: e.id, exercise_name: e.name, target_sets: e.metric?.includes('time') && !e.metric.includes('reps') ? 1 : 3, target_reps: null, show_rpe: true, show_tempo: false })));
          paint();
        }
      });
      paint();
    },
  });
}

/* ============================ BIBLIOTHÈQUE ============================ */
async function paintLibrary(body) {
  libFilters.list = await loadLibrary();
  body.innerHTML = `<div class="card">${filtersHTML(libFilters)}<div data-results class="ex-results"></div></div>`;
  const box = body.querySelector('[data-results]');
  const paintRes = (res) => {
    box.innerHTML = resultsHTML(res);
    box.querySelectorAll('[data-ex]').forEach((li) => li.addEventListener('click', async () => {
      await showExerciseDetail(getExercise(li.dataset.ex));
      if (box.isConnected) paintRes(res); // photo personnelle éventuellement ajoutée
    }));
  };
  bindFilters(body, libFilters, paintRes);
}

/* ========================== SÉANCE EN DIRECT ========================== */
async function start(view, tpl) {
  const live = activeSession();
  if (live) {
    toast('Une séance est déjà en cours : terminez-la ou abandonnez-la d’abord.', 'info', 4000);
    showLive = true; render$(view); return;
  }
  try {
    const s = await api.startSession(tpl ? tpl.name : 'Séance libre', tpl?.id || null);
    const rows = [];
    (tpl?.exercises || []).forEach((e, i) => {
      const last = lastPerformance(e.exercise_id, state.sessions, state.sets);
      const n = e.target_sets || last?.sets.length || 3;
      for (let k = 0; k < n; k++) {
        const prev = last?.sets[k] || last?.sets[last.sets.length - 1];
        rows.push(newSetRow(s.id, e.exercise_id, e.exercise_name, i + 1, k + 1, prev));
      }
    });
    await api.insertSets(rows);
    showLive = true;
    await reloadTraining();
    window.dispatchEvent(new Event('dbz:live'));
  } catch (e) { toast(errorMessage(e), 'error'); }
}

function newSetRow(sessionId, exId, exName, exOrder, setOrder, prev) {
  return {
    session_id: sessionId, exercise_id: exId, exercise_name: exName, exercise_order: exOrder, set_order: setOrder,
    weight_kg: prev?.weight_kg ?? null, reps: prev?.reps ?? null, duration_s: prev?.duration_s ?? null, distance_m: prev?.distance_m ?? null,
    rpe: null, tempo: prev?.tempo ?? null, set_type: 'normale', done: false,
  };
}

const liveNow = () => activeSession();
function updateElapsed(view) {
  const live = liveNow();
  const el = view.querySelector('[data-elapsed]');
  if (el && live) el.textContent = fmtClock(activeSeconds(live));
}

async function patchSession(view, patch) {
  const live = liveNow();
  if (!live) return;
  const prev = { ...live };
  Object.assign(live, patch);
  paintTimer(view);
  try { Object.assign(live, await api.updateSession(live.id, patch)); }
  catch (e) { Object.assign(live, prev); paintTimer(view); toast(errorMessage(e), 'error'); }
}

function timerHTML(live) {
  const paused = !!live.paused_at;
  return `<div class="timer ${paused ? 'paused' : ''}">
      <span class="timer-clock" data-elapsed>${fmtClock(activeSeconds(live))}</span>
      <div class="timer-btns">
        <button type="button" class="icon-btn bordered" data-shift="-300" aria-label="Reculer de 5 minutes">−5</button>
        <button type="button" class="icon-btn bordered" data-shift="-60" aria-label="Reculer d’1 minute">−1</button>
        <button type="button" class="btn ${paused ? 'btn-primary' : 'btn-ghost'} btn-sm" data-pause>${paused ? '▶ Reprendre' : '❚❚ Pause'}</button>
        <button type="button" class="icon-btn bordered" data-shift="60" aria-label="Avancer d’1 minute">+1</button>
        <button type="button" class="icon-btn bordered" data-shift="300" aria-label="Avancer de 5 minutes">+5</button>
      </div>
      ${paused ? '<div class="timer-note">Chrono en pause</div>' : ''}
    </div>`;
}

function paintTimer(view) {
  const live = liveNow();
  const host = view.querySelector('[data-timer]');
  if (!host || !live) return;
  host.innerHTML = timerHTML(live);
  host.querySelector('[data-pause]').addEventListener('click', () => {
    const l = liveNow();
    if (l.paused_at) patchSession(view, { paused_ms: (Number(l.paused_ms) || 0) + Math.max(0, Date.now() - new Date(l.paused_at)), paused_at: null });
    else patchSession(view, { paused_at: new Date().toISOString() });
  });
  host.querySelectorAll('[data-shift]').forEach((b) => b.addEventListener('click', () => {
    const l = liveNow();
    const d = Number(b.dataset.shift);
    const cur = activeSeconds(l);
    const delta = cur + d < 0 ? -cur : d;
    patchSession(view, { time_offset_s: Math.max(-86400, Math.min(86400, (Number(l.time_offset_s) || 0) + delta)) });
  }));
}

/* Colonnes RPE / tempo : réglage du modèle, sinon préférence locale */
function columnPrefs(live, exId) {
  const key = `dbz.cols.${live.id}.${exId}`;
  try { const v = JSON.parse(localStorage.getItem(key) || 'null'); if (v) return v; } catch { /* ignore */ }
  const te = state.templates.find((t) => t.id === live.template_id)?.exercises.find((e) => e.exercise_id === exId);
  return { rpe: te ? te.show_rpe !== false : true, tempo: te ? !!te.show_tempo : false };
}
function setColumnPrefs(live, exId, v) {
  try { localStorage.setItem(`dbz.cols.${live.id}.${exId}`, JSON.stringify(v)); } catch { /* ignore */ }
}

const parseTime = (v) => {
  const s = String(v).trim();
  if (!s) return null;
  if (s.includes(':')) { const [m, sec] = s.split(':').map((x) => parseInt(x, 10) || 0); return m * 60 + sec; }
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? n : null;
};
const fmtTime = (sec) => (sec === null || sec === undefined ? '' : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);

function groups(live) {
  const map = new Map();
  state.sets.filter((x) => x.session_id === live.id)
    .sort((a, b) => a.exercise_order - b.exercise_order || a.set_order - b.set_order)
    .forEach((x) => {
      if (!map.has(x.exercise_order)) map.set(x.exercise_order, { order: x.exercise_order, id: x.exercise_id, name: x.exercise_name, sets: [] });
      map.get(x.exercise_order).sets.push(x);
    });
  return [...map.values()];
}

function fieldInput(x, key) {
  const f = METRIC_FIELDS[key];
  if (key === 'time') return `<input class="set-in" data-f="duration_s" inputmode="numeric" placeholder="m:ss" value="${fmtTime(x.duration_s)}" aria-label="Durée (minutes:secondes)">`;
  const v = x[f.key];
  return `<input class="set-in" data-f="${f.key}" type="number" inputmode="${f.mode}" step="${f.step}" min="0" value="${v ?? ''}" placeholder="${f.label}" aria-label="${f.label}">`;
}

function paintLive(view, live) {
  const gs = groups(live);
  const doneCount = state.sets.filter((x) => x.session_id === live.id && x.done).length;
  view.innerHTML = `
    <header class="page-head live-head">
      <div style="min-width:0">
        <button class="link-btn" data-back>${icon('left', 16, 'inline-ic')} Mes séances</button>
        <h1 class="page-title" style="overflow-wrap:anywhere">${esc(live.name)}</h1>
        <div class="muted small"><span data-done-count>${doneCount}</span> série${doneCount > 1 ? 's' : ''} validée${doneCount > 1 ? 's' : ''}</div>
      </div>
    </header>
    <div class="card timer-card" data-timer></div>
    <div class="stack" data-exs>
      ${gs.length ? gs.map((g, i) => exerciseCardHTML(live, g, i, gs.length)).join('') : `<div class="card"><div class="empty"><div class="empty-ic">${icon('dumbbell', 22)}</div><strong>Séance vide</strong><p>Ajoutez un premier exercice pour commencer.</p></div></div>`}
    </div>
    <div class="live-actions">
      <button class="btn btn-accent btn-block" data-add-ex>${icon('plus', 17)} Ajouter un exercice</button>
      <button class="btn btn-primary btn-block" data-finish>${icon('check', 17)} Terminer la séance</button>
      <button class="btn btn-danger-ghost btn-block" data-abandon>${icon('trash', 16)} Abandonner la séance</button>
    </div>`;

  view.querySelector('[data-back]').addEventListener('click', () => { showLive = false; paintList(view); window.dispatchEvent(new Event('dbz:live')); });
  paintTimer(view);
  view.querySelector('[data-add-ex]').addEventListener('click', () => addExercises(live));
  view.querySelector('[data-finish]').addEventListener('click', () => finish(view, live));
  view.querySelector('[data-abandon]').addEventListener('click', () => abandon(view, live));
  bindLive(view, live);
}

function gridCols(metric, cols) {
  return `16px repeat(${metric.length}, minmax(0, 1fr))${cols.rpe ? ' 44px' : ''} 64px 34px 22px`;
}

function exerciseCardHTML(live, g, idx, count) {
  const ex = getExercise(g.id);
  const metric = metricOf(ex);
  const img0 = imageUrl(ex, 0), img1 = imageUrl(ex, 1);
  const cols = columnPrefs(live, g.id);
  const tpl = gridCols(metric, cols);
  const last = lastPerformance(g.id, state.sessions, state.sets, live.id);
  return `
    <div class="card ex-card" data-group="${g.order}">
      <div class="ex-card-head">
        <div style="min-width:0;flex:1"><h3 class="ex-name big">${esc(g.name)}</h3>
          ${metric.includes('reps') && metric[0] === 'reps' ? '<div class="muted small">Poids : lest éventuel (facultatif)</div>' : ''}</div>
        <div class="ex-card-tools">
          <button type="button" class="icon-btn" data-move-ex="${g.order}" data-dir="-1" aria-label="Monter l’exercice" ${idx === 0 ? 'disabled' : ''}>${icon('up', 17)}</button>
          <button type="button" class="icon-btn" data-move-ex="${g.order}" data-dir="1" aria-label="Descendre l’exercice" ${idx === count - 1 ? 'disabled' : ''}>${icon('down', 17)}</button>
          <button type="button" class="icon-btn" data-rm-ex="${g.order}" aria-label="Retirer l’exercice">${icon('trash', 17)}</button>
        </div>
      </div>
      <button type="button" class="ex-illus ${img0 ? '' : 'none'}" data-detail="${esc(g.id)}" aria-label="Voir la fiche de l’exercice">
        ${img0 ? `<figure><img src="${img0}" alt="Position de départ" loading="lazy" onerror="this.closest('figure').remove()"><figcaption>${img1 ? 'Départ' : 'Ma photo'}</figcaption></figure>` : ''}
        ${img1 ? `<figure><img src="${img1}" alt="Position finale" loading="lazy" onerror="this.closest('figure').remove()"><figcaption>Fin</figcaption></figure>` : ''}
        ${img0 ? '' : `<span class="ex-illus-empty">${icon('plus', 16)} Pas d’illustration : touchez pour ajouter votre photo</span>`}
      </button>
      <div class="col-toggles">
        <button type="button" class="chip ${cols.rpe ? 'on' : ''}" data-col="rpe" data-ex-id="${esc(g.id)}">RPE</button>
        <button type="button" class="chip ${cols.tempo ? 'on' : ''}" data-col="tempo" data-ex-id="${esc(g.id)}">Tempo</button>
      </div>
      <div class="last-perf">
        ${last ? `<div class="lp-title">${icon('clock', 13, 'inline-ic')} Dernière séance · ${esc(formatShort(sessionDay(last.session, tz())))}</div>
          <ol>${last.sets.map((x) => `<li>${esc(setLabel(x))}</li>`).join('')}</ol>`
        : `<div class="lp-title">${icon('info', 13, 'inline-ic')} Première fois sur cet exercice</div>`}
      </div>
      <div class="set-table">
        <div class="set-row set-header" style="grid-template-columns:${tpl}"><span>#</span>${metric.map((k) => `<span>${METRIC_FIELDS[k].label === 'sec' ? 'durée' : METRIC_FIELDS[k].label}</span>`).join('')}${cols.rpe ? '<span>RPE</span>' : ''}<span>Type</span><span></span><span></span></div>
        ${g.sets.map((x, i) => `
          <div class="set-row ${x.done ? 'done' : ''} type-${x.set_type}" data-set="${x.id}" style="grid-template-columns:${tpl}">
            <span class="set-n">${i + 1}</span>
            ${metric.map((k) => fieldInput(x, k)).join('')}
            ${cols.rpe ? `<input class="set-in rpe" data-f="rpe" type="number" inputmode="decimal" step="0.5" min="1" max="10" value="${x.rpe ?? ''}" placeholder="—" aria-label="RPE (facultatif)">` : ''}

            <select class="set-type" data-f="set_type" aria-label="Type de série">
              ${Object.entries(SET_TYPES).map(([k]) => `<option value="${k}" ${x.set_type === k ? 'selected' : ''}>${TYPE_SHORT[k]}</option>`).join('')}
            </select>
            <button type="button" class="set-done" data-done aria-pressed="${x.done}" aria-label="${x.done ? 'Série validée' : 'Valider la série'}">${icon('check', 16)}</button>
            <button type="button" class="set-del" data-del aria-label="Supprimer la série">${icon('x', 14)}</button>
            ${cols.tempo ? `<label class="tempo-line"><span>Tempo</span><input class="set-in tempo" data-f="tempo" inputmode="numeric" maxlength="11" value="${esc(x.tempo ?? '')}" placeholder="3-1-1-0" aria-label="Tempo (ex. 3-1-1-0)"></label>` : ''}
          </div>`).join('')}
      </div>
      <button type="button" class="btn btn-ghost btn-sm" data-add-set="${g.order}">${icon('plus', 15)} Ajouter une série</button>
    </div>`;
}

const saveTimers = new Map();

/** Nouveau rang dès la validation d'une série (animation uniquement au déblocage) */
async function checkRanksLive(live, removed) {
  try {
    // Rang le plus haut déjà obtenu par exercice, avant recalcul
    const before = {};
    for (const r of state.userRanks) before[r.rank_ex] = Math.max(before[r.rank_ex] ?? -1, r.level);
    const promos = removed ? await recheckLiveRanks(live.id) : await syncRanks({ includeLive: true });
    const real = promos.filter((p) => p.rank.level > (before[p.ex.id] ?? -1)); // seulement les vrais déblocages
    if (real.length) celebrate(real, { sound: !!state.profile?.rank_sound });
  } catch { /* le rang sera recalculé en fin de séance */ }
}

/** Animation « nouveau record » : une seule fois par exercice et par séance */
async function maybePR(live, set) {
  try {
    const key = `dbz.pr.${live.id}`;
    let seen = [];
    try { seen = JSON.parse(localStorage.getItem(key) || '[]'); } catch { /* ignore */ }
    if (seen.includes(set.exercise_id)) return;
    const pr = personalRecord(set, state.sessions, state.sets);
    if (!pr) return;
    seen.push(set.exercise_id);
    try { localStorage.setItem(key, JSON.stringify(seen)); } catch { /* ignore */ }
    const name = set.exercise_name || getExercise(set.exercise_id)?.name || 'Exercice';
    await showPR(pr, name, { sound: !!state.profile?.rank_sound });
  } catch { /* l'animation est facultative */ }
}

function bindLive(view, live) {
  view.querySelectorAll('[data-detail]').forEach((b) => b.addEventListener('click', async () => {
    const e = getExercise(b.dataset.detail);
    if (e) { await showExerciseDetail(e); if (view.isConnected) paintLive(view, live); }
  }));
  view.querySelectorAll('[data-col]').forEach((b) => b.addEventListener('click', () => {
    const cur = columnPrefs(live, b.dataset.exId);
    cur[b.dataset.col] = !cur[b.dataset.col];
    setColumnPrefs(live, b.dataset.exId, cur);
    paintLive(view, live);
  }));
  view.querySelectorAll('[data-move-ex]').forEach((b) => b.addEventListener('click', async () => {
    const gs = groups(live);
    const i = gs.findIndex((g) => g.order === Number(b.dataset.moveEx));
    const j = i + Number(b.dataset.dir);
    if (j < 0 || j >= gs.length) return;
    const a = gs[i], c = gs[j];
    try {
      for (const x of a.sets) { x.exercise_order = c.order; await api.updateSet(x.id, { exercise_order: c.order }); }
      for (const x of c.sets) { x.exercise_order = a.order; await api.updateSet(x.id, { exercise_order: a.order }); }
      paintLive(view, live);
    } catch (err) { toast(errorMessage(err), 'error'); await reloadTraining(); }
  }));

  view.querySelectorAll('[data-set]').forEach((row) => {
    const id = row.dataset.set;
    const x = () => state.sets.find((s) => s.id === id);
    row.querySelectorAll('[data-f]').forEach((input) => {
      const ev = input.tagName === 'SELECT' ? 'change' : 'input';
      input.addEventListener(ev, () => {
        const f = input.dataset.f;
        let v = input.value;
        if (f === 'duration_s') v = parseTime(v);
        else if (f === 'set_type') v = v || 'normale';
        else if (f === 'tempo') { v = v.trim().toUpperCase() || null; if (v && !TEMPO_RE.test(v)) { input.classList.add('invalid'); return; } }
        else v = v === '' ? null : Number(String(v).replace(',', '.'));
        if (f === 'rpe' && v !== null && (v < 1 || v > 10)) { input.classList.add('invalid'); return; }
        input.classList.remove('invalid');
        const cur = x(); if (!cur) return;
        cur[f] = v;
        if (f === 'set_type') row.className = `set-row ${cur.done ? 'done' : ''} type-${v}`;
        clearTimeout(saveTimers.get(id));
        saveTimers.set(id, setTimeout(async () => {
          await saveSet(id, { [f]: v }, input);
          if (cur.done && ['weight_kg', 'reps', 'set_type'].includes(f)) checkRanksLive(live, true);
        }, 450));
      });
    });
    row.querySelector('[data-done]').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const cur = x(); if (!cur) return;
      clearTimeout(saveTimers.get(id));
      const patch = collect(row);
      patch.done = !cur.done;
      Object.assign(cur, patch);
      row.classList.toggle('done', cur.done);
      btn.setAttribute('aria-pressed', String(cur.done));
      if (cur.done) btn.classList.add('pop');
      updateDoneCount(view, live);
      await saveSet(id, patch, btn);
      if (cur.done) await maybePR(live, cur);
      checkRanksLive(live, !cur.done);
    });
    row.querySelector('[data-del]').addEventListener('click', async () => {
      try {
        const wasDone = state.sets.find((s) => s.id === id)?.done;
        await api.deleteSet(id);
        state.sets = state.sets.filter((s) => s.id !== id);
        paintLive(view, live);
        if (wasDone) checkRanksLive(live, true);
      } catch (err) { toast(errorMessage(err), 'error'); }
    });
  });

  view.querySelectorAll('[data-add-set]').forEach((b) => b.addEventListener('click', async () => {
    const order = Number(b.dataset.addSet);
    const g = groups(live).find((x) => x.order === order);
    const prev = g.sets[g.sets.length - 1];
    try {
      const row = await api.insertSet(newSetRow(live.id, g.id, g.name, order, (prev?.set_order || 0) + 1, prev));
      state.sets = [...state.sets, row];
      paintLive(view, live);
    } catch (err) { toast(errorMessage(err), 'error'); }
  }));

  view.querySelectorAll('[data-rm-ex]').forEach((b) => b.addEventListener('click', async () => {
    const order = Number(b.dataset.rmEx);
    const g = groups(live).find((x) => x.order === order);
    if (g.sets.some((s) => s.done)) {
      const ok = await confirmDialog({ title: 'Retirer cet exercice ?', message: `Les séries de « ${esc(g.name)} » de cette séance seront supprimées.`, confirmLabel: 'Retirer', danger: true });
      if (!ok) return;
    }
    try {
      for (const s of g.sets) await api.deleteSet(s.id);
      state.sets = state.sets.filter((s) => !g.sets.includes(s));
      paintLive(view, live);
    } catch (err) { toast(errorMessage(err), 'error'); }
  }));
}

function collect(row) {
  const patch = {};
  row.querySelectorAll('[data-f]').forEach((input) => {
    const f = input.dataset.f;
    let v = input.value;
    if (f === 'duration_s') v = parseTime(v);
    else if (f === 'set_type') v = v || 'normale';
    else if (f === 'tempo') { v = v.trim().toUpperCase() || null; if (v && !TEMPO_RE.test(v)) v = null; }
    else v = v === '' ? null : Number(String(v).replace(',', '.'));
    if (f === 'rpe' && v !== null && (v < 1 || v > 10)) v = null;
    patch[f] = v;
  });
  return patch;
}

function updateDoneCount(view, live) {
  const n = state.sets.filter((x) => x.session_id === live.id && x.done).length;
  const el = view.querySelector('[data-done-count]');
  if (el) el.textContent = n;
}

async function saveSet(id, patch, el) {
  try {
    const row = await api.updateSet(id, patch);
    const i = state.sets.findIndex((s) => s.id === id);
    if (i >= 0) state.sets[i] = { ...state.sets[i], ...row };
  } catch (e) {
    el?.classList.add('invalid');
    toast(`Série non enregistrée : ${errorMessage(e)}`, 'error');
  }
}

async function addExercises(live) {
  const picked = await pickExercises();
  if (!picked) return;
  const max = Math.max(0, ...state.sets.filter((x) => x.session_id === live.id).map((x) => x.exercise_order));
  const rows = [];
  picked.forEach((e, i) => {
    const last = lastPerformance(e.id, state.sessions, state.sets, live.id);
    const n = last?.sets.length || (e.metric?.includes('time') && !e.metric.includes('reps') ? 1 : 3);
    for (let k = 0; k < n; k++) rows.push(newSetRow(live.id, e.id, e.name, max + i + 1, k + 1, last?.sets[k] || last?.sets[last.sets.length - 1]));
  });
  try {
    const inserted = await api.insertSets(rows);
    state.sets = [...state.sets, ...inserted];
    const view = document.getElementById('view');
    paintLive(view, live);
  } catch (e) { toast(errorMessage(e), 'error'); }
}

async function finish(view, live) {
  // Sauvegarde immédiate des saisies en attente
  for (const [id, t] of saveTimers) { clearTimeout(t); const row = view.querySelector(`[data-set="${id}"]`); if (row) await saveSet(id, collect(row)); }
  saveTimers.clear();
  const done = state.sets.filter((x) => x.session_id === live.id && x.done).length;
  if (!done) { toast('Validez au moins une série (bouton ✓) avant de terminer.', 'error', 4000); return; }
  const todo = state.sets.filter((x) => x.session_id === live.id && !x.done).length;
  const ok = await confirmDialog({
    title: 'Terminer la séance ?',
    message: `${done} série${done > 1 ? 's' : ''} validée${done > 1 ? 's' : ''}.${todo ? ` Les ${todo} série${todo > 1 ? 's' : ''} non validée${todo > 1 ? 's' : ''} ne compteront pas.` : ''}`,
    confirmLabel: 'Terminer',
  });
  if (!ok) return;
  try {
    if (live.paused_at) {
      Object.assign(live, await api.updateSession(live.id, { paused_ms: (Number(live.paused_ms) || 0) + Math.max(0, Date.now() - new Date(live.paused_at)), paused_at: null }));
    }
    // Les séries non validées sont retirées de l'historique
    for (const x of state.sets.filter((s) => s.session_id === live.id && !s.done)) await api.deleteSet(x.id);
    const res = await api.finishSession(live.id);
    showLive = false;
    window.dispatchEvent(new Event('dbz:live'));
    if (res?.xp_gained) { floatReward(view.querySelector('.page-title'), `+${res.xp_gained} XP`); toast(`Séance terminée ! +${res.xp_gained} XP`, 'xp', 3800); }
    else toast('Séance terminée et enregistrée', 'success');
    await reloadTraining();
    reloadGamification().catch(() => {});
    await offerTemplateUpdate(live).catch((e) => toast(errorMessage(e), 'error'));
    syncRanks().then((promos) => promos.length && celebrate(promos, { sound: !!state.profile?.rank_sound })).catch(() => {});
  } catch (e) { toast(errorMessage(e), 'error'); }
}

/** Après la séance : proposer de mettre à jour la séance enregistrée, seulement s'il y a eu des changements */
async function offerTemplateUpdate(live) {
  const tpl = state.templates.find((t) => t.id === live.template_id);
  if (!tpl) return;
  const sets = state.sets.filter((x) => x.session_id === live.id);
  const changes = templateChanges(tpl, sets);
  if (!changes.length) return;
  const plural = (n) => `${n} série${n > 1 ? 's' : ''}`;
  const label = (c) => (c.type === 'added' ? `<span class="tc-sub add">+ exercice ajouté · ${plural(c.sets)}</span>`
    : c.type === 'sets' ? `<span class="tc-sub sets">${c.from} → ${plural(c.to)}</span>`
      : '<span class="tc-sub del">pas fait · retirer de la séance</span>');
  const body = `<p class="modal-text">Ta séance a changé par rapport à ce qui était prévu. Coche ce que tu veux garder pour la prochaine fois.</p>
    <div class="tpl-changes">${changes.map((c, i) => `
      <label class="tpl-change"><input type="checkbox" name="c${i}" ${c.type === 'removed' ? '' : 'checked'}>
        <span class="tc-box" aria-hidden="true"></span>
        <span class="tc-text"><span class="tc-name">${esc(c.name)}</span>${label(c)}</span></label>`).join('')}</div>`;
  const chosen = await openModal({
    title: `Mettre à jour « ${tpl.name} » ?`, body,
    actions: [
      { label: 'Garder telle quelle', value: null },
      { label: 'Mettre à jour', kind: 'btn-primary', submit: true, handler: (form) => changes.filter((_, i) => form[`c${i}`].checked) },
    ],
  });
  if (!chosen || !chosen.length) return;
  await api.saveTemplate({ id: tpl.id, name: tpl.name, notes: tpl.notes, position: tpl.position }, applyTemplateChanges(tpl, chosen, sets));
  await reloadTraining();
  toast(`Séance « ${tpl.name} » mise à jour`, 'success');
}

async function abandon(view, live) {
  const ok = await confirmDialog({ title: 'Abandonner la séance ?', message: 'Toutes les séries de cette séance seront supprimées.', confirmLabel: 'Abandonner', danger: true });
  if (!ok) return;
  try {
    await api.deleteSession(live.id);
    showLive = false;
    refreshRanks().catch(() => {});
    window.dispatchEvent(new Event('dbz:live'));
    await reloadTraining();
    toast('Séance abandonnée', 'info');
  } catch (e) { toast(errorMessage(e), 'error'); }
}

