// Sélecteur d'exercices (recherche + filtres sport / muscle) et fiche exercice.
import { icon } from '../core/icons.js';
import { esc, openModal } from '../core/dom.js';
import { loadLibrary, filterExercises, SPORTS, MUSCLES, imageUrl } from '../logic/exercises.js';

const LIMIT = 60;

export function filtersHTML(f) {
  return `
    <div class="ex-filters">
      <label class="search-field">${icon('search', 18)}
        <input type="search" data-q placeholder="Rechercher un exercice, une machine…" value="${esc(f.query)}" autocomplete="off" enterkeyhint="search"></label>
      <div class="chips-scroll" role="group" aria-label="Sport">
        <button type="button" class="chip ${!f.sport ? 'on' : ''}" data-sport="">Tous</button>
        ${SPORTS.map((s) => `<button type="button" class="chip ${f.sport === s.id ? 'on' : ''}" data-sport="${s.id}">${s.label}</button>`).join('')}
      </div>
      <div class="ex-filter-row">
        <select data-muscle aria-label="Muscle">
          <option value="">Tous les muscles</option>
          ${Object.entries(MUSCLES).map(([k, v]) => `<option value="${k}" ${f.muscle === k ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
        <label class="check-inline"><input type="checkbox" data-en ${f.includeEnglish ? 'checked' : ''}> Base complète (noms anglais)</label>
      </div>
    </div>`;
}

export function exRowHTML(e, { selectable = false, selected = false } = {}) {
  const img = imageUrl(e);
  return `
    <li class="ex-row ${selected ? 'selected' : ''}" data-ex="${esc(e.id)}">
      <div class="ex-thumb">${img ? `<img src="${img}" alt="" loading="lazy" onerror="this.remove()">` : icon(e.sport === 'musculation' ? 'dumbbell' : e.sport === 'hyrox' ? 'bolt' : 'target', 20)}</div>
      <div class="ex-info">
        <div class="ex-name">${esc(e.name)}</div>
        <div class="ex-meta">${esc((e.muscles || []).map((m) => MUSCLES[m] || m).join(', '))}${e.equipment ? ` · ${esc(e.equipment)}` : ''}</div>
      </div>
      ${selectable ? `<span class="ex-select" aria-hidden="true">${icon(selected ? 'check' : 'plus', 18)}</span>` : `<span class="ex-go">${icon('right', 18)}</span>`}
    </li>`;
}

/** Branche la recherche / les filtres sur un conteneur. onChange(résultats) */
export function bindFilters(root, f, onChange) {
  const run = () => onChange(filterExercises(f.list, f));
  root.querySelector('[data-q]').addEventListener('input', (e) => { f.query = e.target.value; run(); });
  root.querySelectorAll('[data-sport]').forEach((b) => b.addEventListener('click', () => {
    f.sport = b.dataset.sport;
    root.querySelectorAll('[data-sport]').forEach((x) => x.classList.toggle('on', x === b));
    run();
  }));
  root.querySelector('[data-muscle]').addEventListener('change', (e) => { f.muscle = e.target.value; run(); });
  root.querySelector('[data-en]').addEventListener('change', (e) => { f.includeEnglish = e.target.checked; run(); });
  run();
}

export function resultsHTML(results, opts = {}) {
  if (!results.length) return `<div class="empty"><div class="empty-ic">${icon('search', 22)}</div><strong>Aucun exercice trouvé</strong><p>Essayez un autre mot ou retirez un filtre.</p></div>`;
  return `<ul class="ex-list">${results.slice(0, LIMIT).map((e) => exRowHTML(e, { selectable: opts.selectable, selected: opts.selected?.has(e.id) })).join('')}</ul>
    ${results.length > LIMIT ? `<p class="muted small center">${results.length - LIMIT} autres résultats : affinez la recherche.</p>` : `<p class="muted small center">${results.length} exercice${results.length > 1 ? 's' : ''}</p>`}`;
}

/** Ouvre le sélecteur. Renvoie la liste des exercices choisis (ou null). */
export async function pickExercises({ title = 'Ajouter des exercices', multi = true } = {}) {
  const list = await loadLibrary();
  const f = { list, query: '', sport: '', muscle: '', includeEnglish: false };
  const selected = new Map();
  return openModal({
    title, wide: true,
    body: `${filtersHTML(f)}<div data-results class="ex-results"></div>`,
    actions: [
      { label: 'Annuler', value: null },
      { label: 'Ajouter', kind: 'btn-primary', submit: true, handler: () => (selected.size ? [...selected.values()] : false) },
    ],
    onMount: (form, close) => {
      const box = form.querySelector('[data-results]');
      const submit = form.querySelector('button[type=submit]');
      const sync = () => { submit.textContent = selected.size ? `Ajouter (${selected.size})` : 'Ajouter'; submit.disabled = !selected.size; };
      let current = [];
      const paint = (res) => {
        current = res;
        box.innerHTML = resultsHTML(res, { selectable: true, selected: new Set(selected.keys()) });
        box.querySelectorAll('[data-ex]').forEach((li) => li.addEventListener('click', () => {
          const e = current.find((x) => x.id === li.dataset.ex);
          if (!multi) { close([e]); return; }
          if (selected.has(e.id)) selected.delete(e.id); else selected.set(e.id, e);
          li.classList.toggle('selected', selected.has(e.id));
          li.querySelector('.ex-select').innerHTML = icon(selected.has(e.id) ? 'check' : 'plus', 18);
          sync();
        }));
      };
      bindFilters(form, f, paint);
      sync();
    },
  });
}

export function showExerciseDetail(e) {
  const imgs = (e.images || []).map((_, i) => imageUrl(e, i));
  return openModal({
    title: e.name, wide: true,
    body: `
      ${imgs.length ? `<div class="ex-gallery">${imgs.map((u) => `<img src="${u}" alt="${esc(e.name)}" loading="lazy" onerror="this.remove()">`).join('')}</div>` : ''}
      <div class="ex-tags">
        <span class="tag">${esc(SPORTS.find((s) => s.id === e.sport)?.label || e.sport)}</span>
        ${e.equipment ? `<span class="tag">${esc(e.equipment)}</span>` : ''}
        ${e.mechanic ? `<span class="tag">${e.mechanic === 'compound' ? 'Polyarticulaire' : 'Isolation'}</span>` : ''}
      </div>
      <div><div class="section-title" style="margin:4px 0 6px">Muscles principaux</div><p class="modal-text">${esc((e.muscles || []).map((m) => MUSCLES[m] || m).join(', ') || '—')}</p></div>
      ${(e.secondary || []).length ? `<div><div class="section-title" style="margin:4px 0 6px">Muscles secondaires</div><p class="modal-text">${esc(e.secondary.map((m) => MUSCLES[m] || m).join(', '))}</p></div>` : ''}
      ${(e.instructions || []).length ? `<details class="ex-howto"><summary>Instructions (en anglais)</summary><ol>${e.instructions.map((i) => `<li>${esc(i)}</li>`).join('')}</ol></details>` : ''}`,
    actions: [{ label: 'Fermer', value: null }],
  });
}
