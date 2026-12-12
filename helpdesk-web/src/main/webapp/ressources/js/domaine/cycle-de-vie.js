// cycle-de-vie.js — machine à états du ticket (chapitre 4.5, RG-STA-01 à 06).
//
// Les quinze transitions T1 à T15 sont des données (TRANSITIONS), recopiées du
// tableau du 4.5 sans ajout. Les actions des pages (PG-06, PG-05) s'y
// rattachent ; les actions hors transition (requalifier, escalader, lever
// l'escalade, commenter, enregistrer une intervention) ne changent pas le statut.
//
// Contrôles dans l'ordre de RG-STA-02, chacun avec son code de refus :
// statut (STATUT_INCOMPATIBLE), rôle (ROLE_NON_AUTORISE), lien avec le ticket
// (LIEN_ABSENT), conditions (CONDITION_NON_REMPLIE et la règle en cause).
// Pour les actions qui modifient le ticket (ACTIONS_VERSIONNEES, décision
// DF-18), la version attendue est vérifiée avant tout : VERSION_ABSENTE si la
// page ne l'a pas envoyée, CONFLIT_VERSION si elle est périmée (RG-TIC-08).
//
// Les acteurs sont des relations au ticket : « Demandeur » = le demandeur du
// ticket, quel que soit son rôle ; « Technicien affecté » = technicienId ;
// « Technicien de l'équipe » = rôle TECHNICIEN de l'équipe du ticket ;
// système = auteur null (T7 sur réponse du demandeur, T10 par le moteur).
// La matrice des droits vient de permissions.js, sans recopie.
//
// Couche domaine : fonctions pures (DF-16). Aucune entrée n'est modifiée.
// Une fonction par opération : transposable en TicketService.

import { StatutTicket, Priorite, Impact, Urgence, MotifAttente, MotifAnnulation, STATUTS_FINALS } from './enumerations.js';
import { calculerPriorite } from './priorite.js';
import { formaterReference, anneeCivileTunis } from './reference.js';
import {
  POLITIQUES_DEPART,
  estInstant,
  ajouterMinutes,
  comparerInstants,
  dureeMinutes,
  appliquerPolitique,
  debuterSuspension,
  terminerSuspension,
  reprendreApresReouverture,
  constatPriseEnCharge,
  constatResolution,
  estHorsDelai,
} from './sla.js';
import { verifierAcces } from './permissions.js';
import {
  validerTicket,
  validerMiseEnAttente,
  validerResolution,
  validerConfirmation,
  validerContestation,
  validerAnnulation,
  validerRequalification,
  validerTransfert,
  validerEscalade,
  validerLeveeEscalade,
  validerCommentaire,
  validerIntervention,
} from './validation.js';

/* ---------- Transitions (tableau du 4.5) ---------- */

/** Acteurs d'une transition, exprimés comme relations au ticket. */
export const ACTEURS = Object.freeze({
  DEMANDEUR_DU_TICKET: 'Demandeur',
  TECHNICIEN_EQUIPE: "Technicien de l'équipe",
  TECHNICIEN_AFFECTE: 'Technicien affecté',
  RESPONSABLE: 'Responsable',
  SYSTEME: 'Système, à la réponse du demandeur',
  MOTEUR_SURVEILLANCE: 'Moteur de surveillance',
});

const transitionDe = (numero, de, vers, action, acteurs, acteursTexte, conditions, effets) =>
  Object.freeze({ numero, de: Object.freeze(de), vers, action, acteurs: Object.freeze(acteurs), acteursTexte, conditions, effets });

/** Les quinze transitions du 4.5 ; aucune autre n'existe (RG-STA-01). */
export const TRANSITIONS = Object.freeze([
  transitionDe('T1', [], 'NOUVEAU', 'Déclarer', ['DEMANDEUR_DU_TICKET'], 'Demandeur', 'RG-TIC-02', 'RG-TIC-04'),
  transitionDe('T2', ['NOUVEAU'], 'AFFECTE', 'Affecter', ['RESPONSABLE'], 'Responsable', 'RG-AFF-02, RG-AFF-09', 'Technicien renseigné'),
  transitionDe('T3', ['NOUVEAU'], 'EN_COURS', "S'attribuer", ['TECHNICIEN_EQUIPE'], "Technicien de l'équipe", 'RG-AFF-09', 'Technicien = acteur ; constat de prise en charge'),
  transitionDe('T4', ['AFFECTE'], 'EN_COURS', 'Prendre en charge', ['TECHNICIEN_AFFECTE'], 'Technicien affecté', '—', "Constat de prise en charge s'il n'a pas eu lieu"),
  transitionDe('T5', ['AFFECTE', 'EN_COURS', 'REOUVERT'], 'AFFECTE', 'Réaffecter', ['RESPONSABLE'], 'Responsable', "Nouveau technicien différent de l'actuel", 'Équipe alignée sur celle du technicien'),
  transitionDe('T6', ['EN_COURS'], 'EN_ATTENTE', 'Mettre en attente', ['TECHNICIEN_AFFECTE'], 'Technicien affecté', 'Motif et message public (RG-STA-05)', 'Début de suspension'),
  transitionDe('T7', ['EN_ATTENTE'], 'EN_COURS', 'Reprendre', ['TECHNICIEN_AFFECTE', 'SYSTEME'], 'Technicien affecté, ou système à la réponse du demandeur', '—', 'Fin de suspension, échéances reculées'),
  transitionDe('T8', ['EN_COURS'], 'RESOLU', 'Résoudre', ['TECHNICIEN_AFFECTE'], 'Technicien affecté', 'Solution, au moins une intervention, motif si hors délai', 'Constat de résolution ; solution publiée'),
  transitionDe('T9', ['RESOLU'], 'CLOS', 'Confirmer', ['DEMANDEUR_DU_TICKET'], 'Demandeur', '—', 'Date de clôture, note facultative'),
  transitionDe('T10', ['RESOLU'], 'CLOS', "Clôturer d'office", ['RESPONSABLE', 'MOTEUR_SURVEILLANCE'], 'Responsable, ou moteur de surveillance', 'Délai de validation échu', 'Date de clôture'),
  transitionDe('T11', ['RESOLU'], 'REOUVERT', 'Contester', ['DEMANDEUR_DU_TICKET'], 'Demandeur', 'Délai de validation non échu, motif', 'RG-CLO-04 à RG-CLO-06'),
  transitionDe('T12', ['REOUVERT'], 'EN_COURS', 'Reprendre', ['TECHNICIEN_AFFECTE'], 'Technicien affecté', '—', '—'),
  transitionDe('T13', ['NOUVEAU', 'AFFECTE', 'EN_COURS', 'REOUVERT'], 'NOUVEAU', 'Transférer', ['TECHNICIEN_AFFECTE', 'RESPONSABLE'], 'Technicien affecté ou responsable ; le responsable seul si le ticket est Nouveau', 'Équipe cible active et différente, motif', 'Équipe = cible ; technicien retiré'),
  transitionDe('T14', ['NOUVEAU'], 'ANNULE', 'Retirer', ['DEMANDEUR_DU_TICKET'], 'Demandeur', '—', 'Motif « Retrait par le demandeur »'),
  transitionDe('T15', ['NOUVEAU', 'AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'REOUVERT'], 'ANNULE', 'Annuler', ['RESPONSABLE'], 'Responsable', 'Motif (RG-CLO-09)', 'Suspension soldée, escalade levée'),
]);

const transition = (numero) => TRANSITIONS.find((t) => t.numero === numero);
const STATUTS = Object.keys(StatutTicket);
const NON_FINALS = STATUTS.filter((s) => !STATUTS_FINALS.includes(s));
const ACTIFS = NON_FINALS.filter((s) => s !== 'RESOLU'); // RG-TIC-09
const deTransitions = (...numeros) => [...new Set(numeros.flatMap((n) => transition(n).de))];

/* ---------- Actions ---------- */

const action = (libelle, fonction, transitions, statuts, regleStatut, regleActeur, pg06 = true) =>
  Object.freeze({ libelle, fonction, transitions: Object.freeze(transitions), statuts: Object.freeze(statuts), regleStatut, regleActeur, pg06 });

/**
 * Actions offertes aux pages. Les treize premières sont les lignes du tableau
 * de PG-06 ; viennent ensuite la déclaration (T1), les commentaires et les
 * interventions (PG-05). fonction = ligne de la matrice 2.4 (permissions.js).
 */
export const ACTIONS = Object.freeze({
  affecter: action('Affecter, réaffecter', 'AFFECTER', ['T2', 'T5'], deTransitions('T2', 'T5'), 'RG-AFF-03', 'RG-AFF-03'),
  sAttribuer: action("M'attribuer", 'S_ATTRIBUER', ['T3'], deTransitions('T3'), 'RG-AFF-04', 'RG-AFF-04'),
  prendreEnCharge: action('Prendre en charge, reprendre', 'TRAITER', ['T4', 'T7', 'T12'], deTransitions('T4', 'T7', 'T12'), 'RG-STA-01', 'RG-STA-02'),
  mettreEnAttente: action('Mettre en attente', 'TRAITER', ['T6'], deTransitions('T6'), 'RG-STA-01', 'RG-STA-02'),
  resoudre: action('Résoudre', 'TRAITER', ['T8'], deTransitions('T8'), 'RG-STA-01', 'RG-STA-02'),
  confirmer: action('Confirmer', 'VALIDER_RESOLUTION', ['T9'], deTransitions('T9'), 'RG-STA-01', 'RG-CLO-01'),
  contester: action('Contester', 'VALIDER_RESOLUTION', ['T11'], deTransitions('T11'), 'RG-STA-01', 'RG-CLO-01'),
  annuler: action('Retirer, annuler', 'ANNULER', ['T14', 'T15'], deTransitions('T14', 'T15'), 'RG-CLO-09', 'RG-CLO-09'),
  requalifier: action('Requalifier', 'REQUALIFIER', [], ACTIFS, 'RG-PRI-05', 'RG-PRI-05'),
  transferer: action('Transférer', 'TRANSFERER', ['T13'], deTransitions('T13'), 'RG-STA-01', 'RG-ESC-01'),
  // Décision DF-19 : RG-ESC-02 ne liste pas les statuts. Retenu : statuts actifs
  // qui ont un technicien affecté (RG-AFF-05), donc ni Nouveau ni Résolu.
  escalader: action('Escalader', 'ESCALADER', [], ['AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'REOUVERT'], 'RG-ESC-02', 'RG-ESC-02'),
  leverEscalade: action("Lever l'escalade", 'LEVER_ESCALADE', [], NON_FINALS, 'RG-STA-03', 'RG-ESC-05'),
  cloturerOffice: action("Clôturer d'office", 'CLOTURER_OFFICE', ['T10'], deTransitions('T10'), 'RG-STA-01', 'RG-CLO-07'),
  declarer: action('Déclarer', 'DECLARER', ['T1'], [], 'RG-STA-01', 'RG-TIC-01', false),
  commenter: action('Commenter', 'COMMENTER_PUBLIC', [], NON_FINALS, 'RG-COM-03', 'RG-COM-02', false),
  noterEnInterne: action('Rédiger une note interne', 'NOTE_INTERNE', [], NON_FINALS, 'RG-COM-03', 'RG-COM-02', false),
  enregistrerIntervention: action('Enregistrer une intervention', 'ENREGISTRER_INTERVENTION', [], ['EN_COURS'], 'RG-INT-02', 'RG-INT-02', false),
});

/** Actions évaluées sur une fiche : les 13 de PG-06, les commentaires et l'intervention. */
export const ACTIONS_EVALUEES = Object.freeze([
  ...Object.keys(ACTIONS).filter((code) => ACTIONS[code].pg06),
  'commenter',
  'noterEnInterne',
  'enregistrerIntervention',
]);

/**
 * Actions qui modifient la ligne ticket (RG-TIC-08, décision DF-18) : les
 * quinze transitions, requalifier, escalader, lever l'escalade. Elles exigent
 * versionAttendue et augmentent la version de 1, comme @Version de JPA (E8).
 * Commentaires, notes internes et interventions s'écrivent dans d'autres
 * tables : sans versionAttendue, version inchangée, sauf la reprise T7
 * déclenchée par la réponse du demandeur (RG-COM-04), qui modifie le ticket.
 */
export const ACTIONS_VERSIONNEES = Object.freeze(
  Object.keys(ACTIONS).filter(
    (code) => code !== 'declarer' && (ACTIONS[code].transitions.length > 0 || ['requalifier', 'escalader', 'leverEscalade'].includes(code)),
  ),
);

/* ---------- Outils ---------- */

const LONGUEUR_DETAIL = 500; // historique_ticket.detail VARCHAR(500) (5.2)

function refus(code, regle, message, champs) {
  return { erreur: { code, regle, message, ...(champs ? { champs } : {}) } };
}

const nonVide = (texte) => String(texte ?? '').trim();
const detail = (texte) => {
  const t = nonVide(texte);
  return t.length > LONGUEUR_DETAIL ? `${t.slice(0, LONGUEUR_DETAIL - 1)}…` : t;
};
const nomDe = (personne) => (personne?.prenom || personne?.nom ? `${personne.prenom ?? ''} ${personne.nom ?? ''}`.trim() : `n° ${personne?.id}`);

/* ---------- Frise du cycle de vie (DF-52, refonte R3) ---------- */

/** Parcours nominal du 4.5 : T1, T2, T4, T8, T9. */
export const PARCOURS_NOMINAL = Object.freeze(['NOUVEAU', 'AFFECTE', 'EN_COURS', 'RESOLU', 'CLOS']);

/** Détours du parcours (T6-T7, T11-T12), placés après l'étape d'où ils partent. */
const DETOURS_DU_PARCOURS = Object.freeze({ EN_ATTENTE: 'EN_COURS', REOUVERT: 'RESOLU' });

/**
 * Étapes de la frise du cycle de vie d'un ticket (DF-52), en lecture seule :
 * le parcours nominal, les détours En attente et Rouvert quand le ticket y est
 * ou y est passé, et Annulé en dernier s'il est annulé. Aucun statut ni aucune
 * transition nouvelle : seulement le statut et, pour les rôles qui le lisent
 * (2.4), l'historique. Sans historique (demandeur, administrateur), les étapes
 * avant le statut courant sont tenues pour franchies ; avec l'historique, une
 * étape sautée (T3 : Nouveau -> En cours) est « non-atteinte ». Une étape
 * située après l'étape courante est toujours « a-venir » (refonte R10), détour
 * déjà parcouru compris.
 * @param {string} statut code du statut courant
 * @param {{ statutApres: string|null }[]|null} [historique] lignes d'historique, ou null
 * @returns {{ code: string, libelle: string, etat: 'franchie'|'courante'|'a-venir'|'non-atteinte', detour: boolean, passages: number }[]}
 */
export function etapesDuCycle(statut, historique = null) {
  const passages = (code) => (historique ?? []).filter((h) => h.statutApres === code).length;
  const atteinte = (code) => code === 'NOUVEAU' || passages(code) > 0;
  const annule = statut === 'ANNULE';
  const rang = annule ? -1 : PARCOURS_NOMINAL.indexOf(DETOURS_DU_PARCOURS[statut] ?? statut);
  const etape = (code, etat, detour) => ({ code, libelle: StatutTicket[code], etat, detour, passages: passages(code) });
  const etapes = [];
  PARCOURS_NOMINAL.forEach((code, i) => {
    let etat;
    if (code === statut) etat = 'courante';
    else if (annule) etat = atteinte(code) ? 'franchie' : 'non-atteinte';
    else if (i <= rang) etat = historique && !atteinte(code) ? 'non-atteinte' : 'franchie';
    else etat = 'a-venir';
    etapes.push(etape(code, etat, false));
    for (const [detour, depart] of Object.entries(DETOURS_DU_PARCOURS)) {
      if (depart !== code) continue;
      if (statut === detour) etapes.push(etape(detour, 'courante', true));
      // Refonte R10 : un détour placé après l'étape courante n'est jamais
      // franchi, même si le ticket y est déjà passé (En cours après une
      // attente) ; il est « à venir ». Ses passages restent dans l'onglet
      // Historique et dans « Suspensions cumulées ».
      else if (passages(detour) > 0) etapes.push(etape(detour, annule || i < rang ? 'franchie' : 'a-venir', true));
    }
  });
  if (annule) etapes.push(etape('ANNULE', 'courante', false));
  return etapes;
}

/** Limite du délai de validation : résolution + N jours calendaires (RG-CLO-02). */
export function limiteValidation(ticket, contexte = {}) {
  const jours = contexte.parametres?.delaiValidationJours ?? 7;
  return ajouterMinutes(ticket.dateResolution, jours * 24 * 60);
}

/**
 * Le délai de validation est-il échu (RG-CLO-02, RG-CLO-04, RG-CLO-07) ?
 * Décision DF-19 : « échu » = strictement après la limite, comme « postérieur »
 * au 4.9 ; à l'instant exact de la limite, la contestation est encore possible.
 * @param {object} ticket ticket Résolu
 * @param {{ maintenant: string, parametres?: { delaiValidationJours?: number } }} contexte
 * @returns {boolean}
 */
export function delaiValidationEchu(ticket, contexte) {
  return comparerInstants(contexte.maintenant, limiteValidation(ticket, contexte)) > 0;
}

/** Transition visée par une action, d'après le statut et l'utilisateur ; null hors transition. */
function choisirTransition(code, ticket, utilisateur) {
  switch (code) {
    case 'declarer':
      return transition('T1');
    case 'affecter':
      return transition(ticket.statut === 'NOUVEAU' ? 'T2' : 'T5');
    case 'prendreEnCharge':
      return transition({ AFFECTE: 'T4', EN_ATTENTE: 'T7', REOUVERT: 'T12' }[ticket.statut] ?? 'T4');
    case 'annuler':
      return transition(utilisateur?.role === 'RESPONSABLE' ? 'T15' : 'T14');
    default: {
      const [numero] = ACTIONS[code].transitions;
      return numero ? transition(numero) : null;
    }
  }
}

/** Libellé de l'action, précisé par la transition (« Réaffecter », « Reprendre », « Retirer »). */
function libelleAction(code, t) {
  if (t && ACTIONS[code].transitions.length > 1) return t.action;
  return ACTIONS[code].libelle;
}

function regleDuStatut(code, statut) {
  if (STATUTS_FINALS.includes(statut)) return 'RG-STA-03';
  if (code === 'affecter' && statut === 'EN_ATTENTE') return 'RG-AFF-03';
  if (code === 'annuler' && statut === 'RESOLU') return 'RG-CLO-09';
  return ACTIONS[code].regleStatut;
}

/* ---------- Contrôles préalables (statut, rôle, lien, conditions de contexte) ---------- */

/**
 * Contrôles qui ne dépendent pas de la saisie, dans l'ordre de RG-STA-02.
 * Servent à la fois à proposer les actions (RG-STA-06) et à les appliquer.
 */
function controler(ticket, code, utilisateur, contexte) {
  const def = ACTIONS[code];
  if (!def) return refus('ACTION_INCONNUE', 'RG-STA-01', `Action inconnue : ${String(code)}.`);

  // 1. Statut courant.
  if (code === 'declarer') {
    if (ticket) return refus('STATUT_INCOMPATIBLE', 'RG-STA-01', 'Ce ticket existe déjà.');
  } else if (!def.statuts.includes(ticket.statut)) {
    return refus(
      'STATUT_INCOMPATIBLE',
      regleDuStatut(code, ticket.statut),
      `« ${def.libelle} » est impossible au statut ${StatutTicket[ticket.statut] ?? ticket.statut}.`,
    );
  }
  const t = choisirTransition(code, ticket, utilisateur);
  const nom = libelleAction(code, t);

  // 2 et 3. Rôle de l'acteur, puis lien avec le ticket (matrice 2.4).
  if (!utilisateur) {
    // Auteur null = système. Seul le moteur de surveillance agit directement
    // (T10) ; la reprise T7 du système passe par le commentaire (RG-COM-04).
    if (code !== 'cloturerOffice') return refus('ROLE_NON_AUTORISE', def.regleActeur, `« ${nom} » exige un utilisateur connecté.`);
  } else {
    if (code === 'transferer' && ticket.statut === 'NOUVEAU' && utilisateur.role !== 'RESPONSABLE') {
      return refus('ROLE_NON_AUTORISE', 'T13', 'Seul le responsable transfère un ticket Nouveau.');
    }
    const acces = verifierAcces(utilisateur, def.fonction, ticket);
    if (!acces.permis) {
      const messages = {
        ROLE_NON_AUTORISE: `Votre rôle ne permet pas l'action « ${nom} ».`,
        LIEN_ABSENT: `L'action « ${nom} » est réservée à un autre intervenant de ce ticket.`,
        STATUT_INCOMPATIBLE: `« ${nom} » : le demandeur ne retire son ticket qu'au statut Nouveau.`,
      };
      const regle = acces.code === 'STATUT_INCOMPATIBLE' ? 'T14' : def.regleActeur;
      return refus(acces.code, regle, messages[acces.code]);
    }
  }

  // 4. Conditions qui dépendent du contexte, pas de la saisie.
  switch (code) {
    case 'sAttribuer':
      if (utilisateur.id === ticket.demandeurId) {
        return refus('CONDITION_NON_REMPLIE', 'RG-AFF-09', 'Un technicien ne traite pas un ticket dont il est le demandeur.');
      }
      break;
    // T9 (Confirmer) n'a aucune condition au 4.5 : le demandeur confirme tant
    // que le ticket est Résolu, avant comme après le délai de validation.
    // Seules la contestation (T11) et la clôture d'office (T10) en dépendent.
    case 'contester':
      if (delaiValidationEchu(ticket, contexte)) {
        return refus('CONDITION_NON_REMPLIE', 'RG-CLO-04', 'Le délai de validation est échu : la contestation n’est plus possible.');
      }
      break;
    case 'cloturerOffice':
      if (!delaiValidationEchu(ticket, contexte)) {
        return refus('CONDITION_NON_REMPLIE', 'RG-CLO-07', 'Le délai de validation n’est pas encore échu.');
      }
      break;
    case 'escalader':
      if (ticket.escalade) return refus('CONDITION_NON_REMPLIE', 'RG-ESC-04', 'Ce ticket est déjà escaladé.');
      break;
    case 'leverEscalade':
      if (!ticket.escalade) return refus('CONDITION_NON_REMPLIE', 'RG-ESC-05', "Ce ticket n'est pas escaladé.");
      break;
    case 'requalifier':
      if (utilisateur.role !== 'RESPONSABLE' && estHorsDelai(ticket, contexte.maintenant)) {
        return refus('CONDITION_NON_REMPLIE', 'RG-PRI-05', 'L’échéance de résolution est dépassée : seul le responsable requalifie ce ticket.');
      }
      break;
    default:
      break;
  }
  return { transition: t, libelle: nom };
}

function verifierContexte(contexte) {
  if (!estInstant(contexte?.maintenant)) throw new TypeError('contexte.maintenant : instant ISO 8601 UTC attendu.');
}

/**
 * Actions d'une fiche et leur disponibilité pour cet utilisateur (RG-STA-06,
 * ENF-ERG-06) : les 13 actions de PG-06, commenter, rédiger une note interne,
 * enregistrer une intervention. Contrôle le statut, le rôle, le lien et les
 * conditions qui ne dépendent pas de la saisie ; les contrôles de saisie sont
 * refaits par appliquerAction.
 * @param {object} ticket
 * @param {object|null} utilisateur
 * @param {{ maintenant: string, parametres?: object }} contexte
 * @returns {{ action: string, libelle: string, transition: string|null, permise: boolean,
 *   raison: { code: string, regle: string, message: string } | null }[]}
 */
export function evaluerActions(ticket, utilisateur, contexte) {
  verifierContexte(contexte);
  return ACTIONS_EVALUEES.map((code) => {
    const r = controler(ticket, code, utilisateur, contexte);
    const pressentie = ACTIONS[code].statuts.includes(ticket.statut) ? choisirTransition(code, ticket, utilisateur) : null;
    const t = r.transition ?? pressentie;
    return {
      action: code,
      libelle: libelleAction(code, t),
      transition: t?.numero ?? null,
      permise: !r.erreur,
      raison: r.erreur ?? null,
    };
  });
}

/* ---------- Effets (une fonction par opération) ---------- */

/** RG-ESC-06 : la clôture et l'annulation lèvent l'escalade en cours. */
function leverParCloture(ticket) {
  if (!ticket.escalade) return { ticket, lignes: [] };
  return {
    ticket: { ...ticket, escalade: false, dateEscalade: null, motifEscalade: null },
    lignes: [{ action: 'LEVEE_ESCALADE', detail: 'Escalade levée par la clôture ou l’annulation (RG-ESC-06)' }],
  };
}

const conditionSaisie = (regle, v, message = 'Certains champs sont à corriger.') =>
  refus('CONDITION_NON_REMPLIE', regle, message, v.erreurs);

const EFFETS = {
  /** T1 — déclaration (RG-TIC-01 à 04). */
  declarer(_ticket, d, u, ctx) {
    const demandeurId = d.demandeurId ?? u.id;
    // EF-TIC-07 : seul un agent de support déclare au nom d'un collaborateur.
    if (demandeurId !== u.id && !['TECHNICIEN', 'RESPONSABLE'].includes(u.role)) {
      return refus('ROLE_NON_AUTORISE', 'RG-TIC-01', 'Seul un agent de support déclare un ticket au nom d’un collaborateur.');
    }
    if (demandeurId !== u.id && ctx.utilisateurs && !ctx.utilisateurs.some((x) => x.id === demandeurId && x.actif !== false)) {
      return refus('CONDITION_NON_REMPLIE', 'RG-TIC-01', 'Le collaborateur désigné n’existe pas ou est inactif.', { demandeurId: 'Choisissez un collaborateur actif.' });
    }
    if (!Array.isArray(ctx.categories)) throw new TypeError('contexte.categories est requis pour déclarer un ticket.');
    const v = validerTicket(d, { categories: ctx.categories });
    if (!v.valide) return conditionSaisie('RG-TIC-02', v);
    if (!Number.isInteger(ctx.prochainNumero)) throw new TypeError('contexte.prochainNumero (séquence des références) est requis.');

    const categorie = ctx.categories.find((c) => String(c.id) === String(d.categorieId));
    const priorite = calculerPriorite(d.impact, d.urgence);
    const politique = (ctx.politiques ?? POLITIQUES_DEPART)[priorite];
    // Année civile de dateCreation à Tunis (RG-TIC-03, décision DF-17).
    const annee = anneeCivileTunis(ctx.maintenant);
    const ticket = appliquerPolitique(
      {
        id: ctx.prochainId ?? null,
        reference: formaterReference(annee, ctx.prochainNumero),
        titre: nonVide(d.titre),
        description: nonVide(d.description),
        categorieId: categorie.id,
        impact: d.impact,
        urgence: d.urgence,
        priorite,
        statut: 'NOUVEAU',
        demandeurId,
        equipeId: categorie.equipeDefautId, // RG-AFF-01
        technicienId: null,
        politiqueSlaId: null,
        delaiPriseEnChargeMin: null,
        delaiResolutionMin: null,
        dateCreation: ctx.maintenant,
        echeancePriseEnCharge: null,
        echeanceResolution: null,
        dateAlerteResolution: null,
        datePriseEnCharge: null,
        dureePriseEnChargeMin: null,
        priseEnChargeDansDelai: null,
        debutSuspension: null,
        motifAttente: null,
        suspensionCumuleeMin: 0,
        dateResolution: null,
        dureeResolutionMin: null,
        resolutionDansDelai: null,
        motifDepassement: null,
        solution: null,
        nbReouvertures: 0,
        escalade: false,
        dateEscalade: null,
        motifEscalade: null,
        dateCloture: null,
        motifAnnulation: null,
        noteSatisfaction: null,
        version: 0,
      },
      politique,
    );
    return {
      ticket,
      lignes: [{ action: 'CREATION', statutAvant: null, detail: `Priorité ${Priorite[priorite]} (impact ${Impact[d.impact]}, urgence ${Urgence[d.urgence]})` }],
    };
  },

  /** T2, T5 — affectation et réaffectation (RG-AFF-02, RG-AFF-03, RG-AFF-09). */
  affecter(ticket, d, u, ctx, t) {
    const technicien = (ctx.utilisateurs ?? []).find((x) => x.id === d.technicienId);
    if (!technicien || technicien.actif === false || technicien.role !== 'TECHNICIEN') {
      return refus('CONDITION_NON_REMPLIE', 'RG-AFF-02', 'Seul un compte actif de rôle Technicien peut être affecté.', { technicienId: 'Choisissez un technicien actif.' });
    }
    if (t.numero === 'T5' && technicien.id === ticket.technicienId) {
      return refus('CONDITION_NON_REMPLIE', 'T5', 'Choisissez un technicien différent de l’actuel.', { technicienId: 'Ce technicien traite déjà le ticket.' });
    }
    if (technicien.id === ticket.demandeurId) {
      return refus('CONDITION_NON_REMPLIE', 'RG-AFF-09', 'Un technicien n’est jamais affecté à un ticket dont il est le demandeur.', { technicienId: 'Ce technicien est le demandeur du ticket.' });
    }
    const equipeId = technicien.equipeId ?? ticket.equipeId; // RG-AFF-02 : équipe alignée
    const changement = equipeId !== ticket.equipeId ? ` ; ticket transféré à l'équipe n° ${equipeId}` : '';
    return {
      ticket: { ...ticket, technicienId: technicien.id, equipeId, statut: 'AFFECTE' },
      lignes: [{ action: t.numero === 'T2' ? 'AFFECTATION' : 'REAFFECTATION', detail: `Technicien : ${nomDe(technicien)}${changement}` }],
    };
  },

  /** T3 — un technicien s'attribue un ticket de la file de son équipe (RG-AFF-04, RG-VIO-01). */
  sAttribuer(ticket, _d, u, ctx) {
    return {
      ticket: { ...constatPriseEnCharge(ticket, ctx.maintenant), technicienId: u.id, statut: 'EN_COURS' },
      lignes: [{ action: 'PRISE_EN_CHARGE', detail: `Attribution par le technicien ${nomDe(u)} depuis la file de l'équipe` }],
    };
  },

  /** T4, T7, T12 — prise en charge ou reprise (RG-VIO-01, RG-SLA-07). */
  prendreEnCharge(ticket, _d, _u, ctx, t) {
    if (t.numero === 'T4') {
      return { ticket: { ...constatPriseEnCharge(ticket, ctx.maintenant), statut: 'EN_COURS' }, lignes: [{ action: 'PRISE_EN_CHARGE', detail: '' }] };
    }
    if (t.numero === 'T7') return reprendreSuspendu(ticket, ctx);
    return { ticket: { ...ticket, statut: 'EN_COURS' }, lignes: [{ action: 'REPRISE', detail: 'Reprise après réouverture' }] };
  },

  /** T6 — mise en attente : motif, message public, début de suspension (RG-STA-05, RG-SLA-06). */
  mettreEnAttente(ticket, d, u, ctx) {
    const v = validerMiseEnAttente(d);
    if (!v.valide) return conditionSaisie('RG-STA-05', v);
    return {
      ticket: { ...debuterSuspension(ticket, ctx.maintenant, d.motifAttente), statut: 'EN_ATTENTE' },
      lignes: [{ action: 'MISE_EN_ATTENTE', detail: `Motif : ${MotifAttente[d.motifAttente]}` }],
      commentaires: [commentaire(ticket, u, d.message, false, ctx)],
    };
  },

  /** T8 — résolution (RG-INT-05, RG-VIO-02, RG-VIO-03, RG-COM-05). */
  resoudre(ticket, d, u, ctx) {
    const horsDelai = estHorsDelai(ticket, ctx.maintenant);
    const v = validerResolution(d, { horsDelai });
    if (v.erreurs.solution) return conditionSaisie('PG-06', v);
    const interventions = (ctx.interventions ?? []).filter((i) => i.ticketId === ticket.id);
    if (interventions.length === 0) {
      return refus('CONDITION_NON_REMPLIE', 'RG-INT-05', 'Enregistrez au moins une intervention avant de résoudre le ticket.');
    }
    if (!v.valide) return conditionSaisie('RG-VIO-03', v, 'La résolution est hors délai : un motif de dépassement est exigé.');
    const solution = nonVide(d.solution);
    const motifDepassement = horsDelai ? nonVide(d.motifDepassement) : null;
    return {
      ticket: { ...constatResolution(ticket, ctx.maintenant), solution, motifDepassement, statut: 'RESOLU' },
      // Le détail de la ligne RESOLUTION garde le motif de dépassement (RG-TRA-02,
      // colonne detail du 5.2) : la réouverture l'efface du ticket (RG-CLO-05),
      // l'historique en reste la seule trace (RG-VIO-04).
      lignes: [{ action: 'RESOLUTION', detail: horsDelai ? `Hors délai. Motif de dépassement : ${motifDepassement}` : 'Dans les délais' }],
      commentaires: [commentaire(ticket, u, solution, false, ctx)], // RG-COM-05
    };
  },

  /** T9 — confirmation par le demandeur, note facultative (RG-CLO-01, RG-CLO-03, RG-ESC-06). */
  confirmer(ticket, d, _u, ctx) {
    const v = validerConfirmation(d);
    if (!v.valide) return conditionSaisie('RG-CLO-03', v);
    const note = d.noteSatisfaction == null || d.noteSatisfaction === '' ? null : Number(d.noteSatisfaction);
    const levee = leverParCloture({ ...ticket, statut: 'CLOS', dateCloture: ctx.maintenant, noteSatisfaction: note });
    return {
      ticket: levee.ticket,
      lignes: [{ action: 'CONFIRMATION', detail: note === null ? 'Sans note' : `Note de satisfaction : ${note} sur 5` }, ...levee.lignes],
    };
  },

  /** T10 — clôture d'office par le responsable, ou automatique par le moteur (RG-CLO-07, RG-ESC-06). */
  cloturerOffice(ticket, _d, u, ctx) {
    const levee = leverParCloture({ ...ticket, statut: 'CLOS', dateCloture: ctx.maintenant });
    return {
      ticket: levee.ticket,
      lignes: [{ action: u ? 'CLOTURE_OFFICE' : 'CLOTURE_AUTOMATIQUE', detail: 'Délai de validation échu' }, ...levee.lignes],
    };
  },

  /** T11 — contestation : motif publié, réouverture, escalade à la deuxième (RG-CLO-04 à 06, RG-ESC-03, 04). */
  contester(ticket, d, u, ctx) {
    const v = validerContestation(d);
    if (!v.valide) return conditionSaisie('RG-CLO-04', v);
    const motif = nonVide(d.motif);
    let nouveau = {
      ...reprendreApresReouverture(ticket, ctx.maintenant),
      statut: 'REOUVERT',
      nbReouvertures: (ticket.nbReouvertures ?? 0) + 1,
    };
    const lignes = [{ action: 'REOUVERTURE', detail: `Contestation : ${motif}` }];
    if (nouveau.nbReouvertures === 2 && !nouveau.escalade) {
      nouveau = { ...nouveau, escalade: true, dateEscalade: ctx.maintenant, motifEscalade: 'Escalade automatique à la deuxième réouverture' };
      lignes.push({ action: 'ESCALADE', auteurId: null, detail: 'Escalade automatique à la deuxième réouverture (RG-CLO-06)' });
    }
    return { ticket: nouveau, lignes, commentaires: [commentaire(ticket, u, motif, false, ctx)] };
  },

  /** T13 — transfert à une autre équipe (RG-ESC-01) : engagements inchangés. */
  transferer(ticket, d, _u, ctx) {
    const v = validerTransfert(d);
    if (!v.valide) return conditionSaisie('RG-ESC-01', v);
    const equipe = (ctx.equipes ?? []).find((e) => String(e.id) === String(d.equipeId));
    if (!equipe || equipe.actif === false || equipe.id === ticket.equipeId) {
      return refus('CONDITION_NON_REMPLIE', 'T13', 'L’équipe cible doit être active et différente de l’équipe actuelle.', { equipeId: 'Choisissez une autre équipe active.' });
    }
    return {
      ticket: { ...ticket, equipeId: equipe.id, technicienId: null, statut: 'NOUVEAU' },
      lignes: [{ action: 'TRANSFERT', detail: `Vers ${equipe.nom ?? `l'équipe n° ${equipe.id}`}. Motif : ${nonVide(d.motif)}` }],
    };
  },

  /** T14, T15 — retrait par le demandeur ou annulation par le responsable (RG-CLO-09, RG-ESC-06). */
  annuler(ticket, d, _u, ctx, t) {
    let motif = 'RETRAIT_DEMANDEUR'; // T14 : motif imposé
    if (t.numero === 'T15') {
      const v = validerAnnulation(d);
      if (!v.valide) return conditionSaisie('RG-CLO-09', v);
      motif = d.motifAnnulation;
    }
    // T15 : la suspension en cours est soldée.
    const solde = ticket.debutSuspension ? terminerSuspension(ticket, ctx.maintenant) : ticket;
    const levee = leverParCloture({ ...solde, statut: 'ANNULE', motifAnnulation: motif, dateCloture: ctx.maintenant });
    const precision = nonVide(d.precision);
    return {
      ticket: levee.ticket,
      lignes: [{ action: 'ANNULATION', detail: `Motif : ${MotifAnnulation[motif]}${precision ? `. Précision : ${precision}` : ''}` }, ...levee.lignes],
    };
  },

  /** Requalification (RG-PRI-05 à 07) : priorité, délais et échéances recalculés. */
  requalifier(ticket, d, _u, ctx) {
    const v = validerRequalification(d, ticket, { categories: ctx.categories });
    if (!v.valide) return conditionSaisie('RG-PRI-05', v);
    const categorieId = d.categorieId ?? ticket.categorieId;
    const impact = d.impact ?? ticket.impact;
    const urgence = d.urgence ?? ticket.urgence;
    const morceaux = [];
    let nouveau = { ...ticket, categorieId, impact, urgence };

    if (String(categorieId) !== String(ticket.categorieId)) {
      morceaux.push(`Catégorie : n° ${ticket.categorieId} -> n° ${categorieId}`);
      const categorie = (ctx.categories ?? []).find((c) => String(c.id) === String(categorieId));
      if (ticket.statut === 'NOUVEAU' && categorie) nouveau = { ...nouveau, equipeId: categorie.equipeDefautId }; // RG-PRI-07
    }
    if (impact !== ticket.impact || urgence !== ticket.urgence) {
      if (impact !== ticket.impact) morceaux.push(`Impact : ${Impact[ticket.impact]} -> ${Impact[impact]}`);
      if (urgence !== ticket.urgence) morceaux.push(`Urgence : ${Urgence[ticket.urgence]} -> ${Urgence[urgence]}`);
      const priorite = calculerPriorite(impact, urgence);
      morceaux.push(`Priorité : ${Priorite[ticket.priorite]} -> ${Priorite[priorite]}`);
      nouveau = appliquerPolitique({ ...nouveau, priorite }, (ctx.politiques ?? POLITIQUES_DEPART)[priorite]); // RG-PRI-06
    }
    morceaux.push(`Motif : ${nonVide(d.motif)}`);
    return { ticket: nouveau, lignes: [{ action: 'REQUALIFICATION', detail: morceaux.join(' ; ') }] };
  },

  /** Escalade au responsable (RG-ESC-02, RG-ESC-04) : le statut ne change pas. */
  escalader(ticket, d, _u, ctx) {
    const v = validerEscalade(d);
    if (!v.valide) return conditionSaisie('RG-ESC-02', v);
    const motif = nonVide(d.motif);
    return {
      ticket: { ...ticket, escalade: true, dateEscalade: ctx.maintenant, motifEscalade: motif },
      lignes: [{ action: 'ESCALADE', detail: motif }],
    };
  },

  /** Levée d'escalade par le responsable, avec décision (RG-ESC-05). */
  leverEscalade(ticket, d) {
    const v = validerLeveeEscalade(d);
    if (!v.valide) return conditionSaisie('RG-ESC-05', v);
    return {
      ticket: { ...ticket, escalade: false, dateEscalade: null, motifEscalade: null },
      lignes: [{ action: 'LEVEE_ESCALADE', detail: `Décision : ${nonVide(d.decision)}` }],
    };
  },

  /** Commentaire public (RG-COM-01 à 04) ; la réponse du demandeur reprend le ticket (T7 par le système). */
  commenter(ticket, d, u, ctx) {
    const v = validerCommentaire(d);
    if (!v.valide) return conditionSaisie('RG-COM-01', v);
    const resultat = { ticket, lignes: [], commentaires: [commentaire(ticket, u, d.contenu, false, ctx)] };
    if (u.id === ticket.demandeurId && ticket.statut === 'EN_ATTENTE' && ticket.motifAttente === 'INFORMATION_DEMANDEUR') {
      const reprise = reprendreSuspendu(ticket, ctx, null); // RG-COM-04
      return { ...resultat, ticket: reprise.ticket, lignes: reprise.lignes };
    }
    return resultat;
  },

  /** Note interne, réservée au support (RG-COM-01, RG-COM-02). */
  noterEnInterne(ticket, d, u, ctx) {
    const v = validerCommentaire(d);
    if (!v.valide) return conditionSaisie('RG-COM-01', v);
    return { ticket, lignes: [], commentaires: [commentaire(ticket, u, d.contenu, true, ctx)] };
  },

  /** Intervention du technicien affecté sur un ticket En cours (RG-INT-01 à 03). */
  enregistrerIntervention(ticket, d, u, ctx) {
    const v = validerIntervention(d, { dateCreation: ticket.dateCreation, maintenant: ctx.maintenant });
    if (!v.valide) return conditionSaisie(v.erreurs.dateDebut ? 'RG-INT-03' : 'RG-INT-01', v);
    return {
      ticket,
      lignes: [],
      interventions: [
        {
          ticketId: ticket.id,
          technicienId: u.id,
          type: d.type,
          dateDebut: d.dateDebut,
          dureeMin: Number(d.dureeMin),
          compteRendu: nonVide(d.compteRendu),
          dateSaisie: ctx.maintenant,
        },
      ],
    };
  },
};

/** T7 — fin de suspension et reprise ; auteur null quand le système reprend (RG-COM-04). */
function reprendreSuspendu(ticket, ctx, auteurId) {
  const d = Math.max(0, dureeMinutes(ticket.debutSuspension, ctx.maintenant));
  const ligne = { action: 'REPRISE', detail: `Fin de suspension après ${d} min ; échéances reculées d'autant` };
  if (auteurId === null) ligne.auteurId = null;
  return { ticket: { ...terminerSuspension(ticket, ctx.maintenant), statut: 'EN_COURS' }, lignes: [ligne] };
}

function commentaire(ticket, auteur, contenu, interne, ctx) {
  return { ticketId: ticket.id, auteurId: auteur.id, contenu: nonVide(contenu), interne, dateCreation: ctx.maintenant };
}

/* ---------- Application ---------- */

/**
 * Applique une action à un ticket (RG-STA-01, RG-STA-02, RG-TIC-08, RG-TRA-01, RG-TRA-02).
 * Pour une action de ACTIONS_VERSIONNEES, vérifie la version attendue
 * (VERSION_ABSENTE, puis CONFLIT_VERSION) ; puis le statut, le rôle, le lien
 * et les conditions ; applique les effets ; écrit l'historique. Rien n'est
 * modifié en cas de refus. Décision DF-18 : la version n'augmente de 1 que si
 * la ligne ticket change (actions versionnées, reprise T7 par RG-COM-04) ; un
 * commentaire ou une intervention la laisse inchangée. La déclaration crée la
 * version 0.
 * @param {object|null} ticket ticket courant (null pour « declarer »)
 * @param {string} code clé de ACTIONS
 * @param {object} donnees saisie de PG-06 ou PG-05 ; versionAttendue pour une action versionnée
 * @param {object|null} utilisateur auteur ; null = système (moteur de surveillance)
 * @param {{ maintenant: string, interventions?: object[], equipes?: object[], utilisateurs?: object[],
 *   categories?: object[], politiques?: object, prochainNumero?: number, prochainId?: number,
 *   parametres?: { delaiValidationJours?: number } }} contexte
 * @returns {{ ticket: object, historique: object[], commentaires: object[], interventions: object[] }
 *   | { erreur: { code: string, regle: string, message: string, champs?: Record<string, string> } }}
 */
export function appliquerAction(ticket, code, donnees, utilisateur, contexte) {
  verifierContexte(contexte);
  const d = donnees ?? {};
  if (ticket && ACTIONS_VERSIONNEES.includes(code)) {
    // Erreur de programmation : la page doit toujours renvoyer la version affichée.
    if (d.versionAttendue === undefined || d.versionAttendue === null) {
      return refus('VERSION_ABSENTE', 'DF-18', `L'action « ${code} » modifie le ticket : versionAttendue est requise.`);
    }
    if (d.versionAttendue !== ticket.version) {
      return refus('CONFLIT_VERSION', 'RG-TIC-08', 'Ce ticket a été modifié depuis son affichage. Rechargez la fiche, puis recommencez.');
    }
  }
  const controle = controler(ticket, code, utilisateur, contexte);
  if (controle.erreur) return controle;

  const effet = EFFETS[code](ticket, d, utilisateur, contexte, controle.transition);
  if (effet.erreur) return effet;

  const statutAvant = ticket?.statut ?? null;
  // DF-18 : seule une modification de la ligne ticket augmente la version.
  // Les effets d'un commentaire ou d'une intervention rendent le ticket tel quel.
  const modifie = ACTIONS_VERSIONNEES.includes(code) || effet.ticket !== ticket;
  const nouveau =
    code === 'declarer' ? { ...effet.ticket, version: 0 } : modifie ? { ...effet.ticket, version: ticket.version + 1 } : ticket;
  const auteurId = utilisateur?.id ?? null;
  let statutCourant = statutAvant;
  const historique = effet.lignes.map((ligne, rang) => {
    // La première ligne porte le changement de statut ; les suivantes (escalade,
    // levée) le constatent sans le refaire.
    const avant = 'statutAvant' in ligne ? ligne.statutAvant : statutCourant;
    const apres = rang === 0 ? nouveau.statut : statutCourant;
    statutCourant = apres;
    return {
      ticketId: nouveau.id ?? null,
      action: ligne.action,
      auteurId: 'auteurId' in ligne ? ligne.auteurId : auteurId,
      dateAction: contexte.maintenant,
      statutAvant: avant,
      statutApres: apres,
      detail: detail(ligne.detail),
    };
  });
  return { ticket: nouveau, historique, commentaires: effet.commentaires ?? [], interventions: effet.interventions ?? [] };
}
