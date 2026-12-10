// Contrôles permanents des sources (étape 18, B1, B2 et B4) : restes de travail
// et adresses externes (outils-maquette/controles-source.mjs, lancés par
// npm run verifier), et non-régression du nettoyage : tout nom importé d'un
// module de ressources/js existe parmi ses exports. Les textes d'essai sont
// assemblés par morceaux pour que ce fichier ne se signale pas lui-même.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { restesDeTravail, adressesExternesParLigne, controlerSources, fichiersDe } from '../../../outils-maquette/controles-source.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE = path.resolve(ICI, '..', '..', '..');
const JS = path.join(RACINE, 'src', 'main', 'webapp', 'ressources', 'js');
const CSS = path.join(RACINE, 'src', 'main', 'webapp', 'ressources', 'css');
const LOG = ['console', 'log'].join('.');
const DEBUG = ['console', 'debug'].join('.');
const ARRET = ['debug', 'ger'].join('');
const TACHE = ['TO', 'DO'].join('');

test('restes de travail, cas qui échoue : marqueur de tâche, console log et debug, arrêt du débogueur, avec la ligne', () => {
  const texte = ['const a = 1;', `// ${TACHE} : finir`, `${LOG}('x');`, `  ${DEBUG}(a);`, `${ARRET};`, `/* ${'X'.repeat(3)} */`].join('\n');
  assert.deepEqual(restesDeTravail(texte).map((r) => [r.ligne, r.motif]), [
    [2, TACHE], [3, LOG], [4, DEBUG], [5, ARRET], [6, 'X'.repeat(3)],
  ]);
  // Outils en ligne de commande : la console est leur sortie, le reste est refusé.
  assert.deepEqual(restesDeTravail(texte, { console: false }).map((r) => r.ligne), [2, 5, 6]);
});

test('restes de travail, cas qui passe : journal de la maquette (console.error), mots voisins', () => {
  const texte = ["console.error('Erreur inattendue :', e);", 'const todos = [];', "const ref = 'TK-2026-000001';", 'logique(); deboguer();'].join('\n');
  assert.deepEqual(restesDeTravail(texte), []);
});

test('adresses externes, cas qui échoue et cas qui passe : https et http refusés, espaces de noms du W3C admis', () => {
  const texte = [
    "@import url('https://exemple.invalid/police.css');",
    "const ESPACE_SVG = 'http://www.w3.org/2000/svg';",
    '<script src="http://cdn.exemple.invalid/x.js"></script>',
    '<a href="/app/accueil">Accueil</a>',
  ].join('\n');
  assert.deepEqual(adressesExternesParLigne(texte), [
    { ligne: 1, adresse: 'https://exemple.invalid/police.css' },
    { ligne: 3, adresse: 'http://cdn.exemple.invalid/x.js' },
  ]);
  assert.deepEqual(adressesExternesParLigne("<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>\n<p>Aucune adresse.</p>"), []);
});

test('projet : aucun reste de travail, aucune adresse externe (contrôle de npm run verifier)', async () => {
  const { restes, externes, fichiers } = await controlerSources(RACINE);
  assert.ok(fichiers > 150);
  assert.deepEqual(restes, []);
  assert.deepEqual(externes, []);
});

/** Noms importés depuis chaque module local : [{ depuis, cible, noms }]. */
function importsNommes(fichier, source) {
  const sansCommentaires = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  return [...sansCommentaires.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => ({
    depuis: fichier,
    cible: path.resolve(path.dirname(fichier), m[2]),
    noms: m[1].split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean),
  }));
}

test('non-régression du nettoyage : chaque nom importé entre modules de ressources/js existe parmi les exports du module cible', async () => {
  const fichiers = await fichiersDe(JS, ['.js']);
  const manquants = [];
  let verifies = 0;
  for (const f of fichiers) {
    for (const { cible, noms } of importsNommes(f, readFileSync(f, 'utf8'))) {
      const module = await import(`file://${cible.split(path.sep).join('/')}`);
      verifies += noms.length;
      for (const nom of noms) if (!(nom in module)) manquants.push(`${path.relative(JS, f)} -> ${path.relative(JS, cible)} : ${nom}`);
    }
  }
  assert.ok(verifies > 300, `${verifies} noms vérifiés`);
  assert.deepEqual(manquants, []);
});

test('nettoyage de l\'étape 18 : REFUS_NON_PERMIS retiré du service, le refus « action non permise » reste exporté', async () => {
  const tickets = await import('../../main/webapp/ressources/js/maquette/services/tickets.js');
  assert.equal('REFUS_NON_PERMIS' in tickets, false);
  assert.equal(tickets.CODE_ACTION_NON_PERMISE, 'ACTION_NON_PERMISE');
});

test('nettoyage de l\'étape 18 : classes retirées (contenu-a-venir, icone-petite, icone-grande) citées nulle part', async () => {
  const textes = [
    ...(await fichiersDe(CSS, ['.css'])),
    ...(await fichiersDe(JS, ['.js'])),
    ...(await fichiersDe(path.join(RACINE, 'src', 'main', 'webapp', 'WEB-INF'), ['.html'])),
  ].map((f) => readFileSync(f, 'utf8'));
  for (const classe of ['contenu-a-venir', 'icone-petite', 'icone-grande']) {
    assert.equal(textes.some((t) => new RegExp(`(^|[^\\w-])${classe}($|[^\\w-])`).test(t)), false, classe);
  }
});
