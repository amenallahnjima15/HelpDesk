// Jeu de démonstration (maquette/donnees/jeu-demonstration.js, 10.2, DF-20) :
// comptes, référentiels, 40 tickets répartis comme le tableau « Situation des
// tickets », chaque situation jugée par le domaine à l'instant du chargement.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { creerJeu, MOT_DE_PASSE_DEMO } from '../../main/webapp/ressources/js/maquette/donnees/jeu-demonstration.js';
import { etatResolution, etatPriseEnCharge, comparerInstants } from '../../main/webapp/ressources/js/domaine/sla.js';
import { delaiValidationEchu } from '../../main/webapp/ressources/js/domaine/cycle-de-vie.js';
import { anneeCivileTunis } from '../../main/webapp/ressources/js/domaine/reference.js';
import { validerMotDePasse } from '../../main/webapp/ressources/js/domaine/validation.js';
import { POLITIQUES_DEPART } from '../../main/webapp/ressources/js/domaine/sla.js';

const T0 = '2026-12-08T10:00:00.000Z';
const jeu = creerJeu(T0);

/** Tableau « Situation des tickets » du 10.2. */
const REPARTITION_10_2 = {
  'Nouveau, dans les délais': 4,
  'Nouveau, prise en charge en retard': 2,
  'Affecté': 3,
  'En cours, dans les délais': 5,
  'En cours, à risque': 3,
  'En cours, dépassé': 2,
  'En attente': 3,
  'Rouvert': 2,
  'Résolu, validation en cours': 3,
  'Résolu, validation échue': 1,
  'Clos, engagement respecté': 8,
  'Clos, engagement non respecté': 2,
  'Annulé': 2,
};

/** Situation d'un ticket, jugée par le domaine à l'instant donné (consigne de l'étape 5). */
function situation(t, maintenant, parametres) {
  switch (t.statut) {
    case 'NOUVEAU':
      return etatPriseEnCharge(t, maintenant) === 'DEPASSE' ? 'Nouveau, prise en charge en retard' : 'Nouveau, dans les délais';
    case 'AFFECTE':
      return 'Affecté';
    case 'EN_COURS':
      return { DANS_LES_DELAIS: 'En cours, dans les délais', A_RISQUE: 'En cours, à risque', DEPASSE: 'En cours, dépassé' }[etatResolution(t, maintenant)];
    case 'EN_ATTENTE':
      return 'En attente';
    case 'REOUVERT':
      return 'Rouvert';
    case 'RESOLU':
      return delaiValidationEchu(t, { maintenant, parametres }) ? 'Résolu, validation échue' : 'Résolu, validation en cours';
    case 'CLOS':
      return etatResolution(t, maintenant) === 'RESPECTE' ? 'Clos, engagement respecté' : 'Clos, engagement non respecté';
    default:
      return 'Annulé';
  }
}

const repartition = (j, maintenant) => {
  const r = {};
  for (const t of j.tickets) {
    const s = situation(t, maintenant, j.parametres);
    r[s] = (r[s] ?? 0) + 1;
  }
  return r;
};

test('10 comptes aux adresses du 10.2, avec leurs rôles et équipes', () => {
  assert.equal(jeu.utilisateurs.length, 10);
  const equipe = (id) => jeu.equipes.find((e) => e.id === id)?.nom ?? null;
  assert.deepEqual(
    jeu.utilisateurs.map((u) => [u.email, u.role, equipe(u.equipeId)]),
    [
      ['admin@helpdesk.example', 'ADMINISTRATEUR', null],
      ['responsable@helpdesk.example', 'RESPONSABLE', null],
      ['tech.proximite1@helpdesk.example', 'TECHNICIEN', 'Assistance de proximité'],
      ['tech.proximite2@helpdesk.example', 'TECHNICIEN', 'Assistance de proximité'],
      ['tech.reseau@helpdesk.example', 'TECHNICIEN', 'Réseau et systèmes'],
      ['tech.applications@helpdesk.example', 'TECHNICIEN', 'Applications métier'],
      ['demandeur1@helpdesk.example', 'DEMANDEUR', null],
      ['demandeur2@helpdesk.example', 'DEMANDEUR', null],
      ['demandeur3@helpdesk.example', 'DEMANDEUR', null],
      ['demandeur4@helpdesk.example', 'DEMANDEUR', null],
    ],
  );
  for (const u of jeu.utilisateurs) {
    assert.deepEqual(Object.keys(u), ['id', 'nom', 'prenom', 'email', 'motDePasse', 'role', 'equipeId', 'service', 'telephone', 'actif', 'dateCreation', 'derniereConnexion']);
    assert.equal(u.motDePasse, MOT_DE_PASSE_DEMO);
    assert.equal(u.actif, true);
  }
  assert.equal(validerMotDePasse(MOT_DE_PASSE_DEMO).valide, true); // RG-REF-02
});

test('3 équipes, 8 catégories avec type et équipe par défaut, 4 politiques de départ', () => {
  assert.deepEqual(jeu.equipes.map((e) => [e.nom, e.niveau, e.actif]), [
    ['Assistance de proximité', 1, true],
    ['Réseau et systèmes', 2, true],
    ['Applications métier', 2, true],
  ]);
  const equipe = (id) => jeu.equipes.find((e) => e.id === id).nom;
  assert.deepEqual(jeu.categories.map((c) => [c.nom, c.type, equipe(c.equipeDefautId)]), [
    ['Poste de travail', 'INCIDENT', 'Assistance de proximité'],
    ['Impression', 'INCIDENT', 'Assistance de proximité'],
    ['Réseau et Wi-Fi', 'INCIDENT', 'Réseau et systèmes'],
    ['Messagerie', 'INCIDENT', 'Applications métier'],
    ['Application métier', 'INCIDENT', 'Applications métier'],
    ['Compte et accès', 'DEMANDE', 'Assistance de proximité'],
    ['Installation de logiciel', 'DEMANDE', 'Assistance de proximité'],
    ['Matériel', 'DEMANDE', 'Assistance de proximité'],
  ]);
  assert.deepEqual(
    jeu.politiquesSla.map(({ priorite, delaiPriseEnChargeMin, delaiResolutionMin, seuilAlertePct }) => ({ priorite, delaiPriseEnChargeMin, delaiResolutionMin, seuilAlertePct })),
    Object.values(POLITIQUES_DEPART).map((p) => ({ ...p })),
  );
});

test('40 tickets répartis exactement comme le tableau du 10.2, jugés par le domaine au chargement', () => {
  assert.equal(jeu.tickets.length, 40);
  assert.deepEqual(repartition(jeu, T0), REPARTITION_10_2);
});

test('la répartition tient quel que soit l\'instant de chargement (dates relatives, E12)', () => {
  for (const instant of ['2027-01-16T08:00:00.000Z', '2026-12-31T23:30:00.000Z', '2027-03-01T14:17:43.512Z']) {
    assert.deepEqual(repartition(creerJeu(instant), instant), REPARTITION_10_2, instant);
  }
});

test('quatre priorités et deux types représentés', () => {
  assert.deepEqual([...new Set(jeu.tickets.map((t) => t.priorite))].sort(), ['BASSE', 'CRITIQUE', 'HAUTE', 'MOYENNE']);
  const types = new Set(jeu.tickets.map((t) => jeu.categories.find((c) => c.id === t.categorieId).type));
  assert.deepEqual([...types].sort(), ['DEMANDE', 'INCIDENT']);
});

test('un des deux tickets Rouvert est escaladé ; aucun autre ticket ne l\'est', () => {
  const rouverts = jeu.tickets.filter((t) => t.statut === 'REOUVERT');
  assert.equal(rouverts.length, 2);
  assert.equal(rouverts.filter((t) => t.escalade).length, 1);
  assert.equal(jeu.tickets.filter((t) => t.escalade).length, 1);
  const escalade = rouverts.find((t) => t.escalade);
  assert.equal(escalade.nbReouvertures, 2); // RG-CLO-06 : escalade automatique
});

test('historique : commence par CREATION, son dernier statutApres est le statut du ticket', () => {
  for (const t of jeu.tickets) {
    const lignes = jeu.historique.filter((h) => h.ticketId === t.id);
    assert.ok(lignes.length >= 1, t.reference);
    assert.equal(lignes[0].action, 'CREATION', t.reference);
    assert.equal(lignes[0].statutAvant, null);
    assert.equal(lignes.at(-1).statutApres, t.statut, t.reference);
    for (let i = 1; i < lignes.length; i += 1) assert.ok(comparerInstants(lignes[i - 1].dateAction, lignes[i].dateAction) <= 0, t.reference);
  }
});

test('RG-AFF-05 : technicien toujours présent sauf au statut Nouveau ; RG-AFF-09 : jamais son propre ticket', () => {
  for (const t of jeu.tickets) {
    if (t.statut === 'NOUVEAU') assert.equal(t.technicienId, null, t.reference);
    else if (t.statut !== 'ANNULE') assert.notEqual(t.technicienId, null, t.reference);
    assert.notEqual(t.technicienId, t.demandeurId, t.reference);
  }
});

test('RG-INT-05 : chaque résolution est précédée d\'au moins une intervention', () => {
  const resolutions = jeu.historique.filter((h) => h.action === 'RESOLUTION');
  assert.ok(resolutions.length >= 17);
  for (const r of resolutions) {
    const avant = jeu.interventions.filter((i) => i.ticketId === r.ticketId && comparerInstants(i.dateSaisie, r.dateAction) <= 0);
    assert.ok(avant.length >= 1, `ticket n° ${r.ticketId}`);
  }
  for (const t of jeu.tickets.filter((x) => ['RESOLU', 'CLOS'].includes(x.statut))) {
    assert.ok(jeu.interventions.some((i) => i.ticketId === t.id), t.reference);
  }
});

test('références TK-AAAA-000001 à 000040 dans l\'ordre de création, année de Tunis (RG-TIC-03, DF-17)', () => {
  const tries = [...jeu.tickets].sort((a, b) => a.id - b.id);
  assert.deepEqual(tries.map((t) => t.id), Array.from({ length: 40 }, (_, i) => i + 1));
  tries.forEach((t, i) => {
    assert.equal(t.reference, `TK-${anneeCivileTunis(t.dateCreation)}-${String(i + 1).padStart(6, '0')}`);
    if (i > 0) assert.ok(comparerInstants(tries[i - 1].dateCreation, t.dateCreation) < 0);
  });
  assert.equal(jeu.prochainNumero, 41);
  assert.equal(jeu.prochainId.ticket, 41);
  // Chargé à 0 h 30 le 1er janvier à Tunis : les tickets de la dernière demi-heure sont de 2027.
  const nouvelAn = creerJeu('2026-12-31T23:30:00.000Z');
  const annees = new Set(nouvelAn.tickets.map((t) => t.reference.slice(3, 7)));
  assert.deepEqual([...annees].sort(), ['2026', '2027']);
});

test('identifiants : commentaires, interventions et historique numérotés sans trou', () => {
  for (const [table, cle] of [['commentaires', 'commentaire'], ['interventions', 'intervention'], ['historique', 'historiqueTicket']]) {
    assert.deepEqual(jeu[table].map((x) => x.id), Array.from({ length: jeu[table].length }, (_, i) => i + 1), table);
    assert.equal(jeu.prochainId[cle], jeu[table].length + 1, table);
  }
});

test('déterministe : même instant, même jeu ; dates relatives au chargement', () => {
  assert.deepEqual(creerJeu(T0), jeu);
  const plusTard = creerJeu('2026-12-09T10:00:00.000Z');
  assert.equal(plusTard.tickets[0].dateCreation, '2026-11-19T10:00:00Z'); // 20 jours avant
  assert.equal(jeu.tickets[0].dateCreation, '2026-11-18T10:00:00Z');
  assert.equal(jeu.instantChargement, T0);
});
