// Vérificateur de la maquette : démarre le serveur sur un port libre et
// contrôle les routes, les ressources référencées par les pages et la
// protection de WEB-INF. Code de sortie 1 au moindre KO.
//
// Usage (depuis helpdesk-web) : npm run verifier

import http from 'node:http';

import { creerServeur } from './serveur.mjs';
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

/** Extrait les href et src commençant par /ressources/. */
function ressourcesReferencees(html) {
  const trouvees = new Set();
  for (const m of html.matchAll(/\b(?:href|src)\s*=\s*["'](\/ressources\/[^"'#?]*)/g)) {
    trouvees.add(m[1]);
  }
  return [...trouvees];
}

const resultats = [];
function noter(controle, adresse, ok, detail) {
  resultats.push({ controle, adresse, ok, detail });
}

const serveur = creerServeur({ journal: false });
await new Promise((resoudre) => serveur.listen(0, '127.0.0.1', resoudre));
const { port } = serveur.address();

try {
  const ressources = new Set();

  for (const route of routes) {
    const rep = await requeteBrute(port, route.adresse);
    if (route.redirection) {
      const ok = rep.statut === 302 && rep.entetes.location === route.redirection;
      noter('redirection', route.adresse, ok, `${rep.statut} -> ${rep.entetes.location ?? '(aucune)'}`);
    } else {
      const restantes = (rep.corps.match(/<!--\s*#include/g) ?? []).length;
      const ok = rep.statut === 200 && restantes === 0;
      noter('page', route.adresse, ok, `${rep.statut}, directives restantes : ${restantes}`);
      if (rep.statut === 200) ressourcesReferencees(rep.corps).forEach((r) => ressources.add(r));
    }
  }

  for (const ressource of ressources) {
    const rep = await requeteBrute(port, ressource);
    noter('ressource', ressource, rep.statut === 200, String(rep.statut));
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
} catch (erreur) {
  noter('exécution', '-', false, erreur.message);
} finally {
  serveur.closeAllConnections();
  await new Promise((resoudre) => serveur.close(resoudre));
}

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
