// Tests de ressources/js/noyau/contraste.js, puis contrôle AA de la
// palette de jetons.css dans les deux thèmes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  lireCouleur,
  versHex,
  luminanceRelative,
  rapportContraste,
  melangerSrgb,
  atteintAA,
  SEUIL_AA,
} from '../../main/webapp/ressources/js/noyau/contraste.js';
import { RACINE_WEBAPP } from '../../../outils-maquette/serveur.mjs';

/* ---------- Fonctions pures ---------- */

test('lireCouleur : hexadécimal court, long, rgb() et color(srgb)', () => {
  assert.deepEqual(lireCouleur('#fff'), { r: 255, g: 255, b: 255 });
  assert.deepEqual(lireCouleur('#172033'), { r: 23, g: 32, b: 51 });
  assert.deepEqual(lireCouleur('rgb(23, 32, 51)'), { r: 23, g: 32, b: 51 });
  assert.deepEqual(lireCouleur('rgb(23 32 51 / 0.5)'), { r: 23, g: 32, b: 51 });
  assert.deepEqual(lireCouleur('color(srgb 1 0 0.5)'), { r: 255, g: 0, b: 127.5 });
  assert.equal(lireCouleur('rouge'), null);
  assert.equal(versHex({ r: 23, g: 32, b: 51 }), '#172033');
});

test('luminance relative : noir 0, blanc 1', () => {
  assert.equal(luminanceRelative('#000000'), 0);
  assert.equal(luminanceRelative('#FFFFFF'), 1);
});

test('rapport de contraste : #000000 sur #FFFFFF = 21', () => {
  assert.equal(rapportContraste('#000000', '#FFFFFF'), 21);
  assert.equal(rapportContraste('#FFFFFF', '#000000'), 21);
});

test('rapport de contraste : #777777 sur #FFFFFF ≈ 4,48 (insuffisant)', () => {
  const rapport = rapportContraste('#777777', '#FFFFFF');
  assert.ok(Math.abs(rapport - 4.48) < 0.01, `rapport obtenu : ${rapport}`);
  assert.equal(atteintAA(rapport), false);
  assert.equal(SEUIL_AA, 4.5);
});

test('mélange sRGB à 12 %, comme color-mix(in srgb, ...)', () => {
  const m = melangerSrgb('#000000', 0.12, '#FFFFFF');
  assert.ok(Math.abs(m.r - 224.4) < 1e-9);
  assert.equal(m.r, m.g);
});

/* ---------- Palette de jetons.css ---------- */

const css = readFileSync(path.join(RACINE_WEBAPP, 'ressources', 'css', 'jetons.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

/** Déclarations « --nom: valeur; » du premier bloc qui suit le sélecteur. */
function bloc(selecteur) {
  const debut = css.indexOf(selecteur);
  assert.notEqual(debut, -1, `bloc introuvable : ${selecteur}`);
  const ouverture = css.indexOf('{', debut);
  const fermeture = css.indexOf('}', ouverture);
  const declarations = {};
  for (const m of css.slice(ouverture + 1, fermeture).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    declarations[m[1]] = m[2].trim();
  }
  return declarations;
}

const base = bloc(':root {');
const sombreExplicite = bloc(':root[data-theme="sombre"]');
const sombreSysteme = bloc(':root:not([data-theme="clair"])');
const THEMES = { clair: base, sombre: { ...base, ...sombreExplicite } };

/** Résout une valeur de jeton en couleur : #hex, var(--x), color-mix(in srgb, A p%, B). */
function resoudre(valeur, jetons, profondeur = 0) {
  assert.ok(profondeur < 10, `résolution trop profonde : ${valeur}`);
  const v = valeur.trim();
  const reference = /^var\((--[\w-]+)\)$/.exec(v);
  if (reference) {
    assert.ok(reference[1] in jetons, `jeton non défini : ${reference[1]}`);
    return resoudre(jetons[reference[1]], jetons, profondeur + 1);
  }
  const melange = /^color-mix\(\s*in srgb\s*,\s*(.+?)\s+([\d.]+)%\s*,\s*(.+)\)$/.exec(v);
  if (melange) {
    return melangerSrgb(
      resoudre(melange[1], jetons, profondeur + 1),
      Number(melange[2]) / 100,
      resoudre(melange[3], jetons, profondeur + 1),
    );
  }
  const couleur = lireCouleur(v);
  assert.ok(couleur, `valeur de couleur non reconnue : ${v}`);
  return couleur;
}

const TEMPS = ['delais', 'risque', 'depasse', 'suspendu'];
const PAIRES = [
  ['--encre', '--surface'],
  ['--encre', '--givre'],
  ['--ardoise', '--surface'],
  ['--ardoise', '--givre'],
  ['--encre-inverse', '--encre'],
  // Étape 16 : messages d'erreur (texte --erreur) et texte courant sur les fonds teintés.
  ['--erreur', '--surface'],
  ['--erreur', '--givre'],
  ['--erreur', '--temps-depasse-fond'],
  ...TEMPS.flatMap((t) => [
    [`--temps-${t}`, '--surface'],
    [`--temps-${t}`, '--givre'],
    [`--temps-${t}`, `--temps-${t}-fond`],
    ['--encre', `--temps-${t}-fond`],
    ['--ardoise', `--temps-${t}-fond`],
  ]),
];

/** Fonds sur lesquels l'indicateur de focus doit se détacher (WCAG 1.4.11 : 3:1). */
const FONDS_FOCUS = ['--surface', '--givre', ...TEMPS.map((t) => `--temps-${t}-fond`)];

test('le thème sombre explicite et celui du système sont identiques', () => {
  assert.deepEqual(sombreSysteme, sombreExplicite);
});

test('les fonds teintés sont des mélanges sRGB de 8 à 12 % sur la surface', () => {
  for (const t of TEMPS) {
    const m = /^color-mix\(in srgb, var\(--temps-[\w-]+\) ([\d.]+)%, var\(--surface\)\)$/.exec(base[`--temps-${t}-fond`]);
    assert.ok(m, `--temps-${t}-fond : forme inattendue`);
    const part = Number(m[1]);
    assert.ok(part >= 8 && part <= 12, `--temps-${t}-fond : ${part} %`);
  }
});

for (const [nomTheme, jetons] of Object.entries(THEMES)) {
  test(`thème ${nomTheme} : chaque paire texte/fond atteint 4,5`, () => {
    const echecs = [];
    for (const [texte, fond] of PAIRES) {
      const rapport = rapportContraste(resoudre(`var(${texte})`, jetons), resoudre(`var(${fond})`, jetons));
      if (!atteintAA(rapport)) echecs.push(`${texte} sur ${fond} : ${rapport.toFixed(2)}`);
    }
    assert.deepEqual(echecs, []);
  });
}

for (const [nomTheme, jetons] of Object.entries(THEMES)) {
  test(`thème ${nomTheme} : l'indicateur de focus atteint 3 sur chaque fond (1.4.11)`, () => {
    const echecs = [];
    for (const fond of FONDS_FOCUS) {
      const rapport = rapportContraste(resoudre('var(--focus)', jetons), resoudre(`var(${fond})`, jetons));
      if (rapport < 3) echecs.push(`--focus sur ${fond} : ${rapport.toFixed(2)}`);
    }
    assert.deepEqual(echecs, []);
  });
}

/* ---------- Refonte R1 : jetons ajoutés (correction 5 du R0) ---------- */

// Textes secondaires (ardoise : aides, références, texte du badge « Basse »)
// et texte courant sur les surfaces relevées (en-têtes de tableau, survol),
// texte de la barre latérale sur nuit, et « Dans les délais » discret (texte
// vert sans fond) sur toutes les surfaces où il peut paraître.
const PAIRES_REFONTE = [
  ['--encre', '--surface-relevee'],
  ['--encre', '--surface-survol'],
  ['--ardoise', '--surface-relevee'],
  ['--ardoise', '--surface-survol'],
  ['--nuit-texte', '--nuit'],
  ['--nuit-texte', '--nuit-survol'],
  ['--nuit-actif', '--nuit'],
  ['--nuit-actif', '--nuit-survol'],
  ...TEMPS.flatMap((t) => [[`--temps-${t}`, '--surface-relevee'], [`--temps-${t}`, '--surface-survol']]),
];

for (const [nomTheme, jetons] of Object.entries(THEMES)) {
  test(`refonte, thème ${nomTheme} : textes secondaires, badge « Basse », barre latérale et états discrets atteignent 4,5`, () => {
    const echecs = [];
    for (const [texte, fond] of PAIRES_REFONTE) {
      const rapport = rapportContraste(resoudre(`var(${texte})`, jetons), resoudre(`var(${fond})`, jetons));
      if (!atteintAA(rapport)) echecs.push(`${texte} sur ${fond} : ${rapport.toFixed(2)}`);
    }
    assert.deepEqual(echecs, []);
  });

  test(`refonte, thème ${nomTheme} : composants à 3 (bord de champ, repère de jauge, focus dans la barre latérale)`, () => {
    const paires = [
      ['--trait-fort', '--surface'],
      ['--brume', '--surface'],
      ['--brume', '--surface-relevee'],
      ['--focus-nuit', '--nuit'],
      ['--focus-nuit', '--nuit-survol'],
    ];
    const echecs = [];
    for (const [avant, fond] of paires) {
      const rapport = rapportContraste(resoudre(`var(${avant})`, jetons), resoudre(`var(${fond})`, jetons));
      if (rapport < 3) echecs.push(`${avant} sur ${fond} : ${rapport.toFixed(2)}`);
    }
    assert.deepEqual(echecs, []);
  });
}

/* ---------- Refonte R7 (DF-55) : couleur principale et couleurs de sens ---------- */

// Bleu de l'interaction (liens, onglet choisi, bouton secondaire), texte du
// bouton principal, entrée active de la barre latérale ; chaque couleur de sens
// (priorités, statuts, temps) en texte sur les surfaces et sur son fond teinté
// à 10 % (pastilles), comme les pastilles l'emploient.
const SENS = ['--rouge', '--orange', '--vert', '--bleu', '--violet', '--gris'];
const PAIRES_R7 = [
  ['--principal', '--surface'],
  ['--principal', '--givre'],
  ['--principal', '--surface-relevee'],
  ['--principal', '--surface-survol'],
  ['--principal', '--principal-fond'],
  ['--sur-principal', '--principal'],
  ['--sur-principal', '--principal-survol'],
  ['--nuit-actif', '--nuit-selection'],
  ['--encre', '--principal-fond'],
  ...SENS.flatMap((c) => [[c, '--surface'], [c, '--givre'], [c, '--surface-relevee'], [c, '--surface-survol']]),
];

for (const [nomTheme, jetons] of Object.entries(THEMES)) {
  test(`refonte R7, thème ${nomTheme} : bleu principal, entrée active et couleurs de sens atteignent 4,5`, () => {
    const echecs = [];
    for (const [texte, fond] of PAIRES_R7) {
      const rapport = rapportContraste(resoudre(`var(${texte})`, jetons), resoudre(`var(${fond})`, jetons));
      if (!atteintAA(rapport)) echecs.push(`${texte} sur ${fond} : ${rapport.toFixed(2)}`);
    }
    for (const c of SENS) {
      const fond = resoudre(`color-mix(in srgb, var(${c}) 10%, var(--surface))`, jetons);
      const rapport = rapportContraste(resoudre(`var(${c})`, jetons), fond);
      if (!atteintAA(rapport)) echecs.push(`${c} sur son fond à 10 % : ${rapport.toFixed(2)}`);
    }
    assert.deepEqual(echecs, []);
  });

  test(`refonte R7, thème ${nomTheme} : le focus bleu atteint 3 sur le fond bleu et le bouton principal`, () => {
    const echecs = [];
    for (const fond of ['--principal-fond', '--surface-relevee', '--surface-survol']) {
      const rapport = rapportContraste(resoudre('var(--focus)', jetons), resoudre(`var(${fond})`, jetons));
      if (rapport < 3) echecs.push(`--focus sur ${fond} : ${rapport.toFixed(2)}`);
    }
    assert.deepEqual(echecs, []);
  });
}
