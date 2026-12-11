// profil.js — contrôleur de PG-13, Mon profil (EF-AUT-05, décision DF-37 B1).
//
// Fiche en lecture (nom, prénom, adresse, rôle, équipe, service) relue par le
// service des comptes. Changement du mot de passe (fonction C, bloc
// data-complementaire) : POST intercepté, service changerMotDePasse, message
// « Mot de passe modifié. » déposé puis redirection vers /app/profil, qui
// l'affiche une fois (E5) ; la session n'est pas touchée (PG-13). Refus :
// message près de chaque champ et résumé ; les trois champs sont vidés, car
// un mot de passe n'est jamais réaffiché (E10). Aucune règle ici : contrôles
// et messages viennent du service.

import { profil, changerMotDePasse } from '../maquette/services/comptes.js';
import { $, texte, texteAdresse, brancherEnvoi, utilisateurConnecte, traiterErreurChargement, lireSaisie } from './administration.js';
import { initiales } from '../composants/pastille.js';

/** Adresse de PG-13 (9.2) : retour après l'envoi. */
export const ADRESSE_PROFIL = '/app/profil';

/** Texte de l'équipe : son nom, ou « Aucune » (RG-REF-03 : seuls les techniciens en ont une). */
export const texteEquipe = (compte) => compte.equipe?.nom ?? 'Aucune';

/** Texte du service : le service, ou « Non renseigné ». */
export const texteService = (compte) => (compte.service ? compte.service : 'Non renseigné');

export async function demarrer() {
  const corps = $('[data-profil]');
  const utilisateur = utilisateurConnecte();
  let compte;
  try {
    compte = await profil(utilisateur);
  } catch (erreur) {
    traiterErreurChargement(erreur, () => location.reload());
    return;
  }
  texte(corps, 'nom', compte.nom);
  texte(corps, 'prenom', compte.prenom);
  texteAdresse(corps, 'email', compte.email);
  texte(corps, 'roleLibelle', compte.roleLibelle);
  texte(corps, 'equipe', texteEquipe(compte));
  texte(corps, 'service', texteService(compte));
  // En-tête d'identité (refonte R5) : prénom et nom, initiales décoratives (aria-hidden).
  const nomComplet = `${compte.prenom} ${compte.nom}`;
  texte(corps, 'nomComplet', nomComplet);
  $('[data-avatar]', corps).textContent = initiales(nomComplet);
  corps.hidden = false;
  corps.removeAttribute('aria-busy');

  const vue = $('[data-vue-mot-de-passe]');
  const formulaire = $('[data-formulaire-mot-de-passe]', vue);
  const viderMotsDePasse = () => {
    for (const champ of formulaire.querySelectorAll('input[type="password"]')) champ.value = '';
  };
  brancherEnvoi(formulaire, {
    vue,
    envoyer: async () => {
      const saisie = lireSaisie(formulaire);
      try {
        return await changerMotDePasse(utilisateur, saisie.motDePasseActuel, saisie.nouveauMotDePasse, saisie.confirmation);
      } catch (erreur) {
        viderMotsDePasse(); // jamais réaffiché (E10)
        throw erreur;
      }
    },
    succes: (resultat) => resultat.message,
    adresse: ADRESSE_PROFIL,
  });
}
