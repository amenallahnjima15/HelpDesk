// Service de supervision (maquette/services/supervision.js) : files Q06, Q07,
// Q08 triées (RG-ECH-05, RG-ECH-06), escaladés Q09 (RG-ESC-07), compteurs
// Q10, charge Q11 (RG-AFF-06), validation échue Q17 ; réservé au responsable.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { creerServiceSupervision } from '../../main/webapp/ressources/js/maquette/services/supervision.js';
import { creerServiceTickets } from '../../main/webapp/ressources/js/maquette/services/tickets.js';
import { creerMagasin } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { creerServeur } from '../../main/webapp/ressources/js/maquette/serveur.js';
import { comparerInstants, etatResolution } from '../../main/webapp/ressources/js/domaine/sla.js';
import { estActif } from '../../main/webapp/ressources/js/domaine/enumerations.js';

const T0 = '2026-12-08T10:00:00.000Z';
const stockageFactice = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
function environnement() {
  const horloge = creerHorloge({ heureReelle: () => Date.parse(T0), stockage: stockageFactice() });
  const magasin = creerMagasin({ stockage: stockageFactice(), horloge, cible: null });
  const serveur = creerServeur({ latence: 0, attendre: async () => {}, reglages: magasin.reglages });
  return {
    horloge,
    magasin,
    supervision: creerServiceSupervision({ magasin, serveur, horloge }),
    tickets: creerServiceTickets({ magasin, serveur, horloge }),
  };
}

const RESP = { id: 2 };
const croissant = (valeurs) => valeurs.every((v, i) => i === 0 || comparerInstants(valeurs[i - 1], v) <= 0);

test('réservée au responsable (matrice 2.4)', async () => {
  const { supervision } = environnement();
  for (const id of [1, 3, 7]) {
    await assert.rejects(supervision.ticketsARisque({ id }), { code: 'ACCES_REFUSE' });
    await assert.rejects(supervision.compterTicketsActifs({ id }), { code: 'ACCES_REFUSE' });
  }
});

test('Q06, Q07, Q08 : les files du jeu contiennent les tickets prévus au 10.2, triées par échéance (TF-21, RG-ECH-06)', async () => {
  const { supervision } = environnement();
  const risque = await supervision.ticketsARisque(RESP);
  const depasses = await supervision.ticketsDepasses(RESP);
  const retard = await supervision.ticketsEnRetardDePriseEnCharge(RESP);
  assert.deepEqual([risque.length, depasses.length, retard.length], [3, 2, 2]);
  assert.ok(risque.every((l) => l.statut === 'EN_COURS' && l.resolution.etat === 'A_RISQUE'));
  assert.ok(depasses.every((l) => l.statut === 'EN_COURS' && l.resolution.etat === 'DEPASSE'));
  assert.ok(retard.every((l) => l.statut === 'NOUVEAU' && l.priseEnCharge.etat === 'DEPASSE'));
  assert.ok(croissant(risque.map((l) => l.resolution.echeance)));
  assert.ok(croissant(depasses.map((l) => l.resolution.echeance)));
  assert.ok(croissant(retard.map((l) => l.priseEnCharge.echeance)));
  // Le plus en retard en premier.
  assert.ok(depasses[0].resolution.tempsRestantMin <= depasses[1].resolution.tempsRestantMin);
});

test('files : tickets actifs non suspendus seulement (RG-ECH-05)', async () => {
  const { supervision, magasin } = environnement();
  const suspendu = magasin.lire().tickets.find((t) => t.statut === 'EN_ATTENTE');
  const toutes = [
    ...(await supervision.ticketsARisque(RESP)),
    ...(await supervision.ticketsDepasses(RESP)),
    ...(await supervision.ticketsEnRetardDePriseEnCharge(RESP)),
  ];
  assert.ok(toutes.every((l) => estActif(l.statut) && l.statut !== 'EN_ATTENTE'));
  assert.ok(!toutes.some((l) => l.reference === suspendu.reference));
});

test('Q09 : escaladés du plus ancien au plus récent (RG-ESC-07)', async () => {
  const { supervision, tickets, magasin } = environnement();
  const initiaux = await supervision.ticketsEscalades(RESP);
  assert.equal(initiaux.length, 1);
  assert.equal(initiaux[0].statut, 'REOUVERT');
  // Nouvelle escalade, plus récente : elle vient après.
  const t = magasin.lire().tickets.find((x) => x.statut === 'EN_COURS' && x.technicienId === 6 && !x.escalade);
  await tickets.agir({ id: 6 }, t.reference, 'escalader', { motif: 'Arbitrage nécessaire sur la priorité.', versionAttendue: t.version });
  const apres = await supervision.ticketsEscalades(RESP);
  assert.deepEqual(apres.map((l) => l.reference), [initiaux[0].reference, t.reference]);
  assert.ok(croissant(apres.map((l) => l.dateEscalade)));
});

test('Q10 : chaque compteur est égal au nombre de tickets actifs correspondants (EF-SUP-04)', async () => {
  const { supervision, magasin } = environnement();
  const c = await supervision.compterTicketsActifs(RESP);
  const actifs = magasin.lire().tickets.filter((t) => estActif(t.statut));
  assert.equal(c.total, actifs.length);
  assert.deepEqual(c.parStatut.map((s) => s.code), ['NOUVEAU', 'AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'REOUVERT']);
  for (const s of c.parStatut) assert.equal(s.nombre, actifs.filter((t) => t.statut === s.code).length, s.code);
  for (const p of c.parPriorite) assert.equal(p.nombre, actifs.filter((t) => t.priorite === p.code).length, p.code);
  assert.deepEqual(c.parStatut.map((s) => s.nombre), [6, 3, 10, 3, 2]); // 10.2
  assert.equal(c.parPriorite.reduce((s, p) => s + p.nombre, 0), c.total);
  assert.equal(c.parStatut[0].libelle, 'Nouveau');
});

test('Q11 : charge par technicien égale au jeu de données (RG-AFF-06, TF-22)', async () => {
  const { supervision, magasin } = environnement();
  const charge = await supervision.chargeParTechnicien(RESP);
  const d = magasin.lire();
  assert.equal(charge.length, 4);
  for (const ligne of charge) {
    const siens = d.tickets.filter((t) => t.technicienId === ligne.technicien.id);
    const n = (statut) => siens.filter((t) => t.statut === statut).length;
    assert.deepEqual(
      [ligne.affectes, ligne.enCours, ligne.enAttente, ligne.rouverts],
      [n('AFFECTE'), n('EN_COURS'), n('EN_ATTENTE'), n('REOUVERT')],
      ligne.technicien.nomComplet,
    );
    assert.equal(ligne.total, ligne.affectes + ligne.enCours + ligne.enAttente + ligne.rouverts);
    assert.equal(ligne.aRisque, siens.filter((t) => ['AFFECTE', 'EN_COURS', 'REOUVERT'].includes(t.statut) && etatResolution(t, T0) === 'A_RISQUE').length);
  }
  assert.equal(charge.reduce((s, l) => s + l.aRisque, 0), 3);
  assert.equal(charge.reduce((s, l) => s + l.depasses, 0), 2);
});

test('Q17 : un ticket résolu dont la validation est échue, avec sa limite (RG-CLO-07)', async () => {
  const { supervision } = environnement();
  const echus = await supervision.ticketsValidationEchue(RESP);
  assert.equal(echus.length, 1);
  assert.equal(echus[0].statut, 'RESOLU');
  assert.ok(comparerInstants(echus[0].limiteValidation, T0) < 0);
  assert.match(echus[0].limiteValidationTexte, /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
});

test('filtre par équipe (PG-07) ; équipe inexistante refusée', async () => {
  const { supervision } = environnement();
  const risque = await supervision.ticketsARisque(RESP, { equipeId: 3 });
  assert.ok(risque.every((l) => l.equipe.id === 3));
  assert.ok(risque.length < 3);
  const charge = await supervision.chargeParTechnicien(RESP, { equipeId: 1 });
  assert.equal(charge.length, 2);
  await assert.rejects(supervision.ticketsDepasses(RESP, { equipeId: 99 }), { code: 'CONDITION_NON_REMPLIE' });
});

test('horloge avancée : les files sont recalculées à la lecture (RG-ECH-01)', async () => {
  const { supervision, horloge } = environnement();
  const avant = (await supervision.ticketsDepasses(RESP)).length;
  horloge.avancer(180);
  const apres = (await supervision.ticketsDepasses(RESP)).length;
  assert.ok(apres > avant, `${avant} -> ${apres}`);
  horloge.avancer(7 * 1440);
  assert.ok((await supervision.ticketsValidationEchue(RESP)).length > 1);
});
