// activite.js — service simulé du fil d'activité et de la recherche de la
// palette de commandes (décision DF-37, B2 et B3 ; améliorations intégrées).
//
// Le fil est calculé à chaque appel depuis l'historique des tickets
// (RG-TRA-01, RG-TRA-02) et leurs échéances : aucune table nouvelle, aucune
// messagerie (hypothèse H-04 : aucun serveur de messagerie). Dans
// l'application A, ce sera une requête de lecture sur historique_ticket,
// sans écriture. L'état « lu » n'est pas ici : il reste dans le navigateur
// (noyau/preferences.js, B6).
//
// La recherche de la palette réutilise la sélection de la liste PG-03
// (selectionnerTickets, Q16) avec le même cloisonnement : seules les vues de
// la liste permises au rôle, et le périmètre RG-TIC-07 de chacune.

import { ActionHistorique, StatutTicket } from '../../domaine/enumerations.js';
import { etatResolution, etatPriseEnCharge, comparerInstants } from '../../domaine/sla.js';
import { voitTicket } from '../../domaine/permissions.js';
import { longueurSaisie } from '../../domaine/validation.js';
import { formaterDateHeure } from '../../noyau/format.js';
import { magasin as magasinParDefaut } from '../donnees/magasin.js';
import { serveur as serveurParDefaut } from '../serveur.js';
import { horloge as horlogeParDefaut } from '../horloge.js';
import { nomComplet } from './selections.js';
import { compteConnecte, selectionnerTickets, LONGUEUR_RECHERCHE } from './tickets.js';

/** Nombre d'événements du fil (B2). */
export const EVENEMENTS_FIL = 20;
/** Nombre de tickets proposés par la palette (B3). */
export const TICKETS_PALETTE = 8;
/** Auteur affiché d'une ligne d'historique sans auteur (RG-TRA-02). */
export const AUTEUR_SYSTEME = 'Système';

/** Actions suivies par le responsable (B2) : affectations et escalades. */
const ACTIONS_RESPONSABLE = Object.freeze(['AFFECTATION', 'REAFFECTATION', 'ESCALADE']);
/** Arrivée d'un ticket dans la file d'une équipe (Q04 : statut Nouveau). */
const ACTIONS_FILE = Object.freeze(['CREATION', 'TRANSFERT']);

/** Libellés des dépassements, calculés depuis les échéances (RG-ECH-02, RG-ECH-03). */
export const LIBELLES_DEPASSEMENT = Object.freeze({
  resolution: 'Échéance de résolution dépassée',
  priseEnCharge: 'Échéance de prise en charge dépassée',
});

/** Vues de la liste parcourues par la palette ; chacune garde ses rôles admis (DF-28 B1). */
const VUES_LISTE = Object.freeze(['mes-demandes', 'mes-tickets', 'file-equipe', 'tous']);
const TOUS_STATUTS = Object.freeze(Object.keys(StatutTicket));

/**
 * Lignes d'historique qui intéressent un compte (B2), hors ses propres actions.
 * - demandeur : ses tickets ;
 * - technicien : ses tickets (affectés ou demandés) et les nouveaux tickets de la file de son équipe ;
 * - responsable : affectations, réaffectations et escalades ;
 * - administrateur : aucune.
 * Toujours dans le périmètre du compte (RG-TIC-07).
 */
function lignesSuivies(donnees, u) {
  if (u.role === 'ADMINISTRATEUR') return [];
  const tickets = new Map(donnees.tickets.map((t) => [t.id, t]));
  return donnees.historique.filter((h) => {
    const t = tickets.get(h.ticketId);
    if (!t || h.auteurId === u.id || !voitTicket(u, t)) return false;
    if (u.role === 'DEMANDEUR') return t.demandeurId === u.id;
    if (u.role === 'TECHNICIEN') {
      if (t.technicienId === u.id || t.demandeurId === u.id) return true;
      return ACTIONS_FILE.includes(h.action) && t.statut === 'NOUVEAU' && t.equipeId === u.equipeId;
    }
    return ACTIONS_RESPONSABLE.includes(h.action); // RESPONSABLE
  });
}

/** Dépassements en cours, pour le responsable : un événement par engagement dépassé, daté de son échéance. */
function depassements(donnees, maintenant) {
  const evenements = [];
  for (const t of donnees.tickets) {
    if (etatResolution(t, maintenant) === 'DEPASSE') {
      evenements.push({ cle: `depassement-resolution-${t.id}`, ticket: t, action: LIBELLES_DEPASSEMENT.resolution, auteurId: null, date: t.echeanceResolution });
    }
    if (etatPriseEnCharge(t, maintenant) === 'DEPASSE') {
      evenements.push({ cle: `depassement-prise-${t.id}`, ticket: t, action: LIBELLES_DEPASSEMENT.priseEnCharge, auteurId: null, date: t.echeancePriseEnCharge });
    }
  }
  return evenements;
}

const plusRecentDAbord = (a, b) => comparerInstants(b.date, a.date) || b.cle.localeCompare(a.cle);

/**
 * Sélection du fil d'un compte (B2), triée du plus récent au plus ancien,
 * limitée à 20 ; seuls les événements déjà survenus (date ≤ maintenant).
 * @param {object} donnees
 * @param {object} u compte connecté (ligne du magasin)
 * @param {string} maintenant
 * @returns {object[]}
 */
export function selectionnerActivite(donnees, u, maintenant) {
  const tickets = new Map(donnees.tickets.map((t) => [t.id, t]));
  const evenements = lignesSuivies(donnees, u).map((h) => ({
    cle: `historique-${h.id}`,
    ticket: tickets.get(h.ticketId),
    action: ActionHistorique[h.action] ?? h.action,
    auteurId: h.auteurId ?? null,
    date: h.dateAction,
  }));
  if (u.role === 'RESPONSABLE') evenements.push(...depassements(donnees, maintenant));
  return evenements
    .filter((e) => comparerInstants(e.date, maintenant) <= 0)
    .sort(plusRecentDAbord)
    .slice(0, EVENEMENTS_FIL);
}

function auteurDe(donnees, id) {
  if (id === null) return AUTEUR_SYSTEME;
  const u = donnees.utilisateurs.find((x) => x.id === id);
  return u ? nomComplet(u) : AUTEUR_SYSTEME;
}

/**
 * Tickets proposés par la palette pour un texte (Q16) : réunion des vues de
 * la liste permises au rôle, tous statuts, même recherche par référence ou mot
 * du titre que la liste ; les plus récents d'abord, 8 au plus. Texte vide ou
 * trop long (plus de 100 caractères) : aucun ticket.
 * @param {object} donnees
 * @param {object} u compte connecté
 * @param {string} texte
 * @param {string} maintenant
 * @returns {{ tickets: object[], total: number }}
 */
export function selectionnerPalette(donnees, u, texte, maintenant) {
  const motif = String(texte ?? '').trim();
  if (motif === '' || longueurSaisie(motif) > LONGUEUR_RECHERCHE) return { tickets: [], total: 0 };
  const retenus = new Map();
  for (const vue of VUES_LISTE) {
    let selection;
    try {
      selection = selectionnerTickets(donnees, u, { vue, texte: motif, statuts: TOUS_STATUTS }, maintenant);
    } catch (erreur) {
      if (erreur?.code === 'ACCES_REFUSE') continue; // vue de la liste interdite au rôle
      throw erreur;
    }
    for (const t of selection.tickets) retenus.set(t.id, t);
  }
  const tickets = [...retenus.values()]
    .sort((a, b) => comparerInstants(b.dateCreation, a.dateCreation) || b.reference.localeCompare(a.reference));
  return { tickets: tickets.slice(0, TICKETS_PALETTE), total: tickets.length };
}

/**
 * Crée le service du fil et de la palette.
 * @param {{ magasin?: object, serveur?: object, horloge?: object }} [dependances]
 */
export function creerServiceActivite({ magasin = magasinParDefaut, serveur = serveurParDefaut, horloge = horlogeParDefaut } = {}) {
  /**
   * Fil d'activité (B2) : les 20 événements les plus récents qui concernent le
   * compte, hors ses propres actions, calculés sur l'historique, en un seul
   * appel. L'instant rendu sert au calcul de l'ancienneté par la page.
   * Administrateur : aucun événement, actif faux (le bouton est absent).
   * @param {{ id: number }} utilisateur compte connecté
   * @returns {Promise<{ actif: boolean, maintenant: string, evenements: { cle: string, reference: string,
   *   titre: string, action: string, auteur: string, date: string, dateTexte: string }[] }>}
   */
  function activite(utilisateur) {
    return serveur.appeler(() => {
      const donnees = magasin.lire();
      const u = compteConnecte(donnees, utilisateur);
      const maintenant = horloge.maintenant();
      const evenements = selectionnerActivite(donnees, u, maintenant).map((e) => ({
        cle: e.cle,
        reference: e.ticket.reference,
        titre: e.ticket.titre,
        action: e.action,
        auteur: auteurDe(donnees, e.auteurId),
        date: e.date,
        dateTexte: formaterDateHeure(e.date),
      }));
      return { actif: u.role !== 'ADMINISTRATEUR', maintenant, evenements };
    });
  }

  /**
   * Q16 — Recherche par référence ou mot du titre, pour la palette de
   * commandes (B3) : même sélection et même cloisonnement que la liste PG-03
   * (selectionnerPalette), 8 tickets au plus, en un seul appel.
   * @param {{ id: number }} utilisateur compte connecté
   * @param {string} texte
   * @returns {Promise<{ tickets: { reference: string, titre: string, statut: string, statutLibelle: string }[], total: number }>}
   */
  function rechercherPalette(utilisateur, texte) {
    return serveur.appeler(() => {
      const donnees = magasin.lire();
      const u = compteConnecte(donnees, utilisateur);
      const { tickets, total } = selectionnerPalette(donnees, u, texte, horloge.maintenant());
      return {
        tickets: tickets.map((t) => ({ reference: t.reference, titre: t.titre, statut: t.statut, statutLibelle: StatutTicket[t.statut] })),
        total,
      };
    });
  }

  return Object.freeze({ activite, rechercherPalette });
}

const service = creerServiceActivite();

export const { activite, rechercherPalette } = service;
