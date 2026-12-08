// Service des comptes (maquette/services/comptes.js) : Q01 sans distinction
// de casse (RG-REF-01), connexion avec un message unique d'échec (ENF-SEC-07).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { creerServiceComptes } from '../../main/webapp/ressources/js/maquette/services/comptes.js';
import { creerMagasin } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { creerServeur } from '../../main/webapp/ressources/js/maquette/serveur.js';

const T0 = '2026-12-08T10:00:00.000Z';
const stockageFactice = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
function environnement() {
  const horloge = creerHorloge({ heureReelle: () => Date.parse(T0), stockage: stockageFactice() });
  const magasin = creerMagasin({ stockage: stockageFactice(), horloge, cible: null });
  const serveur = creerServeur({ latence: 0, attendre: async () => {} });
  return { magasin, comptes: creerServiceComptes({ magasin, serveur, horloge }) };
}

test('Q01 — compte par adresse électronique, sans distinction de casse ; inconnu -> null', async () => {
  const { comptes } = environnement();
  const c = await comptes.trouverParEmail('  Responsable@HelpDesk.example ');
  assert.equal(c.email, 'responsable@helpdesk.example');
  assert.equal(c.role, 'RESPONSABLE');
  assert.ok(!('motDePasse' in c));
  assert.equal(await comptes.trouverParEmail('inconnu@helpdesk.example'), null);
});

test('connexion réussie : compte rendu sans mot de passe, dernière connexion enregistrée', async () => {
  const { comptes, magasin } = environnement();
  const c = await comptes.authentifier('demandeur1@helpdesk.example', 'Demo2026');
  assert.equal(c.role, 'DEMANDEUR');
  assert.equal(c.derniereConnexion, T0);
  assert.ok(!('motDePasse' in c));
  assert.equal(magasin.lire().utilisateurs.find((u) => u.id === c.id).derniereConnexion, T0);
});

test('connexion refusée : mot de passe faux, compte inconnu, compte inactif -> même refus (TF-02, ENF-SEC-07)', async () => {
  const { comptes, magasin } = environnement();
  magasin.modifier((d) => {
    d.utilisateurs.find((u) => u.email === 'demandeur4@helpdesk.example').actif = false;
  });
  const erreurs = [];
  for (const [email, mdp] of [['demandeur1@helpdesk.example', 'demo2026'], ['personne@helpdesk.example', 'Demo2026'], ['demandeur4@helpdesk.example', 'Demo2026']]) {
    erreurs.push(await comptes.authentifier(email, mdp).catch((e) => e));
  }
  assert.equal(erreurs[0].code, 'IDENTIFIANTS_INVALIDES');
  assert.deepEqual(erreurs[1], erreurs[0]);
  assert.deepEqual(erreurs[2], erreurs[0]);
  assert.equal(magasin.lire().utilisateurs.find((u) => u.email === 'demandeur1@helpdesk.example').derniereConnexion, null);
});
