// Serveur local de la maquette, sans aucune dépendance.
//
// Il reproduit deux comportements des futures JSP sur Tomcat :
// - les adresses sont mappées comme des servlets (table de routes.mjs) ;
// - les fragments communs sont inclus côté serveur (inclusions.mjs).
// Comme Tomcat, il ne sert jamais le contenu de WEB-INF ni de META-INF.
//
// Outil de développement uniquement : il ne sera pas livré dans le WAR.

import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { routes, VUE_ERREUR } from './routes.mjs';
import { resoudreInclusions, ErreurInclusion } from './inclusions.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));

/** Racine webapp par défaut : helpdesk-web/src/main/webapp. */
export const RACINE_WEBAPP = path.resolve(ICI, '..', 'src', 'main', 'webapp');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

/**
 * Transmet le code HTTP à la page d'erreur, comme Tomcat le fait pour une
 * page déclarée par <error-page> : la vue montre la variante de ce code
 * (PG-14). Seul ajout du serveur au HTML d'une vue.
 */
function marquerCodeHttp(html, statut) {
  return html.replace(/<body\b/,`<body data-code-http="${statut}"`);
}

function echapperHtml(texte) {
  return String(texte)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/**
 * Analyse le chemin brut de la requête. Renvoie le chemin décodé, ou null
 * si l'adresse est interdite (WEB-INF, META-INF, sortie de la racine,
 * barre oblique inverse, encodage invalide).
 */
function analyserChemin(urlBrute) {
  const brut = (urlBrute ?? '/').split(/[?#]/, 1)[0];
  if (brut.includes('\\') || /%5c/i.test(brut) || /%2e/i.test(brut) || /%2f/i.test(brut)) {
    return null;
  }
  let decode;
  try {
    decode = decodeURIComponent(brut);
  } catch {
    return null;
  }
  if (!decode.startsWith('/') || decode.includes('\\') || decode.includes('\0')) return null;
  if (decode.split('/').some((segment) => segment === '..' || segment === '.')) return null;
  if (/web-inf|meta-inf/i.test(decode)) return null;
  return decode;
}

/**
 * Crée le serveur HTTP de la maquette, sans le démarrer.
 *
 * @param {object} [options]
 * @param {string} [options.racine]  racine webapp (par défaut celle du projet)
 * @param {boolean} [options.journal] affiche une ligne par requête (vrai par défaut)
 * @returns {http.Server}
 */
export function creerServeur({ racine = RACINE_WEBAPP, journal = true } = {}) {
  const racineRessources = path.join(racine, 'ressources');

  return http.createServer(async (requete, reponse) => {
    const debut = process.hrtime.bigint();
    reponse.on('finish', () => {
      if (!journal) return;
      const duree = Number(process.hrtime.bigint() - debut) / 1e6;
      console.log(`${requete.method} ${requete.url} ${reponse.statusCode} ${duree.toFixed(1)} ms`);
    });

    reponse.setHeader('Cache-Control', 'no-store');
    reponse.setHeader('X-Content-Type-Options', 'nosniff');

    const estHead = requete.method === 'HEAD';
    const envoyer = (statut, type, corps, entetes = {}) => {
      const tampon = Buffer.isBuffer(corps) ? corps : Buffer.from(corps ?? '', 'utf8');
      reponse.writeHead(statut, {
        ...(type ? { 'Content-Type': type } : {}),
        'Content-Length': tampon.length,
        ...entetes,
      });
      reponse.end(estHead ? undefined : tampon);
    };

    try {
      if (requete.method !== 'GET' && !estHead) {
        envoyer(405, 'text/plain; charset=utf-8', 'Méthode non autorisée.\n', { Allow: 'GET, HEAD' });
        return;
      }

      /** Sert une vue, fragments inclus ; une vue d'erreur reçoit son code HTTP. */
      const servirVue = async (vue, statut = 200) => {
        const fichierVue = path.join(racine, ...vue.split('/'));
        const source = await readFile(fichierVue, 'utf8');
        const html = await resoudreInclusions(source, { racine, fichier: vue });
        envoyer(statut, TYPES['.html'], vue === VUE_ERREUR ? marquerCodeHttp(html, statut) : html);
      };

      const chemin = analyserChemin(requete.url);
      if (chemin === null) {
        await servirVue(VUE_ERREUR, 404);
        return;
      }

      const route = routes.find((r) => r.adresse === chemin);
      if (route?.redirection) {
        envoyer(302, null, '', { Location: route.redirection });
        return;
      }
      if (route?.vue) {
        await servirVue(route.vue, route.statut ?? 200);
        return;
      }

      if (chemin.startsWith('/ressources/')) {
        const cible = path.resolve(racine, '.' + chemin);
        const relatif = path.relative(racineRessources, cible);
        if (!relatif.startsWith('..') && !path.isAbsolute(relatif)) {
          const infos = await stat(cible).catch(() => null);
          if (infos?.isFile()) {
            const type = TYPES[path.extname(cible).toLowerCase()] ?? 'application/octet-stream';
            envoyer(200, type, await readFile(cible));
            return;
          }
        }
      }

      // Adresse inconnue : la page d'erreur, en 404 (PG-14).
      await servirVue(VUE_ERREUR, 404);
    } catch (erreur) {
      if (erreur instanceof ErreurInclusion) {
        console.error(`[inclusion] ${erreur.message}`);
        envoyer(
          500,
          TYPES['.html'],
          `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Erreur d'inclusion</title></head>` +
            `<body><h1>Erreur d'inclusion</h1><p>${echapperHtml(erreur.message)}</p>` +
            `<p>Fragment en cause : <code>${echapperHtml(erreur.fragment)}</code></p></body></html>\n`,
        );
        return;
      }
      console.error('[serveur]', erreur);
      if (!reponse.headersSent) {
        envoyer(500, 'text/plain; charset=utf-8', 'Erreur interne du serveur de maquette.\n');
      } else {
        reponse.end();
      }
    }
  });
}

/** Vrai si ce fichier est lancé directement (node outils-maquette/serveur.mjs). */
function lanceDirectement() {
  if (!process.argv[1]) return false;
  const ceFichier = fileURLToPath(import.meta.url).toLowerCase();
  return path.resolve(process.argv[1]).toLowerCase() === ceFichier;
}

if (lanceDirectement()) {
  const port = Number(process.env.PORT ?? 5173);
  const serveur = creerServeur();

  serveur.on('error', (erreur) => {
    if (erreur.code === 'EADDRINUSE') {
      console.error(`Le port ${port} est déjà utilisé. Arrêtez l'autre serveur ou définissez la variable PORT.`);
    } else {
      console.error(erreur);
    }
    process.exit(1);
  });

  serveur.listen(port, '127.0.0.1', () => {
    console.log(`Maquette HelpDesk SLA : http://localhost:${port}/connexion`);
    console.log('Arrêt : Ctrl+C');
  });

  const arreter = () => {
    console.log('\nArrêt du serveur de maquette.');
    serveur.close(() => process.exit(0));
    serveur.closeAllConnections();
  };
  process.on('SIGINT', arreter);
  process.on('SIGTERM', arreter);
}
