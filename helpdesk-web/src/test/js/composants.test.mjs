// Tests transverses des composants : import sans DOM, sprite d'icônes,
// fonctions pures (compteur, tri, initiales).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

import { RACINE_WEBAPP } from '../../../outils-maquette/serveur.mjs';
import { texteCompteur } from '../../main/webapp/ressources/js/composants/champ.js';
import { sensSuivant, CROISSANT, DECROISSANT } from '../../main/webapp/ressources/js/composants/tableau.js';
import { initiales, ETATS_SLA, STATUTS } from '../../main/webapp/ressources/js/composants/pastille.js';
import { ETATS_JAUGE } from '../../main/webapp/ressources/js/composants/jauge.js';

const DOSSIER_COMPOSANTS = path.join(RACINE_WEBAPP, 'ressources', 'js', 'composants');
const SPRITE = path.join(RACINE_WEBAPP, 'ressources', 'icones', 'sprite.svg');

/** Les 24 pictogrammes demandés à l'étape 3. */
const ICONES_ATTENDUES = [
  'cercle-plein', 'pause', 'coche', 'croix', 'barre-oblique', 'horloge', 'alerte', 'exclamation',
  'tiret', 'recherche', 'plus', 'chevron-bas', 'chevron-droite', 'chevron-gauche', 'tri', 'tri-haut',
  'tri-bas', 'fermer', 'menu', 'utilisateur', 'filtre', 'information', 'fleche-montante', 'plus-d-actions',
];

test('chaque module de composants s\'importe sans DOM (aucun accès au DOM à l\'import)', async () => {
  assert.equal(typeof globalThis.document, 'undefined');
  const modules = readdirSync(DOSSIER_COMPOSANTS).filter((f) => f.endsWith('.js'));
  assert.ok(modules.length >= 10, `modules trouvés : ${modules.join(', ')}`);
  for (const fichier of modules) {
    await assert.doesNotReject(import(pathToFileURL(path.join(DOSSIER_COMPOSANTS, fichier)).href), fichier);
  }
});

test('chaque script de webapp est syntaxiquement valide (node --check)', () => {
  // Les contrôleurs de page touchent au DOM dès l'import et ne peuvent pas
  // être importés ici : on vérifie au moins leur syntaxe (ex. déclaration en double).
  const dossier = path.join(RACINE_WEBAPP, 'ressources', 'js');
  const scripts = readdirSync(dossier, { recursive: true }).filter((f) => String(f).endsWith('.js'));
  assert.ok(scripts.length >= 12, `scripts trouvés : ${scripts.length}`);
  const erreurs = [];
  for (const script of scripts) {
    const r = spawnSync(process.execPath, ['--check', path.join(dossier, String(script))], { encoding: 'utf8' });
    if (r.status !== 0) erreurs.push(`${script} : ${r.stderr.split('\n').find((l) => /Error/.test(l)) ?? r.stderr}`);
  }
  assert.deepEqual(erreurs, []);
});

const sprite = readFileSync(SPRITE, 'utf8');
const symboles = [...sprite.matchAll(/<symbol\b[^>]*\bid="([\w-]+)"/g)].map((m) => m[1]);

test('le sprite contient exactement les 24 icônes demandées', () => {
  assert.deepEqual([...symboles].sort(), [...ICONES_ATTENDUES].sort());
  assert.equal(new Set(symboles).size, symboles.length, 'identifiants en double');
});

test('chaque symbole : grille 24 × 24, trait de 2, extrémités arrondies, currentColor', () => {
  for (const m of sprite.matchAll(/<symbol\b([^>]*)>/g)) {
    const attributs = m[1];
    assert.match(attributs, /viewBox="0 0 24 24"/, attributs);
    assert.match(attributs, /stroke="currentColor"/, attributs);
    assert.match(attributs, /stroke-width="2"/, attributs);
    assert.match(attributs, /stroke-linecap="round"/, attributs);
  }
  assert.doesNotMatch(sprite.replace(/currentColor/g, ''), /#[0-9a-f]{3,8}\b|rgb\(/i, 'couleur codée dans le sprite');
});

test('les icônes citées par les pages et les scripts existent dans le sprite', () => {
  const definis = new Set(symboles);
  const cites = new Set();
  const page = readFileSync(path.join(RACINE_WEBAPP, 'WEB-INF', 'vues', 'outils', 'styleguide.html'), 'utf8');
  for (const m of page.matchAll(/sprite\.svg#([\w-]+)/g)) cites.add(m[1]);
  const scripts = readdirSync(path.join(RACINE_WEBAPP, 'ressources', 'js'), { recursive: true })
    .filter((f) => String(f).endsWith('.js'))
    .map((f) => readFileSync(path.join(RACINE_WEBAPP, 'ressources', 'js', String(f)), 'utf8'));
  for (const code of scripts) {
    for (const m of code.matchAll(/creerIcone\(\s*'([\w-]+)'/g)) cites.add(m[1]);
    for (const m of code.matchAll(/icone:\s*'([\w-]+)'/g)) cites.add(m[1]);
  }
  for (const def of [...Object.values(ETATS_SLA), ...Object.values(STATUTS)]) cites.add(def.icone);
  assert.ok(cites.size >= 15, `icônes citées : ${cites.size}`);
  assert.deepEqual([...cites].filter((id) => !definis.has(id)), []);
});

test('états SLA : mêmes clés pour la pastille et la jauge', () => {
  assert.deepEqual(Object.keys(ETATS_SLA).sort(), [...ETATS_JAUGE].sort());
});

test('compteur de caractères : « 120 / 4 000 caractères », dépassement signalé en texte', () => {
  // Intl fr-FR sépare les milliers par une espace fine insécable (U+202F).
  assert.equal(texteCompteur(120, 4000), '120 / 4 000 caractères');
  assert.equal(texteCompteur(112, 100), '112 / 100 caractères, 12 de trop');
});

test('tri : croissant d\'abord, puis alternance', () => {
  assert.equal(sensSuivant('none'), CROISSANT);
  assert.equal(sensSuivant(null), CROISSANT);
  assert.equal(sensSuivant('ascending'), DECROISSANT);
  assert.equal(sensSuivant('descending'), CROISSANT);
});

test('initiales d\'un nom', () => {
  assert.equal(initiales('Amen Allah Njima'), 'AN');
  assert.equal(initiales('sarra ben ali'), 'SA');
  assert.equal(initiales('Meriem'), 'M');
  assert.equal(initiales('  '), '?');
});
