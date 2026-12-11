// Sélecteur d'exercices (recherche + filtres sport / muscle) et fiche exercice.
import { icon } from '../core/icons.js?v=330';
import { esc, openModal, toast, errorMessage, confirmDialog } from '../core/dom.js?v=330';
import * as api from '../data/api.js?v=330';
import { state } from '../core/store.js?v=330';
import { loadLibrary, filterExercises, SPORTS, MUSCLES, imageUrl, hasCustomPhoto, setCustomPhotos } from '../logic/exercises.js?v=330';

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

/** Réduit une photo (≤ 900 px, JPEG) pour l'enregistrer dans le compte */
function resizePhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 900, r = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let q = 0.8, data = c.toDataURL('image/jpeg', q);
      while (data.length > 390000 && q > 0.35) { q -= 0.1; data = c.toDataURL('image/jpeg', q); }
      URL.revokeObjectURL(img.src);
      resolve(data);
    };
    img.onerror = () => reject(new Error('Image illisible'));
    img.src = URL.createObjectURL(file);
  });
}

export function showExerciseDetail(e) {
  const i0 = imageUrl(e, 0), i1 = imageUrl(e, 1);
  const own = hasCustomPhoto(e);
  return openModal({
    title: e.name, wide: true,
    body: `
      ${i0 ? `<div class="ex-gallery ${i1 ? '' : 'single'}">
        <figure><img src="${i0}" alt="${esc(e.name)} — ${i1 ? 'position de départ' : 'photo'}" loading="lazy" onerror="this.closest('figure').remove()"><figcaption>${own ? 'Ma photo' : 'Position de départ'}</figcaption></figure>
        ${i1 ? `<figure><img src="${i1}" alt="${esc(e.name)} — position finale" loading="lazy" onerror="this.closest('figure').remove()"><figcaption>Position finale</figcaption></figure>` : ''}
      </div>` : `<div class="notice">${icon('info', 18)}<span>Aucune illustration libre de droits n’existe pour cet exercice. Ajoutez votre propre photo pour le reconnaître facilement.</span></div>`}
      <div class="photo-actions">
        <label class="btn btn-ghost btn-sm">${icon('plus', 15)} ${own ? 'Remplacer ma photo' : 'Ajouter ma photo'}<input type="file" accept="image/*" data-photo hidden></label>
        ${own ? `<button type="button" class="btn btn-danger-ghost btn-sm" data-photo-del>${icon('trash', 15)} Retirer ma photo</button>` : ''}
      </div>
      <div class="ex-tags">
        <span class="tag">${esc(SPORTS.find((s) => s.id === e.sport)?.label || e.sport)}</span>
        ${e.equipment ? `<span class="tag">${esc(e.equipment)}</span>` : ''}
        ${e.mechanic ? `<span class="tag">${e.mechanic === 'compound' ? 'Polyarticulaire' : 'Isolation'}</span>` : ''}
      </div>
      <div><div class="section-title" style="margin:4px 0 6px">Muscles principaux</div><p class="modal-text">${esc((e.muscles || []).map((m) => MUSCLES[m] || m).join(', ') || '—')}</p></div>
      ${(e.secondary || []).length ? `<div><div class="section-title" style="margin:4px 0 6px">Muscles secondaires</div><p class="modal-text">${esc(e.secondary.map((m) => MUSCLES[m] || m).join(', '))}</p></div>` : ''}
      ${(e.instructions || []).length ? `<details class="ex-howto"><summary>Instructions (en anglais)</summary><ol>${e.instructions.map((i) => `<li>${esc(i)}</li>`).join('')}</ol></details>` : ''}`,
    actions: [{ label: 'Fermer', value: null }],
    onMount: (form, close) => {
      form.querySelector('[data-photo]').addEventListener('change', async (ev) => {
        const file = ev.target.files?.[0];
        if (!file) return;
        try {
          const data = await resizePhoto(file);
          await api.saveExercisePhoto(e.id, data);
          state.photos = { ...state.photos, [e.id]: data };
          setCustomPhotos(state.photos);
          toast('Photo enregistrée', 'success');
          close(null);
          showExerciseDetail(e);
        } catch (err) { toast(errorMessage(err), 'error'); }
      });
      form.querySelector('[data-photo-del]')?.addEventListener('click', async () => {
        if (!(await confirmDialog({ title: 'Retirer votre photo ?', message: 'L’illustration d’origine sera de nouveau affichée, s’il en existe une.', confirmLabel: 'Retirer', danger: true }))) return;
        try {
          await api.deleteExercisePhoto(e.id);
          const { [e.id]: _, ...rest } = state.photos;
          state.photos = rest; setCustomPhotos(rest);
          close(null);
        } catch (err) { toast(errorMessage(err), 'error'); }
      });
    },
  });
}
