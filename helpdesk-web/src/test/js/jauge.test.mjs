// Tests de geometrieJauge() et libelleJauge() (composants/jauge.js), sans DOM.
// États aux codes de EtatSla (DF-13) ; repère d'échéance constant (DF-14).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { geometrieJauge, libelleJauge, SEUIL_DEFAUT, LARGEUR_PISTE } from '../../main/webapp/ressources/js/composants/jauge.js';

const PISTE = 100 / 1.2; // 83,333 % : la zone de dépassement, réservée, mesure 20 % de la piste
const ZONE = 100 - PISTE;
const proche = (obtenu, attendu, message) =>
  assert.ok(Math.abs(obtenu - attendu) < 0.01, `${message ?? ''} attendu ${attendu}, obtenu ${obtenu}`);

test('A2 : repère d\'échéance au même endroit à 10 %, 100 % et 140 %', () => {
  const pistes = [
    geometrieJauge({ consomme: 0.1, etat: 'DANS_LES_DELAIS' }),
    geometrieJauge({ consomme: 1, etat: 'A_RISQUE' }),
    geometrieJauge({ consomme: 1.4, etat: 'DEPASSE' }),
  ].map((g) => g.largeurPiste);
  assert.equal(new Set(pistes).size, 1, `largeurs de piste : ${pistes.join(', ')}`);
  proche(pistes[0], PISTE, 'piste');
  proche(LARGEUR_PISTE, PISTE, 'constante');
  // Sans objet aussi : les lignes d'une liste restent alignées.
  assert.equal(geometrieJauge({ etat: 'SANS_OBJET' }).largeurPiste, pistes[0]);
});

test('0 % : zone réservée mais vide, remplissage nul', () => {
  const g = geometrieJauge({ consomme: 0, etat: 'DANS_LES_DELAIS' });
  proche(g.largeurPiste, PISTE, 'piste');
  proche(g.largeurZone, ZONE, 'zone réservée');
  assert.equal(g.remplissage, 0);
  assert.equal(g.remplissageZone, 0);
  assert.equal(g.depassement, false);
  assert.equal(g.pourcentage, 0);
});

test('50 % : remplissage à mi-piste', () => {
  const g = geometrieJauge({ consomme: 0.5, etat: 'DANS_LES_DELAIS' });
  proche(g.remplissage, PISTE / 2, 'remplissage');
  assert.equal(g.pourcentage, 50);
});

test('100 % : piste pleine, l\'échéance ne remplit pas encore la zone', () => {
  const g = geometrieJauge({ consomme: 1, etat: 'A_RISQUE' });
  proche(g.remplissage, PISTE, 'remplissage');
  assert.equal(g.depassement, false);
  assert.equal(g.remplissageZone, 0);
});

test('118 % : piste pleine, zone de 20 % remplie à 36 %', () => {
  const g = geometrieJauge({ consomme: 1.18, etat: 'DEPASSE' });
  assert.equal(g.depassement, true);
  proche(g.largeurZone / g.largeurPiste, 0.2, 'rapport zone/piste');
  proche(g.remplissage, g.largeurPiste, 'remplissage');
  // (1,18 - 1) / (1,5 - 1) = 36 % de la zone
  proche(g.remplissageZone, 0.36 * g.largeurZone, 'remplissage de la zone');
  assert.equal(g.pourcentage, 118);
});

test('200 % : consommation bornée à 150 %, zone entièrement remplie', () => {
  const g = geometrieJauge({ consomme: 2, etat: 'DEPASSE' });
  assert.equal(g.consomme, 1.5);
  proche(g.remplissageZone, g.largeurZone, 'zone pleine');
  // Le pourcentage annoncé reste la vraie valeur.
  assert.equal(g.pourcentage, 200);
});

test('position du seuil : 80 % par défaut, rapportée à la piste', () => {
  assert.equal(SEUIL_DEFAUT, 0.8);
  proche(geometrieJauge({ consomme: 0.3 }).seuil, 0.8 * PISTE, 'seuil 80 %');
  proche(geometrieJauge({ consomme: 0.3, seuil: 0.75 }).seuil, 0.75 * PISTE, 'seuil 75 %');
  assert.equal(geometrieJauge({ consomme: 1.2, etat: 'DEPASSE' }).seuil, geometrieJauge({ consomme: 0.2 }).seuil);
});

test('segments suspendus : positions en parts de la piste, bornés et filtrés', () => {
  const g = geometrieJauge({ consomme: 0.6, etat: 'SUSPENDU', segmentsSuspendus: [[0.2, 0.35], [0.9, 1.4], [0.5, 0.5]] });
  assert.equal(g.segments.length, 2);
  proche(g.segments[0].debut, 0.2 * PISTE, 'début 1');
  proche(g.segments[0].largeur, 0.15 * PISTE, 'largeur 1');
  proche(g.segments[1].debut, 0.9 * PISTE, 'début 2');
  proche(g.segments[1].largeur, 0.1 * PISTE, 'largeur 2 bornée à l\'échéance');
});

test('sans objet : piste seule, sans remplissage, seuil ni segment', () => {
  const g = geometrieJauge({ consomme: 0.7, etat: 'SANS_OBJET', segmentsSuspendus: [[0.1, 0.2]] });
  assert.equal(g.remplissage, 0);
  assert.equal(g.seuil, null);
  assert.deepEqual(g.segments, []);
  assert.equal(g.depassement, false);
});

test('valeurs invalides : consommation négative ou absente ramenée à 0, état inconnu traité en délais', () => {
  assert.equal(geometrieJauge({ consomme: -0.4 }).remplissage, 0);
  assert.equal(geometrieJauge({ consomme: Number.NaN }).remplissage, 0);
  assert.equal(geometrieJauge({ consomme: 0.5, etat: 'inconnu' }).etat, 'DANS_LES_DELAIS');
  // Les anciennes clés de l'étape 3 ne sont plus reconnues.
  assert.equal(geometrieJauge({ consomme: 0.5, etat: 'risque' }).etat, 'DANS_LES_DELAIS');
});

test('aria-label complet, libellés du 4.9 en minuscules', () => {
  assert.equal(
    libelleJauge({ consomme: 0.72, etat: 'DANS_LES_DELAIS', texte: '3 h 20 restantes' }),
    'Résolution : 72 % du délai consommé, 3 h 20 restantes, dans les délais',
  );
  assert.equal(libelleJauge({ etat: 'SANS_OBJET' }), 'Résolution : sans objet');
  assert.equal(
    libelleJauge({ libelle: 'Prise en charge', consomme: 1.18, etat: 'DEPASSE', texte: 'retard de 1 h 26' }),
    'Prise en charge : 118 % du délai consommé, retard de 1 h 26, dépassé',
  );
  assert.match(libelleJauge({ consomme: 0.9, etat: 'A_RISQUE' }), /, à risque$/);
});

// Refonte R1, correction 6 : le repère vertical (seuil d'alerte) est expliqué
// dans le texte accessible, à partir du seuil reçu ; rien sans seuil.
test('libelleJauge cite le seuil d’alerte quand il est donné', () => {
  assert.equal(
    libelleJauge({ consomme: 0.48, seuil: 0.8, etat: 'DANS_LES_DELAIS', texte: '10 h 39 restantes' }),
    'Résolution : 48 % du délai consommé, seuil d’alerte à 80 % du délai, 10 h 39 restantes, dans les délais',
  );
  assert.equal(
    libelleJauge({ consomme: 0.9, seuil: 0.75, etat: 'A_RISQUE', texte: '29 min restantes' }),
    'Résolution : 90 % du délai consommé, seuil d’alerte à 75 % du délai, 29 min restantes, à risque',
  );
});

test('libelleJauge sans seuil (prise en charge, RG-SLA-05) ou sans objet : aucun seuil cité', () => {
  assert.doesNotMatch(libelleJauge({ libelle: 'Prise en charge', consomme: 0.3, seuil: null }), /seuil/);
  assert.doesNotMatch(libelleJauge({ consomme: 0.3 }), /seuil/);
  assert.equal(libelleJauge({ etat: 'SANS_OBJET', seuil: 0.8 }), 'Résolution : sans objet');
});
