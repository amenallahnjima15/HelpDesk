// Cette table préfigure le mapping des servlets de l'application A
// (cahier des charges, chapitre 7.3 ; inventaire des pages, 9.2) : une
// adresse, une vue. Les adresses ne changent jamais (DF-04).
//
// Champs d'une entrée :
// - adresse            : adresse publique, identique dans la future version JSP ;
// - vue                : chemin de la vue depuis la racine webapp (sous /WEB-INF/vues/) ;
// - page               : valeur attendue de body[data-page], clé du contrôleur de page ;
// - servlet            : servlet de l'application A qui servira l'adresse (7.3) ;
// - statut             : code HTTP de la réponse (200 par défaut) ; pages d'erreur ;
// - maquetteSeulement  : vraie si la page n'existera pas dans l'application A ;
// - redirection        : adresse cible d'une redirection 302 (entrée sans vue).
//
// Le contrôle d'accès (filtre AuthentificationFilter) n'est pas ici : il est
// simulé dans le navigateur par ressources/js/maquette/garde.js (DF-23).

/** Vue des pages d'erreur (PG-14), servie aussi pour toute adresse inconnue, en 404. */
export const VUE_ERREUR = '/WEB-INF/vues/erreur.html';

export const routes = [
  // ConnexionServlet (7.3).
  { adresse: '/connexion', vue: '/WEB-INF/vues/connexion.html', page: 'connexion', servlet: 'ConnexionServlet' },
  { adresse: '/deconnexion', vue: '/WEB-INF/vues/deconnexion.html', page: 'deconnexion', servlet: 'ConnexionServlet' },

  // Pages authentifiées (/app/*).
  { adresse: '/app/accueil', vue: '/WEB-INF/vues/accueil.html', page: 'accueil', servlet: 'AccueilServlet' },
  // Quatre vues de la liste par le paramètre « vue » (DF-24) : mes-demandes,
  // mes-tickets, file-equipe, tous.
  { adresse: '/app/tickets', vue: '/WEB-INF/vues/tickets/liste.html', page: 'tickets-liste', servlet: 'TicketListeServlet' },
  { adresse: '/app/tickets/nouveau', vue: '/WEB-INF/vues/tickets/nouveau.html', page: 'tickets-nouveau', servlet: 'TicketCreationServlet' },
  { adresse: '/app/tickets/detail', vue: '/WEB-INF/vues/tickets/detail.html', page: 'tickets-detail', servlet: 'TicketDetailServlet' },
  { adresse: '/app/tickets/action', vue: '/WEB-INF/vues/tickets/action.html', page: 'tickets-action', servlet: 'TicketActionServlet' },
  { adresse: '/app/supervision', vue: '/WEB-INF/vues/supervision.html', page: 'supervision', servlet: 'SupervisionServlet' },
  { adresse: '/app/rapports', vue: '/WEB-INF/vues/rapports.html', page: 'rapports', servlet: 'RapportServlet' },
  { adresse: '/app/profil', vue: '/WEB-INF/vues/profil.html', page: 'profil', servlet: 'ProfilServlet' },
  { adresse: '/app/admin/utilisateurs', vue: '/WEB-INF/vues/admin/utilisateurs.html', page: 'admin-utilisateurs', servlet: 'AdminUtilisateurServlet' },
  { adresse: '/app/admin/equipes', vue: '/WEB-INF/vues/admin/equipes.html', page: 'admin-equipes', servlet: 'AdminReferentielServlet' },
  { adresse: '/app/admin/categories', vue: '/WEB-INF/vues/admin/categories.html', page: 'admin-categories', servlet: 'AdminReferentielServlet' },
  { adresse: '/app/admin/politiques-sla', vue: '/WEB-INF/vues/admin/politiques-sla.html', page: 'admin-politiques-sla', servlet: 'AdminReferentielServlet' },

  // Pages d'erreur (PG-14) : future déclaration <error-page> de web.xml.
  { adresse: '/erreur/403', vue: VUE_ERREUR, page: 'erreur', statut: 403 },
  { adresse: '/erreur/404', vue: VUE_ERREUR, page: 'erreur', statut: 404 },
  { adresse: '/erreur/500', vue: VUE_ERREUR, page: 'erreur', statut: 500 },

  // Outil de la maquette.
  {
    adresse: '/styleguide',
    vue: '/WEB-INF/vues/outils/styleguide.html',
    page: 'styleguide',
    maquetteSeulement: true,
  },

  // Racine : l'accueil ; sans session, la garde renvoie vers la connexion.
  { adresse: '/', redirection: '/app/accueil' },
];

/** Renvoie l'entrée correspondant exactement à l'adresse, ou undefined. */
export function trouverRoute(adresse) {
  return routes.find((route) => route.adresse === adresse);
}
