// refonte-9e.test.mjs — refonte « 9 écrans » (docs/refonte-9-ecrans) : fonctions
// pures nouvelles des composants et du domaine, et règles de feuille et de vue
// qui portent une décision (D-01 à D-09, C-01 à C-10). Les mesures dans le
// navigateur sont dans les comptes rendus de phase.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { suitesFinies, texteAbscisse } from '../../main/webapp/ressources/js/composants/graphique-courbe.js';
import {
  tauxRespectParJour, tauxRespectPeriode, tendance, actifsParPriorite, actifsParEquipe,
} from '../../main/webapp/ressources/js/domaine/sla.js';

const MAINTENANT = '2026-12-10T09:00:00Z'; // 10/12/2026 10:00 à Tunis
const ticket = (champs) => Object.freeze({
  statut: 'EN_COURS', priorite: 'MOYENNE', equipeId: 1,
  dateCreation: '2026-11-20T08:00:00Z', dateResolution: null,
  echeanceResolution: '2026-12-12T08:00:00Z', dateAlerteResolution: '2026-12-11T08:00:00Z',
  ...champs,
});

/* ---------- Domaine : agrégats nouveaux (D-03, D-05, accueil, supervision) ---------- */

test('tauxRespectParJour : un jour sans résolution est null (trou), jamais 0 % (D-05)', () => {
  const tickets = [
    ticket({ statut: 'RESOLU', dateResolution: '2026-12-09T08:00:00Z' }), // 09/12, respecté
    ticket({ statut: 'CLOS', dateResolution: '2026-12-09T10:00:00Z', echeanceResolution: '2026-12-09T09:00:00Z' }), // 09/12, non respecté
    ticket({ statut: 'RESOLU', dateResolution: '2026-12-10T08:30:00Z' }), // aujourd'hui, respecté
    ticket({ statut: 'RESOLU', dateResolution: '2026-12-10T09:30:00Z' }), // après maintenant : ignoré
    ticket({ statut: 'REOUVERT', dateResolution: null }),
    ticket({ statut: 'RESOLU', dateResolution: '2026-11-01T08:00:00Z' }), // hors période
  ];
  const jours = tauxRespectParJour(tickets, MAINTENANT, 3);
  assert.deepEqual(jours, [
    { jour: '2026-12-08', resolus: 0, respectes: 0, taux: null },
    { jour: '2026-12-09', resolus: 2, respectes: 1, taux: 50 },
    { jour: '2026-12-10', resolus: 1, respectes: 1, taux: 100 },
  ]);
  assert.equal(tauxRespectParJour([], MAINTENANT).length, 7);
});

test('tauxRespectPeriode : période courante et précédente de même longueur (D-03)', () => {
  const tickets = [
    ticket({ statut: 'RESOLU', dateResolution: '2026-12-09T08:00:00Z' }), // 04-10/12 : respecté
    ticket({ statut: 'CLOS', dateResolution: '2026-12-02T08:00:00Z', echeanceResolution: '2026-12-01T08:00:00Z' }), // 27/11-03/12 : non respecté
    ticket({ statut: 'CLOS', dateResolution: '2026-12-01T08:00:00Z' }), // 27/11-03/12 : respecté
  ];
  assert.deepEqual(tauxRespectPeriode(tickets, MAINTENANT, 7), { du: '2026-12-04', au: '2026-12-10', resolus: 1, respectes: 1, taux: 100 });
  assert.deepEqual(tauxRespectPeriode(tickets, MAINTENANT, 7, 1), { du: '2026-11-27', au: '2026-12-03', resolus: 2, respectes: 1, taux: 50 });
  assert.equal(tauxRespectPeriode(tickets, MAINTENANT, 7, 2).taux, null);
});

test('tendance : écart à la période précédente, null si une valeur manque (D-03)', () => {
  assert.equal(tendance(100, 50), 50);
  assert.equal(tendance(40, 55), -15);
  assert.equal(tendance(0, 0), 0);
  assert.equal(tendance(80, null), null);
  assert.equal(tendance(null, 80), null);
  assert.equal(tendance(undefined, 3), null);
});

test('actifsParPriorite : actifs seulement, ordre Critique, Haute, Moyenne, Basse', () => {
  const tickets = [
    ticket({ priorite: 'CRITIQUE' }), ticket({ priorite: 'CRITIQUE', statut: 'EN_ATTENTE' }),
    ticket({ priorite: 'BASSE', statut: 'NOUVEAU' }), ticket({ priorite: 'HAUTE', statut: 'RESOLU' }),
    ticket({ priorite: 'MOYENNE', statut: 'CLOS' }), ticket({ priorite: 'MOYENNE', statut: 'ANNULE' }),
  ];
  assert.deepEqual(actifsParPriorite(tickets), [
    { priorite: 'CRITIQUE', nombre: 2 }, { priorite: 'HAUTE', nombre: 0 },
    { priorite: 'MOYENNE', nombre: 0 }, { priorite: 'BASSE', nombre: 1 },
  ]);
});

test('actifsParEquipe : actifs par équipe, du plus grand nombre au plus petit', () => {
  const tickets = [
    ticket({ equipeId: 2 }), ticket({ equipeId: 3 }), ticket({ equipeId: 2, statut: 'AFFECTE' }),
    ticket({ equipeId: 1, statut: 'RESOLU' }), ticket({ equipeId: null }), ticket({ equipeId: 1 }),
  ];
  assert.deepEqual(actifsParEquipe(tickets), [{ equipeId: 2, nombre: 2 }, { equipeId: 1, nombre: 1 }, { equipeId: 3, nombre: 1 }]);
  assert.deepEqual(actifsParEquipe([]), []);
});

const WEBAPP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'main', 'webapp');
const lire = (...p) => readFileSync(path.join(WEBAPP, ...p), 'utf8');
const sansCommentaires = (texte) => texte.replace(/\/\*[\s\S]*?\*\//g, '');

/* ---------- Phase 1 : courbe (D-02, D-05) ---------- */

test('courbe : une valeur absente coupe la courbe en suites, jamais un zéro (D-05)', () => {
  assert.deepEqual(suitesFinies([1, null, 2, 3]), [[0], [2, 3]]);
  assert.deepEqual(suitesFinies([null, null]), []);
  assert.deepEqual(suitesFinies([0, 5, 0]), [[0, 1, 2]]);
  assert.deepEqual(suitesFinies([4, undefined, Number.NaN, 2]), [[0], [3]]);
});

test('courbe : texte de lecture d\'une abscisse (info-bulle et aria-valuetext)', () => {
  const series = [{ libelle: 'Créés', valeurs: [3, 0] }, { libelle: 'Résolus', valeurs: [1, null] }];
  assert.equal(texteAbscisse('08/12', series, 0), '08/12 : Créés 3, Résolus 1');
  assert.equal(texteAbscisse('09/12', series, 1, ' %'), '09/12 : Créés 0 %, Résolus aucune donnée');
});

/* ---------- Phase 1 : coque (C-01, C-05, D-06) ---------- */

test('coque : « IT Service Management », « Rechercher un ticket… » et « Déconnexion » en bas de la barre (C-01)', () => {
  const entete = lire('WEB-INF', 'vues', 'commun', 'entete.html');
  assert.match(entete, /<span class="entete-nom-produit">HelpDesk SLA<\/span><span class="entete-nom-sous-titre">IT Service Management<\/span>/);
  assert.match(entete, /data-ouvre-palette[^>]*>[\s\S]*?<span class="entete-recherche-libelle"><span class="entete-outil-texte">Rechercher<\/span><span class="entete-recherche-suite"> un ticket…<\/span>/);
  // « Se déconnecter » reste avant le menu (DF-43) ; « Déconnexion » vient après le menu et « Réduire le menu ».
  const seDeconnecter = entete.indexOf('Se déconnecter</button>');
  const menu = entete.indexOf('<nav class="menu-principal"');
  const reduire = entete.indexOf('data-bascule-menu');
  const deconnexion = entete.indexOf('class="entete-deconnexion-barre"');
  assert.ok(seDeconnecter > 0 && seDeconnecter < menu, 'Se déconnecter avant le menu');
  assert.ok(menu < reduire && reduire < deconnexion, 'Déconnexion après le menu et Réduire le menu');
  assert.match(entete.slice(deconnexion, deconnexion + 300), /method="post" action="\/deconnexion"[^>]*data-formulaire-deconnexion/);
});

test('coque : cartes de chiffres teintées du ton qu\'elles comptent (référence, DF-55)', () => {
  const css = sansCommentaires(lire('ressources', 'css', 'composants', 'panneau.css'));
  assert.match(css, /\.carte-indicateur \{[^}]*background-color: color-mix\(in srgb, var\(--ton\) 6%, var\(--surface\)\);/);
  assert.match(css, /\.carte-indicateur \{[^}]*border: 1px solid color-mix\(in srgb, var\(--ton\) 14%, var\(--surface\)\);/);
});

/* ---------- Phase 2 : accueil (D-02, D-03) ---------- */

test('accueil : taux des 7 derniers jours et écart aux 7 jours précédents écrits en toutes lettres (D-03)', async () => {
  const { textePeriode, texteTendance } = await import('../../main/webapp/ressources/js/pages/accueil.js');
  const fine = String.fromCodePoint(0x202f);
  assert.equal(textePeriode({ taux: 80 }), `7 derniers jours : 80${fine}%`);
  assert.equal(textePeriode({ taux: null }), '7 derniers jours : aucun ticket résolu');
  const comparaison = 'par rapport aux 7 jours précédents';
  assert.deepEqual(texteTendance(12), { ecart: '+12 points', comparaison, sens: 'hausse' });
  assert.deepEqual(texteTendance(-1), { ecart: '−1 point', comparaison, sens: 'baisse' });
  assert.deepEqual(texteTendance(0), { ecart: 'stable', comparaison, sens: 'stable' });
  assert.equal(texteTendance(null), null);
});

test('accueil : rangée de trois cartes du technicien et grille de compteurs à quatre colonnes (D-01, D-02)', () => {
  const vue = lire('WEB-INF', 'vues', 'accueil.html');
  const bloc = vue.slice(vue.indexOf('<div class="accueil-graphiques"'), vue.indexOf('<div class="accueil-listes" data-roles="TECHNICIEN"'));
  const ordre = ['accueil-respect', 'accueil-evolution', 'accueil-prioritaires'].map((c) => bloc.indexOf(`carte-graphique ${c}`));
  assert.ok(ordre.every((i, n) => i > 0 && (n === 0 || i > ordre[n - 1])), 'Performance SLA, Évolution, Tickets prioritaires');
  assert.match(bloc, /id="accueil-respect-titre">Performance SLA</);
  assert.match(bloc, /<section class="carte-graphique accueil-prioritaires" data-roles="TECHNICIEN"/);
  const css = lire('ressources', 'css', 'pages', 'accueil.css');
  assert.match(css, /\.bande-compteurs \{\s*display: grid;\s*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/);
  assert.match(css, /grid-template-columns: subgrid;/);
  const accueil = lire('ressources', 'js', 'pages', 'accueil.js');
  assert.match(accueil, /creerGraphiqueCourbe\(/);
});

test('fiche : la boîte du temps montre la prise en charge tant qu\'elle court, puis la résolution', async () => {
  const { engagementCourant } = await import('../../main/webapp/ressources/js/pages/tickets-detail.js');
  assert.deepEqual(engagementCourant({ priseEnCharge: { tempsRestantTexte: '25 min restantes' }, resolution: {} }), { cle: 'priseEnCharge', libelle: 'Prise en charge' });
  assert.deepEqual(engagementCourant({ priseEnCharge: { tempsRestantTexte: null }, resolution: {} }), { cle: 'resolution', libelle: 'Résolution' });
  const vue = lire('WEB-INF', 'vues', 'tickets', 'detail.html');
  assert.ok(vue.indexOf('<ol class="frise" data-frise>') < vue.indexOf('<dl class="fiche-infos">'), 'frise avant la rangée d\'informations');
  assert.match(vue, /<div class="fiche-info fiche-temps" data-temps-courant>/);
});

test('profil : « Activité » est un onglet (D-08), absent pour l\'administrateur comme le fil d\'activité', () => {
  const vue = lire('WEB-INF', 'vues', 'profil.html');
  assert.match(vue, /role="tab" id="onglet-activite" aria-controls="panneau-activite-profil"[^>]*data-onglet="activite" data-roles="DEMANDEUR TECHNICIEN RESPONSABLE">Activité</);
  const panneau = vue.slice(vue.indexOf('id="panneau-activite-profil"'));
  assert.match(panneau, /^id="panneau-activite-profil" aria-labelledby="onglet-activite" tabindex="0" data-roles="DEMANDEUR TECHNICIEN RESPONSABLE" hidden>/);
  assert.ok(panneau.indexOf('data-activite-profil>') > 0 && panneau.indexOf('data-activite-profil>') < panneau.indexOf('</div>'));
});

test('liste : Statut, Priorité et Catégorie en ligne ; « Plus de filtres » pour les autres (D-04)', () => {
  const vue = lire('WEB-INF', 'vues', 'tickets', 'liste.html');
  const ligne = vue.slice(vue.indexOf('<div class="filtres-ligne">'), vue.indexOf('<div class="filtres-actions">'));
  const repli = ligne.indexOf('<details class="filtres-repli"');
  for (const nom of ['data-filtre-menu="statut"', 'data-filtre-menu="priorite"', 'name="categorie"']) {
    const i = ligne.indexOf(nom);
    assert.ok(i > 0 && i < repli, `${nom} en ligne`);
  }
  for (const nom of ['name="texte"', 'name="equipe"', 'name="technicien"', 'name="etatSla"']) assert.ok(ligne.indexOf(nom) > repli, `${nom} dans le panneau`);
  assert.match(ligne, />Plus de filtres<span class="filtre-nombre chiffres" data-nombre-filtres><\/span>/);
});

test('fiche : un constat (engagement fini) reste à la taille du texte dans la boîte du temps', () => {
  const js = lire('ressources', 'js', 'pages', 'tickets-detail.js');
  assert.match(js, /boite\.toggleAttribute\('data-constat', !e\.tempsRestantTexte\)/);
  const css = lire('ressources', 'css', 'pages', 'fiche-ticket.css');
  assert.match(css, /\.fiche-temps\[data-constat\] \.fiche-temps-texte \{\s*font-size: var\(--taille-fort\);/);
});
