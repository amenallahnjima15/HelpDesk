// Calcul SLA (4.8 à 4.10) : échéances, suspensions, états, constats (10.3).
// Toutes les entrées sont figées en profondeur : une fonction qui modifierait
// son entrée lèverait une erreur (DF-16).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  POLITIQUES_DEPART,
  validerPolitiques,
  dureeMinutes,
  ajouterMinutes,
  calculerEcheances,
  appliquerPolitique,
  debuterSuspension,
  terminerSuspension,
  reprendreApresReouverture,
  etatResolution,
  etatPriseEnCharge,
  tempsRestant,
  estHorsDelai,
  constatPriseEnCharge,
  constatResolution,
} from '../../main/webapp/ressources/js/domaine/sla.js';
import { formaterDateHeure } from '../../main/webapp/ressources/js/noyau/format.js';

const figer = (o) => {
  for (const v of Object.values(o)) if (v && typeof v === 'object') figer(v);
  return Object.freeze(o);
};

const CREATION = '2026-12-07T08:00:00Z'; // 9 h 00 à Tunis

/** Ticket Haute créé à 08:00Z, comme l'exemple du 4.8. */
const ticketHaute = (complements = {}) =>
  figer({
    statut: 'EN_COURS',
    dateCreation: CREATION,
    suspensionCumuleeMin: 0,
    debutSuspension: null,
    motifAttente: null,
    datePriseEnCharge: null,
    dateResolution: null,
    ...calculerEcheances({ dateCreation: CREATION, delaiPriseEnChargeMin: 60, delaiResolutionMin: 480, seuilAlerte: 80 }),
    ...complements,
  });

/* ---------- Durées ---------- */

test('arrondi à la minute inférieure (RG-SLA-10) : 59 s -> 0, 119 s -> 1', () => {
  assert.equal(dureeMinutes('2026-12-07T08:00:00Z', '2026-12-07T08:00:59Z'), 0);
  assert.equal(dureeMinutes('2026-12-07T08:00:00Z', '2026-12-07T08:01:59Z'), 1);
  assert.equal(dureeMinutes('2026-12-07T08:00:00Z', '2026-12-07T08:01:00Z'), 1);
  assert.equal(dureeMinutes('2026-12-07T08:00:00.999Z', '2026-12-07T08:01:00Z'), 0);
});

test('instants : chaîne ISO 8601 UTC exigée', () => {
  assert.throws(() => dureeMinutes('2026-12-07 08:00', CREATION), TypeError);
  assert.throws(() => dureeMinutes('2026-12-07T08:00:00+01:00', CREATION), TypeError);
  assert.throws(() => ajouterMinutes(CREATION, 1.5), TypeError);
  assert.equal(ajouterMinutes(CREATION, -30), '2026-12-07T07:30:00Z');
});

/* ---------- Politiques ---------- */

test('politiques de départ du 4.8, figées, cohérentes', () => {
  assert.deepEqual(
    Object.values(POLITIQUES_DEPART).map((p) => [p.priorite, p.delaiPriseEnChargeMin, p.delaiResolutionMin, p.seuilAlertePct]),
    [['CRITIQUE', 30, 240, 80], ['HAUTE', 60, 480, 80], ['MOYENNE', 240, 1440, 80], ['BASSE', 480, 4320, 80]],
  );
  assert.ok(Object.isFrozen(POLITIQUES_DEPART.HAUTE));
  assert.deepEqual(validerPolitiques(POLITIQUES_DEPART), []);
  assert.deepEqual(validerPolitiques(Object.values(POLITIQUES_DEPART)), []);
});

const avec = (priorite, modif) => ({ ...POLITIQUES_DEPART, [priorite]: { ...POLITIQUES_DEPART[priorite], ...modif } });
const regles = (erreurs) => erreurs.map((e) => `${e.priorite}:${e.champ}`);

test('RG-SLA-09 : délai de prise en charge strictement positif', () => {
  assert.deepEqual(regles(validerPolitiques(avec('CRITIQUE', { delaiPriseEnChargeMin: 0 }))), ['CRITIQUE:delaiPriseEnChargeMin']);
  assert.deepEqual(regles(validerPolitiques(avec('CRITIQUE', { delaiPriseEnChargeMin: -5 }))), ['CRITIQUE:delaiPriseEnChargeMin']);
  assert.deepEqual(validerPolitiques(avec('CRITIQUE', { delaiPriseEnChargeMin: 1 })), []);
});

test('RG-SLA-09 : délai de résolution strictement supérieur à la prise en charge', () => {
  // Critique : résolution égale à la prise en charge (30 min) -> refusé.
  assert.deepEqual(regles(validerPolitiques(avec('CRITIQUE', { delaiResolutionMin: 30 }))), ['CRITIQUE:delaiResolutionMin']);
  assert.deepEqual(validerPolitiques(avec('CRITIQUE', { delaiResolutionMin: 31 })), []);
  // TF-24 : résolution inférieure à la prise en charge.
  assert.ok(regles(validerPolitiques(avec('BASSE', { delaiResolutionMin: 400 }))).includes('BASSE:delaiResolutionMin'));
});

test('RG-SLA-09 : seuil d\'alerte entre 50 et 95, bornes comprises', () => {
  assert.deepEqual(regles(validerPolitiques(avec('MOYENNE', { seuilAlertePct: 49 }))), ['MOYENNE:seuilAlertePct']);
  assert.deepEqual(validerPolitiques(avec('MOYENNE', { seuilAlertePct: 50 })), []);
  assert.deepEqual(validerPolitiques(avec('MOYENNE', { seuilAlertePct: 95 })), []);
  assert.deepEqual(regles(validerPolitiques(avec('MOYENNE', { seuilAlertePct: 96 }))), ['MOYENNE:seuilAlertePct']);
});

test('RG-SLA-09 : délais non décroissants de Critique à Basse', () => {
  // Haute plus exigeante que Critique : 20 min de prise en charge.
  assert.deepEqual(regles(validerPolitiques(avec('HAUTE', { delaiPriseEnChargeMin: 20 }))), ['HAUTE:delaiPriseEnChargeMin']);
  // Basse résolue plus vite que Moyenne.
  assert.deepEqual(regles(validerPolitiques(avec('BASSE', { delaiResolutionMin: 1000 }))), ['BASSE:delaiResolutionMin']);
  // Égalité permise (« ne décroissent pas »).
  assert.deepEqual(validerPolitiques(avec('HAUTE', { delaiPriseEnChargeMin: 30, delaiResolutionMin: 240 })), []);
});

test('RG-REF-07 : exactement une politique par priorité', () => {
  const sansBasse = { ...POLITIQUES_DEPART };
  delete sansBasse.BASSE;
  assert.deepEqual(regles(validerPolitiques(sansBasse)), ['BASSE:null']);
  const doublon = [...Object.values(POLITIQUES_DEPART), POLITIQUES_DEPART.HAUTE];
  assert.equal(validerPolitiques(doublon)[0].regle, 'RG-REF-07');
});

/* ---------- Échéances ---------- */

test('échéances et date d\'alerte de chaque priorité (RG-SLA-03 à 05)', () => {
  const attendu = {
    CRITIQUE: ['2026-12-07T08:30:00Z', '2026-12-07T12:00:00Z', '2026-12-07T11:12:00Z'],
    HAUTE: ['2026-12-07T09:00:00Z', '2026-12-07T16:00:00Z', '2026-12-07T14:24:00Z'],
    MOYENNE: ['2026-12-07T12:00:00Z', '2026-12-08T08:00:00Z', '2026-12-08T03:12:00Z'],
    BASSE: ['2026-12-07T16:00:00Z', '2026-12-10T08:00:00Z', '2026-12-09T17:36:00Z'],
  };
  for (const [priorite, p] of Object.entries(POLITIQUES_DEPART)) {
    const e = calculerEcheances({ dateCreation: CREATION, delaiPriseEnChargeMin: p.delaiPriseEnChargeMin, delaiResolutionMin: p.delaiResolutionMin, seuilAlerte: p.seuilAlertePct });
    assert.deepEqual([e.echeancePriseEnCharge, e.echeanceResolution, e.dateAlerteResolution], attendu[priorite], priorite);
  }
});

test('décalage d\'alerte en minutes entières : Math.floor(délai × (100 − seuil) / 100)', () => {
  // 103 × 20 / 100 = 20,6 -> 20 minutes avant l'échéance (pas 21 : arrondi inférieur).
  const e = calculerEcheances({ dateCreation: CREATION, delaiPriseEnChargeMin: 10, delaiResolutionMin: 103, seuilAlerte: 80 });
  assert.equal(e.echeanceResolution, '2026-12-07T09:43:00Z');
  assert.equal(e.dateAlerteResolution, '2026-12-07T09:23:00Z');
  // Les suspensions cumulées reculent l'échéance et l'alerte (RG-SLA-04).
  const s = calculerEcheances({ dateCreation: CREATION, delaiPriseEnChargeMin: 60, delaiResolutionMin: 480, seuilAlerte: 80, suspensionCumuleeMin: 150 });
  assert.deepEqual([s.echeancePriseEnCharge, s.echeanceResolution, s.dateAlerteResolution], ['2026-12-07T09:00:00Z', '2026-12-07T18:30:00Z', '2026-12-07T16:54:00Z']);
});

test('exemple chiffré du 4.8, de bout en bout, affichage compris', () => {
  let t = ticketHaute();
  assert.equal(t.echeancePriseEnCharge, '2026-12-07T09:00:00Z');
  assert.equal(t.echeanceResolution, '2026-12-07T16:00:00Z');
  assert.equal(t.dateAlerteResolution, '2026-12-07T14:24:00Z');
  // Attente de 10:00Z à 12:30Z, soit 150 minutes.
  t = figer({ ...debuterSuspension(t, '2026-12-07T10:00:00Z', 'INFORMATION_DEMANDEUR'), statut: 'EN_ATTENTE' });
  t = figer({ ...terminerSuspension(t, '2026-12-07T12:30:00Z'), statut: 'EN_COURS' });
  assert.equal(t.suspensionCumuleeMin, 150);
  assert.equal(t.echeanceResolution, '2026-12-07T18:30:00Z');
  assert.equal(t.dateAlerteResolution, '2026-12-07T16:54:00Z');
  // Résolu à 17:40Z : 580 min depuis la création − 150 = 430 min nettes sur 480.
  t = constatResolution(t, '2026-12-07T17:40:00Z');
  assert.equal(t.dureeResolutionMin, 430);
  assert.equal(t.resolutionDansDelai, true);
  // Affichage à Tunis (UTC+1) : 15 h 24 devient 17 h 54 après la suspension.
  assert.equal(formaterDateHeure(t.dateAlerteResolution), '07/12/2026 17:54');
  assert.equal(formaterDateHeure(t.echeanceResolution), '07/12/2026 19:30');
  assert.equal(formaterDateHeure(CREATION), '07/12/2026 09:00');
});

test('appliquerPolitique fige les délais et recalcule depuis la création, suspensions conservées (RG-PRI-06)', () => {
  const t = ticketHaute({ suspensionCumuleeMin: 30 });
  const r = appliquerPolitique(t, POLITIQUES_DEPART.BASSE);
  assert.equal(r.delaiResolutionMin, 4320);
  assert.equal(r.echeanceResolution, '2026-12-10T08:30:00Z');
  assert.equal(r.echeancePriseEnCharge, '2026-12-07T16:00:00Z');
});

/* ---------- Suspensions ---------- */

test('une suspension : cumul, échéance et alerte reculées de la même durée', () => {
  const t = debuterSuspension(ticketHaute(), '2026-12-07T09:30:00Z', 'INTERVENTION_TIERS');
  assert.equal(t.debutSuspension, '2026-12-07T09:30:00Z');
  assert.equal(t.motifAttente, 'INTERVENTION_TIERS');
  const f = terminerSuspension(figer(t), '2026-12-07T09:32:30Z'); // 2 min 30 s -> 2 min
  assert.equal(f.suspensionCumuleeMin, 2);
  assert.equal(f.echeanceResolution, '2026-12-07T16:02:00Z');
  assert.equal(f.dateAlerteResolution, '2026-12-07T14:26:00Z');
  assert.equal(f.debutSuspension, null);
  assert.equal(f.motifAttente, null);
  assert.equal(f.echeancePriseEnCharge, '2026-12-07T09:00:00Z', 'prise en charge jamais suspendue');
});

test('deux suspensions successives : les durées s\'additionnent', () => {
  let t = ticketHaute();
  t = figer(terminerSuspension(figer(debuterSuspension(t, '2026-12-07T09:00:00Z', 'INTERVENTION_TIERS')), '2026-12-07T09:45:00Z'));
  t = figer(terminerSuspension(figer(debuterSuspension(t, '2026-12-07T11:00:00Z', 'INFORMATION_DEMANDEUR')), '2026-12-07T12:15:00Z'));
  assert.equal(t.suspensionCumuleeMin, 120);
  assert.equal(t.echeanceResolution, '2026-12-07T18:00:00Z');
  assert.equal(t.dateAlerteResolution, '2026-12-07T16:24:00Z');
});

test('suspension : motif inconnu, suspension double ou absente refusés', () => {
  assert.throws(() => debuterSuspension(ticketHaute(), '2026-12-07T09:00:00Z', 'AUTRE'), RangeError);
  const t = figer(debuterSuspension(ticketHaute(), '2026-12-07T09:00:00Z', 'INTERVENTION_TIERS'));
  assert.throws(() => debuterSuspension(t, '2026-12-07T09:10:00Z', 'INTERVENTION_TIERS'), /déjà en cours/);
  assert.throws(() => terminerSuspension(ticketHaute(), '2026-12-07T09:10:00Z'), /Aucune suspension/);
});

test('réouverture après résolution : durée depuis la résolution ajoutée, résolution réinitialisée (RG-CLO-05)', () => {
  const resolu = figer({
    ...constatResolution(ticketHaute(), '2026-12-07T12:00:00Z'),
    statut: 'RESOLU',
    solution: 'Disque remplacé et partage remonté.',
    motifDepassement: null,
  });
  const r = reprendreApresReouverture(resolu, '2026-12-08T09:30:00Z'); // 21 h 30 = 1 290 min
  assert.equal(r.suspensionCumuleeMin, 1290);
  assert.equal(r.echeanceResolution, '2026-12-08T13:30:00Z');
  assert.equal(r.dateAlerteResolution, '2026-12-08T11:54:00Z');
  assert.equal(r.dateResolution, null);
  assert.equal(r.solution, null);
  assert.equal(r.dureeResolutionMin, null);
  assert.equal(r.resolutionDansDelai, null);
});

/* ---------- États (4.9) ---------- */

test('Résolution, cas 1 à 7, dans l\'ordre du tableau', () => {
  const resoluA = (date) => ticketHaute({ statut: 'RESOLU', dateResolution: date });
  const m = '2026-12-07T10:00:00Z';
  assert.equal(etatResolution(ticketHaute({ statut: 'ANNULE' }), m), 'SANS_OBJET'); // 1
  assert.equal(etatResolution(resoluA('2026-12-07T15:00:00Z'), m), 'RESPECTE'); // 2
  assert.equal(etatResolution(ticketHaute({ statut: 'CLOS', dateResolution: '2026-12-07T16:00:00Z' }), m), 'RESPECTE'); // 2, à l'échéance exacte
  assert.equal(etatResolution(resoluA('2026-12-07T16:00:01Z'), m), 'NON_RESPECTE'); // 3
  assert.equal(etatResolution(ticketHaute({ statut: 'EN_ATTENTE' }), '2026-12-07T20:00:00Z'), 'SUSPENDU'); // 4, même après l'échéance
  assert.equal(etatResolution(ticketHaute(), '2026-12-07T16:00:01Z'), 'DEPASSE'); // 5
  assert.equal(etatResolution(ticketHaute(), '2026-12-07T15:00:00Z'), 'A_RISQUE'); // 6
  assert.equal(etatResolution(ticketHaute(), m), 'DANS_LES_DELAIS'); // 7
});

test('Résolution : instant égal à l\'échéance -> À risque, pas Dépassé ; égal à l\'alerte -> À risque', () => {
  assert.equal(etatResolution(ticketHaute(), '2026-12-07T16:00:00Z'), 'A_RISQUE');
  assert.equal(etatResolution(ticketHaute(), '2026-12-07T14:24:00Z'), 'A_RISQUE');
  assert.equal(etatResolution(ticketHaute(), '2026-12-07T14:23:59Z'), 'DANS_LES_DELAIS');
});

test('Prise en charge, cas 1 à 5, dans l\'ordre du tableau', () => {
  assert.equal(etatPriseEnCharge(ticketHaute({ statut: 'ANNULE' }), '2026-12-07T10:00:00Z'), 'SANS_OBJET'); // 1
  assert.equal(etatPriseEnCharge(ticketHaute({ statut: 'ANNULE', datePriseEnCharge: '2026-12-07T08:30:00Z' }), '2026-12-07T10:00:00Z'), 'RESPECTE'); // 2, annulé après prise en charge
  assert.equal(etatPriseEnCharge(ticketHaute({ datePriseEnCharge: '2026-12-07T09:00:00Z' }), '2026-12-07T10:00:00Z'), 'RESPECTE'); // 2, à l'échéance exacte
  assert.equal(etatPriseEnCharge(ticketHaute({ datePriseEnCharge: '2026-12-07T09:00:01Z' }), '2026-12-07T10:00:00Z'), 'NON_RESPECTE'); // 3
  assert.equal(etatPriseEnCharge(ticketHaute({ statut: 'NOUVEAU' }), '2026-12-07T09:00:01Z'), 'DEPASSE'); // 4
  assert.equal(etatPriseEnCharge(ticketHaute({ statut: 'NOUVEAU' }), '2026-12-07T08:59:00Z'), 'DANS_LES_DELAIS'); // 5
});

test('Prise en charge : instant égal à l\'échéance -> Dans les délais, pas Dépassé', () => {
  assert.equal(etatPriseEnCharge(ticketHaute({ statut: 'NOUVEAU' }), '2026-12-07T09:00:00Z'), 'DANS_LES_DELAIS');
});

test('temps restant signé : positif avant l\'échéance, négatif après (RG-ECH-04)', () => {
  assert.equal(tempsRestant('2026-12-07T16:00:00Z', '2026-12-07T12:40:00Z'), 200);
  assert.equal(tempsRestant('2026-12-07T16:00:00Z', '2026-12-07T16:00:00Z'), 0);
  assert.equal(tempsRestant('2026-12-07T16:00:00Z', '2026-12-07T17:05:00Z'), -65);
  assert.equal(tempsRestant('2026-12-07T16:00:00Z', '2026-12-07T16:00:30Z'), -1, '30 s de retard : arrondi inférieur');
  assert.equal(estHorsDelai(ticketHaute(), '2026-12-07T16:00:00Z'), false);
  assert.equal(estHorsDelai(ticketHaute(), '2026-12-07T16:00:01Z'), true);
});

/* ---------- Constats (4.10) ---------- */

test('constat de prise en charge avant, à l\'échéance exacte, après (RG-VIO-01)', () => {
  const avant = constatPriseEnCharge(ticketHaute(), '2026-12-07T08:20:00Z');
  assert.deepEqual([avant.datePriseEnCharge, avant.dureePriseEnChargeMin, avant.priseEnChargeDansDelai], ['2026-12-07T08:20:00Z', 20, true]);
  assert.equal(constatPriseEnCharge(ticketHaute(), '2026-12-07T09:00:00Z').priseEnChargeDansDelai, true);
  const apres = constatPriseEnCharge(ticketHaute(), '2026-12-07T09:00:01Z');
  assert.deepEqual([apres.dureePriseEnChargeMin, apres.priseEnChargeDansDelai], [60, false]);
});

test('constat de prise en charge unique : un second appel ne change rien', () => {
  const premier = figer(constatPriseEnCharge(ticketHaute(), '2026-12-07T08:20:00Z'));
  assert.equal(constatPriseEnCharge(premier, '2026-12-07T11:00:00Z'), premier);
});

test('constat de résolution avant, à l\'échéance exacte, après (RG-VIO-02)', () => {
  const avant = constatResolution(ticketHaute(), '2026-12-07T15:00:00Z');
  assert.deepEqual([avant.dureeResolutionMin, avant.resolutionDansDelai], [420, true]);
  assert.equal(constatResolution(ticketHaute(), '2026-12-07T16:00:00Z').resolutionDansDelai, true);
  const apres = constatResolution(ticketHaute(), '2026-12-07T16:00:01Z');
  assert.deepEqual([apres.dureeResolutionMin, apres.resolutionDansDelai], [480, false]);
});
