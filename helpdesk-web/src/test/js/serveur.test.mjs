// Tests de outils-maquette/serveur.mjs, démarré sur un port libre.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

import { creerServeur } from '../../../outils-maquette/serveur.mjs';

let serveur;
let port;

/** Requête avec le chemin envoyé tel quel (fetch normaliserait « .. »). */
function requete(chemin, methode = 'GET') {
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

before(async () => {
  serveur = creerServeur({ journal: false });
  await new Promise((resoudre) => serveur.listen(0, '127.0.0.1', resoudre));
  port = serveur.address().port;
});

after(async () => {
  serveur.closeAllConnections();
  await new Promise((resoudre) => serveur.close(resoudre));
});

test('GET /styleguide : 200, HTML UTF-8, en-tête inclus, aucune directive restante', async () => {
  const rep = await requete('/styleguide');
  assert.equal(rep.statut, 200);
  assert.equal(rep.entetes['content-type'], 'text/html; charset=utf-8');
  assert.equal(rep.entetes['cache-control'], 'no-store');
  assert.equal(rep.entetes['x-content-type-options'], 'nosniff');
  assert.match(rep.corps, /HelpDesk SLA/);
  assert.match(rep.corps, /Aller au contenu/);
  assert.match(rep.corps, /année universitaire 2026-2027/);
  // Accents et guillemets français servis intacts (UTF-8 de bout en bout).
  // Refonte R7 (DF-55) : la phrase de la règle de couleur a changé avec la règle 8.
  assert.match(rep.corps, /Chaque couleur porte un sens et accompagne toujours un texte : bleu pour l’interaction et l’identité ; vert, orange et rouge pour les états du temps SLA/);
  assert.match(rep.corps, /« chemin réseau introuvable »/);
  assert.doesNotMatch(rep.corps, /#include/);
});

test('GET / : 302 vers /app/accueil', async () => {
  const rep = await requete('/');
  assert.equal(rep.statut, 302);
  assert.equal(rep.entetes.location, '/app/accueil');
});

// Refonte R8 (réponse à la décision 2 de R7) : la police Atkinson, retirée du
// dépôt, n'est plus servie ; le fichier de police vérifié est Plus Jakarta Sans.
test('GET d\'un fichier de police : 200 font/woff2', async () => {
  const rep = await requete(
    '/ressources/polices/plus-jakarta-sans/plus-jakarta-sans-latin-wght-normal.woff2',
  );
  assert.equal(rep.statut, 200);
  assert.equal(rep.entetes['content-type'], 'font/woff2');
  const ancienne = await requete(
    '/ressources/polices/atkinson-hyperlegible-next/atkinson-hyperlegible-next-latin-wght-normal.woff2',
  );
  assert.equal(ancienne.statut, 404, 'ancienne police retirée');
});

test('GET de la police en service (refonte R7, DF-56) : 200 font/woff2', async () => {
  for (const style of ['normal', 'italic']) {
    const rep = await requete(`/ressources/polices/plus-jakarta-sans/plus-jakarta-sans-latin-wght-${style}.woff2`);
    assert.equal(rep.statut, 200, style);
    assert.equal(rep.entetes['content-type'], 'font/woff2', style);
  }
});

test('GET /ressources/css/base.css : 200 text/css', async () => {
  const rep = await requete('/ressources/css/base.css');
  assert.equal(rep.statut, 200);
  assert.equal(rep.entetes['content-type'], 'text/css; charset=utf-8');
});

test('GET /ressources/js/app.js : 200 text/javascript', async () => {
  const rep = await requete('/ressources/js/app.js');
  assert.equal(rep.statut, 200);
  assert.equal(rep.entetes['content-type'], 'text/javascript; charset=utf-8');
});

test('GET /WEB-INF/vues/outils/styleguide.html : 404', async () => {
  const rep = await requete('/WEB-INF/vues/outils/styleguide.html');
  assert.equal(rep.statut, 404);
  assert.doesNotMatch(rep.corps, /Référence de design/);
});

test('GET /ressources/%2e%2e/WEB-INF/vues/outils/styleguide.html : 404', async () => {
  const rep = await requete('/ressources/%2e%2e/WEB-INF/vues/outils/styleguide.html');
  assert.equal(rep.statut, 404);
});

test('GET /ressources/../WEB-INF/... et barre oblique inverse : 404', async () => {
  assert.equal((await requete('/ressources/../WEB-INF/vues/outils/styleguide.html')).statut, 404);
  assert.equal((await requete('/ressources/..%5cWEB-INF/vues/outils/styleguide.html')).statut, 404);
});

test('GET /inconnu : 404 avec la page d\'erreur, code transmis à la vue', async () => {
  const rep = await requete('/inconnu');
  assert.equal(rep.statut, 404);
  assert.equal(rep.entetes['content-type'], 'text/html; charset=utf-8');
  assert.match(rep.corps, /<body data-code-http="404" data-page="erreur">/);
  assert.match(rep.corps, /Page ou ticket introuvable/);
});

test('GET /erreur/403, /erreur/404, /erreur/500 : la vue d\'erreur avec le code HTTP correspondant', async () => {
  for (const code of [403, 404, 500]) {
    const rep = await requete(`/erreur/${code}`);
    assert.equal(rep.statut, code);
    assert.match(rep.corps, new RegExp(`<body data-code-http="${code}" data-page="erreur">`));
    assert.doesNotMatch(rep.corps, /#include|\bat\s+\S+\s+\(|Error:/, 'aucun détail technique');
  }
});

test('GET /WEB-INF/... : la page d\'erreur 404, sans la vue demandée', async () => {
  const rep = await requete('/WEB-INF/vues/connexion.html');
  assert.equal(rep.statut, 404);
  assert.match(rep.corps, /data-code-http="404"/);
  assert.doesNotMatch(rep.corps, /data-formulaire-connexion/);
});

test('POST /connexion : 405 (le formulaire est intercepté par la maquette)', async () => {
  assert.equal((await requete('/connexion', 'POST')).statut, 405);
});

test('POST /styleguide : 405', async () => {
  const rep = await requete('/styleguide', 'POST');
  assert.equal(rep.statut, 405);
  assert.equal(rep.entetes.allow, 'GET, HEAD');
});

test('HEAD /styleguide : 200 sans corps', async () => {
  const rep = await requete('/styleguide', 'HEAD');
  assert.equal(rep.statut, 200);
  assert.equal(rep.corps, '');
});
