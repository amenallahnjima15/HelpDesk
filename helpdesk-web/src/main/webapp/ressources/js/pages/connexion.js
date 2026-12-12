// connexion.js — contrôleur de la page /connexion (PG-01 ; EF-AUT-01 ; ENF-SEC-07).
//
// Le formulaire part en POST vers /connexion. La maquette intercepte l'envoi
// et joue le rôle de ConnexionServlet (7.4) :
// - deux champs obligatoires, contrôlés avant tout appel ;
// - comptes.authentifier : succès -> session ouverte, redirection vers la page
//   demandée avant la connexion (paramètre « retour », nettoyé) ou l'accueil ;
// - échec, quelle qu'en soit la cause (compte inconnu, inactif, mot de passe
//   faux) : un seul message, formulaire réaffiché, adresse conservée, mot de
//   passe vidé, focus sur le message ;
// - serveur indisponible : message d'indisponibilité.

import { authentifier } from '../maquette/services/comptes.js';
import { session } from '../maquette/session.js';
import { lireRetour, allerVersErreurInterne } from '../noyau/adresse.js';
import { zoneMessages, afficherMessage, viderMessages } from '../noyau/messages.js';
import { definirEnCours, estInactif } from '../composants/bouton.js';
import { creerIcone } from '../composants/icone.js';
import { initialiserAffichageMotDePasse } from '../composants/champ.js';

export const MESSAGE_INDISPONIBLE = 'Le service est momentanément indisponible. Réessayez dans un instant.';

/**
 * Messages des champs vides, affichés près du champ (9.1).
 * Décision DF-25 : le cahier ne fixe pas ces textes ; retenus tels quels.
 */
const CHAMPS_OBLIGATOIRES = Object.freeze({
  email: 'Saisissez votre adresse électronique.',
  motDePasse: 'Saisissez votre mot de passe.',
});

function afficherErreurChamp(formulaire, nom, texte) {
  const controle = formulaire.elements.namedItem(nom);
  const zone = formulaire.querySelector(`[data-erreur-champ="${nom}"]`);
  if (!controle || !zone) return;
  if (texte) {
    const libelle = document.createElement('span');
    libelle.textContent = texte;
    zone.replaceChildren(creerIcone('exclamation'), libelle);
    zone.hidden = false;
    controle.setAttribute('aria-invalid', 'true');
  } else {
    zone.replaceChildren();
    zone.hidden = true;
    controle.removeAttribute('aria-invalid');
  }
}

export function demarrer() {
  const formulaire = document.querySelector('[data-formulaire-connexion]');
  if (!formulaire) return;
  const bouton = formulaire.querySelector('button[type="submit"]');
  const zone = zoneMessages();
  // Refonte R7 : bouton « Afficher le mot de passe » (aria-pressed), sans autre effet.
  initialiserAffichageMotDePasse(formulaire);

  formulaire.addEventListener('submit', async (evenement) => {
    evenement.preventDefault();
    if (estInactif(bouton)) return;

    const email = formulaire.elements.namedItem('email');
    const motDePasse = formulaire.elements.namedItem('motDePasse');
    const valeurs = { email: email.value.trim(), motDePasse: motDePasse.value };

    let premierFautif = null;
    for (const [nom, texte] of Object.entries(CHAMPS_OBLIGATOIRES)) {
      const vide = valeurs[nom] === '';
      afficherErreurChamp(formulaire, nom, vide ? texte : null);
      if (vide && !premierFautif) premierFautif = formulaire.elements.namedItem(nom);
    }
    if (premierFautif) {
      viderMessages(zone);
      premierFautif.focus();
      return;
    }

    definirEnCours(bouton, true);
    try {
      const compte = await authentifier(valeurs.email, valeurs.motDePasse);
      session.ouvrir(compte);
      location.assign(lireRetour(location.search));
    } catch (erreur) {
      definirEnCours(bouton, false);
      let texte;
      if (erreur?.code === 'IDENTIFIANTS_INVALIDES') texte = erreur.message;
      else if (erreur?.code === 'SERVEUR_INDISPONIBLE') texte = MESSAGE_INDISPONIBLE;
      else {
        allerVersErreurInterne(erreur);
        return;
      }
      motDePasse.value = '';
      afficherMessage(zone, { type: 'erreur', texte }, { focus: true });
    }
  });
}
