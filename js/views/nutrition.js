// NUTRITION — suivi de l'eau (fonctionnel) ; journal alimentaire à l'étape 7
import { subscribe } from '../core/store.js';
import { icon } from '../core/icons.js';
import { renderWaterCard } from '../components/water.js';

export function render(view) {
  view.innerHTML = `
    <header class="page-head"><div><div class="eyebrow">Alimentation & hydratation</div><h1 class="page-title">Nutrition</h1></div></header>
    <div class="home-layout">
      <section data-water></section>
      <div class="card coming">
        <div class="empty" style="padding-bottom:4px">
          <div class="empty-ic">${icon('nutrition', 22)}</div>
          <strong>Journal alimentaire — étape suivante</strong>
          <p>Le suivi de l’eau fonctionne déjà. Le reste du module arrivera ici :</p>
        </div>
        <ul>
          <li>Calcul des besoins (sèche, maintien, prise de masse) à partir de votre profil</li>
          <li>Jauges calories, protéines, glucides, lipides, fibres</li>
          <li>Journal par repas depuis une base nutritionnelle sourcée</li>
          <li>Générateur de repas sur 7 jours et liste de courses</li>
        </ul>
      </div>
    </div>`;
  const host = view.querySelector('[data-water]');
  renderWaterCard(host);
  return subscribe((what) => { if (what === 'profile') renderWaterCard(host); });
}
