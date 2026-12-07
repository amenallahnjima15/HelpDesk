// Cette table préfigure le mapping des servlets de l'application A
// (cahier des charges, chapitre 7.3) : une adresse, une vue.
//
// Champs d'une entrée :
// - adresse            : adresse publique, identique dans la future version JSP ;
// - vue                : chemin de la vue depuis la racine webapp (sous /WEB-INF/vues/) ;
// - page               : valeur attendue de body[data-page], clé du contrôleur de page ;
// - maquetteSeulement  : vraie si la page n'existera pas dans l'application A ;
// - redirection        : adresse cible d'une redirection 302 (entrée sans vue).

export const routes = [
  {
    adresse: '/styleguide',
    vue: '/WEB-INF/vues/outils/styleguide.html',
    page: 'styleguide',
    maquetteSeulement: true,
  },
  // Deviendra une redirection vers /connexion à l'étape 6.
  { adresse: '/', redirection: '/styleguide' },
];

/** Renvoie l'entrée correspondant exactement à l'adresse, ou undefined. */
export function trouverRoute(adresse) {
  return routes.find((route) => route.adresse === adresse);
}
