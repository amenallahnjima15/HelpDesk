// gabarit.js — rendu du gabarit selon la session, propre à la maquette.
//
// Tient lieu, dans le navigateur, de ce que feront le filtre et les JSP de
// l'application A :
// - garde d'accès de chaque page (garde.decider, filtre AuthentificationFilter) ;
// - parties [data-session] montrées selon la présence d'une session
//   (futur <c:if>) ; entrées du menu [data-roles] du rôle connecté (futur
//   <c:if> sur le rôle) ; valeurs [data-session-champ] écrites par
//   textContent (futur <c:out>, ENF-SEC-05) ; aria-current sur l'entrée active ;
// - message unique déposé avant une redirection, affiché puis retiré (9.1) ;
// - fonctions complémentaires [data-complementaire] masquées (hidden) quand le
//   réglage DF-06 du panneau est décoché, avec effet immédiat, dans cet
//   onglet et les autres (signal du service de démonstration) ;
// - envoi du formulaire de déconnexion : la maquette n'a pas de serveur qui
//   accepte le POST ; elle mène à /deconnexion, qui ferme la session.
//
// Le contenu d'une page protégée (body[data-acces="protege"]) reste masqué
// par gabarit.css tant que body[data-garde="autorise"] n'est pas posé : aucun
// affichage furtif. Au retour arrière depuis le cache du navigateur
// (pageshow persisted), la garde est refaite (ENF-SEC-06).

import { session, estExpiree } from './session.js';
import { decider, MESSAGE_EXPIRATION } from './garde.js';
import { ADRESSES, estEntreeActive } from '../noyau/adresse.js';
import { zoneMessages, afficherMessage } from '../noyau/messages.js';
import { etat as etatDemonstration, surveillerChangements } from './services/demonstration.js';
import { serveur } from './serveur.js';

const cheminCourant = () => `${location.pathname}${location.search}`;

/**
 * Applique la garde à la page affichée.
 * @returns {object|null} la session valide (ou null si anonyme) quand la page
 *   peut s'afficher ; undefined si une redirection est lancée
 */
function garder() {
  const instant = session.maintenant();
  let courante = session.lire();
  const d = decider(cheminCourant(), courante, instant);

  if (d.decision === 'connexion') {
    if (courante) session.fermer();
    if (d.expiree) session.deposerMessage('information', MESSAGE_EXPIRATION);
    location.replace(d.vers);
    return undefined;
  }
  if (d.decision === 'refuser') {
    session.toucher();
    location.replace(d.vers);
    return undefined;
  }

  // Page publique : une session expirée est fermée, comme le ferait le conteneur.
  if (courante && estExpiree(courante, instant)) {
    session.fermer();
    courante = null;
  }
  // ConnexionServlet en GET : un utilisateur déjà connecté va à l'accueil (PG-01).
  if (courante && document.body.dataset.page === 'connexion') {
    location.replace(ADRESSES.accueil);
    return undefined;
  }
  return courante ? session.toucher() : null;
}

/** Retire du gabarit ce qui ne concerne pas la session ou le rôle. */
function rendre(courante) {
  const etat = courante ? 'connecte' : 'anonyme';
  for (const element of document.querySelectorAll('[data-session]')) {
    if (element.dataset.session !== etat) element.remove();
  }

  if (courante) {
    const { compte } = courante;
    for (const entree of document.querySelectorAll('[data-roles]')) {
      if (!entree.dataset.roles.split(/\s+/).includes(compte.role)) entree.remove();
    }
    for (const champ of document.querySelectorAll('[data-session-champ]')) {
      champ.textContent = String(compte[champ.dataset.sessionChamp] ?? '');
    }
    for (const lien of document.querySelectorAll('.menu-principal a[href]')) {
      if (estEntreeActive(lien.getAttribute('href'), location.pathname, location.search)) {
        lien.setAttribute('aria-current', 'page');
      }
    }
    brancherDeconnexion();
  }

  const zone = zoneMessages();
  if (zone) {
    const message = session.retirerMessage();
    if (message) afficherMessage(zone, message, { focus: message.type === 'erreur' });
  }

  document.body.dataset.etatSession = etat;
}

/**
 * Réglage DF-06 : décoché, chaque [data-complementaire] reçoit hidden (retiré
 * du flux par gabarit.css, sans trou) ; coché, hidden est retiré.
 * @param {ParentNode} [racine]
 * @param {boolean} [montrer] valeur du réglage (lue par défaut dans le service de démonstration)
 */
export function appliquerComplementaires(racine = document, montrer = etatDemonstration().complementaires) {
  for (const element of racine.querySelectorAll('[data-complementaire]')) element.hidden = !montrer;
}

/** Formulaire POST /deconnexion intercepté : la maquette mène à la page technique. */
function brancherDeconnexion() {
  for (const formulaire of document.querySelectorAll('[data-formulaire-deconnexion]')) {
    formulaire.addEventListener('submit', (evenement) => {
      evenement.preventDefault();
      location.assign(ADRESSES.deconnexion);
    });
  }
}

/** Masque la page avant sa mise en cache, puis refait la garde au retour. */
function surveillerRetourArriere(courante) {
  const compteRendu = courante?.compte.id ?? null;
  window.addEventListener('pagehide', () => {
    delete document.body.dataset.garde;
  });
  window.addEventListener('pageshow', (evenement) => {
    if (!evenement.persisted) return;
    const actuelle = session.lire();
    const d = decider(cheminCourant(), actuelle, session.maintenant());
    if (d.decision === 'autoriser' && (actuelle?.compte.id ?? null) === compteRendu) {
      if (actuelle) session.toucher();
      document.body.dataset.garde = 'autorise';
    } else {
      // Session fermée, expirée ou changée depuis : la page gardée en cache
      // est périmée ; un nouveau chargement refait garde et rendu.
      location.reload();
    }
  });
}

/**
 * Contrôle de session d'un rafraîchissement automatique (accueil) : la garde
 * est refaite sans toucher la session, car un rafraîchissement n'est pas une
 * activité de l'utilisateur (DF-26, B7). Session expirée : fermeture, message
 * d'expiration et /connexion, comme au chargement d'une page.
 * @returns {object|null} la session valide, ou null si une redirection est lancée
 */
export function verifierSessionSansActivite() {
  const courante = session.lire();
  const d = decider(cheminCourant(), courante, session.maintenant());
  if (d.decision === 'autoriser') return courante;
  if (d.decision === 'connexion') {
    if (courante) session.fermer();
    if (d.expiree) session.deposerMessage('information', MESSAGE_EXPIRATION);
  }
  location.replace(d.vers);
  return null;
}

/**
 * Filtre de session du serveur simulé (étape 17, défaut ROB-3) : la garde est
 * refaite à chaque requête, comme AuthentificationFilter devant chaque requête
 * de l'application A, POST compris. Une saisie envoyée après 30 minutes
 * d'inactivité n'écrit rien : fermeture, message d'expiration et /connexion
 * avec retour vers la page (EF-AUT-04). La session n'est pas prolongée ici :
 * les rafraîchissements automatiques passent aussi par le serveur (DF-26, B7).
 * @returns {boolean} vrai si la requête est admise
 */
function filtrerRequete() {
  const courante = session.lire();
  const d = decider(cheminCourant(), courante, session.maintenant());
  if (d.decision === 'autoriser') return true;
  if (d.decision === 'connexion') {
    if (courante) session.fermer();
    if (d.expiree) session.deposerMessage('information', MESSAGE_EXPIRATION);
  }
  location.replace(d.vers);
  return false;
}

/**
 * Prépare la page : garde, puis rendu du gabarit.
 * @returns {boolean} vrai si la page peut s'afficher, faux si une redirection est lancée
 */
export function preparerPage() {
  const courante = garder();
  if (courante === undefined) return false;
  rendre(courante);
  appliquerComplementaires();
  surveillerChangements((origine) => {
    if (origine === 'complementaires') appliquerComplementaires();
  });
  surveillerRetourArriere(courante);
  serveur.brancherFiltre(filtrerRequete);
  document.body.dataset.garde = 'autorise';
  return true;
}
