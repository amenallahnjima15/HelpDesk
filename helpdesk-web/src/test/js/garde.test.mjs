// Garde d'accès de la maquette (maquette/garde.js), à la place du filtre
// AuthentificationFilter (7.3) : table d'accès par préfixe, pour chaque rôle
// et sans session ; expiration ; nettoyage du paramètre « retour » (noyau/adresse.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { decider, regleAcces, ACCES, MESSAGE_EXPIRATION } from '../../main/webapp/ressources/js/maquette/garde.js';
import { nettoyerRetour, lireRetour, adresseConnexion, estEntreeActive, allerVersErreurInterne, ADRESSES } from '../../main/webapp/ressources/js/noyau/adresse.js';

const T0 = '2026-12-08T10:00:00.000Z';
const ROLES = ['DEMANDEUR', 'TECHNICIEN', 'RESPONSABLE', 'ADMINISTRATEUR'];
const sessionDe = (role, derniereActivite = T0) => ({ compte: { id: 1, role }, ouverture: T0, derniereActivite });
const minutesApres = (minutes) => new Date(Date.parse(T0) + minutes * 60000).toISOString();

/** Rôles admis par le 7.3 pour chaque préfixe. */
const ATTENDU = [
  ['/app/admin/utilisateurs', ['ADMINISTRATEUR']],
  ['/app/admin/equipes', ['ADMINISTRATEUR']],
  ['/app/admin/categories', ['ADMINISTRATEUR']],
  ['/app/admin/politiques-sla', ['ADMINISTRATEUR']],
  ['/app/supervision', ['RESPONSABLE']],
  ['/app/rapports', ['RESPONSABLE']],
  ['/app/accueil', ROLES],
  ['/app/tickets', ROLES],
  ['/app/tickets?vue=tous', ROLES],
  ['/app/tickets/nouveau', ROLES],
  ['/app/tickets/detail', ROLES],
  ['/app/tickets/action', ROLES],
  ['/app/profil', ROLES],
];

test('table d\'accès du 7.3 : chaque préfixe, pour chaque rôle', () => {
  for (const [chemin, admis] of ATTENDU) {
    for (const role of ROLES) {
      const d = decider(chemin, sessionDe(role), T0);
      if (admis.includes(role)) assert.deepEqual(d, { decision: 'autoriser' }, `${role} sur ${chemin}`);
      else assert.deepEqual(d, { decision: 'refuser', vers: '/erreur/403' }, `${role} sur ${chemin}`);
    }
  }
});

test('sans session : toute adresse /app/* mène à /connexion?retour=<chemin d\'origine>', () => {
  for (const [chemin] of ATTENDU) {
    assert.deepEqual(decider(chemin, null, T0), { decision: 'connexion', vers: adresseConnexion(chemin), expiree: false }, chemin);
  }
  assert.equal(decider('/app/tickets?vue=mes-demandes', null, T0).vers, '/connexion?retour=%2Fapp%2Ftickets%3Fvue%3Dmes-demandes');
});

test('adresses publiques : connexion, déconnexion, erreurs, styleguide, ressources — avec ou sans session', () => {
  for (const chemin of ['/connexion', '/connexion?retour=%2Fapp%2Faccueil', '/deconnexion', '/erreur/403', '/erreur/404', '/erreur/500', '/styleguide', '/ressources/css/principal.css', '/']) {
    assert.equal(regleAcces(chemin), null, chemin);
    assert.deepEqual(decider(chemin, null, T0), { decision: 'autoriser' }, chemin);
    for (const role of ROLES) assert.deepEqual(decider(chemin, sessionDe(role), T0), { decision: 'autoriser' }, `${role} ${chemin}`);
  }
});

test('préfixes par segment entier : /app/rapportsX et /application ne sont pas des préfixes du 7.3', () => {
  assert.deepEqual(regleAcces('/app/rapports-autres').roles, ROLES);
  assert.deepEqual(regleAcces('/app/administration').roles, ROLES);
  assert.equal(regleAcces('/application'), null);
  assert.deepEqual(regleAcces('/app').roles, ROLES, '/app seul reste protégé');
  assert.deepEqual(regleAcces('/app/admin').roles, ['ADMINISTRATEUR']);
  assert.equal(ACCES.at(-1).prefixe, '/app', 'règle générale en dernier');
});

test('adresse inconnue sous /app : session exigée, comme le filtre placé avant la servlet', () => {
  assert.equal(decider('/app/inconnue', null, T0).decision, 'connexion');
  assert.equal(decider('/app/inconnue', sessionDe('DEMANDEUR'), T0).decision, 'autoriser');
});

test('expiration (EF-AUT-04) : 29 min 59 s autorisé ; 30 min exactement -> connexion avec expiree', () => {
  const s = sessionDe('DEMANDEUR');
  assert.equal(decider('/app/accueil', s, minutesApres(29.99)).decision, 'autoriser');
  assert.deepEqual(decider('/app/accueil', s, minutesApres(30)), { decision: 'connexion', vers: '/connexion?retour=%2Fapp%2Faccueil', expiree: true });
  // Une session expirée ne vaut pas un refus de rôle : retour à la connexion d'abord.
  assert.equal(decider('/app/admin/utilisateurs', s, minutesApres(45)).decision, 'connexion');
  assert.equal(MESSAGE_EXPIRATION, 'Votre session a expiré après 30 minutes d\'inactivité. Reconnectez-vous.');
});

test('session illisible (sans rôle) : traitée comme absente', () => {
  assert.equal(decider('/app/accueil', { compte: {} }, T0).decision, 'connexion');
  assert.equal(decider('/app/accueil', { compte: { role: 'DEMANDEUR' } }, T0).decision, 'connexion', 'sans dernière activité : expirée');
});

test('retour nettoyé : seul un chemin local sous /app/ est suivi', () => {
  for (const sur of ['/app/accueil', '/app/tickets?vue=tous', '/app/admin/utilisateurs', '/app/tickets/detail?ref=TK-2026-000001']) {
    assert.equal(nettoyerRetour(sur), sur);
  }
  for (const piege of [
    '//exemple.com/app/accueil',
    'https://exemple.com/app/accueil',
    'https:/app/accueil',
    'javascript:alert(1)',
    '/app\\..\\connexion',
    '\\\\exemple.com',
    '/app//exemple.com',
    '/connexion',
    '/styleguide',
    '/app/../connexion',
    '/app/%2e%2e/connexion',
    '/app/%2F%2Fexemple.com',
    '/app/accueil\n',
    ' /app/accueil',
    'app/accueil',
    '',
    null,
    undefined,
    42,
  ]) {
    assert.equal(nettoyerRetour(piege), '/app/accueil', String(piege));
  }
});

test('lireRetour : paramètre décodé puis nettoyé ; absent -> accueil', () => {
  assert.equal(lireRetour('?retour=%2Fapp%2Ftickets%3Fvue%3Dtous'), '/app/tickets?vue=tous');
  assert.equal(lireRetour('?retour=%2F%2Fexemple.com'), '/app/accueil');
  assert.equal(lireRetour('?retour=https%3A%2F%2Fexemple.com'), '/app/accueil');
  assert.equal(lireRetour(''), '/app/accueil');
  assert.equal(lireRetour(new URLSearchParams({ retour: adresseConnexion('/app/profil').split('retour=')[1] }).toString()), '/app/accueil', 'double encodage refusé');
  // Aller-retour complet : la garde code, la connexion décode.
  const vers = decider('/app/tickets?vue=file-equipe', null, T0).vers;
  assert.equal(lireRetour(vers.slice(vers.indexOf('?'))), '/app/tickets?vue=file-equipe');
});

test('entrée de menu active : même chemin et même vue de liste (DF-24)', () => {
  assert.equal(estEntreeActive('/app/accueil', '/app/accueil', ''), true);
  assert.equal(estEntreeActive('/app/tickets?vue=mes-demandes', '/app/tickets', '?vue=mes-demandes'), true);
  assert.equal(estEntreeActive('/app/tickets?vue=mes-demandes', '/app/tickets', '?vue=tous'), false);
  assert.equal(estEntreeActive('/app/tickets?vue=mes-demandes', '/app/tickets', ''), false);
  assert.equal(estEntreeActive('/app/tickets/nouveau', '/app/tickets', '?vue=mes-demandes'), false);
  assert.equal(estEntreeActive('/app/accueil', '/app/profil', ''), false);
});

test('erreur non rattrapée : journalisée, puis /erreur/500', () => {
  const journal = [];
  const allees = [];
  allerVersErreurInterne(new Error('panne'), { journal: { error: (...a) => journal.push(a) }, naviguer: (a) => allees.push(a) });
  assert.equal(journal.length, 1);
  assert.deepEqual(allees, [ADRESSES.erreur500]);
});
