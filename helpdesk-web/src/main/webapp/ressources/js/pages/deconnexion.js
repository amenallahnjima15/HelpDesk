// deconnexion.js — contrôleur de la page technique /deconnexion (EF-AUT-02).
//
// Tient lieu du POST /deconnexion de ConnexionServlet : la session est fermée,
// le message « Vous êtes déconnecté. » est déposé, puis redirection vers
// /connexion. location.replace : la page technique ne reste pas dans
// l'historique.
// Décision DF-25 : ce message est une confirmation (role="status") ; le
// message d'expiration (garde.js) est une information.

import { session } from '../maquette/session.js';
import { ADRESSES } from '../noyau/adresse.js';

export const MESSAGE_DECONNEXION = 'Vous êtes déconnecté.';

export function demarrer() {
  session.fermer();
  session.deposerMessage('confirmation', MESSAGE_DECONNEXION);
  location.replace(ADRESSES.connexion);
}
