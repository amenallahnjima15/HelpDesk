// refonte-r10.test.mjs — lot R10 (finitions après revue des planches R9) :
// bouton principal de la fiche, constat en date-heure, colonnes groupées de
// l'accueil et ordre de l'accueil du technicien, adresse du profil coupée
// après « @ » seulement.
// La frise (point 2.3) est testée dans domaine-cycle-de-vie.test.mjs.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { evaluerActions } from '../../main/webapp/ressources/js/domaine/cycle-de-vie.js';
import { presenterActions, texteConstat, EVENEMENTS_CONSTAT } from '../../main/webapp/ressources/js/maquette/services/tickets.js';
import { repartirActions, faitAvancer, ACTIONS_QUI_FONT_AVANCER } from '../../main/webapp/ressources/js/pages/tickets-detail.js';
import { hauteursColonnes, axeColonnes } from '../../main/webapp/ressources/js/composants/graphique-colonnes.js';
import { segmentsApresArobase, segmentsAdresseElectronique, formaterDateHeure } from '../../main/webapp/ressources/js/noyau/format.js';

const MAINTENANT = '2026-12-11T10:00:00.000Z';
const UTILISATEURS = {
  DEMANDEUR: { id: 1, role: 'DEMANDEUR', equipeId: null },
  TECHNICIEN: { id: 2, role: 'TECHNICIEN', equipeId: 10 },
  RESPONSABLE: { id: 3, role: 'RESPONSABLE', equipeId: null },
};

/** Ticket de l'équipe 10, demandé par 1, affecté à 2 (sauf Nouveau) ; validation échue ou non. */
function ticket(statut, echu = false) {
  return {
    reference: 'TK-2026-999999', statut, demandeurId: 1, technicienId: statut === 'NOUVEAU' ? null : 2, equipeId: 10,
    escalade: false, version: 1, nbReouvertures: 0, dateCreation: '2026-12-10T10:00:00.000Z',
    echeancePriseEnCharge: '2026-12-11T12:00:00.000Z', echeanceResolution: '2026-12-12T10:00:00.000Z',
    dateResolution: echu ? '2026-11-01T10:00:00.000Z' : '2026-12-10T10:00:00.000Z',
  };
}

const principal = (statut, role, echu) => {
  const actions = presenterActions(evaluerActions(ticket(statut, echu), UTILISATEURS[role], { maintenant: MAINTENANT }));
  const { principales } = repartirActions(actions);
  return principales.map((a) => a.action);
};

test('Refonte R10 (2.4) : le bouton principal de la fiche fait avancer le ticket vers sa résolution', () => {
  // Technicien affecté, ticket En cours : Résoudre principal, Mettre en attente secondaire.
  assert.deepEqual(principal('EN_COURS', 'TECHNICIEN'), ['resoudre', 'mettreEnAttente']);
  // Les autres statuts et rôles : la première action (principale) est celle qui fait avancer.
  assert.deepEqual(principal('NOUVEAU', 'TECHNICIEN'), ['sAttribuer']);
  assert.deepEqual(principal('NOUVEAU', 'RESPONSABLE'), ['affecter']);
  assert.deepEqual(principal('AFFECTE', 'TECHNICIEN'), ['prendreEnCharge']);
  assert.deepEqual(principal('EN_ATTENTE', 'TECHNICIEN'), ['prendreEnCharge']);
  assert.deepEqual(principal('REOUVERT', 'TECHNICIEN'), ['prendreEnCharge']);
  assert.deepEqual(principal('RESOLU', 'DEMANDEUR'), ['confirmer', 'contester']);
  assert.deepEqual(principal('RESOLU', 'DEMANDEUR', true), ['confirmer']);
  assert.deepEqual(principal('RESOLU', 'RESPONSABLE', true), ['cloturerOffice']);
  // Réaffecter (T5) ne fait pas avancer le ticket, mais reste la seule action de base du responsable.
  assert.deepEqual(principal('EN_COURS', 'RESPONSABLE'), ['affecter']);
  assert.equal(faitAvancer({ action: 'affecter', transition: 'T5' }), false);
  assert.equal(faitAvancer({ action: 'affecter', transition: 'T2' }), true);
  for (const code of ['mettreEnAttente', 'contester', 'requalifier', 'transferer', 'escalader', 'leverEscalade', 'annuler']) {
    assert.equal(faitAvancer({ action: code, transition: null }), false, code);
  }
  assert.ok(Object.isFrozen(ACTIONS_QUI_FONT_AVANCER));
});

test('Refonte R10 (2.4) : mêmes actions qu\'avant, seul l\'ordre change', () => {
  for (const statut of ['NOUVEAU', 'AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'RESOLU', 'REOUVERT', 'CLOS', 'ANNULE']) {
    for (const role of Object.keys(UTILISATEURS)) {
      const actions = presenterActions(evaluerActions(ticket(statut), UTILISATEURS[role], { maintenant: MAINTENANT }));
      const { principales, autres } = repartirActions(actions);
      assert.deepEqual([...principales, ...autres].map((a) => a.action).sort(), actions.map((a) => a.action).sort(), `${statut}/${role}`);
      assert.ok(principales.every((a) => !a.complementaire), `${statut}/${role} : aucune complémentaire en bouton`);
      assert.ok(actions.filter((a) => a.sansChamp).every((a) => principales.includes(a)), `${statut}/${role} : actions sans champ en boutons`);
    }
  }
});

test('Refonte R10 (2.5) : le constat donne l\'instant en date-heure, jamais une heure seule', () => {
  const instant = '2026-12-11T06:39:00.000Z'; // 07:39 à Tunis
  assert.equal(texteConstat('Respecté', instant, EVENEMENTS_CONSTAT.priseEnCharge), `Respecté, pris en charge le ${formaterDateHeure(instant)}`);
  assert.equal(texteConstat('Respecté', instant, EVENEMENTS_CONSTAT.priseEnCharge), 'Respecté, pris en charge le 11/12/2026 07:39');
  assert.equal(texteConstat('Non respecté', instant, EVENEMENTS_CONSTAT.resolution), 'Non respecté, résolu le 11/12/2026 07:39');
});

test('Refonte R10 (2.2) : colonnes groupées, hauteurs en pourcentage de la borne, sans modifier l\'entrée', () => {
  const valeurs = Object.freeze([0, 2, 9, -1, Number.NaN, 12]);
  assert.deepEqual(hauteursColonnes(valeurs, 10), [0, 20, 90, 0, 0, 100]);
  assert.deepEqual(hauteursColonnes([1, 3], 0), [100, 100]); // borne nulle : traitée comme 1, plafonnée
  const axe = axeColonnes([{ valeurs: [1, 0, 1, 0, 2, 2, 9] }, { valeurs: [0, 1, 0, 1, 1, 0, 1] }]);
  assert.equal(axe.borne, 10);
  assert.deepEqual(axe.graduations, [0, 2, 4, 6, 8, 10]);
  assert.deepEqual(axeColonnes([{ valeurs: [0, 0] }]).borne, 5);
});

const WEBAPP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'main', 'webapp');
const sansCommentaires = (texte) => texte.replace(/\/\*[\s\S]*?\*\//g, '');

// Refonte 9 écrans, décision D-02 : l'ordre de R10 (2.2) est annulé à dessein
// (référence « Dashboard Technicien ») : compteurs, rangée de trois cartes
// (Performance SLA, Évolution des tickets, Tickets prioritaires), puis la liste
// en pleine largeur. Ce test vérifie le nouvel ordre ; les lignes compactes de
// R10 restent.
test('Refonte 9 écrans (D-02, remplace R10 2.2) : chez le technicien, compteurs, graphiques puis « À traiter en premier », dans le code comme à l\'écran', () => {
  const vue = readFileSync(path.join(WEBAPP, 'WEB-INF', 'vues', 'accueil.html'), 'utf8');
  const compteurs = vue.indexOf('<div class="bande-compteurs" data-roles="TECHNICIEN">');
  const liste = vue.indexOf('<div class="accueil-listes" data-roles="TECHNICIEN" data-liste-seule>');
  const graphiques = vue.indexOf('<div class="accueil-graphiques"');
  assert.ok(compteurs >= 0 && graphiques > compteurs && liste > graphiques, 'ordre du code : compteurs, graphiques, liste');
  assert.equal(vue.indexOf('<div class="accueil-graphiques"', graphiques + 1), -1, 'un seul bloc de graphiques');
  assert.match(vue.slice(liste), /data-liste="aTraiter"/);
  // Les listes des autres rôles précèdent le bloc de graphiques : chez eux aussi l'ordre affiché est celui du code.
  for (const role of ['DEMANDEUR', 'RESPONSABLE']) {
    const l = vue.indexOf(`<div class="accueil-listes" data-roles="${role}"`);
    assert.ok(l >= 0 && l < graphiques, role);
  }

  const css = sansCommentaires(readFileSync(path.join(WEBAPP, 'ressources', 'css', 'pages', 'accueil.css'), 'utf8'));
  // Aucun bloc n'est déplacé par la grille : ordre affiché = ordre du code.
  assert.doesNotMatch(css, /\.accueil-graphiques \{[^}]*grid-row/);
  assert.doesNotMatch(css, /\.accueil-listes[^{]*\{[^}]*grid-row/);
  assert.doesNotMatch(css, /\border:\s*-/);
  // Lignes compactes à partir de 1 024 px. Phase 7 (2.3) : étendues à toutes
  // les listes de l'accueil, une ligne par ticket ; le temps SLA reste insécable.
  const debut = css.search(/@media \(min-width: 1024px\) \{\s*\.liste-accueil-lignes > \.ligne-accueil \{/);
  assert.ok(debut >= 0, 'lignes compactes à partir de 1 024 px, toutes les listes de l\'accueil');
  assert.match(css.slice(debut), /\.liste-accueil-lignes \.ligne-accueil-temps \.temps-sla \{\s*display: inline-flex;\s*flex-wrap: nowrap;\s*\}/);
  // Chaque bloc garde sa boîte : sans boîte, l'audit (ACC-02, contraste) croirait les pastilles masquées.
  assert.doesNotMatch(css, /display:\s*contents/);
});

test('Refonte R10 (2.10) : adresse du profil coupée après « @ » seulement ; la liste garde ses coupures', () => {
  assert.deepEqual(segmentsApresArobase('tech.proximite1@helpdesk.example'), ['tech.proximite1@', 'helpdesk.example']);
  assert.deepEqual(segmentsApresArobase('sansarobase'), ['sansarobase']);
  assert.deepEqual(segmentsApresArobase(''), []);
  assert.deepEqual(segmentsApresArobase(null), []);
  assert.deepEqual(segmentsAdresseElectronique('tech.proximite1@helpdesk.example'), ['tech.', 'proximite1@', 'helpdesk.', 'example']);
});
