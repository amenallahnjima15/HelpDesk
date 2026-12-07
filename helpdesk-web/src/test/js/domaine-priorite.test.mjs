// Matrice de priorité (RG-PRI-03) : les neuf combinaisons (10.3).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { calculerPriorite, MATRICE_PRIORITE } from '../../main/webapp/ressources/js/domaine/priorite.js';

const CAS = [
  ['ELEVE', 'ELEVEE', 'CRITIQUE'],
  ['ELEVE', 'MOYENNE', 'HAUTE'],
  ['ELEVE', 'FAIBLE', 'MOYENNE'],
  ['MOYEN', 'ELEVEE', 'HAUTE'],
  ['MOYEN', 'MOYENNE', 'MOYENNE'],
  ['MOYEN', 'FAIBLE', 'BASSE'],
  ['FAIBLE', 'ELEVEE', 'MOYENNE'],
  ['FAIBLE', 'MOYENNE', 'BASSE'],
  ['FAIBLE', 'FAIBLE', 'BASSE'],
];

for (const [impact, urgence, attendu] of CAS) {
  test(`impact ${impact}, urgence ${urgence} -> ${attendu}`, () => {
    assert.equal(calculerPriorite(impact, urgence), attendu);
  });
}

test('exemples du 4.3 : serveur de fichiers -> Critique ; imprimante -> Basse', () => {
  assert.equal(calculerPriorite('ELEVE', 'ELEVEE'), 'CRITIQUE');
  assert.equal(calculerPriorite('FAIBLE', 'MOYENNE'), 'BASSE');
});

test('code inconnu : erreur explicite', () => {
  assert.throws(() => calculerPriorite('ELEVEE', 'ELEVEE'), { name: 'RangeError', message: 'Impact inconnu : ELEVEE' });
  assert.throws(() => calculerPriorite('ELEVE', 'ELEVE'), { name: 'RangeError', message: 'Urgence inconnue : ELEVE' });
  assert.throws(() => calculerPriorite(undefined, 'FAIBLE'), /Impact inconnu/);
});

test('la matrice est figée', () => {
  assert.ok(Object.isFrozen(MATRICE_PRIORITE) && Object.isFrozen(MATRICE_PRIORITE.ELEVE));
});
