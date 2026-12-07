// Énumérations du 5.4 : codes identiques, libellés du cahier, objets figés.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as E from '../../main/webapp/ressources/js/domaine/enumerations.js';

/** Valeurs du tableau 5.4, recopiées telles quelles. */
const CODES_5_4 = {
  Role: 'DEMANDEUR, TECHNICIEN, RESPONSABLE, ADMINISTRATEUR',
  TypeTicket: 'INCIDENT, DEMANDE',
  Impact: 'FAIBLE, MOYEN, ELEVE',
  Urgence: 'FAIBLE, MOYENNE, ELEVEE',
  Priorite: 'CRITIQUE, HAUTE, MOYENNE, BASSE',
  StatutTicket: 'NOUVEAU, AFFECTE, EN_COURS, EN_ATTENTE, RESOLU, REOUVERT, CLOS, ANNULE',
  MotifAttente: 'INFORMATION_DEMANDEUR, INTERVENTION_TIERS',
  MotifAnnulation: 'DOUBLON, HORS_PERIMETRE, ERREUR_SAISIE, RETRAIT_DEMANDEUR',
  TypeIntervention: 'A_DISTANCE, SUR_SITE, TELEPHONE, ATELIER',
  ActionHistorique:
    'CREATION, REQUALIFICATION, AFFECTATION, REAFFECTATION, TRANSFERT, PRISE_EN_CHARGE, MISE_EN_ATTENTE, REPRISE, RESOLUTION, CONFIRMATION, CLOTURE_OFFICE, CLOTURE_AUTOMATIQUE, REOUVERTURE, ANNULATION, ESCALADE, LEVEE_ESCALADE',
  EtatSla: 'DANS_LES_DELAIS, A_RISQUE, DEPASSE, SUSPENDU, RESPECTE, NON_RESPECTE, SANS_OBJET',
};

test('onze énumérations, codes identiques au 5.4, objets figés', () => {
  for (const [nom, codes] of Object.entries(CODES_5_4)) {
    assert.deepEqual(Object.keys(E[nom]), codes.split(', '), nom);
    assert.ok(Object.isFrozen(E[nom]), `${nom} figé`);
  }
});

test('libellés du cahier : statuts (4.5), états SLA (4.9), impact et urgence', () => {
  assert.deepEqual(Object.values(E.StatutTicket), ['Nouveau', 'Affecté', 'En cours', 'En attente', 'Résolu', 'Rouvert', 'Clos', 'Annulé']);
  assert.deepEqual(Object.values(E.EtatSla), ['Dans les délais', 'À risque', 'Dépassé', 'Suspendu', 'Respecté', 'Non respecté', 'Sans objet']);
  assert.deepEqual(E.Impact, { FAIBLE: 'Faible', MOYEN: 'Moyen', ELEVE: 'Élevé' });
  assert.deepEqual(E.Urgence, { FAIBLE: 'Faible', MOYENNE: 'Moyenne', ELEVEE: 'Élevée' });
  assert.equal(E.MotifAttente.INTERVENTION_TIERS, "Intervention d'un tiers");
  assert.equal(E.MotifAnnulation.RETRAIT_DEMANDEUR, 'Retrait par le demandeur');
  assert.equal(E.TypeIntervention.A_DISTANCE, 'À distance');
  assert.equal(E.ActionHistorique.CLOTURE_OFFICE, "Clôture d'office");
});

test('statuts finals et tickets actifs (RG-STA-03, RG-TIC-09)', () => {
  assert.deepEqual([...E.STATUTS_FINALS], ['CLOS', 'ANNULE']);
  assert.ok(Object.isFrozen(E.STATUTS_FINALS));
  const actifs = Object.keys(E.StatutTicket).filter(E.estActif);
  assert.deepEqual(actifs, ['NOUVEAU', 'AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'REOUVERT']);
  assert.equal(E.estActif('INCONNU'), false);
});

test('libelle() et estCode() : code connu, code inconnu refusé explicitement', () => {
  assert.equal(E.libelle(E.Priorite, 'CRITIQUE'), 'Critique');
  assert.equal(E.estCode(E.Priorite, 'toString'), false);
  assert.throws(() => E.libelle(E.StatutTicket, 'FERME'), /Code inconnu : FERME/);
});
