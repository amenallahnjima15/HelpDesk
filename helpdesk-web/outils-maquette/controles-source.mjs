// Contrôles permanents des sources, lancés par « npm run verifier » (étape 18,
// DF-40, B1 et B4), fichier par fichier et ligne par ligne :
// - aucun reste de travail : ni marqueur de tâche (T0D0, F1XME, X-X-X), ni
//   écriture console de niveau log ou debug, ni instruction d'arrêt du
//   débogueur. Seule exception admise : le journal de la maquette
//   (console.error de noyau/adresse.js et d'app.js), qui n'est pas visé.
//   Portée : src/main/webapp et src/test/js ; dans outils-maquette,
//   programmes en ligne de commande dont la sortie est le résultat, seuls les
//   marqueurs de tâche et l'instruction d'arrêt sont refusés ;
// - aucune adresse http ou https externe dans les vues, les feuilles de style
//   et les scripts (ENF-RSP-04, décision D-09) ; les espaces de noms du W3C
//   (http://www.w3.org/...) ne sont pas des ressources téléchargées.
//
// Les motifs sont assemblés par morceaux pour que ce fichier ne se signale pas
// lui-même.

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const MARQUEURS = new RegExp(`\\b(${['TO', 'DO'].join('')}|${['FIX', 'ME'].join('')}|${'X'.repeat(3)})\\b`);
const CONSOLE = new RegExp(`\\bconsole\\s*\\.\\s*(${['lo', 'g'].join('')}|${['deb', 'ug'].join('')})\\b`);
const DEBUGGER = new RegExp(`\\b${['debug', 'ger'].join('')}\\b`);
const ADRESSE = /https?:\/\/[^\s"'`()<>]+/gi;
const W3C = /^http:\/\/www\.w3\.org\//i;

/**
 * Restes de travail d'un texte, avec leur ligne (comptée depuis 1).
 * @param {string} texte
 * @param {{ console?: boolean }} [options] console : refuser aussi console.log et console.debug
 * @returns {{ ligne: number, motif: string, extrait: string }[]}
 */
export function restesDeTravail(texte, { console: avecConsole = true } = {}) {
  const trouves = [];
  texte.split(/\r?\n/).forEach((contenu, i) => {
    for (const motif of [MARQUEURS, ...(avecConsole ? [CONSOLE] : []), DEBUGGER]) {
      const m = contenu.match(motif);
      if (m) trouves.push({ ligne: i + 1, motif: m[0], extrait: contenu.trim().slice(0, 80) });
    }
  });
  return trouves;
}

/**
 * Adresses http ou https externes d'un texte, avec leur ligne.
 * @returns {{ ligne: number, adresse: string }[]}
 */
export function adressesExternesParLigne(texte) {
  const trouvees = [];
  texte.split(/\r?\n/).forEach((contenu, i) => {
    for (const m of contenu.matchAll(ADRESSE)) if (!W3C.test(m[0])) trouvees.push({ ligne: i + 1, adresse: m[0] });
  });
  return trouvees;
}

/** Fichiers d'un dossier, récursivement, dont l'extension est dans la liste. */
export async function fichiersDe(dossier, extensions) {
  const trouves = [];
  for (const entree of await readdir(dossier, { withFileTypes: true })) {
    const chemin = path.join(dossier, entree.name);
    if (entree.isDirectory()) trouves.push(...(await fichiersDe(chemin, extensions)));
    else if (extensions.includes(path.extname(entree.name).toLowerCase())) trouves.push(chemin);
  }
  return trouves.sort();
}

/**
 * Lance les deux contrôles sur le projet.
 * @param {string} racine dossier helpdesk-web
 * @returns {Promise<{ restes: object[], externes: object[], fichiers: number }>}
 *   chaque écart : { fichier (relatif, avec /), ligne, motif ou adresse }
 */
export async function controlerSources(racine) {
  const relatif = (f) => path.relative(racine, f).split(path.sep).join('/');
  const webapp = path.join(racine, 'src', 'main', 'webapp');
  const vuesEtRessources = [
    ...(await fichiersDe(path.join(webapp, 'WEB-INF'), ['.html', '.jsp', '.jspf'])),
    ...(await fichiersDe(path.join(webapp, 'ressources'), ['.html', '.css', '.js', '.mjs', '.svg'])),
  ];
  const tests = await fichiersDe(path.join(racine, 'src', 'test', 'js'), ['.js', '.mjs']);
  const outils = await fichiersDe(path.join(racine, 'outils-maquette'), ['.js', '.mjs']);
  const restes = [];
  const externes = [];
  for (const f of [...vuesEtRessources, ...tests, ...outils]) {
    const texte = await readFile(f, 'utf8');
    const avecConsole = !outils.includes(f);
    for (const r of restesDeTravail(texte, { console: avecConsole })) restes.push({ fichier: relatif(f), ...r });
    if (vuesEtRessources.includes(f)) for (const a of adressesExternesParLigne(texte)) externes.push({ fichier: relatif(f), ...a });
  }
  return { restes, externes, fichiers: vuesEtRessources.length + tests.length + outils.length };
}
