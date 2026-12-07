// ENTRAÎNEMENT — module de l'étape 3 (en cours de développement)
import { icon } from '../core/icons.js';

export function render(view) {
  view.innerHTML = `
    <header class="page-head"><div><div class="eyebrow">Musculation</div><h1 class="page-title">Entraînement</h1></div></header>
    <div class="card coming">
      <div class="empty" style="padding-bottom:4px">
        <div class="empty-ic">${icon('dumbbell', 22)}</div>
        <strong>Module Entraînement — prochaine étape</strong>
        <p>Cet onglet accueillera le système complet de musculation. Aucune donnée n’est affichée ici tant qu’il n’est pas branché à la base.</p>
      </div>
      <ul>
        <li>Création, duplication et modèles de séances, calendrier</li>
        <li>Bibliothèque d’exercices par groupe musculaire, recherche et filtres</li>
        <li>Séries, répétitions, charge, RPE, RIR, repos, tempo</li>
        <li>Drop sets, supersets, trisets, myo-reps, rest-pause, pyramides, isométrie…</li>
        <li>Mode séance en direct avec chronomètre de repos et sauvegarde automatique</li>
      </ul>
    </div>`;
}
