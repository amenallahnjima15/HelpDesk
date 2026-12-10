// Serveur simulé (maquette/serveur.js) : latence de 150 à 400 ms, pannes
// « serveur » et « rapports » persistantes, erreurs métier transmises.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { creerServeur } from '../../main/webapp/ressources/js/maquette/serveur.js';
import { creerMagasin, CLE_MAGASIN } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { creerServiceTickets } from '../../main/webapp/ressources/js/maquette/services/tickets.js';

const stockageFactice = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const reglagesFactices = () => {
  let v = {};
  return { lire: () => v, ecrire: (x) => { v = JSON.parse(JSON.stringify(x)); } };
};
const sansAttente = async () => {};

/** Générateur pseudo-aléatoire déterministe (congruence linéaire), dans [0, 1[. */
const generateur = (graine) => {
  let x = graine;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
};

test('latence tirée dans [150, 400] ms avec le générateur injecté', async () => {
  const durees = [];
  const attendre = async (ms) => { durees.push(ms); };
  for (const [valeur, attendu] of [[0, 150], [0.5, 275], [0.999999, 400]]) {
    durees.length = 0;
    await creerServeur({ aleatoire: () => valeur, attendre }).appeler(() => 'ok');
    assert.deepEqual(durees, [attendu]);
  }
  durees.length = 0;
  const s = creerServeur({ aleatoire: generateur(42), attendre });
  for (let i = 0; i < 200; i += 1) await s.appeler(() => i);
  assert.ok(durees.every((ms) => Number.isInteger(ms) && ms >= 150 && ms <= 400), String(durees));
  assert.ok(new Set(durees).size > 50);
});

test('latence fixe injectable (0 ms en test) ; la promesse rend la valeur de l\'opération', async () => {
  const durees = [];
  const s = creerServeur({ latence: 0, attendre: async (ms) => { durees.push(ms); } });
  assert.deepEqual(await s.appeler(() => ({ a: 1 })), { a: 1 });
  assert.deepEqual(durees, [0]);
});

test('vraie temporisation : la réponse n\'arrive qu\'après la latence', async () => {
  const s = creerServeur({ latence: 30 });
  const debut = performance.now();
  await s.appeler(() => null);
  assert.ok(performance.now() - debut >= 25);
});

test('panne serveur : rejet SERVEUR_INDISPONIBLE avant toute exécution ; levée : retour à la normale', async () => {
  const s = creerServeur({ latence: 0, attendre: sansAttente, reglages: reglagesFactices() });
  let executions = 0;
  s.definirPanne('serveur', true);
  await assert.rejects(s.appeler(() => { executions += 1; }), { code: 'SERVEUR_INDISPONIBLE' });
  await assert.rejects(s.appeler(() => { executions += 1; }, { rapports: true }), { code: 'SERVEUR_INDISPONIBLE' });
  assert.equal(executions, 0);
  s.definirPanne('serveur', false);
  await s.appeler(() => { executions += 1; });
  assert.equal(executions, 1);
});

test('panne rapports : seules les opérations de reporting sont rejetées (REPORTING_INDISPONIBLE)', async () => {
  const s = creerServeur({ latence: 0, attendre: sansAttente });
  s.definirPanne('rapports', true);
  await assert.rejects(s.appeler(() => 1, { rapports: true }), { code: 'REPORTING_INDISPONIBLE', message: 'Service de reporting indisponible' });
  assert.equal(await s.appeler(() => 2), 2);
  assert.deepEqual(s.pannes(), { serveur: false, rapports: true });
  assert.throws(() => s.definirPanne('base', true), RangeError);
});

test('l\'état des pannes persiste dans les réglages : une autre page le retrouve', async () => {
  const reglages = reglagesFactices();
  creerServeur({ latence: 0, attendre: sansAttente, reglages }).definirPanne('serveur', true);
  const autrePage = creerServeur({ latence: 0, attendre: sansAttente, reglages });
  assert.deepEqual(autrePage.pannes(), { serveur: true, rapports: false });
  await assert.rejects(autrePage.appeler(() => 1), { code: 'SERVEUR_INDISPONIBLE' });
});

test('erreurs : refus métier transmis avec son code ; autre erreur -> ERREUR_INTERNE', async () => {
  const s = creerServeur({ latence: 0, attendre: sansAttente });
  const metier = { code: 'CONFLIT_VERSION', regle: 'RG-TIC-08', message: 'Rechargez la fiche.' };
  await assert.rejects(s.appeler(() => { throw metier; }), metier);
  await assert.rejects(s.appeler(() => { throw new TypeError('x is undefined'); }), { code: 'ERREUR_INTERNE' });
});

test('panne serveur pendant une action sur un ticket : rejet et magasin inchangé', async () => {
  const stockage = stockageFactice();
  const horloge = creerHorloge({ heureReelle: () => Date.parse('2026-12-08T10:00:00.000Z'), stockage: stockageFactice() });
  const magasin = creerMagasin({ stockage, horloge, cible: null });
  const serveur = creerServeur({ latence: 0, attendre: sansAttente, reglages: magasin.reglages });
  const tickets = creerServiceTickets({ magasin, serveur, horloge });
  const responsable = { id: 2 };
  const nouveau = magasin.lire().tickets.find((t) => t.statut === 'NOUVEAU' && t.equipeId === 1);
  const avant = stockage.getItem(CLE_MAGASIN);

  serveur.definirPanne('serveur', true);
  await assert.rejects(
    tickets.agir(responsable, nouveau.reference, 'affecter', { technicienId: 3, versionAttendue: nouveau.version }),
    { code: 'SERVEUR_INDISPONIBLE' },
  );
  await assert.rejects(tickets.declarer({ id: 7 }, {}), { code: 'SERVEUR_INDISPONIBLE' });
  assert.equal(stockage.getItem(CLE_MAGASIN), avant);

  serveur.definirPanne('serveur', false);
  const fiche = await tickets.agir(responsable, nouveau.reference, 'affecter', { technicienId: 3, versionAttendue: nouveau.version });
  assert.equal(fiche.statut, 'AFFECTE');
  assert.notEqual(stockage.getItem(CLE_MAGASIN), avant);
});

// Étape 17 (défaut ROB-3) : une requête envoyée après l'expiration de la session
// était exécutée (ticket écrit), puis la page suivante renvoyait à la connexion.
// Le filtre de session branché par gabarit.js (AuthentificationFilter, 7.3) est
// consulté à chaque requête, avant l'opération.
test('filtre de session : requête refusée -> opération jamais exécutée, réponse jamais rendue', async () => {
  const serveur = creerServeur({ latence: 0, attendre: sansAttente });
  let executee = false;
  serveur.brancherFiltre(() => false);
  const issue = await Promise.race([
    serveur.appeler(() => { executee = true; return 'écrit'; }).then(() => 'réponse', () => 'rejet'),
    new Promise((fin) => setTimeout(() => fin('en attente'), 50)),
  ]);
  assert.equal(executee, false);
  assert.equal(issue, 'en attente'); // la redirection vers /connexion est en cours : la page ne réagit pas
});

test('filtre de session : requête admise -> opération exécutée ; sans filtre (tests) : exécutée', async () => {
  const serveur = creerServeur({ latence: 0, attendre: sansAttente });
  assert.equal(await serveur.appeler(() => 1), 1);
  let consultations = 0;
  serveur.brancherFiltre(() => { consultations += 1; return true; });
  assert.equal(await serveur.appeler(() => 2), 2);
  assert.equal(await serveur.appeler(() => 3, { rapports: true }), 3);
  assert.equal(consultations, 2);
});

test('filtre de session : panne « serveur » d\'abord (serveur injoignable), filtre ensuite', async () => {
  const serveur = creerServeur({ latence: 0, attendre: sansAttente });
  let consultations = 0;
  serveur.brancherFiltre(() => { consultations += 1; return true; });
  serveur.definirPanne('serveur', true);
  await assert.rejects(serveur.appeler(() => 1), { code: 'SERVEUR_INDISPONIBLE' });
  assert.equal(consultations, 0);
});
