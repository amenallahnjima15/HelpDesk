// Session simulée (maquette/session.js, décision DF-23) : ouverture, activité,
// expiration à 30 minutes exactement sur l'heure réelle (EF-AUT-04), horloge
// de démonstration sans effet, message unique après redirection (9.1).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { creerSession, estExpiree, INACTIVITE_MAXIMALE_MIN, CLE_SESSION } from '../../main/webapp/ressources/js/maquette/session.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { decider } from '../../main/webapp/ressources/js/maquette/garde.js';

const T0 = Date.parse('2026-12-08T10:00:00.000Z');
const stockageFactice = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const COMPTE = Object.freeze({
  id: 7, prenom: 'Ines', nom: 'Mabrouk', nomComplet: 'Ines Mabrouk', email: 'demandeur1@helpdesk.example',
  role: 'DEMANDEUR', roleLibelle: 'Demandeur', equipe: null, service: 'Comptabilité', telephone: '70 100 207',
  motDePasse: 'ne doit pas être gardé',
});

/** Session sur une heure réelle pilotée, avec une horloge de démonstration distincte. */
function environnement() {
  let reel = T0;
  const stockageOnglet = stockageFactice();
  const horloge = creerHorloge({ heureReelle: () => reel, stockage: stockageFactice() });
  const session = creerSession({ stockage: stockageOnglet, horloge });
  return { session, horloge, stockageOnglet, avancerReel: (minutes) => { reel += minutes * 60000; } };
}

test('ouverture : compte sans mot de passe, ouverture et dernière activité à l\'heure réelle', () => {
  const { session, stockageOnglet } = environnement();
  assert.equal(session.lire(), null);
  const s = session.ouvrir(COMPTE);
  assert.equal(s.compte.nomComplet, 'Ines Mabrouk');
  assert.equal(s.compte.role, 'DEMANDEUR');
  assert.equal(s.ouverture, '2026-12-08T10:00:00.000Z');
  assert.equal(s.derniereActivite, s.ouverture);
  assert.deepEqual(session.lire(), s);
  assert.doesNotMatch(stockageOnglet.m.get(CLE_SESSION), /motDePasse|ne doit pas/);
  assert.throws(() => session.ouvrir(null), TypeError);
});

test('activité : toucher repousse l\'expiration', () => {
  const { session, avancerReel } = environnement();
  session.ouvrir(COMPTE);
  avancerReel(20);
  session.toucher();
  avancerReel(20);
  assert.equal(estExpiree(session.lire(), session.maintenant()), false, '40 min après l\'ouverture, 20 min après la dernière activité');
  avancerReel(10);
  assert.equal(estExpiree(session.lire(), session.maintenant()), true);
});

test('expiration à 30 minutes exactement (EF-AUT-04)', () => {
  const { session, avancerReel } = environnement();
  session.ouvrir(COMPTE);
  assert.equal(INACTIVITE_MAXIMALE_MIN, 30);
  avancerReel(29);
  assert.equal(estExpiree(session.lire(), session.maintenant()), false);
  avancerReel(0.999);
  assert.equal(estExpiree(session.lire(), session.maintenant()), false, '29 min 59,94 s');
  avancerReel(0.001);
  assert.equal(estExpiree(session.lire(), session.maintenant()), true, '30 min pile');
  assert.equal(decider('/app/accueil', session.lire(), session.maintenant()).expiree, true);
});

test('horloge de démonstration avancée : aucun effet sur l\'expiration', () => {
  const { session, horloge } = environnement();
  session.ouvrir(COMPTE);
  horloge.avancer(1440);
  assert.equal(horloge.maintenant(), '2026-12-09T10:00:00.000Z', 'l\'horloge de la maquette a bien avancé d\'un jour');
  assert.equal(session.maintenant(), '2026-12-08T10:00:00.000Z', 'heure réelle inchangée');
  assert.equal(estExpiree(session.lire(), session.maintenant()), false);
  assert.equal(decider('/app/accueil', session.lire(), session.maintenant()).decision, 'autoriser');
});

test('fermer : plus de session ; le message déposé survit à la fermeture', () => {
  const { session } = environnement();
  session.ouvrir(COMPTE);
  session.fermer();
  session.deposerMessage('confirmation', 'Vous êtes déconnecté.');
  assert.equal(session.lire(), null);
  assert.equal(session.toucher(), null);
  assert.deepEqual(session.retirerMessage(), { type: 'confirmation', texte: 'Vous êtes déconnecté.' });
});

test('message unique : retiré après sa lecture ; un nouveau dépôt remplace l\'ancien', () => {
  const { session } = environnement();
  assert.equal(session.retirerMessage(), null);
  session.deposerMessage('information', 'Premier');
  session.deposerMessage('erreur', 'Second');
  assert.deepEqual(session.retirerMessage(), { type: 'erreur', texte: 'Second' });
  assert.equal(session.retirerMessage(), null, 'affiché une seule fois');
});

test('deux onglets : deux stockages, deux sessions indépendantes (E12)', () => {
  const horloge = creerHorloge({ heureReelle: () => T0, stockage: stockageFactice() });
  const onglet1 = creerSession({ stockage: stockageFactice(), horloge });
  const onglet2 = creerSession({ stockage: stockageFactice(), horloge });
  onglet1.ouvrir(COMPTE);
  onglet2.ouvrir({ ...COMPTE, id: 2, role: 'RESPONSABLE', roleLibelle: 'Responsable' });
  assert.equal(onglet1.lire().compte.role, 'DEMANDEUR');
  assert.equal(onglet2.lire().compte.role, 'RESPONSABLE');
});

test('stockage illisible ou refusé : pas de session, repli en mémoire sans erreur', () => {
  const illisible = { getItem: () => '{pas du json', setItem() {}, removeItem() {} };
  assert.equal(creerSession({ stockage: illisible, heureReelle: () => '2026-12-08T10:00:00.000Z' }).lire(), null);
  const refuse = { getItem() { throw new Error('refusé'); }, setItem() { throw new Error('refusé'); }, removeItem() {} };
  const s = creerSession({ stockage: refuse, heureReelle: () => '2026-12-08T10:00:00.000Z' });
  s.ouvrir(COMPTE);
  assert.equal(s.lire().compte.id, 7);
  const memoire = creerSession({ stockage: null, heureReelle: () => '2026-12-08T10:00:00.000Z' });
  memoire.deposerMessage('information', 'x');
  assert.equal(memoire.retirerMessage().texte, 'x');
});
