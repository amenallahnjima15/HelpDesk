// cycles-imports.mjs — détection des cycles d'import entre les modules de
// ressources/js, par lecture statique (reliquat A0.2 de l'étape 12).
//
// Seules les instructions statiques comptent (« import … from », « import
// '…' », « export … from ») : ce sont elles qui lient les modules au
// chargement. Un import() dynamique (table des contrôleurs de app.js) ne crée
// pas de cycle de chargement. Outil de la maquette, jamais livré dans le WAR.

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

/** Retire les commentaires de bloc et de ligne (« // » non précédé de « : »). */
function sansCommentaires(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((ligne) => ligne.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n');
}

/**
 * Spécificateurs relatifs des instructions import et export statiques.
 * @param {string} source code d'un module
 * @returns {string[]}
 */
export function importsStatiques(source) {
  const code = sansCommentaires(source);
  const trouves = [];
  // import x from '…' ; import { a } from '…' ; export { a } from '…' ; export * from '…'
  for (const m of code.matchAll(/^\s*(?:import|export)\b[^;'"()]*?\bfrom\s*['"]([^'"]+)['"]/gm)) trouves.push(m[1]);
  // import '…' (effet de bord)
  for (const m of code.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) trouves.push(m[1]);
  return [...new Set(trouves)].filter((s) => s.startsWith('./') || s.startsWith('../'));
}

/**
 * Graphe des imports : module -> modules importés, chemins relatifs à la
 * racine, séparés par « / ».
 * @param {Record<string, string>} sources chemin relatif -> code
 * @returns {Map<string, string[]>}
 */
export function grapheImports(sources) {
  const graphe = new Map();
  for (const [chemin, source] of Object.entries(sources)) {
    const dossier = path.posix.dirname(chemin);
    graphe.set(chemin, importsStatiques(source).map((s) => path.posix.normalize(path.posix.join(dossier, s))));
  }
  return graphe;
}

/**
 * Cycles du graphe (parcours en profondeur) ; chaque cycle est donné une
 * fois, sous la forme [a, b, …, a], en commençant par son plus petit module.
 * @param {Map<string, string[]>} graphe
 * @returns {string[][]}
 */
export function trouverCycles(graphe) {
  const etat = new Map(); // absent : non visité ; 1 : en cours ; 2 : terminé
  const pile = [];
  const cycles = new Map();
  const visiter = (noeud) => {
    etat.set(noeud, 1);
    pile.push(noeud);
    for (const suivant of graphe.get(noeud) ?? []) {
      if (!graphe.has(suivant)) continue; // module hors du périmètre analysé
      if (etat.get(suivant) === 1) {
        const boucle = pile.slice(pile.indexOf(suivant));
        const depart = boucle.indexOf([...boucle].sort()[0]);
        const normalise = [...boucle.slice(depart), ...boucle.slice(0, depart)];
        cycles.set(normalise.join(' -> '), [...normalise, normalise[0]]);
      } else if (!etat.has(suivant)) {
        visiter(suivant);
      }
    }
    pile.pop();
    etat.set(noeud, 2);
  };
  for (const noeud of [...graphe.keys()].sort()) if (!etat.has(noeud)) visiter(noeud);
  return [...cycles.values()];
}

/**
 * Lit les modules .js et .mjs d'un dossier, récursivement.
 * @param {string} racine dossier absolu
 * @returns {Promise<Record<string, string>>} chemin relatif -> code
 */
export async function lireModules(racine) {
  const sources = {};
  for (const entree of await readdir(racine, { recursive: true, withFileTypes: true })) {
    if (!entree.isFile() || !/\.m?js$/.test(entree.name)) continue;
    const absolu = path.join(entree.parentPath ?? entree.path, entree.name);
    sources[path.relative(racine, absolu).split(path.sep).join('/')] = await readFile(absolu, 'utf8');
  }
  return sources;
}
