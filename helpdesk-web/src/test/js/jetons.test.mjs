// Tests de discipline des jetons : jetons.css est le seul fichier qui
// contient des valeurs de couleur, et tout var(--x) employé est défini.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { RACINE_WEBAPP } from '../../../outils-maquette/serveur.mjs';

const RESSOURCES = path.join(RACINE_WEBAPP, 'ressources');
const JETONS = path.join(RESSOURCES, 'css', 'jetons.css');

function fichiers(dossier, extensions) {
  return readdirSync(dossier, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && extensions.includes(path.extname(e.name)))
    .map((e) => path.join(e.parentPath ?? e.path, e.name));
}

const sansCommentaires = (texte) => texte.replace(/\/\*[\s\S]*?\*\//g, '');
const relatif = (f) => path.relative(RACINE_WEBAPP, f).replaceAll('\\', '/');

const COULEUR_CODEE = [
  { motif: /#[0-9a-f]{3,8}\b/gi, nom: 'hexadécimal' },
  { motif: /\brgba?\(/gi, nom: 'rgb()' },
  { motif: /\bhsla?\(/gi, nom: 'hsl()' },
];

const feuilles = fichiers(RESSOURCES, ['.css']);

test('les feuilles de style existent, jetons.css compris', () => {
  assert.ok(feuilles.includes(JETONS));
  assert.ok(feuilles.length >= 4, `feuilles trouvées : ${feuilles.map(relatif).join(', ')}`);
});

test('aucune couleur codée en dur dans les CSS hors de jetons.css', () => {
  const trouvees = [];
  for (const feuille of feuilles.filter((f) => f !== JETONS)) {
    const texte = sansCommentaires(readFileSync(feuille, 'utf8'));
    for (const { motif, nom } of COULEUR_CODEE) {
      for (const m of texte.matchAll(motif)) trouvees.push(`${relatif(feuille)} : ${nom} « ${m[0]} »`);
    }
  }
  assert.deepEqual(trouvees, []);
});

test('aucune couleur codée en dur dans les pages et scripts de webapp', () => {
  const trouvees = [];
  for (const fichier of fichiers(RACINE_WEBAPP, ['.html', '.js', '.mjs'])) {
    const texte = sansCommentaires(readFileSync(fichier, 'utf8')).replace(/<!--[\s\S]*?-->/g, '');
    for (const { motif, nom } of COULEUR_CODEE) {
      for (const m of texte.matchAll(motif)) trouvees.push(`${relatif(fichier)} : ${nom} « ${m[0]} »`);
    }
  }
  assert.deepEqual(trouvees, []);
});

test('chaque var(--x) employé dans les CSS est défini dans jetons.css', () => {
  const definis = new Set(
    [...sansCommentaires(readFileSync(JETONS, 'utf8')).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]),
  );
  const manquants = [];
  for (const feuille of feuilles) {
    const texte = sansCommentaires(readFileSync(feuille, 'utf8'));
    for (const m of texte.matchAll(/var\(\s*(--[\w-]+)/g)) {
      if (!definis.has(m[1])) manquants.push(`${relatif(feuille)} : ${m[1]}`);
    }
  }
  assert.deepEqual(manquants, []);
});

test('les jetons cités par /styleguide (data-jeton) sont définis dans jetons.css', () => {
  const definis = new Set(
    [...sansCommentaires(readFileSync(JETONS, 'utf8')).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]),
  );
  const page = readFileSync(path.join(RACINE_WEBAPP, 'WEB-INF', 'vues', 'outils', 'styleguide.html'), 'utf8');
  const cites = [...page.matchAll(/data-jeton="(--[\w-]+)"/g)].map((m) => m[1]);
  assert.ok(cites.length >= 16, `jetons cités : ${cites.length}`);
  assert.deepEqual(cites.filter((j) => !definis.has(j)), []);
});
