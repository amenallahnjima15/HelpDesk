// enumerations.js — énumérations du modèle de données (chapitre 5.4).
//
// Seule source des codes et des libellés de l'application (DF-13) : les
// composants, les pages et les services les importent d'ici. Chaque
// énumération est un objet figé « code -> libellé » ; les codes sont ceux du
// 5.4, stockés tels quels en base (5.2) ; les libellés sont ceux du cahier.
// Couche domaine : fonctions pures, aucun accès au navigateur (DF-16).

/** Rôles applicatifs (5.4, utilisateur.role ; libellés du 2.4). */
// Décision DF-19 : le 2.2 nomme l'acteur « Responsable du support » ; la matrice
// 2.4 et les menus du 9.1 disent « Responsable ». Libellé court retenu.
export const Role = Object.freeze({
  DEMANDEUR: 'Demandeur',
  TECHNICIEN: 'Technicien',
  RESPONSABLE: 'Responsable',
  ADMINISTRATEUR: 'Administrateur',
});

/** Type d'une catégorie, donc de ses tickets (5.4, RG-TYP-02). */
export const TypeTicket = Object.freeze({
  INCIDENT: 'Incident',
  DEMANDE: 'Demande',
});

/** Impact : étendue du problème (5.4, RG-PRI-01). */
export const Impact = Object.freeze({
  FAIBLE: 'Faible',
  MOYEN: 'Moyen',
  ELEVE: 'Élevé',
});

/** Urgence : niveau de blocage (5.4, RG-PRI-02). */
export const Urgence = Object.freeze({
  FAIBLE: 'Faible',
  MOYENNE: 'Moyenne',
  ELEVEE: 'Élevée',
});

/** Priorités, de la plus forte à la plus faible (5.4, RG-PRI-03, 4.8). */
export const Priorite = Object.freeze({
  CRITIQUE: 'Critique',
  HAUTE: 'Haute',
  MOYENNE: 'Moyenne',
  BASSE: 'Basse',
});

/** Statuts du ticket (5.4 ; libellés du tableau 4.5). */
export const StatutTicket = Object.freeze({
  NOUVEAU: 'Nouveau',
  AFFECTE: 'Affecté',
  EN_COURS: 'En cours',
  EN_ATTENTE: 'En attente',
  RESOLU: 'Résolu',
  REOUVERT: 'Rouvert',
  CLOS: 'Clos',
  ANNULE: 'Annulé',
});

/** Motifs de mise en attente (5.4, RG-STA-05). */
export const MotifAttente = Object.freeze({
  INFORMATION_DEMANDEUR: 'Information du demandeur',
  INTERVENTION_TIERS: "Intervention d'un tiers",
});

/** Motifs d'annulation (5.4, RG-CLO-09). */
export const MotifAnnulation = Object.freeze({
  DOUBLON: 'Doublon',
  HORS_PERIMETRE: 'Hors périmètre',
  ERREUR_SAISIE: 'Erreur de saisie',
  RETRAIT_DEMANDEUR: 'Retrait par le demandeur',
});

/** Modes d'intervention (5.4, RG-INT-01). */
export const TypeIntervention = Object.freeze({
  A_DISTANCE: 'À distance',
  SUR_SITE: 'Sur site',
  TELEPHONE: 'Téléphone',
  ATELIER: 'Atelier',
});

/** Actions tracées dans l'historique (5.4 ; libellés de RG-TRA-01). */
export const ActionHistorique = Object.freeze({
  CREATION: 'Création',
  REQUALIFICATION: 'Requalification',
  AFFECTATION: 'Affectation',
  REAFFECTATION: 'Réaffectation',
  TRANSFERT: 'Transfert',
  PRISE_EN_CHARGE: 'Prise en charge',
  MISE_EN_ATTENTE: 'Mise en attente',
  REPRISE: 'Reprise',
  RESOLUTION: 'Résolution',
  CONFIRMATION: 'Confirmation',
  CLOTURE_OFFICE: "Clôture d'office",
  CLOTURE_AUTOMATIQUE: 'Clôture automatique',
  REOUVERTURE: 'Réouverture',
  ANNULATION: 'Annulation',
  ESCALADE: 'Escalade',
  LEVEE_ESCALADE: "Levée d'escalade",
});

/** États d'un engagement SLA, calculés à l'affichage (5.4, RG-ECH-01 ; libellés du 4.9). */
export const EtatSla = Object.freeze({
  DANS_LES_DELAIS: 'Dans les délais',
  A_RISQUE: 'À risque',
  DEPASSE: 'Dépassé',
  SUSPENDU: 'Suspendu',
  RESPECTE: 'Respecté',
  NON_RESPECTE: 'Non respecté',
  SANS_OBJET: 'Sans objet',
});

/** Statuts finals : aucune action ni aucun commentaire (4.5, RG-STA-03). */
export const STATUTS_FINALS = Object.freeze(['CLOS', 'ANNULE']);

/**
 * Un ticket est actif tant qu'il n'est ni Résolu, ni Clos, ni Annulé (RG-TIC-09).
 * @param {string} statut code de StatutTicket
 * @returns {boolean}
 */
export function estActif(statut) {
  return Object.hasOwn(StatutTicket, statut) && statut !== 'RESOLU' && !STATUTS_FINALS.includes(statut);
}

/**
 * Vrai si le code appartient à l'énumération (contrôle CHECK du 5.2).
 * @param {Readonly<Record<string, string>>} enumeration
 * @param {unknown} code
 * @returns {boolean}
 */
export function estCode(enumeration, code) {
  return typeof code === 'string' && Object.hasOwn(enumeration, code);
}

/**
 * Libellé d'un code ; lève une erreur explicite pour un code inconnu (5.4).
 * @param {Readonly<Record<string, string>>} enumeration
 * @param {string} code
 * @returns {string}
 */
export function libelle(enumeration, code) {
  if (!estCode(enumeration, code)) throw new RangeError(`Code inconnu : ${String(code)}`);
  return enumeration[code];
}
