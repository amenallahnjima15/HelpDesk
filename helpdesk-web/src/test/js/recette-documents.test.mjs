// Documents de recette (étape 17, DF-39) : matrice des 36 TF, traçabilité et
// scénarios restent cohérents avec le cahier et avec les tests qu'ils citent.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const lire = (relatif) => readFileSync(new URL(relatif, import.meta.url), 'utf8');
const RECETTE = '../../../outils-maquette/recette/';
const MATRICE = lire(`${RECETTE}matrice-tests.md`);
const TRACABILITE = lire(`${RECETTE}tracabilite.md`);
const SCENARIOS = lire(`${RECETTE}scenarios.md`);
const CAHIER = lire('../../../../docs/cahier-extrait-frontend.md');

/** Lignes d'un tableau Markdown dont la première cellule répond au motif. */
const lignes = (texte, motif) => texte.split(/\r?\n/)
  .filter((l) => l.startsWith('| '))
  .map((l) => l.slice(2, -2).split(' | '))
  .filter((c) => motif.test(c[0]));

test('matrice : 36 lignes, TF-01 à TF-36 une fois chacun, statuts de B3', () => {
  const tf = lignes(MATRICE, /^TF-\d{2}$/);
  assert.deepEqual(tf.map((c) => c[0]), Array.from({ length: 36 }, (_, i) => `TF-${String(i + 1).padStart(2, '0')}`));
  const statut = Object.fromEntries(tf.map((c) => [c[0], c[2]]));
  const attendu = (n) => {
    if ([26, 32].includes(n)) return 'Hors maquette';
    if ([29, 31].includes(n)) return 'Simulé';
    if (n === 28) return 'Maquette partiel';
    return 'Maquette';
  };
  for (let n = 1; n <= 36; n += 1) assert.equal(statut[`TF-${String(n).padStart(2, '0')}`], attendu(n), `TF-${n}`);
  // Objets identiques au tableau 10.4.
  const objets = Object.fromEntries(lignes(CAHIER, /^TF-\d{2}$/).map((c) => [c[0], c[1]]));
  for (const c of tf) assert.equal(c[1], objets[c[0]], c[0]);
});

test('traçabilité : toute exigence EF, RG, ENF-ERG, ENF-ACC, ENF-RSP, ENF-SEC-02 à 10 et PG du cahier, une fois', () => {
  const duCahier = new Set();
  for (const c of lignes(CAHIER, /^(EF-[A-Z]+-\d+|RG-[A-Z]+-\d+|ENF-(ERG|ACC|RSP)-\d+|ENF-SEC-(0[2-9]|10)|PG-\d+)$/)) duCahier.add(c[0]);
  const tracees = lignes(TRACABILITE, /^(EF|RG|ENF|PG)-/).map((c) => c[0]);
  assert.equal(new Set(tracees).size, tracees.length, 'aucun doublon');
  assert.deepEqual([...tracees].sort(), [...duCahier].sort());
});

test('traçabilité : priorités du cahier, statuts connus, aucune exigence O « Non couvert », totaux exacts', () => {
  const STATUTS = ['Couvert', 'Couvert partiel', 'Simulé', 'Hors maquette', 'Non couvert'];
  const prioriteCahier = Object.fromEntries(lignes(CAHIER, /^(EF|ENF|PG)-/).map((c) => [c[0], c.find((x) => ['O', 'C', 'F'].includes(x))]));
  const tracees = lignes(TRACABILITE, /^(EF|RG|ENF|PG)-/);
  for (const [id, priorite, statut, preuve] of tracees) {
    assert.ok(STATUTS.includes(statut), `${id} : ${statut}`);
    assert.ok(['O', 'C', 'F'].includes(priorite), id);
    if (prioriteCahier[id]) assert.equal(priorite, prioriteCahier[id], `${id} : priorité du cahier`);
    assert.ok(!(priorite === 'O' && statut === 'Non couvert'), `${id} : exigence O non couverte`);
    assert.ok(preuve.trim().length > 0, `${id} : preuve`);
  }
  const total = lignes(TRACABILITE, /^\*\*Total\*\*$/)[0].map((x) => Number(x.replaceAll('*', '')));
  assert.equal(total[1], tracees.length);
  STATUTS.forEach((s, i) => assert.equal(total[i + 2], tracees.filter((c) => c[2] === s).length, s));
});

test('scénarios : SD-1 à SD-6 décrits, SD-5 hors maquette, Firefox mentionné', () => {
  assert.deepEqual(lignes(SCENARIOS, /^SD-\d$/).map((c) => [c[0], c[1]]), [
    ['SD-1', 'Maquette'], ['SD-2', 'Maquette'], ['SD-3', 'Maquette'], ['SD-4', 'Maquette partiel'], ['SD-5', 'Hors maquette'], ['SD-6', 'Maquette partiel'],
  ]);
  assert.match(SCENARIOS, /Firefox/);
});

/** Citations « … » de premier niveau (les guillemets imbriqués restent dans la citation). */
function citations(texte) {
  const trouvees = [];
  let profondeur = 0;
  let debut = 0;
  for (let i = 0; i < texte.length; i += 1) {
    if (texte[i] === '«') {
      if (profondeur === 0) debut = i + 1;
      profondeur += 1;
    } else if (texte[i] === '»' && profondeur > 0) {
      profondeur -= 1;
      if (profondeur === 0) trouvees.push(texte.slice(debut, i).trim());
    }
  }
  return trouvees;
}

test('chaque nom de cas node:test cité (en entier ou par son début) dans la matrice et la traçabilité existe dans src/test/js', () => {
  const dossier = new URL('./', import.meta.url);
  const noms = readdirSync(dossier).filter((f) => f.endsWith('.test.mjs'))
    .flatMap((f) => [...readFileSync(new URL(f, dossier), 'utf8').matchAll(/test\((['`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2].replace(/\\(.)/g, '$1')));
  // Citations qui ne sont pas des noms de cas : messages de l'interface et libellés.
  const libelles = /^(l'imprimante|Respecté|Temps passé|Service de reporting|Le service est|Ce ticket vient|tous|Rapports|Demandeur|Accès refusé|introuvable|M'attribuer|Mes tickets|Autres actions|serveur|rapports|SD-console|Scénarios|Hors maquette|TF-01 à TF-36|Non couvert)/;
  const manquants = [];
  for (const texte of [MATRICE, TRACABILITE]) {
    for (const c of citations(texte)) {
      if (c.includes('…') || libelles.test(c) || c.length < 25) continue;
      if (!noms.some((n) => n.startsWith(c))) manquants.push(c); // nom entier ou son début
    }
  }
  assert.deepEqual(manquants, []);
});
