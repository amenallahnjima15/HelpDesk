// Machine à états (cycle-de-vie.js) : les quinze transitions, les refus par
// statut, par rôle et par lien, les conditions, la version, l'historique.
// Les tickets de départ sont construits par de vraies actions et figés en
// profondeur : une fonction qui modifierait son entrée lèverait une erreur.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  TRANSITIONS,
  ACTIONS,
  ACTIONS_EVALUEES,
  ACTIONS_VERSIONNEES,
  appliquerAction,
  evaluerActions,
  delaiValidationEchu,
  etapesDuCycle,
  PARCOURS_NOMINAL,
} from '../../main/webapp/ressources/js/domaine/cycle-de-vie.js';
import { StatutTicket, ActionHistorique } from '../../main/webapp/ressources/js/domaine/enumerations.js';

const figer = (o) => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    for (const v of Object.values(o)) figer(v);
    Object.freeze(o);
  }
  return o;
};

/* ---------- Jeu d'essai ---------- */

const D1 = { id: 1, role: 'DEMANDEUR', prenom: 'Ines', nom: 'Mabrouk' };
const D2 = { id: 2, role: 'DEMANDEUR', prenom: 'Karim', nom: 'Jaziri' };
const T10 = { id: 10, role: 'TECHNICIEN', equipeId: 100, prenom: 'Sarra', nom: 'Ben Ali' };
const T11 = { id: 11, role: 'TECHNICIEN', equipeId: 100, prenom: 'Youssef', nom: 'Trabelsi' };
const T12 = { id: 12, role: 'TECHNICIEN', equipeId: 200, prenom: 'Meriem', nom: 'Gharbi' };
const R = { id: 20, role: 'RESPONSABLE', prenom: 'Hela', nom: 'Sassi' };
const A = { id: 30, role: 'ADMINISTRATEUR', prenom: 'Omar', nom: 'Khelifi' };
const INACTIF = { id: 13, role: 'TECHNICIEN', equipeId: 100, actif: false };
const UTILISATEURS = figer([D1, D2, T10, T11, T12, R, A, INACTIF]);

const EQUIPES = figer([
  { id: 100, nom: 'Assistance de proximité', actif: true },
  { id: 200, nom: 'Réseau et systèmes', actif: true },
  { id: 300, nom: 'Ancienne équipe', actif: false },
]);
const CATEGORIES = figer([
  { id: 1, nom: 'Poste de travail', type: 'INCIDENT', equipeDefautId: 100, actif: true },
  { id: 3, nom: 'Réseau et Wi-Fi', type: 'INCIDENT', equipeDefautId: 200, actif: true },
  { id: 9, nom: 'Catégorie retirée', type: 'DEMANDE', equipeDefautId: 100, actif: false },
]);
const INTERVENTIONS = figer([{ ticketId: 500, technicienId: 10, type: 'SUR_SITE', dateDebut: '2026-12-07T09:00:00Z', dureeMin: 30 }]);

const contexte = (maintenant, complements = {}) =>
  figer({
    maintenant,
    utilisateurs: UTILISATEURS,
    equipes: EQUIPES,
    categories: CATEGORIES,
    interventions: INTERVENTIONS,
    parametres: { delaiValidationJours: 7 },
    prochainNumero: 41,
    prochainId: 500,
    ...complements,
  });

/** Applique une action avec la version courante du ticket ; donnees peut la remplacer. */
const agir = (ticket, action, donnees, utilisateur, maintenant, complements) =>
  figer(appliquerAction(ticket, action, { versionAttendue: ticket?.version, ...donnees }, utilisateur, contexte(maintenant, complements)));

const reussir = (resultat) => {
  assert.equal(resultat.erreur, undefined, JSON.stringify(resultat.erreur));
  return resultat;
};
const refuser = (resultat, code, regle) => {
  assert.ok(resultat.erreur, `refus attendu (${code}), obtenu un succès`);
  assert.equal(resultat.erreur.code, code, resultat.erreur.message);
  if (regle) assert.equal(resultat.erreur.regle, regle, resultat.erreur.message);
  assert.equal(typeof resultat.erreur.message, 'string');
  return resultat.erreur;
};

/** Le changement de statut écrit en tête d'historique correspond à la transition attendue. */
const verifierTransition = (resultat, numero) => {
  const t = TRANSITIONS.find((x) => x.numero === numero);
  const [ligne] = resultat.historique;
  if (numero !== 'T1') assert.ok(t.de.includes(ligne.statutAvant), `${numero} part de ${ligne.statutAvant}`);
  assert.equal(ligne.statutApres, t.vers, `${numero} mène à ${t.vers}`);
  assert.equal(resultat.ticket.statut, t.vers);
};

const SAISIE = Object.freeze({
  titre: 'Poste bloqué au démarrage',
  description: 'Le poste affiche un écran noir depuis ce matin, sans message.',
  categorieId: 1,
  impact: 'MOYEN',
  urgence: 'ELEVEE', // priorité Haute (RG-PRI-03)
});
const MESSAGE_ATTENTE = 'Pouvez-vous redémarrer le poste et noter le message affiché ?';
const SOLUTION = 'Barrette mémoire remplacée ; le poste démarre normalement.';

const T0 = '2026-12-07T08:00:00Z';
const creation = reussir(agir(null, 'declarer', SAISIE, D1, T0));
const nouveau = creation.ticket;
const affecte = reussir(agir(nouveau, 'affecter', { technicienId: 10 }, R, '2026-12-07T08:10:00Z')).ticket;
const enCours = reussir(agir(affecte, 'prendreEnCharge', {}, T10, '2026-12-07T08:20:00Z')).ticket;
const enAttente = reussir(agir(enCours, 'mettreEnAttente', { motifAttente: 'INFORMATION_DEMANDEUR', message: MESSAGE_ATTENTE }, T10, '2026-12-07T10:00:00Z')).ticket;
const resolu = reussir(agir(enCours, 'resoudre', { solution: SOLUTION }, T10, '2026-12-07T12:00:00Z')).ticket;
const clos = reussir(agir(resolu, 'confirmer', { noteSatisfaction: 5 }, D1, '2026-12-07T13:00:00Z')).ticket;
const reouvert = reussir(agir(resolu, 'contester', { motif: 'Le poste s’éteint encore après une heure.' }, D1, '2026-12-08T09:00:00Z')).ticket;
const annule = reussir(agir(nouveau, 'annuler', { motifAnnulation: 'DOUBLON' }, R, '2026-12-07T08:30:00Z')).ticket;

const PAR_STATUT = { NOUVEAU: nouveau, AFFECTE: affecte, EN_COURS: enCours, EN_ATTENTE: enAttente, RESOLU: resolu, REOUVERT: reouvert, CLOS: clos, ANNULE: annule };
const APRES_VALIDATION = '2026-12-14T12:00:01Z'; // résolution + 7 jours + 1 s

/* ---------- Données du tableau 4.5 ---------- */

test('TRANSITIONS : les quinze du 4.5, de -> vers, figées', () => {
  const resume = TRANSITIONS.map((t) => `${t.numero} ${t.de.join('|') || '—'} -> ${t.vers}`);
  assert.deepEqual(resume, [
    'T1 — -> NOUVEAU',
    'T2 NOUVEAU -> AFFECTE',
    'T3 NOUVEAU -> EN_COURS',
    'T4 AFFECTE -> EN_COURS',
    'T5 AFFECTE|EN_COURS|REOUVERT -> AFFECTE',
    'T6 EN_COURS -> EN_ATTENTE',
    'T7 EN_ATTENTE -> EN_COURS',
    'T8 EN_COURS -> RESOLU',
    'T9 RESOLU -> CLOS',
    'T10 RESOLU -> CLOS',
    'T11 RESOLU -> REOUVERT',
    'T12 REOUVERT -> EN_COURS',
    'T13 NOUVEAU|AFFECTE|EN_COURS|REOUVERT -> NOUVEAU',
    'T14 NOUVEAU -> ANNULE',
    'T15 NOUVEAU|AFFECTE|EN_COURS|EN_ATTENTE|REOUVERT -> ANNULE',
  ]);
  assert.ok(Object.isFrozen(TRANSITIONS) && TRANSITIONS.every((t) => Object.isFrozen(t) && Object.isFrozen(t.de)));
  assert.deepEqual(TRANSITIONS.find((t) => t.numero === 'T7').acteurs, ['TECHNICIEN_AFFECTE', 'SYSTEME']);
  assert.deepEqual(TRANSITIONS.find((t) => t.numero === 'T10').acteurs, ['RESPONSABLE', 'MOTEUR_SURVEILLANCE']);
});

test('chaque action de transition part exactement des statuts de ses transitions', () => {
  for (const [code, def] of Object.entries(ACTIONS)) {
    if (def.transitions.length === 0 || code === 'declarer') continue;
    const de = new Set(def.transitions.flatMap((n) => TRANSITIONS.find((t) => t.numero === n).de));
    assert.deepEqual(new Set(def.statuts), de, code);
  }
  const couvertes = new Set(Object.values(ACTIONS).flatMap((a) => a.transitions));
  assert.equal(couvertes.size, 15, 'chaque transition est atteinte par une action');
});

/* ---------- Les quinze transitions acceptées ---------- */

test('T1 Déclarer : Nouveau, priorité calculée, équipe par défaut, délais figés, échéances', () => {
  verifierTransition(creation, 'T1');
  const t = creation.ticket;
  assert.equal(t.reference, 'TK-2026-000041');
  assert.equal(t.priorite, 'HAUTE');
  assert.equal(t.equipeId, 100);
  assert.equal(t.technicienId, null);
  assert.equal(t.demandeurId, 1);
  assert.deepEqual([t.delaiPriseEnChargeMin, t.delaiResolutionMin], [60, 480]);
  assert.deepEqual([t.echeancePriseEnCharge, t.echeanceResolution, t.dateAlerteResolution], ['2026-12-07T09:00:00Z', '2026-12-07T16:00:00Z', '2026-12-07T14:24:00Z']);
  assert.equal(t.version, 0);
  assert.deepEqual(creation.historique.map((l) => [l.action, l.auteurId, l.statutAvant, l.statutApres]), [['CREATION', 1, null, 'NOUVEAU']]);
});

test('T1 (TF-05) : service entier touché, travail arrêté -> Critique, échéances à 30 min et 4 h', () => {
  const r = reussir(agir(null, 'declarer', { ...SAISIE, impact: 'ELEVE', urgence: 'ELEVEE' }, D2, T0));
  assert.equal(r.ticket.priorite, 'CRITIQUE');
  assert.equal(r.ticket.echeancePriseEnCharge, '2026-12-07T08:30:00Z');
  assert.equal(r.ticket.echeanceResolution, '2026-12-07T12:00:00Z');
});

test('T1 la nuit du 31 décembre : année de la référence prise à Tunis (RG-TIC-03, DF-17)', () => {
  const r = reussir(agir(null, 'declarer', SAISIE, D1, '2026-12-31T23:30:00Z'));
  assert.equal(r.ticket.reference, 'TK-2027-000041');
  assert.equal(r.ticket.dateCreation, '2026-12-31T23:30:00Z', 'l\'instant stocké reste en UTC');
  assert.equal(reussir(agir(null, 'declarer', SAISIE, D1, '2026-12-31T22:59:59Z')).ticket.reference, 'TK-2026-000041');
});

test('T2 Affecter : technicien renseigné, ligne AFFECTATION (TF-08)', () => {
  const r = reussir(agir(nouveau, 'affecter', { technicienId: 10 }, R, '2026-12-07T08:10:00Z'));
  verifierTransition(r, 'T2');
  assert.equal(r.ticket.technicienId, 10);
  assert.equal(r.historique[0].action, 'AFFECTATION');
  assert.equal(r.ticket.version, 1);
});

test('T3 S\'attribuer : technicien = acteur, constat de prise en charge', () => {
  const r = reussir(agir(nouveau, 'sAttribuer', {}, T11, '2026-12-07T08:45:00Z'));
  verifierTransition(r, 'T3');
  assert.equal(r.ticket.technicienId, 11);
  assert.deepEqual([r.ticket.datePriseEnCharge, r.ticket.dureePriseEnChargeMin, r.ticket.priseEnChargeDansDelai], ['2026-12-07T08:45:00Z', 45, true]);
  assert.equal(r.historique[0].action, 'PRISE_EN_CHARGE');
});

test('T4 Prendre en charge : constat de prise en charge (TF-09)', () => {
  const r = reussir(agir(affecte, 'prendreEnCharge', {}, T10, '2026-12-07T08:20:00Z'));
  verifierTransition(r, 'T4');
  assert.equal(r.ticket.priseEnChargeDansDelai, true);
  assert.equal(r.ticket.dureePriseEnChargeMin, 20);
});

test('T5 Réaffecter : nouveau technicien ; équipe alignée sur la sienne (RG-AFF-02)', () => {
  const r = reussir(agir(enCours, 'affecter', { technicienId: 11 }, R, '2026-12-07T09:30:00Z'));
  verifierTransition(r, 'T5');
  assert.equal(r.historique[0].action, 'REAFFECTATION');
  assert.equal(r.ticket.datePriseEnCharge, enCours.datePriseEnCharge, 'constat de prise en charge inchangé (RG-VIO-01)');
  const autre = reussir(agir(reouvert, 'affecter', { technicienId: 12 }, R, '2026-12-08T09:30:00Z'));
  verifierTransition(autre, 'T5');
  assert.equal(autre.ticket.equipeId, 200);
});

test('T6 Mettre en attente : début de suspension, message public au demandeur', () => {
  const r = reussir(agir(enCours, 'mettreEnAttente', { motifAttente: 'INTERVENTION_TIERS', message: MESSAGE_ATTENTE }, T10, '2026-12-07T10:00:00Z'));
  verifierTransition(r, 'T6');
  assert.equal(r.ticket.debutSuspension, '2026-12-07T10:00:00Z');
  assert.equal(r.ticket.motifAttente, 'INTERVENTION_TIERS');
  assert.deepEqual(r.commentaires.map((c) => [c.auteurId, c.interne, c.contenu]), [[10, false, MESSAGE_ATTENTE]]);
});

test('T7 Reprendre : fin de suspension, échéances reculées (exemple du 4.8)', () => {
  const r = reussir(agir(enAttente, 'prendreEnCharge', {}, T10, '2026-12-07T12:30:00Z'));
  verifierTransition(r, 'T7');
  assert.equal(r.historique[0].action, 'REPRISE');
  assert.equal(r.ticket.suspensionCumuleeMin, 150);
  assert.equal(r.ticket.echeanceResolution, '2026-12-07T18:30:00Z');
  assert.equal(r.ticket.dateAlerteResolution, '2026-12-07T16:54:00Z');
  assert.equal(r.ticket.debutSuspension, null);
});

test('T8 Résoudre : constat, solution publiée en commentaire public (RG-COM-05, TF-14)', () => {
  const r = reussir(agir(enCours, 'resoudre', { solution: SOLUTION }, T10, '2026-12-07T12:00:00Z'));
  verifierTransition(r, 'T8');
  assert.deepEqual([r.ticket.dateResolution, r.ticket.dureeResolutionMin, r.ticket.resolutionDansDelai], ['2026-12-07T12:00:00Z', 240, true]);
  assert.equal(r.ticket.solution, SOLUTION);
  assert.equal(r.ticket.motifDepassement, null);
  assert.deepEqual(r.commentaires.map((c) => [c.auteurId, c.interne, c.contenu]), [[10, false, SOLUTION]]);
});

test('T9 Confirmer : date de clôture, note facultative (TF-16)', () => {
  const r = reussir(agir(resolu, 'confirmer', { noteSatisfaction: '4' }, D1, '2026-12-08T10:00:00Z'));
  verifierTransition(r, 'T9');
  assert.equal(r.ticket.dateCloture, '2026-12-08T10:00:00Z');
  assert.equal(r.ticket.noteSatisfaction, 4);
  assert.equal(reussir(agir(resolu, 'confirmer', {}, D1, '2026-12-08T10:00:00Z')).ticket.noteSatisfaction, null);
});

test('T10 Clôturer d\'office : responsable, ou moteur (auteur null) après le délai de validation (TF-18)', () => {
  const r = reussir(agir(resolu, 'cloturerOffice', {}, R, APRES_VALIDATION));
  verifierTransition(r, 'T10');
  assert.deepEqual([r.historique[0].action, r.historique[0].auteurId], ['CLOTURE_OFFICE', 20]);
  const auto = reussir(agir(resolu, 'cloturerOffice', {}, null, APRES_VALIDATION));
  verifierTransition(auto, 'T10');
  assert.deepEqual([auto.historique[0].action, auto.historique[0].auteurId], ['CLOTURE_AUTOMATIQUE', null]);
});

test('T11 Contester : Rouvert chez le même technicien, une réouverture, motif publié (TF-17)', () => {
  const motif = 'Le poste s’éteint encore après une heure.';
  const r = reussir(agir(resolu, 'contester', { motif }, D1, '2026-12-08T09:00:00Z'));
  verifierTransition(r, 'T11');
  assert.equal(r.ticket.technicienId, 10);
  assert.equal(r.ticket.nbReouvertures, 1);
  assert.equal(r.ticket.escalade, false);
  assert.deepEqual(r.commentaires.map((c) => [c.auteurId, c.interne, c.contenu]), [[1, false, motif]]);
  // RG-CLO-05 : 21 h depuis la résolution ajoutées aux suspensions ; résolution réinitialisée.
  assert.equal(r.ticket.suspensionCumuleeMin, 1260);
  assert.equal(r.ticket.echeanceResolution, '2026-12-08T13:00:00Z');
  assert.deepEqual([r.ticket.solution, r.ticket.dateResolution, r.ticket.resolutionDansDelai], [null, null, null]);
});

test('T12 Reprendre un ticket Rouvert', () => {
  const r = reussir(agir(reouvert, 'prendreEnCharge', {}, T10, '2026-12-08T09:10:00Z'));
  verifierTransition(r, 'T12');
  assert.equal(r.historique[0].action, 'REPRISE');
});

test('T13 Transférer : équipe cible, technicien retiré, engagements inchangés (TF-34)', () => {
  const r = reussir(agir(enCours, 'transferer', { equipeId: 200, motif: 'Panne du commutateur de l’étage.' }, T10, '2026-12-07T09:00:00Z'));
  verifierTransition(r, 'T13');
  assert.deepEqual([r.ticket.equipeId, r.ticket.technicienId], [200, null]);
  assert.equal(r.ticket.echeanceResolution, enCours.echeanceResolution);
  assert.equal(r.ticket.echeancePriseEnCharge, enCours.echeancePriseEnCharge);
  assert.equal(r.historique[0].action, 'TRANSFERT');
  // Le responsable seul transfère un ticket Nouveau.
  verifierTransition(reussir(agir(nouveau, 'transferer', { equipeId: 200, motif: 'Relève du réseau, pas du poste.' }, R, '2026-12-07T08:05:00Z')), 'T13');
});

test('T14 Retirer : motif « Retrait par le demandeur »', () => {
  const r = reussir(agir(nouveau, 'annuler', { precision: 'Le poste a redémarré seul.' }, D1, '2026-12-07T08:05:00Z'));
  verifierTransition(r, 'T14');
  assert.equal(r.ticket.motifAnnulation, 'RETRAIT_DEMANDEUR');
  assert.equal(r.ticket.dateCloture, '2026-12-07T08:05:00Z');
  assert.match(r.historique[0].detail, /Retrait par le demandeur\. Précision : Le poste a redémarré seul\./);
});

test('T15 Annuler : motif, suspension soldée', () => {
  const r = reussir(agir(enAttente, 'annuler', { motifAnnulation: 'HORS_PERIMETRE' }, R, '2026-12-07T11:00:00Z'));
  verifierTransition(r, 'T15');
  assert.equal(r.ticket.motifAnnulation, 'HORS_PERIMETRE');
  assert.deepEqual([r.ticket.debutSuspension, r.ticket.suspensionCumuleeMin], [null, 60]);
});

/* ---------- Refus ---------- */

test('pour chaque statut, les transitions qui n\'en partent pas sont refusées (STATUT_INCOMPATIBLE)', () => {
  const actionsDeTransition = Object.keys(ACTIONS).filter((c) => ACTIONS[c].transitions.length > 0 && c !== 'declarer');
  let refus = 0;
  for (const [statut, ticket] of Object.entries(PAR_STATUT)) {
    assert.equal(ticket.statut, statut);
    for (const code of actionsDeTransition) {
      if (ACTIONS[code].statuts.includes(statut)) continue;
      // Le statut est contrôlé en premier : le refus ne dépend pas de l'acteur.
      for (const u of [R, T10, D1]) {
        refuser(agir(ticket, code, {}, u, '2026-12-20T09:00:00Z'), 'STATUT_INCOMPATIBLE');
        refus += 1;
      }
    }
  }
  assert.ok(refus >= 100, `${refus} refus vérifiés`);
});

test('statuts finals : aucune action ni aucun commentaire (RG-STA-03, TF-16)', () => {
  for (const ticket of [clos, annule]) {
    for (const code of ACTIONS_EVALUEES) {
      refuser(agir(ticket, code, { contenu: 'Encore un mot.' }, R, '2026-12-20T09:00:00Z'), 'STATUT_INCOMPATIBLE', 'RG-STA-03');
    }
    assert.ok(evaluerActions(ticket, R, contexte('2026-12-20T09:00:00Z')).every((a) => !a.permise));
    assert.ok(evaluerActions(ticket, D1, contexte('2026-12-20T09:00:00Z')).every((a) => !a.permise));
  }
});

test('transition interdite envoyée à la main : résoudre un ticket Affecté (TF-19)', () => {
  const e = refuser(agir(affecte, 'resoudre', { solution: SOLUTION }, T10, '2026-12-07T09:00:00Z'), 'STATUT_INCOMPATIBLE', 'RG-STA-01');
  assert.match(e.message, /Affecté/);
});

test('acteur non autorisé : rôle (ROLE_NON_AUTORISE) puis lien (LIEN_ABSENT)', () => {
  const m = '2026-12-07T09:00:00Z';
  refuser(agir(nouveau, 'affecter', { technicienId: 10 }, D1, m), 'ROLE_NON_AUTORISE');
  refuser(agir(nouveau, 'affecter', { technicienId: 10 }, T10, m), 'ROLE_NON_AUTORISE');
  refuser(agir(enCours, 'escalader', { motif: 'Besoin d’un arbitrage.' }, R, m), 'ROLE_NON_AUTORISE', 'RG-ESC-02');
  refuser(agir(enCours, 'requalifier', { urgence: 'FAIBLE', motif: 'Contournement trouvé.' }, A, m), 'ROLE_NON_AUTORISE');
  refuser(agir(nouveau, 'transferer', { equipeId: 200, motif: 'Relève du réseau.' }, T10, m), 'ROLE_NON_AUTORISE', 'T13');
  refuser(agir(enCours, 'leverEscalade', { decision: 'Rien à arbitrer.' }, T10, m), 'ROLE_NON_AUTORISE');
  refuser(agir(resolu, 'cloturerOffice', {}, T10, APRES_VALIDATION), 'ROLE_NON_AUTORISE');
  refuser(agir(enAttente, 'prendreEnCharge', {}, null, m), 'ROLE_NON_AUTORISE', undefined); // le système ne reprend que par le commentaire
  // TF-20 : technicien non affecté qui met en attente le ticket d'un collègue.
  refuser(agir(enCours, 'mettreEnAttente', { motifAttente: 'INTERVENTION_TIERS', message: MESSAGE_ATTENTE }, T11, m), 'LIEN_ABSENT');
  refuser(agir(nouveau, 'sAttribuer', {}, T12, m), 'LIEN_ABSENT', 'RG-AFF-04');
  refuser(agir(resolu, 'confirmer', {}, D2, '2026-12-08T09:00:00Z'), 'LIEN_ABSENT', 'RG-CLO-01');
  refuser(agir(resolu, 'confirmer', {}, R, '2026-12-08T09:00:00Z'), 'LIEN_ABSENT', 'RG-CLO-01');
  refuser(agir(nouveau, 'annuler', {}, D2, m), 'LIEN_ABSENT');
  refuser(agir(enCours, 'annuler', {}, D1, m), 'STATUT_INCOMPATIBLE', 'T14');
});

test('technicien demandeur de son propre ticket : ni attribution, ni affectation (RG-AFF-09)', () => {
  const sien = reussir(agir(null, 'declarer', SAISIE, T10, T0)).ticket;
  assert.equal(sien.equipeId, 100, 'le ticket arrive dans la file de son équipe');
  refuser(agir(sien, 'sAttribuer', {}, T10, '2026-12-07T08:05:00Z'), 'CONDITION_NON_REMPLIE', 'RG-AFF-09');
  refuser(agir(sien, 'affecter', { technicienId: 10 }, R, '2026-12-07T08:05:00Z'), 'CONDITION_NON_REMPLIE', 'RG-AFF-09');
  reussir(agir(sien, 'sAttribuer', {}, T11, '2026-12-07T08:05:00Z'));
  // Il reste le demandeur : il confirme sa propre demande (T9).
  const evaluation = evaluerActions(sien, T10, contexte('2026-12-07T08:05:00Z'));
  assert.equal(evaluation.find((a) => a.action === 'sAttribuer').raison.regle, 'RG-AFF-09');
});

test('conflit de version : refus et rien n\'est modifié (RG-TIC-08, TF-10)', () => {
  const avant = JSON.stringify(nouveau);
  const e = refuser(agir(nouveau, 'sAttribuer', { versionAttendue: nouveau.version + 1 }, T11, '2026-12-07T08:30:00Z'), 'CONFLIT_VERSION', 'RG-TIC-08');
  assert.match(e.message, /Rechargez/);
  assert.equal(JSON.stringify(nouveau), avant);
  // Deux techniciens s'attribuent le même ticket : le second part de la version 0, périmée.
  const premier = reussir(agir(nouveau, 'sAttribuer', {}, T10, '2026-12-07T08:30:00Z'));
  refuser(agir(premier.ticket, 'sAttribuer', { versionAttendue: 0 }, T11, '2026-12-07T08:30:05Z'), 'CONFLIT_VERSION');
});

/* ---------- Version (décision DF-18, comportement de @Version JPA) ---------- */

/** Appel sans versionAttendue ajoutée d'office. */
const brut = (ticket, action, donnees, utilisateur, maintenant) =>
  figer(appliquerAction(ticket, action, donnees, utilisateur, contexte(maintenant)));

test('ACTIONS_VERSIONNEES : les 15 transitions, requalifier, escalader, lever l\'escalade (DF-18)', () => {
  assert.deepEqual([...ACTIONS_VERSIONNEES].sort(), [
    'affecter', 'annuler', 'cloturerOffice', 'confirmer', 'contester', 'escalader', 'leverEscalade',
    'mettreEnAttente', 'prendreEnCharge', 'requalifier', 'resoudre', 'sAttribuer', 'transferer',
  ]);
  const transitions = new Set(ACTIONS_VERSIONNEES.flatMap((c) => ACTIONS[c].transitions));
  assert.equal(transitions.size + 1, 15, 'T2 à T15 ; T1 crée la version 0');
  for (const c of ['commenter', 'noterEnInterne', 'enregistrerIntervention', 'declarer']) assert.ok(!ACTIONS_VERSIONNEES.includes(c), c);
});

test('transition sans versionAttendue -> VERSION_ABSENTE ; version périmée -> CONFLIT_VERSION (DF-18, RG-TIC-08)', () => {
  const m = '2026-12-07T09:00:00Z';
  for (const versionAttendue of [undefined, null]) {
    const e = refuser(brut(affecte, 'prendreEnCharge', { versionAttendue }, T10, m), 'VERSION_ABSENTE', 'DF-18');
    assert.doesNotMatch(e.message, /Rechargez/, 'erreur de programmation, pas un conflit');
  }
  refuser(brut(affecte, 'prendreEnCharge', {}, T10, m), 'VERSION_ABSENTE');
  refuser(brut(enCours, 'escalader', { motif: 'Pièce à commander.' }, T10, m), 'VERSION_ABSENTE');
  refuser(brut(affecte, 'prendreEnCharge', { versionAttendue: affecte.version - 1 }, T10, m), 'CONFLIT_VERSION', 'RG-TIC-08');
  refuser(brut(enCours, 'requalifier', { versionAttendue: enCours.version + 1, urgence: 'FAIBLE', motif: 'Contournement trouvé.' }, T10, m), 'CONFLIT_VERSION');
  // La déclaration n'a pas de version à fournir.
  assert.equal(reussir(brut(null, 'declarer', SAISIE, D1, T0)).ticket.version, 0);
});

test('deux commentaires successifs sans versionAttendue : acceptés, version inchangée (DF-18)', () => {
  for (const ticket of [nouveau, affecte, enCours, enAttente, resolu, reouvert]) {
    const premier = reussir(brut(ticket, 'commenter', { contenu: 'Premier message.' }, R, '2026-12-08T09:00:00Z'));
    const note = reussir(brut(premier.ticket, 'noterEnInterne', { contenu: 'Note du support.' }, R, '2026-12-08T09:01:00Z'));
    assert.equal(premier.ticket.version, ticket.version, ticket.statut);
    assert.equal(note.ticket.version, ticket.version, ticket.statut);
    assert.deepEqual(premier.historique, []);
    // Une version ancienne envoyée par la page n'y change rien.
    reussir(brut(ticket, 'commenter', { contenu: 'Avec une vieille version.', versionAttendue: -1 }, R, '2026-12-08T09:02:00Z'));
  }
});

test('En cours : intervention enregistrée sans versionAttendue, version inchangée (DF-18)', () => {
  const saisie = { type: 'A_DISTANCE', dateDebut: '2026-12-07T08:30:00Z', dureeMin: 15, compteRendu: 'Prise en main à distance.' };
  const r = reussir(brut(enCours, 'enregistrerIntervention', saisie, T10, '2026-12-07T09:30:00Z'));
  assert.equal(r.ticket.version, enCours.version);
  assert.equal(r.ticket.statut, 'EN_COURS');
  assert.equal(r.interventions.length, 1);
});

test('En attente (information du demandeur) : réponse du demandeur -> T7 par le système, version + 1 ; technicien -> inchangée (RG-COM-04, DF-18)', () => {
  const reponse = reussir(brut(enAttente, 'commenter', { contenu: 'Voici le message affiché.' }, D1, '2026-12-07T11:30:00Z'));
  assert.equal(reponse.ticket.statut, 'EN_COURS');
  assert.equal(reponse.ticket.version, enAttente.version + 1);
  assert.deepEqual(reponse.historique.map((l) => [l.action, l.auteurId]), [['REPRISE', null]]);
  const technicien = reussir(brut(enAttente, 'commenter', { contenu: 'Relance envoyée.' }, T10, '2026-12-07T11:30:00Z'));
  assert.deepEqual([technicien.ticket.statut, technicien.ticket.version], ['EN_ATTENTE', enAttente.version]);
});

test('deuxième réouverture : une seule escalade automatique (RG-CLO-06, RG-ESC-03, RG-ESC-04, TF-36)', () => {
  const cycle = (ticket, debut, technicien = T10) => {
    const repris = reussir(agir(ticket, 'prendreEnCharge', {}, technicien, debut)).ticket;
    return reussir(agir(repris, 'resoudre', { solution: SOLUTION }, technicien, debut.replace(':10:', ':30:'))).ticket;
  };
  const lignes = [];
  const r2 = reussir(agir(cycle(reouvert, '2026-12-08T09:10:00Z'), 'contester', { motif: 'Toujours le même problème.' }, D1, '2026-12-08T11:00:00Z'));
  lignes.push(...r2.historique);
  assert.equal(r2.ticket.nbReouvertures, 2);
  assert.equal(r2.ticket.escalade, true);
  assert.deepEqual(r2.historique.map((l) => [l.action, l.auteurId, l.statutAvant, l.statutApres]), [
    ['REOUVERTURE', 1, 'RESOLU', 'REOUVERT'],
    ['ESCALADE', null, 'REOUVERT', 'REOUVERT'],
  ]);
  const r3 = reussir(agir(cycle(r2.ticket, '2026-12-08T11:10:00Z'), 'contester', { motif: 'Le problème est revenu.' }, D1, '2026-12-08T12:00:00Z'));
  lignes.push(...r3.historique);
  assert.equal(r3.ticket.nbReouvertures, 3);
  assert.equal(lignes.filter((l) => l.action === 'ESCALADE').length, 1);
  // Escalade levée avant la troisième : la troisième n'escalade pas (seule la deuxième le fait).
  const repris = reussir(agir(r2.ticket, 'prendreEnCharge', {}, T10, '2026-12-08T11:10:00Z')).ticket;
  const leve = reussir(agir(repris, 'leverEscalade', { decision: 'Remplacement du poste validé.' }, R, '2026-12-08T11:15:00Z')).ticket;
  const resoluBis = reussir(agir(leve, 'resoudre', { solution: SOLUTION }, T10, '2026-12-08T11:30:00Z')).ticket;
  const troisieme = reussir(agir(resoluBis, 'contester', { motif: 'Encore une coupure ce soir.' }, D1, '2026-12-08T12:00:00Z'));
  assert.equal(troisieme.ticket.escalade, false);
});

/* ---------- Interactions état par état ---------- */

test('En attente : réaffectation refusée tant que le ticket n\'est pas repris (RG-AFF-03)', () => {
  refuser(agir(enAttente, 'affecter', { technicienId: 11 }, R, '2026-12-07T11:00:00Z'), 'STATUT_INCOMPATIBLE', 'RG-AFF-03');
});

test('En attente : la réponse publique du demandeur reprend le ticket, par le système (RG-COM-04, T7)', () => {
  const r = reussir(agir(enAttente, 'commenter', { contenu: 'Le message indique « disque introuvable ».' }, D1, '2026-12-07T11:30:00Z'));
  assert.equal(r.ticket.statut, 'EN_COURS');
  assert.equal(r.ticket.suspensionCumuleeMin, 90);
  assert.deepEqual(r.historique.map((l) => [l.action, l.auteurId, l.statutAvant, l.statutApres]), [['REPRISE', null, 'EN_ATTENTE', 'EN_COURS']]);
  assert.deepEqual(r.commentaires.map((c) => [c.auteurId, c.interne]), [[1, false]]);
  assert.equal(r.ticket.version, enAttente.version + 1);
  // Attente d'un tiers, ou commentaire du technicien : pas de reprise.
  const tiers = reussir(agir(enCours, 'mettreEnAttente', { motifAttente: 'INTERVENTION_TIERS', message: MESSAGE_ATTENTE }, T10, '2026-12-07T10:00:00Z')).ticket;
  assert.equal(reussir(agir(tiers, 'commenter', { contenu: 'Merci.' }, D1, '2026-12-07T10:30:00Z')).ticket.statut, 'EN_ATTENTE');
  assert.equal(reussir(agir(enAttente, 'commenter', { contenu: 'Relance envoyée.' }, T10, '2026-12-07T10:30:00Z')).ticket.statut, 'EN_ATTENTE');
});

test('commentaires et notes internes : contenu 1 à 4 000, notes réservées au support (RG-COM-01, 02)', () => {
  const note = reussir(agir(enCours, 'noterEnInterne', { contenu: 'Vérifier la garantie du poste.' }, T11, '2026-12-07T09:00:00Z'));
  assert.deepEqual(note.commentaires.map((c) => [c.auteurId, c.interne]), [[11, true]]);
  assert.deepEqual(note.historique, []);
  refuser(agir(enCours, 'noterEnInterne', { contenu: 'Une note.' }, D1, '2026-12-07T09:00:00Z'), 'ROLE_NON_AUTORISE', 'RG-COM-02');
  refuser(agir(enCours, 'commenter', { contenu: '   ' }, D1, '2026-12-07T09:00:00Z'), 'CONDITION_NON_REMPLIE', 'RG-COM-01');
  refuser(agir(enCours, 'commenter', { contenu: 'Bonjour' }, D2, '2026-12-07T09:00:00Z'), 'LIEN_ABSENT');
});

const AVANT_VALIDATION = '2026-12-14T12:00:00Z'; // limite exacte : pas encore échu (strictement après)
const MOTIF_CONTESTATION = 'Le problème est revenu.';

test('Résolu : confirmer avant le délai de validation -> acceptée (T9, RG-CLO-03)', () => {
  assert.equal(delaiValidationEchu(resolu, contexte(AVANT_VALIDATION)), false);
  verifierTransition(reussir(agir(resolu, 'confirmer', {}, D1, AVANT_VALIDATION)), 'T9');
});

test('Résolu : confirmer après le délai de validation -> acceptée (T9 sans condition au 4.5)', () => {
  assert.equal(delaiValidationEchu(resolu, contexte(APRES_VALIDATION)), true);
  const r = reussir(agir(resolu, 'confirmer', { noteSatisfaction: 3 }, D1, APRES_VALIDATION));
  verifierTransition(r, 'T9');
  assert.deepEqual([r.ticket.dateCloture, r.historique[0].action], [APRES_VALIDATION, 'CONFIRMATION']);
  assert.ok(evaluerActions(resolu, D1, contexte(APRES_VALIDATION)).find((a) => a.action === 'confirmer').permise);
});

test('Résolu : contester avant le délai de validation -> acceptée (T11, RG-CLO-04)', () => {
  verifierTransition(reussir(agir(resolu, 'contester', { motif: MOTIF_CONTESTATION }, D1, AVANT_VALIDATION)), 'T11');
});

test('Résolu : contester après le délai de validation -> CONDITION_NON_REMPLIE (RG-CLO-04, RG-CLO-07)', () => {
  refuser(agir(resolu, 'contester', { motif: MOTIF_CONTESTATION }, D1, APRES_VALIDATION), 'CONDITION_NON_REMPLIE', 'RG-CLO-04');
});

test('Résolu : clôturer d\'office avant le délai de validation -> refusée (T10, RG-CLO-07)', () => {
  refuser(agir(resolu, 'cloturerOffice', {}, R, AVANT_VALIDATION), 'CONDITION_NON_REMPLIE', 'RG-CLO-07');
  refuser(agir(resolu, 'cloturerOffice', {}, null, AVANT_VALIDATION), 'CONDITION_NON_REMPLIE', 'RG-CLO-07');
});

test('Résolu : clôturer d\'office après le délai de validation -> acceptée (T10, RG-CLO-02 paramétrable)', () => {
  verifierTransition(reussir(agir(resolu, 'cloturerOffice', {}, R, APRES_VALIDATION)), 'T10');
  // Paramètre de l'application : délai de validation porté à 3 jours.
  reussir(agir(resolu, 'cloturerOffice', {}, R, '2026-12-10T12:00:01Z', { parametres: { delaiValidationJours: 3 } }));
});

test('Résolu : un ticket Résolu ne s\'annule pas (RG-CLO-09)', () => {
  refuser(agir(resolu, 'annuler', { motifAnnulation: 'DOUBLON' }, R, '2026-12-08T09:00:00Z'), 'STATUT_INCOMPATIBLE', 'RG-CLO-09');
});

test('escalade : jamais deux fois tant qu\'elle n\'est pas levée ; levée par la clôture et l\'annulation (RG-ESC-04 à 06)', () => {
  const m = '2026-12-07T09:00:00Z';
  const escalade = reussir(agir(enCours, 'escalader', { motif: 'Pièce à commander, budget à valider.' }, T10, m));
  assert.deepEqual([escalade.ticket.escalade, escalade.ticket.statut, escalade.historique[0].action], [true, 'EN_COURS', 'ESCALADE']);
  refuser(agir(escalade.ticket, 'escalader', { motif: 'Toujours bloqué, relance.' }, T10, m), 'CONDITION_NON_REMPLIE', 'RG-ESC-04');
  refuser(agir(enCours, 'leverEscalade', { decision: 'Rien à décider.' }, R, m), 'CONDITION_NON_REMPLIE', 'RG-ESC-05');
  const leve = reussir(agir(escalade.ticket, 'leverEscalade', { decision: 'Commande de la pièce validée.' }, R, m));
  assert.equal(leve.ticket.escalade, false);
  // Clôture : levée automatique, tracée.
  const resoluEscalade = reussir(agir(escalade.ticket, 'resoudre', { solution: SOLUTION }, T10, '2026-12-07T12:00:00Z')).ticket;
  assert.equal(resoluEscalade.escalade, true, 'la résolution ne lève pas l\'escalade');
  const cloture = reussir(agir(resoluEscalade, 'confirmer', {}, D1, '2026-12-07T13:00:00Z'));
  assert.equal(cloture.ticket.escalade, false);
  assert.deepEqual(cloture.historique.map((l) => l.action), ['CONFIRMATION', 'LEVEE_ESCALADE']);
  // Annulation : levée automatique.
  const annulation = reussir(agir(escalade.ticket, 'annuler', { motifAnnulation: 'ERREUR_SAISIE' }, R, m));
  assert.equal(annulation.ticket.escalade, false);
});

test('Résoudre : intervention exigée, motif si hors délai, solution de 20 caractères (RG-INT-05, RG-VIO-03, TF-13)', () => {
  const e = refuser(agir(enCours, 'resoudre', { solution: SOLUTION }, T10, '2026-12-07T12:00:00Z', { interventions: [] }), 'CONDITION_NON_REMPLIE', 'RG-INT-05');
  assert.match(e.message, /intervention/);
  refuser(agir(enCours, 'resoudre', { solution: 'Réparé.' }, T10, '2026-12-07T12:00:00Z'), 'CONDITION_NON_REMPLIE', 'PG-06');
  const hors = refuser(agir(enCours, 'resoudre', { solution: SOLUTION }, T10, '2026-12-07T16:30:00Z'), 'CONDITION_NON_REMPLIE', 'RG-VIO-03');
  assert.ok('motifDepassement' in hors.champs);
  const r = reussir(agir(enCours, 'resoudre', { solution: SOLUTION, motifDepassement: 'Pièce livrée en fin de journée.' }, T10, '2026-12-07T16:30:00Z'));
  assert.deepEqual([r.ticket.resolutionDansDelai, r.ticket.motifDepassement], [false, 'Pièce livrée en fin de journée.']);
});

test('Mettre en attente sans message : refus (RG-STA-05, TF-12)', () => {
  const e = refuser(agir(enCours, 'mettreEnAttente', { motifAttente: 'INFORMATION_DEMANDEUR' }, T10, '2026-12-07T10:00:00Z'), 'CONDITION_NON_REMPLIE', 'RG-STA-05');
  assert.ok('message' in e.champs);
});

test('Transférer : équipe cible active et différente, motif (T13, RG-ESC-01)', () => {
  const m = '2026-12-07T09:00:00Z';
  refuser(agir(enCours, 'transferer', { equipeId: 100, motif: 'Même équipe, par erreur.' }, T10, m), 'CONDITION_NON_REMPLIE', 'T13');
  refuser(agir(enCours, 'transferer', { equipeId: 300, motif: 'Équipe désactivée.' }, T10, m), 'CONDITION_NON_REMPLIE', 'T13');
  refuser(agir(enCours, 'transferer', { equipeId: 200, motif: 'Court' }, T10, m), 'CONDITION_NON_REMPLIE', 'RG-ESC-01');
});

test('Affecter : seul un technicien actif, différent de l\'actuel (RG-AFF-02, T5)', () => {
  const m = '2026-12-07T09:00:00Z';
  refuser(agir(nouveau, 'affecter', { technicienId: 13 }, R, m), 'CONDITION_NON_REMPLIE', 'RG-AFF-02');
  refuser(agir(nouveau, 'affecter', { technicienId: 20 }, R, m), 'CONDITION_NON_REMPLIE', 'RG-AFF-02');
  refuser(agir(enCours, 'affecter', { technicienId: 10 }, R, m), 'CONDITION_NON_REMPLIE', 'T5');
});

test('Requalifier : priorité et échéances recalculées depuis la création (RG-PRI-05 à 07, TF-33)', () => {
  const r = reussir(agir(enCours, 'requalifier', { urgence: 'FAIBLE', motif: 'Un contournement permet de travailler.' }, T10, '2026-12-07T09:00:00Z'));
  assert.equal(r.ticket.priorite, 'BASSE');
  assert.deepEqual([r.ticket.delaiPriseEnChargeMin, r.ticket.delaiResolutionMin], [480, 4320]);
  assert.equal(r.ticket.echeanceResolution, '2026-12-10T08:00:00Z');
  assert.equal(r.ticket.statut, 'EN_COURS');
  assert.match(r.historique[0].detail, /Urgence : Élevée -> Faible ; Priorité : Haute -> Basse/);
  // Changement de catégorie : un ticket Nouveau change d'équipe, pas un ticket En cours.
  assert.equal(reussir(agir(nouveau, 'requalifier', { categorieId: 3, motif: 'Il s’agit du Wi-Fi.' }, R, '2026-12-07T08:05:00Z')).ticket.equipeId, 200);
  assert.equal(reussir(agir(enCours, 'requalifier', { categorieId: 3, motif: 'Il s’agit du Wi-Fi.' }, T10, '2026-12-07T09:00:00Z')).ticket.equipeId, 100);
  // Rien de modifié, catégorie inactive, ticket Résolu.
  refuser(agir(enCours, 'requalifier', { motif: 'Aucun changement réel.' }, T10, '2026-12-07T09:00:00Z'), 'CONDITION_NON_REMPLIE', 'RG-PRI-05');
  refuser(agir(enCours, 'requalifier', { categorieId: 9, motif: 'Catégorie retirée.' }, T10, '2026-12-07T09:00:00Z'), 'CONDITION_NON_REMPLIE', 'RG-PRI-05');
  refuser(agir(resolu, 'requalifier', { urgence: 'FAIBLE', motif: 'Après coup.' }, R, '2026-12-08T09:00:00Z'), 'STATUT_INCOMPATIBLE', 'RG-PRI-05');
});

test('Requalifier après l\'échéance de résolution : le responsable seul (RG-PRI-05)', () => {
  const tard = '2026-12-07T16:00:01Z';
  refuser(agir(enCours, 'requalifier', { urgence: 'FAIBLE', motif: 'Contournement trouvé.' }, T10, tard), 'CONDITION_NON_REMPLIE', 'RG-PRI-05');
  reussir(agir(enCours, 'requalifier', { urgence: 'FAIBLE', motif: 'Contournement trouvé.' }, R, tard));
});

test('Enregistrer une intervention : technicien affecté, ticket En cours, début contrôlé (RG-INT-01 à 03)', () => {
  const saisie = { type: 'SUR_SITE', dateDebut: '2026-12-07T08:30:00Z', dureeMin: '30', compteRendu: 'Diagnostic de la carte mère.' };
  const r = reussir(agir(enCours, 'enregistrerIntervention', saisie, T10, '2026-12-07T09:30:00Z'));
  assert.deepEqual(r.interventions.map((i) => [i.ticketId, i.technicienId, i.dureeMin, i.dateSaisie]), [[500, 10, 30, '2026-12-07T09:30:00Z']]);
  assert.deepEqual(r.historique, []);
  refuser(agir(enCours, 'enregistrerIntervention', { ...saisie, dateDebut: '2026-12-07T07:00:00Z' }, T10, '2026-12-07T09:30:00Z'), 'CONDITION_NON_REMPLIE', 'RG-INT-03');
  refuser(agir(affecte, 'enregistrerIntervention', saisie, T10, '2026-12-07T09:30:00Z'), 'STATUT_INCOMPATIBLE', 'RG-INT-02');
  refuser(agir(enCours, 'enregistrerIntervention', saisie, T11, '2026-12-07T09:30:00Z'), 'LIEN_ABSENT', 'RG-INT-02');
});

test('Déclarer : saisie invalide, catégorie inactive, déclaration au nom d\'un collaborateur (RG-TIC-01, 02, TF-04)', () => {
  const e = refuser(agir(null, 'declarer', { ...SAISIE, titre: 'abc', categorieId: null }, D1, T0), 'CONDITION_NON_REMPLIE', 'RG-TIC-02');
  assert.deepEqual(Object.keys(e.champs).sort(), ['categorieId', 'titre']);
  refuser(agir(null, 'declarer', { ...SAISIE, categorieId: 9 }, D1, T0), 'CONDITION_NON_REMPLIE', 'RG-TIC-02');
  refuser(agir(null, 'declarer', { ...SAISIE, demandeurId: 2 }, D1, T0), 'ROLE_NON_AUTORISE', 'RG-TIC-01');
  assert.equal(reussir(agir(null, 'declarer', { ...SAISIE, demandeurId: 1 }, T10, T0)).ticket.demandeurId, 1);
  refuser(agir(nouveau, 'declarer', SAISIE, D1, T0), 'STATUT_INCOMPATIBLE');
});

/* ---------- Évaluation et historique ---------- */

test('evaluerActions : les 13 actions de PG-06, commenter, note interne, intervention', () => {
  const liste = evaluerActions(enCours, T10, contexte('2026-12-07T09:00:00Z'));
  assert.deepEqual(liste.map((a) => a.action), [
    'affecter', 'sAttribuer', 'prendreEnCharge', 'mettreEnAttente', 'resoudre', 'confirmer', 'contester',
    'annuler', 'requalifier', 'transferer', 'escalader', 'leverEscalade', 'cloturerOffice',
    'commenter', 'noterEnInterne', 'enregistrerIntervention',
  ]);
  assert.equal(liste.filter((a) => ACTIONS[a.action].pg06).length, 13);
  const permises = (ticket, u, m) => evaluerActions(ticket, u, contexte(m)).filter((a) => a.permise).map((a) => a.action);
  assert.deepEqual(permises(enCours, T10, '2026-12-07T09:00:00Z'), ['mettreEnAttente', 'resoudre', 'requalifier', 'transferer', 'escalader', 'commenter', 'noterEnInterne', 'enregistrerIntervention']);
  assert.deepEqual(permises(enCours, D1, '2026-12-07T09:00:00Z'), ['commenter']);
  assert.deepEqual(permises(enCours, R, '2026-12-07T09:00:00Z'), ['affecter', 'annuler', 'requalifier', 'transferer', 'commenter', 'noterEnInterne']);
  assert.deepEqual(permises(resolu, D1, '2026-12-08T09:00:00Z'), ['confirmer', 'contester', 'commenter']);
  assert.deepEqual(permises(resolu, R, APRES_VALIDATION), ['cloturerOffice', 'commenter', 'noterEnInterne']);
  assert.deepEqual(permises(nouveau, D1, '2026-12-07T08:05:00Z'), ['annuler', 'commenter']);
  assert.deepEqual(permises(nouveau, T11, '2026-12-07T08:05:00Z'), ['sAttribuer', 'commenter', 'noterEnInterne']);
});

test('evaluerActions : libellé et transition selon le statut ; raison du refus', () => {
  const surAttente = evaluerActions(enAttente, T10, contexte('2026-12-07T11:00:00Z'));
  const reprendre = surAttente.find((a) => a.action === 'prendreEnCharge');
  assert.deepEqual([reprendre.libelle, reprendre.transition, reprendre.permise], ['Reprendre', 'T7', true]);
  const reaffecter = evaluerActions(enCours, R, contexte('2026-12-07T09:00:00Z')).find((a) => a.action === 'affecter');
  assert.deepEqual([reaffecter.libelle, reaffecter.transition], ['Réaffecter', 'T5']);
  const retirer = evaluerActions(nouveau, D1, contexte('2026-12-07T08:05:00Z')).find((a) => a.action === 'annuler');
  assert.deepEqual([retirer.libelle, retirer.transition], ['Retirer', 'T14']);
  const refusee = evaluerActions(enCours, D1, contexte('2026-12-07T09:00:00Z')).find((a) => a.action === 'resoudre');
  assert.deepEqual([refusee.permise, refusee.raison.code, refusee.transition], [false, 'ROLE_NON_AUTORISE', 'T8']);
  assert.equal(evaluerActions(enCours, T10, contexte('2026-12-07T09:00:00Z')).find((a) => a.action === 'requalifier').transition, null);
});

test('historique : ligne complète, codes de ActionHistorique et de StatutTicket (RG-TRA-01, 02)', () => {
  const r = reussir(agir(affecte, 'prendreEnCharge', {}, T10, '2026-12-07T08:20:00Z'));
  assert.deepEqual(r.historique, [
    { ticketId: 500, action: 'PRISE_EN_CHARGE', auteurId: 10, dateAction: '2026-12-07T08:20:00Z', statutAvant: 'AFFECTE', statutApres: 'EN_COURS', detail: '' },
  ]);
  const toutes = [
    creation,
    r,
    agir(enCours, 'resoudre', { solution: SOLUTION }, T10, '2026-12-07T12:00:00Z'),
    agir(resolu, 'cloturerOffice', {}, null, APRES_VALIDATION),
    agir(enAttente, 'annuler', { motifAnnulation: 'DOUBLON' }, R, '2026-12-07T11:00:00Z'),
  ].flatMap((x) => reussir(x).historique);
  assert.equal(toutes.length, 5);
  for (const ligne of toutes) {
    assert.deepEqual(Object.keys(ligne), ['ticketId', 'action', 'auteurId', 'dateAction', 'statutAvant', 'statutApres', 'detail']);
    assert.ok(Object.hasOwn(ActionHistorique, ligne.action));
    assert.ok(ligne.statutApres === null || Object.hasOwn(StatutTicket, ligne.statutApres));
  }
  // Détail limité à 500 caractères (historique_ticket.detail, 5.2).
  const long = reussir(agir(enCours, 'escalader', { motif: 'x'.repeat(500) }, T10, '2026-12-07T09:00:00Z'));
  assert.ok(long.historique[0].detail.length <= 500);
});

test('contexte : instant courant exigé, en UTC', () => {
  assert.throws(() => appliquerAction(nouveau, 'sAttribuer', { versionAttendue: 0 }, T11, {}), TypeError);
  assert.throws(() => evaluerActions(nouveau, T11, { maintenant: '07/12/2026 09:00' }), TypeError);
});

/* ---------- Reliquats de l'étape 4 (décision DF-19) ---------- */

test('A2 : requalifier sur une catégorie devenue inactive : permis si elle ne change pas, refusé vers une autre inactive (RG-PRI-05, RG-REF-05)', () => {
  // Ticket En cours de la catégorie 9, devenue inactive après sa déclaration.
  const surInactive = figer({ ...enCours, categorieId: 9 });
  const r = reussir(agir(surInactive, 'requalifier', { categorieId: 9, urgence: 'FAIBLE', motif: 'Un contournement existe.' }, T10, '2026-12-07T09:00:00Z'));
  assert.equal(r.ticket.categorieId, 9);
  assert.equal(r.ticket.priorite, 'BASSE');
  reussir(agir(surInactive, 'requalifier', { impact: 'ELEVE', motif: 'Tout le service est touché.' }, R, '2026-12-07T09:00:00Z'));
  refuser(agir(enCours, 'requalifier', { categorieId: 9, motif: 'Vers une catégorie retirée.' }, T10, '2026-12-07T09:00:00Z'), 'CONDITION_NON_REMPLIE', 'RG-PRI-05');
});

test('A3 : technicien sur sa propre demande hors de son équipe : commentaire public seulement (2.4, RG-COM-02)', () => {
  // T12 (équipe 200) déclare un ticket traité par l'équipe 100.
  const sienne = figer({ ...enCours, demandeurId: 12 });
  const ctx = contexte('2026-12-07T09:00:00Z');
  const actions = Object.fromEntries(evaluerActions(sienne, T12, ctx).map((a) => [a.action, a.permise]));
  assert.equal(actions.commenter, true);
  assert.equal(actions.noterEnInterne, false);
  assert.equal(actions.enregistrerIntervention, false);
  reussir(agir(sienne, 'commenter', { contenu: 'Le problème persiste.' }, T12, '2026-12-07T09:00:00Z'));
  refuser(agir(sienne, 'noterEnInterne', { contenu: 'Note interne.' }, T12, '2026-12-07T09:00:00Z'), 'LIEN_ABSENT', 'RG-COM-02');
});

test('A4 : la ligne RESOLUTION garde le motif de dépassement, effacé du ticket par la réouverture (RG-TRA-02, RG-CLO-05)', () => {
  const tard = '2026-12-07T17:00:00Z'; // échéance Haute : 16 h 00
  const motif = 'Pièce détachée livrée avec une journée de retard.';
  const r = reussir(agir(enCours, 'resoudre', { solution: SOLUTION, motifDepassement: motif }, T10, tard));
  assert.equal(r.historique[0].action, 'RESOLUTION');
  assert.ok(r.historique[0].detail.includes(motif), r.historique[0].detail);
  const rouvert = reussir(agir(r.ticket, 'contester', { motif: 'Le poste s’éteint encore.' }, D1, '2026-12-08T09:00:00Z'));
  assert.equal(rouvert.ticket.motifDepassement, null);
  assert.ok(r.historique[0].detail.includes(motif));
});

/* ---------- Frise du cycle de vie (DF-52, refonte R3) ---------- */

const frise = (statut, historique) => etapesDuCycle(statut, historique).map((e) => `${e.detour ? '~' : ''}${e.code}:${e.etat}`);
const passe = (...statuts) => statuts.map((statutApres) => ({ statutApres }));

test('DF-52 : frise = parcours nominal du 4.5, statuts écrits en toutes lettres, aucun statut inventé', () => {
  assert.deepEqual(PARCOURS_NOMINAL, ['NOUVEAU', 'AFFECTE', 'EN_COURS', 'RESOLU', 'CLOS']);
  for (const statut of Object.keys(StatutTicket)) {
    const etapes = etapesDuCycle(statut);
    assert.ok(etapes.every((e) => Object.hasOwn(StatutTicket, e.code) && e.libelle === StatutTicket[e.code]), statut);
    assert.equal(etapes.filter((e) => e.etat === 'courante').length, 1, `${statut} : une seule étape courante`);
    assert.equal(etapes.find((e) => e.etat === 'courante').code, statut);
  }
});

test('DF-52 : sans historique (demandeur, administrateur), les étapes avant le statut sont franchies', () => {
  assert.deepEqual(frise('EN_COURS'), ['NOUVEAU:franchie', 'AFFECTE:franchie', 'EN_COURS:courante', 'RESOLU:a-venir', 'CLOS:a-venir']);
  assert.deepEqual(frise('EN_ATTENTE'), ['NOUVEAU:franchie', 'AFFECTE:franchie', 'EN_COURS:franchie', '~EN_ATTENTE:courante', 'RESOLU:a-venir', 'CLOS:a-venir']);
  assert.deepEqual(frise('REOUVERT'), ['NOUVEAU:franchie', 'AFFECTE:franchie', 'EN_COURS:franchie', 'RESOLU:franchie', '~REOUVERT:courante', 'CLOS:a-venir']);
  assert.deepEqual(frise('CLOS'), ['NOUVEAU:franchie', 'AFFECTE:franchie', 'EN_COURS:franchie', 'RESOLU:franchie', 'CLOS:courante']);
  assert.deepEqual(frise('ANNULE'), ['NOUVEAU:franchie', 'AFFECTE:non-atteinte', 'EN_COURS:non-atteinte', 'RESOLU:non-atteinte', 'CLOS:non-atteinte', 'ANNULE:courante']);
});

test('DF-52 : avec l\'historique, étape sautée non atteinte, détours passés signalés avec leur nombre', () => {
  // T3 (Nouveau -> En cours), puis deux attentes (T6, T7).
  const h = passe('NOUVEAU', 'EN_COURS', 'EN_ATTENTE', 'EN_COURS', 'EN_ATTENTE', 'EN_COURS');
  // Refonte R10 : le détour En attente, placé après l'étape courante, est à venir.
  assert.deepEqual(frise('EN_COURS', h), ['NOUVEAU:franchie', 'AFFECTE:non-atteinte', 'EN_COURS:courante', '~EN_ATTENTE:a-venir', 'RESOLU:a-venir', 'CLOS:a-venir']);
  assert.equal(etapesDuCycle('EN_COURS', h).find((e) => e.code === 'EN_ATTENTE').passages, 2);
  // Annulé après affectation (T2 puis T15).
  assert.deepEqual(frise('ANNULE', passe('NOUVEAU', 'AFFECTE', 'ANNULE')), ['NOUVEAU:franchie', 'AFFECTE:franchie', 'EN_COURS:non-atteinte', 'RESOLU:non-atteinte', 'CLOS:non-atteinte', 'ANNULE:courante']);
  // Fonction pure : l'historique n'est pas modifié.
  const gele = Object.freeze(h.map((l) => Object.freeze(l)));
  assert.doesNotThrow(() => etapesDuCycle('EN_COURS', gele));
});

test('Refonte R10 : ticket En cours déjà passé En attente, aucune étape après la courante n\'est franchie', () => {
  // Nouveau -> Affecté -> En cours -> En attente -> En cours (T2, T4, T6, T7).
  const h = passe('NOUVEAU', 'AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'EN_COURS');
  const etapes = etapesDuCycle('EN_COURS', h);
  assert.deepEqual(frise('EN_COURS', h), ['NOUVEAU:franchie', 'AFFECTE:franchie', 'EN_COURS:courante', '~EN_ATTENTE:a-venir', 'RESOLU:a-venir', 'CLOS:a-venir']);
  const courante = etapes.findIndex((e) => e.etat === 'courante');
  assert.ok(etapes.slice(courante + 1).every((e) => e.etat === 'a-venir'), 'après la courante : à venir');
  assert.ok(etapes.slice(0, courante).every((e) => e.etat !== 'a-venir'), 'avant la courante : jamais à venir');
  // Le passage reste compté (lu par l'historique), mais l'étape n'est pas franchie.
  assert.equal(etapes.find((e) => e.code === 'EN_ATTENTE').passages, 1);
  // Détour avant l'étape courante : franchi (Rouvert puis En attente puis Rouvert -> Clos).
  assert.deepEqual(frise('CLOS', passe('NOUVEAU', 'AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'EN_COURS', 'RESOLU', 'REOUVERT', 'EN_COURS', 'RESOLU', 'CLOS')),
    ['NOUVEAU:franchie', 'AFFECTE:franchie', 'EN_COURS:franchie', '~EN_ATTENTE:franchie', 'RESOLU:franchie', '~REOUVERT:franchie', 'CLOS:courante']);
  // En attente après une réouverture : le détour Rouvert, placé après Résolu, est à venir.
  assert.deepEqual(frise('EN_ATTENTE', passe('NOUVEAU', 'AFFECTE', 'EN_COURS', 'RESOLU', 'REOUVERT', 'EN_COURS', 'EN_ATTENTE')),
    ['NOUVEAU:franchie', 'AFFECTE:franchie', 'EN_COURS:franchie', '~EN_ATTENTE:courante', 'RESOLU:a-venir', '~REOUVERT:a-venir', 'CLOS:a-venir']);
});
