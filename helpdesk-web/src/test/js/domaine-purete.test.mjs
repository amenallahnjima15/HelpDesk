// Garde de pureté de la couche domaine (DF-16, E4) et documentation (E2).
// Échoue si un fichier de domaine/ lit l'horloge, le hasard, le stockage ou le
// navigateur, s'il importe une couche supérieure, ou si une fonction exportée
// n'a pas de JSDoc citant sa règle.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { RACINE_WEBAPP } from '../../../outils-maquette/serveur.mjs';

const DOSSIER = path.join(RACINE_WEBAPP, 'ressources', 'js', 'domaine');
const fichiers = readdirSync(DOSSIER).filter((f) => f.endsWith('.js'));
const sources = Object.fromEntries(fichiers.map((f) => [f, readFileSync(path.join(DOSSIER, f), 'utf8')]));

const INTERDITS = [
  ['Date.now', /Date\.now/],
  ['new Date() sans argument', /new\s+Date\s*\(\s*\)/],
  ['Math.random', /Math\.random/],
  ['localStorage', /localStorage/],
  ['sessionStorage', /sessionStorage/],
  ['document.', /\bdocument\./],
  ['window.', /\bwindow\./],
  ['fetch(', /\bfetch\(/],
];

test('les sept modules du domaine sont présents', () => {
  assert.deepEqual(
    [...fichiers].sort(),
    ['cycle-de-vie.js', 'enumerations.js', 'permissions.js', 'priorite.js', 'reference.js', 'sla.js', 'validation.js'],
  );
});

test('domaine pur : ni horloge, ni hasard, ni stockage, ni navigateur, ni réseau', () => {
  const fautes = [];
  for (const [fichier, source] of Object.entries(sources)) {
    for (const [nom, motif] of INTERDITS) if (motif.test(source)) fautes.push(`${fichier} : ${nom}`);
  }
  assert.deepEqual(fautes, []);
});

test('le domaine n\'importe que le domaine (ni composant, ni page, ni magasin, ni maquette)', () => {
  const fautes = [];
  for (const [fichier, source] of Object.entries(sources)) {
    for (const m of source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)) {
      if (!/^\.\/[\w-]+\.js$/.test(m[1])) fautes.push(`${fichier} importe ${m[1]}`);
    }
  }
  assert.deepEqual(fautes, []);
});

test('chaque fonction exportée a une JSDoc qui cite sa règle (E2)', () => {
  const REGLE = /RG-[A-Z]{3}-\d{2}|\bT\d{1,2}\b|PG-\d{2}|EF-[A-Z]{3}|ENF-[A-Z]{3}|\b\d\.\d{1,2}\b/;
  const fautes = [];
  for (const [fichier, source] of Object.entries(sources)) {
    for (const m of source.matchAll(/export function (\w+)/g)) {
      const avant = source.slice(0, m.index).trimEnd();
      const doc = avant.endsWith('*/') ? avant.slice(avant.lastIndexOf('/**')) : '';
      if (!doc || !REGLE.test(doc)) fautes.push(`${fichier} : ${m[1]}`);
    }
  }
  assert.deepEqual(fautes, []);
});
