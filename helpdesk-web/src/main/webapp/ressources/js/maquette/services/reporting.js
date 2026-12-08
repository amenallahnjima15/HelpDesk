// reporting.js — application B simulée : service de reporting SLA (8.5, 8.6,
// décision DF-35).
//
// Joue le rôle de l'application Spring Boot séparée, en lecture seule (E11) :
// chaque fonction porte le nom d'un endpoint GET et rend exactement son objet
// JSON (mêmes clés, mêmes types que les exemples du 8.5) :
//   synthese(du, au)             /indicateurs/synthese
//   slaParPriorite(du, au)       /indicateurs/sla-par-priorite
//   chargeTechniciens(equipeId)  /indicateurs/charge-techniciens
//   ticketsARisque(equipeId)     /tickets/a-risque
//   sante()                      /sante
//   volumesParCategorie(du, au)  /indicateurs/volumes-par-categorie (C)
// Chaque appel passe par serveur.appeler(…, { rapports: true }) : la panne
// « Rapports » le rejette avec REPORTING_INDISPONIBLE (503), le réglage
// « Rapports lents » le retarde de 5 secondes (PG-08, TF-31).
//
// Aucun contrôle de rôle ici : l'application B est appelée par le serveur de
// l'application A, qui contrôle l'accès (2.4) ; voir services/rapports.js.
//
// Période (8.5) : du début du jour `du` à la fin du jour `au`, dans le fuseau
// Africa/Tunis ; par défaut, de trente jours avant aujourd'hui à aujourd'hui ;
// période invalide -> 400 PERIODE_INVALIDE.
// Indicateurs (8.6) : tickets annulés exclus des taux et des moyennes
// (RG-VIO-05) ; taux arrondi à une décimale, null sans dénominateur ; moyenne
// arrondie à la minute, null sans ticket ; stockOuvert, aRisque et depasses à
// l'instant de l'appel (horloge de la maquette).

import { Priorite, estActif } from '../../domaine/enumerations.js';
import { etatResolution, comparerInstants, tempsRestant } from '../../domaine/sla.js';
import { magasin as magasinParDefaut } from '../donnees/magasin.js';
import { serveur as serveurParDefaut } from '../serveur.js';
import { horloge as horlogeParDefaut } from '../horloge.js';
import { chargesTechniciens as selectionCharges, nomComplet } from './selections.js';

const FUSEAU = 'Africa/Tunis';
const JOUR_MS = 24 * 60 * 60 * 1000;

/** Période la plus longue acceptée, en jours (8.5, PG-08). */
export const JOURS_MAXIMUM = 366;

/** Période par défaut : trente jours avant aujourd'hui (8.5). */
export const JOURS_PAR_DEFAUT = 30;

/** Messages des contrôles de la période, affichés près des champs (PG-08, DF-35 B4). */
export const MESSAGES_PERIODE = Object.freeze({
  invalide: 'Date invalide.',
  ordre: 'La date de début doit précéder la date de fin.',
  duree: `La période compte ${JOURS_MAXIMUM} jours au plus.`,
});

/* ---------- Jours et fuseau (fonctions pures) ---------- */

const FORMAT_JOUR = new Intl.DateTimeFormat('en-CA', { timeZone: FUSEAU, year: 'numeric', month: '2-digit', day: '2-digit' });
const FORMAT_HEURE_LOCALE = new Intl.DateTimeFormat('en-GB', {
  timeZone: FUSEAU, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

/** Date « AAAA-MM-JJ » existante du calendrier ? */
export function estJourValide(jour) {
  if (typeof jour !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(jour)) return false;
  const [a, m, j] = jour.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1, j));
  return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === j;
}

const jourUtc = (jour) => {
  const [a, m, j] = jour.split('-').map(Number);
  return Date.UTC(a, m - 1, j);
};

/** Jour civil d'un instant dans le fuseau Africa/Tunis : « AAAA-MM-JJ ». */
export function jourTunis(instant) {
  return FORMAT_JOUR.format(Date.parse(instant));
}

/** Jour décalé de n jours (n signé). */
export function decalerJour(jour, n) {
  return new Date(jourUtc(jour) + n * JOUR_MS).toISOString().slice(0, 10);
}

/** Nombre de jours de la période, bornes comprises. */
export function joursPeriode(du, au) {
  return Math.round((jourUtc(au) - jourUtc(du)) / JOUR_MS) + 1;
}

/** Décalage de l'heure de Tunis sur UTC à un instant, en millisecondes. */
function decalageTunis(ms) {
  const p = Object.fromEntries(FORMAT_HEURE_LOCALE.formatToParts(ms).map(({ type, value }) => [type, value]));
  return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second)) - ms;
}

/** Instant UTC du début d'un jour de Tunis (00:00 heure locale). */
export function debutJourTunis(jour) {
  const minuit = jourUtc(jour);
  return new Date(minuit - decalageTunis(minuit - decalageTunis(minuit))).toISOString();
}

/**
 * Bornes de la période (8.5) : début du jour `du` (inclus) et début du
 * lendemain de `au` (exclu), en instants UTC.
 */
export function bornesPeriode(du, au) {
  return { debut: debutJourTunis(du), fin: debutJourTunis(decalerJour(au, 1)) };
}

/** Période par défaut (8.5) : de trente jours avant aujourd'hui à aujourd'hui, à Tunis. */
export function periodeParDefaut(maintenant) {
  const au = jourTunis(maintenant);
  return { du: decalerJour(au, -JOURS_PAR_DEFAUT), au };
}

/**
 * Contrôle de la période (8.5, PG-08) : dates valides, début antérieur ou
 * égal à la fin, 366 jours au plus. Paramètre absent (null, undefined) :
 * valeur par défaut ; présent mais vide ou mal formé : « Date invalide. ».
 * @param {{ du?: string|null, au?: string|null }} periode
 * @param {string} maintenant instant courant (valeurs par défaut)
 * @returns {{ du: string, au: string, erreurs: { du?: string, au?: string } }}
 */
export function controlerPeriode({ du, au } = {}, maintenant) {
  const defaut = periodeParDefaut(maintenant);
  const valeurs = { du: du ?? defaut.du, au: au ?? defaut.au };
  const erreurs = {};
  if (!estJourValide(valeurs.du)) erreurs.du = MESSAGES_PERIODE.invalide;
  if (!estJourValide(valeurs.au)) erreurs.au = MESSAGES_PERIODE.invalide;
  if (!erreurs.du && !erreurs.au) {
    if (valeurs.du > valeurs.au) erreurs.du = MESSAGES_PERIODE.ordre;
    else if (joursPeriode(valeurs.du, valeurs.au) > JOURS_MAXIMUM) erreurs.au = MESSAGES_PERIODE.duree;
  }
  return { ...valeurs, erreurs };
}

/* ---------- Calculs (8.6, fonctions pures) ---------- */

/** Taux arrondi à une décimale ; null sans dénominateur (8.6). */
export function taux(numerateur, denominateur) {
  return denominateur === 0 ? null : Math.round((numerateur / denominateur) * 1000) / 10;
}

/** Moyenne arrondie à la minute ; null sans valeur (8.6). */
export function moyenne(valeurs) {
  return valeurs.length === 0 ? null : Math.round(valeurs.reduce((s, v) => s + v, 0) / valeurs.length);
}

const dans = (instant, { debut, fin }) => Boolean(instant) && comparerInstants(instant, debut) >= 0 && comparerInstants(instant, fin) < 0;

/** Tickets résolus dans la période : Résolu ou Clos, date de résolution dans la période (8.6). */
const resolusDans = (tickets, bornes) => tickets.filter((t) => ['RESOLU', 'CLOS'].includes(t.statut) && dans(t.dateResolution, bornes));

/** Tickets pris en charge dans la période, annulés exclus (8.6, RG-VIO-05). */
const prisEnChargeDans = (tickets, bornes) => tickets.filter((t) => t.statut !== 'ANNULE' && dans(t.datePriseEnCharge, bornes));

/** Respect d'un constat : champ enregistré par le domaine, sinon comparaison à l'échéance. */
const resolutionRespectee = (t) => t.resolutionDansDelai ?? comparerInstants(t.dateResolution, t.echeanceResolution) <= 0;
const priseEnChargeRespectee = (t) => t.priseEnChargeDansDelai ?? comparerInstants(t.datePriseEnCharge, t.echeancePriseEnCharge) <= 0;

/**
 * Synthèse d'une période (8.6), objet de /indicateurs/synthese.
 * @param {object[]} tickets
 * @param {{ du: string, au: string }} periode période contrôlée
 * @param {string} maintenant
 */
export function calculerSynthese(tickets, { du, au }, maintenant) {
  const bornes = bornesPeriode(du, au);
  const crees = tickets.filter((t) => dans(t.dateCreation, bornes));
  const resolus = resolusDans(tickets, bornes);
  const pris = prisEnChargeDans(tickets, bornes);
  return {
    periode: { du, au },
    ticketsCrees: crees.length,
    ticketsResolus: resolus.length,
    ticketsClos: tickets.filter((t) => t.statut === 'CLOS' && dans(t.dateCloture, bornes)).length,
    ticketsAnnules: tickets.filter((t) => t.statut === 'ANNULE' && dans(t.dateCloture, bornes)).length,
    ticketsRouverts: crees.filter((t) => (t.nbReouvertures ?? 0) > 0).length,
    stockOuvert: tickets.filter((t) => estActif(t.statut)).length,
    tauxRespectPriseEnCharge: taux(pris.filter(priseEnChargeRespectee).length, pris.length),
    tauxRespectResolution: taux(resolus.filter(resolutionRespectee).length, resolus.length),
    delaiMoyenPriseEnChargeMin: moyenne(pris.map((t) => t.dureePriseEnChargeMin).filter(Number.isFinite)),
    delaiMoyenResolutionMin: moyenne(resolus.map((t) => t.dureeResolutionMin).filter(Number.isFinite)),
  };
}

/**
 * Respect par priorité (8.6), tableau de /indicateurs/sla-par-priorite :
 * une entrée par priorité, de CRITIQUE à BASSE, même sans ticket.
 * @param {object[]} tickets
 * @param {object[]} politiques politiques SLA en vigueur
 * @param {{ du: string, au: string }} periode
 */
export function calculerSlaParPriorite(tickets, politiques, { du, au }) {
  const resolus = resolusDans(tickets, bornesPeriode(du, au));
  return Object.keys(Priorite).map((priorite) => {
    const siens = resolus.filter((t) => t.priorite === priorite);
    const dansDelai = siens.filter(resolutionRespectee).length;
    return {
      priorite,
      delaiCibleResolutionMin: politiques.find((p) => p.priorite === priorite)?.delaiResolutionMin ?? null,
      ticketsResolus: siens.length,
      resolusDansDelai: dansDelai,
      resolusHorsDelai: siens.length - dansDelai,
      tauxRespectResolution: taux(dansDelai, siens.length),
      delaiMoyenResolutionMin: moyenne(siens.map((t) => t.dureeResolutionMin).filter(Number.isFinite)),
    };
  });
}

/**
 * Volumes par catégorie et par type (EF-RPT-06, C) : tickets créés dans la
 * période, par couple catégorie-type, part arrondie à une décimale ; du plus
 * fréquent au moins fréquent.
 */
export function calculerVolumes(tickets, categories, { du, au }) {
  const crees = tickets.filter((t) => dans(t.dateCreation, bornesPeriode(du, au)));
  // Le type d'un ticket est celui de sa catégorie (RG-TYP-02).
  const groupes = new Map();
  for (const t of crees) {
    const categorie = categories.find((c) => c.id === t.categorieId);
    const cle = `${t.categorieId}|${categorie?.type}`;
    groupes.set(cle, { categorie: categorie?.nom ?? '', type: categorie?.type ?? '', tickets: (groupes.get(cle)?.tickets ?? 0) + 1 });
  }
  return [...groupes.values()]
    .map((g) => ({ categorie: g.categorie, type: g.type, tickets: g.tickets, part: taux(g.tickets, crees.length) }))
    .sort((a, b) => b.tickets - a.tickets || a.categorie.localeCompare(b.categorie, 'fr') || a.type.localeCompare(b.type));
}

/* ---------- Service ---------- */

/** Erreur 400 de l'application B. */
function erreur400(code, message, champs) {
  return { code, regle: '8.5', message, statut: 400, ...(champs ? { champs } : {}) };
}

/**
 * Crée l'application B simulée.
 * @param {{ magasin?: object, serveur?: object, horloge?: object }} [dependances]
 */
export function creerServiceReporting({ magasin = magasinParDefaut, serveur = serveurParDefaut, horloge = horlogeParDefaut } = {}) {
  /** Requête GET de l'application B : latence, pannes « Rapports » et « Rapports lents ». */
  const get = (operation) => serveur.appeler(operation, { rapports: true });

  function periodeValide(du, au, maintenant) {
    const p = controlerPeriode({ du, au }, maintenant);
    if (p.erreurs.du || p.erreurs.au) throw erreur400('PERIODE_INVALIDE', 'Période invalide.', p.erreurs);
    return p;
  }

  function equipeValide(donnees, equipeId) {
    if (equipeId === undefined || equipeId === null || equipeId === '') return null;
    const equipe = donnees.equipes.find((e) => String(e.id) === String(equipeId));
    if (!equipe) throw erreur400('EQUIPE_INCONNUE', 'Équipe inconnue.', { equipeId: 'Équipe inconnue.' });
    return equipe.id;
  }

  /**
   * GET /indicateurs/synthese — synthèse de la période (EF-RPT-01).
   * @param {string} [du] AAAA-MM-JJ
   * @param {string} [au] AAAA-MM-JJ
   */
  function synthese(du, au) {
    return get(() => {
      const maintenant = horloge.maintenant();
      return calculerSynthese(magasin.lire().tickets, periodeValide(du, au, maintenant), maintenant);
    });
  }

  /**
   * GET /indicateurs/sla-par-priorite — respect par priorité (EF-RPT-02).
   * @param {string} [du]
   * @param {string} [au]
   */
  function slaParPriorite(du, au) {
    return get(() => {
      const donnees = magasin.lire();
      return calculerSlaParPriorite(donnees.tickets, donnees.politiquesSla, periodeValide(du, au, horloge.maintenant()));
    });
  }

  /**
   * GET /indicateurs/charge-techniciens — charge courante (EF-RPT-03,
   * RG-AFF-06) : même sélection que la supervision (Q11).
   * @param {number|string} [equipeId]
   */
  function chargeTechniciens(equipeId) {
    return get(() => {
      const donnees = magasin.lire();
      const equipe = equipeValide(donnees, equipeId);
      return selectionCharges(donnees, horloge.maintenant(), equipe).map((c) => ({
        technicienId: c.technicien.id,
        technicien: c.technicien.nomComplet,
        equipe: c.equipe.nom,
        affectes: c.affectes,
        enCours: c.enCours,
        enAttente: c.enAttente,
        rouverts: c.rouverts,
        chargeTotale: c.total,
        aRisque: c.aRisque,
        depasses: c.depasses,
      }));
    });
  }

  /**
   * GET /tickets/a-risque — tickets actifs non suspendus à risque ou dépassés
   * (EF-RPT-04, RG-ECH-02), par minutes restantes croissantes ; une valeur
   * négative mesure le retard.
   * @param {number|string} [equipeId]
   */
  function ticketsARisque(equipeId) {
    return get(() => {
      const donnees = magasin.lire();
      const equipe = equipeValide(donnees, equipeId);
      const maintenant = horloge.maintenant();
      return donnees.tickets
        .filter((t) => estActif(t.statut) && (equipe === null || t.equipeId === equipe))
        .map((t) => ({ t, etat: etatResolution(t, maintenant) }))
        .filter(({ etat }) => etat === 'A_RISQUE' || etat === 'DEPASSE')
        .map(({ t, etat }) => {
          const technicien = donnees.utilisateurs.find((u) => u.id === t.technicienId);
          return {
            reference: t.reference,
            titre: t.titre,
            priorite: t.priorite,
            statut: t.statut,
            equipe: donnees.equipes.find((e) => e.id === t.equipeId)?.nom ?? '',
            technicien: technicien ? nomComplet(technicien) : null,
            echeanceResolution: t.echeanceResolution,
            minutesRestantes: tempsRestant(t.echeanceResolution, maintenant),
            etatResolution: etat,
            escalade: Boolean(t.escalade),
          };
        })
        .sort((a, b) => a.minutesRestantes - b.minutesRestantes || a.reference.localeCompare(b.reference));
    });
  }

  /** GET /sante — état du service et de sa connexion à la base (EF-RPT-05). */
  function sante() {
    return get(() => {
      magasin.lire(); // « connexion à la base » : lecture du magasin
      return { statut: 'UP', base: 'UP', horodatage: horloge.maintenant() };
    });
  }

  /**
   * GET /indicateurs/volumes-par-categorie — volumes par catégorie et par
   * type (EF-RPT-06, fonction complémentaire).
   * @param {string} [du]
   * @param {string} [au]
   */
  function volumesParCategorie(du, au) {
    return get(() => {
      const donnees = magasin.lire();
      return calculerVolumes(donnees.tickets, donnees.categories, periodeValide(du, au, horloge.maintenant()));
    });
  }

  return Object.freeze({ synthese, slaParPriorite, chargeTechniciens, ticketsARisque, sante, volumesParCategorie });
}

const service = creerServiceReporting();

export const { synthese, slaParPriorite, chargeTechniciens, ticketsARisque, sante, volumesParCategorie } = service;
