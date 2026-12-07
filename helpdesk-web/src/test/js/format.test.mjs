// Mise en forme des dates et durées (noyau/format.js) : heure de Tunis,
// heures et minutes, espace insécable entre nombre et unité.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { formaterDateHeure, formaterDuree, libelleTempsRestant } from '../../main/webapp/ressources/js/noyau/format.js';

const NBSP = ' ';
const lisible = (texte) => texte.replaceAll(NBSP, ' ');

test('formaterDateHeure : jj/mm/aaaa hh:mm à Tunis (ENF-ERG-07)', () => {
  assert.equal(formaterDateHeure('2026-12-07T08:00:00Z'), '07/12/2026 09:00');
  assert.equal(formaterDateHeure('2026-12-07T16:54:00Z'), '07/12/2026 17:54');
  assert.equal(formaterDateHeure('2026-12-07T23:05:00Z'), '08/12/2026 00:05', 'minuit à Tunis, 23 h en UTC');
  assert.equal(formaterDateHeure('2026-12-31T23:30:00Z'), '01/01/2027 00:30');
  assert.equal(formaterDateHeure('2026-07-01T11:00:00Z'), '01/07/2026 12:00', 'pas d\'heure d\'été à Tunis');
});

test('formaterDateHeure : instant illisible refusé', () => {
  assert.throws(() => formaterDateHeure('hier'), RangeError);
  assert.throws(() => formaterDateHeure(null), RangeError);
});

test('formaterDuree : « 45 min », « 1 h 05 », « 72 h », jamais de jours (RG-ECH-04)', () => {
  assert.equal(lisible(formaterDuree(0)), '0 min');
  assert.equal(lisible(formaterDuree(45)), '45 min');
  assert.equal(lisible(formaterDuree(59)), '59 min');
  assert.equal(lisible(formaterDuree(60)), '1 h');
  assert.equal(lisible(formaterDuree(65)), '1 h 05');
  assert.equal(lisible(formaterDuree(200)), '3 h 20');
  assert.equal(lisible(formaterDuree(1500)), '25 h');
  assert.equal(lisible(formaterDuree(4320)), '72 h');
});

test('formaterDuree : espace insécable U+00A0 entre nombre et unité', () => {
  assert.equal(formaterDuree(45), `45${NBSP}min`);
  assert.equal(formaterDuree(65), `1${NBSP}h${NBSP}05`);
  assert.equal(formaterDuree(4320), `72${NBSP}h`);
  assert.ok(!formaterDuree(65).includes(' '), 'aucune espace sécable');
});

test('formaterDuree : durée négative ou non entière refusée', () => {
  assert.throws(() => formaterDuree(-1), RangeError);
  assert.throws(() => formaterDuree(1.5), RangeError);
});

test('libelleTempsRestant : « 3 h 20 restantes », « retard de 1 h 05 » (9.1)', () => {
  assert.equal(lisible(libelleTempsRestant(200)), '3 h 20 restantes');
  assert.equal(lisible(libelleTempsRestant(-65)), 'retard de 1 h 05');
  assert.equal(lisible(libelleTempsRestant(45)), '45 min restantes');
  assert.equal(lisible(libelleTempsRestant(-1)), 'retard de 1 min');
  assert.equal(lisible(libelleTempsRestant(1)), '1 min restante');
  assert.equal(lisible(libelleTempsRestant(0)), '0 min restante');
  assert.equal(lisible(libelleTempsRestant(60)), '1 h restante');
  assert.throws(() => libelleTempsRestant(2.5), RangeError);
});
