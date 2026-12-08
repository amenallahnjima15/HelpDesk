// Validateurs de saisie (validation.js) : chaque limite du cahier aux bornes
// min − 1, min, max, max + 1 ; longueur comptée sans les espaces de bord.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as V from '../../main/webapp/ressources/js/domaine/validation.js';
import { POLITIQUES_DEPART } from '../../main/webapp/ressources/js/domaine/sla.js';

const texte = (n) => 'a'.repeat(n);

/**
 * Vérifie un champ texte aux quatre bornes.
 * @param {string} nom nom du test
 * @param {(valeur: string) => object} valider appelle le validateur avec la valeur du champ
 * @param {string} champ clé attendue dans erreurs
 */
function bornes(nom, valider, champ, min, max) {
  test(`${nom} : ${min} à ${max} caractères (${min - 1}, ${min}, ${max}, ${max + 1})`, () => {
    const cas = [[min - 1, false], [min, true], [max, true], [max + 1, false]];
    for (const [n, valide] of cas) {
      const r = valider(texte(n));
      assert.equal(!(champ in r.erreurs), valide, `${n} caractères`);
    }
    assert.ok(champ in valider('').erreurs, 'vide');
    assert.match(valider('').erreurs[champ], /obligatoire/);
  });
}

const ticket = (champs) => V.validerTicket({ titre: texte(10), description: texte(30), categorieId: 1, impact: 'FAIBLE', urgence: 'FAIBLE', ...champs });

bornes('titre (RG-TIC-02)', (v) => ticket({ titre: v }), 'titre', 5, 120);
bornes('description (RG-TIC-02)', (v) => ticket({ description: v }), 'description', 20, 4000);
bornes('message d\'attente (RG-STA-05)', (v) => V.validerMiseEnAttente({ motifAttente: 'INFORMATION_DEMANDEUR', message: v }), 'message', 10, 1000);
bornes('solution (PG-06)', (v) => V.validerResolution({ solution: v }), 'solution', 20, 4000);
bornes('motif de dépassement (RG-VIO-03)', (v) => V.validerResolution({ solution: texte(20), motifDepassement: v }, { horsDelai: true }), 'motifDepassement', 10, 500);
bornes('motif de requalification (RG-PRI-05)', (v) => V.validerRequalification({ urgence: 'ELEVEE', motif: v }, { categorieId: 1, impact: 'FAIBLE', urgence: 'FAIBLE' }), 'motif', 10, 500);
bornes('motif de transfert (RG-ESC-01)', (v) => V.validerTransfert({ equipeId: 2, motif: v }), 'motif', 10, 500);
bornes('motif d\'escalade (RG-ESC-02)', (v) => V.validerEscalade({ motif: v }), 'motif', 10, 500);
bornes('décision de levée (RG-ESC-05)', (v) => V.validerLeveeEscalade({ decision: v }), 'decision', 10, 500);
bornes('motif de contestation (RG-CLO-04)', (v) => V.validerContestation({ motif: v }), 'motif', 10, 1000);
bornes('commentaire (RG-COM-01)', (v) => V.validerCommentaire({ contenu: v }), 'contenu', 1, 4000);

const MAINTENANT = '2026-12-07T12:00:00Z';
const CREATION = '2026-12-07T08:00:00Z';
const intervention = (champs) =>
  V.validerIntervention({ type: 'SUR_SITE', dateDebut: '2026-12-07T09:00:00Z', dureeMin: 30, compteRendu: texte(20), ...champs }, { dateCreation: CREATION, maintenant: MAINTENANT });

bornes('compte rendu d\'intervention (RG-INT-01)', (v) => intervention({ compteRendu: v }), 'compteRendu', 10, 2000);

test('longueur comptée après suppression des espaces de début et de fin', () => {
  assert.ok('titre' in ticket({ titre: `   ${texte(4)}   ` }).erreurs, '4 caractères entourés d\'espaces');
  assert.ok(!('titre' in ticket({ titre: `   ${texte(5)}   ` }).erreurs));
  assert.equal(V.longueurSaisie('  Écran  '), 5);
  assert.equal(V.longueurSaisie('é'.normalize('NFC')), 1);
  assert.match(ticket({ titre: texte(3) }).erreurs.titre, /de 5 à 120 caractères \(3 actuellement\)/);
  assert.match(ticket({ description: texte(5000) }).erreurs.description, /4 000/);
});

test('déclaration : catégorie active, impact et urgence obligatoires (RG-TIC-02, TF-04)', () => {
  const r = V.validerTicket({ titre: 'abc', description: texte(25) });
  assert.equal(r.valide, false);
  assert.deepEqual(Object.keys(r.erreurs).sort(), ['categorieId', 'impact', 'titre', 'urgence']);
  const categories = [{ id: 1, actif: true }, { id: 2, actif: false }];
  assert.equal(V.validerTicket({ titre: texte(10), description: texte(30), categorieId: 2, impact: 'MOYEN', urgence: 'ELEVEE' }, { categories }).erreurs.categorieId !== undefined, true);
  assert.equal(V.validerTicket({ titre: texte(10), description: texte(30), categorieId: 1, impact: 'MOYEN', urgence: 'ELEVEE' }, { categories }).valide, true);
  assert.ok('impact' in ticket({ impact: 'ELEVEE' }).erreurs, 'code d\'urgence donné comme impact');
});

test('mise en attente : motif parmi les deux du cahier (RG-STA-05, TF-12)', () => {
  assert.ok('motifAttente' in V.validerMiseEnAttente({ motifAttente: 'AUTRE', message: texte(20) }).erreurs);
  assert.ok('message' in V.validerMiseEnAttente({ motifAttente: 'INTERVENTION_TIERS' }).erreurs);
});

test('résolution dans les délais : motif de dépassement non exigé', () => {
  assert.equal(V.validerResolution({ solution: texte(20) }).valide, true);
});

test('intervention : durée entière de 1 à 1 440 minutes (0, 1, 1440, 1441)', () => {
  for (const [duree, valide] of [[0, false], [1, true], [1440, true], [1441, false], [1.5, false], ['30', true], ['3 0', false], [null, false]]) {
    assert.equal(!('dureeMin' in intervention({ dureeMin: duree }).erreurs), valide, String(duree));
  }
});

test('intervention : début entre la création et maintenant, bornes comprises (RG-INT-03)', () => {
  for (const [debut, valide] of [
    ['2026-12-07T07:59:00Z', false],
    [CREATION, true],
    [MAINTENANT, true],
    ['2026-12-07T12:01:00Z', false],
    ['2026-12-07 09:00', false],
  ]) {
    assert.equal(!('dateDebut' in intervention({ dateDebut: debut }).erreurs), valide, debut);
  }
  assert.ok('type' in intervention({ type: 'VISIO' }).erreurs);
});

test('note de satisfaction facultative, entier de 1 à 5 (0, 1, 5, 6)', () => {
  for (const [note, valide] of [[0, false], [1, true], [5, true], [6, false], [2.5, false], [null, true], [undefined, true], ['', true], ['4', true]]) {
    assert.equal(V.validerConfirmation({ noteSatisfaction: note }).valide, valide, String(note));
  }
});

test('annulation : motif du cahier ; précision facultative sans limite (RG-CLO-09)', () => {
  assert.equal(V.validerAnnulation({ motifAnnulation: 'DOUBLON' }).valide, true);
  assert.equal(V.validerAnnulation({ motifAnnulation: 'DOUBLON', precision: texte(10000) }).valide, true);
  assert.ok('motifAnnulation' in V.validerAnnulation({ motifAnnulation: 'AUTRE' }).erreurs);
});

test('requalification : au moins une valeur modifiée (RG-PRI-05)', () => {
  const actuel = { categorieId: 1, impact: 'FAIBLE', urgence: 'FAIBLE' };
  assert.ok('requalification' in V.validerRequalification({ ...actuel, motif: texte(20) }, actuel).erreurs);
  assert.equal(V.validerRequalification({ categorieId: 3, motif: texte(20) }, actuel).valide, true);
  assert.ok('categorieId' in V.validerRequalification({ categorieId: 3, motif: texte(20) }, actuel, { categories: [{ id: 3, actif: false }] }).erreurs);
});

test('mot de passe : au moins 8 caractères, une lettre et un chiffre (RG-REF-02)', () => {
  for (const [mdp, valide] of [['abc1234', false], ['abcd1234', true], ['abcdefgh', false], ['12345678', false], ['été2026x', true], ['  ab12  ', false]]) {
    assert.equal(V.validerMotDePasse(mdp).valide, valide, mdp);
  }
});

test('politique SLA : contrôlée avec les trois autres par sla.js (RG-SLA-09, PG-12)', () => {
  assert.equal(V.validerPolitiqueSla({ priorite: 'HAUTE', delaiPriseEnChargeMin: 60, delaiResolutionMin: 600, seuilAlertePct: 80 }, POLITIQUES_DEPART).valide, true);
  const r = V.validerPolitiqueSla({ priorite: 'HAUTE', delaiPriseEnChargeMin: 60, delaiResolutionMin: 50, seuilAlertePct: 99 }, POLITIQUES_DEPART);
  assert.deepEqual(Object.keys(r.erreurs).sort(), ['delaiResolutionMin', 'seuilAlertePct']);
});

test('A2 : requalification, la catégorie doit être active seulement si elle change (RG-PRI-05, RG-REF-05)', () => {
  const categories = [{ id: 1, actif: true }, { id: 9, actif: false }];
  const surInactive = { categorieId: 9, impact: 'FAIBLE', urgence: 'FAIBLE' };
  assert.equal(V.validerRequalification({ urgence: 'ELEVEE', motif: 'Travail arrêté.' }, surInactive, { categories }).valide, true);
  assert.equal(V.validerRequalification({ categorieId: 9, urgence: 'ELEVEE', motif: 'Travail arrêté.' }, surInactive, { categories }).valide, true);
  const versInactive = V.validerRequalification({ categorieId: 9, motif: 'Autre catégorie.' }, { categorieId: 1, impact: 'FAIBLE', urgence: 'FAIBLE' }, { categories });
  assert.equal(versInactive.valide, false);
  assert.ok(versInactive.erreurs.categorieId);
});
