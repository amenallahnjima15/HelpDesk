// Service de démonstration (maquette/services/demonstration.js) et
// comptes.authentifier vus par la connexion : pannes, réinitialisation,
// horloge, liste des comptes du panneau.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { creerServiceDemonstration, MOT_DE_PASSE_DEMO } from '../../main/webapp/ressources/js/maquette/services/demonstration.js';
import { creerServiceComptes } from '../../main/webapp/ressources/js/maquette/services/comptes.js';
import { creerMagasin } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { creerServeur } from '../../main/webapp/ressources/js/maquette/serveur.js';
import { creerChangements } from '../../main/webapp/ressources/js/maquette/changements.js';
import { CLE_REGLAGES } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';

const T0 = '2026-12-08T10:00:00.000Z';
const stockageFactice = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
function environnement() {
  const stockageMagasin = stockageFactice();
  const changements = creerChangements({ canal: null });
  const horloge = creerHorloge({ heureReelle: () => Date.parse(T0), stockage: stockageFactice() });
  const magasin = creerMagasin({ stockage: stockageMagasin, horloge, cible: null });
  const serveur = creerServeur({ latence: 0, attendre: async () => {}, reglages: magasin.reglages });
  return {
    magasin,
    horloge,
    stockageMagasin,
    changements,
    demonstration: creerServiceDemonstration({ magasin, serveur, horloge, changements }),
    comptes: creerServiceComptes({ magasin, serveur, horloge }),
  };
}

test('état initial : instant de la maquette, aucun décalage, aucune panne', () => {
  const { demonstration } = environnement();
  assert.deepEqual(demonstration.etat(), { instant: T0, decalageMin: 0, pannes: { serveur: false, rapports: false }, rapportsLents: false, complementaires: true });
});

test('horloge : +15 min, +1 h, +1 jour, puis retour à l\'heure réelle', () => {
  const { demonstration } = environnement();
  assert.equal(demonstration.avancerHorloge(15).decalageMin, 15);
  assert.equal(demonstration.avancerHorloge(60).decalageMin, 75);
  const e = demonstration.avancerHorloge(1440);
  assert.equal(e.decalageMin, 1515);
  assert.equal(e.instant, '2026-12-09T11:15:00.000Z');
  assert.deepEqual(demonstration.remettreHorloge(), { instant: T0, decalageMin: 0, pannes: { serveur: false, rapports: false }, rapportsLents: false, complementaires: true });
  assert.throws(() => demonstration.avancerHorloge(1.5), TypeError);
});

test('panne serveur : la connexion est refusée avec SERVEUR_INDISPONIBLE, puis rétablie', async () => {
  const { demonstration, comptes } = environnement();
  assert.equal(demonstration.definirPanne('serveur', true).pannes.serveur, true);
  await assert.rejects(comptes.authentifier('demandeur1@helpdesk.example', MOT_DE_PASSE_DEMO), { code: 'SERVEUR_INDISPONIBLE' });
  demonstration.definirPanne('serveur', false);
  assert.equal((await comptes.authentifier('demandeur1@helpdesk.example', MOT_DE_PASSE_DEMO)).role, 'DEMANDEUR');
});

test('pannes rangées dans les réglages du magasin (DF-22) ; panne inconnue refusée', () => {
  const { demonstration, magasin } = environnement();
  demonstration.definirPanne('rapports', true);
  assert.deepEqual(magasin.reglages.lire().pannes, { serveur: false, rapports: true });
  assert.throws(() => demonstration.definirPanne('base', true), RangeError);
});

test('réinitialiser : jeu recréé à l\'heure réelle, horloge remise à zéro, pannes conservées', () => {
  const { demonstration, magasin } = environnement();
  demonstration.avancerHorloge(120);
  demonstration.definirPanne('rapports', true);
  magasin.modifier((d) => {
    d.tickets.length = 0;
    d.utilisateurs[0].actif = false;
  });
  const e = demonstration.reinitialiser();
  assert.equal(e.decalageMin, 0);
  assert.equal(e.instant, T0);
  assert.equal(e.pannes.rapports, true);
  const d = magasin.lire();
  assert.equal(d.tickets.length, 40);
  assert.equal(d.utilisateurs[0].actif, true);
});

test('comptes du panneau : les dix comptes du jeu, nom, rôle, équipe ; jamais de mot de passe', () => {
  const { demonstration } = environnement();
  const comptes = demonstration.listerComptes();
  assert.equal(comptes.length, 10);
  assert.deepEqual(comptes[0], { email: 'admin@helpdesk.example', nomComplet: 'Sami Bouaziz', role: 'ADMINISTRATEUR', roleLibelle: 'Administrateur', equipe: null, actif: true });
  assert.equal(comptes.find((c) => c.email === 'tech.reseau@helpdesk.example').equipe, 'Réseau et systèmes');
  assert.deepEqual(comptes.map((c) => c.role).sort(), ['ADMINISTRATEUR', 'DEMANDEUR', 'DEMANDEUR', 'DEMANDEUR', 'DEMANDEUR', 'RESPONSABLE', 'TECHNICIEN', 'TECHNICIEN', 'TECHNICIEN', 'TECHNICIEN']);
  assert.doesNotMatch(JSON.stringify(comptes), new RegExp(MOT_DE_PASSE_DEMO));
});

test('connexion : compte inconnu, inactif, mot de passe faux -> exactement le même message (ENF-SEC-07)', async () => {
  const { comptes, magasin } = environnement();
  magasin.modifier((d) => {
    d.utilisateurs.find((u) => u.email === 'demandeur4@helpdesk.example').actif = false;
  });
  const echecs = [];
  for (const [email, mdp] of [['inconnu@helpdesk.example', MOT_DE_PASSE_DEMO], ['demandeur4@helpdesk.example', MOT_DE_PASSE_DEMO], ['demandeur1@helpdesk.example', 'mauvais']]) {
    echecs.push(await comptes.authentifier(email, mdp).then(() => null, (e) => e));
  }
  for (const e of echecs) {
    assert.equal(e.code, 'IDENTIFIANTS_INVALIDES');
    assert.equal(e.message, 'Adresse électronique ou mot de passe incorrect.');
  }
});

test('DF-06 : fonctions complémentaires montrées par défaut, y compris valeur absente des réglages', () => {
  const { demonstration, stockageMagasin } = environnement();
  assert.equal(demonstration.etat().complementaires, true);
  stockageMagasin.setItem(CLE_REGLAGES, JSON.stringify({ pannes: { serveur: false } }));
  assert.equal(demonstration.etat().complementaires, true);
});

test('DF-06 : definirComplementaires(false) persiste sous la même clé, puis true les rétablit', () => {
  const { demonstration, stockageMagasin } = environnement();
  assert.equal(demonstration.definirComplementaires(false).complementaires, false);
  assert.equal(JSON.parse(stockageMagasin.getItem(CLE_REGLAGES)).complementaires, false);
  demonstration.definirPanne('serveur', true); // la panne conserve le réglage
  assert.equal(demonstration.etat().complementaires, false);
  assert.equal(demonstration.definirComplementaires(true).complementaires, true);
});

test('actions du panneau : chacune émet un changement, écouté par surveillerChangements', () => {
  const { demonstration } = environnement();
  const recus = [];
  const arreter = demonstration.surveillerChangements((origine) => recus.push(origine));
  demonstration.avancerHorloge(60);
  demonstration.remettreHorloge();
  demonstration.definirPanne('rapports', true);
  demonstration.definirComplementaires(false);
  demonstration.reinitialiser();
  arreter();
  demonstration.avancerHorloge(15);
  assert.deepEqual(recus, ['horloge', 'horloge', 'pannes', 'complementaires', 'donnees']);
});

test('DF-06 : le gabarit pose hidden sur [data-complementaire] quand le réglage est décoché', async () => {
  const { appliquerComplementaires } = await import('../../main/webapp/ressources/js/maquette/gabarit.js');
  const elements = [{ hidden: false }, { hidden: false }];
  const racine = { querySelectorAll: (selecteur) => (selecteur === '[data-complementaire]' ? elements : []) };
  appliquerComplementaires(racine, false);
  assert.deepEqual(elements.map((e) => e.hidden), [true, true]);
  appliquerComplementaires(racine, true);
  assert.deepEqual(elements.map((e) => e.hidden), [false, false]);
  // Masqué sans trou : retiré du flux par gabarit.css.
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../../main/webapp/ressources/css/gabarit.css', import.meta.url), 'utf8');
  assert.match(css, /\[data-complementaire\]\[hidden\]\s*\{\s*display: none !important;/);
});
