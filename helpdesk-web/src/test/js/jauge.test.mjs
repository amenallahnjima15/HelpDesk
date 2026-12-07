// Tests de geometrieJauge() et libelleJauge() (composants/jauge.js), sans DOM.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { geometrieJauge, libelleJauge, SEUIL_DEFAUT } from '../../main/webapp/ressources/js/composants/jauge.js';

const PISTE_AVEC_ZONE = 100 / 1.2; // 83,333 % : la zone mesure 20 % de la piste
const proche = (obtenu, attendu, message) =>
  assert.ok(Math.abs(obtenu - attendu) < 0.01, `${message ?? ''} attendu ${attendu}, obtenu ${obtenu}`);

test('0 % : piste entière, remplissage nul, pas de zone de dépassement', () => {
  const g = geometrieJauge({ consomme: 0, etat: 'delais' });
  assert.equal(g.largeurPiste, 100);
  assert.equal(g.remplissage, 0);
  assert.equal(g.largeurZone, 0);
  assert.equal(g.depassement, false);
  assert.equal(g.pourcentage, 0);
});

test('50 % : remplissage à mi-piste', () => {
  const g = geometrieJauge({ consomme: 0.5, etat: 'delais' });
  assert.equal(g.remplissage, 50);
  assert.equal(g.pourcentage, 50);
});

test('100 % : piste pleine, l\'échéance n\'ouvre pas encore de zone', () => {
  const g = geometrieJauge({ consomme: 1, etat: 'risque' });
  assert.equal(g.remplissage, 100);
  assert.equal(g.depassement, false);
  assert.equal(g.largeurZone, 0);
});

test('118 % : piste pleine réduite, zone de 20 % remplie à 36 %', () => {
  const g = geometrieJauge({ consomme: 1.18, etat: 'depasse' });
  assert.equal(g.depassement, true);
  proche(g.largeurPiste, PISTE_AVEC_ZONE, 'piste');
  proche(g.largeurZone, 100 - PISTE_AVEC_ZONE, 'zone');
  proche(g.largeurZone / g.largeurPiste, 0.2, 'rapport zone/piste');
  proche(g.remplissage, g.largeurPiste, 'remplissage');
  // (1,18 - 1) / (1,5 - 1) = 36 % de la zone
  proche(g.remplissageZone, 0.36 * g.largeurZone, 'remplissage de la zone');
  assert.equal(g.pourcentage, 118);
});

test('200 % : consommation bornée à 150 %, zone entièrement remplie', () => {
  const g = geometrieJauge({ consomme: 2, etat: 'depasse' });
  assert.equal(g.consomme, 1.5);
  proche(g.remplissageZone, g.largeurZone, 'zone pleine');
  // Le pourcentage annoncé reste la vraie valeur.
  assert.equal(g.pourcentage, 200);
});

test('position du seuil : 80 % par défaut, rapportée à la piste', () => {
  assert.equal(SEUIL_DEFAUT, 0.8);
  assert.equal(geometrieJauge({ consomme: 0.3 }).seuil, 80);
  assert.equal(geometrieJauge({ consomme: 0.3, seuil: 0.75 }).seuil, 75);
  proche(geometrieJauge({ consomme: 1.2, etat: 'depasse' }).seuil, 0.8 * PISTE_AVEC_ZONE, 'seuil avec zone');
});

test('segments suspendus : positions en parts de la piste, bornés et filtrés', () => {
  const g = geometrieJauge({ consomme: 0.6, etat: 'suspendu', segmentsSuspendus: [[0.2, 0.35], [0.9, 1.4], [0.5, 0.5]] });
  assert.deepEqual(g.segments, [
    { debut: 20, largeur: 15 },
    { debut: 90, largeur: 10 },
  ]);
});

test('sans objet : piste seule, sans remplissage, seuil ni segment', () => {
  const g = geometrieJauge({ consomme: 0.7, etat: 'sans-objet', segmentsSuspendus: [[0.1, 0.2]] });
  assert.equal(g.remplissage, 0);
  assert.equal(g.seuil, null);
  assert.deepEqual(g.segments, []);
  assert.equal(g.largeurPiste, 100);
  assert.equal(g.depassement, false);
});

test('valeurs invalides : consommation négative ou absente ramenée à 0, état inconnu traité en délais', () => {
  assert.equal(geometrieJauge({ consomme: -0.4 }).remplissage, 0);
  assert.equal(geometrieJauge({ consomme: Number.NaN }).remplissage, 0);
  assert.equal(geometrieJauge({ consomme: 0.5, etat: 'inconnu' }).etat, 'delais');
});

test('aria-label complet', () => {
  assert.equal(
    libelleJauge({ consomme: 0.72, etat: 'delais', texte: '3 h 20 restantes' }),
    'Résolution : 72 % du délai consommé, 3 h 20 restantes, dans les délais',
  );
  assert.equal(libelleJauge({ etat: 'sans-objet' }), 'Résolution : sans objet');
  assert.equal(
    libelleJauge({ libelle: 'Prise en charge', consomme: 1.18, etat: 'depasse', texte: 'retard de 1 h 26' }),
    'Prise en charge : 118 % du délai consommé, retard de 1 h 26, dépassé',
  );
});
