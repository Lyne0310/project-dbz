// Petits utilitaires d'interface : échappement, toasts, fenêtres modales.
import { icon } from './icons.js?v=350';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function fmtNumber(n, digits = 0) {
  return Number(n).toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
export function fmtLiters(ml) {
  return `${Number(ml / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} L`;
}

/* ---------- Toasts ---------- */
export function toast(message, type = 'info', ms = 3200) {
  let host = document.getElementById('toasts');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toasts';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  const ic = { success: 'check', error: 'x', xp: 'bolt', badge: 'medal', info: 'info' }[type] || 'info';
  el.innerHTML = `<span class="toast-ic">${icon(ic, 18)}</span><span>${esc(message)}</span>`;
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, ms);
}

export function errorMessage(err) {
  const m = err?.message || String(err || '');
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Connexion impossible. Vérifiez votre réseau et réessayez.';
  if (/Invalid login credentials/i.test(m)) return 'Adresse e-mail ou mot de passe incorrect.';
  if (/Email not confirmed/i.test(m)) return 'Confirmez d’abord votre adresse e-mail (lien reçu par mail).';
  if (/User already registered/i.test(m)) return 'Un compte existe déjà avec cette adresse.';
  if (/Password should be at least/i.test(m)) return 'Le mot de passe doit contenir au moins 8 caractères.';
  if (/duplicate key.*pseudo|profiles_pseudo_key/i.test(m)) return 'Ce pseudo est déjà utilisé.';
  if (/JWT|session/i.test(m)) return 'Votre session a expiré. Reconnectez-vous.';
  return m || 'Une erreur est survenue.';
}

/* ---------- Modales ---------- */
export function openModal({ title, body, actions = [], onMount, wide = false, full = false }) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = `modal ${wide ? 'modal-wide' : ''} ${full ? 'modal-full' : ''}`;
    dlg.innerHTML = `
      <form method="dialog" class="modal-inner" novalidate>
        <header class="modal-head">
          <h2>${esc(title)}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Fermer">${icon('x')}</button>
        </header>
        <div class="modal-body">${body}</div>
        <footer class="modal-actions">
          ${actions.map((a, i) => `<button type="${a.submit ? 'submit' : 'button'}" class="btn ${a.kind || 'btn-ghost'}" data-action="${i}">${esc(a.label)}</button>`).join('')}
        </footer>
      </form>`;
    document.body.appendChild(dlg);
    const form = dlg.querySelector('form');
    let settled = false;
    const close = (value) => {
      if (settled) return;
      settled = true;
      dlg.classList.add('closing');
      setTimeout(() => { dlg.close(); dlg.remove(); }, 160);
      resolve(value);
    };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(null); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(null); });
    dlg.querySelector('[data-close]').addEventListener('click', () => close(null));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const a = actions.find((x) => x.submit);
      if (!a) return;
      const v = a.handler ? await a.handler(form) : a.value;
      if (v !== false && v !== undefined) close(v);
    });
    actions.forEach((a, i) => {
      if (a.submit) return;
      dlg.querySelector(`[data-action="${i}"]`).addEventListener('click', async () => {
        const v = a.handler ? await a.handler(form) : a.value;
        if (a.handler && v === false) return; // le gestionnaire refuse la fermeture
        close(v ?? null);
      });
    });
    dlg.showModal();
    onMount?.(form, close);
    const first = form.querySelector('input:not([type=hidden]), select, textarea');
    if (first && window.matchMedia('(pointer: fine)').matches) first.focus();
  });
}

export function confirmDialog({ title, message, confirmLabel = 'Confirmer', danger = false, requireText = null }) {
  const body = `<p class="modal-text">${message}</p>${requireText ? `
    <label class="field"><span>Tapez <strong>${esc(requireText)}</strong> pour confirmer</span>
    <input name="confirm" autocomplete="off" autocapitalize="characters"></label>` : ''}`;
  return openModal({
    title, body,
    actions: [
      { label: 'Annuler', value: false },
      {
        label: confirmLabel, kind: danger ? 'btn-danger' : 'btn-primary', submit: true,
        handler: (form) => {
          if (!requireText) return true;
          const ok = form.confirm.value.trim().toUpperCase() === requireText;
          if (!ok) { form.confirm.classList.add('invalid'); return false; }
          return true;
        },
      },
    ],
  }).then((v) => v === true);
}

/** Petite célébration visuelle (+XP) près d'un élément */
export function floatReward(anchor, text) {
  if (!anchor) return;
  const r = anchor.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'float-reward';
  el.textContent = text;
  el.style.left = `${r.left + r.width / 2}px`;
  el.style.top = `${r.top}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1100);
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Ajoute un bouton « afficher / masquer » à chaque champ mot de passe */
export function enhancePasswordFields(root = document) {
  root.querySelectorAll('input[type=password]:not([data-pw-ready])').forEach((input) => {
    input.dataset.pwReady = '1';
    const wrap = document.createElement('div');
    wrap.className = 'pw-wrap';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pw-toggle';
    const sync = () => {
      const shown = input.type === 'text';
      btn.innerHTML = icon(shown ? 'eyeOff' : 'eye', 19);
      btn.setAttribute('aria-label', shown ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
      btn.setAttribute('aria-pressed', String(shown));
    };
    btn.addEventListener('click', () => {
      input.type = input.type === 'password' ? 'text' : 'password';
      sync();
      input.focus();
    });
    sync();
    wrap.appendChild(btn);
  });
}
