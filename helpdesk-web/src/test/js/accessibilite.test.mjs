// accessibilite.test.mjs — corrections de l'étape 16 vérifiables sans
// navigateur (DF-38) : focus gardé des dialogues, indicateur de focus unique,
// cibles tactiles, script d'audit. Le contraste des paires de jetons est dans
// contraste.test.mjs ; l'audit dans le navigateur est « npm run audit ».

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { cibleTabulation, FOCALISABLES } from '../../main/webapp/ressources/js/composants/dialogue.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const PROJET = path.resolve(ICI, '..', '..', '..');
const CSS = path.join(PROJET, 'src', 'main', 'webapp', 'ressources', 'css');
const JS = path.join(PROJET, 'src', 'main', 'webapp', 'ressources', 'js');
const lire = (...p) => readFileSync(path.join(...p), 'utf8');
const sansCommentaires = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '');

function fichiers(dossier, extension) {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = path.join(dossier, nom);
    if (statSync(chemin).isDirectory()) return fichiers(chemin, extension);
    return chemin.endsWith(extension) ? [chemin] : [];
  });
}

/* ---------- Focus gardé dans les dialogues (B4, WCAG 2.1.2 et 2.4.3) ---------- */

test('cibleTabulation : du dernier élément, Tab revient au premier', () => {
  const [a, b, c] = ['a', 'b', 'c'];
  assert.equal(cibleTabulation([a, b, c], c, false), a);
});

test('cibleTabulation : du premier élément, Maj+Tab va au dernier', () => {
  const [a, b, c] = ['a', 'b', 'c'];
  assert.equal(cibleTabulation([a, b, c], a, true), c);
});

test('cibleTabulation : au milieu, la tabulation native suffit (null)', () => {
  const [a, b, c] = ['a', 'b', 'c'];
  assert.equal(cibleTabulation([a, b, c], b, false), null);
  assert.equal(cibleTabulation([a, b, c], b, true), null);
});

test('cibleTabulation : un focus sorti du dialogue y revient', () => {
  const [a, b, c] = ['a', 'b', 'c'];
  assert.equal(cibleTabulation([a, b, c], 'dehors', false), a);
  assert.equal(cibleTabulation([a, b, c], 'dehors', true), c);
  assert.equal(cibleTabulation([], 'dehors', false), null);
});

test('un seul élément focalisable : le focus y reste', () => {
  assert.equal(cibleTabulation(['seul'], 'seul', false), 'seul');
  assert.equal(cibleTabulation(['seul'], 'seul', true), 'seul');
});

test('FOCALISABLES couvre liens, boutons et champs, pas les champs cachés', () => {
  for (const s of ['a[href]', 'button:not([disabled])', 'select:not([disabled])', 'textarea:not([disabled])']) assert.ok(FOCALISABLES.includes(s), s);
  assert.ok(FOCALISABLES.includes(':not([type="hidden"])'));
});

test('le focus gardé est dans initialiserDialogue, pas recopié par la palette', () => {
  const dialogue = lire(JS, 'composants', 'dialogue.js');
  const debut = dialogue.indexOf('export function initialiserDialogue');
  assert.ok(dialogue.slice(debut, debut + 600).includes('cibleTabulation('), 'initialiserDialogue appelle cibleTabulation');
  const palette = lire(JS, 'composants', 'palette.js');
  assert.ok(palette.includes('initialiserDialogue(dialogue)'));
  assert.ok(!/key !== 'Tab'/.test(palette), 'la palette ne garde plus le focus elle-même');
});

/* ---------- Indicateur de focus unique, défini dans les jetons (ENF-ACC-03) ---------- */

test('jetons.css définit l’indicateur de focus : contour et décalage', () => {
  const jetons = sansCommentaires(lire(CSS, 'jetons.css'));
  assert.match(jetons, /--focus-contour:\s*2px solid var\(--focus\);/);
  assert.match(jetons, /--focus-decalage:\s*2px;/);
});

test('aucun contour de focus défini hors des jetons (une seule forme d’indicateur)', () => {
  const ecarts = [];
  for (const fichier of fichiers(CSS, '.css')) {
    if (fichier.endsWith('jetons.css')) continue;
    const texte = sansCommentaires(readFileSync(fichier, 'utf8'));
    for (const m of texte.matchAll(/outline\s*:\s*([^;]+);/g)) {
      if (!['none', 'var(--focus-contour)'].includes(m[1].trim())) ecarts.push(`${path.basename(fichier)} : outline: ${m[1]}`);
    }
    for (const m of texte.matchAll(/box-shadow\s*:\s*([^;]*var\(--focus\)[^;]*);/g)) ecarts.push(`${path.basename(fichier)} : box-shadow: ${m[1]}`);
  }
  assert.deepEqual(ecarts, []);
});

test('base.css applique l’indicateur à tout :focus-visible', () => {
  const base = sansCommentaires(lire(CSS, 'base.css'));
  assert.match(base, /:focus-visible\s*\{\s*outline:\s*var\(--focus-contour\);\s*outline-offset:\s*var\(--focus-decalage\);/);
});

/* ---------- Cibles tactiles de 44 × 44 px (ENF-RSP-03) ---------- */

/** Contenu des blocs @media (pointer: coarse) d'une feuille. */
function blocsTactiles(texte) {
  const blocs = [];
  let i = texte.indexOf('@media (pointer: coarse)');
  while (i !== -1) {
    let profondeur = 0;
    let j = texte.indexOf('{', i);
    const debut = j;
    for (; j < texte.length; j += 1) {
      if (texte[j] === '{') profondeur += 1;
      if (texte[j] === '}') profondeur -= 1;
      if (profondeur === 0) break;
    }
    blocs.push(texte.slice(debut, j));
    i = texte.indexOf('@media (pointer: coarse)', j);
  }
  return blocs.join('\n');
}

for (const [feuille, selecteur, proprietes] of [
  ['pages/supervision.css', '.compteurs-tableau td a', ['min-width', 'min-height']],
  ['pages/accueil.css', '.liste-accueil-tout', ['min-width', 'min-height']],
  ['pages/accueil.css', '.ligne-accueil-lien', ['min-height']],
  ['pages/fiche-ticket.css', '.case-note-interne label', ['min-height']],
]) {
  test(`écran tactile : ${selecteur} (${feuille}) a une cible de 44 px`, () => {
    const tactile = blocsTactiles(sansCommentaires(lire(CSS, ...feuille.split('/'))));
    const debut = tactile.indexOf(`${selecteur} {`);
    assert.notEqual(debut, -1, `${selecteur} absent du bloc (pointer: coarse)`);
    const regle = tactile.slice(debut, tactile.indexOf('}', debut));
    for (const p of proprietes) assert.match(regle, new RegExp(`${p}:\\s*2\\.75rem;`), `${selecteur} : ${p}`);
  });
}

/* ---------- Script d'audit (DF-38) ---------- */

test('package.json : script « audit », aucune dépendance', () => {
  const paquet = JSON.parse(lire(PROJET, 'package.json'));
  assert.equal(paquet.scripts.audit, 'node outils-maquette/audit-navigateur.mjs');
  for (const cle of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) assert.equal(paquet[cle], undefined, cle);
});

test('l’audit n’importe que des modules de Node et ses propres modules', () => {
  const outils = path.join(PROJET, 'outils-maquette');
  for (const fichier of [path.join(outils, 'audit-navigateur.mjs'), ...fichiers(path.join(outils, 'audit'), '.mjs')]) {
    for (const m of readFileSync(fichier, 'utf8').matchAll(/^import [^'"]*['"]([^'"]+)['"]/gm)) {
      assert.ok(m[1].startsWith('node:') || m[1].startsWith('.'), `${path.basename(fichier)} importe ${m[1]}`);
    }
  }
});

test('l’audit garde son profil de navigateur sous target et le supprime à la fin', () => {
  const outils = path.join(PROJET, 'outils-maquette');
  const audit = readFileSync(path.join(outils, 'audit-navigateur.mjs'), 'utf8');
  assert.match(audit, /path\.join\(CIBLE, 'profil-navigateur'\)/);
  assert.match(audit, /finally \{\s*await chrome\?\.fermer\(\);/);
  const navigateur = readFileSync(path.join(outils, 'audit', 'navigateur.mjs'), 'utf8');
  assert.match(navigateur, /Profil hors de helpdesk-web\/target refusé/);
});

/* ---------- En-tête : focus dans l'ordre visuel (DF-43, WCAG 2.4.3) ---------- */

const ENTETE = lire(PROJET, 'src', 'main', 'webapp', 'WEB-INF', 'vues', 'commun', 'entete.html');

test('en-tête : outils et « Se déconnecter » précèdent le menu dans le code', () => {
  const position = (motif) => {
    const i = ENTETE.indexOf(motif);
    assert.notEqual(i, -1, motif);
    return i;
  };
  const menu = position('<nav class="menu-principal"');
  for (const motif of ['data-ouvre-palette', 'data-ouvre-activite', 'data-bascule-theme', '>Se déconnecter</button>']) {
    assert.ok(position(motif) < menu, `${motif} avant le menu`);
  }
  assert.ok(position('<div class="entete-tiroir-tete">') < position('<div class="entete-outils">'), 'en tête du tiroir, après son titre');
});

test('en-tête : ordre des entrées du menu inchangé (9.1)', () => {
  const liens = [...ENTETE.matchAll(/<li data-roles="[^"]*"(?: data-complementaire)?><a href="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(liens, [
    '/app/accueil', '/app/tickets?vue=mes-tickets', '/app/tickets?vue=file-equipe', '/app/supervision',
    '/app/tickets?vue=tous', '/app/rapports', '/app/admin/utilisateurs', '/app/admin/equipes',
    '/app/admin/categories', '/app/admin/politiques-sla', '/app/tickets?vue=mes-demandes',
    '/app/tickets/nouveau', '/app/profil',
  ]);
});

// Refonte R2 (DF-46) : la grille à deux rangées (« nom outils utilisateur » /
// « menu menu menu ») est remplacée par la barre latérale et la rangée d'outils.
// Le contrôle porte sur la nouvelle disposition ; l'ordre du code (DF-43) reste
// vérifié par le test précédent et par l'audit (ordre du focus).
test('grand écran : barre latérale à gauche, rangée d’outils (outils, identité, déconnexion) en haut', () => {
  const gabarit = sansCommentaires(lire(CSS, 'gabarit.css'));
  const large = gabarit.slice(gabarit.indexOf('@media (min-width: 768px)'));
  assert.match(large, /body\[data-etat-session="connecte"\] \.entete \{[^}]*position: fixed;[^}]*width: var\(--largeur-barre\);/);
  assert.match(large, /\.entete-rangee \{[^}]*position: fixed;[^}]*left: var\(--largeur-barre\);[^}]*height: var\(--hauteur-entete\);/);
  const rangee = ENTETE.slice(ENTETE.indexOf('<div class="entete-rangee">'), ENTETE.indexOf('<nav class="menu-principal"'));
  for (const motif of ['<div class="entete-outils">', '<div class="entete-utilisateur">', '>Se déconnecter</button>']) {
    assert.ok(rangee.includes(motif), `${motif} dans la rangée d’outils, avant le menu`);
  }
  // DF-47 : « Réduire le menu » suit le menu dans le code (bas de la barre), bascule à libellé fixe.
  assert.ok(ENTETE.indexOf('data-bascule-menu') > ENTETE.indexOf('</nav>'), '« Réduire le menu » après le menu');
  assert.match(ENTETE, /<button type="button" class="entete-reduire" aria-pressed="false" data-bascule-menu>/);
  assert.match(ENTETE, /<span class="entete-reduire-texte">Réduire le menu<\/span>/);
});
