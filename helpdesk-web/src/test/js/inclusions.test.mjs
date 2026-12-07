// Tests de outils-maquette/inclusions.mjs : résolution des directives
// <!--#include file="..." --> à la manière d'un include JSP absolu.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { resoudreInclusions, ErreurInclusion } from '../../../outils-maquette/inclusions.mjs';

let racine;

async function ecrire(chemin, contenu) {
  const cible = path.join(racine, ...chemin.split('/'));
  await mkdir(path.dirname(cible), { recursive: true });
  await writeFile(cible, contenu, 'utf8');
}

before(async () => {
  racine = await mkdtemp(path.join(os.tmpdir(), 'helpdesk-inclusions-'));
  await ecrire('WEB-INF/vues/commun/simple.html', '<p>fragment é</p>');
  await ecrire('WEB-INF/vues/commun/externe.html', '<div><!--#include file="/WEB-INF/vues/commun/interne.html"--></div>');
  await ecrire('WEB-INF/vues/commun/interne.html', '<span>interne</span>');
  await ecrire('WEB-INF/vues/commun/boucle-a.html', 'A<!--#include file="/WEB-INF/vues/commun/boucle-b.html" -->');
  await ecrire('WEB-INF/vues/commun/boucle-b.html', 'B<!--#include file="/WEB-INF/vues/commun/boucle-a.html" -->');
});

after(async () => {
  await rm(racine, { recursive: true, force: true });
});

test('remplace une directive simple, espaces tolérés', async () => {
  const html = 'avant <!--   #include   file = "/WEB-INF/vues/commun/simple.html"   --> après';
  const resultat = await resoudreInclusions(html, { racine });
  assert.equal(resultat, 'avant <p>fragment é</p> après');
});

test('résout une inclusion imbriquée', async () => {
  const resultat = await resoudreInclusions('<!--#include file="/WEB-INF/vues/commun/externe.html" -->', { racine });
  assert.equal(resultat, '<div><span>interne</span></div>');
  assert.doesNotMatch(resultat, /#include/);
});

test('fragment manquant : le message cite le chemin et le fichier qui inclut', async () => {
  await assert.rejects(
    resoudreInclusions('<!--#include file="/WEB-INF/vues/commun/absent.html" -->', {
      racine,
      fichier: '/WEB-INF/vues/page.html',
    }),
    (erreur) => {
      assert.ok(erreur instanceof ErreurInclusion);
      assert.match(erreur.message, /\/WEB-INF\/vues\/commun\/absent\.html/);
      assert.match(erreur.message, /\/WEB-INF\/vues\/page\.html/);
      assert.equal(erreur.fragment, '/WEB-INF/vues/commun/absent.html');
      return true;
    },
  );
});

test('boucle d\'inclusion refusée par la profondeur maximale', async () => {
  await assert.rejects(
    resoudreInclusions('<!--#include file="/WEB-INF/vues/commun/boucle-a.html" -->', { racine }),
    (erreur) => {
      assert.ok(erreur instanceof ErreurInclusion);
      assert.match(erreur.message, /trop imbriquées|boucle/);
      return true;
    },
  );
});

test('chemin sortant de la racine webapp refusé', async () => {
  await assert.rejects(
    resoudreInclusions('<!--#include file="/../hors-racine.html" -->', { racine }),
    (erreur) => {
      assert.ok(erreur instanceof ErreurInclusion);
      assert.match(erreur.message, /sort de la racine/);
      return true;
    },
  );
  await assert.rejects(
    resoudreInclusions('<!--#include file="/WEB-INF/../../hors-racine.html" -->', { racine }),
    ErreurInclusion,
  );
});
