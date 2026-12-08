// Tests de outils-maquette/cycles-imports.mjs : contrôle permanent du
// vérificateur, aucun cycle d'import entre les modules de ressources/js
// (reliquat A0.2 de l'étape 12). Sources en mémoire : aucun fichier écrit.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

import { importsStatiques, grapheImports, trouverCycles, lireModules } from '../../../outils-maquette/cycles-imports.mjs';
import { RACINE_WEBAPP } from '../../../outils-maquette/serveur.mjs';

test('importsStatiques : import, export … from, effet de bord ; ni import() dynamique, ni commentaire, ni paquet', () => {
  const source = [
    "import { a } from './a.js';",
    "import b from '../b.js';",
    "import './effet.js';",
    "export { c } from './c.js';",
    "export * from './d.js';",
    "// import { x } from './commentaire.js';",
    "/* import { y } from './bloc.js'; */",
    "const m = await import('./dynamique.js');",
    "import { test } from 'node:test';",
  ].join('\n');
  assert.deepEqual(importsStatiques(source).sort(), ['../b.js', './a.js', './c.js', './d.js', './effet.js']);
});

test('cas qui échoue : un cycle à deux modules et un cycle à trois sont signalés, une fois chacun', () => {
  const graphe = grapheImports({
    'maquette/services/tickets.js': "import { charges } from './supervision.js';",
    'maquette/services/supervision.js': "import { vueTicket } from './tickets.js';",
    'pages/a.js': "import { b } from './b.js';",
    'pages/b.js': "import { c } from './c.js';",
    'pages/c.js': "export { a } from './a.js';",
    'pages/seul.js': "import { b } from './b.js';",
  });
  const cycles = trouverCycles(graphe);
  assert.deepEqual(cycles, [
    ['maquette/services/supervision.js', 'maquette/services/tickets.js', 'maquette/services/supervision.js'],
    ['pages/a.js', 'pages/b.js', 'pages/c.js', 'pages/a.js'],
  ]);
});

test('cas qui passe : modules partagés sans cycle (forme retenue avec selections.js)', () => {
  const graphe = grapheImports({
    'maquette/services/selections.js': "import { Role } from '../../domaine/enumerations.js';",
    'maquette/services/tickets.js': "import { chargesTechniciens } from './selections.js';",
    'maquette/services/supervision.js': "import { vueTicket } from './tickets.js';\nimport { chargesTechniciens } from './selections.js';",
    'domaine/enumerations.js': 'export const Role = {};',
  });
  assert.deepEqual(trouverCycles(graphe), []);
  assert.deepEqual(graphe.get('maquette/services/selections.js'), ['domaine/enumerations.js']);
});

test('ressources/js du projet : aucun cycle d\'import', async () => {
  const modules = await lireModules(path.join(RACINE_WEBAPP, 'ressources', 'js'));
  assert.ok(Object.keys(modules).length > 30);
  assert.deepEqual(trouverCycles(grapheImports(modules)), []);
});
