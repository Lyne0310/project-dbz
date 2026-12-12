// Illustration de chaque aliment : pictogramme choisi d'après le nom (le plus précis
// possible), sinon d'après la catégorie CIQUAL. Les produits de marque gardent la
// photo de leur emballage quand Open Food Facts en fournit une.
const BY_NAME = [
  [/(^|[\s,(])(oeuf|œuf)/, '🥚'], [/poulet|dinde|volaille|chapon|pintade/, '🍗'], [/\bboeuf|bœuf|steak|veau|bavette|entrecôte|rumsteck|faux-filet|hamburger|haché/, '🥩'],
  [/porc|jambon|lardon|bacon|saucisse|chipolata|merguez|saucisson|chorizo|rillette|pâté|boudin/, '🥓'], [/agneau|mouton|gigot/, '🍖'],
  [/saumon|thon|cabillaud|colin|merlu|sardine|maquereau|truite|poisson|lieu|sole|bar\b|dorade|hareng|anchois|surimi/, '🐟'],
  [/crevette|gambas|langoustine|homard|crabe/, '🦐'], [/moule|huître|coquille|calamar|poulpe|seiche/, '🦪'],
  [/\briz\b|risotto/, '🍚'], [/pâtes|spaghetti|macaroni|tagliatelle|penne|lasagne|ravioli|nouille/, '🍝'], [/pain|baguette|brioche|biscotte|toast|bagel|pita/, '🍞'],
  [/croissant|viennoiserie|pain au chocolat|chocolatine/, '🥐'], [/pizza/, '🍕'], [/burger/, '🍔'], [/sandwich|wrap|kebab|panini/, '🥪'], [/frite/, '🍟'],
  [/pomme de terre|patate|purée de pomme de terre|gnocchi/, '🥔'], [/patate douce/, '🍠'], [/céréale|muesli|granola|flocon d'avoine|avoine|porridge/, '🥣'],
  [/quinoa|boulgour|semoule|couscous|blé|épeautre|orge|sarrasin|millet|\bmil\b/, '🌾'], [/maïs/, '🌽'], [/crêpe|galette|pancake|gaufre/, '🥞'],
  [/lait\b|lait demi|lait entier|lait écrémé|lait de/, '🥛'], [/yaourt|skyr|fromage blanc|petit-suisse|petit suisse|faisselle|dessert lacté/, '🥣'],
  [/fromage|emmental|comté|camembert|brie|mozzarella|chèvre|roquefort|parmesan|feta|raclette|gruyère|cheddar|reblochon/, '🧀'], [/beurre/, '🧈'],
  [/glace|sorbet|crème glacée/, '🍨'], [/chocolat|cacao|nutella|pâte à tartiner/, '🍫'], [/gâteau|cake|tarte|pâtisserie|éclair|mousse|muffin|brownie|cookie|biscuit|madeleine/, '🍰'],
  [/bonbon|confiserie|guimauve|réglisse/, '🍬'], [/miel/, '🍯'], [/confiture|marmelade|compote/, '🫙'], [/sucre/, '🧂'],
  [/banane/, '🍌'], [/pomme\b|pomme,/, '🍎'], [/\bpoires?\b/, '🍐'], [/orange|clémentine|mandarine|pamplemousse/, '🍊'], [/citron/, '🍋'], [/fraise/, '🍓'],
  [/raisin/, '🍇'], [/pastèque/, '🍉'], [/melon/, '🍈'], [/ananas/, '🍍'], [/mangue/, '🥭'], [/cerise/, '🍒'], [/pêche|nectarine|abricot/, '🍑'],
  [/kiwi/, '🥝'], [/myrtille|framboise|mûre|cassis|groseille|fruits rouges/, '🫐'], [/noix de coco|coco/, '🥥'], [/avocat/, '🥑'], [/datte|figue|pruneau/, '🫐'],
  [/tomate/, '🍅'], [/carotte/, '🥕'], [/brocoli|chou-fleur|chou /, '🥦'], [/salade|laitue|mâche|roquette|épinard|endive|poireau|blette|céleri|fenouil/, '🥬'], [/concombre|cornichon|courgette/, '🥒'],
  [/aubergine/, '🍆'], [/poivron|piment/, '🫑'], [/oignon|échalote/, '🧅'], [/ail\b/, '🧄'], [/champignon/, '🍄'], [/haricot vert|petits pois|pois gourmand/, '🫛'],
  [/lentille|pois chiche|haricot|fève|soja|tofu|tempeh/, '🫘'], [/amande|noix|noisette|cacahuète|arachide|pistache|cajou|graine|sésame|chia|lin/, '🥜'],
  [/huile|olive/, '🫒'], [/soupe|potage|velouté|bouillon/, '🍲'], [/sauce|ketchup|mayonnaise|moutarde|vinaigrette|pesto/, '🥫'],
  [/café|expresso/, '☕'], [/thé|infusion|tisane/, '🍵'], [/jus/, '🧃'], [/soda|cola|limonade|boisson gazeuse|sirop/, '🥤'], [/^eau\b|^eaux?\b|eau (minérale|de source|du robinet|gazeuse|plate)/, '💧'],
  [/bière/, '🍺'], [/vin\b|champagne/, '🍷'], [/whisky|rhum|vodka|pastis|liqueur|apéritif|eau de vie|cocktail/, '🥃'],
  [/whey|protéine|isolat|caséine|créatine|bcaa|gainer|complément/, '💪'], [/barre/, '🍫'], [/chips|biscuit apéritif|crackers|tortilla/, '🥨'], [/sushi|maki/, '🍣'],
];
const BY_CAT = [
  [/légume|salade|crudité/, '🥗'], [/fruit à coque|oléagineu/, '🥜'], [/fruit/, '🍎'], [/viande|volaille/, '🍗'], [/charcuterie/, '🥓'],
  [/poisson|mer|crustacé|mollusque/, '🐟'], [/oeuf/, '🥚'], [/lait|laitier/, '🥛'], [/fromage/, '🧀'], [/pâte|riz|céréale/, '🍚'], [/pain/, '🍞'],
  [/pomme de terre|tubercule/, '🥔'], [/légumineuse/, '🫘'], [/plat|pizza|tarte|sandwich|feuillet/, '🍽️'], [/soupe/, '🍲'], [/sauce|aide culinaire|condiment|herbe|épice/, '🥫'],
  [/biscuit|gâteau|pâtisserie|viennoiserie|dessert/, '🍰'], [/chocolat|confiserie|sucre|confiture/, '🍬'], [/glace|sorbet/, '🍨'],
  [/eau/, '💧'], [/alcool/, '🍷'], [/boisson/, '🥤'], [/huile|graisse|beurre/, '🫒'],
];

export function foodEmoji(f) {
  const n = String(f.name || '').toLowerCase();
  for (const [re, e] of BY_NAME) if (re.test(n)) return e;
  const c = String(f.brand || '').toLowerCase();
  for (const [re, e] of BY_CAT) if (re.test(c)) return e;
  return '🍽️';
}
