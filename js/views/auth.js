import * as api from '../data/api.js?v=312';
import { esc, errorMessage, enhancePasswordFields } from '../core/dom.js?v=312';

const brand = `<div class="brand"><div class="brand-mark">P</div>project-dbz</div>`;

export function renderSetup(root) {
  root.innerHTML = `
    <div class="auth">
      <div class="card auth-card setup">
        ${brand}
        <p class="auth-tagline">L'application n'est pas encore reliée à sa base de données.</p>
        <ol>
          <li>Créez un projet gratuit sur <a href="https://supabase.com" target="_blank" rel="noopener">supabase.com</a>.</li>
          <li>Dans <code>SQL Editor</code>, exécutez le fichier <code>supabase/migrations/001_init.sql</code>.</li>
          <li>Copiez l'URL du projet et la clé <code>anon public</code> (Project Settings › API) dans <code>js/config.js</code>.</li>
          <li>Publiez à nouveau le site (commit sur GitHub).</li>
        </ol>
        <p class="muted small">Le guide complet est dans le fichier README.md.</p>
      </div>
    </div>`;
}

export function renderAuth(root, { mode = 'login', message = null } = {}) {
  const isSignup = mode === 'signup';
  const isReset = mode === 'reset';
  const isNewPassword = mode === 'new-password';
  const title = isSignup ? 'Créer un compte' : isReset ? 'Mot de passe oublié' : isNewPassword ? 'Nouveau mot de passe' : 'Connexion';

  root.innerHTML = `
    <div class="auth">
      <form class="card auth-card" novalidate>
        ${brand}
        <p class="auth-tagline">${esc(title)}</p>
        <div class="form-grid">
          ${message ? `<div class="form-msg ${message.type}">${esc(message.text)}</div>` : ''}
          ${!isNewPassword ? `
          <label class="field"><span>Adresse e-mail</span>
            <input name="email" type="email" autocomplete="email" inputmode="email" required></label>` : ''}
          ${!isReset ? `
          <label class="field"><span>Mot de passe ${isSignup || isNewPassword ? '<span class="field-hint">8 caractères minimum</span>' : ''}</span>
            <input name="password" type="password" autocomplete="${isSignup || isNewPassword ? 'new-password' : 'current-password'}" minlength="8" required></label>` : ''}
          <div class="form-msg error" data-err hidden></div>
          <button class="btn btn-primary btn-block" type="submit">
            ${isSignup ? 'Créer mon compte' : isReset ? 'Envoyer le lien' : isNewPassword ? 'Enregistrer' : 'Se connecter'}
          </button>
        </div>
        ${!isNewPassword ? `
        <div class="auth-links">
          ${mode === 'login'
            ? `<button type="button" class="link-btn" data-go="reset">Mot de passe oublié ?</button>
               <button type="button" class="link-btn" data-go="signup">Créer un compte</button>`
            : `<button type="button" class="link-btn" data-go="login">← Retour à la connexion</button>`}
        </div>` : ''}
        ${isSignup ? `<p class="muted small" style="margin:16px 0 0">Votre compte est <strong>privé par défaut</strong> : personne d'autre ne peut voir vos données.</p>` : ''}
      </form>
    </div>`;

  const form = root.querySelector('form');
  enhancePasswordFields(form);
  const errBox = form.querySelector('[data-err]');
  const btn = form.querySelector('button[type=submit]');

  form.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => renderAuth(root, { mode: b.dataset.go })));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.hidden = true;
    const email = form.email?.value.trim();
    const password = form.password?.value;
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showErr('Adresse e-mail invalide.', form.email);
    if (form.password && (isSignup || isNewPassword) && password.length < 8) return showErr('Le mot de passe doit contenir au moins 8 caractères.', form.password);
    if (form.password && !password) return showErr('Saisissez votre mot de passe.', form.password);

    const label = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>';
    try {
      if (isSignup) {
        const res = await api.signUp(email, password);
        if (!res.session) {
          renderAuth(root, { mode: 'login', message: { type: 'ok', text: 'Compte créé ! Ouvrez le lien de confirmation reçu par e-mail, puis connectez-vous.' } });
          return;
        }
      } else if (isReset) {
        await api.sendPasswordReset(email);
        renderAuth(root, { mode: 'login', message: { type: 'ok', text: 'Si un compte existe, un lien de réinitialisation vient d’être envoyé.' } });
        return;
      } else if (isNewPassword) {
        await api.updatePassword(password);
        location.hash = '#/accueil';
        location.reload();
        return;
      } else {
        await api.signIn(email, password);
      }
      // La suite est gérée par l'écouteur d'authentification (main.js)
    } catch (err) {
      showErr(errorMessage(err));
      btn.disabled = false;
      btn.innerHTML = label;
    }
  });

  function showErr(text, input) {
    errBox.textContent = text;
    errBox.hidden = false;
    if (input) { input.classList.add('invalid'); input.focus(); input.addEventListener('input', () => input.classList.remove('invalid'), { once: true }); }
  }
}
