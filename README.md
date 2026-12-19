# project-dbz — application fitness & powerbuilding

Application web responsive (iPhone, tablette, ordinateur), installable sur l'écran d'accueil.
- **Interface** : HTML/CSS/JavaScript (modules ES), sans étape de compilation → hébergeable tel quel sur **GitHub Pages**.
- **Comptes, base de données, sécurité** : **Supabase** (PostgreSQL + Row Level Security).
- **Récompenses (XP, badges)** : calculées **côté serveur** par des fonctions SQL ; le navigateur ne peut pas s'en attribuer.

## État d'avancement

| Étape | Contenu | État |
|---|---|---|
| 1 | Interface premium, 5 onglets (barre en bas sur mobile, latérale sur ordinateur), 10 thèmes + modes clair/sombre/auto | ✅ |
| 2 | Accueil : tableau de bord, pense-bête « Mes objectifs du jour » (récurrents, certains jours, ponctuels, heure, modifier, supprimer, réorganiser, historique par jour), statistiques, XP/bonus/badges, suivi de l'eau | ✅ |
| — | Paramètres : profil complet (sauvegarde auto), confidentialité (privé par défaut, partage élément par élément), export, déconnexion, suppression du compte | ✅ |
| 3 → 15 | Entraînement, IA de séances, rangs RPG, records, nutrition, IA repas, courses, progression physique, notifications… | À venir |

Les onglets des étapes suivantes affichent clairement « à venir » : aucune donnée fictive.

## Mise en route (≈ 15 min)

### 1. Créer la base Supabase
1. Créez un compte et un projet sur https://supabase.com (offre gratuite, région Europe).
2. **SQL Editor › New query** : exécutez dans l'ordre `001_init.sql`, `002_grants.sql`, `003_entrainement.sql`, `004_nutrition_seances.sql`, `005_rangs.sql`, `006_rangs_v2.sql` (dossier `supabase/migrations/`).
3. **Authentication › URL Configuration** : dans *Site URL*, mettez l'adresse de votre site, par ex. `https://lyne0310.github.io/project-dbz/` (et ajoutez-la aussi dans *Redirect URLs*).
4. **Project Settings › API** : copiez *Project URL* et la clé *anon public*.

### 2. Configurer l'appli
Ouvrez `js/config.js` et remplacez les deux valeurs. La clé *anon* peut être publique : ce sont les règles RLS de la base qui protègent les données. **Ne mettez jamais la clé `service_role` dans ce fichier.**

### 3. Publier sur GitHub Pages
1. Le code est dans le dépôt `Lyne0310/project-dbz`.
2. **Settings › Pages** : *Deploy from a branch*, branche `main`, dossier `/ (root)`.
3. Sur iPhone : ouvrez le site dans Safari › Partager › **Sur l'écran d'accueil**.

## Sécurité et confidentialité
- Chaque table a RLS activé : un compte ne lit et n'écrit que ses propres lignes ; aucun accès anonyme.
- Les validations d'objectifs, l'XP et les badges ne sont modifiables que via les fonctions `toggle_goal`, `delete_goal`, etc. : pas de double XP (cocher/décocher en boucle), pas d'XP pour un jour passé ou futur, plafond de 10 objectifs récompensés par jour, impossible d'antidater un objectif pour fabriquer une série.
- Une récompense annulée (objectif décoché) est marquée « annulée » et reste dans l'historique.
- Tout nouveau compte est privé. Les réglages de partage sont enregistrés ; la page de profil public sera ajoutée à l'étape 12 (aucune donnée n'est visible par d'autres comptes d'ici là).

## Architecture
```
index.html, manifest.webmanifest, icons/
css/app.css                 styles (couleurs 100 % issues des variables de thème)
js/config.js                configuration Supabase
js/main.js                  démarrage, authentification, navigation
js/data/api.js              accès aux données (seul fichier qui parle à Supabase)
js/core/                    état global, icônes, utilitaires d'interface
js/logic/                   calculs purs : dates, objectifs/statistiques, niveaux XP
js/theme/                   10 thèmes (palettes claire + sombre) et gestionnaire
js/components/              pense-bête, suivi de l'eau
js/views/                   un fichier par onglet + écran de connexion
supabase/migrations/        schéma, RLS, fonctions serveur
tests/                      tests SQL, unitaires et navigateur
```
Ajouter un thème = ajouter une entrée dans `js/theme/themes.js`.

## Tests
```bash
tests/sql/run.sh                 # 70 vérifications : RLS, XP serveur, séances, anti-triche (Postgres local)
node --test tests/unit/*.mjs     # dates, niveaux, thèmes, nutrition, entraînement, bibliothèque
python3 tests/e2e/run_e2e.py     # 49 scénarios navigateur mobile + ordinateur
```
Les tests navigateur remplacent `js/data/api.js` par `tests/e2e/fake-api.js` (en mémoire). Ce fichier n'est jamais chargé par l'application réelle.

## Version 2 (déc. 2026)
- **Accueil** : niveau + XP, entraînements de la semaine, quota calorique + eau, 3 objectifs fixes (boire 2,5 L : 10 XP auto ; dormir 7 h : 20 XP ; séance : 30 XP auto, seulement les jours d'entraînement choisis dans le profil).
- **Entraînement** : bibliothèque de 818 exercices (228 en français : musculation, calisthénie, boxe, lutte, Hyrox ; + la base complète en anglais), filtres sport / muscle, séances modèles, séance en direct (poids, répétitions, RPE facultatif, séries normales / dégressives / ratées), dernière séance affichée, sauvegarde automatique.
- **Nutrition** : besoins journaliers (Mifflin-St Jeor × activité) pour sèche, maintien ou prise de masse.
- **Progression** : niveau, graphiques poids / masse grasse / masse musculaire, progression par exercice (charge, 1RM estimé), historique des séances.
- Images d'exercices : [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (domaine public), via jsDelivr.

## Version 3 — livraison 1 (déc. 2026)
- **Nutrition** : journal par repas (recherche Open Food Facts, aliments personnalisés, g / ml / unités), jauges consommé / objectif / reste avec marqueur et alerte de dépassement ; objectif recomposition ; coefficient d'activité = activité hors sport + séances par semaine ; objectif calorique manuel ; pas de déficit pour les mineurs.
  Base CIQUAL : `data/ciqual.json` — 3 484 aliments, Anses 2025, Table de composition nutritionnelle des aliments Ciqual (Licence Ouverte), via la conversion de github.com/LaurentPortefaix/waistline-ciqual. Poids moyens par unité (œuf, fruit, tranche…) indicatifs et modifiables.
- **Entraînement** : photos départ / fin dans les séances, photo personnelle pour les exercices sans illustration, 382 exercices en français, tempo, RPE / tempo affichables par exercice, chrono (pause, ±1 / ±5 min), ordre des séances et des exercices modifiable, raccourci « séance en cours ».

## Version 3.1 (déc. 2026)
- **Rangs** : 25 exercices × 19 rangs (Bronze 1 → Saiyan). Seuil = référence Or 3 × (poids / 90)^0,67 × coef. sexe (famille) × coef. âge × multiplicateur (0,30 → 1,60). Performance = meilleur 1RM estimé (Epley) ; tractions / dips : calcul sur le lest. Rangs obtenus conservés (table `user_ranks`, sans modification ni suppression). Références des machines personnalisables. Désactivé avant 16 ans.
- **Progression** : case des rangs ; progression par exercice avec seulement la barre de recherche.
- **Paramètres** : sections repliables et éléments plus compacts.

## Mise à jour du cache
Après chaque modification : `python3 tools/bump_version.py <numéro>` (ajoute `?v=` à tous les imports), et mettre à jour `APP_VERSION` dans `js/config.js`.

## Version 3.2
- 5 thèmes clairs illustrés : Rose poudré (cœurs), Lavande (brins), Pêche (fruits), Sakura (fleurs), Licorne (licornes, étoiles, arc-en-ciel). Motifs dans `icons/decor/`, colorés par l'accent du thème.
- Sections repliables : le titre reste visible en haut pendant le défilement, on peut fermer sans remonter.

## Version 3.8

- Animation « nouveau record » refaite : compteur à tuiles qui défile de l'ancien au nouveau 1RM estimé (ou répétitions), chiffres modifiés en orange, gain en vert, tampon « Nouveau record ». Toucher l'écran va directement au résultat.
- 3.7.1 : fenêtres larges (ajout d'exercice pendant la séance) centrées et pleine largeur sur téléphone.

## Version 3.7 — migration 007 à lancer

- Nutrition : vraies photos à la place des pictogrammes. Aliments de base : photo libre de droits trouvée sur Wikipédia d'après le nom (mise en cache sur le téléphone) ; produits de marque : photo de l'emballage (Open Food Facts), aussi gardée dans le journal ; pictogramme en secours.
- Photo pour ses propres aliments : à la création, ou depuis « Mes aliments » (bouton appareil photo) pour l'ajouter, la changer ou la retirer. Photo réduite automatiquement (≤ 600 px).
- `supabase/migrations/007_photos_aliments.sql` : colonnes `custom_foods.image_data` et `food_logs.image_url`. L'appli fonctionne sans, mais les photos perso ne sont enregistrées qu'après la migration.

## Version 3.6

- Fin de séance : si la séance lancée depuis une séance enregistrée a changé (exercice ajouté, séries en plus ou en moins, exercice sauté), proposition de mettre à jour la séance enregistrée, changement par changement (cases vertes). Rien n'est proposé s'il n'y a aucun changement.

## Version 3.5

- Journal nutrition redessiné : grand anneau des calories (2e tour rouge en cas de dépassement), mini-anneaux protéines / glucides / lipides, repas en cartes repliables avec illustrations des aliments.

## Version 3.4

- Emblèmes de rang redessinés : hexagone biseauté avec reflet, sous-rang en chiffres romains, ailes dès Diamant, couronne et halo pour Saiyan, Super Saiyan et Ultra Instinct.
- Animation de nouveau rang : l'ancien emblème se fissure et éclate avant l'arrivée du nouveau.
- Animation « nouveau record » pendant la séance (combattant en aura) quand une série bat le meilleur 1RM estimé (ou le nombre de répétitions au poids du corps) des séances précédentes ; une fois par exercice et par séance, avant l'animation de rang. Aperçu dans Paramètres › Apparence.

## Version 3.3
- Objectif sommeil : 8 h (20 XP).
- Recherche d'aliments plein écran, grille de cartes illustrées (pictogramme selon l'aliment ou sa catégorie, photo d'emballage pour les marques).
- Sèche possible pour les mineurs : avertissement, déficit limité à 10 %, plancher à 1,4 × métabolisme de base, protéines ≤ 1,6 g/kg.
- 21 rangs : + Super Saiyan (2,75 ×) et Ultra Instinct (3,00 ×) ; échelle plus exigeante (Or 3 = 1,20 ×). Recalcul unique des rangs existants (`reset_ranks_for_new_scale`).
- Animation plein écran au déblocage (dès la série validée), son facultatif, aperçu dans Paramètres › Apparence.
- Rangs liés à la séance qui les justifie : suppression d'une séance → rangs retirés puis recalculés sur les séances restantes.
