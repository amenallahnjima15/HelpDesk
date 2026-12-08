// Matrice 2.4 (permissions.js) : chaque ligne, chaque rôle, et le périmètre
// de consultation (RG-TIC-07).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { peut, voitTicket, verifierAcces, MATRICE } from '../../main/webapp/ressources/js/domaine/permissions.js';

const D1 = Object.freeze({ id: 1, role: 'DEMANDEUR' });
const D2 = Object.freeze({ id: 2, role: 'DEMANDEUR' });
const T10 = Object.freeze({ id: 10, role: 'TECHNICIEN', equipeId: 100 }); // affecté
const T11 = Object.freeze({ id: 11, role: 'TECHNICIEN', equipeId: 100 }); // même équipe
const T12 = Object.freeze({ id: 12, role: 'TECHNICIEN', equipeId: 200 }); // autre équipe
const R = Object.freeze({ id: 20, role: 'RESPONSABLE' });
const A = Object.freeze({ id: 30, role: 'ADMINISTRATEUR' });

/** Ticket de D1, équipe 100, affecté à T10. */
const TK = Object.freeze({ demandeurId: 1, equipeId: 100, technicienId: 10, statut: 'EN_COURS' });
const TK_NOUVEAU = Object.freeze({ demandeurId: 1, equipeId: 100, technicienId: null, statut: 'NOUVEAU' });
/** Ticket déclaré par T12 (autre équipe) et par l'administrateur. */
const TK_DE_T12 = Object.freeze({ demandeurId: 12, equipeId: 100, technicienId: 10, statut: 'EN_COURS' });
const TK_DE_A = Object.freeze({ demandeurId: 30, equipeId: 100, technicienId: 10, statut: 'NOUVEAU' });

const UTILISATEURS = { D1, D2, T10, T11, T12, R, A };

/** Attendu par fonction : [utilisateurs autorisés] sur le ticket indiqué. */
const ATTENDU = [
  ['SE_CONNECTER', null, 'D1 D2 T10 T11 T12 R A'],
  ['DECLARER', null, 'D1 D2 T10 T11 T12 R A'],
  ['CONSULTER', TK, 'D1 T10 T11 R'],
  ['COMMENTER_PUBLIC', TK, 'D1 T10 T11 R'],
  ['NOTE_INTERNE', TK, 'T10 T11 R'],
  ['LIRE_INTERVENTIONS_HISTORIQUE', TK, 'T10 T11 R'],
  ['S_ATTRIBUER', TK_NOUVEAU, 'T10 T11'],
  ['AFFECTER', TK, 'R'],
  ['TRAITER', TK, 'T10'],
  ['ENREGISTRER_INTERVENTION', TK, 'T10'],
  ['REQUALIFIER', TK, 'T10 R'],
  ['TRANSFERER', TK, 'T10 R'],
  ['ESCALADER', TK, 'T10'],
  ['LEVER_ESCALADE', TK, 'R'],
  ['VALIDER_RESOLUTION', TK, 'D1'],
  ['ANNULER', TK_NOUVEAU, 'D1 R'],
  ['ANNULER', TK, 'R'],
  ['CLOTURER_OFFICE', TK, 'R'],
  ['CONSULTER_SUPERVISION', null, 'R'],
  ['GERER_REFERENTIELS', null, 'A'],
  ['MODIFIER_POLITIQUES', null, 'A'],
  ['LIRE_POLITIQUES', null, 'R A'],
  ['LIRE_CATEGORIES_API', null, 'D1 D2 T10 T11 T12 R A'],
  ['MODIFIER_CATEGORIES_API', null, 'A'],
];

test('chaque ligne de la matrice 2.4 est couverte par le test', () => {
  assert.deepEqual(new Set(ATTENDU.map(([f]) => f)), new Set(Object.keys(MATRICE)));
});

for (const [fonction, ticket, autorises] of ATTENDU) {
  test(`${fonction}${ticket ? ` (ticket ${ticket.statut})` : ''} : ${autorises}`, () => {
    const obtenus = Object.entries(UTILISATEURS).filter(([, u]) => peut(u, fonction, ticket)).map(([nom]) => nom);
    assert.deepEqual(obtenus.join(' '), autorises);
  });
}

test('« Demandeur » est une relation : un technicien ou un administrateur valide sa propre demande', () => {
  assert.equal(peut(T12, 'VALIDER_RESOLUTION', TK_DE_T12), true);
  assert.equal(peut(T12, 'CONSULTER', TK_DE_T12), true);
  assert.equal(peut(T12, 'COMMENTER_PUBLIC', TK_DE_T12), true);
  assert.equal(peut(T12, 'NOTE_INTERNE', TK_DE_T12), false, 'notes internes : son équipe seulement');
  assert.equal(peut(A, 'ANNULER', TK_DE_A), true, 'le sien, au statut Nouveau');
  assert.equal(peut(A, 'VALIDER_RESOLUTION', TK_DE_A), true);
});

test('verifierAcces : codes ROLE_NON_AUTORISE, STATUT_INCOMPATIBLE, LIEN_ABSENT', () => {
  assert.deepEqual(verifierAcces(D1, 'AFFECTER', TK), { permis: false, code: 'ROLE_NON_AUTORISE' });
  assert.deepEqual(verifierAcces(R, 'ESCALADER', TK), { permis: false, code: 'ROLE_NON_AUTORISE' }, 'responsable : sans objet');
  assert.deepEqual(verifierAcces(T11, 'TRAITER', TK), { permis: false, code: 'LIEN_ABSENT' });
  assert.deepEqual(verifierAcces(D2, 'VALIDER_RESOLUTION', TK), { permis: false, code: 'LIEN_ABSENT' });
  assert.deepEqual(verifierAcces(D1, 'ANNULER', TK), { permis: false, code: 'STATUT_INCOMPATIBLE' });
  assert.deepEqual(verifierAcces(T10, 'TRAITER', TK), { permis: true });
});

test('moindre privilège : compte inactif, auteur absent, rôle ou fonction inconnus', () => {
  assert.equal(peut({ ...R, actif: false }, 'AFFECTER', TK), false);
  assert.equal(peut(null, 'CONSULTER', TK), false);
  assert.equal(peut({ id: 99, role: 'INVITE' }, 'DECLARER'), false);
  assert.throws(() => peut(R, 'SUPPRIMER_TICKET', TK), /Fonction inconnue/);
});

test('voitTicket (RG-TIC-07) : les siens ; technicien, les siens et son équipe ; responsable, tous', () => {
  assert.equal(voitTicket(D1, TK), true);
  assert.equal(voitTicket(D2, TK), false);
  assert.equal(voitTicket(T11, TK), true);
  assert.equal(voitTicket(T12, TK), false);
  assert.equal(voitTicket(T12, TK_DE_T12), true);
  assert.equal(voitTicket(R, TK), true);
  assert.equal(voitTicket(A, TK), false);
  assert.equal(voitTicket(A, TK_DE_A), true);
});

test('A3 : technicien sur sa propre demande hors de son équipe = demandeur (2.4, RG-COM-02)', () => {
  // TK_DE_T12 : demande de T12 (équipe 200), traitée par l'équipe 100.
  assert.equal(voitTicket(T12, TK_DE_T12), true);
  assert.equal(peut(T12, 'COMMENTER_PUBLIC', TK_DE_T12), true);
  assert.equal(peut(T12, 'NOTE_INTERNE', TK_DE_T12), false);
  assert.equal(peut(T12, 'LIRE_INTERVENTIONS_HISTORIQUE', TK_DE_T12), false);
});
