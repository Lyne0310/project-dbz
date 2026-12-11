// PROGRESSION — niveau, composition corporelle, progression par exercice, historique des séances
import * as api from '../data/api.js?v=330';
import { state, subscribe, emit, today, tz, xpTotal, reloadGamification, reloadTraining, allRankStatuses, syncRanks, refreshRanks } from '../core/store.js?v=330';
import { RANKS, FAMILIES, unitLabel } from '../logic/ranks.js?v=330';
import { icon } from '../core/icons.js?v=330';
import { esc, toast, openModal, confirmDialog, errorMessage } from '../core/dom.js?v=330';
import { levelProgress, xpForLevel } from '../logic/xp.js?v=330';
import { formatShort, formatLong } from '../logic/dates.js?v=330';
import { exerciseHistory, summarizeSession, finishedSessions, sessionDay, setLabel } from '../logic/training.js?v=330';
import { lineChartHTML } from '../components/line-chart.js?v=330';

const METRICS = {
  weight_kg: { label: 'Poids', unit: 'kg' },
  body_fat_pct: { label: 'Masse grasse', unit: '%' },
  muscle_mass_kg: { label: 'Masse musculaire', unit: 'kg' },
};
let bodyMetric = 'weight_kg';
let exQuery = '';
let exSelected = null;
let historyLimit = 15;

export function render(view) {
  view.innerHTML = `
    <header class="page-head"><div><div class="eyebrow">Évolution & performances</div><h1 class="page-title">Progression</h1></div></header>
    <div class="stack">
      <section data-level></section>
      <section data-ranks></section>
      <section data-body></section>
      <section data-ex></section>
      <section data-history></section>
    </div>`;
  const h = (k) => view.querySelector(`[data-${k}]`);
  paintLevel(h('level'));
  paintRanks(h('ranks'));
  paintBody(h('body'));
  syncRanks().catch(() => {}); // recalcul silencieux : l'animation n'a lieu qu'au moment du déblocage
  paintExercise(h('ex'));
  paintHistory(h('history'));
  reloadGamification().catch(() => {});
  return subscribe((w) => {
    if (w === 'xp') paintLevel(h('level'));
    if (w === 'body') paintBody(h('body'));
    if (w === 'training') { paintExercise(h('ex')); paintHistory(h('history')); paintRanks(h('ranks')); }
    if (w === 'ranks' || w === 'profile' || w === 'body') paintRanks(h('ranks'));
  });
}

function paintLevel(host) {
  const lp = levelProgress(xpTotal());
  host.innerHTML = `
    <div class="card hero">
      <div class="level-big">
        <div class="level-num">${lp.level}</div>
        <div style="flex:1;min-width:0;display:grid;gap:8px">
          <span class="level-chip" style="justify-self:start">${icon('bolt', 14)} ${esc(lp.title)}</span>
          <div class="bar"><i style="width:${lp.pct}%"></i></div>
          <div class="muted small">${lp.xp.toLocaleString('fr-FR')} XP au total · niveau ${lp.level + 1} à ${xpForLevel(lp.level + 1).toLocaleString('fr-FR')} XP</div>
        </div>
      </div>
    </div>`;
}

/* -------------------------------- RANGS -------------------------------- */
let rankFamily = '';
const fmtKg = (v) => Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 1 });

export function emblemHTML(rank, size = 44) {
  if (!rank) return `<span class="emblem none" style="--s:${size}px">${icon('lock', Math.round(size * 0.4))}</span>`;
  const sub = rank.tier === 'ui' ? 'UI' : rank.tier === 'ssj' ? 'SS' : rank.tier === 'saiyan' ? '★' : (rank.name.split(' ')[1] || '');
  return `<span class="emblem tier-${rank.tier}" style="--s:${size}px;--rc:var(--rank-${rank.tier})" title="${esc(rank.name)}"><b>${esc(sub)}</b></span>`;
}

function paintRanks(host) {
  const all = allRankStatuses();
  const disabled = all.find((x) => x.disabled);
  const list = all.filter((x) => !rankFamily || x.ex.family === rankFamily);
  const ranked = all.filter((x) => !x.disabled && x.rank);
  let open = true;
  try { open = localStorage.getItem('dbz.ranksOpen') !== '0'; } catch { /* ignore */ }
  host.innerHTML = `
    <details class="card acc rank-acc" ${open ? 'open' : ''}>
      <summary><span class="acc-ic">${icon('trophy', 18)}</span><span class="acc-text"><b>Rangs par exercice</b><small>${ranked.length}/25 classés${ranked.length ? ` · meilleur : ${esc(ranked.sort((a, b) => b.level - a.level)[0].rank.name)}` : ''}</small></span><span class="acc-chev">${icon('down', 18)}</span></summary>
      <div class="acc-body">
      <div class="rank-ladder" aria-label="Les 21 rangs">${[['bronze', 'Bronze'], ['argent', 'Argent'], ['or', 'Or'], ['platine', 'Platine'], ['diamant', 'Diamant'], ['mythique', 'Mythique'], ['saiyan', 'Saiyan'], ['ssj', 'Super Saiyan'], ['ui', 'Ultra Instinct']].map(([t, l]) => `<span class="rl tier-${t}" style="--rc:var(--rank-${t})">${l}</span>`).join('')}</div>
      ${disabled ? `<div class="inline-empty" style="margin:10px 0">${icon('info', 15)}<span>${esc(disabled.reason)} <a href="#/parametres">Paramètres</a></span></div>` : `
      <div class="chips-scroll" style="margin:12px 0 10px">
        <button type="button" class="chip ${!rankFamily ? 'on' : ''}" data-fam="">Tous</button>
        ${Object.entries(FAMILIES).map(([k, f]) => `<button type="button" class="chip ${rankFamily === k ? 'on' : ''}" data-fam="${k}">${f.label}</button>`).join('')}
      </div>
      <ul class="rank-list">${list.map((st) => `
        <li class="rank-item" data-rank="${st.ex.id}" role="button" tabindex="0">
          ${emblemHTML(st.rank)}
          <div class="rank-main">
            <div class="rank-top"><span class="rank-ex">${esc(st.ex.name)}</span><span class="rank-name" style="color:${st.rank ? `var(--rank-${st.rank.tier})` : 'var(--muted)'}">${st.rank ? esc(st.rank.name) : st.best ? 'Non classé' : 'Provisoire'}</span></div>
            <div class="bar thin"><i style="width:${st.pct}%;${st.nextRank ? `background:var(--rank-${st.nextRank.tier})` : ''}"></i></div>
            <div class="rank-sub">${st.best ? `Record ${fmtKg(st.best.perf)} ${unitLabel(st.ex)}` : 'Aucune performance enregistrée'}${st.next !== null ? ` · ${esc(st.nextRank.name)} à ${fmtKg(st.next)}` : ' · rang maximal'}</div>
          </div>
        </li>`).join('')}</ul>
      <p class="muted small" style="margin:10px 2px 0">Calcul sur votre meilleur 1RM estimé (séries réussies de 1 à 12 rép.), selon votre poids, votre sexe et votre âge. Un rang obtenu reste acquis.</p>`}
      </div>
    </details>`;
  host.querySelector('details').addEventListener('toggle', (e) => { try { localStorage.setItem('dbz.ranksOpen', e.target.open ? '1' : '0'); } catch { /* ignore */ } });
  host.querySelectorAll('[data-fam]').forEach((b) => b.addEventListener('click', () => { rankFamily = b.dataset.fam; paintRanks(host); }));
  host.querySelectorAll('[data-rank]').forEach((li) => {
    const open = () => rankDetail(all.find((x) => x.ex.id === li.dataset.rank));
    li.addEventListener('click', open);
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
  });
}

function rankDetail(st) {
  openModal({
    title: st.ex.name, wide: true,
    body: `
      <div class="rank-hero">${emblemHTML(st.rank, 64)}<div><div class="rank-name big" style="color:${st.rank ? `var(--rank-${st.rank.tier})` : 'var(--muted)'}">${st.rank ? esc(st.rank.name) : 'Pas encore classé'}</div>
        <div class="muted small">${st.best ? `Record : ${fmtKg(st.best.perf)} ${unitLabel(st.ex)} (1RM estimé)` : 'Terminez une séance avec cet exercice pour être classé·e.'}</div></div></div>
      <table class="rank-table"><thead><tr><th>Rang</th><th>Seuil (${unitLabel(st.ex)})</th></tr></thead><tbody>
        ${RANKS.map((r, i) => `<tr class="${st.level >= i ? 'got' : ''} ${st.level === i ? 'current' : ''}"><td><span class="dot" style="background:var(--rank-${r.tier})"></span>${esc(r.name)}</td><td>${fmtKg(st.values[i])}${st.level >= i ? ` ${icon('check', 13, 'inline-ic')}` : ''}</td></tr>`).join('')}
      </tbody></table>
      ${st.ex.machine ? `<div class="field"><span>Charge de référence de votre machine (rang Or 1) <span class="field-hint">par défaut ${st.ex.ref} kg pour un homme de 90 kg, 18–29 ans</span></span>
        <div class="override" style="margin:0"><input name="ref" type="number" inputmode="decimal" min="1" max="2000" step="0.5" value="${state.profile.rank_refs?.[st.ex.id] ?? ''}" placeholder="${st.ex.ref}"><button type="button" class="btn btn-ghost btn-sm" data-save-ref>Enregistrer</button></div></div>` : ''}
      <p class="muted small" style="margin:0">Exercices comptés : ${st.ex.ids.map((id) => esc(id.replace(/_/g, ' '))).join(', ')}.</p>`,
    actions: [{ label: 'Fermer', value: null }],
    onMount: (form, close) => {
      form.querySelector('[data-save-ref]')?.addEventListener('click', async () => {
        const v = form.ref.value.trim() ? Number(form.ref.value.replace(',', '.')) : null;
        if (v !== null && !(v > 0 && v <= 2000)) { form.ref.classList.add('invalid'); return; }
        const refs = { ...(state.profile.rank_refs || {}) };
        if (v === null) delete refs[st.ex.id]; else refs[st.ex.id] = v;
        try { state.profile = await api.updateProfile({ rank_refs: refs }); emit('profile'); toast('Référence enregistrée', 'success'); close(null); syncRanks().catch(() => {}); }
        catch (e) { toast(errorMessage(e), 'error'); }
      });
    },
  });
}

/* ------------------------------ COMPOSITION ------------------------------ */
function paintBody(host) {
  const rows = state.bodyMetrics;
  const m = METRICS[bodyMetric];
  const pts = rows.filter((r) => r[bodyMetric] !== null && r[bodyMetric] !== undefined).map((r) => ({ day: r.day, value: Number(r[bodyMetric]) }));
  const last = pts[pts.length - 1], first = pts[0];
  const delta = last && first && pts.length > 1 ? last.value - first.value : null;
  host.innerHTML = `
    <div class="card">
      <div class="card-head"><h2 class="card-title">${icon('scale', 18)} Composition corporelle</h2>
        <button class="btn btn-primary btn-sm" data-add>${icon('plus', 15)} Mesure</button></div>
      <div class="segmented full" role="group" aria-label="Mesure affichée">
        ${Object.entries(METRICS).map(([k, v]) => `<button type="button" data-m="${k}" aria-pressed="${k === bodyMetric}">${v.label}</button>`).join('')}
      </div>
      ${pts.length ? `
        <div class="chart-head">
          <div class="stat-value">${last.value.toLocaleString('fr-FR')}<small>${m.unit}</small></div>
          ${delta !== null ? `<div class="delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}">${delta > 0 ? '+' : ''}${delta.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${m.unit} depuis le ${esc(formatShort(first.day))}</div>` : ''}
        </div>
        <div class="chart-wrap">${lineChartHTML([{ label: m.label, points: pts }], { unit: m.unit })}</div>`
      : `<div class="empty"><div class="empty-ic">${icon('scale', 22)}</div><strong>Aucune mesure de ${esc(m.label.toLowerCase())}</strong><p>Ajoutez vos mesures (balance, impédancemètre) pour suivre leur évolution.</p></div>`}
      ${rows.length ? `<details class="ex-howto"><summary>Toutes les mesures (${rows.length})</summary>
        <ul class="xp-list">${[...rows].reverse().map((r) => `
          <li class="xp-item"><div><b>${esc(formatShort(r.day))}</b><div class="muted" style="font-size:12px">
            ${[r.weight_kg && `${Number(r.weight_kg).toLocaleString('fr-FR')} kg`, r.body_fat_pct && `MG ${Number(r.body_fat_pct).toLocaleString('fr-FR')} %`, r.muscle_mass_kg && `MM ${Number(r.muscle_mass_kg).toLocaleString('fr-FR')} kg`].filter(Boolean).join(' · ')}</div></div>
            <button class="icon-btn" data-del-m="${r.id}" aria-label="Supprimer la mesure">${icon('trash', 16)}</button></li>`).join('')}</ul></details>` : ''}
    </div>`;
  host.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { bodyMetric = b.dataset.m; paintBody(host); }));
  host.querySelector('[data-add]').addEventListener('click', () => addMeasure(host));
  host.querySelectorAll('[data-del-m]').forEach((b) => b.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'Supprimer cette mesure ?', message: 'Cette mesure sera retirée de vos graphiques.', confirmLabel: 'Supprimer', danger: true });
    if (!ok) return;
    try {
      await api.deleteBodyMetric(b.dataset.delM);
      state.bodyMetrics = state.bodyMetrics.filter((r) => r.id !== b.dataset.delM);
      emit('body');
    } catch (e) { toast(errorMessage(e), 'error'); }
  }));
}

function addMeasure() {
  const t = today();
  const prev = state.bodyMetrics[state.bodyMetrics.length - 1] || {};
  const num = (name, label, min, max, step, val) => `<label class="field"><span>${label} <span class="field-hint">facultatif</span></span>
    <input name="${name}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" value="${val ?? ''}"></label>`;
  openModal({
    title: 'Nouvelle mesure',
    body: `
      <label class="field"><span>Date</span><input name="day" type="date" max="${t}" value="${t}"></label>
      <div class="form-grid cols-3">
        ${num('weight_kg', 'Poids (kg)', 25, 350, 0.1, prev.weight_kg ?? state.profile?.weight_kg)}
        ${num('body_fat_pct', 'Masse grasse (%)', 2, 70, 0.1, prev.body_fat_pct ?? state.profile?.body_fat_pct)}
        ${num('muscle_mass_kg', 'Masse musculaire (kg)', 5, 200, 0.1, prev.muscle_mass_kg ?? state.profile?.muscle_mass_kg)}
      </div>
      <div class="form-msg error" data-err hidden></div>`,
    actions: [
      { label: 'Annuler', value: null },
      { label: 'Enregistrer', kind: 'btn-primary', submit: true, handler: async (f) => {
        const err = f.querySelector('[data-err]');
        const val = (n, min, max) => { const v = f[n].value.trim(); if (!v) return null; const x = Number(v.replace(',', '.')); if (!(x >= min && x <= max)) throw new Error(`Valeur hors limites (${min}–${max})`); return x; };
        try {
          const row = { day: f.day.value, weight_kg: val('weight_kg', 25, 350), body_fat_pct: val('body_fat_pct', 2, 70), muscle_mass_kg: val('muscle_mass_kg', 5, 200) };
          if (!row.day || row.day > t) throw new Error('Choisissez une date passée ou aujourd’hui.');
          if (row.weight_kg === null && row.body_fat_pct === null && row.muscle_mass_kg === null) throw new Error('Renseignez au moins une valeur.');
          const saved = await api.saveBodyMetric(row);
          state.bodyMetrics = [...state.bodyMetrics.filter((r) => r.day !== saved.day), saved].sort((a, b) => a.day.localeCompare(b.day));
          // La mesure la plus récente met aussi à jour le profil (calcul nutrition)
          if (state.bodyMetrics[state.bodyMetrics.length - 1].day === saved.day) {
            const patch = {};
            for (const k of Object.keys(METRICS)) if (saved[k] !== null) patch[k] = saved[k];
            try { state.profile = await api.updateProfile(patch); emit('profile'); } catch { /* le profil reste inchangé */ }
          }
          emit('body');
          toast('Mesure enregistrée', 'success');
          return true;
        } catch (e) { err.textContent = errorMessage(e); err.hidden = false; return false; }
      } },
    ],
  });
}

/* --------------------------- PAR EXERCICE --------------------------- */
function exercisesWithHistory() {
  const done = new Set(finishedSessions(state.sessions).map((s) => s.id));
  const map = new Map();
  for (const x of state.sets) {
    if (!x.done || !done.has(x.session_id)) continue;
    const e = map.get(x.exercise_id) || { id: x.exercise_id, name: x.exercise_name, count: 0 };
    e.count++;
    map.set(x.exercise_id, e);
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

function paintExercise(host) {
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const all = exercisesWithHistory();
  const selName = all.find((e) => e.id === exSelected)?.name;
  const showRes = exQuery.trim() && exQuery !== selName;
  const found = showRes ? all.filter((e) => norm(e.name).includes(norm(exQuery.trim()))).slice(0, 10) : [];
  if (exSelected && !all.some((e) => e.id === exSelected)) exSelected = null;
  host.innerHTML = `
    <div class="card">
      <div class="card-head"><h2 class="card-title">${icon('progress', 18)} Progression par exercice</h2></div>
      ${all.length ? `
        <label class="search-field">${icon('search', 18)}<input type="search" data-q placeholder="Rechercher un exercice…" value="${esc(exQuery)}" autocomplete="off"></label>
        ${showRes ? `<ul class="search-results" data-results>${found.map((e) => `<li><button type="button" class="${e.id === exSelected ? 'on' : ''}" data-pick="${esc(e.id)}">${esc(e.name)}<span class="muted small">${e.count} série${e.count > 1 ? 's' : ''}</span></button></li>`).join('') || '<li class="muted small" style="padding:8px">Aucun exercice trouvé parmi vos séances</li>'}</ul>` : ''}
        <div data-detail></div>`
      : `<div class="empty"><div class="empty-ic">${icon('progress', 22)}</div><strong>Pas encore de données</strong><p>Terminez une séance : la progression de chaque exercice apparaîtra ici.</p></div>`}
    </div>`;
  if (!all.length) return;
  const q = host.querySelector('[data-q]');
  q.addEventListener('input', () => {
    exQuery = q.value;
    const pos = q.selectionStart;
    paintExercise(host);
    const nq = host.querySelector('[data-q]'); nq.focus(); nq.setSelectionRange(pos, pos);
  });
  host.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
    exSelected = b.dataset.pick;
    exQuery = all.find((e) => e.id === exSelected)?.name || '';
    paintExercise(host);
  }));
  if (exSelected) paintExerciseDetail(host.querySelector('[data-detail]'), exSelected);
}

function paintExerciseDetail(host, id) {
  const hist = exerciseHistory(id, state.sessions, state.sets, tz());
  if (!hist.length) { host.innerHTML = ''; return; }
  const hasWeight = hist.some((h) => h.maxWeight);
  const hasE1 = hist.some((h) => h.e1rm);
  let series, unit;
  if (hasWeight) {
    series = [{ label: 'Charge max', points: hist.filter((h) => h.maxWeight).map((h) => ({ day: h.day, value: h.maxWeight })) }];
    if (hasE1) series.push({ label: '1RM estimé', points: hist.filter((h) => h.e1rm).map((h) => ({ day: h.day, value: h.e1rm })) });
    unit = 'kg';
  } else if (hist.some((h) => h.maxReps)) { series = [{ label: 'Répétitions max', points: hist.filter((h) => h.maxReps).map((h) => ({ day: h.day, value: h.maxReps })) }]; unit = 'rép.'; }
  else if (hist.some((h) => h.maxDistance)) { series = [{ label: 'Distance', points: hist.filter((h) => h.maxDistance).map((h) => ({ day: h.day, value: h.maxDistance })) }]; unit = 'm'; }
  else { series = [{ label: 'Durée (s)', points: hist.filter((h) => h.maxDuration).map((h) => ({ day: h.day, value: h.maxDuration })) }]; unit = 's'; }
  const best = hasWeight ? Math.max(...hist.map((h) => h.maxWeight || 0)) : null;
  const bestE1 = hasE1 ? Math.max(...hist.map((h) => h.e1rm || 0)) : null;
  host.innerHTML = `
    <div class="mini-stats" style="margin-top:14px">
      <div class="mini-stat"><div class="ms-v">${hist.length}</div><div class="ms-l">séance${hist.length > 1 ? 's' : ''}</div></div>
      ${best ? `<div class="mini-stat"><div class="ms-v">${best.toLocaleString('fr-FR')} kg</div><div class="ms-l">record de charge</div></div>` : ''}
      ${bestE1 ? `<div class="mini-stat"><div class="ms-v">${bestE1.toLocaleString('fr-FR')} kg</div><div class="ms-l">meilleur 1RM estimé</div></div>` : ''}
    </div>
    <div class="chart-wrap">${lineChartHTML(series, { unit })}</div>
    <ul class="xp-list" style="margin-top:8px">
      ${[...hist].reverse().map((h) => `<li class="xp-item" style="align-items:flex-start"><b style="white-space:nowrap">${esc(formatShort(h.day))}</b>
        <span class="muted small" style="text-align:right">${h.sets.map((x) => esc(setLabel(x))).join('<br>')}</span></li>`).join('')}
    </ul>
    ${hasE1 ? '<p class="muted small" style="margin:10px 0 0">1RM estimé avec la formule d’Epley, sur les séries réussies de 1 à 12 répétitions.</p>' : ''}`;
}

/* ------------------------------ HISTORIQUE ------------------------------ */
function paintHistory(host) {
  const list = finishedSessions(state.sessions);
  host.innerHTML = `
    <div class="card">
      <div class="card-head"><h2 class="card-title">${icon('calendar', 18)} Séances enregistrées</h2><span class="card-sub">${list.length}</span></div>
      ${list.length ? `<ul class="history">
        ${list.slice(0, historyLimit).map((s) => {
          const sum = summarizeSession(s, state.sets);
          const day = sessionDay(s, tz());
          return `
          <li class="hist-item">
            <details>
              <summary>
                <div class="hist-date"><b>${esc(formatShort(day))}</b><span>${new Date(s.started_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: tz() })}</span></div>
                <div class="hist-main"><div class="hist-name">${esc(s.name)}</div>
                  <div class="muted small">${sum.exercises.length} exercice${sum.exercises.length > 1 ? 's' : ''} · ${sum.setCount} séries${sum.minutes ? ` · ${sum.minutes} min` : ''}${sum.volume ? ` · ${sum.volume.toLocaleString('fr-FR')} kg soulevés` : ''}</div></div>
                <span class="hist-chev">${icon('down', 18)}</span>
              </summary>
              <div class="hist-body">
                <div class="muted small" style="margin-bottom:8px">${esc(formatLong(day))}</div>
                ${sum.exercises.map((e) => `<div class="hist-ex"><b>${esc(e.name)}</b><ol>${e.sets.map((x) => `<li class="${x.set_type === 'ratee' ? 'failed' : ''}">${esc(setLabel(x))}</li>`).join('')}</ol></div>`).join('')}
                <button class="btn btn-danger-ghost btn-sm" data-del-s="${s.id}">${icon('trash', 15)} Supprimer cette séance</button>
              </div>
            </details>
          </li>`;
        }).join('')}
      </ul>
      ${list.length > historyLimit ? `<button class="btn btn-ghost btn-block" data-more>Afficher plus (${list.length - historyLimit})</button>` : ''}`
      : `<div class="empty"><div class="empty-ic">${icon('calendar', 22)}</div><strong>Aucune séance terminée</strong><p>Vos séances apparaîtront ici, de la plus récente à la plus ancienne.</p></div>`}
    </div>`;
  host.querySelector('[data-more]')?.addEventListener('click', () => { historyLimit += 15; paintHistory(host); });
  host.querySelectorAll('[data-del-s]').forEach((b) => b.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'Supprimer cette séance ?', message: 'La séance et ses séries seront définitivement supprimées de votre historique.', confirmLabel: 'Supprimer', danger: true });
    if (!ok) return;
    try {
      await api.deleteSession(b.dataset.delS);
      await reloadTraining();
      await refreshRanks().catch(() => {});
      reloadGamification().catch(() => {});
      toast('Séance supprimée', 'success');
    } catch (e) { toast(errorMessage(e), 'error'); }
  }));
}

