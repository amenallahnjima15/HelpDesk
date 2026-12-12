// Indicateurs de l'accueil (PG-02, refonte R8) : évolution par jour civil de
// Tunis et taux de respect de l'engagement de résolution. Fonctions pures.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  JOURS_EVOLUTION, jourCivilTunis, derniersJours, evolutionTickets, tauxRespectResolution,
} from '../../main/webapp/ressources/js/domaine/sla.js';

const MAINTENANT = '2026-12-10T09:00:00Z'; // 10/12/2026 10:00 à Tunis

const ticket = (champs) => Object.freeze({
  statut: 'EN_COURS',
  dateCreation: '2026-12-08T08:00:00Z',
  dateResolution: null,
  echeanceResolution: '2026-12-12T08:00:00Z',
  dateAlerteResolution: '2026-12-11T08:00:00Z',
  ...champs,
});

test('jourCivilTunis : jour civil à Tunis (UTC+1), instant illisible refusé', () => {
  assert.equal(jourCivilTunis('2026-12-10T22:59:59Z'), '2026-12-10');
  assert.equal(jourCivilTunis('2026-12-10T23:00:00Z'), '2026-12-11'); // minuit à Tunis
  assert.equal(jourCivilTunis('2026-12-31T23:30:00.000Z'), '2027-01-01');
  for (const v of ['10/12/2026', '', null, undefined]) assert.throws(() => jourCivilTunis(v), TypeError, String(v));
});

test('derniersJours : sept jours civils consécutifs, aujourd\'hui en dernier', () => {
  assert.equal(JOURS_EVOLUTION, 7);
  assert.deepEqual(derniersJours(MAINTENANT), [
    '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10',
  ]);
  // Juste avant minuit à Tunis : le jour courant est encore le 10.
  assert.equal(derniersJours('2026-12-10T22:59:00Z').at(-1), '2026-12-10');
  assert.equal(derniersJours('2026-12-10T23:00:00Z').at(-1), '2026-12-11');
  assert.deepEqual(derniersJours('2027-01-02T12:00:00Z', 3), ['2026-12-31', '2027-01-01', '2027-01-02']);
  assert.throws(() => derniersJours('demain'), TypeError);
});

test('evolutionTickets : créés et résolus par jour, hors période et futur ignorés', () => {
  const tickets = [
    ticket({ dateCreation: '2026-12-10T08:00:00Z' }),
    ticket({ dateCreation: '2026-12-09T23:30:00Z' }), // 10/12 00:30 à Tunis
    ticket({ dateCreation: '2026-12-09T10:00:00Z', statut: 'RESOLU', dateResolution: '2026-12-10T08:30:00Z' }),
    ticket({ dateCreation: '2026-12-01T10:00:00Z', statut: 'CLOS', dateResolution: '2026-12-04T10:00:00Z' }),
    ticket({ dateCreation: '2026-12-03T22:59:00Z' }), // 03/12 23:59 à Tunis : hors des sept jours
    ticket({ dateCreation: '2026-12-10T10:00:00Z' }), // après maintenant : ignoré
  ];
  const entree = JSON.stringify(tickets);
  const e = evolutionTickets(tickets, MAINTENANT);
  assert.equal(e.jours.length, 7);
  assert.deepEqual(e.jours.at(-1), { jour: '2026-12-10', crees: 2, resolus: 1 });
  assert.deepEqual(e.jours.at(-2), { jour: '2026-12-09', crees: 1, resolus: 0 });
  assert.deepEqual(e.jours[0], { jour: '2026-12-04', crees: 0, resolus: 1 });
  assert.equal(e.totalCrees, 3);
  assert.equal(e.totalResolus, 2);
  assert.equal(JSON.stringify(tickets), entree); // aucune entrée modifiée
});

test('evolutionTickets : aucun ticket -> sept jours à zéro', () => {
  const e = evolutionTickets([], MAINTENANT);
  assert.equal(e.jours.length, 7);
  assert.ok(e.jours.every((j) => j.crees === 0 && j.resolus === 0));
  assert.equal(e.totalCrees + e.totalResolus, 0);
});

test('tauxRespectResolution : résolus et clos seulement, RESPECTE au sens de etatResolution', () => {
  const tickets = [
    ticket({ statut: 'RESOLU', dateResolution: '2026-12-09T08:00:00Z' }), // avant l'échéance
    ticket({ statut: 'CLOS', dateResolution: '2026-12-12T08:00:00Z' }), // à l'échéance : respecté
    ticket({ statut: 'CLOS', dateResolution: '2026-12-12T08:01:00Z' }), // après : non respecté
    ticket({ statut: 'EN_COURS' }),
    ticket({ statut: 'ANNULE' }),
    ticket({ statut: 'REOUVERT' }),
  ];
  assert.deepEqual(tauxRespectResolution(tickets, MAINTENANT), { resolus: 3, respectes: 2, nonRespectes: 1, taux: 67 });
});

test('tauxRespectResolution : aucun ticket résolu -> taux null, jamais 0 % ni 100 %', () => {
  assert.deepEqual(tauxRespectResolution([ticket({}), ticket({ statut: 'ANNULE' })], MAINTENANT), { resolus: 0, respectes: 0, nonRespectes: 0, taux: null });
  assert.equal(tauxRespectResolution([], MAINTENANT).taux, null);
});
