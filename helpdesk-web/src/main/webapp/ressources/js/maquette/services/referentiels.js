// referentiels.js — service simulé des référentiels : comptes, équipes,
// catégories, politiques SLA (futurs services d'administration de l'application A).
//
// Lecture seule à cette étape ; les écritures d'administration viendront à
// l'étape 14. Le mot de passe n'apparaît dans aucun objet de vue.
//
// Requête du catalogue 7.6 servie ici : Q15.

import { Role, TypeTicket, Priorite } from '../../domaine/enumerations.js';
import { peut } from '../../domaine/permissions.js';
import { formaterDateHeure, formaterDuree } from '../../noyau/format.js';
import { magasin as magasinParDefaut } from '../donnees/magasin.js';
import { serveur as serveurParDefaut } from '../serveur.js';
import { compteConnecte, refus } from './tickets.js';

const texteDate = (iso) => (iso ? formaterDateHeure(iso) : null);

/**
 * Compte affiché (PG-09) : sans mot de passe.
 * @param {object} donnees
 * @param {object} u ligne utilisateur
 * @returns {object}
 */
export function vueCompte(donnees, u) {
  const equipe = donnees.equipes.find((e) => e.id === u.equipeId);
  return {
    id: u.id,
    nom: u.nom,
    prenom: u.prenom,
    nomComplet: `${u.prenom} ${u.nom}`,
    email: u.email,
    role: u.role,
    roleLibelle: Role[u.role],
    equipe: equipe ? { id: equipe.id, nom: equipe.nom } : null,
    service: u.service,
    telephone: u.telephone,
    actif: u.actif,
    dateCreation: u.dateCreation,
    dateCreationTexte: texteDate(u.dateCreation),
    derniereConnexion: u.derniereConnexion,
    derniereConnexionTexte: texteDate(u.derniereConnexion),
  };
}

/**
 * Crée le service des référentiels.
 * @param {{ magasin?: object, serveur?: object }} [dependances]
 */
export function creerServiceReferentiels({ magasin = magasinParDefaut, serveur = serveurParDefaut } = {}) {
  /** Lecture par un compte connecté, avec contrôle d'une ligne de la matrice 2.4. */
  function lirePour(utilisateur, fonction) {
    const donnees = magasin.lire();
    const u = compteConnecte(donnees, utilisateur);
    if (fonction && !peut(u, fonction)) throw refus('ACCES_REFUSE', '2.4', 'Cette page n’est pas accessible à votre rôle.');
    return donnees;
  }

  const nombreDeTickets = (donnees, categorieId) => donnees.tickets.filter((t) => t.categorieId === categorieId).length;

  /**
   * Comptes de l'application (PG-09, RG-REF-01 à 04) : administrateur seulement.
   * @param {{ id: number }} utilisateur
   * @returns {Promise<object[]>} par rôle puis par nom
   */
  function listerUtilisateurs(utilisateur) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, 'GERER_REFERENTIELS');
      const ordre = Object.keys(Role);
      return donnees.utilisateurs
        .slice()
        .sort((a, b) => ordre.indexOf(a.role) - ordre.indexOf(b.role) || a.nom.localeCompare(b.nom, 'fr'))
        .map((u) => vueCompte(donnees, u));
    });
  }

  /**
   * Équipes (PG-10, RG-REF-06) : lisibles par tout compte connecté, pour le
   * transfert (T13) et les filtres (PG-03, PG-07).
   * @param {{ id: number }} utilisateur
   * @returns {Promise<{ id: number, nom: string, description: string, niveau: number, actif: boolean }[]>}
   */
  function listerEquipes(utilisateur) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, null);
      return donnees.equipes.map((e) => ({ ...e }));
    });
  }

  /**
   * Catégories (PG-04, PG-11, RG-TYP-02, RG-REF-05) : lisibles par tout compte
   * connecté (matrice 2.4) ; `actives` ne garde que celles proposées à la
   * déclaration. L'administrateur reçoit aussi le nombre de tickets de chaque
   * catégorie (Q15), qui décide entre suppression et désactivation.
   * @param {{ id: number }} utilisateur
   * @param {{ actives?: boolean }} [options]
   * @returns {Promise<object[]>} par type puis par nom
   */
  function listerCategories(utilisateur, { actives = false } = {}) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, 'LIRE_CATEGORIES_API');
      const u = compteConnecte(donnees, utilisateur);
      const admin = peut(u, 'GERER_REFERENTIELS');
      const ordre = Object.keys(TypeTicket);
      return donnees.categories
        .filter((c) => !actives || c.actif)
        .sort((a, b) => ordre.indexOf(a.type) - ordre.indexOf(b.type) || a.nom.localeCompare(b.nom, 'fr'))
        .map((c) => {
          const equipe = donnees.equipes.find((e) => e.id === c.equipeDefautId);
          return {
            id: c.id,
            nom: c.nom,
            description: c.description,
            type: c.type,
            typeLibelle: TypeTicket[c.type],
            equipeDefaut: { id: equipe.id, nom: equipe.nom },
            actif: c.actif,
            ...(admin ? { nbTickets: nombreDeTickets(donnees, c.id) } : {}),
          };
        });
    });
  }

  /**
   * Q15 — Nombre de tickets d'une catégorie (RG-REF-05) : administrateur seulement.
   * @param {{ id: number }} utilisateur
   * @param {number} categorieId
   * @returns {Promise<number>}
   */
  function compterTicketsCategorie(utilisateur, categorieId) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, 'GERER_REFERENTIELS');
      const categorie = donnees.categories.find((c) => String(c.id) === String(categorieId));
      if (!categorie) throw refus('INTROUVABLE', 'RG-REF-05', 'Cette catégorie est introuvable.');
      return nombreDeTickets(donnees, categorie.id);
    });
  }

  /**
   * Politiques SLA en vigueur (PG-12, RG-SLA-01, RG-REF-07) : responsable en
   * lecture seule, administrateur (matrice 2.4). De Critique à Basse.
   * @param {{ id: number }} utilisateur
   * @returns {Promise<object[]>}
   */
  function listerPolitiques(utilisateur) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, 'LIRE_POLITIQUES');
      const ordre = Object.keys(Priorite);
      return donnees.politiquesSla
        .slice()
        .sort((a, b) => ordre.indexOf(a.priorite) - ordre.indexOf(b.priorite))
        .map((p) => ({
          ...p,
          prioriteLibelle: Priorite[p.priorite],
          delaiPriseEnChargeTexte: formaterDuree(p.delaiPriseEnChargeMin),
          delaiResolutionTexte: formaterDuree(p.delaiResolutionMin),
          dateModificationTexte: texteDate(p.dateModification),
        }));
    });
  }

  return Object.freeze({ listerUtilisateurs, listerEquipes, listerCategories, compterTicketsCategorie, listerPolitiques });
}

const service = creerServiceReferentiels();

export const { listerUtilisateurs, listerEquipes, listerCategories, compterTicketsCategorie, listerPolitiques } = service;
