// Vérificateur de la maquette : démarre le serveur sur un port libre et
// contrôle les routes, toutes les ressources référencées (pages, feuilles,
// polices, scripts), la protection de WEB-INF et l'absence de toute
// ressource externe, et l'absence de tout cycle d'import entre les modules
// de ressources/js (lecture statique). Contrôles des sources (étape 18,
// controles-source.mjs) : aucun reste de travail, aucune adresse http ou
// https externe, avec le fichier et la ligne. Code de sortie 1 au moindre KO.
//
// Usage (depuis helpdesk-web) : npm run verifier

import http from 'node:http';
import path from 'node:path';

import { creerServeur, RACINE_WEBAPP } from './serveur.mjs';
import { lireModules, grapheImports, trouverCycles } from './cycles-imports.mjs';
import { controlerSources } from './controles-source.mjs';
import { routes } from './routes.mjs';

/**
 * Requête HTTP avec le chemin envoyé tel quel (fetch normaliserait « .. »,
 * ce qui fausserait les contrôles de sortie de racine).
 */
function requeteBrute(port, chemin, methode = 'GET') {
  return new Promise((resoudre, rejeter) => {
    const req = http.request({ host: '127.0.0.1', port, path: chemin, method: methode }, (rep) => {
      const morceaux = [];
      rep.on('data', (m) => morceaux.push(m));
      rep.on('end', () =>
        resoudre({ statut: rep.statusCode, entetes: rep.headers, corps: Buffer.concat(morceaux).toString('utf8') }),
      );
    });
    req.on('error', rejeter);
    req.end();
  });
}

/* ---------- Analyse des contenus ---------- */

function typeDe(chemin) {
  if (/\.css$/i.test(chemin)) return 'css';
  if (/\.m?js$/i.test(chemin)) return 'js';
  if (/\.html?$/i.test(chemin)) return 'html';
  if (/\.svg$/i.test(chemin)) return 'svg';
  return 'autre';
}

/** Retire les commentaires selon le type de contenu. */
function sansCommentaires(texte, type) {
  if (type === 'html' || type === 'svg') return texte.replace(/<!--[\s\S]*?-->/g, '');
  const sansBlocs = texte.replace(/\/\*[\s\S]*?\*\//g, '');
  if (type !== 'js') return sansBlocs;
  // Commentaire de ligne : « // » qui n'est pas précédé de « : » (cas de « https:// »).
  return sansBlocs
    .split('\n')
    .map((ligne) => ligne.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n');
}

/** Résout une référence relative par rapport au chemin du fichier qui la contient. */
function resoudre(reference, depuis) {
  return new URL(reference, `http://maquette.invalid${depuis}`).pathname;
}

/** Références internes d'un contenu servi : chemins absolus depuis la racine du site. */
function references(texte, type, depuis) {
  const trouvees = new Set();
  const ajouter = (ref) => {
    const r = ref.trim();
    if (!r || /^(data:|https?:|\/\/|#|mailto:)/i.test(r)) return;
    // La partie #… (symbole d'un sprite, ancre) et ?… ne font pas partie du fichier.
    trouvees.add(resoudre(r.split(/[?#]/, 1)[0], depuis));
  };
  const code = sansCommentaires(texte, type);
  if (type === 'html') {
    for (const m of code.matchAll(/\b(?:href|src)\s*=\s*["'](\/ressources\/[^"']*)["']/g)) ajouter(m[1]);
  } else if (type === 'css') {
    for (const m of code.matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?/g)) ajouter(m[1]);
    for (const m of code.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) ajouter(m[1]);
  } else if (type === 'js') {
    for (const m of code.matchAll(/\bfrom\s*["']([^"']+)["']/g)) ajouter(m[1]);
    for (const m of code.matchAll(/\bimport\s*\(?\s*["']([^"']+)["']/g)) ajouter(m[1]);
    // Valeurs d'une table de contrôleurs chargés à la demande (app.js).
    for (const m of code.matchAll(/["'](\.{1,2}\/[^"']+\.m?js)["']/g)) ajouter(m[1]);
    // Adresses absolues écrites dans le code (ex. sprite d'icônes dans icone.js).
    for (const m of code.matchAll(/["'`](\/ressources\/[^"'`#?$]+)/g)) ajouter(m[1]);
  }
  return [...trouvees];
}

/** Symboles du sprite cités par une page : « sprite.svg#id » -> id. */
function symbolesCites(html) {
  return [...sansCommentaires(html, 'html').matchAll(/\/ressources\/icones\/sprite\.svg#([\w-]+)/g)].map((m) => m[1]);
}

/**
 * Adresses externes hors commentaires. Les espaces de noms du W3C
 * (http://www.w3.org/...) ne sont pas des ressources téléchargées.
 */
function adressesExternes(texte, type) {
  return [...sansCommentaires(texte, type).matchAll(/https?:\/\/[^\s"'()<>]+/gi)]
    .map((m) => m[0])
    .filter((adresse) => !/^http:\/\/www\.w3\.org\//i.test(adresse));
}

/* ---------- Contrôles ---------- */

const resultats = [];
function noter(controle, adresse, ok, detail) {
  resultats.push({ controle, adresse, ok, detail });
}

const serveur = creerServeur({ journal: false });
await new Promise((resoudre) => serveur.listen(0, '127.0.0.1', resoudre));
const { port } = serveur.address();

try {
  /** Contenus texte servis, à analyser : { adresse, type, corps }. */
  const contenus = [];
  /** File des ressources à vérifier : chemin -> fichier qui la cite. */
  const aVerifier = new Map();
  const citer = (chemin, depuis) => {
    if (!aVerifier.has(chemin)) aVerifier.set(chemin, depuis);
  };

  for (const route of routes) {
    const rep = await requeteBrute(port, route.adresse);
    if (route.redirection) {
      const ok = rep.statut === 302 && rep.entetes.location === route.redirection;
      noter('redirection', route.adresse, ok, `${rep.statut} -> ${rep.entetes.location ?? '(aucune)'}`);
    } else {
      const restantes = (rep.corps.match(/<!--\s*#include/g) ?? []).length;
      // Une page d'erreur est servie avec son code (403, 404, 500).
      const ok = rep.statut === (route.statut ?? 200) && restantes === 0;
      noter('page', route.adresse, ok, `${rep.statut}, directives restantes : ${restantes}`);
      if (ok) {
        contenus.push({ adresse: route.adresse, type: 'html', corps: rep.corps });
        references(rep.corps, 'html', route.adresse).forEach((r) => citer(r, route.adresse));
      }
    }
  }

  // Parcours en largeur : les feuilles et scripts révèlent d'autres ressources.
  const vues = new Set();
  for (const [chemin, depuis] of aVerifier) {
    if (vues.has(chemin)) continue;
    vues.add(chemin);
    const rep = await requeteBrute(port, chemin);
    noter('ressource', chemin, rep.statut === 200, `${rep.statut}, citée par ${depuis}`);
    const type = typeDe(chemin);
    if (rep.statut === 200 && (type === 'css' || type === 'js' || type === 'svg')) {
      contenus.push({ adresse: chemin, type, corps: rep.corps });
      if (type !== 'svg') references(rep.corps, type, chemin).forEach((r) => citer(r, chemin));
    }
  }

  // Chaque symbole cité par une page existe dans le sprite.
  const sprite = contenus.find((c) => c.adresse === '/ressources/icones/sprite.svg');
  const pages = contenus.filter((c) => c.type === 'html');
  const cites = new Set(pages.flatMap((p) => symbolesCites(p.corps)));
  if (cites.size > 0) {
    const definis = new Set(sprite ? [...sprite.corps.matchAll(/<symbol\b[^>]*\bid="([\w-]+)"/g)].map((m) => m[1]) : []);
    const absents = [...cites].filter((id) => !definis.has(id));
    noter(
      'symboles du sprite',
      '/ressources/icones/sprite.svg',
      absents.length === 0,
      absents.length ? `absents : ${absents.join(', ')}` : `${cites.size} symboles cités, tous définis`,
    );
  }

  for (const { adresse, type, corps } of contenus) {
    const externes = adressesExternes(corps, type);
    noter('aucune ressource externe', adresse, externes.length === 0, externes.length ? externes.join(', ') : 'aucune');
  }

  const interdites = [
    '/WEB-INF/vues/outils/styleguide.html',
    '/ressources/../WEB-INF/vues/outils/styleguide.html',
  ];
  for (const adresse of interdites) {
    const rep = await requeteBrute(port, adresse);
    noter('WEB-INF protégé', adresse, rep.statut === 404, String(rep.statut));
  }

  const inconnue = '/adresse-inconnue-de-la-maquette';
  const rep = await requeteBrute(port, inconnue);
  noter('adresse inconnue', inconnue, rep.statut === 404, String(rep.statut));

  // Aucun cycle d'import entre les modules de ressources/js (contrôle permanent).
  const modules = await lireModules(path.join(RACINE_WEBAPP, 'ressources', 'js'));
  const cycles = trouverCycles(grapheImports(modules));
  noter(
    "aucun cycle d'import",
    '/ressources/js',
    cycles.length === 0,
    cycles.length ? cycles.map((c) => c.join(' -> ')).join(' | ') : `${Object.keys(modules).length} modules, aucun cycle`,
  );

  // Contrôles des sources, fichier par fichier (B1 et B4 de l'étape 18).
  const sources = await controlerSources(path.resolve(RACINE_WEBAPP, '..', '..', '..'));
  if (sources.restes.length === 0) noter('aucun reste de travail', 'src, outils-maquette', true, `${sources.fichiers} fichiers`);
  for (const r of sources.restes) noter('aucun reste de travail', `${r.fichier}:${r.ligne}`, false, `${r.motif} : ${r.extrait}`);
  if (sources.externes.length === 0) noter('aucune adresse externe', 'vues, styles, scripts', true, 'aucune');
  for (const a of sources.externes) noter('aucune adresse externe', `${a.fichier}:${a.ligne}`, false, a.adresse);
} catch (erreur) {
  noter('exécution', '-', false, erreur.message);
} finally {
  serveur.closeAllConnections();
  await new Promise((resoudre) => serveur.close(resoudre));
}

/* ---------- Tableau ---------- */

const largeurControle = Math.max(8, ...resultats.map((r) => r.controle.length));
const largeurAdresse = Math.max(7, ...resultats.map((r) => r.adresse.length));
console.log(`${'État'.padEnd(4)}  ${'Contrôle'.padEnd(largeurControle)}  ${'Adresse'.padEnd(largeurAdresse)}  Détail`);
console.log(`${'-'.repeat(4)}  ${'-'.repeat(largeurControle)}  ${'-'.repeat(largeurAdresse)}  ${'-'.repeat(6)}`);
for (const r of resultats) {
  console.log(
    `${(r.ok ? 'OK' : 'KO').padEnd(4)}  ${r.controle.padEnd(largeurControle)}  ${r.adresse.padEnd(largeurAdresse)}  ${r.detail}`,
  );
}

const echecs = resultats.filter((r) => !r.ok).length;
console.log(`\n${resultats.length - echecs} OK, ${echecs} KO`);
process.exitCode = echecs > 0 ? 1 : 0;
