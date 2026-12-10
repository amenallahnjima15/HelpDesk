// Garde des couches de la maquette (E4, règle 5 de CLAUDE.md) : seuls
// maquette/services et maquette/donnees importent le magasin ; l'heure réelle
// et le hasard ne sont lus que par l'horloge et le serveur simulé ; le
// stockage local seulement par le magasin et l'horloge ; le stockage de
// l'onglet seulement par la session simulée (DF-23).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { RACINE_WEBAPP } from '../../../outils-maquette/serveur.mjs';

const RACINE_JS = path.join(RACINE_WEBAPP, 'ressources', 'js');
const fichiers = readdirSync(RACINE_JS, { recursive: true })
  .map((f) => String(f).split(path.sep).join('/'))
  .filter((f) => f.endsWith('.js'));
const source = (f) => readFileSync(path.join(RACINE_JS, f), 'utf8');
const importsDe = (f) => [...source(f).matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*)['"]([^'"]+)['"]/g)].map((m) => m[1]);

test('les modules de l\'étape 5 sont présents', () => {
  for (const f of [
    'maquette/horloge.js',
    'maquette/serveur.js',
    'maquette/donnees/jeu-demonstration.js',
    'maquette/donnees/magasin.js',
    'maquette/services/comptes.js',
    'maquette/services/tickets.js',
    'maquette/services/supervision.js',
    'maquette/services/referentiels.js',
  ]) assert.ok(fichiers.includes(f), f);
});

test('E4 : aucun module hors maquette/services et maquette/donnees n\'importe magasin.js', () => {
  const importateurs = fichiers.filter((f) => importsDe(f).some((i) => /(^|\/)magasin\.js$/.test(i)));
  assert.ok(importateurs.length >= 4);
  assert.deepEqual(importateurs.filter((f) => !/^maquette\/(services|donnees)\//.test(f)), []);
});

test('heure réelle et hasard : seulement maquette/horloge.js et maquette/serveur.js', () => {
  // Exception préexistante, hors des données : la minuterie d'affichage d'un
  // message (composants/notification.js, étape 3) ne produit aucun instant métier.
  const PERMIS = ['maquette/horloge.js', 'maquette/serveur.js', 'composants/notification.js'];
  const fautes = fichiers.filter((f) => !PERMIS.includes(f) && /Date\.now|new\s+Date\s*\(\s*\)|Math\.random|performance\.now/.test(source(f)));
  assert.deepEqual(fautes, []);
  assert.deepEqual(fichiers.filter((f) => f.startsWith('composants/') && /Math\.random|new\s+Date\s*\(\s*\)/.test(source(f))), []);
});

test('stockage local : seulement maquette/donnees/magasin.js, maquette/horloge.js et noyau/preferences.js', () => {
  // Exception déclarée de l'étape 15 (DF-37 B6) : les préférences du navigateur
  // (thème, état « lu » du fil, raccourcis) survivront dans l'application A.
  const PERMIS = ['maquette/donnees/magasin.js', 'maquette/horloge.js', 'noyau/preferences.js'];
  const fautes = fichiers.filter((f) => /localStorage/.test(source(f)) && !PERMIS.includes(f));
  assert.deepEqual(fautes, []);
  // La seule nouvelle exception est noyau/preferences.js, et elle s'en sert bien.
  assert.deepEqual(fichiers.filter((f) => /localStorage/.test(source(f))).sort(), [...PERMIS].sort());
});

test('préférences (DF-37 B6) : clés préfixées « helpdesk-preferences: », accès enveloppé de try/catch', () => {
  const s = source('noyau/preferences.js');
  assert.match(s, /export const PREFIXE = 'helpdesk-preferences:'/);
  assert.ok((s.match(/try \{/g) ?? []).length >= 4, 'lecture, écriture, retrait et accès au stockage protégés');
  assert.doesNotMatch(s, /from '\.\.\/maquette\//, 'module du noyau : aucune dépendance à la maquette');
});

test('stockage de l\'onglet : seulement maquette/session.js (DF-23)', () => {
  assert.deepEqual(fichiers.filter((f) => /sessionStorage/.test(source(f))), ['maquette/session.js']);
});

test('services et données : pas de DOM, pas de réseau ; les services passent tous par le serveur simulé', () => {
  for (const f of fichiers.filter((x) => /^maquette\/(services|donnees)\//.test(x))) {
    assert.doesNotMatch(source(f), /\bdocument\.|\bfetch\(|innerHTML/, f);
  }
  // Exception : demonstration.js règle la maquette elle-même (horloge, pannes,
  // jeu) ; il doit rester utilisable pendant une panne simulée du serveur.
  // selections.js n'est pas un service : sélections pures appelées par les
  // services à l'intérieur de leur appel au serveur (reliquat A0.2, étape 12).
  const horsServeur = ['maquette/services/demonstration.js', 'maquette/services/selections.js'];
  for (const f of fichiers.filter((x) => x.startsWith('maquette/services/') && !horsServeur.includes(x))) {
    assert.match(source(f), /serveur\.appeler\(/, f);
  }
});

test('E8 : une fonction de service par requête Q01 à Q17, citée dans sa JSDoc', () => {
  // Texte des blocs JSDoc des services ; une fonction peut servir plusieurs
  // requêtes de même nature (rechercher : Q03, Q04, Q05, Q16).
  const jsdoc = fichiers
    .filter((f) => f.startsWith('maquette/services/'))
    .flatMap((f) => [...source(f).matchAll(/\/\*\*[\s\S]*?\*\//g)].map((m) => m[0]))
    .join('\n');
  for (let n = 1; n <= 17; n += 1) {
    const q = `Q${String(n).padStart(2, '0')}`;
    assert.match(jsdoc, new RegExp(`${q} — `), q);
  }
});
