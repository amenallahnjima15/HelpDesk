// Refonte R9 : fonctions nouvelles des pages de pilotage et du profil.
// - domaine/sla.js : periodeGlissante, PERIODES_RAPIDES (raccourcis des rapports) ;
// - maquette/services/rapports.js : vueRespect (anneau du respect de la
//   résolution), periodesRapides (service) ;
// - pages/rapports.js : liensPeriodes, ICONES_COMPTEURS ;
// - pages/profil.js : ongletDemande, EVENEMENTS_PROFIL.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { periodeGlissante, PERIODES_RAPIDES } from '../../main/webapp/ressources/js/domaine/sla.js';
import { vueRespect, creerServiceRapports, SANS_VALEUR } from '../../main/webapp/ressources/js/maquette/services/rapports.js';
import { periodeParDefaut, controlerPeriode } from '../../main/webapp/ressources/js/maquette/services/reporting.js';
import { liensPeriodes, ICONES_COMPTEURS } from '../../main/webapp/ressources/js/pages/rapports.js';
import { ongletDemande, EVENEMENTS_PROFIL } from '../../main/webapp/ressources/js/pages/profil.js';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const lire = (p) => readFileSync(path.join(RACINE, p), 'utf8');
const ESPACE = String.fromCodePoint(0xa0);

test('periodeGlissante : de N jours avant aujourd\'hui (Tunis) à aujourd\'hui, bornes comprises', () => {
  const m = '2026-12-10T09:00:00Z'; // 10/12/2026 10:00 à Tunis
  assert.deepEqual(periodeGlissante(m, 7), { du: '2026-12-03', au: '2026-12-10' });
  assert.deepEqual(periodeGlissante(m, 90), { du: '2026-09-11', au: '2026-12-10' });
  // Jour civil de Tunis : 23:30 UTC le 10 est déjà le 11 à Tunis.
  assert.deepEqual(periodeGlissante('2026-12-10T23:30:00Z', 7), { du: '2026-12-04', au: '2026-12-11' });
  // Au moins un jour en arrière, entrée non entière tronquée.
  assert.deepEqual(periodeGlissante(m, 0), { du: '2026-12-09', au: '2026-12-10' });
  assert.deepEqual(periodeGlissante(m, 7.9), periodeGlissante(m, 7));
});

test('periodeGlissante(m, 30) est la période par défaut du 8.5 ; raccourcis 7, 30, 90 jours', () => {
  for (const m of ['2026-12-10T09:00:00Z', '2026-03-01T22:59:00Z', '2026-01-15T00:00:00Z']) {
    assert.deepEqual(periodeGlissante(m, 30), periodeParDefaut(m), m);
  }
  assert.deepEqual([...PERIODES_RAPIDES], [7, 30, 90]);
  assert.ok(Object.isFrozen(PERIODES_RAPIDES));
});

test('vueRespect : parts = résolus dans le délai et hors délai (sla-par-priorite), centre = taux de la synthèse du reporting, tel quel', () => {
  const lignes = [
    { priorite: 'CRITIQUE', resolusDansDelai: 2, resolusHorsDelai: 1 },
    { priorite: 'HAUTE', resolusDansDelai: 2, resolusHorsDelai: 1 },
    { priorite: 'MOYENNE', resolusDansDelai: 2, resolusHorsDelai: 1 },
    { priorite: 'BASSE', resolusDansDelai: 5, resolusHorsDelai: 0 },
  ];
  const copie = structuredClone(lignes);
  const synthese = { tauxRespectResolution: 78.6 };
  assert.deepEqual(vueRespect(lignes, synthese), { dansDelai: 11, horsDelai: 3, total: 14, taux: 78.6, texte: `78,6${ESPACE}%` });
  assert.deepEqual(lignes, copie, 'entrée non modifiée');
  assert.deepEqual(synthese, { tauxRespectResolution: 78.6 }, 'synthèse non modifiée');
  // Aucun recalcul : le centre est la valeur rendue par /indicateurs/synthese.
  assert.equal(vueRespect(lignes, { tauxRespectResolution: 12.3 }).taux, 12.3);
  assert.deepEqual(vueRespect([{ resolusDansDelai: 0, resolusHorsDelai: 0 }], { tauxRespectResolution: null }), { dansDelai: 0, horsDelai: 0, total: 0, taux: null, texte: SANS_VALEUR });
  assert.deepEqual(vueRespect([], { tauxRespectResolution: null }), { dansDelai: 0, horsDelai: 0, total: 0, taux: null, texte: SANS_VALEUR });
});

test('raccourcis 7, 30, 90 j : périodes acceptées telles quelles par le contrôle de période du reporting (8.5, PG-08)', () => {
  for (const m of ['2026-12-10T09:00:00Z', '2026-03-01T22:59:00Z']) {
    for (const jours of PERIODES_RAPIDES) {
      const p = periodeGlissante(m, jours);
      assert.deepEqual(controlerPeriode(p, m), { ...p, erreurs: {} }, `${jours} j`);
    }
  }
});

test('service des rapports : periodesRapides suit l\'horloge et ne demande rien au reporting', () => {
  let appels = 0;
  const reporting = new Proxy({}, { get: () => () => { appels += 1; return Promise.resolve(null); } });
  const service = creerServiceRapports({ horloge: { maintenant: () => '2026-12-10T09:00:00Z' }, reporting, magasin: {}, serveur: {}, changements: { ecouter: () => () => {} } });
  assert.deepEqual(service.periodesRapides(), [
    { jours: 7, du: '2026-12-03', au: '2026-12-10' },
    { jours: 30, du: '2026-11-10', au: '2026-12-10' },
    { jours: 90, du: '2026-09-11', au: '2026-12-10' },
  ]);
  assert.equal(appels, 0);
});

test('liensPeriodes : adresse GET du et au, libellé court, détail lu, période affichée marquée', () => {
  const periodes = [{ jours: 7, du: '2026-12-03', au: '2026-12-10' }, { jours: 30, du: '2026-11-10', au: '2026-12-10' }];
  const liens = liensPeriodes(periodes, { du: '2026-11-10', au: '2026-12-10' });
  assert.deepEqual(liens.map((l) => l.adresse), ['/app/rapports?du=2026-12-03&au=2026-12-10', '/app/rapports?du=2026-11-10&au=2026-12-10']);
  assert.deepEqual(liens.map((l) => l.libelle), ['7 j', '30 j']);
  assert.deepEqual(liens.map((l) => l.actif), [false, true]);
  assert.equal(liens[0].detail, ' : 7 derniers jours, du 03/12/2026 au 10/12/2026');
  // Période saisie à la main, différente : aucun raccourci actif.
  assert.ok(liensPeriodes(periodes, { du: '2026-12-01', au: '2026-12-10' }).every((l) => !l.actif));
});

test('rapports : une icône du sprite pour chacun des six compteurs du 8.5', () => {
  const sprite = lire('src/main/webapp/ressources/icones/sprite.svg');
  assert.deepEqual(Object.keys(ICONES_COMPTEURS), ['ticketsCrees', 'ticketsResolus', 'ticketsClos', 'ticketsAnnules', 'ticketsRouverts', 'stockOuvert']);
  for (const icone of Object.values(ICONES_COMPTEURS)) assert.ok(sprite.includes(`id="${icone}"`), icone);
});

test('profil : onglet du fragment s\'il est affiché, sinon Informations ; cinq événements', () => {
  const tous = ['informations', 'securite', 'preferences'];
  assert.equal(ongletDemande('#securite', tous), 'securite');
  assert.equal(ongletDemande('preferences', tous), 'preferences');
  assert.equal(ongletDemande('', tous), 'informations');
  assert.equal(ongletDemande('#historique', tous), 'informations');
  // Sécurité masquée (fonction complémentaire décochée) : jamais ouverte par le fragment.
  assert.equal(ongletDemande('#securite', ['informations', 'preferences']), 'informations');
  assert.equal(EVENEMENTS_PROFIL, 5);
});

test('profil (vue) : onglets ARIA reliés à leurs panneaux ; Sécurité et son formulaire complémentaires ; préférences = interrupteurs', () => {
  const html = lire('src/main/webapp/WEB-INF/vues/profil.html');
  for (const nom of ['informations', 'securite', 'preferences']) {
    assert.match(html, new RegExp(`role="tab" id="onglet-${nom}" aria-controls="panneau-${nom}"`), nom);
    assert.match(html, new RegExp(`role="tabpanel" id="panneau-${nom}" aria-labelledby="onglet-${nom}"`), nom);
  }
  assert.match(html, /id="onglet-securite"[^>]*data-complementaire/);
  assert.match(html, /<section class="profil-mot-de-passe" [^>]*data-complementaire/);
  // Le panneau n'est pas marqué : appliquerComplementaires lui retirerait hidden hors de son onglet.
  assert.doesNotMatch(html, /id="panneau-securite"[^>]*data-complementaire/);
  assert.match(html, /role="switch" aria-checked="false" data-preference="theme"/);
  assert.match(html, /role="switch" aria-checked="false" data-preference="menu"/);
  assert.doesNotMatch(html.replace(/<!--[\s\S]*?-->/g, ''), /Notifications/);
  // Décision R9 n° 6 : « Équipe » écrit de façon visible devant le nom, dans la carte d'identité.
  assert.match(html, /sprite\.svg#equipe"><\/use><\/svg><span class="profil-carte-libelle">Équipe<\/span><\/dt><dd data-champ="equipe">/);
});

test('administration (vues) : « Modifier » en lien direct et bouton « … » de la liste, libellés inchangés', () => {
  for (const nom of ['utilisateurs', 'equipes', 'categories', 'politiques-sla']) {
    const html = lire(`src/main/webapp/WEB-INF/vues/admin/${nom}.html`);
    // Lien direct gardé (trois clics, SD-2), même libellé visible et même nom accessible.
    assert.match(html, /<a class="admin-modifier" data-modifier>Modifier<span class="visuellement-masque"> : /, nom);
    assert.doesNotMatch(html, /bouton-icone|bouton-discret bouton-compact" data-modifier/, nom);
    if (nom !== 'politiques-sla') {
      assert.match(html, /<button type="button" class="menu-points" aria-haspopup="menu" aria-expanded="false">\s*<svg[^>]*><use href="\/ressources\/icones\/sprite\.svg#plus-d-actions">/, nom);
    } else {
      // Politiques : ni création, ni désactivation, donc aucun menu (RG-REF-07).
      assert.doesNotMatch(html, /aria-haspopup="menu"/, nom);
    }
  }
});
