// PARAMÈTRES — profil, apparence & thèmes, confidentialité, compte
import { showPR } from '../components/pr-up.js?v=340';
import * as api from '../data/api.js?v=340';
import { state, emit, today, subscribe } from '../core/store.js?v=340';
import { icon } from '../core/icons.js?v=340';
import { esc, toast, confirmDialog, openModal, errorMessage, enhancePasswordFields } from '../core/dom.js?v=340';
import { THEMES, getTheme } from '../theme/themes.js?v=340';
import { applyTheme, currentTheme } from '../theme/theme-manager.js?v=340';
import { ageFromBirthDate, WEEKDAYS } from '../logic/dates.js?v=340';
import { celebrate } from '../components/rank-up.js?v=340';
import { RANKS } from '../logic/ranks.js?v=340';
import { APP_VERSION } from '../config.js?v=340';

const OPTS = {
  sex: [['femme', 'Femme'], ['homme', 'Homme'], ['autre', 'Autre / ne pas préciser']],
  goal: [['prise_de_masse', 'Prise de masse'], ['maintien', 'Maintien'], ['recomposition', 'Recomposition corporelle'], ['perte_de_graisse', 'Perte de graisse'], ['force', 'Développement de la force'], ['hypertrophie', 'Hypertrophie musculaire']],
  experience: [['debutant', 'Débutant·e'], ['intermediaire', 'Intermédiaire'], ['avance', 'Avancé·e'], ['elite', 'Élite / compétition']],
  activity_level: [['sedentaire', 'Sédentaire (assis·e, < 5 000 pas)'], ['leger', 'Légère (5 000 – 7 500 pas)'], ['modere', 'Modérée (7 500 – 10 000 pas)'], ['actif', 'Élevée (debout toute la journée)'], ['tres_actif', 'Très élevée (métier physique)']],
};

// Champs numériques : [min, max, pas]
const NUM = {
  height_cm: [100, 250, 0.5], weight_kg: [25, 350, 0.1], target_weight_kg: [25, 350, 0.1],
  body_fat_pct: [2, 70, 0.1], muscle_mass_kg: [5, 200, 0.1], training_days_per_week: [0, 14, 1],
};

const SHARE = [
  { key: 'share_level', label: 'Niveau général', group: 'sport' },
  { key: 'share_ranks', label: 'Rangs par exercice', group: 'sport' },
  { key: 'share_records', label: 'Records', group: 'sport' },
  { key: 'share_stats', label: 'Statistiques sportives', group: 'sport' },
  { key: 'share_progress', label: 'Progression sportive', group: 'sport' },
  { key: 'share_photos', label: 'Photos', group: 'perso' },
  { key: 'share_measurements', label: 'Mensurations', group: 'perso' },
  { key: 'share_nutrition', label: 'Nutrition', group: 'perso' },
  { key: 'share_age', label: 'Âge exact', group: 'perso' },
  { key: 'share_height', label: 'Taille', group: 'perso' },
  { key: 'share_weight', label: 'Poids', group: 'perso' },
];

const SECTIONS = [
  { id: 'profile', icon: 'user', title: 'Profil', sub: () => [state.profile.pseudo, state.profile.weight_kg && `${state.profile.weight_kg} kg`].filter(Boolean).join(' · ') || 'Informations personnelles' },
  { id: 'appearance', icon: 'palette', title: 'Apparence et thèmes', sub: () => getTheme(currentTheme().theme).name },
  { id: 'privacy', icon: 'shield', title: 'Confidentialité', sub: () => (state.profile.is_public ? 'Profil public' : 'Profil privé') },
  { id: 'account', icon: 'settings', title: 'Compte', sub: () => state.session?.user?.email || '' },
];
let openSection = null;

export function render(view) {
  view.innerHTML = `
    <header class="page-head"><div><div class="eyebrow">Compte & préférences</div><h1 class="page-title">Paramètres</h1></div></header>
    <div class="settings-page">
      ${SECTIONS.map((x) => `
        <details class="card acc" data-acc="${x.id}" ${openSection === x.id ? 'open' : ''}>
          <summary><span class="acc-ic">${icon(x.icon, 18)}</span><span class="acc-text"><b>${x.title}</b><small data-acc-sub>${esc(x.sub())}</small></span><span class="acc-chev">${icon('down', 18)}</span></summary>
          <div class="acc-body" data-${x.id}></div>
        </details>`).join('')}
    </div>`;
  const painters = { profile: renderProfile, appearance: renderAppearance, privacy: renderPrivacy, account: renderAccount };
  view.querySelectorAll('[data-acc]').forEach((d) => {
    const id = d.dataset.acc;
    const body = d.querySelector('.acc-body');
    if (d.open) painters[id](body);
    d.addEventListener('toggle', () => {
      if (!d.open) { if (openSection === id) openSection = null; return; }
      openSection = id;
      view.querySelectorAll('[data-acc]').forEach((o) => { if (o !== d) o.open = false; });
      painters[id](body);
      setTimeout(() => d.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
    });
  });
  return subscribe((w) => {
    if (w !== 'profile') return;
    view.querySelectorAll('[data-acc]').forEach((d) => {
      const x = SECTIONS.find((y) => y.id === d.dataset.acc);
      d.querySelector('[data-acc-sub]').textContent = x.sub();
    });
  });
}

/* ------------------------------ PROFIL ------------------------------ */
function select(name, value, placeholder = 'Non renseigné') {
  return `<select name="${name}"><option value="">${placeholder}</option>${OPTS[name].map(([v, l]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
}
function num(name, value, unit) {
  const [min, max, step] = NUM[name];
  return `<input name="${name}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" value="${value ?? ''}" placeholder="${unit}">`;
}

function renderProfile(host) {
  const p = state.profile;
  const age = ageFromBirthDate(p.birth_date, today());
  host.innerHTML = `
    <form class="card" novalidate data-form>
      <div class="card-head">
        <h2 class="card-title">${icon('user', 18)} Profil</h2>
        <span class="save-state" data-save aria-live="polite">Enregistrement automatique</span>
      </div>
      <div class="form-grid cols-2">
        <label class="field"><span>Pseudo <span class="field-hint">3 à 24 caractères</span></span>
          <input name="pseudo" value="${esc(p.pseudo || '')}" maxlength="24" autocomplete="nickname" placeholder="ex. lyne"></label>
        <label class="field"><span>Date de naissance ${age !== null ? `<span class="field-hint">${age} ans</span>` : ''}</span>
          <input name="birth_date" type="date" max="${today()}" value="${p.birth_date || ''}"></label>
        <label class="field"><span>Sexe</span>${select('sex', p.sex)}</label>
        <label class="field"><span>Taille (cm)</span>${num('height_cm', p.height_cm, 'cm')}</label>
        <label class="field"><span>Poids (kg)</span>${num('weight_kg', p.weight_kg, 'kg')}</label>
        <label class="field"><span>Objectif de poids (kg) <span class="field-hint">facultatif</span></span>${num('target_weight_kg', p.target_weight_kg, 'kg')}</label>
        <label class="field"><span>Masse grasse estimée (%)</span>${num('body_fat_pct', p.body_fat_pct, '%')}</label>
        <label class="field"><span>Masse musculaire estimée (kg)</span>${num('muscle_mass_kg', p.muscle_mass_kg, 'kg')}</label>
        <label class="field"><span>Objectif physique</span>${select('goal', p.goal)}</label>
        <label class="field"><span>Niveau en musculation</span>${select('experience', p.experience)}</label>
        <label class="field"><span>Début du suivi</span><input name="tracking_start" type="date" max="${today()}" value="${p.tracking_start || ''}"></label>
        <label class="field"><span>Activité de la journée <span class="field-hint">hors sport</span></span>${select('activity_level', p.activity_level)}</label>
        <label class="field"><span>Objectif d’eau (L / jour)</span>
          <input name="water_goal_l" type="number" inputmode="decimal" min="0.5" max="10" step="0.1" value="${(p.water_goal_ml / 1000).toString()}"></label>
      </div>
      <div class="field" style="margin-top:14px"><span>Jours d’entraînement <span class="field-hint">l’objectif « séance » ne s’applique que ces jours-là</span></span>
        <div class="chips" data-days>${WEEKDAYS.map((w) => `<button type="button" class="chip-toggle" data-wd="${w.n}" aria-pressed="${(p.training_weekdays || []).includes(w.n)}" aria-label="${w.label}">${w.short}</button>`).join('')}</div>
      </div>
      <p class="muted small" style="margin:14px 0 0">Les estimations de masse grasse et de masse musculaire sont indicatives et restent modifiables. L’analyse photo par IA arrivera avec une prochaine étape.</p>
    </form>`;

  const form = host.querySelector('[data-form]');
  const saveEl = host.querySelector('[data-save]');
  const setSave = (cls, text) => { saveEl.className = `save-state ${cls}`; saveEl.innerHTML = text; };

  form.querySelectorAll('[data-wd]').forEach((b) => b.addEventListener('click', async () => {
    const n = Number(b.dataset.wd);
    const cur = new Set(state.profile.training_weekdays || []);
    if (cur.has(n)) cur.delete(n); else cur.add(n);
    const days = [...cur].sort((a, c) => a - c);
    b.setAttribute('aria-pressed', String(cur.has(n)));
    setSave('', '<span class="spinner"></span> Enregistrement…');
    try {
      state.profile = await api.updateProfile({ training_weekdays: days });
      setSave('ok', `${icon('check', 14)} Enregistré`);
      emit('profile');
    } catch (err) {
      b.setAttribute('aria-pressed', String(!cur.has(n)));
      setSave('err', `${icon('x', 14)} ${esc(errorMessage(err))}`);
    }
  }));

  form.addEventListener('change', async (e) => {
    const input = e.target;
    const name = input.name;
    if (!name) return;
    let patch;
    try {
      patch = parseField(name, input.value);
    } catch (msg) {
      input.classList.add('invalid');
      setSave('err', `${icon('x', 14)} ${esc(msg)}`);
      return;
    }
    input.classList.remove('invalid');
    setSave('', '<span class="spinner"></span> Enregistrement…');
    try {
      state.profile = await api.updateProfile(patch);
      setSave('ok', `${icon('check', 14)} Enregistré`);
      emit('profile');
      if (name === 'birth_date') {
        const age = ageFromBirthDate(state.profile.birth_date, today());
        const label = input.closest('.field').querySelector('span');
        label.innerHTML = `Date de naissance ${age !== null ? `<span class="field-hint">${age} ans</span>` : ''}`;
      }
    } catch (err) {
      input.classList.add('invalid');
      setSave('err', `${icon('x', 14)} ${esc(errorMessage(err))}`);
    }
  });
}

function parseField(name, raw) {
  const v = raw.trim();
  if (name === 'pseudo') {
    if (!v) return { pseudo: null };
    if (!/^[A-Za-z0-9_.-]{3,24}$/.test(v)) throw 'Pseudo : 3 à 24 caractères (lettres, chiffres, _ . -)';
    return { pseudo: v };
  }
  if (name === 'water_goal_l') {
    const n = Number(v.replace(',', '.'));
    if (!(n >= 0.5 && n <= 10)) throw 'Objectif d’eau entre 0,5 et 10 L';
    return { water_goal_ml: Math.round(n * 1000) };
  }
  if (NUM[name]) {
    if (!v) return { [name]: null };
    const n = Number(v.replace(',', '.'));
    const [min, max] = NUM[name];
    if (!(n >= min && n <= max)) throw `Valeur attendue entre ${min} et ${max}`;
    return { [name]: name === 'training_days_per_week' ? Math.round(n) : n };
  }
  if (name === 'birth_date' || name === 'tracking_start') {
    if (v && v > today()) throw 'La date ne peut pas être dans le futur';
    return { [name]: v || null };
  }
  return { [name]: v || null };
}

/* --------------------------- APPARENCE --------------------------- */
function thumb(t) {
  const p = t[t.native];
  return `<div class="theme-thumb ${t.decor ? `decor-thumb decor-${t.decor}` : ''}" style="background:linear-gradient(160deg,${p.bg2},${p.bg});--accent:${p.accent}">
    <div class="tt-top"><div class="tt-line" style="width:46%;background:${p.text};opacity:.85"></div><div class="tt-dot" style="background:${p.accent}"></div></div>
    <div class="tt-card" style="background:${p.surface};border:1px solid ${p.border}">
      <div class="tt-line" style="width:70%;background:${p.text}"></div>
      <div class="tt-line" style="width:45%;background:${p.muted}"></div>
      <div class="tt-line" style="width:${Math.round(40 + t.name.length * 2)}%;background:linear-gradient(90deg,${p.accent},${p.accent2});height:5px"></div>
    </div>
    <div class="tt-bottom"><div class="tt-btn" style="background:${p.btn}"></div><div class="tt-accent" style="background:${p.accent}"></div></div>
  </div>`;
}

function renderAppearance(host) {
  const cur = currentTheme();
  host.innerHTML = `
    <div class="card">
      <div class="card-head"><h2 class="card-title">${icon('palette', 18)} Apparence et thèmes</h2></div>
      <div class="row-setting" style="flex-wrap:wrap">
        <div class="rs-text"><span class="rs-title">Mode d’affichage</span><span class="rs-desc">Le mode automatique suit les réglages de votre appareil.</span></div>
        <div class="segmented" data-modes>
          <button type="button" data-mode="light" aria-pressed="${cur.mode === 'light'}">${icon('sun', 16)} Clair</button>
          <button type="button" data-mode="dark" aria-pressed="${cur.mode === 'dark'}">${icon('moon', 16)} Sombre</button>
          <button type="button" data-mode="auto" aria-pressed="${cur.mode === 'auto'}">${icon('monitor', 16)} Auto</button>
        </div>
      </div>
      <div class="row-setting">
        <div class="rs-text"><span class="rs-title">Son des animations</span><span class="rs-desc">Effet sonore lors d’un nouveau rang ou d’un nouveau record.</span></div>
        <label class="switch"><input type="checkbox" data-rank-sound ${state.profile?.rank_sound ? 'checked' : ''} aria-label="Son des animations"><span></span></label>
      </div>
      <div class="row-setting">
        <div class="rs-text"><span class="rs-title">Aperçu des animations</span><span class="rs-desc">Sans rien débloquer.</span></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn btn-ghost btn-sm" data-preview="8">Or</button><button type="button" class="btn btn-ghost btn-sm" data-preview="19">Super Saiyan</button><button type="button" class="btn btn-ghost btn-sm" data-preview="20">Ultra Instinct</button><button type="button" class="btn btn-ghost btn-sm" data-preview-pr>Record</button></div>
      </div>
      <div class="theme-grid" style="margin-top:14px">
        ${THEMES.map((t) => `
          <div class="theme-card ${t.id === cur.theme ? 'active' : ''}" data-theme-card="${t.id}">
            ${thumb(t)}
            <div><div class="theme-name">${esc(t.name)}</div><div class="theme-desc">${esc(t.description)}</div></div>
            <div class="theme-info">
              ${t.id === cur.theme
                ? `<span class="badge-current">${icon('check', 15)} Thème actuel</span>`
                : `<button class="btn btn-ghost btn-sm btn-block" data-apply="${t.id}">Appliquer</button>`}
            </div>
          </div>`).join('')}
      </div>
    </div>`;

  host.querySelector('[data-rank-sound]').addEventListener('change', async (e) => {
    try { state.profile = await api.updateProfile({ rank_sound: e.target.checked }); emit('profile'); }
    catch (err) { e.target.checked = !e.target.checked; toast(errorMessage(err), 'error'); }
  });
  host.querySelector('[data-preview-pr]')?.addEventListener('click', () => {
    showPR({ kind: 'e1rm', value: 122.5, prev: 118.3, weight: 105, reps: 5 }, 'Aperçu — Développé couché', { sound: !!state.profile?.rank_sound });
  });
  host.querySelectorAll('[data-preview]').forEach((b) => b.addEventListener('click', () => {
    const rank = RANKS[Number(b.dataset.preview)];
    celebrate([{ ex: { id: 'apercu', name: 'Aperçu' }, rank, previous: RANKS[Number(b.dataset.preview) - 1] }], { sound: !!state.profile?.rank_sound, preview: true });
  }));
  host.querySelectorAll('[data-apply]').forEach((b) => b.addEventListener('click', () => {
    const t = getTheme(b.dataset.apply);
    save(host, t.id, t.native);
  }));
  host.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => save(host, currentTheme().theme, b.dataset.mode)));
}

async function save(host, theme, mode) {
  const prev = currentTheme();
  applyTheme(theme, mode);
  renderAppearance(host);
  try {
    state.profile = await api.updateProfile({ theme, color_mode: mode });
    emit('profile');
  } catch (e) {
    applyTheme(prev.theme, prev.mode);
    renderAppearance(host);
    toast(`Thème non enregistré : ${errorMessage(e)}`, 'error');
  }
}

/* ------------------------- CONFIDENTIALITÉ ------------------------- */
function renderPrivacy(host) {
  const p = state.profile;
  const row = (s) => `
    <div class="row-setting">
      <div class="rs-text"><span class="rs-title">${s.label}</span></div>
      <label class="switch"><input type="checkbox" data-share="${s.key}" ${p[s.key] ? 'checked' : ''} ${p.is_public ? '' : 'disabled'} aria-label="Partager : ${s.label}"><span></span></label>
    </div>`;
  host.innerHTML = `
    <div class="card">
      <div class="card-head"><h2 class="card-title">${icon('shield', 18)} Confidentialité</h2></div>
      <div class="row-setting">
        <div class="rs-text">
          <span class="rs-title">${p.is_public ? `${icon('globe', 15)} Profil public` : `${icon('lock', 15)} Profil privé`}</span>
          <span class="rs-desc">${p.is_public ? 'Seuls les éléments cochés ci-dessous pourront être visibles.' : 'Vous seul·e voyez vos données. Votre profil n’apparaît dans aucune recherche.'}</span>
        </div>
        <label class="switch"><input type="checkbox" data-public ${p.is_public ? 'checked' : ''} aria-label="Rendre le profil public"><span></span></label>
      </div>
      <div class="section-title" style="margin-top:14px">Partage sportif</div>
      ${SHARE.filter((s) => s.group === 'sport').map(row).join('')}
      <div class="section-title">Informations personnelles <span style="text-transform:none;letter-spacing:0;font-weight:500">· privées par défaut</span></div>
      ${SHARE.filter((s) => s.group === 'perso').map(row).join('')}
      <div class="notice" style="margin-top:14px">${icon('info', 18)}<span>La protection est appliquée par la base de données elle-même, pas seulement par l’affichage. La page de profil public arrivera avec une prochaine étape : d’ici là, aucune donnée n’est visible par d’autres comptes, quels que soient ces réglages.</span></div>
    </div>`;

  host.querySelector('[data-public]').addEventListener('change', async (e) => {
    const on = e.target.checked;
    if (on) {
      const ok = await confirmDialog({
        title: 'Rendre votre profil public ?',
        message: 'Votre pseudo et uniquement les éléments que vous activerez pourront être consultés par d’autres utilisateurs. Vos photos, mensurations, données nutritionnelles, âge, taille et poids restent privés tant que vous ne les activez pas un par un. Vous pourrez repasser en privé à tout moment.',
        confirmLabel: 'Rendre public',
      });
      if (!ok) { e.target.checked = false; return; }
    }
    await saveProfile({ is_public: on }, host);
  });
  host.querySelectorAll('[data-share]').forEach((input) => input.addEventListener('change', () => saveProfile({ [input.dataset.share]: input.checked }, host)));
}

async function saveProfile(patch, host) {
  try {
    state.profile = await api.updateProfile(patch);
    emit('profile');
    toast('Réglage enregistré', 'success', 1800);
  } catch (e) {
    toast(errorMessage(e), 'error');
  }
  renderPrivacy(host);
}

/* ------------------------------ COMPTE ------------------------------ */
function renderAccount(host) {
  const email = state.session?.user?.email || '';
  host.innerHTML = `
    <div class="card">
      <div class="card-head"><h2 class="card-title">${icon('settings', 18)} Compte</h2></div>
      <div class="row-setting">
        <div class="rs-text"><span class="rs-title">Adresse e-mail</span><span class="rs-desc">${esc(email)}</span></div>
        <button class="btn btn-ghost btn-sm" data-password>Changer le mot de passe</button>
      </div>
      <div class="row-setting">
        <div class="rs-text"><span class="rs-title">Exporter mes données</span><span class="rs-desc">Fichier JSON avec tout votre profil et votre historique.</span></div>
        <button class="btn btn-ghost btn-sm" data-export>${icon('download', 16)} Exporter</button>
      </div>
      <div class="row-setting">
        <div class="rs-text"><span class="rs-title">Déconnexion</span><span class="rs-desc">Vos données restent sauvegardées dans votre compte.</span></div>
        <button class="btn btn-ghost btn-sm" data-logout>${icon('logout', 16)} Se déconnecter</button>
      </div>
      <div class="row-setting">
        <div class="rs-text"><span class="rs-title" style="color:var(--danger)">Supprimer mon compte</span><span class="rs-desc">Efface définitivement le compte et toutes ses données.</span></div>
        <button class="btn btn-danger-ghost btn-sm" data-delete>${icon('trash', 16)} Supprimer</button>
      </div>
      <p class="muted small" style="margin:10px 0 0">Version de l’appli : ${esc(APP_VERSION)}</p>
    </div>`;

  host.querySelector('[data-password]').addEventListener('click', () => openModal({
    title: 'Nouveau mot de passe',
    body: `<label class="field"><span>Nouveau mot de passe <span class="field-hint">8 caractères minimum</span></span><input name="pw" type="password" autocomplete="new-password" minlength="8"></label>
           <div class="form-msg error" data-err hidden></div>`,
    actions: [
      { label: 'Annuler', value: null },
      { label: 'Enregistrer', kind: 'btn-primary', submit: true, handler: async (f) => {
        const err = f.querySelector('[data-err]');
        if (f.pw.value.length < 8) { f.pw.classList.add('invalid'); return false; }
        try { await api.updatePassword(f.pw.value); toast('Mot de passe modifié', 'success'); return true; } catch (e) { err.textContent = errorMessage(e); err.hidden = false; return false; }
      } },
    ],
    onMount: (form) => enhancePasswordFields(form),
  }));

  host.querySelector('[data-export]').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try {
      const data = await api.exportAllData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `project-dbz-export-${today()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('Export prêt', 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    b.disabled = false;
  });

  host.querySelector('[data-logout]').addEventListener('click', async () => {
    try { await api.signOut(); } catch (e) { toast(errorMessage(e), 'error'); }
  });

  host.querySelector('[data-delete]').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Supprimer définitivement le compte ?',
      message: 'Toutes vos données (profil, objectifs, historique, XP, badges, eau) seront effacées. Cette action est irréversible. Pensez à exporter vos données avant.',
      confirmLabel: 'Supprimer mon compte', danger: true, requireText: 'SUPPRIMER',
    });
    if (!ok) return;
    try {
      await api.deleteAccount();
      toast('Compte supprimé', 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  });
}
