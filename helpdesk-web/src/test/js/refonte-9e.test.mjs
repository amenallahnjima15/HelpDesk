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
  // Phase 7 (2.1) : teinte portée de 6 à 10 % et bord de 14 à 20 % (6 % paraissait blanc) ; contraste mesuré AA.
  assert.match(css, /\.carte-indicateur \{[^}]*background-color: color-mix\(in srgb, var\(--ton\) 10%, var\(--surface\)\);/);
  assert.match(css, /\.carte-indicateur \{[^}]*border: 1px solid color-mix\(in srgb, var\(--ton\) 20%, var\(--surface\)\);/);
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
  // Évolution en courbe (composants/graphique-courbe.js), posée par poserGraphiqueCourbe (revue phase 6).
  assert.match(accueil, /poserGraphiqueCourbe\(evolution,/);
  assert.match(accueil, /from '..\/composants\/graphique-courbe.js'/);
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

test('supervision : alertes accordées sur le nombre réel de chaque file, parts des équipes en nuances de bleu', async () => {
  const { texteAlerte, partsEquipes, FILES_ALERTES } = await import('../../main/webapp/ressources/js/pages/supervision.js');
  assert.deepEqual(FILES_ALERTES, ['depasses', 'a-risque', 'retard-prise-en-charge']);
  assert.equal(texteAlerte('depasses', 0), 'Aucun ticket dépassé');
  assert.equal(texteAlerte('depasses', 1), '1 ticket dépassé');
  assert.equal(texteAlerte('a-risque', 3), '3 tickets à risque');
  assert.equal(texteAlerte('retard-prise-en-charge', 2), '2 tickets en retard de prise en charge');
  const parts = partsEquipes([{ equipeId: 2, nom: 'B', nombre: 5 }, { equipeId: 1, nom: 'A', nombre: 3 }]);
  assert.deepEqual(parts.map((p) => p.ton), ['nuance-1', 'nuance-2']);
  assert.deepEqual(parts.map((p) => p.libelle), ['B', 'A']);
  const vue = lire('WEB-INF', 'vues', 'supervision.html');
  const i = (s) => vue.indexOf(s);
  assert.ok(i('class="supervision-synthese"') < i('class="supervision-graphiques"') && i('class="supervision-graphiques"') < i('id="escalades"'), 'synthèse, graphiques, puis les files dans l\'ordre du DF-34');
  for (const cle of FILES_ALERTES) assert.match(vue, new RegExp(`data-alerte="${cle}"`));
});

test('supervision : graphiques sur le périmètre filtré (taux par jour avec trous, actifs par équipe)', async () => {
  const { graphiquesSupervision } = await import('../../main/webapp/ressources/js/maquette/services/supervision.js');
  const { tauxRespectParJour, actifsParEquipe } = await import('../../main/webapp/ressources/js/domaine/sla.js');
  const maintenant = '2026-12-12T12:00:00.000Z';
  const donnees = { equipes: [{ id: 1, nom: 'Une' }, { id: 2, nom: 'Deux' }] };
  const tickets = [
    { id: 1, equipeId: 1, statut: 'EN_COURS', priorite: 'HAUTE' },
    { id: 2, equipeId: 2, statut: 'NOUVEAU', priorite: 'BASSE' },
    { id: 3, equipeId: 2, statut: 'AFFECTE', priorite: 'BASSE' },
  ];
  const g = graphiquesSupervision(donnees, tickets, maintenant);
  assert.deepEqual(g.respect.jours.map((j) => j.taux), tauxRespectParJour(tickets, maintenant).map((j) => j.taux));
  assert.equal(g.respect.resolus, 0);
  assert.deepEqual(g.parEquipe, actifsParEquipe(tickets).map((p) => ({ ...p, nom: p.equipeId === 1 ? 'Une' : 'Deux' })));
  assert.equal(g.actifs, 3);
});

test('rapports : quatre onglets (D-09), rien de retiré, ordre du code = ordre des onglets', async () => {
  const { ongletRapports, ONGLETS_RAPPORTS } = await import('../../main/webapp/ressources/js/pages/rapports.js');
  assert.deepEqual(ONGLETS_RAPPORTS, ['vue-ensemble', 'sla', 'tickets', 'equipes']);
  assert.equal(ongletRapports('#equipes'), 'equipes');
  assert.equal(ongletRapports('#inconnu'), 'vue-ensemble');
  assert.equal(ongletRapports(''), 'vue-ensemble');
  const vue = lire('WEB-INF', 'vues', 'rapports.html');
  const i = (s) => vue.indexOf(s);
  const panneaux = ['panneau-rapports-vue', 'panneau-rapports-sla', 'panneau-rapports-tickets', 'panneau-rapports-equipes'].map((id) => i(`id="${id}"`));
  assert.ok(panneaux.every((p, k) => p > 0 && (k === 0 || p > panneaux[k - 1])));
  const sections = ['synthese-titre', 'priorites-titre', 'a-risque-titre', 'volumes-titre', 'charge-titre'].map((id) => i(`aria-labelledby="${id}"`));
  assert.ok(sections.every((p) => p > 0), 'les cinq sections sont gardées');
  assert.ok(sections[0] > panneaux[0] && sections[0] < panneaux[1]);
  assert.ok(sections[1] > panneaux[1] && sections[1] < panneaux[2]);
  assert.ok(sections[2] > panneaux[2] && sections[3] < panneaux[3]);
  assert.ok(sections[4] > panneaux[3]);
});

test('rapports : répartition par priorité des tickets résolus (slaParPriorite), couleur de chaque priorité', async () => {
  const { partsRepartition } = await import('../../main/webapp/ressources/js/pages/rapports.js');
  const parts = partsRepartition([
    { priorite: 'CRITIQUE', libelle: 'Critique', ticketsResolus: 3 },
    { priorite: 'BASSE', libelle: 'Basse', ticketsResolus: 0 },
  ]);
  assert.deepEqual(parts, [
    { cle: 'CRITIQUE', libelle: 'Critique', nombre: 3, ton: 'priorite-critique' },
    { cle: 'BASSE', libelle: 'Basse', nombre: 0, ton: 'priorite-basse' },
  ]);
  const css = lire('ressources', 'css', 'composants', 'graphique.css');
  for (const p of ['critique', 'haute', 'moyenne', 'basse']) assert.match(css, new RegExp(`\\.graphique-ton-priorite-${p} \\{ --ton: var\\(--priorite-${p}\\); \\}`));
});

test('administration : filtres sur une ligne, libellés visibles (WCAG 3.3.2), rôle en pastille neutre', () => {
  for (const page of ['utilisateurs', 'equipes', 'categories']) {
    const vue = lire('WEB-INF', 'vues', 'admin', `${page}.html`);
    assert.match(vue, /<label for="filtre-etat">État<\/label>/, page);
    assert.match(vue, /<option value="">Tous les états<\/option>/, page);
  }
  const utilisateurs = lire('WEB-INF', 'vues', 'admin', 'utilisateurs.html');
  assert.match(utilisateurs, /<label for="filtre-role">Rôle<\/label>/);
  assert.match(utilisateurs, /<td><span class="admin-role" data-champ="role"><\/span><\/td>/);
  // Aucun libellé de filtre réservé aux lecteurs d'écran (liste comprise).
  for (const vue of [utilisateurs, lire('WEB-INF', 'vues', 'tickets', 'liste.html')]) {
    assert.doesNotMatch(vue, /<label for="filtre-[a-z-]+" class="visuellement-masque">/);
  }
});

test('revue phase 6 : graphiques de la supervision complémentaires (DF-06), courbes posées sans redessin inutile (B10)', () => {
  assert.match(lire('WEB-INF', 'vues', 'supervision.html'), /<div class="supervision-graphiques" data-complementaire>/);
  for (const page of ['accueil.js', 'supervision.js']) {
    const js = lire('ressources', 'js', 'pages', page);
    assert.match(js, /poserGraphiqueCourbe\(/, page);
    assert.doesNotMatch(js, /creerGraphiqueCourbe\(/, page);
  }
  const composant = lire('ressources', 'js', 'composants', 'graphique-courbe.js');
  assert.match(composant, /export function poserGraphiqueCourbe\(conteneur, donnees\)/);
  assert.match(composant, /conteneur\.dataset\.signature === signature/);
  // Une alerte tombée à 0 avec le focus reste focalisable.
  assert.match(lire('ressources', 'js', 'pages', 'supervision.js'), /if \(lien === document\.activeElement\) lien\.tabIndex = -1;/);
});

test('revue phase 6 : l\'onglet des rapports reste dans l\'adresse (période, retour de fiche)', async () => {
  const { fragmentOnglet, retourDepuisRapports } = await import('../../main/webapp/ressources/js/pages/rapports.js');
  assert.equal(fragmentOnglet('vue-ensemble'), '');
  assert.equal(fragmentOnglet(undefined), '');
  assert.equal(fragmentOnglet('sla'), '#sla');
  assert.equal(retourDepuisRapports('?du=2026-12-01&au=2026-12-07'), '/app/rapports?du=2026-12-01&au=2026-12-07');
  assert.equal(retourDepuisRapports('?du=2026-12-01&au=2026-12-07', 'tickets'), '/app/rapports?du=2026-12-01&au=2026-12-07#tickets');
  const { nettoyerRetour } = await import('../../main/webapp/ressources/js/noyau/adresse.js');
  assert.equal(nettoyerRetour('/app/rapports?du=2026-12-01&au=2026-12-07#tickets'), '/app/rapports?du=2026-12-01&au=2026-12-07#tickets');
});

/* ---------- Phase 7 : retouches de fidélité ---------- */

test('phase 7, 2.1 : cartes d\'indicateur teintées par leur sens, rond plein du ton, pictogramme sur le ton', () => {
  const css = lire('ressources', 'css', 'composants', 'panneau.css');
  const bloc = (selecteur) => css.slice(css.indexOf(`${selecteur} {`), css.indexOf('}', css.indexOf(`${selecteur} {`)));
  assert.match(bloc('.carte-indicateur'), /background-color: color-mix\(in srgb, var\(--ton\) 10%, var\(--surface\)\)/);
  const icone = bloc('.carte-indicateur-icone');
  assert.match(icone, /color: var\(--sur-principal\)/);
  assert.match(icone, /background-color: var\(--ton\)/);
  assert.match(icone, /border-radius: 50%/);
});

test('phase 7, 2.2 : D-04, plus de rangée d\'onglets ; le nombre de chaque statut dans le menu Statut', async () => {
  const vue = lire('WEB-INF', 'vues', 'tickets', 'liste.html').replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(vue, /liste-onglets|data-onglets-statut|data-modele="onglet"/);
  assert.match(vue, /<span data-champ="libelle"><\/span><span class="filtre-case-nombre chiffres" data-champ="nombre"><\/span>/);
  // Les filtres rapides restent au-dessus de la barre (DF-30).
  assert.match(vue, /nav class="filtres-rapides/);
  const { texteNombreStatut } = await import('../../main/webapp/ressources/js/pages/tickets-liste.js');
  assert.equal(texteNombreStatut(3), '\u00a0(3)');
  assert.equal(texteNombreStatut(0), '\u00a0(0)');
  assert.equal(texteNombreStatut(undefined), '');
});

test('phase 7, 2.3 : main qui salue cachée aux lecteurs d\'écran, salutation inchangée', () => {
  const vue = lire('WEB-INF', 'vues', 'accueil.html');
  assert.match(vue, /Bonjour, <span data-session-champ="prenom"><\/span>\.<span class="salutation-main" aria-hidden="true"> 👋<\/span>/);
});

test('phase 7, 2.5 : dernière connexion dans la fiche du profil, « Jamais » sans connexion', () => {
  assert.match(lire('WEB-INF', 'vues', 'profil.html'), /<dt>Dernière connexion<\/dt><dd class="chiffres" data-champ="derniereConnexion"><\/dd>/);
  assert.match(lire('ressources', 'js', 'pages', 'profil.js'), /texte\(corps, 'derniereConnexion', compte\.derniereConnexionTexte \?\? 'Jamais'\)/);
});

test('phase 7, 2.6 : fil d\'Ariane du nouveau ticket vers la liste du rôle (adresseDeListe) ; qualification à droite', async () => {
  const { adresseDeListe } = await import('../../main/webapp/ressources/js/noyau/adresse.js');
  const { listeDuRole } = await import('../../main/webapp/ressources/js/pages/tickets-nouveau.js');
  assert.deepEqual(listeDuRole('TECHNICIEN'), { adresse: adresseDeListe({ vue: 'mes-tickets' }), libelle: 'Mes tickets' });
  assert.deepEqual(listeDuRole('RESPONSABLE'), { adresse: adresseDeListe({ vue: 'tous' }), libelle: 'Tous les tickets' });
  for (const role of ['DEMANDEUR', 'ADMINISTRATEUR']) {
    assert.deepEqual(listeDuRole(role), { adresse: adresseDeListe({ vue: 'mes-demandes' }), libelle: 'Mes demandes' }, role);
  }
  const vue = lire('WEB-INF', 'vues', 'tickets', 'nouveau.html').replace(/<!--[\s\S]*?-->/g, '');
  const fil = vue.slice(vue.indexOf('<nav class="fil-ariane"'), vue.indexOf('</nav>', vue.indexOf('<nav class="fil-ariane"')));
  // Lien par défaut écrit dans la vue (liste du demandeur), remplacé selon le rôle.
  const lien = fil.match(/<li><a href="([^"]+)" data-fil-liste>Mes demandes<\/a><\/li>/);
  assert.ok(lien);
  assert.equal(lien[1], adresseDeListe({ vue: 'mes-demandes' }));
  assert.match(fil, /<li><span aria-current="page">Nouveau ticket<\/span><\/li>/);
  // Le fil précède le titre ; la qualification suit le besoin dans le code.
  assert.ok(vue.indexOf('<nav class="fil-ariane"') < vue.indexOf('<h1>Nouveau ticket</h1>'));
  const qualification = vue.indexOf('<div class="nouveau-qualification">');
  assert.ok(vue.indexOf('name="description"') < qualification && qualification < vue.indexOf('name="categorieId"'));
});

test('phase 7, 2.7 : courbe de la connexion décorative ; formulaire sans carte sur grand écran', () => {
  const vue = lire('WEB-INF', 'vues', 'connexion.html');
  assert.match(vue, /<svg class="connexion-courbe" viewBox="0 0 360 240" aria-hidden="true" focusable="false">/);
  const css = lire('ressources', 'css', 'gabarit.css');
  const vitrine = css.slice(css.indexOf('  .connexion-vitrine .connexion {'), css.indexOf('}', css.indexOf('  .connexion-vitrine .connexion {')));
  assert.match(vitrine, /box-shadow: none/);
  assert.match(vitrine, /border: 0/);
});

test('phase 7, 2.8 : en tableau, l\'adresse électronique ne se coupe plus aux <wbr>', () => {
  const css = lire('ressources', 'css', 'pages', 'administration.css');
  assert.match(css, /@media \(min-width: 48rem\) \{\s*\.admin-adresse wbr \{\s*display: none;/);
});
