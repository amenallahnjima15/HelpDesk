// app.js — point d'entrée JavaScript de HelpDesk SLA.
//
// Ordre de démarrage d'une page (cycle du 7.4) :
// 0. thème mémorisé posé sur <html> (DF-37 B4), ainsi que le menu réduit
//    (DF-47 ; d'office de 768 à 1 023 px, refonte R3) : la page protégée est encore masquée (gabarit.css), aucun éclair
//    de l'autre thème ni de la barre latérale entière.
// 1. maquette/gabarit.js tient lieu du filtre AuthentificationFilter et du
//    rendu serveur des JSP : garde d'accès, menu du rôle, nom de
//    l'utilisateur, message unique après redirection. Si la garde redirige,
//    rien d'autre ne démarre.
// 2. pages/gabarit.js : comportements communs (tiroir du menu, thème, fil
//    d'activité, palette et raccourcis).
// 3. le contrôleur de la page, choisi d'après body[data-page].
// 4. le panneau de démonstration (maquette seulement).
//
// Les modules de la maquette sont chargés à la demande (import dynamique) :
// app.js ne dépend statiquement d'aucun fichier de ressources/js/maquette,
// qui disparaîtra au passage aux JSP.
//
// Une erreur non rattrapée est écrite dans la console (journal de la
// maquette), puis mène à la page 500, sans détail technique (ENF-SEC-09).

import { allerVersErreurInterne } from './noyau/adresse.js';
import { preferences } from './noyau/preferences.js';
import { appliquerTheme } from './composants/theme.js';
import { appliquerMenuReduit } from './pages/gabarit.js';

/** Table des contrôleurs : nom de page -> module exportant demarrer(). */
const CONTROLEURS = {
  styleguide: './maquette/styleguide.js',
  connexion: './pages/connexion.js',
  accueil: './pages/accueil.js',
  'tickets-liste': './pages/tickets-liste.js',
  'tickets-nouveau': './pages/tickets-nouveau.js',
  'tickets-detail': './pages/tickets-detail.js',
  'tickets-action': './pages/tickets-action.js',
  supervision: './pages/supervision.js',
  rapports: './pages/rapports.js',
  'admin-utilisateurs': './pages/admin-utilisateurs.js',
  'admin-equipes': './pages/admin-equipes.js',
  'admin-categories': './pages/admin-categories.js',
  'admin-politiques-sla': './pages/admin-politiques-sla.js',
  profil: './pages/profil.js',
  deconnexion: './pages/deconnexion.js',
  erreur: './pages/erreur.js',
};

const GABARIT_MAQUETTE = './maquette/gabarit.js';
const GABARIT = './pages/gabarit.js';
const PANNEAU_MAQUETTE = './maquette/panneau-demonstration.js';

const page = document.body.dataset.page ?? '';

/** Sur la page d'erreur elle-même, on journalise seulement : jamais de boucle de redirection. */
function surErreur(erreur) {
  if (page === 'erreur') {
    console.error('Erreur inattendue sur la page d\'erreur :', erreur);
    return;
  }
  allerVersErreurInterne(erreur);
}

async function demarrer() {
  appliquerTheme(document.documentElement, preferences.lireTheme());
  appliquerMenuReduit(document.documentElement);
  const gabaritMaquette = await import(GABARIT_MAQUETTE);
  if (!gabaritMaquette.preparerPage()) return; // redirection en cours

  await (await import(GABARIT)).demarrer();

  const cheminControleur = CONTROLEURS[page];
  if (cheminControleur) await (await import(cheminControleur)).demarrer();

  if (page !== 'deconnexion') (await import(PANNEAU_MAQUETTE)).installer();
}

// Erreurs levées plus tard par un gestionnaire d'événement d'un contrôleur.
// Le navigateur les écrit déjà dans la console ; reste la page 500.
window.addEventListener('error', () => {
  if (page !== 'erreur') allerVersErreurInterne('Erreur non rattrapée (voir ci-dessus).');
});
window.addEventListener('unhandledrejection', (evenement) => surErreur(evenement.reason));

demarrer().catch(surErreur);
