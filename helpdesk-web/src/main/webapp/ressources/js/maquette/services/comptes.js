// comptes.js — service simulé des comptes (futur service d'authentification de
// l'application A, ConnexionServlet, 7.3).
//
// L'adresse électronique identifie le compte, sans distinction de casse
// (RG-REF-01). La maquette compare le mot de passe en clair : l'application A
// comparera l'empreinte BCrypt (RG-REF-02, ENF-SEC-01).
//
// Requête du catalogue 7.6 servie ici : Q01.

import { magasin as magasinParDefaut } from '../donnees/magasin.js';
import { serveur as serveurParDefaut } from '../serveur.js';
import { horloge as horlogeParDefaut } from '../horloge.js';
import { refus } from './tickets.js';
import { vueCompte } from './referentiels.js';

/** Échec de connexion : un seul message, quelle qu'en soit la cause (ENF-SEC-07, TF-02). */
const ECHEC_CONNEXION = Object.freeze(refus('IDENTIFIANTS_INVALIDES', 'ENF-SEC-07', 'Adresse électronique ou mot de passe incorrect.'));

const normaliser = (email) => String(email ?? '').trim().toLowerCase();

/**
 * Crée le service des comptes.
 * @param {{ magasin?: object, serveur?: object, horloge?: object }} [dependances]
 */
export function creerServiceComptes({ magasin = magasinParDefaut, serveur = serveurParDefaut, horloge = horlogeParDefaut } = {}) {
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

  return Object.freeze({ trouverParEmail, authentifier });
}

const service = creerServiceComptes();

export const { trouverParEmail, authentifier } = service;
