// Étape 15 (DF-37) : préférences du navigateur (B6), thème (B4), raccourcis
// (B5), palette (B3), fil (B2, partie page) et vues : en-tête, dialogues
// communs, PG-13.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { RACINE_WEBAPP } from '../../../outils-maquette/serveur.mjs';
import { creerPreferences, compterNouveautes, PREFIXE, CLES } from '../../main/webapp/ressources/js/noyau/preferences.js';
import { themeEffectif, appliquerTheme } from '../../main/webapp/ressources/js/composants/theme.js';
import { estDansUnChamp, estOuverturePalette, deciderRaccourci } from '../../main/webapp/ressources/js/composants/raccourcis.js';
import { replier, filtrerPages, indiceSuivant } from '../../main/webapp/ressources/js/composants/palette.js';
import { formaterAnciennete, texteNouveautes } from '../../main/webapp/ressources/js/pages/fil-activite.js';
import { MOTIF_REFERENCE, texteResultats, COMMANDES } from '../../main/webapp/ressources/js/pages/palette-commandes.js';
import { texteEquipe, texteService, ADRESSE_PROFIL } from '../../main/webapp/ressources/js/pages/profil.js';

const lire = (chemin) => readFileSync(path.join(RACINE_WEBAPP, ...chemin.split('/').filter(Boolean)), 'utf8');
const sansCommentaires = (html) => html.replace(/<!--(?!\s*#include)[\s\S]*?-->/g, '');

const stockageFactice = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};
const stockageRefuse = () => ({
  getItem: () => { throw new Error('SecurityError'); },
  setItem: () => { throw new Error('QuotaExceededError'); },
  removeItem: () => { throw new Error('SecurityError'); },
});

/* ---------- B6 : préférences ---------- */

test('préférences : thème mémorisé (clair, sombre, effacé), valeur inconnue ignorée', () => {
  const stockage = stockageFactice();
  const p = creerPreferences({ stockage, fenetre: null });
  assert.equal(p.lireTheme(), null, 'avant tout choix : préférence du système');
  p.definirTheme('sombre');
  assert.equal(stockage.m.get(`${PREFIXE}theme`), 'sombre');
  assert.equal(creerPreferences({ stockage, fenetre: null }).lireTheme(), 'sombre', 'relu après rechargement');
  p.definirTheme('violet');
  assert.equal(p.lireTheme(), 'sombre');
  stockage.setItem(CLES.theme, 'n’importe quoi');
  assert.equal(p.lireTheme(), null);
  p.definirTheme(null);
  assert.equal(stockage.getItem(CLES.theme), null);
});

// Refonte R2 (DF-47) : « Réduire le menu », état gardé dans ce navigateur.
test('préférences : menu réduit (faux par défaut, relu après rechargement, valeur illisible = non réduit, stockage refusé = mémoire)', () => {
  const stockage = stockageFactice();
  const p = creerPreferences({ stockage, fenetre: null });
  assert.equal(CLES.menuReduit, `${PREFIXE}menu-reduit`);
  assert.equal(p.menuReduit(), false);
  p.definirMenuReduit(true);
  assert.equal(stockage.getItem(CLES.menuReduit), 'oui');
  assert.equal(creerPreferences({ stockage, fenetre: null }).menuReduit(), true);
  p.definirMenuReduit(false);
  assert.equal(p.menuReduit(), false);
  stockage.setItem(CLES.menuReduit, 'peut-être');
  assert.equal(p.menuReduit(), false);
  const refuse = creerPreferences({ stockage: stockageRefuse(), fenetre: null });
  refuse.definirMenuReduit(true);
  assert.equal(refuse.menuReduit(), true);
});

test('préférences : état « lu » par compte, nouveautés comptées après le dernier lu', () => {
  const stockage = stockageFactice();
  const p = creerPreferences({ stockage, fenetre: null });
  const evenements = [{ date: '2026-12-08T09:35:00Z' }, { date: '2026-12-08T09:30:00Z' }, { date: '2026-12-08T08:00:00Z' }];
  assert.equal(p.lireLu(7), null);
  assert.equal(compterNouveautes(evenements, p.lireLu(7)), 3, 'rien de lu : tout est nouveau');
  p.marquerLu(7, '2026-12-08T09:30:00Z');
  assert.equal(compterNouveautes(evenements, p.lireLu(7)), 1);
  assert.equal(p.lireLu(8), null, 'un autre compte garde son propre état');
  assert.equal(stockage.getItem(`${PREFIXE}lu:7`), '2026-12-08T09:30:00Z');
  p.marquerLu(7, 'pas une date');
  assert.equal(p.lireLu(7), '2026-12-08T09:30:00Z');
  p.marquerLu(7, evenements[0].date);
  assert.equal(compterNouveautes(evenements, p.lireLu(7)), 0, '« Tout marquer comme lu » -> 0');
});

test('préférences : raccourcis d\'une touche actifs par défaut, désactivables', () => {
  const stockage = stockageFactice();
  const p = creerPreferences({ stockage, fenetre: null });
  assert.equal(p.raccourcisActifs(), true);
  p.definirRaccourcis(false);
  assert.equal(creerPreferences({ stockage, fenetre: null }).raccourcisActifs(), false);
  p.definirRaccourcis(true);
  assert.equal(p.raccourcisActifs(), true);
});

test('préférences : stockage refusé ou absent -> repli en mémoire, sans erreur', () => {
  for (const stockage of [stockageRefuse(), null]) {
    const p = creerPreferences({ stockage, fenetre: null });
    assert.doesNotThrow(() => p.definirTheme('sombre'));
    assert.equal(p.lireTheme(), 'sombre');
    p.marquerLu(3, '2026-12-08T09:00:00Z');
    assert.equal(p.lireLu(3), '2026-12-08T09:00:00Z');
    p.definirRaccourcis(false);
    assert.equal(p.raccourcisActifs(), false);
    assert.doesNotThrow(() => p.definirTheme(null));
    assert.equal(p.lireTheme(), null);
  }
});

test('préférences : un changement venu d\'un autre onglet est signalé (clés préfixées seulement)', () => {
  const fenetre = new EventTarget();
  const p = creerPreferences({ stockage: stockageFactice(), fenetre });
  const recues = [];
  const arreter = p.ecouter((cle) => recues.push(cle));
  const signal = (key) => {
    const e = new Event('storage');
    e.key = key;
    fenetre.dispatchEvent(e);
  };
  signal(CLES.theme);
  signal('helpdesk-maquette:v1');
  arreter();
  signal(CLES.raccourcis);
  assert.deepEqual(recues, [CLES.theme]);
});

/* ---------- B4 : thème ---------- */

test('thème : choix mémorisé prioritaire, sinon préférence du système ; posé en html[data-theme]', () => {
  assert.equal(themeEffectif(null, false), 'clair');
  assert.equal(themeEffectif(null, true), 'sombre');
  assert.equal(themeEffectif('clair', true), 'clair');
  assert.equal(themeEffectif('sombre', false), 'sombre');
  const racine = { dataset: {} };
  appliquerTheme(racine, 'sombre');
  assert.equal(racine.dataset.theme, 'sombre');
  appliquerTheme(racine, null);
  assert.ok(!('theme' in racine.dataset));
});

test('thème : posé par app.js avant la garde ; jetons.css lit html[data-theme]', () => {
  const app = readFileSync(path.join(RACINE_WEBAPP, 'ressources', 'js', 'app.js'), 'utf8');
  const pose = app.indexOf('appliquerTheme(document.documentElement');
  const garde = app.indexOf('preparerPage()');
  assert.ok(pose > 0 && pose < garde, 'thème posé avant la décision de la garde : aucun éclair');
  assert.match(lire('/ressources/css/jetons.css'), /:root\[data-theme="sombre"\]/);
  assert.match(lire('/ressources/css/gabarit.css'), /body\[data-acces="protege"\]:not\(\[data-garde="autorise"\]\)/);
});

/* ---------- B5 : raccourcis ---------- */

const champ = (tagName, type) => ({ tagName, type, isContentEditable: false });

test('raccourcis : un champ de saisie reçoit la touche, pas un bouton ni une case', () => {
  assert.equal(estDansUnChamp(champ('INPUT', 'text')), true);
  assert.equal(estDansUnChamp(champ('INPUT', 'search')), true);
  assert.equal(estDansUnChamp(champ('INPUT', 'password')), true);
  assert.equal(estDansUnChamp(champ('TEXTAREA')), true);
  assert.equal(estDansUnChamp(champ('SELECT')), true);
  assert.equal(estDansUnChamp({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(estDansUnChamp(champ('INPUT', 'checkbox')), false);
  assert.equal(estDansUnChamp(champ('BUTTON')), false);
  assert.equal(estDansUnChamp(champ('A')), false);
  assert.equal(estDansUnChamp(null), false);
});

test('raccourcis : « n » hors champ agit ; dans un champ, la lettre s\'écrit ; désactivés -> rien ; Ctrl+K toujours', () => {
  const touches = { n: () => {}, '?': () => {}, '/': () => {} };
  const contexte = { cible: champ('BUTTON'), actifs: true, bloque: false, touches };
  assert.equal(deciderRaccourci({ key: 'n' }, contexte), 'n');
  assert.equal(deciderRaccourci({ key: '?' }, contexte), '?');
  assert.equal(deciderRaccourci({ key: 'x' }, contexte), null, 'touche sans action');
  assert.equal(deciderRaccourci({ key: 'n' }, { ...contexte, cible: champ('INPUT', 'text') }), null, 'dans un champ : rien');
  assert.equal(deciderRaccourci({ key: 'n' }, { ...contexte, actifs: false }), null, 'raccourcis désactivés');
  assert.equal(deciderRaccourci({ key: 'n', ctrlKey: true }, contexte), null, 'avec Ctrl : rien');
  assert.equal(deciderRaccourci({ key: 'n' }, { ...contexte, bloque: true }), null, 'dialogue ouvert : rien');
  assert.equal(deciderRaccourci({ key: 'n', isComposing: true }, contexte), null);
  for (const c of [contexte, { ...contexte, actifs: false }, { ...contexte, cible: champ('INPUT', 'text') }, { ...contexte, bloque: true }]) {
    assert.equal(deciderRaccourci({ key: 'k', ctrlKey: true }, c), 'palette');
    assert.equal(deciderRaccourci({ key: 'K', metaKey: true }, c), 'palette', 'Cmd+K sur Mac');
  }
  assert.equal(estOuverturePalette({ key: 'k', ctrlKey: true, shiftKey: true }), false);
  assert.equal(estOuverturePalette({ key: 'k' }), false);
});

/* ---------- B3 : palette ---------- */

test('palette : référence complète reconnue ; pages filtrées sans casse ni accents', () => {
  assert.ok(MOTIF_REFERENCE.test('TK-2026-000012'));
  assert.ok(MOTIF_REFERENCE.test('tk-2026-000012'));
  assert.ok(!MOTIF_REFERENCE.test('TK-2026-12'));
  assert.ok(!MOTIF_REFERENCE.test('imprimante'));
  assert.equal(replier('  Équipes  '), 'equipes');
  const pages = [{ libelle: 'Accueil', href: '/app/accueil' }, { libelle: 'Mes demandes', href: '/app/tickets?vue=mes-demandes' }, { libelle: 'Équipes', href: '/app/admin/equipes' }];
  assert.deepEqual(filtrerPages(pages, 'equi').map((p) => p.href), ['/app/admin/equipes']);
  assert.deepEqual(filtrerPages(pages, 'supervision'), [], 'page absente du menu du rôle : rien');
  assert.equal(filtrerPages(pages, '').length, 3);
  assert.deepEqual(COMMANDES.map((c) => c.libelle), ['Raccourcis clavier']);
  assert.equal(texteResultats(0, 0), 'Aucun résultat.');
  assert.equal(texteResultats(1, 2), '1 ticket, 2 pages.');
});

test('palette : flèches en boucle, Origine et Fin', () => {
  assert.equal(indiceSuivant(-1, 3, 'ArrowDown'), 0);
  assert.equal(indiceSuivant(0, 3, 'ArrowDown'), 1);
  assert.equal(indiceSuivant(2, 3, 'ArrowDown'), 0);
  assert.equal(indiceSuivant(0, 3, 'ArrowUp'), 2);
  assert.equal(indiceSuivant(-1, 3, 'ArrowUp'), 2);
  assert.equal(indiceSuivant(1, 3, 'Home'), 0);
  assert.equal(indiceSuivant(1, 3, 'End'), 2);
  assert.equal(indiceSuivant(-1, 0, 'ArrowDown'), -1);
});

test('palette : la recherche des tickets passe par un service, jamais par le magasin', () => {
  const js = (f) => readFileSync(path.join(RACINE_WEBAPP, 'ressources', 'js', ...f.split('/')), 'utf8');
  for (const f of ['pages/palette-commandes.js', 'pages/fil-activite.js', 'pages/profil.js', 'composants/palette.js', 'composants/raccourcis.js', 'composants/theme.js']) {
    assert.doesNotMatch(js(f), /magasin\.js/, f);
  }
  assert.match(js('pages/palette-commandes.js'), /from '\.\.\/maquette\/services\/activite\.js'/);
  for (const f of ['composants/palette.js', 'composants/raccourcis.js', 'composants/theme.js']) {
    assert.doesNotMatch(js(f), /maquette\//, `${f} : composant générique`);
  }
});

/* ---------- B2 : fil (page) ---------- */

test('fil : ancienneté en toutes lettres, calculée avec l\'instant du service', () => {
  const m = '2026-12-08T10:00:00Z';
  assert.equal(formaterAnciennete('2026-12-08T09:59:30Z', m), 'à l’instant');
  assert.equal(formaterAnciennete('2026-12-08T09:55:00Z', m), 'il y a 5 min');
  assert.equal(formaterAnciennete('2026-12-08T07:00:00Z', m), 'il y a 3 h');
  assert.equal(formaterAnciennete('2026-12-06T09:00:00Z', m), 'il y a 2 j');
  assert.equal(texteNouveautes(0), '0 nouvelle');
  assert.equal(texteNouveautes(1), '1 nouvelle');
  assert.equal(texteNouveautes(3), '3 nouvelles');
});

/* ---------- Vues ---------- */

const ENTETE = sansCommentaires(lire('/WEB-INF/vues/commun/entete.html'));
const DIALOGUES = sansCommentaires(lire('/WEB-INF/vues/commun/dialogues.html'));
const PROFIL = sansCommentaires(lire('/WEB-INF/vues/profil.html'));

test('en-tête : « Rechercher », « Activité » (sans administrateur) et « Thème sombre » (role="switch", aria-checked), hors du menu', () => {
  assert.match(ENTETE, /<button [^>]*data-ouvre-palette[^>]*aria-keyshortcuts="Control\+K Meta\+K"/);
  assert.match(ENTETE, /<span class="entete-outil-texte">Rechercher<\/span>/);
  assert.match(ENTETE, /<button [^>]*data-roles="DEMANDEUR TECHNICIEN RESPONSABLE" data-ouvre-activite aria-expanded="false" aria-controls="panneau-activite" title="Activité">/);
  assert.match(ENTETE, /Activité, <\/span><span [^>]*data-nombre-activite>/);
  // Refonte R6 (décision R5 validée) : interrupteur WAI-ARIA, plus de bouton à aria-pressed.
  assert.match(ENTETE, /<button [^>]*role="switch" aria-checked="false" data-bascule-theme title="Thème sombre">/);
  assert.doesNotMatch(ENTETE.match(/<button [^>]*data-bascule-theme[^>]*>/)[0], /aria-pressed/);
  assert.match(ENTETE, /<span class="entete-outil-texte">Thème sombre<\/span>/);
  const menu = ENTETE.slice(ENTETE.indexOf('<nav'), ENTETE.indexOf('</nav>'));
  assert.doesNotMatch(menu, /data-ouvre-palette|data-ouvre-activite|data-bascule-theme/, 'menu du 9.1 inchangé');
  // Les outils sont dans le tiroir : sous 768 px, ils suivent le menu.
  const tiroir = ENTETE.slice(ENTETE.indexOf('id="entete-tiroir"'), ENTETE.indexOf('</header>'));
  assert.match(tiroir, /data-ouvre-palette/);
  assert.match(ENTETE, /<section class="panneau-activite" id="panneau-activite" data-session="connecte" data-roles="DEMANDEUR TECHNICIEN RESPONSABLE"[^>]*hidden>/);
  assert.match(ENTETE, /Tout marquer comme lu/);
  assert.match(ENTETE, /<!--#include file="\/WEB-INF\/vues\/commun\/dialogues\.html" -->/);
});

test('dialogues communs : palette (combobox, listbox) et aide des raccourcis, avec la désactivation', () => {
  assert.match(DIALOGUES, /<dialog class="dialogue palette" id="palette" aria-labelledby="palette-titre" data-palette data-session="connecte">/);
  assert.match(DIALOGUES, /<input [^>]*role="combobox" aria-expanded="false" aria-controls="palette-resultats"/);
  assert.match(DIALOGUES, /<label class="visuellement-masque" for="palette-champ">/);
  assert.match(DIALOGUES, /<ul [^>]*id="palette-resultats" role="listbox"/);
  assert.match(DIALOGUES, /aria-live="polite" data-palette-etat/);
  assert.match(DIALOGUES, /<dialog class="dialogue aide-raccourcis" [^>]*data-aide-raccourcis data-session="connecte">/);
  assert.match(DIALOGUES, /<form class="dialogue-formulaire" method="dialog">/);
  assert.match(DIALOGUES, /Désactiver les raccourcis d’une touche/);
  for (const touche of ['Ctrl', 'K', '?', '/', 'n', 'c', '1', '2', '3']) assert.ok(DIALOGUES.includes(`<kbd>${touche}</kbd>`), touche);
});

test('PG-13 : fiche en lecture, formulaire C en POST, trois champs mot de passe jamais préremplis', () => {
  for (const libelle of ['Nom', 'Prénom', 'Adresse électronique', 'Rôle', 'Équipe', 'Service']) assert.match(PROFIL, new RegExp(`<dt>${libelle}</dt>`), libelle);
  assert.match(PROFIL, /<section class="profil-mot-de-passe" [^>]*data-complementaire/);
  assert.match(PROFIL, /<form class="profil-formulaire" method="post" action="\/app\/profil"/);
  const motsDePasse = [...PROFIL.matchAll(/<input [^>]*type="password"[^>]*>/g)].map((m) => m[0]);
  assert.equal(motsDePasse.length, 3);
  for (const nom of ['motDePasseActuel', 'nouveauMotDePasse', 'confirmation']) assert.ok(motsDePasse.some((i) => i.includes(`name="${nom}"`)), nom);
  for (const i of motsDePasse) assert.doesNotMatch(i, /\bvalue=/, 'jamais prérempli');
  assert.match(PROFIL, /autocomplete="current-password"/);
  assert.match(PROFIL, /<a href="\/app\/accueil">Retour à l’accueil<\/a>/, 'lien vers PG-02');
  assert.equal(ADRESSE_PROFIL, '/app/profil');
  assert.equal(texteEquipe({ equipe: null }), 'Aucune');
  assert.equal(texteEquipe({ equipe: { nom: 'Assistance de proximité' } }), 'Assistance de proximité');
  assert.equal(texteService({ service: '' }), 'Non renseigné');
});

test('feuilles : composants de l\'étape 15 importés après le gabarit, profil parmi les pages', () => {
  const principal = lire('/ressources/css/principal.css');
  const gabarit = principal.indexOf("@import url('gabarit.css')");
  for (const f of ['composants/entete-outils.css', 'composants/activite.css', 'composants/palette.css']) {
    const i = principal.indexOf(`@import url('${f}')`);
    assert.ok(i > gabarit, f);
  }
  assert.match(principal, /@import url\('pages\/profil\.css'\);/);
  assert.match(lire('/ressources/css/composants/palette.css'), /prefers-reduced-motion: reduce/);
});
