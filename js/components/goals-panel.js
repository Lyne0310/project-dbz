// « Mes objectifs du jour » — pense-bête interactif.
import * as api from '../data/api.js';
import { state, emit, today, reloadGamification, reloadGoals } from '../core/store.js';
import { icon } from '../core/icons.js';
import { esc, toast, openModal, confirmDialog, errorMessage, floatReward, $ } from '../core/dom.js';
import { goalsForDay, indexCompletions, percent, progressLabel } from '../logic/goals.js';
import { addDays, relativeDayLabel, formatLong, WEEKDAYS } from '../logic/dates.js';

let viewDay = null;
let reorderMode = false;
const pending = new Set();

function nowHHMM() {
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: state.profile?.timezone || 'Europe/Paris' }).format(new Date());
}

function recurrenceLabel(g) {
  if (g.kind === 'once') return 'Ponctuel';
  if (!g.weekdays || g.weekdays.length === 7) return 'Chaque jour';
  return WEEKDAYS.filter((w) => g.weekdays.includes(w.n)).map((w) => w.label.slice(0, 3)).join(' · ');
}

export function renderGoalsPanel(host) {
  const t = today();
  if (!viewDay) viewDay = t;
  const day = viewDay;
  const isToday = day === t;
  const isFuture = day > t;
  const goals = goalsForDay(state.goals, day);
  const idx = indexCompletions(state.completions);
  const doneMap = idx.get(day) || new Map();
  const todo = goals.filter((g) => !doneMap.has(g.id));
  const done = goals.filter((g) => doneMap.has(g.id));
  const pct = percent(done.length, goals.length);
  const hhmm = nowHHMM();

  const item = (g, isDone) => {
    const late = isToday && !isDone && g.due_time && g.due_time.slice(0, 5) < hhmm;
    // Pour les jours passés, on affiche le nom tel qu'il était au moment de la validation
    const title = isDone && day < t && doneMap.get(g.id)?.title_snapshot ? doneMap.get(g.id).title_snapshot : g.title;
    const pos = goals.indexOf(g);
    return `
      <li class="goal ${isDone ? 'done' : ''}" data-id="${g.id}">
        <button class="goal-check" role="checkbox" aria-checked="${isDone}" aria-label="${isDone ? 'Décocher' : 'Valider'} : ${esc(title)}" data-toggle="${g.id}" ${isFuture || pending.has(g.id) ? 'disabled' : ''}>${icon('check', 17)}</button>
        <div class="goal-main">
          <div class="goal-title">${esc(title)}</div>
          <div class="goal-meta">
            ${g.due_time ? `<span class="${late ? 'overdue' : ''}">${icon('clock', 13)} ${g.due_time.slice(0, 5).replace(':', 'h')}${late ? ' · en retard' : ''}</span>` : ''}
            <span>${icon(g.kind === 'once' ? 'calendar' : 'repeat', 13)} ${recurrenceLabel(g)}</span>
          </div>
        </div>
        <div class="goal-actions">
          ${reorderMode ? `
            <button class="icon-btn" data-move="${g.id}" data-dir="-1" aria-label="Monter" ${pos === 0 ? 'disabled' : ''}>${icon('up', 18)}</button>
            <button class="icon-btn" data-move="${g.id}" data-dir="1" aria-label="Descendre" ${pos === goals.length - 1 ? 'disabled' : ''}>${icon('down', 18)}</button>`
          : `
            <button class="icon-btn" data-edit="${g.id}" aria-label="Modifier">${icon('edit', 17)}</button>
            <button class="icon-btn" data-del="${g.id}" aria-label="Supprimer">${icon('trash', 17)}</button>`}
        </div>
      </li>`;
  };

  host.innerHTML = `
    <div class="card goals-card" id="goals">
      <div class="card-head">
        <h2 class="card-title">${icon('target', 18)} Mes objectifs du jour</h2>
        <div class="day-nav">
          <button class="icon-btn" data-day="-1" aria-label="Jour précédent">${icon('left', 18)}</button>
          <button class="day-label link-btn" data-day="0" title="${esc(formatLong(day))}" style="color:var(--text)">${esc(relativeDayLabel(day, t))}</button>
          <button class="icon-btn" data-day="1" aria-label="Jour suivant">${icon('right', 18)}</button>
        </div>
      </div>
      ${!isToday ? `<div class="notice ${isFuture ? '' : 'warn'}" style="margin-bottom:12px">${icon('info', 18)}<span>${isFuture
        ? `${esc(formatLong(day))} — vous pouvez préparer vos objectifs ponctuels pour ce jour.`
        : `${esc(formatLong(day))} — historique. Les validations a posteriori ne rapportent pas d’XP.`}</span></div>` : ''}
      ${goals.length ? `
        <div class="goals-progress">
          <div class="gp-text"><span data-progress-label>${progressLabel(done.length, goals.length)}</span><b>${pct} %</b></div>
          <div class="bar"><i style="width:${pct}%"></i></div>
        </div>
        ${todo.length ? `<div class="goals-sub">À faire · ${todo.length}</div><ul class="goal-list">${todo.map((g) => item(g, false)).join('')}</ul>` : ''}
        ${done.length ? `<div class="goals-sub">Terminés · ${done.length}</div><ul class="goal-list">${done.map((g) => item(g, true)).join('')}</ul>` : ''}
      ` : `
        <div class="empty">
          <div class="empty-ic">${icon('target', 22)}</div>
          <strong>${isToday ? 'Aucun objectif pour aujourd’hui' : 'Aucun objectif ce jour-là'}</strong>
          <p>${isToday ? 'Ajoutez vos rappels : séance, protéines, eau, pas, compléments, sommeil… Ils rapportent de l’XP une fois validés.' : 'Rien n’était prévu à cette date.'}</p>
        </div>`}
      <div class="goals-footer">
        ${day >= t ? `<button class="btn btn-primary" data-add>${icon('plus', 18)} Ajouter un objectif</button>` : `<button class="btn btn-ghost" data-day="0">${icon('calendar', 17)} Revenir à aujourd’hui</button>`}
        ${goals.length > 1 && day >= t ? `<button class="btn btn-ghost" data-reorder aria-pressed="${reorderMode}">${icon(reorderMode ? 'check' : 'sort', 17)} ${reorderMode ? 'Terminé' : 'Réorganiser'}</button>` : ''}
      </div>
    </div>`;

  // Navigation entre les jours
  host.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => {
    const d = Number(b.dataset.day);
    viewDay = d === 0 ? t : addDays(viewDay, d);
    reorderMode = false;
    renderGoalsPanel(host);
  }));

  host.querySelector('[data-add]')?.addEventListener('click', () => editGoal(null, day, host));
  host.querySelector('[data-reorder]')?.addEventListener('click', () => { reorderMode = !reorderMode; renderGoalsPanel(host); });
  host.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => toggle(b.dataset.toggle, day, host, b)));
  host.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => editGoal(state.goals.find((g) => g.id === b.dataset.edit), day, host)));
  host.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => removeGoal(b.dataset.del, host)));
  host.querySelectorAll('[data-move]').forEach((b) => b.addEventListener('click', () => move(b.dataset.move, Number(b.dataset.dir), goals, host)));
}

async function toggle(id, day, host, btn) {
  if (pending.has(id)) return;
  const was = state.completions.some((c) => c.goal_id === id && c.day === day);
  const goal = state.goals.find((g) => g.id === id);
  // Mise à jour optimiste
  pending.add(id);
  const snapshot = state.completions;
  state.completions = was
    ? state.completions.filter((c) => !(c.goal_id === id && c.day === day))
    : [...state.completions, { goal_id: id, day, title_snapshot: goal.title, completed_at: new Date().toISOString() }];
  btn.setAttribute('aria-checked', String(!was));
  if (!was) btn.classList.add('pop');
  try {
    const res = await api.toggleGoal(id, day, !was);
    pending.delete(id);
    if (res.xp_gained > 0) floatReward(btn, `+${res.xp_gained} XP`);
    if (!was && res.total > 0 && res.done === res.total && day === today()) {
      toast('Tous les objectifs du jour sont terminés ! Bonus +25 XP', 'xp', 3800);
    }
    for (const code of res.badges || []) {
      const def = state.badges.defs.find((d) => d.code === code);
      if (def) toast(`Nouveau badge : ${def.name}`, 'badge', 4200);
    }
    emit('goals');
    reloadGamification().catch(() => {});
  } catch (e) {
    pending.delete(id);
    state.completions = snapshot;
    emit('goals');
    toast(errorMessage(e), 'error');
  }
  if (host.isConnected) setTimeout(() => host.isConnected && renderGoalsPanel(host), was ? 0 : 260);
}

async function move(id, dir, dayGoals, host) {
  const ids = dayGoals.map((g) => g.id);
  const i = ids.indexOf(id);
  const j = i + dir;
  if (j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  // Les objectifs non visibles ce jour-là gardent leur ordre relatif, à la suite
  const others = [...state.goals].sort((a, b) => a.position - b.position).map((g) => g.id).filter((x) => !ids.includes(x));
  const order = [...ids, ...others];
  const prev = state.goals.map((g) => ({ ...g }));
  state.goals = state.goals.map((g) => ({ ...g, position: order.indexOf(g.id) + 1 }));
  renderGoalsPanel(host);
  try {
    await api.reorderGoals(order);
  } catch (e) {
    state.goals = prev;
    renderGoalsPanel(host);
    toast(errorMessage(e), 'error');
  }
}

async function removeGoal(id, host) {
  const g = state.goals.find((x) => x.id === id);
  const ok = await confirmDialog({
    title: 'Supprimer cet objectif ?',
    message: `« ${esc(g.title)} » ne sera plus proposé. Vos validations passées restent dans l’historique.`,
    confirmLabel: 'Supprimer', danger: true,
  });
  if (!ok) return;
  try {
    await api.deleteGoal(id);
    await reloadGoals();
    reloadGamification().catch(() => {});
    toast('Objectif supprimé', 'success');
  } catch (e) {
    toast(errorMessage(e), 'error');
  }
  if (host.isConnected) renderGoalsPanel(host);
}

function editGoal(goal, day, host) {
  const t = today();
  const isEdit = !!goal;
  let kind = goal ? (goal.kind === 'once' ? 'once' : (goal.weekdays && goal.weekdays.length < 7 ? 'days' : 'daily')) : (day > t ? 'once' : 'daily');
  let days = new Set(goal?.weekdays || [1, 2, 3, 4, 5]);

  const body = `
    <label class="field"><span>Nom de l’objectif</span>
      <input name="title" maxlength="120" required placeholder="Ex. Boire 2,5 L d’eau" value="${esc(goal?.title || '')}" autocomplete="off"></label>
    <div class="field"><span>Fréquence</span>
      <div class="segmented full" data-kind>
        <button type="button" data-k="daily">Chaque jour</button>
        <button type="button" data-k="days">Certains jours</button>
        <button type="button" data-k="once">Une seule fois</button>
      </div>
    </div>
    <div class="field" data-days-field><span>Jours</span>
      <div class="chips">${WEEKDAYS.map((w) => `<button type="button" class="chip-toggle" data-wd="${w.n}" aria-label="${w.label}">${w.short}</button>`).join('')}</div>
    </div>
    <label class="field" data-date-field><span>Date</span>
      <input name="goal_date" type="date" min="${t}" value="${goal?.goal_date || (day >= t ? day : t)}"></label>
    <label class="field"><span>Heure ou échéance <span class="field-hint">facultatif</span></span>
      <input name="due_time" type="time" value="${goal?.due_time ? goal.due_time.slice(0, 5) : ''}"></label>
    <div class="form-msg error" data-err hidden></div>`;

  openModal({
    title: isEdit ? 'Modifier l’objectif' : 'Nouvel objectif',
    body,
    actions: [
      { label: 'Annuler', value: null },
      {
        label: isEdit ? 'Enregistrer' : 'Ajouter', kind: 'btn-primary', submit: true,
        handler: async (form) => {
          const err = form.querySelector('[data-err]');
          const title = form.title.value.trim();
          if (!title) { form.title.classList.add('invalid'); form.title.focus(); return false; }
          if (kind === 'days' && days.size === 0) { err.textContent = 'Choisissez au moins un jour.'; err.hidden = false; return false; }
          if (kind === 'once' && (!form.goal_date.value || form.goal_date.value < t)) { err.textContent = 'Choisissez une date à partir d’aujourd’hui.'; err.hidden = false; return false; }
          const payload = {
            title,
            due_time: form.due_time.value || null,
          };
          if (!isEdit) {
            payload.kind = kind === 'once' ? 'once' : 'recurring';
            payload.position = (Math.max(0, ...state.goals.map((g) => g.position)) || 0) + 1;
            payload.start_date = t;
          }
          if (kind === 'once') payload.goal_date = form.goal_date.value;
          else payload.weekdays = kind === 'days' && days.size < 7 ? [...days].sort() : null;
          const submit = form.querySelector('button[type=submit]');
          submit.disabled = true;
          try {
            if (isEdit) await api.updateGoal(goal.id, payload);
            else await api.createGoal(payload);
            await api.refreshToday().catch(() => {});
            await reloadGoals();
            reloadGamification().catch(() => {});
            toast(isEdit ? 'Objectif modifié' : 'Objectif ajouté', 'success');
            return true;
          } catch (e) {
            err.textContent = errorMessage(e);
            err.hidden = false;
            submit.disabled = false;
            return false;
          }
        },
      },
    ],
    onMount: (form) => {
      const seg = $('[data-kind]', form);
      const sync = () => {
        seg.querySelectorAll('button').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.dataset.k === kind));
          // Le type (récurrent / ponctuel) ne peut pas changer après création
          if (isEdit) b.disabled = (goal.kind === 'once') !== (b.dataset.k === 'once');
        });
        $('[data-days-field]', form).hidden = kind !== 'days';
        $('[data-date-field]', form).hidden = kind !== 'once';
        form.querySelectorAll('[data-wd]').forEach((b) => b.setAttribute('aria-pressed', String(days.has(Number(b.dataset.wd)))));
      };
      seg.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { kind = b.dataset.k; sync(); }));
      form.querySelectorAll('[data-wd]').forEach((b) => b.addEventListener('click', () => {
        const n = Number(b.dataset.wd);
        if (days.has(n)) days.delete(n); else days.add(n);
        sync();
      }));
      sync();
    },
  }).then(() => { if (host.isConnected) renderGoalsPanel(host); });
}

export function resetGoalsDay() {
  viewDay = null;
  reorderMode = false;
}
