// permissions.js — matrice des responsabilités et permissions (chapitre 2.4).
//
// La matrice est recopiée une seule fois, ici, en données : une ligne par
// fonction, une cellule par rôle. cycle-de-vie.js s'appuie sur ce module sans
// la recopier. Contrôle à deux niveaux (2.4) : le rôle, puis le lien entre
// l'utilisateur et le ticket. Moindre privilège : ce qui n'est pas accordé est
// refusé. Couche domaine : fonctions pures (DF-16).

import { estActif } from './enumerations.js';

/** Portées d'une cellule de la matrice : lien exigé entre l'utilisateur et le ticket. */
export const PORTEE = Object.freeze({
  NON: 'NON', // « Non » : refusé à ce rôle
  OUI: 'OUI', // « Oui », sans ticket en jeu
  TOUS: 'TOUS', // « Tous », « Sur tous », « Oui » sur un ticket
  SIENS: 'SIENS', // le ticket dont il est le demandeur
  EQUIPE: 'EQUIPE', // un ticket de son équipe
  SIENS_OU_EQUIPE: 'SIENS_OU_EQUIPE',
  AFFECTES: 'AFFECTES', // un ticket qui lui est affecté
});

const { NON, OUI, TOUS, SIENS, EQUIPE, SIENS_OU_EQUIPE, AFFECTES } = PORTEE;

const cellule = (portee, condition) => Object.freeze({ portee, ...(condition ? { condition } : {}) });
const ligne = (libelle, demandeur, technicien, responsable, administrateur) =>
  Object.freeze({
    libelle,
    DEMANDEUR: cellule(...demandeur),
    TECHNICIEN: cellule(...technicien),
    RESPONSABLE: cellule(...responsable),
    ADMINISTRATEUR: cellule(...administrateur),
  });

/**
 * Matrice 2.4. Les conditions de statut écrites dans une cellule
 * (« au statut Nouveau », « tout ticket actif ») sont portées par `condition`.
 * La condition de délai de la clôture d'office (« délai de validation échu »)
 * dépend de l'instant courant : elle est contrôlée par cycle-de-vie.js (RG-CLO-07).
 */
export const MATRICE = Object.freeze({
  SE_CONNECTER: ligne('Se connecter, se déconnecter, changer son mot de passe', [OUI], [OUI], [OUI], [OUI]),
  DECLARER: ligne('Déclarer un ticket', [OUI], [OUI], [OUI], [OUI]),
  CONSULTER: ligne('Consulter des tickets', [SIENS], [SIENS_OU_EQUIPE], [TOUS], [SIENS]),
  // Décision DF-19 : la matrice donne au technicien « Sur les tickets de son
  // équipe ». Tout compte est d'abord un collaborateur (2.2) qui voit ses
  // propres demandes : le technicien commente aussi les siennes (RG-COM-02).
  COMMENTER_PUBLIC: ligne('Publier un commentaire public', [SIENS], [SIENS_OU_EQUIPE], [TOUS], [SIENS]),
  // Sur sa propre demande traitée hors de son équipe, le technicien n'est
  // qu'un demandeur (2.4, RG-COM-02) : commentaire public seulement, ni note
  // interne, ni lecture des interventions et de l'historique (portée EQUIPE).
  NOTE_INTERNE: ligne('Lire et rédiger une note interne', [NON], [EQUIPE], [TOUS], [NON]),
  LIRE_INTERVENTIONS_HISTORIQUE: ligne("Lire les interventions et l'historique", [NON], [EQUIPE], [TOUS], [NON]),
  S_ATTRIBUER: ligne("S'attribuer un ticket de la file", [NON], [EQUIPE], [NON], [NON]),
  AFFECTER: ligne('Affecter, réaffecter', [NON], [NON], [TOUS], [NON]),
  TRAITER: ligne('Prendre en charge, mettre en attente, reprendre, résoudre', [NON], [AFFECTES], [NON], [NON]),
  ENREGISTRER_INTERVENTION: ligne('Enregistrer une intervention', [NON], [AFFECTES], [NON], [NON]),
  REQUALIFIER: ligne('Requalifier catégorie, impact ou urgence', [NON], [AFFECTES], [TOUS], [NON]),
  TRANSFERER: ligne('Transférer à une autre équipe', [NON], [AFFECTES], [TOUS], [NON]),
  ESCALADER: ligne('Escalader au responsable', [NON], [AFFECTES], [NON], [NON]), // responsable : « Sans objet »
  LEVER_ESCALADE: ligne('Lever une escalade', [NON], [NON], [TOUS], [NON]),
  VALIDER_RESOLUTION: ligne('Confirmer ou contester une résolution', [SIENS], [SIENS], [SIENS], [SIENS]),
  ANNULER: ligne(
    'Annuler un ticket',
    [SIENS, 'NOUVEAU'],
    [SIENS, 'NOUVEAU'],
    [TOUS, 'ACTIF'],
    [SIENS, 'NOUVEAU'],
  ),
  CLOTURER_OFFICE: ligne("Clôturer d'office un ticket résolu", [NON], [NON], [TOUS], [NON]),
  CONSULTER_SUPERVISION: ligne('Consulter la supervision et les rapports SLA', [NON], [NON], [OUI], [NON]),
  GERER_REFERENTIELS: ligne('Gérer comptes, équipes et catégories', [NON], [NON], [NON], [OUI]),
  MODIFIER_POLITIQUES: ligne('Modifier les politiques SLA', [NON], [NON], [NON], [OUI]),
  // Même ligne de la matrice : le responsable y a la « Lecture seule ».
  LIRE_POLITIQUES: ligne('Lire les politiques SLA', [NON], [NON], [OUI], [OUI]),
  LIRE_CATEGORIES_API: ligne("Lire les catégories par l'API REST", [OUI], [OUI], [OUI], [OUI]),
  MODIFIER_CATEGORIES_API: ligne("Modifier les catégories par l'API REST", [NON], [NON], [NON], [OUI]),
});

function lienValide(portee, utilisateur, ticket) {
  if (portee === OUI || portee === TOUS) return true;
  if (!ticket) return false;
  const sien = ticket.demandeurId === utilisateur.id;
  const equipe = utilisateur.equipeId != null && ticket.equipeId === utilisateur.equipeId;
  switch (portee) {
    case SIENS:
      return sien;
    case EQUIPE:
      return equipe;
    case SIENS_OU_EQUIPE:
      return sien || equipe;
    case AFFECTES:
      return ticket.technicienId === utilisateur.id;
    default:
      return false;
  }
}

function conditionStatut(condition, ticket) {
  if (!condition) return true;
  if (condition === 'NOUVEAU') return ticket?.statut === 'NOUVEAU';
  if (condition === 'ACTIF') return estActif(ticket?.statut);
  return false;
}

/**
 * Contrôle détaillé d'une ligne de la matrice 2.4, dans l'ordre du contrôle
 * à deux niveaux : rôle, condition de statut de la cellule, lien avec le ticket.
 * @param {{ id: number, role: string, equipeId?: number|null, actif?: boolean }|null} utilisateur
 * @param {string} fonction clé de MATRICE
 * @param {object} [ticket]
 * @returns {{ permis: true } | { permis: false, code: 'ROLE_NON_AUTORISE'|'STATUT_INCOMPATIBLE'|'LIEN_ABSENT' }}
 */
export function verifierAcces(utilisateur, fonction, ticket) {
  const ligneMatrice = MATRICE[fonction];
  if (!ligneMatrice) throw new RangeError(`Fonction inconnue : ${String(fonction)}`);
  // Un compte inactif ne fait rien (RG-REF-04) ; l'absence d'auteur désigne le système.
  if (!utilisateur || utilisateur.actif === false) return { permis: false, code: 'ROLE_NON_AUTORISE' };
  const c = Object.hasOwn(ligneMatrice, utilisateur.role) ? ligneMatrice[utilisateur.role] : undefined;
  if (!c || c.portee === NON) return { permis: false, code: 'ROLE_NON_AUTORISE' };
  if (!conditionStatut(c.condition, ticket)) return { permis: false, code: 'STATUT_INCOMPATIBLE' };
  if (!lienValide(c.portee, utilisateur, ticket)) return { permis: false, code: 'LIEN_ABSENT' };
  return { permis: true };
}

/**
 * L'utilisateur peut-il exercer cette fonction (sur ce ticket) ? Matrice 2.4.
 * @param {object|null} utilisateur
 * @param {string} fonction clé de MATRICE
 * @param {object} [ticket]
 * @returns {boolean}
 */
export function peut(utilisateur, fonction, ticket) {
  return verifierAcces(utilisateur, fonction, ticket).permis;
}

/**
 * Périmètre de consultation (RG-TIC-07, ligne « Consulter des tickets ») :
 * demandeur et administrateur voient les leurs ; technicien, les siens et ceux
 * de son équipe ; responsable, tous. Hors périmètre = inexistant.
 * @param {object} utilisateur
 * @param {object} ticket
 * @returns {boolean}
 */
export function voitTicket(utilisateur, ticket) {
  return peut(utilisateur, 'CONSULTER', ticket);
}
