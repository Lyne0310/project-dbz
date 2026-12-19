// NUTRITION — journal alimentaire, jauges, besoins journaliers, eau
import * as api from '../data/api.js?v=380';
import { state, subscribe, emit, today } from '../core/store.js?v=380';
import { icon } from '../core/icons.js?v=380';
import { esc, toast, errorMessage, fmtLiters, openModal, confirmDialog } from '../core/dom.js?v=380';
import { computeNeeds, NUTRITION_GOALS } from '../logic/nutrition.js?v=380';
import { MEALS, UNITS, searchOFF, loadCiqual, ciqualStatus, searchLocal, nutrientsOf, totals, gauge } from '../logic/food.js?v=380';
import { addDays, relativeDayLabel, formatLong } from '../logic/dates.js?v=380';
import { foodThumb, hydrateFoodPhotos } from '../components/food-photo.js?v=380';
import { resizePhoto } from '../core/image.js?v=380';
import { renderWaterCard } from '../components/water.js?v=380';

let sub = 'journal';
let day = null;

export function render(view) {
  day = day && day <= today() ? day : today();
  const paint = () => {
    view.innerHTML = `
      <header class="page-head"><div><div class="eyebrow">Alimentation & hydratation</div><h1 class="page-title">Nutrition</h1></div></header>
      <div class="segmented full" style="margin:0 0 14px" role="tablist">
        <button type="button" data-sub="journal" aria-pressed="${sub === 'journal'}">${icon('nutrition', 16)} Journal</button>
        <button type="button" data-sub="besoins" aria-pressed="${sub === 'besoins'}">${icon('target', 16)} Besoins</button>
      </div>
      <div data-body></div>`;
    view.querySelectorAll('[data-sub]').forEach((b) => b.addEventListener('click', () => { sub = b.dataset.sub; paint(); }));
    const body = view.querySelector('[data-body]');
    if (sub === 'journal') paintJournal(body); else paintNeeds(body);
  };
  paint();
  return subscribe((w) => { if (w === 'profile' || w === 'food') paint(); });
}

/* ------------------------------ JOURNAL ------------------------------ */
async function loadDay(d) {
  if (state.foodDay === d) return;
  state.foodLogs = await api.fetchFoodLogs(d);
  state.foodDay = d;
}

const MEAL_EMOJI = { petit_dejeuner: '☕', dejeuner: '🍽️', collation: '🍎', diner: '🍲' };
const MACRO_COLORS = { protein: '#5aa9ff', carbs: '#ffc94a', fat: '#ff6fa8' };
const openMeals = new Set();

/** Anneau de progression : un tour = l'objectif ; au-delà, l'anneau passe au rouge et repart pour l'excédent */
function ringSVG(consumed, goal, { r, w, color }) {
  const c = 2 * Math.PI * r;
  const ratio = goal ? consumed / goal : 0;
  const first = Math.min(1, ratio), extra = Math.max(0, Math.min(1, ratio - 1));
  const over = ratio > 1;
  return `<svg class="ring" viewBox="${-r - w} ${-r - w} ${2 * (r + w)} ${2 * (r + w)}" aria-hidden="true">
    <circle r="${r}" class="ring-track" stroke-width="${w}"/>
    <circle r="${r}" class="ring-fill" stroke="${over ? 'var(--danger, #ff4d5e)' : color}" stroke-width="${w}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - first)}" transform="rotate(-90)" style="--c:${c}"/>
    ${extra ? `<circle r="${r}" class="ring-fill ring-extra" stroke="#ff9aa5" stroke-width="${w}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - extra)}" transform="rotate(-90)" style="--c:${c}"/>` : ''}
  </svg>`;
}

const fmtN = (v, unit) => Number(v).toLocaleString('fr-FR', { maximumFractionDigits: unit === 'kcal' ? 0 : 1 });

function kcalRing(consumed, goal) {
  const g = gauge(consumed, goal);
  return `<div class="gauge kcal-ring ${g.over ? 'over' : ''}" data-gauge="kcal" role="meter" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${consumed}" aria-label="Calories">
    ${ringSVG(consumed, goal, { r: 62, w: 13, color: 'var(--accent)' })}
    <div class="ring-center">
      <b class="ring-big" data-consumed>${fmtN(consumed, 'kcal')}</b>
      <span class="ring-goal">/ ${fmtN(goal, 'kcal')} kcal</span>
      ${g.over ? `<span class="ring-left over">Dépassé de ${fmtN(-g.remaining, 'kcal')}</span><span class="sr-only">Objectif dépassé</span>` : `<span class="ring-left" data-remaining>${fmtN(g.remaining, 'kcal')} restantes</span>`}
    </div>
  </div>`;
}

function macroRing(label, consumed, goal, key) {
  const g = gauge(consumed, goal);
  return `<div class="gauge macro-ring ${g.over ? 'over' : ''}" data-gauge="${key}" role="meter" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${consumed}" aria-label="${label}">
    ${ringSVG(consumed, goal, { r: 17, w: 5.5, color: MACRO_COLORS[key] })}
    <div><div class="mr-label">${label}</div><div class="mr-val"><b data-consumed>${fmtN(consumed, 'g')}</b> / ${fmtN(goal, 'g')} g</div>
    ${g.over ? `<div class="mr-sub over">+${fmtN(-g.remaining, 'g')} g</div>` : ''}</div>
  </div>`;
}

function paintJournal(body) {
  const t = today();
  const needs = computeNeeds(state.profile, t);
  body.innerHTML = `
    <div class="card" style="margin-bottom:14px">
      <div class="card-head">
        <h2 class="card-title">${icon('flame', 18)} Bilan du jour</h2>
        <div class="day-nav">
          <button class="icon-btn" data-day="-1" aria-label="Jour précédent">${icon('left', 18)}</button>
          <button class="day-label link-btn" data-day="0" style="color:var(--text)" title="${esc(formatLong(day))}">${esc(relativeDayLabel(day, t))}</button>
          <button class="icon-btn" data-day="1" aria-label="Jour suivant" ${day >= t ? 'disabled' : ''}>${icon('right', 18)}</button>
        </div>
      </div>
      <div data-gauges><div class="skeleton" style="height:160px"></div></div>
    </div>
    <div class="home-layout">
      <div class="meal-grid" data-meals></div>
      <section data-water></section>
    </div>`;
  body.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => {
    const d = Number(b.dataset.day);
    day = d === 0 ? t : addDays(day, d);
    if (day > t) day = t;
    paintJournal(body);
  }));
  const water = body.querySelector('[data-water]');
  if (day === t) renderWaterCard(water);
  else water.innerHTML = `<div class="card"><div class="inline-empty">${icon('drop', 15)}<span>Le suivi de l’eau se fait pour la journée en cours.</span></div></div>`;

  loadDay(day).then(() => {
    if (!body.isConnected) return;
    const tot = totals(state.foodLogs);
    const g = body.querySelector('[data-gauges]');
    g.innerHTML = needs.missing
      ? `<div class="inline-empty">${icon('info', 15)}<span>Complétez votre profil (${esc(needs.missing.join(', '))}) pour afficher vos objectifs. <a href="#/parametres">Paramètres</a></span></div>
         <div class="mini-stats" style="margin-top:12px"><div class="mini-stat"><div class="ms-v">${tot.kcal}</div><div class="ms-l">kcal consommées</div></div><div class="mini-stat"><div class="ms-v">${tot.protein} g</div><div class="ms-l">protéines</div></div></div>`
      : `<div class="rings">
          ${kcalRing(tot.kcal, needs.kcal)}
          <div class="macro-rings">
            ${macroRing('Protéines', tot.protein, needs.protein, 'protein')}
            ${macroRing('Glucides', tot.carbs, needs.carbs, 'carbs')}
            ${macroRing('Lipides', tot.fat, needs.fat, 'fat')}
          </div>
        </div>`;
    paintMeals(body.querySelector('[data-meals]'), body);
  }).catch((e) => {
    body.querySelector('[data-gauges]').innerHTML = `<div class="inline-empty">${icon('x', 15)}<span>${esc(errorMessage(e))}</span></div>`;
  });
}

function paintMeals(host, body) {
  host.innerHTML = MEALS.map((m) => {
    const items = state.foodLogs.filter((f) => f.meal === m.id);
    if (!items.length) {
      return `<button type="button" class="meal-tile empty" data-meal="${m.id}" data-add-food="${m.id}">
        <span class="mt-emo" aria-hidden="true">${MEAL_EMOJI[m.id]}</span><span class="mt-add">${icon('plus', 15)} ${esc(m.label)}</span></button>`;
    }
    const tot = totals(items);
    const open = openMeals.has(m.id);
    return `
      <div class="meal-tile ${open ? 'open' : ''}" data-meal="${m.id}">
        <button type="button" class="mt-head" data-toggle-meal="${m.id}" aria-expanded="${open}">
          <span class="mt-emo" aria-hidden="true">${MEAL_EMOJI[m.id]}</span>
          <span class="mt-text"><span class="mt-title">${esc(m.label)}</span>
          <span class="mt-sub">${tot.kcal} kcal · ${items.length} aliment${items.length > 1 ? 's' : ''}</span></span>
          ${open ? `<span class="mt-macros">P ${tot.protein} · G ${tot.carbs} · L ${tot.fat}</span>` : ''}
          <span class="mt-chev" aria-hidden="true">${icon(open ? 'up' : 'down', 16)}</span>
        </button>
        ${open ? `<ul class="food-list">${items.map((f) => {
          const n = nutrientsOf(f);
          return `<li class="food-item" data-food="${f.id}" tabindex="0" role="button" aria-label="Modifier ${esc(f.name)}">
            ${foodThumb(f, 'fi-emo')}
            <div class="food-main"><div class="food-name">${esc(f.name)}${f.brand ? ` <span class="muted">· ${esc(f.brand)}</span>` : ''}</div>
              <div class="food-meta">${Number(f.quantity).toLocaleString('fr-FR')} ${esc(UNITS[f.unit])}${f.unit === 'unite' ? ` (${Number(f.unit_grams).toLocaleString('fr-FR')} g/u)` : ''} · P ${n.protein} · G ${n.carbs} · L ${n.fat}</div></div>
            <b class="food-kcal">${n.kcal}<small> kcal</small></b>
          </li>`;
        }).join('')}</ul>
        <button class="btn btn-ghost btn-sm" data-add-food="${m.id}">${icon('plus', 15)} Ajouter un aliment</button>` : ''}
      </div>`;
  }).join('');
  hydrateFoodPhotos(host);
  host.querySelectorAll('[data-toggle-meal]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.toggleMeal;
    if (openMeals.has(id)) openMeals.delete(id); else openMeals.add(id);
    paintMeals(host, body);
  }));
  host.querySelectorAll('[data-add-food]').forEach((b) => b.addEventListener('click', () => addFoodFlow(b.dataset.addFood, body)));
  host.querySelectorAll('[data-food]').forEach((li) => {
    const open = () => editEntry(state.foodLogs.find((f) => f.id === li.dataset.food), body);
    li.addEventListener('click', open);
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
  });
}

/* ----------------------- RECHERCHE / AJOUT D'ALIMENT ----------------------- */
function foodRowHTML(f, i) {
  return `<li class="food-card" data-pick="${i}" role="button" tabindex="0">
    <div class="fc-illus">${foodThumb(f)}${f.source === 'custom' && state.customFoods.some((x) => x.id === f.id) ? `<button type="button" class="fc-photo-btn" data-cf-photo="${esc(f.id)}" aria-label="Photo de ${esc(f.name)}">${icon('camera', 15)}</button>` : ''}</div>
    <div class="fc-name">${esc(f.name)}</div>
    <div class="fc-kcal"><b>${Math.round(f.kcal_100)}</b> kcal <span class="faint">/ 100 g</span></div>
    <div class="fc-macros">P ${f.protein_100} · G ${f.carbs_100} · L ${f.fat_100}</div>
    <div class="fc-src">${f.source === 'ciqual' ? `<span class="src-tag">CIQUAL</span> ` : f.source === 'custom' ? '<span class="src-tag">Perso</span> ' : ''}${f.brand ? esc(f.brand) : ''}</div>
  </li>`;
}

function recentFoods() {
  const seen = new Set(); const out = [];
  for (const f of state.recentFoods || []) {
    const k = `${f.source}:${f.source_id || f.name}`;
    if (seen.has(k)) continue; seen.add(k); out.push(f);
    if (out.length >= 15) break;
  }
  return out;
}

async function addFoodFlow(meal, body) {
  if (!state.recentFoods) { try { state.recentFoods = await api.fetchRecentFoods(); } catch { state.recentFoods = []; } }
  let mode = 'search';
  let results = [];
  let ctrl = null;
  const picked = await openModal({
    title: 'Ajouter un aliment', full: true,
    body: `
      <div class="segmented full" data-modes>
        <button type="button" data-mode="search" aria-pressed="true">${icon('search', 15)} Rechercher</button>
        <button type="button" data-mode="mine" aria-pressed="false">${icon('star', 15)} Mes aliments</button>
        <button type="button" data-mode="new" aria-pressed="false">${icon('plus', 15)} Créer</button>
      </div>
      <div data-pane></div>`,
    actions: [{ label: 'Fermer', value: null }],
    onMount: (form, close) => {
      const pane = form.querySelector('[data-pane]');
      const list = (items, empty) => {
        results = items;
        return items.length ? `<ul class="food-grid">${items.map(foodRowHTML).join('')}</ul>` : `<div class="empty"><p>${empty}</p></div>`;
      };
      const bindPick = () => {
        hydrateFoodPhotos(pane);
        pane.querySelectorAll('[data-cf-photo]').forEach((b) => b.addEventListener('click', async (e) => {
          e.stopPropagation();
          if (await customPhotoDialog(b.dataset.cfPhoto)) paintPane();
        }));
        pane.querySelectorAll('[data-pick]').forEach((li) => {
          li.addEventListener('click', () => close(results[Number(li.dataset.pick)]));
          li.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === li) close(results[Number(li.dataset.pick)]); });
        });
      };
      const paintPane = () => {
        form.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
        if (mode === 'search') {
          pane.innerHTML = `
            <label class="search-field">${icon('search', 18)}<input type="search" data-q placeholder="Poulet, riz cuit, skyr, marque…" autocomplete="off" enterkeyhint="search"></label>
            <p class="muted small" style="margin:8px 2px 0" data-ciqual-status>Chargement de la base d’aliments…</p>
            <div data-res class="ex-results">${list(recentFoods(), 'Tapez au moins 3 lettres pour rechercher.')}</div>`;
          if (recentFoods().length) pane.querySelector('[data-res]').insertAdjacentHTML('afterbegin', '<div class="section-title" style="margin:12px 2px 6px">Récemment utilisés</div>');
          bindPick();
          loadCiqual().then(() => {
            const st = ciqualStatus();
            const el = pane.querySelector('[data-ciqual-status]');
            if (!el) return;
            el.innerHTML = st.ok
              ? `${st.count.toLocaleString('fr-FR')} aliments CIQUAL (Anses 2025) + produits de marque Open Food Facts. Valeurs pour 100 g.`
              : `<span style="color:var(--danger)">Base d’aliments non chargée${st.error ? ` (${esc(st.error)})` : ''}.</span> Vérifiez la connexion puis rouvrez cette fenêtre. Les produits de marque restent disponibles.`;
          });
          const q = pane.querySelector('[data-q]');
          let timer;
          q.addEventListener('input', () => {
            clearTimeout(timer);
            const v = q.value.trim();
            if (v.length < 2) return;
            showLocal(v);                                   // instantané : aliments CIQUAL + perso
            if (v.length >= 3) timer = setTimeout(() => runSearch(v), 900); // puis les marques
          });
          q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); if (q.value.trim().length >= 2) runSearch(q.value.trim()); } });
        } else if (mode === 'mine') {
          const mine = state.customFoods.map((f) => ({ ...f, source: 'custom', source_id: f.id }));
          pane.innerHTML = `<div class="ex-results" style="margin-top:10px">${list(mine, 'Aucun aliment personnalisé. Créez-en un avec l’onglet « Créer ».')}</div>`;
          bindPick();
        } else {
          pane.innerHTML = customFoodForm();
          bindCustomForm(pane, (food) => close(food));
        }
      };
      const localFor = async (v) => [
        ...searchLocal(state.customFoods.map((f) => ({ ...f, source: 'custom', source_id: f.id })), v, 10),
        ...searchLocal(await loadCiqual(), v, 25),
      ];
      const showLocal = async (v) => {
        const res = pane.querySelector('[data-res]');
        if (!res) return;
        const loc = await localFor(v);
        if (pane.querySelector('[data-q]')?.value.trim() !== v) return;
        res.innerHTML = list(loc, 'Aucun aliment de base trouvé — recherche dans les marques…');
        if (v.length >= 3) res.insertAdjacentHTML('beforeend', '<p class="muted small center" data-off-wait><span class="spinner" style="display:inline-block;vertical-align:-3px"></span> Recherche des produits de marque…</p>');
        bindPick();
      };
      const runSearch = async (v) => {
        const res = pane.querySelector('[data-res]');
        if (!res) return;
        ctrl?.abort(); ctrl = new AbortController();
        const loc = await localFor(v);
        let off = [];
        let err = null;
        try { off = await searchOFF(v, { signal: ctrl.signal }); } catch (e) { if (e.name === 'AbortError') return; err = e; }
        if (!res.isConnected) return;
        if (pane.querySelector('[data-q]')?.value.trim() !== v) return;
        res.innerHTML = list([...loc, ...off], err ? esc(errorMessage(err)) : 'Aucun résultat. Essayez un autre mot, ou créez l’aliment.');
        if (err && loc.length) res.insertAdjacentHTML('beforeend', `<p class="muted small">Marques indisponibles : ${esc(errorMessage(err))}</p>`);
        bindPick();
      };
      form.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; paintPane(); }));
      paintPane();
    },
  });
  if (!picked) return;
  const entry = await quantityDialog(picked, { meal });
  if (!entry) return;
  try {
    const row = await api.addFoodLog({ ...entry, day });
    state.foodLogs = [...state.foodLogs, row];
    openMeals.add(row.meal);
    state.recentFoods = [row, ...(state.recentFoods || [])];
    emit('food');
    toast(`${row.name} ajouté`, 'success', 1800);
  } catch (e) { toast(errorMessage(e), 'error'); }
}

function customFoodForm() {
  const n = (name, label, req = false) => `<label class="field"><span>${label}${req ? '' : ' <span class="field-hint">facultatif</span>'}</span><input name="${name}" type="number" inputmode="decimal" min="0" step="0.1"></label>`;
  return `
    <div class="form-grid" style="margin-top:12px">
      <div class="cf-photo-row">
        <label class="cf-photo" data-cf-photo-pick>
          <input type="file" accept="image/*" data-cf-file hidden>
          <span class="cf-photo-prev" data-cf-prev>${icon('camera', 22)}</span>
        </label>
        <div class="muted small">Photo <span class="field-hint">facultatif</span><br>Prends l’aliment en photo ou choisis une image de ta galerie.</div>
      </div>
      <label class="field"><span>Nom</span><input name="cf_name" maxlength="120" placeholder="Ex. Galette maison" autocomplete="off"></label>
      <label class="field"><span>Marque <span class="field-hint">facultatif</span></span><input name="cf_brand" maxlength="80"></label>
      <p class="muted small" style="margin:0">Valeurs pour 100 g (voir l’étiquette) :</p>
      <div class="form-grid cols-2">${n('cf_kcal', 'Calories (kcal)', true)}${n('cf_p', 'Protéines (g)', true)}${n('cf_c', 'Glucides (g)', true)}${n('cf_f', 'Lipides (g)', true)}${n('cf_fi', 'Fibres (g)')}${n('cf_ug', 'Poids d’une unité (g)')}</div>
      <div class="form-msg error" data-cf-err hidden></div>
      <button type="button" class="btn btn-primary" data-cf-save>${icon('check', 16)} Créer et utiliser</button>
    </div>`;
}

function bindCustomForm(pane, done) {
  let photo = null;
  const file = pane.querySelector('[data-cf-file]');
  file.addEventListener('change', async () => {
    const f = file.files?.[0]; if (!f) return;
    const err = pane.querySelector('[data-cf-err]');
    try {
      photo = await resizePhoto(f, { max: 600, maxChars: 190000 });
      pane.querySelector('[data-cf-prev]').innerHTML = `<img src="${photo}" alt="Photo de l’aliment">`;
      err.hidden = true;
    } catch (e) { err.textContent = errorMessage(e); err.hidden = false; }
  });
  pane.querySelector('[data-cf-save]').addEventListener('click', async () => {
    const v = (n) => { const x = pane.querySelector(`[name=${n}]`).value.trim().replace(',', '.'); return x === '' ? null : Number(x); };
    const err = pane.querySelector('[data-cf-err]');
    const name = pane.querySelector('[name=cf_name]').value.trim();
    const row = { name, brand: pane.querySelector('[name=cf_brand]').value.trim() || null, kcal_100: v('cf_kcal'), protein_100: v('cf_p') ?? 0, carbs_100: v('cf_c') ?? 0, fat_100: v('cf_f') ?? 0, fiber_100: v('cf_fi'), unit_grams: v('cf_ug'), unit_label: v('cf_ug') ? 'unité' : null, image_data: photo };
    const bad = !name ? 'Donnez un nom à l’aliment.' : row.kcal_100 === null || row.kcal_100 > 900 ? 'Calories pour 100 g : entre 0 et 900.'
      : [row.protein_100, row.carbs_100, row.fat_100].some((x) => x < 0 || x > 100) ? 'Les macros pour 100 g doivent être entre 0 et 100.' : null;
    if (bad) { err.textContent = bad; err.hidden = false; return; }
    try {
      const saved = await api.createCustomFood(row);
      state.customFoods = [...state.customFoods, saved].sort((a, b) => a.name.localeCompare(b.name));
      done({ ...saved, source: 'custom', source_id: saved.id });
    } catch (e) { err.textContent = errorMessage(e); err.hidden = false; }
  });
}

/** Ajouter, changer ou retirer la photo d'un aliment perso. Renvoie true si modifié. */
async function customPhotoDialog(id) {
  const cf = state.customFoods.find((x) => x.id === id);
  if (!cf) return false;
  let photo = cf.image_data || null;
  const res = await openModal({
    title: `Photo · ${cf.name}`,
    body: `<label class="cf-photo big" data-cf-photo-pick>
        <input type="file" accept="image/*" data-cf-file hidden>
        <span class="cf-photo-prev" data-cf-prev>${photo ? `<img src="${photo}" alt="">` : icon('camera', 30)}</span>
      </label>
      <p class="muted small center" style="margin:8px 0 0">Touche le cadre pour prendre ou choisir une photo.</p>
      <div class="form-msg error" data-cf-err hidden></div>`,
    actions: [
      ...(cf.image_data ? [{ label: 'Retirer la photo', kind: 'btn-danger-ghost', value: 'remove' }] : [{ label: 'Annuler', value: null }]),
      { label: 'Enregistrer', kind: 'btn-primary', submit: true, handler: () => (photo && photo !== cf.image_data ? 'save' : null) },
    ],
    onMount: (form) => {
      const file = form.querySelector('[data-cf-file]');
      file.addEventListener('change', async () => {
        const f = file.files?.[0]; if (!f) return;
        const err = form.querySelector('[data-cf-err]');
        try {
          photo = await resizePhoto(f, { max: 600, maxChars: 190000 });
          form.querySelector('[data-cf-prev]').innerHTML = `<img src="${photo}" alt="">`;
          err.hidden = true;
        } catch (e) { err.textContent = errorMessage(e); err.hidden = false; }
      });
    },
  });
  if (res !== 'save' && res !== 'remove') return false;
  try {
    const saved = await api.updateCustomFood(id, { image_data: res === 'remove' ? null : photo });
    state.customFoods = state.customFoods.map((x) => (x.id === id ? { ...x, ...saved } : x));
    toast(res === 'remove' ? 'Photo retirée' : 'Photo enregistrée', 'success', 1800);
    return true;
  } catch (e) { toast(errorMessage(e), 'error'); return false; }
}

/** Quantité + repas ; renvoie la ligne à enregistrer (ou null) */
function quantityDialog(food, { meal, entry = null } = {}) {
  const unitG = entry?.unit_grams ?? food.unit_grams ?? null;
  const preview = (q, u, ug) => {
    const n = nutrientsOf({ ...food, quantity: q, unit: u, unit_grams: ug });
    return `<div class="preview-macros"><b>${n.kcal} kcal</b><span>P ${n.protein} g</span><span>G ${n.carbs} g</span><span>L ${n.fat} g</span>${n.fiber !== null ? `<span>Fibres ${n.fiber} g</span>` : ''}</div>`;
  };
  return openModal({
    title: food.name,
    body: `
      <div class="qd-photo">${foodThumb(food, 'big')}</div>
      ${food.brand ? `<p class="muted small" style="margin:0">${esc(food.brand)}</p>` : ''}
      <p class="muted small" style="margin:0">Pour 100 g : ${Math.round(food.kcal_100)} kcal · P ${food.protein_100} · G ${food.carbs_100} · L ${food.fat_100}</p>
      <div class="form-grid cols-2">
        <label class="field"><span>Quantité</span><input name="q" type="number" inputmode="decimal" min="0.1" step="0.1" value="${entry?.quantity ?? (unitG ? 1 : 100)}"></label>
        <label class="field"><span>Unité</span><select name="u">${Object.entries(UNITS).map(([k, v]) => `<option value="${k}" ${(entry?.unit ?? (unitG ? 'unite' : 'g')) === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      </div>
      <label class="field" data-ug-field><span>Poids d’une unité (g)${food.unit_label ? ` <span class="field-hint">${esc(food.unit_label)}</span>` : ''}</span><input name="ug" type="number" inputmode="decimal" min="0.1" step="0.1" value="${unitG ?? ''}"></label>
      <label class="field"><span>Repas</span><select name="meal">${MEALS.map((m) => `<option value="${m.id}" ${(entry?.meal ?? meal) === m.id ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>
      <div data-preview></div>
      <div class="form-msg error" data-err hidden></div>`,
    actions: [
      ...(entry ? [{ label: 'Supprimer', kind: 'btn-danger-ghost', value: 'delete' }] : [{ label: 'Annuler', value: null }]),
      { label: entry ? 'Enregistrer' : 'Ajouter au journal', kind: 'btn-primary', submit: true, handler: (f) => {
        const q = Number(f.q.value.replace(',', '.')); const u = f.u.value; const ug = f.ug.value ? Number(f.ug.value.replace(',', '.')) : null;
        const err = f.querySelector('[data-err]');
        if (!(q > 0 && q <= 10000)) { err.textContent = 'Quantité invalide.'; err.hidden = false; return false; }
        if (u === 'unite' && !(ug > 0)) { err.textContent = 'Indiquez le poids d’une unité en grammes.'; err.hidden = false; return false; }
        return {
          meal: f.meal.value, source: food.source, source_id: food.source_id ?? null, name: food.name, brand: food.brand ?? null,
          quantity: q, unit: u, unit_grams: u === 'unite' ? ug : (ug || null),
          kcal_100: food.kcal_100, protein_100: food.protein_100, carbs_100: food.carbs_100, fat_100: food.fat_100, fiber_100: food.fiber_100 ?? null,
          image_url: food.image_url ?? (food.source === 'off' && /^https:\/\//.test(food.image || '') ? food.image.slice(0, 500) : null),
        };
      } },
    ],
    onMount: (f) => {
      const sync = () => {
        f.querySelector('[data-ug-field]').hidden = f.u.value !== 'unite';
        const q = Number(f.q.value.replace(',', '.')) || 0;
        const ug = Number(String(f.ug.value).replace(',', '.')) || 0;
        f.querySelector('[data-preview]').innerHTML = preview(q, f.u.value, ug);
      };
      ['input', 'change'].forEach((ev) => f.addEventListener(ev, sync));
      hydrateFoodPhotos(f);
      sync();
    },
  });
}

async function editEntry(entry, body) {
  const res = await quantityDialog(entry, { entry });
  if (!res) return;
  try {
    if (res === 'delete') {
      await api.deleteFoodLog(entry.id);
      state.foodLogs = state.foodLogs.filter((f) => f.id !== entry.id);
      toast('Aliment supprimé', 'success', 1800);
    } else {
      const row = await api.updateFoodLog(entry.id, { meal: res.meal, quantity: res.quantity, unit: res.unit, unit_grams: res.unit_grams });
      state.foodLogs = state.foodLogs.map((f) => (f.id === entry.id ? row : f));
      openMeals.add(row.meal);
    }
    emit('food');
  } catch (e) { toast(errorMessage(e), 'error'); }
}

/* ------------------------------ BESOINS ------------------------------ */
function macroBar(label, grams, kcalPerG, total, cls) {
  const kcal = Math.round(grams * kcalPerG);
  const pct = total ? Math.round((kcal / total) * 100) : 0;
  return `<div class="macro"><div class="macro-top"><span>${label}</span><b>${grams} g</b></div>
    <div class="bar thin ${cls}"><i style="width:${pct}%"></i></div><div class="macro-sub">${kcal.toLocaleString('fr-FR')} kcal · ${pct} %</div></div>`;
}

function paintNeeds(body) {
  const goalKey = state.profile?.nutrition_goal || 'maintien';
  const n = computeNeeds(state.profile, today(), goalKey);
  body.innerHTML = `
    <div class="home-layout"><section>
    <div class="card" data-needs-card>
      <div class="card-head"><h2 class="card-title">${icon('flame', 18)} Besoins journaliers</h2></div>
      <div class="segmented full" data-goals role="group" aria-label="Objectif">
        ${Object.entries(NUTRITION_GOALS).map(([k, g]) => `<button type="button" data-goal="${k}" aria-pressed="${k === goalKey}">${g.label}</button>`).join('')}
      </div>
      ${n.missing ? `
        <div class="empty"><div class="empty-ic">${icon('user', 22)}</div><strong>Profil incomplet</strong>
          <p>Renseignez : ${esc(n.missing.join(', '))}.</p><a class="btn btn-primary" href="#/parametres">Compléter mon profil</a></div>`
      : `
        <div class="kcal-big"><span data-kcal>${n.kcal.toLocaleString('fr-FR')}</span><small>kcal / jour${n.override ? ' · objectif manuel' : ''}</small></div>
        <div class="muted small center">${esc(NUTRITION_GOALS[goalKey].note)} · maintien ${n.tdee.toLocaleString('fr-FR')} kcal${n.override ? ` · calcul : ${n.computed.toLocaleString('fr-FR')} kcal` : ''}</div>
        ${n.minor ? `<div class="notice warn" style="margin-top:12px">${icon('info', 18)}<span><b>Moins de 18 ans :</b> pendant la croissance, un déficit calorique peut freiner le développement, la récupération et la performance. ${NUTRITION_GOALS[goalKey].kcalFactor < 1 ? 'Le déficit est donc limité à 10 % et jamais sous un seuil minimal. Avance progressivement, garde des repas complets et parles-en à un adulte ou à un professionnel de santé.' : 'Les besoins affichés couvrent la croissance et l’entraînement.'}</span></div>` : ''}
        <div class="macros">
          ${macroBar('Protéines', n.protein, 4, n.kcal, 'm-p')}
          ${macroBar('Glucides', n.carbs, 4, n.kcal, 'm-c')}
          ${macroBar('Lipides', n.fat, 9, n.kcal, 'm-f')}
        </div>
        <div class="mini-stats" style="margin:14px 0 0">
          <div class="mini-stat"><div class="ms-v">${n.fiber} g</div><div class="ms-l">fibres</div></div>
          <div class="mini-stat"><div class="ms-v">${fmtLiters(n.waterMl)}</div><div class="ms-l">eau conseillée (35 ml/kg)</div></div>
        </div>
        <div class="override">
          <label class="field"><span>Objectif calorique manuel <span class="field-hint">laisser vide = calcul automatique</span></span>
            <input name="override" type="number" inputmode="numeric" min="800" max="6000" step="10" value="${n.override ?? ''}" placeholder="${n.computed}"></label>
          <button class="btn btn-ghost btn-sm" data-save-override>Enregistrer</button>
        </div>
        <details class="ex-howto" style="margin-top:14px"><summary>Comment c’est calculé</summary>
          <p class="muted small">Métabolisme de base (Mifflin-St Jeor) : <b>${n.bmr.toLocaleString('fr-FR')} kcal</b> pour ${state.profile.weight_kg} kg, ${state.profile.height_cm} cm, ${n.age} ans.
          Coefficient d’activité <b>${String(n.factor).replace('.', ',')}</b> (${esc(n.palLabel)}) : activité de la journée hors sport + ${n.perWeek} séance${n.perWeek > 1 ? 's' : ''} par semaine, sans surestimer la dépense des séances.
          Maintien = ${n.bmr.toLocaleString('fr-FR')} × ${String(n.factor).replace('.', ',')} = ${n.tdee.toLocaleString('fr-FR')} kcal.
          Protéines ${String(NUTRITION_GOALS[goalKey].proteinPerKg).replace('.', ',')} g/kg, lipides 0,9 g/kg (au moins 20 % des calories), glucides = le reste, fibres 14 g pour 1 000 kcal.
          Ce sont des estimations de départ : ajustez selon l’évolution de votre poids sur 2 à 3 semaines.</p></details>`}
    </div></section></div>`;
  body.querySelectorAll('[data-goal]').forEach((b) => b.addEventListener('click', async () => {
    if (b.dataset.goal === goalKey) return;
    try { state.profile = await api.updateProfile({ nutrition_goal: b.dataset.goal }); emit('profile'); } catch (e) { toast(errorMessage(e), 'error'); }
  }));
  body.querySelector('[data-save-override]')?.addEventListener('click', async () => {
    const input = body.querySelector('[name=override]');
    const v = input.value.trim() ? Math.round(Number(input.value)) : null;
    if (v !== null && !(v >= 800 && v <= 6000)) { input.classList.add('invalid'); toast('Objectif entre 800 et 6 000 kcal.', 'error'); return; }
    try { state.profile = await api.updateProfile({ calorie_target_override: v }); emit('profile'); toast(v ? 'Objectif manuel enregistré' : 'Retour au calcul automatique', 'success'); } catch (e) { toast(errorMessage(e), 'error'); }
  });
}
