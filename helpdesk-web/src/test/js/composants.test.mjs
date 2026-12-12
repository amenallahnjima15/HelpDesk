// Tests transverses des composants : import sans DOM, sprite d'icônes,
// fonctions pures (compteur, tri, initiales), vocabulaire unique (DF-13).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

import { RACINE_WEBAPP } from '../../../outils-maquette/serveur.mjs';
import { texteCompteur } from '../../main/webapp/ressources/js/composants/champ.js';
import { sensSuivant, CROISSANT, DECROISSANT, enteteCollantPossible } from '../../main/webapp/ressources/js/composants/tableau.js';
import { initiales, ICONES_SLA, ICONES_STATUT, modificateur, niveauPriorite } from '../../main/webapp/ressources/js/composants/pastille.js';
import { ETATS_JAUGE, LIBELLES_ETATS } from '../../main/webapp/ressources/js/composants/jauge.js';
import { EtatSla, StatutTicket, Priorite } from '../../main/webapp/ressources/js/domaine/enumerations.js';

const DOSSIER_COMPOSANTS = path.join(RACINE_WEBAPP, 'ressources', 'js', 'composants');
const SPRITE = path.join(RACINE_WEBAPP, 'ressources', 'icones', 'sprite.svg');

/** Les 24 pictogrammes demandés à l'étape 3, les 4 de la refonte R1 (DF-48), puis les 11 de la refonte R7. */
const ICONES_ATTENDUES = [
  'cercle-plein', 'pause', 'coche', 'croix', 'barre-oblique', 'horloge', 'alerte', 'exclamation',
  'tiret', 'recherche', 'plus', 'chevron-bas', 'chevron-droite', 'chevron-gauche', 'tri', 'tri-haut',
  'tri-bas', 'fermer', 'menu', 'utilisateur', 'filtre', 'information', 'fleche-montante', 'plus-d-actions',
  // Refonte R1 : thème (lune, soleil), déconnexion, barre latérale.
  'lune', 'soleil', 'sortie', 'barre-laterale',
  // Refonte R7 (maquette de référence) : activité, champs à icône, mot de passe
  // affiché ou masqué, commentaire, rangée d'informations, marque, points forts.
  'cloche', 'enveloppe', 'cadenas', 'oeil', 'oeil-barre', 'envoyer', 'calendrier', 'equipe',
  'casque', 'bouclier', 'fleche-droite',
];

test('chaque module de composants s\'importe sans DOM (aucun accès au DOM à l\'import)', async () => {
  assert.equal(typeof globalThis.document, 'undefined');
  const modules = readdirSync(DOSSIER_COMPOSANTS).filter((f) => f.endsWith('.js'));
  assert.ok(modules.length >= 10, `modules trouvés : ${modules.join(', ')}`);
  for (const fichier of modules) {
    await assert.doesNotReject(import(pathToFileURL(path.join(DOSSIER_COMPOSANTS, fichier)).href), fichier);
  }
});

test('chaque script de webapp est syntaxiquement valide (node --check)', () => {
  // Les contrôleurs de page touchent au DOM dès l'import et ne peuvent pas
  // être importés ici : on vérifie au moins leur syntaxe (ex. déclaration en double).
  const dossier = path.join(RACINE_WEBAPP, 'ressources', 'js');
  const scripts = readdirSync(dossier, { recursive: true }).filter((f) => String(f).endsWith('.js'));
  assert.ok(scripts.length >= 12, `scripts trouvés : ${scripts.length}`);
  const erreurs = [];
  for (const script of scripts) {
    const r = spawnSync(process.execPath, ['--check', path.join(dossier, String(script))], { encoding: 'utf8' });
    if (r.status !== 0) erreurs.push(`${script} : ${r.stderr.split('\n').find((l) => /Error/.test(l)) ?? r.stderr}`);
  }
  assert.deepEqual(erreurs, []);
});

const sprite = readFileSync(SPRITE, 'utf8');
const symboles = [...sprite.matchAll(/<symbol\b[^>]*\bid="([\w-]+)"/g)].map((m) => m[1]);

test('le sprite contient exactement les 39 icônes demandées (24 de l’étape 3, 4 de la refonte R1, 11 de la refonte R7)', () => {
  assert.deepEqual([...symboles].sort(), [...ICONES_ATTENDUES].sort());
  assert.equal(new Set(symboles).size, symboles.length, 'identifiants en double');
});

test('chaque symbole : grille 24 × 24, trait de 2, extrémités arrondies, currentColor', () => {
  for (const m of sprite.matchAll(/<symbol\b([^>]*)>/g)) {
    const attributs = m[1];
    assert.match(attributs, /viewBox="0 0 24 24"/, attributs);
    assert.match(attributs, /stroke="currentColor"/, attributs);
    assert.match(attributs, /stroke-width="2"/, attributs);
    assert.match(attributs, /stroke-linecap="round"/, attributs);
  }
  assert.doesNotMatch(sprite.replace(/currentColor/g, ''), /#[0-9a-f]{3,8}\b|rgb\(/i, 'couleur codée dans le sprite');
});

test('les icônes citées par les pages et les scripts existent dans le sprite', () => {
  const definis = new Set(symboles);
  const cites = new Set();
  const page = readFileSync(path.join(RACINE_WEBAPP, 'WEB-INF', 'vues', 'outils', 'styleguide.html'), 'utf8');
  for (const m of page.matchAll(/sprite\.svg#([\w-]+)/g)) cites.add(m[1]);
  const scripts = readdirSync(path.join(RACINE_WEBAPP, 'ressources', 'js'), { recursive: true })
    .filter((f) => String(f).endsWith('.js'))
    .map((f) => readFileSync(path.join(RACINE_WEBAPP, 'ressources', 'js', String(f)), 'utf8'));
  for (const code of scripts) {
    for (const m of code.matchAll(/creerIcone\(\s*'([\w-]+)'/g)) cites.add(m[1]);
    for (const m of code.matchAll(/icone:\s*'([\w-]+)'/g)) cites.add(m[1]);
  }
  for (const id of [...Object.values(ICONES_SLA), ...Object.values(ICONES_STATUT)]) cites.add(id);
  assert.ok(cites.size >= 15, `icônes citées : ${cites.size}`);
  assert.deepEqual([...cites].filter((id) => !definis.has(id)), []);
});

test('A1 : pastille et jauge prennent les codes et libellés de enumerations.js', () => {
  assert.deepEqual(Object.keys(ICONES_SLA).sort(), Object.keys(EtatSla).sort());
  assert.deepEqual([...ETATS_JAUGE].sort(), Object.keys(EtatSla).sort());
  assert.deepEqual(Object.keys(ICONES_STATUT).sort(), Object.keys(StatutTicket).sort());
  assert.equal(LIBELLES_ETATS.A_RISQUE, 'à risque');
  assert.equal(modificateur('A_RISQUE'), 'a-risque');
  assert.equal(modificateur('DANS_LES_DELAIS'), 'dans-les-delais');
  assert.deepEqual(Object.keys(Priorite).map(niveauPriorite), [4, 3, 2, 1]);
  // pastille.js ne déclare plus de libellé : aucune chaîne de libellé de statut ou d'état.
  const source = readFileSync(path.join(DOSSIER_COMPOSANTS, 'pastille.js'), 'utf8');
  for (const texte of [...Object.values(StatutTicket), ...Object.values(EtatSla)]) {
    assert.ok(!source.includes(`'${texte}'`), `libellé recopié dans pastille.js : ${texte}`);
  }
});

test('A1 : chaque modificateur d\'état SLA a sa règle CSS (pastille et jauge)', () => {
  const css = (nom) => readFileSync(path.join(RACINE_WEBAPP, 'ressources', 'css', 'composants', nom), 'utf8');
  const pastille = css('pastille.css');
  const jauge = css('jauge.css');
  for (const code of Object.keys(EtatSla)) {
    assert.ok(pastille.includes(`.pastille-sla-${modificateur(code)}`), `pastille-sla-${modificateur(code)}`);
  }
  for (const code of ['DANS_LES_DELAIS', 'A_RISQUE', 'DEPASSE', 'SUSPENDU', 'RESPECTE', 'NON_RESPECTE']) {
    assert.ok(jauge.includes(`.jauge-etat-${modificateur(code)} `), `jauge-etat-${modificateur(code)}`);
  }
});

test('A1 : l\'ancien code du statut Rouvert a disparu de helpdesk-web (code REOUVERT)', () => {
  const interdit = ['R', 'OUVERT'].join(''); // construit pour ne pas se trouver lui-même
  const racine = path.resolve(RACINE_WEBAPP, '..', '..', '..');
  const fichiers = readdirSync(racine, { recursive: true })
    .map(String)
    .filter((f) => !/(^|[\\/])(node_modules|target)([\\/]|$)/.test(f))
    .filter((f) => /\.(js|mjs|css|html|json|md|svg)$/.test(f));
  assert.ok(fichiers.length > 40, `fichiers parcourus : ${fichiers.length}`);
  const fautifs = fichiers.filter((f) => {
    const contenu = readFileSync(path.join(racine, f), 'utf8');
    return contenu.includes(interdit) || contenu.includes(`statut-${interdit.toLowerCase()}`);
  });
  assert.deepEqual(fautifs, []);
});

// Refonte R6 (décision R5 validée) : la bascule de thème devient un
// interrupteur WAI-ARIA, role="switch" et état dans aria-checked.
test('A3 : interrupteur de thème à libellé fixe « Thème sombre », role="switch", état dans aria-checked', () => {
  const page = readFileSync(path.join(RACINE_WEBAPP, 'WEB-INF', 'vues', 'outils', 'styleguide.html'), 'utf8');
  const bouton = page.match(/<button[^>]*data-bascule-theme[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(bouton, 'bouton de thème absent');
  assert.match(bouton[0], /role="switch" aria-checked="false"/);
  assert.doesNotMatch(bouton[0], /aria-pressed/);
  assert.equal(bouton[1].replace(/<svg[\s\S]*?<\/svg>/, '').replace(/<span class="interrupteur" aria-hidden="true"><\/span>/, '').trim(), 'Thème sombre');
  const controleur = readFileSync(path.join(RACINE_WEBAPP, 'ressources', 'js', 'maquette', 'styleguide.js'), 'utf8');
  assert.ok(!controleur.includes('Thème clair'), 'le contrôleur change encore le libellé');
  assert.match(controleur, /function majBascule\(bouton\) \{\s*bouton\.setAttribute\('aria-checked'/, 'styleguide.js : état dans aria-checked');
  const theme = readFileSync(path.join(RACINE_WEBAPP, 'ressources', 'js', 'composants', 'theme.js'), 'utf8');
  assert.match(theme, /setAttribute\('aria-checked'/, 'theme.js : état dans aria-checked');
  assert.doesNotMatch(theme, /setAttribute\('aria-pressed'/, "theme.js : plus d'aria-pressed");
});

test('compteur de caractères : « 120 / 4 000 caractères », dépassement signalé en texte', () => {
  // Intl fr-FR sépare les milliers par une espace fine insécable (U+202F).
  assert.equal(texteCompteur(120, 4000), '120 / 4 000 caractères');
  assert.equal(texteCompteur(112, 100), '112 / 100 caractères, 12 de trop');
});

test('tri : croissant d\'abord, puis alternance', () => {
  assert.equal(sensSuivant('none'), CROISSANT);
  assert.equal(sensSuivant(null), CROISSANT);
  assert.equal(sensSuivant('ascending'), DECROISSANT);
  assert.equal(sensSuivant('descending'), CROISSANT);
});

test('en-tête collant (refonte R5) : seulement si le tableau tient dans son cadre, sur grand écran', () => {
  assert.equal(enteteCollantPossible(900, 900, true), true);
  assert.equal(enteteCollantPossible(900.4, 900, true), true);
  assert.equal(enteteCollantPossible(901, 900, true), false); // défile horizontalement : pas collant
  assert.equal(enteteCollantPossible(600, 900, false), false); // sous 768 px : pas de rangée fixe
});

test('initiales d\'un nom', () => {
  assert.equal(initiales('Amen Allah Njima'), 'AN');
  assert.equal(initiales('sarra ben ali'), 'SA');
  assert.equal(initiales('Meriem'), 'M');
  assert.equal(initiales('  '), '?');
});

/* ---------- Refonte R1 : icônes du menu (DF-48), fichiers séparés pour le masque CSS ---------- */

const DOSSIER_MENU = path.join(RACINE_WEBAPP, 'ressources', 'icones', 'menu');
/** Une icône par entrée du menu du 9.1 (13 entrées distinctes). */
const ICONES_MENU = [
  'accueil', 'mes-tickets', 'file-equipe', 'supervision', 'tous-les-tickets', 'rapports', 'utilisateurs',
  'equipes', 'categories', 'politiques-sla', 'mes-demandes', 'nouveau-ticket', 'mon-profil',
];

test('icônes du menu : une par entrée du 9.1, mêmes règles de dessin que le sprite', () => {
  const fichiers = readdirSync(DOSSIER_MENU).filter((f) => f.endsWith('.svg')).map((f) => f.replace(/\.svg$/, ''));
  assert.deepEqual(fichiers.sort(), [...ICONES_MENU].sort());
  for (const nom of ICONES_MENU) {
    const svg = readFileSync(path.join(DOSSIER_MENU, `${nom}.svg`), 'utf8');
    const racine = /<svg\b([^>]*)>/.exec(svg)?.[1] ?? '';
    for (const attendu of [/viewBox="0 0 24 24"/, /stroke="currentColor"/, /stroke-width="2"/, /stroke-linecap="round"/]) {
      assert.match(racine, attendu, `${nom}.svg`);
    }
    assert.doesNotMatch(svg.replace(/currentColor/g, ''), /#[0-9a-f]{3,8}\b|rgb\(/i, `${nom}.svg : couleur codée`);
  }
});
