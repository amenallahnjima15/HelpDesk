// Tests de outils-maquette/routes.mjs : la table qui préfigure le mapping
// des servlets de l'application A.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';

import { routes } from '../../../outils-maquette/routes.mjs';
import { RACINE_WEBAPP } from '../../../outils-maquette/serveur.mjs';

test('les adresses de la table sont uniques', () => {
  const adresses = routes.map((r) => r.adresse);
  assert.equal(new Set(adresses).size, adresses.length);
});

test('chaque vue est sous /WEB-INF/vues/ et son fichier existe', () => {
  const pages = routes.filter((r) => r.vue);
  assert.ok(pages.length > 0, 'la table doit contenir au moins une page');
  for (const route of pages) {
    assert.ok(route.vue.startsWith('/WEB-INF/vues/'), `${route.adresse} : vue hors de /WEB-INF/vues/`);
    const fichier = path.join(RACINE_WEBAPP, ...route.vue.split('/'));
    assert.ok(existsSync(fichier), `${route.adresse} : fichier absent ${route.vue}`);
  }
});

test('chaque redirection vise une adresse de la table', () => {
  const adresses = new Set(routes.map((r) => r.adresse));
  for (const route of routes.filter((r) => r.redirection)) {
    assert.ok(adresses.has(route.redirection), `${route.adresse} redirige vers une adresse inconnue`);
  }
});
