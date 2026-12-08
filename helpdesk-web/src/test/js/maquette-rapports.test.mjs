// Étape 13 — rapports SLA (PG-08, décision DF-35) : application B simulée
// (reporting.js, contrat du 8.5, indicateurs du 8.6), client de A
// (rapports.js : accès, période, délai de 3 secondes, indisponibilité),
// cohérence avec la supervision, période de B4, réglage « Rapports lents »,
// vue rapports.html et CLAUDE.md.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  creerServiceReporting, calculerSynthese, calculerSlaParPriorite, calculerVolumes, controlerPeriode, periodeParDefaut,
  bornesPeriode, debutJourTunis, jourTunis, joursPeriode, estJourValide, taux, moyenne, MESSAGES_PERIODE, JOURS_MAXIMUM,
} from '../../main/webapp/ressources/js/maquette/services/reporting.js';
import {
  creerServiceRapports, texteTaux, texteDelai, DELAI_REPORTING_MS, MESSAGE_REPORTING_INDISPONIBLE, SANS_VALEUR,
} from '../../main/webapp/ressources/js/maquette/services/rapports.js';
import { creerServiceSupervision } from '../../main/webapp/ressources/js/maquette/services/supervision.js';
import { creerMagasin } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { creerServeur, LATENCE_RAPPORTS_LENTS } from '../../main/webapp/ressources/js/maquette/serveur.js';
import { creerChangements } from '../../main/webapp/ressources/js/maquette/changements.js';
import { creerServiceDemonstration } from '../../main/webapp/ressources/js/maquette/services/demonstration.js';
import { lireFiltres, textePeriode, barresTaux, retourDepuisRapports } from '../../main/webapp/ressources/js/pages/rapports.js';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const lire = (relatif) => readFileSync(path.join(RACINE, relatif), 'utf8');
const sansCommentaires = (texte) => texte.replace(/<!--[\s\S]*?-->/g, '');
const normaliser = (s) => s.normalize('NFKC').replace(/\s+/g, ' ');

const T0 = '2026-12-08T10:00:00.000Z';
const RESP = { id: 2 };

const stockageFactice = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

function environnement({ attendre = async () => {} } = {}) {
  const horloge = creerHorloge({ heureReelle: () => Date.parse(T0), stockage: stockageFactice() });
  const magasin = creerMagasin({ stockage: stockageFactice(), horloge, cible: null });
  const serveur = creerServeur({ latence: 0, attendre, reglages: magasin.reglages });
  const changements = creerChangements({ canal: null });
  const reporting = creerServiceReporting({ magasin, serveur, horloge });
  return {
    horloge, magasin, serveur, changements, reporting,
    rapports: creerServiceRapports({ magasin, serveur, horloge, changements, reporting }),
    supervision: creerServiceSupervision({ magasin, serveur, horloge, changements }),
    demonstration: creerServiceDemonstration({ magasin, serveur, horloge, changements }),
  };
}

async function refus(promesse) {
  try {
    await promesse;
  } catch (e) {
    return e;
  }
  throw new Error('refus attendu');
}

/* ---------- Contrat du 8.5 : forme exacte des réponses ---------- */

// Exemples du 8.5, recopiés pour comparer clés et types (les valeurs n'importent pas).
const EXEMPLES = {
  synthese: { periode: { du: '2026-12-01', au: '2026-12-31' }, ticketsCrees: 42, ticketsResolus: 35, ticketsClos: 30, ticketsAnnules: 2, ticketsRouverts: 3, stockOuvert: 9, tauxRespectPriseEnCharge: 91.4, tauxRespectResolution: 82.9, delaiMoyenPriseEnChargeMin: 47, delaiMoyenResolutionMin: 612 },
  slaParPriorite: { priorite: 'CRITIQUE', delaiCibleResolutionMin: 240, ticketsResolus: 4, resolusDansDelai: 3, resolusHorsDelai: 1, tauxRespectResolution: 75.0, delaiMoyenResolutionMin: 205 },
  chargeTechniciens: { technicienId: 5, technicien: 'Prénom Nom', equipe: 'Assistance de proximité', affectes: 2, enCours: 3, enAttente: 1, rouverts: 0, chargeTotale: 6, aRisque: 1, depasses: 0 },
  ticketsARisque: { reference: 'TK-2026-000131', titre: 'Imprimante du deuxième étage hors service', priorite: 'MOYENNE', statut: 'EN_COURS', equipe: 'Assistance de proximité', technicien: 'Prénom Nom', echeanceResolution: '2026-12-21T10:00:00Z', minutesRestantes: -35, etatResolution: 'DEPASSE', escalade: true },
  sante: { statut: 'UP', base: 'UP', horodatage: '2026-12-20T09:15:00Z' },
  volumesParCategorie: { categorie: 'Messagerie', type: 'INCIDENT', tickets: 12, part: 28.6 },
};
// Champs que le 8.6 autorise à valoir null.
const NULLABLES = new Set(['tauxRespectPriseEnCharge', 'tauxRespectResolution', 'delaiMoyenPriseEnChargeMin', 'delaiMoyenResolutionMin', 'technicien', 'part']);

function memeForme(reponse, exemple, nom) {
  assert.deepEqual(Object.keys(reponse), Object.keys(exemple), `${nom} : clés et ordre`);
  for (const [cle, valeur] of Object.entries(exemple)) {
    if (reponse[cle] === null && NULLABLES.has(cle)) continue;
    assert.equal(typeof reponse[cle], typeof valeur, `${nom}.${cle}`);
    if (valeur && typeof valeur === 'object') memeForme(reponse[cle], valeur, `${nom}.${cle}`);
  }
}

test('8.5 : chaque réponse a exactement les clés et les types de son exemple', async () => {
  const { reporting } = environnement();
  memeForme(await reporting.synthese(), EXEMPLES.synthese, 'synthese');
  const priorites = await reporting.slaParPriorite();
  for (const l of priorites) memeForme(l, EXEMPLES.slaParPriorite, 'slaParPriorite');
  const charge = await reporting.chargeTechniciens();
  assert.ok(charge.length > 0);
  for (const l of charge) memeForme(l, EXEMPLES.chargeTechniciens, 'chargeTechniciens');
  const risques = await reporting.ticketsARisque();
  assert.ok(risques.length > 0);
  for (const l of risques) memeForme(l, EXEMPLES.ticketsARisque, 'ticketsARisque');
  memeForme(await reporting.sante(), EXEMPLES.sante, 'sante');
  const volumes = await reporting.volumesParCategorie();
  assert.ok(volumes.length > 0);
  for (const l of volumes) memeForme(l, EXEMPLES.volumesParCategorie, 'volumesParCategorie');
  // Les réponses sont des données JSON : un aller-retour ne change rien.
  for (const r of [await reporting.synthese(), priorites, charge, risques, volumes]) assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
});

test('sla-par-priorite : une entrée par priorité, de CRITIQUE à BASSE, même sans ticket', async () => {
  const { reporting } = environnement();
  // Période sans aucun ticket résolu.
  const vide = await reporting.slaParPriorite('2020-01-01', '2020-01-31');
  assert.deepEqual(vide.map((l) => l.priorite), ['CRITIQUE', 'HAUTE', 'MOYENNE', 'BASSE']);
  for (const l of vide) {
    assert.deepEqual([l.ticketsResolus, l.resolusDansDelai, l.resolusHorsDelai, l.tauxRespectResolution, l.delaiMoyenResolutionMin], [0, 0, 0, null, null]);
  }
  assert.deepEqual(vide.map((l) => l.delaiCibleResolutionMin), [240, 480, 1440, 4320]);
  const s = await reporting.synthese('2020-01-01', '2020-01-31');
  assert.deepEqual([s.ticketsCrees, s.ticketsResolus, s.tauxRespectPriseEnCharge, s.tauxRespectResolution, s.delaiMoyenPriseEnChargeMin, s.delaiMoyenResolutionMin], [0, 0, null, null, null, null]);
  assert.equal(s.stockOuvert, 24); // à l'instant de l'appel, quelle que soit la période
});

test('tickets/a-risque : actifs non suspendus à risque ou dépassés, par minutes restantes croissantes (négatives en retard)', async () => {
  const { reporting, magasin } = environnement();
  const lignes = await reporting.ticketsARisque();
  const minutes = lignes.map((l) => l.minutesRestantes);
  assert.deepEqual(minutes, [...minutes].sort((a, b) => a - b));
  assert.ok(minutes[0] < 0);
  for (const l of lignes) {
    assert.ok(['A_RISQUE', 'DEPASSE'].includes(l.etatResolution));
    assert.equal(l.etatResolution === 'DEPASSE', l.minutesRestantes < 0, l.reference);
    const t = magasin.lire().tickets.find((x) => x.reference === l.reference);
    assert.notEqual(t.statut, 'EN_ATTENTE');
  }
  const equipe2 = await reporting.ticketsARisque(2);
  assert.ok(equipe2.every((l) => l.equipe === 'Réseau et systèmes'));
  assert.equal((await refus(reporting.ticketsARisque(99))).statut, 400);
});

test('sante : UP, base UP, horodatage à l\'instant de la maquette ; 503 quand la panne « Rapports » est active', async () => {
  const { reporting, serveur } = environnement();
  assert.deepEqual(await reporting.sante(), { statut: 'UP', base: 'UP', horodatage: T0 });
  serveur.definirPanne('rapports', true);
  for (const appel of [() => reporting.sante(), () => reporting.synthese(), () => reporting.chargeTechniciens(), () => reporting.volumesParCategorie()]) {
    assert.equal((await refus(appel())).code, 'REPORTING_INDISPONIBLE');
  }
});

/* ---------- Indicateurs du 8.6 sur un jeu construit à la main ---------- */

// Période du 01/12 au 07/12/2026, à Tunis : [2026-11-30T23:00Z, 2026-12-07T23:00Z[.
const PERIODE = { du: '2026-12-01', au: '2026-12-07' };
const base = { priorite: 'MOYENNE', categorieId: 1, nbReouvertures: 0, datePriseEnCharge: null, dureePriseEnChargeMin: null, priseEnChargeDansDelai: null, dateResolution: null, dureeResolutionMin: null, resolutionDansDelai: null, dateCloture: null };
const JEU = [
  { ...base, reference: 'A', statut: 'CLOS', priorite: 'HAUTE', dateCreation: '2026-12-01T10:00:00Z', datePriseEnCharge: '2026-12-01T10:30:00Z', dureePriseEnChargeMin: 30, priseEnChargeDansDelai: true, dateResolution: '2026-12-02T10:00:00Z', dureeResolutionMin: 1440, resolutionDansDelai: true, dateCloture: '2026-12-03T10:00:00Z' },
  { ...base, reference: 'B', statut: 'RESOLU', priorite: 'CRITIQUE', nbReouvertures: 1, dateCreation: '2026-12-02T10:00:00Z', datePriseEnCharge: '2026-12-02T11:30:00Z', dureePriseEnChargeMin: 90, priseEnChargeDansDelai: false, dateResolution: '2026-12-03T10:00:00Z', dureeResolutionMin: 600, resolutionDansDelai: false },
  // Annulé : compté dans ticketsAnnules, exclu des taux et des moyennes (RG-VIO-05).
  { ...base, reference: 'C', statut: 'ANNULE', dateCreation: '2026-12-03T10:00:00Z', datePriseEnCharge: '2026-12-03T10:45:00Z', dureePriseEnChargeMin: 45, priseEnChargeDansDelai: false, dateCloture: '2026-12-04T10:00:00Z', categorieId: 2 },
  // Créé le 30/11 à 23:30 heure de Tunis (hors période), pris en charge le 01/12 (dans la période).
  { ...base, reference: 'D', statut: 'EN_COURS', dateCreation: '2026-11-30T22:30:00Z', datePriseEnCharge: '2026-12-01T01:00:00Z', dureePriseEnChargeMin: 150, priseEnChargeDansDelai: true },
  // Créé le 08/12 à 00:30 heure de Tunis : hors période, alors que le jour UTC est le 07/12.
  { ...base, reference: 'E', statut: 'NOUVEAU', dateCreation: '2026-12-07T23:30:00Z' },
  // Créé le 01/12 à 00:00 heure de Tunis : borne incluse.
  { ...base, reference: 'F', statut: 'NOUVEAU', dateCreation: '2026-11-30T23:00:00Z', categorieId: 2 },
  // Rouvert, créé avant la période, ancienne résolution dans la période : ni résolu, ni rouvert de la période.
  { ...base, reference: 'G', statut: 'REOUVERT', nbReouvertures: 1, dateCreation: '2026-11-20T10:00:00Z', datePriseEnCharge: '2026-11-20T11:00:00Z', dureePriseEnChargeMin: 60, priseEnChargeDansDelai: true, dateResolution: '2026-12-05T10:00:00Z', dureeResolutionMin: 999, resolutionDansDelai: true },
];
const POLITIQUES = [
  { priorite: 'CRITIQUE', delaiResolutionMin: 240 }, { priorite: 'HAUTE', delaiResolutionMin: 480 },
  { priorite: 'MOYENNE', delaiResolutionMin: 1440 }, { priorite: 'BASSE', delaiResolutionMin: 4320 },
];

test('8.6 : chaque indicateur de la synthèse sur un jeu construit à la main', () => {
  assert.deepEqual(calculerSynthese(JEU, PERIODE, T0), {
    periode: { du: '2026-12-01', au: '2026-12-07' },
    ticketsCrees: 4, // A, B, C, F (D et E hors période à Tunis, G avant)
    ticketsResolus: 2, // A (Clos), B (Résolu) ; G rouvert n'est plus résolu
    ticketsClos: 1, // A
    ticketsAnnules: 1, // C
    ticketsRouverts: 1, // B : créé dans la période et rouvert
    stockOuvert: 4, // D, E, F, G : actifs à l'instant de l'appel
    tauxRespectPriseEnCharge: 66.7, // A, B, D pris en charge (C annulé exclu) : 2 sur 3
    tauxRespectResolution: 50, // A dans le délai, B hors délai
    delaiMoyenPriseEnChargeMin: 90, // (30 + 90 + 150) / 3
    delaiMoyenResolutionMin: 1020, // (1440 + 600) / 2
  });
});

test('8.6 : respect par priorité et volumes sur le même jeu', () => {
  assert.deepEqual(calculerSlaParPriorite(JEU, POLITIQUES, PERIODE), [
    { priorite: 'CRITIQUE', delaiCibleResolutionMin: 240, ticketsResolus: 1, resolusDansDelai: 0, resolusHorsDelai: 1, tauxRespectResolution: 0, delaiMoyenResolutionMin: 600 },
    { priorite: 'HAUTE', delaiCibleResolutionMin: 480, ticketsResolus: 1, resolusDansDelai: 1, resolusHorsDelai: 0, tauxRespectResolution: 100, delaiMoyenResolutionMin: 1440 },
    { priorite: 'MOYENNE', delaiCibleResolutionMin: 1440, ticketsResolus: 0, resolusDansDelai: 0, resolusHorsDelai: 0, tauxRespectResolution: null, delaiMoyenResolutionMin: null },
    { priorite: 'BASSE', delaiCibleResolutionMin: 4320, ticketsResolus: 0, resolusDansDelai: 0, resolusHorsDelai: 0, tauxRespectResolution: null, delaiMoyenResolutionMin: null },
  ]);
  const categories = [{ id: 1, nom: 'Poste de travail', type: 'INCIDENT' }, { id: 2, nom: 'Compte et accès', type: 'DEMANDE' }];
  assert.deepEqual(calculerVolumes(JEU, categories, PERIODE), [
    { categorie: 'Compte et accès', type: 'DEMANDE', tickets: 2, part: 50 },
    { categorie: 'Poste de travail', type: 'INCIDENT', tickets: 2, part: 50 },
  ]);
});

test('8.6 : arrondis (taux à une décimale, moyenne à la minute) et null sans dénominateur', () => {
  assert.equal(taux(2, 3), 66.7);
  assert.equal(taux(1, 3), 33.3);
  assert.equal(taux(1, 8), 12.5);
  assert.equal(taux(0, 5), 0); // zéro n'est pas null
  assert.equal(taux(0, 0), null);
  assert.equal(moyenne([1, 2]), 2);
  assert.equal(moyenne([10, 11, 11]), 11);
  assert.equal(moyenne([]), null);
  // Un taux à zéro reste « 0,0 % » ; seul null donne le tiret.
  assert.equal(normaliser(texteTaux(0)), '0,0 %');
  assert.equal(texteTaux(null), SANS_VALEUR);
});

test('8.6 : tickets annulés exclus de tous les taux et moyennes, même pris en charge ou résolus', () => {
  const annule = { ...base, reference: 'X', statut: 'ANNULE', dateCreation: '2026-12-02T08:00:00Z', datePriseEnCharge: '2026-12-02T08:10:00Z', dureePriseEnChargeMin: 10, priseEnChargeDansDelai: true, dateResolution: '2026-12-02T09:00:00Z', dureeResolutionMin: 50, resolutionDansDelai: true, dateCloture: '2026-12-02T10:00:00Z' };
  const s = calculerSynthese([annule], PERIODE, T0);
  assert.deepEqual([s.ticketsAnnules, s.ticketsResolus, s.tauxRespectPriseEnCharge, s.tauxRespectResolution, s.delaiMoyenPriseEnChargeMin, s.delaiMoyenResolutionMin], [1, 0, null, null, null, null]);
});

test('période à l\'heure de Tunis : bornes, jour civil, défaut de trente jours', () => {
  assert.equal(debutJourTunis('2026-12-08'), '2026-12-07T23:00:00.000Z');
  assert.deepEqual(bornesPeriode('2026-12-01', '2026-12-07'), { debut: '2026-11-30T23:00:00.000Z', fin: '2026-12-07T23:00:00.000Z' });
  assert.equal(jourTunis('2026-12-07T23:30:00Z'), '2026-12-08');
  assert.equal(jourTunis('2026-12-07T22:59:00Z'), '2026-12-07');
  assert.deepEqual(periodeParDefaut(T0), { du: '2026-11-08', au: '2026-12-08' });
  // Instant de la maquette juste après minuit à Tunis : « aujourd'hui » change.
  assert.deepEqual(periodeParDefaut('2026-12-08T23:30:00Z'), { du: '2026-11-09', au: '2026-12-09' });
});

/* ---------- Période (B4) ---------- */

test('période (B4) : dates valides, début avant ou égal à la fin, 366 jours au plus ; messages près des champs', () => {
  assert.deepEqual(controlerPeriode({}, T0), { du: '2026-11-08', au: '2026-12-08', erreurs: {} });
  assert.deepEqual(controlerPeriode({ du: '2026-12-05', au: '2026-12-05' }, T0).erreurs, {});
  assert.deepEqual(controlerPeriode({ du: '2026-12-09', au: '2026-12-01' }, T0).erreurs, { du: MESSAGES_PERIODE.ordre });
  assert.deepEqual(controlerPeriode({ du: '2026-02-30', au: '2026-12-01' }, T0).erreurs, { du: MESSAGES_PERIODE.invalide });
  assert.deepEqual(controlerPeriode({ du: '', au: 'demain' }, T0).erreurs, { du: MESSAGES_PERIODE.invalide, au: MESSAGES_PERIODE.invalide });
  // 366 jours, bornes comprises : accepté ; 367 : refusé ; 400 : refusé.
  assert.equal(joursPeriode('2025-12-09', '2026-12-09'), 366);
  assert.deepEqual(controlerPeriode({ du: '2025-12-09', au: '2026-12-09' }, T0).erreurs, {});
  assert.deepEqual(controlerPeriode({ du: '2025-12-08', au: '2026-12-09' }, T0).erreurs, { au: MESSAGES_PERIODE.duree });
  assert.deepEqual(controlerPeriode({ du: '2025-11-01', au: '2026-12-05' }, T0).erreurs, { au: MESSAGES_PERIODE.duree });
  assert.deepEqual(MESSAGES_PERIODE, { invalide: 'Date invalide.', ordre: 'La date de début doit précéder la date de fin.', duree: 'La période compte 366 jours au plus.' });
  assert.equal(JOURS_MAXIMUM, 366);
  assert.ok(estJourValide('2028-02-29'));
  assert.ok(!estJourValide('2027-02-29'));
});

test('PERIODE_INVALIDE (400) renvoyée par l\'application B pour une période refusée', async () => {
  const { reporting } = environnement();
  for (const [du, au] of [['2026-12-09', '2026-12-01'], ['x', '2026-12-01'], ['2025-01-01', '2026-12-01']]) {
    for (const appel of [reporting.synthese, reporting.slaParPriorite, reporting.volumesParCategorie]) {
      const e = await refus(appel(du, au));
      assert.equal(e.code, 'PERIODE_INVALIDE');
      assert.equal(e.statut, 400);
    }
  }
});

/* ---------- Client de l'application A (C, B3) ---------- */

/** Application B factice : compte les appels, répond après `lenteur` ms ou échoue. */
function reportingFactice(env, etat = { lenteur: 0, erreur: null }) {
  const appels = [];
  const vrai = env.reporting;
  const envelopper = (nom) => (...args) => {
    appels.push(nom);
    return new Promise((resoudre, rejeter) => setTimeout(() => {
      if (etat.erreur) rejeter(etat.erreur);
      else vrai[nom](...args).then(resoudre, rejeter);
    }, etat.lenteur));
  };
  const b = Object.fromEntries(['synthese', 'slaParPriorite', 'chargeTechniciens', 'ticketsARisque', 'sante', 'volumesParCategorie'].map((n) => [n, envelopper(n)]));
  return { b, appels, etat };
}

test('client : un appel au reporting par bloc affiché (E8) ; vue mise en forme ; calculé le', async () => {
  const env = environnement();
  const { b, appels } = reportingFactice(env);
  const client = creerServiceRapports({ magasin: env.magasin, serveur: env.serveur, horloge: env.horloge, changements: env.changements, reporting: b });
  const v = await client.lireRapports(RESP);
  assert.deepEqual([...appels].sort(), ['chargeTechniciens', 'slaParPriorite', 'synthese', 'ticketsARisque', 'volumesParCategorie']);
  assert.deepEqual(v.periode, { du: '2026-11-08', au: '2026-12-08' });
  assert.deepEqual(v.synthese.compteurs.map((c) => c.libelle), ['Créés', 'Résolus', 'Clos', 'Annulés', 'Rouverts', 'Stock ouvert']);
  assert.deepEqual(v.synthese.mesures.map((m) => m.cle), ['tauxRespectPriseEnCharge', 'tauxRespectResolution', 'delaiMoyenPriseEnChargeMin', 'delaiMoyenResolutionMin']);
  assert.match(normaliser(v.synthese.mesures[0].texte), /^\d+,\d %$/);
  assert.match(normaliser(v.synthese.mesures[3].texte), /^\d+ h( \d\d)?$/);
  assert.deepEqual(v.priorites.map((p) => p.libelle), ['Critique', 'Haute', 'Moyenne', 'Basse']);
  assert.equal(v.calculeLe, T0);
  assert.equal(v.calculeLeTexte, '08/12/2026 11:00');
  assert.deepEqual(v.brut.synthese, await env.reporting.synthese('2026-11-08', '2026-12-08'));
});

test('client : délai de 3 secondes (latence injectée) -> REPORTING_INDISPONIBLE, sans détail ; Réessayer réussit', async () => {
  const env = environnement();
  const fausse = reportingFactice(env, { lenteur: 120, erreur: null });
  const client = creerServiceRapports({ magasin: env.magasin, serveur: env.serveur, horloge: env.horloge, changements: env.changements, reporting: fausse.b, delaiMs: 40 });
  const debut = performance.now();
  const e = await refus(client.lireRapports(RESP));
  const duree = performance.now() - debut;
  assert.deepEqual(e, { code: 'REPORTING_INDISPONIBLE', regle: 'PG-08', message: MESSAGE_REPORTING_INDISPONIBLE });
  assert.ok(duree >= 35 && duree < 110, `abandon au délai, pas à la réponse : ${duree} ms`);
  // Réessai : B répond de nouveau à temps.
  fausse.etat.lenteur = 0;
  const v = await client.lireRapports(RESP);
  assert.equal(v.masquee, false);
  assert.equal(DELAI_REPORTING_MS, 3000);
  assert.equal(MESSAGE_REPORTING_INDISPONIBLE, 'Service de reporting indisponible');
});

test('client : délai réel de 3 secondes contre « Rapports lents » (5 s) ; minuterie injectée', async () => {
  const env = environnement();
  const programmes = [];
  let declencher = null;
  const minuterie = { programmer: (f, ms) => { programmes.push(ms); declencher = f; return 1; }, annuler: () => {} };
  const lente = { ...env.reporting, synthese: () => new Promise(() => {}) }; // B ne répond jamais
  const client = creerServiceRapports({ magasin: env.magasin, serveur: env.serveur, horloge: env.horloge, changements: env.changements, reporting: lente, minuterie });
  const promesse = client.lireRapports(RESP);
  assert.deepEqual(programmes, [3000]);
  declencher();
  assert.equal((await refus(promesse)).code, 'REPORTING_INDISPONIBLE');
  assert.ok(LATENCE_RAPPORTS_LENTS > DELAI_REPORTING_MS);
});

test('client : B arrêtée (panne « Rapports ») -> même message ; panne du serveur A transmise telle quelle', async () => {
  const env = environnement();
  env.serveur.definirPanne('rapports', true);
  assert.deepEqual(await refus(env.rapports.lireRapports(RESP)), { code: 'REPORTING_INDISPONIBLE', regle: 'PG-08', message: MESSAGE_REPORTING_INDISPONIBLE });
  env.serveur.definirPanne('rapports', false);
  assert.equal((await env.rapports.lireRapports(RESP)).masquee, false);
  env.serveur.definirPanne('serveur', true);
  assert.equal((await refus(env.rapports.lireRapports(RESP))).code, 'SERVEUR_INDISPONIBLE');
});

test('client : responsable seulement (2.4) ; période refusée ou fonction masquée -> aucun appel au reporting', async () => {
  const env = environnement();
  const { b, appels } = reportingFactice(env);
  const client = creerServiceRapports({ magasin: env.magasin, serveur: env.serveur, horloge: env.horloge, changements: env.changements, reporting: b });
  for (const id of [1, 3, 5, 7]) assert.equal((await refus(client.lireRapports({ id }))).code, 'ACCES_REFUSE', String(id));
  const e = await refus(client.lireRapports(RESP, { du: '2026-12-09', au: '2026-12-01' }));
  assert.deepEqual([e.code, e.champs], ['PERIODE_INVALIDE', { du: MESSAGES_PERIODE.ordre }]);
  assert.deepEqual((await refus(client.lireRapports(RESP, { du: '2025-11-01', au: '2026-12-05' }))).champs, { au: MESSAGES_PERIODE.duree });
  // Fonction complémentaire masquée (DF-06, DF-41) : rien n'est lu dans B ; les droits restent contrôlés avant.
  env.demonstration.definirComplementaires(false);
  assert.deepEqual(await client.lireRapports(RESP), { masquee: true });
  assert.equal((await refus(client.lireRapports({ id: 7 }))).code, 'ACCES_REFUSE');
  assert.deepEqual(appels, []);
  env.demonstration.definirComplementaires(true);
  assert.equal((await client.lireRapports(RESP)).masquee, false);
});

test('client : période sans ticket résolu -> taux et délais « — »', async () => {
  const env = environnement();
  const v = await env.rapports.lireRapports(RESP, { du: '2020-01-01', au: '2020-01-31' });
  assert.deepEqual(v.synthese.mesures.map((m) => m.texte), [SANS_VALEUR, SANS_VALEUR, SANS_VALEUR, SANS_VALEUR]);
  assert.ok(v.priorites.every((p) => p.tauxTexte === SANS_VALEUR && p.delaiMoyenTexte === SANS_VALEUR));
  assert.deepEqual(v.volumes, []);
  assert.equal(texteDelai(null), SANS_VALEUR);
  assert.equal(normaliser(texteDelai(612)), '10 h 12');
  assert.equal(normaliser(texteDelai(47)), '47 min');
  assert.equal(normaliser(texteTaux(82.9)), '82,9 %');
});

/* ---------- Cohérence avec la supervision (RG-AFF-06, RG-ECH-02) ---------- */

test('cohérence : charge, à risque et dépassés identiques à la supervision, avant et après +1 jour', async () => {
  const env = environnement();
  for (const avance of [0, 24 * 60]) {
    env.horloge.avancer(avance);
    const sup = await env.supervision.tableauSupervision(RESP);
    const charge = await env.reporting.chargeTechniciens();
    assert.deepEqual(charge.map((c) => [c.technicienId, c.affectes, c.enCours, c.enAttente, c.rouverts, c.chargeTotale, c.aRisque, c.depasses]),
      sup.charge.map((c) => [c.technicien.id, c.affectes, c.enCours, c.enAttente, c.rouverts, c.total, c.aRisque, c.depasses]));
    const risques = await env.reporting.ticketsARisque();
    const fichier = (cle) => sup.files.find((f) => f.cle === cle);
    const refsSup = (cle) => fichier(cle).lignes.map((l) => l.reference);
    assert.ok(fichier('depasses').nombre <= 20 && fichier('a-risque').nombre <= 20);
    assert.deepEqual(risques.filter((r) => r.etatResolution === 'DEPASSE').map((r) => r.reference), refsSup('depasses'));
    assert.deepEqual(risques.filter((r) => r.etatResolution === 'A_RISQUE').map((r) => r.reference), refsSup('a-risque'));
  }
});

/* ---------- Rapports lents (B3) ---------- */

test('« Rapports lents » : latence du reporting portée à 5 s, autres requêtes inchangées ; réglage persistant', async () => {
  const attentes = [];
  const env = environnement({ attendre: async (ms) => { attentes.push(ms); } });
  env.demonstration.definirRapportsLents(true);
  assert.equal(env.demonstration.etat().rapportsLents, true);
  assert.equal(env.magasin.reglages.lire().rapportsLents, true);
  await env.reporting.sante();
  await env.serveur.appeler(() => 1);
  assert.deepEqual(attentes, [5000, 0]);
  env.demonstration.definirRapportsLents(false);
  await env.reporting.sante();
  assert.deepEqual(attentes, [5000, 0, 0]);
  assert.deepEqual(env.serveur.pannes(), { serveur: false, rapports: false });
});

/* ---------- Contrôleur : fonctions pures ---------- */

test('contrôleur : paramètres, période lisible, barres de taux (« — » et barre vide), retour vers les rapports', () => {
  assert.deepEqual(lireFiltres('?du=2026-12-01&au=2026-12-07'), { du: '2026-12-01', au: '2026-12-07' });
  assert.deepEqual(lireFiltres(''), { du: null, au: null });
  assert.equal(textePeriode({ du: '2026-11-08', au: '2026-12-08' }), 'du 08/11/2026 au 08/12/2026');
  assert.deepEqual(barresTaux([
    { cle: 'CRITIQUE', libelle: 'Critique', taux: 66.7, texte: '66,7 %' },
    { cle: 'MOYENNE', libelle: 'Moyenne', taux: null, texte: '—' },
  ]), [
    { cle: 'CRITIQUE', libelle: 'Critique', largeur: 66.7, texte: '66,7 %' },
    { cle: 'MOYENNE', libelle: 'Moyenne', largeur: 0, texte: '—' },
  ]);
  assert.equal(retourDepuisRapports('?du=2026-12-01&au=2026-12-07'), '/app/rapports?du=2026-12-01&au=2026-12-07');
});

/* ---------- Vue rapports.html (B5, B6, D), menu et CLAUDE.md (E) ---------- */

test('vue : h1, période en GET avec libellés, contenu complémentaire, volumes complémentaires, tableaux avec légende et en-têtes', () => {
  const html = sansCommentaires(lire('src/main/webapp/WEB-INF/vues/rapports.html'));
  assert.match(html, /<h1>Rapports SLA<\/h1>/);
  assert.match(html, /<form class="rapports-periode" method="get" action="\/app\/rapports" novalidate data-periode>/);
  for (const nom of ['du', 'au']) {
    assert.match(html, new RegExp(`<label for="rapports-${nom}">${nom === 'du' ? 'Du' : 'Au'}</label>`));
    assert.match(html, new RegExp(`<input class="champ-controle" type="date" id="rapports-${nom}" name="${nom}"`));
    assert.match(html, new RegExp(`data-erreur-champ="${nom}"`));
  }
  assert.match(html, /<div class="rapports-contenu" data-contenu data-complementaire>/);
  assert.match(html, /<section class="rapports-bloc" aria-labelledby="volumes-titre" data-complementaire>/);
  assert.match(html, /<div class="rapports-masquee" data-masquee hidden>\s*<p>Cette fonction complémentaire est masquée dans cette démonstration\.<\/p>/);
  assert.doesNotMatch(html.match(/<div class="rapports-masquee"[\s\S]*?<\/div>/)[0], /data-complementaire/);
  const tables = [...html.matchAll(/<table\b[\s\S]*?<\/table>/g)].map((m) => m[0]);
  assert.equal(tables.length, 4);
  for (const table of tables) {
    assert.match(table, /<caption\b/);
    assert.match(table, /<th scope="col"/);
  }
  for (const graphique of ['priorites', 'charge', 'volumes']) assert.match(html, new RegExp(`data-graphique="${graphique}"`));
  assert.match(html, /data-indisponible hidden/);
  assert.match(html, /data-reessayer>Réessayer<\/button>/);
  assert.match(html, /<a class="rapports-lien" href="\/app\/supervision">/);
  assert.match(html, /<p class="rapports-calcul" data-calcul><\/p>/);
});

test('menu : entrée « Rapports » complémentaire (B6) ; CLAUDE.md : règle DF-35', () => {
  const entete = lire('src/main/webapp/WEB-INF/vues/commun/entete.html');
  assert.match(entete, /<li data-roles="RESPONSABLE" data-complementaire><a href="\/app\/rapports">Rapports<\/a><\/li>/);
  const regles = readFileSync(path.join(RACINE, '..', 'CLAUDE.md'), 'utf8');
  assert.ok(regles.includes('reporting.js simule l\'application B'));
  assert.ok(regles.includes('contrat du 8.5'));
});
