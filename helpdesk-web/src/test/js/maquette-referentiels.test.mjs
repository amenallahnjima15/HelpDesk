// Service des référentiels (maquette/services/referentiels.js) : comptes,
// équipes, catégories avec Q15, politiques SLA ; lecture selon la matrice 2.4.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { creerServiceReferentiels } from '../../main/webapp/ressources/js/maquette/services/referentiels.js';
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
  return { magasin, referentiels: creerServiceReferentiels({ magasin, serveur }) };
}
const ADMIN = { id: 1 };
const RESP = { id: 2 };
const TECH = { id: 3 };
const DEM = { id: 7 };

test('comptes : administrateur seulement, jamais de mot de passe dans la vue (PG-09)', async () => {
  const { referentiels } = environnement();
  const page = await referentiels.listerUtilisateurs(ADMIN);
  const comptes = page.lignes;
  assert.deepEqual([page.page, page.pages, page.total, page.parPage], [1, 1, 10, 20]);
  assert.equal(comptes.length, 10);
  assert.ok(comptes.every((c) => !('motDePasse' in c) && !('motDePasseHash' in c)));
  assert.deepEqual([...new Set(comptes.map((c) => c.role))], ['DEMANDEUR', 'TECHNICIEN', 'RESPONSABLE', 'ADMINISTRATEUR']);
  assert.equal(comptes.find((c) => c.email === 'tech.reseau@helpdesk.example').equipe.nom, 'Réseau et systèmes');
  for (const u of [RESP, TECH, DEM]) await assert.rejects(referentiels.listerUtilisateurs(u), { code: 'ACCES_REFUSE' });
});

test('équipes : lisibles par tout compte connecté', async () => {
  const { referentiels } = environnement();
  for (const u of [ADMIN, RESP, TECH, DEM]) assert.equal((await referentiels.listerEquipes(u)).length, 3);
  await assert.rejects(referentiels.listerEquipes({ id: 404 }), { code: 'NON_AUTHENTIFIE' });
});

test('catégories : par type puis par nom ; actives seulement à la déclaration (RG-REF-05)', async () => {
  const { referentiels, magasin } = environnement();
  const toutes = await referentiels.listerCategories(DEM);
  assert.equal(toutes.length, 8);
  assert.deepEqual([...new Set(toutes.map((c) => c.type))], ['INCIDENT', 'DEMANDE']);
  assert.ok(toutes.every((c) => !('nbTickets' in c)));
  magasin.modifier((d) => {
    d.categories.find((c) => c.id === 8).actif = false;
  });
  assert.equal((await referentiels.listerCategories(DEM, { actives: true })).length, 7);
});

test('Q15 : nombre de tickets d\'une catégorie, pour l\'administrateur', async () => {
  const { referentiels, magasin } = environnement();
  const d = magasin.lire();
  for (const c of d.categories) {
    assert.equal(await referentiels.compterTicketsCategorie(ADMIN, c.id), d.tickets.filter((t) => t.categorieId === c.id).length, c.nom);
  }
  const liste = await referentiels.listerCategories(ADMIN);
  assert.equal(liste.reduce((s, c) => s + c.nbTickets, 0), 40);
  await assert.rejects(referentiels.compterTicketsCategorie(ADMIN, 99), { code: 'INTROUVABLE' });
  await assert.rejects(referentiels.compterTicketsCategorie(RESP, 1), { code: 'ACCES_REFUSE' });
});

test('politiques SLA : responsable en lecture et administrateur ; de Critique à Basse (PG-12)', async () => {
  const { referentiels } = environnement();
  const p = await referentiels.listerPolitiques(RESP);
  const sansInsecables = (texte) => texte.replace(/ /g, ' '); // format.js : espace insécable U+00A0 avant l'unité, seule remplacée
  assert.deepEqual(p.map((x) => [x.priorite, sansInsecables(x.delaiPriseEnChargeTexte), sansInsecables(x.delaiResolutionTexte), x.seuilAlertePct]), [
    ['CRITIQUE', '30 min', '4 h', 80],
    ['HAUTE', '1 h', '8 h', 80],
    ['MOYENNE', '4 h', '24 h', 80],
    ['BASSE', '8 h', '72 h', 80],
  ]);
  assert.equal((await referentiels.listerPolitiques(ADMIN)).length, 4);
  for (const u of [TECH, DEM]) await assert.rejects(referentiels.listerPolitiques(u), { code: 'ACCES_REFUSE' });
});
