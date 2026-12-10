// comptes.js — service simulé des comptes (futur service d'authentification de
// l'application A, ConnexionServlet, 7.3).
//
// L'adresse électronique identifie le compte, sans distinction de casse
// (RG-REF-01). La maquette compare le mot de passe en clair : l'application A
// comparera l'empreinte BCrypt (RG-REF-02, ENF-SEC-01).
//
// Requête du catalogue 7.6 servie ici : Q01.
// PG-13 (Mon profil, DF-37 B1) : profil et changerMotDePasse (EF-AUT-05, C).

import { magasin as magasinParDefaut } from '../donnees/magasin.js';
import { serveur as serveurParDefaut } from '../serveur.js';
import { horloge as horlogeParDefaut } from '../horloge.js';
import { changements as changementsParDefaut } from '../changements.js';
import { validerMotDePasse } from '../../domaine/validation.js';
import { refus, compteConnecte } from './tickets.js';
import { vueCompte } from './referentiels.js';

/** Échec de connexion : un seul message, quelle qu'en soit la cause (ENF-SEC-07, TF-02). */
const ECHEC_CONNEXION = Object.freeze(refus('IDENTIFIANTS_INVALIDES', 'ENF-SEC-07', 'Adresse électronique ou mot de passe incorrect.'));

const normaliser = (email) => String(email ?? '').trim().toLowerCase();

/** Messages du changement de mot de passe, près des champs (PG-13, DF-37 B1). */
export const MESSAGES_MOT_DE_PASSE = Object.freeze({
  actuelIncorrect: 'Mot de passe actuel incorrect.',
  regle: 'Au moins 8 caractères, dont une lettre et un chiffre.', // RG-REF-02
  identique: 'Le nouveau mot de passe doit différer de l’actuel.',
  confirmation: 'La confirmation ne correspond pas.',
  succes: 'Mot de passe modifié.',
});

/**
 * Contrôles de PG-13, champ par champ : actuel exact ; nouveau conforme à
 * RG-REF-02 ; différent de l'actuel ; confirmation identique.
 * @param {string} enregistre mot de passe du compte
 * @param {{ motDePasseActuel?: string, nouveauMotDePasse?: string, confirmation?: string }} saisie
 * @returns {Record<string, string>} message par champ (vide : saisie acceptée)
 */
export function controlerChangementMotDePasse(enregistre, { motDePasseActuel, nouveauMotDePasse, confirmation } = {}) {
  const actuel = String(motDePasseActuel ?? '');
  const nouveau = String(nouveauMotDePasse ?? '');
  const erreurs = {};
  if (actuel !== enregistre) erreurs.motDePasseActuel = MESSAGES_MOT_DE_PASSE.actuelIncorrect;
  if (!validerMotDePasse(nouveau).valide) erreurs.nouveauMotDePasse = MESSAGES_MOT_DE_PASSE.regle;
  // Comparé au mot de passe enregistré, seulement si l'actuel est exact :
  // un actuel faux ne doit rien apprendre sur l'enregistré.
  else if (!erreurs.motDePasseActuel && nouveau === enregistre) erreurs.nouveauMotDePasse = MESSAGES_MOT_DE_PASSE.identique;
  if (String(confirmation ?? '') !== nouveau) erreurs.confirmation = MESSAGES_MOT_DE_PASSE.confirmation;
  return erreurs;
}

/**
 * Crée le service des comptes.
 * @param {{ magasin?: object, serveur?: object, horloge?: object, changements?: object }} [dependances]
 */
export function creerServiceComptes({
  magasin = magasinParDefaut,
  serveur = serveurParDefaut,
  horloge = horlogeParDefaut,
  changements = changementsParDefaut,
} = {}) {
  /**
   * Q01 — Compte par adresse électronique (RG-REF-01) : sans distinction de
   * casse ; null si aucun compte ne porte cette adresse.
   * @param {string} email
   * @returns {Promise<object|null>} compte, sans mot de passe
   */
  function trouverParEmail(email) {
    return serveur.appeler(() => {
      const donnees = magasin.lire();
      const u = donnees.utilisateurs.find((x) => x.email === normaliser(email));
      return u ? vueCompte(donnees, u) : null;
    });
  }

  /**
   * Connexion (EF-AUT-01, PG-01) : compte trouvé par Q01, actif (RG-REF-04),
   * mot de passe exact ; enregistre la dernière connexion (5.2). Tout échec
   * donne le même refus IDENTIFIANTS_INVALIDES (ENF-SEC-07).
   * @param {string} email
   * @param {string} motDePasse
   * @returns {Promise<object>} compte connecté, sans mot de passe
   */
  function authentifier(email, motDePasse) {
    return serveur.appeler(() => magasin.modifier((donnees) => {
      const u = donnees.utilisateurs.find((x) => x.email === normaliser(email));
      if (!u || !u.actif || u.motDePasse !== String(motDePasse ?? '')) throw ECHEC_CONNEXION;
      u.derniereConnexion = horloge.maintenant();
      return vueCompte(donnees, u);
    }));
  }

  /**
   * Fiche de PG-13 : nom, prénom, adresse, rôle, équipe, service, en lecture,
   * relus dans les données (jamais le mot de passe).
   * @param {{ id: number }} utilisateur compte connecté
   * @returns {Promise<object>}
   */
  function profil(utilisateur) {
    return serveur.appeler(() => {
      const donnees = magasin.lire();
      return vueCompte(donnees, compteConnecte(donnees, utilisateur));
    });
  }

  /**
   * Changement de son mot de passe (EF-AUT-05, PG-13) : contrôles de
   * controlerChangementMotDePasse, refus VALIDATION avec un message par champ ;
   * une seule écriture (tout ou rien), puis le signal de changement. La session
   * n'est pas touchée : elle reste ouverte (PG-13). La maquette garde le mot de
   * passe en clair (DF-21) ; l'application A n'en gardera que l'empreinte
   * BCrypt (RG-REF-02).
   * @param {{ id: number }} utilisateur compte connecté
   * @param {string} motDePasseActuel
   * @param {string} nouveauMotDePasse
   * @param {string} confirmation
   * @returns {Promise<{ message: string }>}
   */
  function changerMotDePasse(utilisateur, motDePasseActuel, nouveauMotDePasse, confirmation) {
    return serveur.appeler(() => {
      const resultat = magasin.modifier((donnees) => {
        const u = compteConnecte(donnees, utilisateur);
        const erreurs = controlerChangementMotDePasse(u.motDePasse, { motDePasseActuel, nouveauMotDePasse, confirmation });
        if (Object.keys(erreurs).length > 0) {
          throw refus('VALIDATION', 'RG-REF-02', 'Le mot de passe n’est pas modifié : corrigez les champs signalés.', erreurs);
        }
        u.motDePasse = String(nouveauMotDePasse);
        return { message: MESSAGES_MOT_DE_PASSE.succes };
      });
      changements.signaler('donnees');
      return resultat;
    });
  }

  return Object.freeze({ trouverParEmail, authentifier, profil, changerMotDePasse });
}

const service = creerServiceComptes();

export const { trouverParEmail, authentifier, profil, changerMotDePasse } = service;
