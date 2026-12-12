// sla.js — calcul des délais et des états SLA (chapitres 4.8, 4.9, 4.10).
//
// Composant unique du calcul des durées (RG-SLA-08) : temps calendaire
// continu ; les heures ouvrées (EF-SLA-06) s'ajouteront ici seulement.
// Couche domaine : fonctions pures (DF-16). L'instant courant est toujours
// un paramètre ; aucune entrée n'est modifiée, chaque fonction renvoie un
// nouvel objet. Instants : chaînes ISO 8601 en UTC, terminées par Z (RG-TRA-05).
// Transposable en SlaService (méthodes de même nom).

import { Priorite, MotifAttente, estCode, estActif } from './enumerations.js';

const MS_PAR_MINUTE = 60000;
const FORME_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;

/* ---------- Instants ---------- */

/**
 * Vrai si la valeur est un instant ISO 8601 UTC valide (« …Z ») (RG-TRA-05).
 * @param {unknown} valeur
 * @returns {boolean}
 */
export function estInstant(valeur) {
  return typeof valeur === 'string' && FORME_INSTANT.test(valeur) && Number.isFinite(Date.parse(valeur));
}

function millisecondes(instant, nom = 'instant') {
  if (!estInstant(instant)) throw new TypeError(`${nom} : instant ISO 8601 UTC attendu, reçu ${String(instant)}`);
  return Date.parse(instant);
}

/** Écrit un instant en ISO 8601 UTC, sans millisecondes nulles. */
function versInstant(ms) {
  return new Date(ms).toISOString().replace('.000Z', 'Z');
}

/**
 * Instant décalé d'un nombre entier de minutes (RG-SLA-03 à RG-SLA-07).
 * @param {string} instant ISO 8601 UTC
 * @param {number} minutes entier, positif ou négatif
 * @returns {string} ISO 8601 UTC
 */
export function ajouterMinutes(instant, minutes) {
  if (!Number.isInteger(minutes)) throw new TypeError(`Nombre entier de minutes attendu, reçu ${String(minutes)}`);
  return versInstant(millisecondes(instant) + minutes * MS_PAR_MINUTE);
}

/**
 * Compare deux instants : négatif si a < b, 0 si égaux, positif si a > b.
 * Sert aux règles « au plus tard » et « postérieur » du 4.9 et du 4.10.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function comparerInstants(a, b) {
  return Math.sign(millisecondes(a, 'a') - millisecondes(b, 'b'));
}

/**
 * Durée en minutes entières, arrondie à la minute inférieure (RG-SLA-10) :
 * Math.floor((fin − debut) / 60000). 59 s -> 0 ; 119 s -> 1.
 * @param {string} debut ISO 8601 UTC
 * @param {string} fin ISO 8601 UTC
 * @returns {number}
 */
export function dureeMinutes(debut, fin) {
  return Math.floor((millisecondes(fin, 'fin') - millisecondes(debut, 'debut')) / MS_PAR_MINUTE);
}

/* ---------- Politiques SLA ---------- */

/**
 * Politiques de départ (tableau du 4.8), une par priorité (RG-REF-07).
 * Champs nommés comme la table politique_sla (5.2).
 */
export const POLITIQUES_DEPART = Object.freeze({
  CRITIQUE: Object.freeze({ priorite: 'CRITIQUE', delaiPriseEnChargeMin: 30, delaiResolutionMin: 240, seuilAlertePct: 80 }),
  HAUTE: Object.freeze({ priorite: 'HAUTE', delaiPriseEnChargeMin: 60, delaiResolutionMin: 480, seuilAlertePct: 80 }),
  MOYENNE: Object.freeze({ priorite: 'MOYENNE', delaiPriseEnChargeMin: 240, delaiResolutionMin: 1440, seuilAlertePct: 80 }),
  BASSE: Object.freeze({ priorite: 'BASSE', delaiPriseEnChargeMin: 480, delaiResolutionMin: 4320, seuilAlertePct: 80 }),
});

const SEUIL_MIN = 50;
const SEUIL_MAX = 95;

/**
 * Contrôle un jeu de politiques (RG-SLA-09, RG-REF-07) :
 * - délai de prise en charge entier strictement positif ;
 * - délai de résolution strictement supérieur au délai de prise en charge ;
 * - seuil d'alerte entier entre 50 et 95 ;
 * - délais non décroissants de Critique à Basse ;
 * - exactement une politique par priorité.
 * @param {Record<string, object>|object[]} politiques objet indexé par priorité
 *   (comme POLITIQUES_DEPART) ou liste de politiques portant leur priorité
 * @returns {{ priorite: string|null, champ: string|null, regle: string, message: string }[]}
 *   liste vide si tout est cohérent
 */
export function validerPolitiques(politiques) {
  const erreurs = [];
  const liste = Array.isArray(politiques)
    ? politiques
    : Object.entries(politiques ?? {}).map(([priorite, p]) => ({ priorite, ...p }));
  const parPriorite = {};

  for (const p of liste) {
    if (!estCode(Priorite, p?.priorite)) {
      erreurs.push({ priorite: null, champ: 'priorite', regle: 'RG-REF-07', message: `Priorité inconnue : ${String(p?.priorite)}.` });
    } else if (parPriorite[p.priorite]) {
      erreurs.push({ priorite: p.priorite, champ: 'priorite', regle: 'RG-REF-07', message: `Deux politiques pour la priorité ${Priorite[p.priorite]}.` });
    } else {
      parPriorite[p.priorite] = p;
    }
  }

  for (const [code, nom] of Object.entries(Priorite)) {
    const p = parPriorite[code];
    if (!p) {
      erreurs.push({ priorite: code, champ: null, regle: 'RG-REF-07', message: `Il manque la politique de la priorité ${nom}.` });
      continue;
    }
    const { delaiPriseEnChargeMin: pec, delaiResolutionMin: res, seuilAlertePct: seuil } = p;
    if (!Number.isInteger(pec) || pec <= 0) {
      erreurs.push({ priorite: code, champ: 'delaiPriseEnChargeMin', regle: 'RG-SLA-09', message: `${nom} : le délai de prise en charge doit être un nombre entier de minutes strictement positif.` });
    }
    if (!Number.isInteger(res) || !(res > pec)) {
      erreurs.push({ priorite: code, champ: 'delaiResolutionMin', regle: 'RG-SLA-09', message: `${nom} : le délai de résolution doit être un nombre entier de minutes supérieur au délai de prise en charge.` });
    }
    if (!Number.isInteger(seuil) || seuil < SEUIL_MIN || seuil > SEUIL_MAX) {
      erreurs.push({ priorite: code, champ: 'seuilAlertePct', regle: 'RG-SLA-09', message: `${nom} : le seuil d'alerte doit être un entier compris entre ${SEUIL_MIN} et ${SEUIL_MAX} %.` });
    }
  }

  // Les délais ne décroissent pas de Critique à Basse (RG-SLA-09) : chaque
  // priorité accorde au moins autant de temps que la précédente, plus forte.
  const ordre = Object.keys(Priorite).filter((code) => parPriorite[code]);
  for (let i = 1; i < ordre.length; i += 1) {
    const forte = parPriorite[ordre[i - 1]];
    const faible = parPriorite[ordre[i]];
    for (const [champ, nomDelai] of [['delaiPriseEnChargeMin', 'prise en charge'], ['delaiResolutionMin', 'résolution']]) {
      if (Number.isFinite(forte[champ]) && Number.isFinite(faible[champ]) && faible[champ] < forte[champ]) {
        erreurs.push({
          priorite: ordre[i],
          champ,
          regle: 'RG-SLA-09',
          message: `${Priorite[ordre[i]]} : le délai de ${nomDelai} ne peut pas être inférieur à celui de la priorité ${Priorite[ordre[i - 1]]}.`,
        });
      }
    }
  }
  return erreurs;
}

/* ---------- Échéances ---------- */

/**
 * Échéances d'un ticket (RG-SLA-03 à RG-SLA-05) :
 * - prise en charge = création + délai de prise en charge ;
 * - résolution = création + délai de résolution + suspensions cumulées ;
 * - alerte = échéance de résolution − Math.floor(délai × (100 − seuil) / 100).
 * @param {{ dateCreation: string, delaiPriseEnChargeMin: number, delaiResolutionMin: number,
 *   seuilAlerte: number, suspensionCumuleeMin?: number }} parametres
 * @returns {{ echeancePriseEnCharge: string, echeanceResolution: string, dateAlerteResolution: string }}
 */
export function calculerEcheances({ dateCreation, delaiPriseEnChargeMin, delaiResolutionMin, seuilAlerte, suspensionCumuleeMin = 0 }) {
  if (!Number.isInteger(seuilAlerte)) throw new TypeError(`Seuil d'alerte entier attendu, reçu ${String(seuilAlerte)}`);
  const echeanceResolution = ajouterMinutes(dateCreation, delaiResolutionMin + suspensionCumuleeMin);
  const avanceAlerte = Math.floor((delaiResolutionMin * (100 - seuilAlerte)) / 100);
  return {
    echeancePriseEnCharge: ajouterMinutes(dateCreation, delaiPriseEnChargeMin),
    echeanceResolution,
    dateAlerteResolution: ajouterMinutes(echeanceResolution, -avanceAlerte),
  };
}

/**
 * Fige sur le ticket les délais d'une politique et recalcule ses échéances
 * depuis la date de création, suspensions conservées (RG-SLA-02, RG-PRI-06).
 * @param {object} ticket
 * @param {{ id?: number, delaiPriseEnChargeMin: number, delaiResolutionMin: number, seuilAlertePct: number }} politique
 * @returns {object} nouveau ticket
 */
export function appliquerPolitique(ticket, politique) {
  return {
    ...ticket,
    politiqueSlaId: politique.id ?? ticket.politiqueSlaId ?? null,
    delaiPriseEnChargeMin: politique.delaiPriseEnChargeMin,
    delaiResolutionMin: politique.delaiResolutionMin,
    ...calculerEcheances({
      dateCreation: ticket.dateCreation,
      delaiPriseEnChargeMin: politique.delaiPriseEnChargeMin,
      delaiResolutionMin: politique.delaiResolutionMin,
      seuilAlerte: politique.seuilAlertePct,
      suspensionCumuleeMin: ticket.suspensionCumuleeMin ?? 0,
    }),
  };
}

/* ---------- Suspensions ---------- */

/**
 * Début d'une suspension de l'horloge de résolution (RG-SLA-06, RG-STA-05).
 * @param {object} ticket
 * @param {string} instant début de la suspension
 * @param {string} motif code de MotifAttente
 * @returns {object} nouveau ticket (debutSuspension, motifAttente renseignés)
 */
export function debuterSuspension(ticket, instant, motif) {
  millisecondes(instant);
  if (ticket.debutSuspension) throw new Error('Une suspension est déjà en cours.');
  if (!estCode(MotifAttente, motif)) throw new RangeError(`Motif d'attente inconnu : ${String(motif)}`);
  return { ...ticket, debutSuspension: instant, motifAttente: motif };
}

/** Ajoute d minutes aux suspensions et recule l'échéance et l'alerte de d (RG-SLA-07). */
function reculerEcheances(ticket, d) {
  return {
    ...ticket,
    suspensionCumuleeMin: (ticket.suspensionCumuleeMin ?? 0) + d,
    echeanceResolution: ajouterMinutes(ticket.echeanceResolution, d),
    dateAlerteResolution: ajouterMinutes(ticket.dateAlerteResolution, d),
  };
}

/**
 * Fin de la suspension en cours, de durée d (RG-SLA-07) : la durée cumulée
 * augmente de d ; l'échéance de résolution et la date d'alerte reculent de d.
 * @param {object} ticket
 * @param {string} instant fin de la suspension
 * @returns {object} nouveau ticket, sans suspension en cours
 */
export function terminerSuspension(ticket, instant) {
  if (!ticket.debutSuspension) throw new Error('Aucune suspension en cours.');
  const d = Math.max(0, dureeMinutes(ticket.debutSuspension, instant));
  return { ...reculerEcheances(ticket, d), debutSuspension: null, motifAttente: null };
}

/**
 * Réouverture après contestation (RG-CLO-05, RG-SLA-06) : la durée écoulée
 * depuis la résolution s'ajoute aux suspensions et recule les échéances ; la
 * solution, la date et le constat de résolution sont réinitialisés.
 * @param {object} ticket ticket Résolu
 * @param {string} instant instant de la réouverture
 * @returns {object} nouveau ticket
 */
export function reprendreApresReouverture(ticket, instant) {
  if (!ticket.dateResolution) throw new Error('Le ticket n’a pas de date de résolution.');
  const d = Math.max(0, dureeMinutes(ticket.dateResolution, instant));
  return {
    ...reculerEcheances(ticket, d),
    solution: null,
    dateResolution: null,
    dureeResolutionMin: null,
    resolutionDansDelai: null,
    // Décision DF-19 : le motif de dépassement justifie la résolution annulée ;
    // il est réinitialisé avec elle (RG-CLO-05 ne le cite pas).
    motifDepassement: null,
  };
}

/* ---------- États (4.9) ---------- */

const estAvantOuEgal = (a, b) => comparerInstants(a, b) <= 0;
const estApres = (a, b) => comparerInstants(a, b) > 0;

/**
 * État de l'engagement de résolution : premier cas vérifié du tableau
 * « Résolution » du 4.9 (RG-ECH-02). « Postérieur » = strictement après :
 * à l'instant exact de l'échéance, le ticket n'est pas Dépassé ; à l'instant
 * exact de l'alerte, il est À risque.
 * @param {object} ticket
 * @param {string} maintenant instant courant
 * @returns {string} code de EtatSla
 */
export function etatResolution(ticket, maintenant) {
  millisecondes(maintenant, 'maintenant');
  const { statut } = ticket;
  if (statut === 'ANNULE') return 'SANS_OBJET'; // 1
  if (statut === 'RESOLU' || statut === 'CLOS') {
    return estAvantOuEgal(ticket.dateResolution, ticket.echeanceResolution) ? 'RESPECTE' : 'NON_RESPECTE'; // 2, 3
  }
  if (statut === 'EN_ATTENTE') return 'SUSPENDU'; // 4
  if (estApres(maintenant, ticket.echeanceResolution)) return 'DEPASSE'; // 5
  if (!estApres(ticket.dateAlerteResolution, maintenant)) return 'A_RISQUE'; // 6 : égal ou postérieur
  return 'DANS_LES_DELAIS'; // 7
}

/**
 * État de l'engagement de prise en charge : premier cas vérifié du tableau
 * « Prise en charge » du 4.9 (RG-ECH-03). L'horloge de prise en charge
 * n'est jamais suspendue (RG-SLA-06).
 * @param {object} ticket
 * @param {string} maintenant instant courant
 * @returns {string} code de EtatSla
 */
export function etatPriseEnCharge(ticket, maintenant) {
  millisecondes(maintenant, 'maintenant');
  const prise = ticket.datePriseEnCharge;
  if (ticket.statut === 'ANNULE' && !prise) return 'SANS_OBJET'; // 1
  if (prise) return estAvantOuEgal(prise, ticket.echeancePriseEnCharge) ? 'RESPECTE' : 'NON_RESPECTE'; // 2, 3
  if (estApres(maintenant, ticket.echeancePriseEnCharge)) return 'DEPASSE'; // 4
  return 'DANS_LES_DELAIS'; // 5
}

/**
 * Temps restant avant une échéance, en minutes signées (RG-ECH-04) :
 * positif = temps restant, négatif = retard. Arrondi à la minute inférieure
 * (RG-SLA-10) : 30 s de retard donnent -1, comme l'état Dépassé.
 * @param {string} echeance
 * @param {string} maintenant
 * @returns {number}
 */
export function tempsRestant(echeance, maintenant) {
  return dureeMinutes(maintenant, echeance);
}

/**
 * Vrai si une résolution à cet instant serait hors délai (RG-VIO-02, RG-VIO-03).
 * @param {object} ticket
 * @param {string} instant
 * @returns {boolean}
 */
export function estHorsDelai(ticket, instant) {
  return estApres(instant, ticket.echeanceResolution);
}

/* ---------- Constats (4.10) ---------- */

/**
 * Constat de première prise en charge (RG-VIO-01) : date, durée depuis la
 * création, respect si la date est antérieure ou égale à l'échéance. Unique :
 * un ticket déjà constaté est renvoyé tel quel.
 * @param {object} ticket
 * @param {string} instant
 * @returns {object} nouveau ticket (ou le même s'il était déjà constaté)
 */
export function constatPriseEnCharge(ticket, instant) {
  if (ticket.datePriseEnCharge) return ticket;
  return {
    ...ticket,
    datePriseEnCharge: instant,
    dureePriseEnChargeMin: dureeMinutes(ticket.dateCreation, instant),
    priseEnChargeDansDelai: estAvantOuEgal(instant, ticket.echeancePriseEnCharge),
  };
}

/**
 * Constat de résolution (RG-VIO-02) : date, durée nette (durée depuis la
 * création moins les suspensions), respect si la date est antérieure ou égale
 * à l'échéance de résolution. Remplace le constat d'une résolution précédente.
 * @param {object} ticket
 * @param {string} instant
 * @returns {object} nouveau ticket
 */
export function constatResolution(ticket, instant) {
  return {
    ...ticket,
    dateResolution: instant,
    dureeResolutionMin: dureeMinutes(ticket.dateCreation, instant) - (ticket.suspensionCumuleeMin ?? 0),
    resolutionDansDelai: estAvantOuEgal(instant, ticket.echeanceResolution),
  };
}

/* ---------- Indicateurs de l'accueil (PG-02, refonte R8) ----------
   Calculés sur les tickets que le rôle voit réellement (RG-TIC-07) : le
   service passe la sélection, ces fonctions ne décident d'aucun périmètre. */

/** Nombre de jours de l'évolution de l'accueil (aujourd'hui compris). */
export const JOURS_EVOLUTION = 7;

const JOUR_TUNIS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit',
});

const MS_PAR_JOUR = 24 * 60 * MS_PAR_MINUTE;

/**
 * Jour civil d'un instant dans le fuseau Africa/Tunis (ENF-ERG-07), au format
 * AAAA-MM-JJ.
 * @param {string} instant ISO 8601 UTC
 * @returns {string} ex. jourCivilTunis('2026-12-10T23:30:00Z') === '2026-12-11'
 */
export function jourCivilTunis(instant) {
  return JOUR_TUNIS.format(millisecondes(instant));
}

/**
 * Jours civils de Tunis qui finissent à celui de `maintenant`, du plus ancien
 * au plus récent (PG-02). Tunis n'a pas d'heure d'été : un jour civil dure
 * 24 h, le pas de 24 h ne saute ni ne répète aucun jour.
 * @param {string} maintenant
 * @param {number} [jours]
 * @returns {string[]} AAAA-MM-JJ
 */
export function derniersJours(maintenant, jours = JOURS_EVOLUTION) {
  const ms = millisecondes(maintenant, 'maintenant');
  const n = Math.max(1, Math.trunc(jours));
  return Array.from({ length: n }, (_, i) => JOUR_TUNIS.format(ms - (n - 1 - i) * MS_PAR_JOUR));
}

/** Raccourcis de période des rapports (PG-08, refonte R9), en jours. */
export const PERIODES_RAPIDES = Object.freeze([7, 30, 90]);

/**
 * Période glissante des rapports (PG-08, refonte R9) : de `jours` jours avant
 * le jour civil de `maintenant` (Tunis) jusqu'à ce jour, bornes comprises,
 * comme la période par défaut du 8.5 (trente jours avant aujourd'hui à
 * aujourd'hui) : periodeGlissante(m, 30) donne la période par défaut.
 * @param {string} maintenant ISO 8601 UTC
 * @param {number} jours au moins 1
 * @returns {{ du: string, au: string }} AAAA-MM-JJ
 */
export function periodeGlissante(maintenant, jours) {
  const suite = derniersJours(maintenant, Math.max(1, Math.trunc(jours)) + 1);
  return { du: suite[0], au: suite[suite.length - 1] };
}

/**
 * Tickets créés et résolus par jour civil de Tunis (PG-02, « Évolution des
 * tickets ») :
 * - créé : dateCreation dans le jour ;
 * - résolu : dateResolution dans le jour (dernier constat de résolution,
 *   RG-VIO-02 ; un ticket rouvert n'en a plus tant qu'il n'est pas résolu de
 *   nouveau).
 * Un instant postérieur à `maintenant` n'est compté nulle part.
 * @param {object[]} tickets tickets visibles par le rôle
 * @param {string} maintenant
 * @param {number} [jours]
 * @returns {{ jours: { jour: string, crees: number, resolus: number }[], totalCrees: number, totalResolus: number }}
 */
export function evolutionTickets(tickets, maintenant, jours = JOURS_EVOLUTION) {
  const liste = derniersJours(maintenant, jours);
  const limite = millisecondes(maintenant, 'maintenant');
  const parJour = new Map(liste.map((j) => [j, { jour: j, crees: 0, resolus: 0 }]));
  const compter = (instant, cle) => {
    if (!instant || millisecondes(instant) > limite) return;
    const ligne = parJour.get(jourCivilTunis(instant));
    if (ligne) ligne[cle] += 1;
  };
  for (const t of tickets) {
    compter(t.dateCreation, 'crees');
    compter(t.dateResolution, 'resolus');
  }
  const resultat = liste.map((j) => ({ ...parJour.get(j) }));
  return {
    jours: resultat,
    totalCrees: resultat.reduce((s, j) => s + j.crees, 0),
    totalResolus: resultat.reduce((s, j) => s + j.resolus, 0),
  };
}

/**
 * Taux de respect de l'engagement de résolution (PG-02, « Taux de respect
 * SLA ») : parmi les tickets Résolu ou Clos, ceux dont l'état de résolution
 * est RESPECTE (RG-ECH-04). Aucun ticket résolu : taux null (rien à mesurer,
 * jamais 0 % ni 100 % par défaut).
 * @param {object[]} tickets tickets visibles par le rôle
 * @param {string} maintenant
 * @returns {{ resolus: number, respectes: number, nonRespectes: number, taux: number|null }}
 *   taux : pourcentage entier, arrondi à l'unité la plus proche
 */
export function tauxRespectResolution(tickets, maintenant) {
  let respectes = 0;
  let nonRespectes = 0;
  for (const t of tickets) {
    if (t.statut !== 'RESOLU' && t.statut !== 'CLOS') continue;
    if (etatResolution(t, maintenant) === 'RESPECTE') respectes += 1;
    else nonRespectes += 1;
  }
  const resolus = respectes + nonRespectes;
  return { resolus, respectes, nonRespectes, taux: resolus === 0 ? null : Math.round((respectes / resolus) * 100) };
}

/* ---------- Agrégats de la refonte « 9 écrans » (fonctions complémentaires, DF-06) ----------
   docs/refonte-9-ecrans/03-decisions.md : D-03 (tendance), D-05 (taux par jour),
   « Tickets prioritaires » (accueil) et « Tickets par équipe » (supervision).
   Même règle que tauxRespectResolution : un ticket compte comme résolu s'il est
   Résolu ou Clos ; il est rangé au jour civil de Tunis de sa dateResolution. */

/** Ticket résolu ou clos, avec sa date de résolution au plus tard à `limite` (ms). */
function resoluAvant(t, limite) {
  return (t.statut === 'RESOLU' || t.statut === 'CLOS') && Boolean(t.dateResolution) && millisecondes(t.dateResolution) <= limite;
}

/**
 * Taux de respect de la résolution par jour civil de Tunis (PG-07, RG-ECH-04 ;
 * D-05, supervision « Performance SLA ») : pour chaque jour des `jours` derniers, les tickets
 * résolus ce jour-là et ceux dont la résolution a respecté l'échéance. Un jour
 * sans ticket résolu a un taux null : c'est un trou dans la courbe, jamais 0 %.
 * @param {object[]} tickets tickets visibles par le rôle
 * @param {string} maintenant
 * @param {number} [jours]
 * @returns {{ jour: string, resolus: number, respectes: number, taux: number|null }[]}
 */
export function tauxRespectParJour(tickets, maintenant, jours = JOURS_EVOLUTION) {
  const liste = derniersJours(maintenant, jours);
  const limite = millisecondes(maintenant, 'maintenant');
  const parJour = new Map(liste.map((j) => [j, { jour: j, resolus: 0, respectes: 0, taux: null }]));
  for (const t of tickets) {
    if (!resoluAvant(t, limite)) continue;
    const ligne = parJour.get(jourCivilTunis(t.dateResolution));
    if (!ligne) continue;
    ligne.resolus += 1;
    if (etatResolution(t, maintenant) === 'RESPECTE') ligne.respectes += 1;
  }
  return liste.map((j) => {
    const l = parJour.get(j);
    return { ...l, taux: l.resolus === 0 ? null : Math.round((l.respectes / l.resolus) * 100) };
  });
}

/**
 * Taux de respect de la résolution sur une période glissante de `jours` jours
 * civils (PG-02, RG-ECH-04 ; D-03) : `decalage` = 0 pour la période qui finit aujourd'hui, 1 pour
 * la période de même longueur qui la précède. Aucun ticket résolu : taux null.
 * @param {object[]} tickets
 * @param {string} maintenant
 * @param {number} jours au moins 1
 * @param {number} [decalage]
 * @returns {{ du: string, au: string, resolus: number, respectes: number, taux: number|null }}
 */
export function tauxRespectPeriode(tickets, maintenant, jours, decalage = 0) {
  const n = Math.max(1, Math.trunc(jours));
  const suite = derniersJours(maintenant, n * (decalage + 1));
  const periode = new Set(suite.slice(0, n));
  const limite = millisecondes(maintenant, 'maintenant');
  let resolus = 0;
  let respectes = 0;
  for (const t of tickets) {
    if (!resoluAvant(t, limite) || !periode.has(jourCivilTunis(t.dateResolution))) continue;
    resolus += 1;
    if (etatResolution(t, maintenant) === 'RESPECTE') respectes += 1;
  }
  return { du: suite[0], au: suite[n - 1], resolus, respectes, taux: resolus === 0 ? null : Math.round((respectes / resolus) * 100) };
}

/**
 * Tendance d'un indicateur contre la période précédente de même longueur
 * (PG-02 ; D-03) : écart actuel − précédent, ou null si l'une des deux valeurs manque
 * (période sans donnée : aucune tendance n'est montrée).
 * @param {number|null|undefined} actuel
 * @param {number|null|undefined} precedent
 * @returns {number|null}
 */
export function tendance(actuel, precedent) {
  if (!Number.isFinite(actuel) || !Number.isFinite(precedent)) return null;
  return actuel - precedent;
}

/**
 * Tickets actifs par priorité (RG-TIC-09), dans l'ordre Critique, Haute,
 * Moyenne, Basse. Définition pure de « Tickets prioritaires » ; l'accueil de
 * la maquette ne l'appelle pas : chaque nombre y est compté par la sélection
 * de la liste que son lien ouvre (DF-26, ADRESSES_PRIORITAIRES).
 * @param {object[]} tickets tickets de la sélection du rôle
 * @returns {{ priorite: string, nombre: number }[]}
 */
export function actifsParPriorite(tickets) {
  const comptes = new Map(Object.keys(Priorite).map((p) => [p, 0]));
  for (const t of tickets) if (estActif(t.statut) && comptes.has(t.priorite)) comptes.set(t.priorite, comptes.get(t.priorite) + 1);
  return [...comptes].map(([priorite, nombre]) => ({ priorite, nombre }));
}

/**
 * Tickets actifs (RG-TIC-09) par équipe (PG-07, « Tickets par équipe »), du
 * plus grand nombre au plus petit, puis par identifiant ; une équipe sans
 * ticket actif n'apparaît pas.
 * @param {object[]} tickets
 * @returns {{ equipeId: number, nombre: number }[]}
 */
export function actifsParEquipe(tickets) {
  const comptes = new Map();
  for (const t of tickets) {
    if (!estActif(t.statut) || t.equipeId === null || t.equipeId === undefined) continue;
    comptes.set(t.equipeId, (comptes.get(t.equipeId) ?? 0) + 1);
  }
  return [...comptes].map(([equipeId, nombre]) => ({ equipeId, nombre })).sort((a, b) => b.nombre - a.nombre || a.equipeId - b.equipeId);
}
