// Étape 8 — liste des tickets, quatre vues (PG-03, décision DF-28) :
// paramètres GET (noyau/adresse.js), service rechercher (vues, statuts par
// défaut, tri, filtres, pages, choix, refus), lignes (B3, B4, B8),
// « M'attribuer » (succès, conflit TF-10, panne), égalité compteur = liste,
// titres des vues (B9) et volume (ENF-PER-01, 02).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

import { creerServiceTickets, LIGNES_PAR_PAGE, MESSAGE_TEXTE_TROP_LONG } from '../../main/webapp/ressources/js/maquette/services/tickets.js';
import { creerServiceAccueil, ADRESSES_COMPTEURS } from '../../main/webapp/ressources/js/maquette/services/accueil.js';
import { creerMagasin, CLE_MAGASIN } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { creerJeu, contexteDomaine, enregistrerResultat } from '../../main/webapp/ressources/js/maquette/donnees/jeu-demonstration.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { creerServeur } from '../../main/webapp/ressources/js/maquette/serveur.js';
import { creerChangements } from '../../main/webapp/ressources/js/maquette/changements.js';
import {
  filtresDeListe, adresseDeListe, ADRESSE_LISTE, LIBELLES_VUES, VUES_LISTE, VUE_PAR_DEFAUT,
} from '../../main/webapp/ressources/js/noyau/adresse.js';
import { appliquerAction } from '../../main/webapp/ressources/js/domaine/cycle-de-vie.js';
import { comparerInstants, ajouterMinutes } from '../../main/webapp/ressources/js/domaine/sla.js';
import { StatutTicket, Priorite, EtatSla } from '../../main/webapp/ressources/js/domaine/enumerations.js';
import {
  MESSAGE_CONFLIT, MESSAGE_INDISPONIBLE, texteAttribution, texteEchecMiseAJour, adresseFiche, PERIODE_RAFRAICHISSEMENT_MS,
} from '../../main/webapp/ressources/js/pages/tickets-liste.js';

const RACINE_WEBAPP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../main/webapp');
const lire = (relatif) => readFileSync(path.join(RACINE_WEBAPP, relatif), 'utf8');

const T0 = '2026-12-08T10:00:00.000Z';
const ADMIN = { id: 1 };
const RESP = { id: 2 };
const PROX1 = { id: 3 };
const PROX2 = { id: 4 };
const RESEAU = { id: 5 };
const APPLIS = { id: 6 };
const DEM1 = { id: 7 };
const COMPTES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((id) => ({ id }));
const ROLES = { 1: 'ADMINISTRATEUR', 2: 'RESPONSABLE', 3: 'TECHNICIEN', 4: 'TECHNICIEN', 5: 'TECHNICIEN', 6: 'TECHNICIEN', 7: 'DEMANDEUR', 8: 'DEMANDEUR', 9: 'DEMANDEUR', 10: 'DEMANDEUR' };

const stockageFactice = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

/** Environnement isolé : stockage factice, horloge fixe, serveur sans latence qui compte ses appels. */
function environnement({ creerJeu: jeu } = {}) {
  const stockage = stockageFactice();
  const horloge = creerHorloge({ heureReelle: () => Date.parse(T0), stockage: stockageFactice() });
  const magasin = creerMagasin({ stockage, horloge, cible: null, ...(jeu ? { creerJeu: jeu } : {}) });
  const brut = creerServeur({ latence: 0, attendre: async () => {}, reglages: magasin.reglages });
  const compteur = { appels: 0 };
  const serveur = { ...brut, appeler: (...a) => ((compteur.appels += 1), brut.appeler(...a)) };
  const changements = creerChangements({ canal: null });
  const deps = { magasin, serveur, horloge, changements };
  return { stockage, horloge, magasin, serveur: brut, compteur, tickets: creerServiceTickets(deps), accueil: creerServiceAccueil(deps) };
}

/** Recherche d'après une adresse, comme la page (filtresDeListe). */
const parAdresse = (env, u, adresse) => env.tickets.rechercher(u, filtresDeListe(adresse));
const croissant = (valeurs) => valeurs.every((v, i) => i === 0 || comparerInstants(valeurs[i - 1], v) <= 0);
const refs = (r) => r.lignes.map((l) => l.reference);

/** Toutes les lignes d'une liste, page après page. */
async function toutesLesLignes(env, u, filtres) {
  const premiere = await env.tickets.rechercher(u, filtres, 1);
  const lignes = [...premiere.lignes];
  for (let p = 2; p <= premiere.pages; p += 1) lignes.push(...(await env.tickets.rechercher(u, filtres, p)).lignes);
  return lignes;
}

/* ---------- noyau/adresse.js ---------- */

test('adresse : texte, categorie, equipe, technicien et page lus et réécrits ; réciprocité', () => {
  const a = '/app/tickets?vue=tous&statut=NOUVEAU&priorite=HAUTE&etatSla=A_RISQUE&texte=wi-fi+salle&categorie=3&equipe=2&technicien=5&page=2';
  const f = filtresDeListe(a);
  assert.deepEqual(f, {
    vue: 'tous', statuts: ['NOUVEAU'], priorites: ['HAUTE'], etatSla: 'A_RISQUE', escalade: false, texte: 'wi-fi salle', categorie: 3, equipe: 2, technicien: 5, page: 2,
  });
  assert.equal(adresseDeListe(f), a);
  // Ordre indifférent, blancs du texte retirés.
  const b = filtresDeListe('/app/tickets?page=2&technicien=5&equipe=2&categorie=3&texte=++wi-fi+salle+&etatSla=A_RISQUE&priorite=HAUTE&statut=NOUVEAU&vue=tous');
  assert.deepEqual(b, f);
  // Caractères spéciaux du texte : encodés puis relus à l'identique (TF-28).
  const special = { vue: 'tous', texte: "l'imprimante; & = ?" };
  assert.equal(filtresDeListe(adresseDeListe(special)).texte, special.texte);
  // Page 1 conservée ; page négative ou nulle rendue telle quelle (le service la ramène, B6).
  assert.equal(adresseDeListe(filtresDeListe('/app/tickets?vue=tous&page=1')), '/app/tickets?vue=tous&page=1');
  assert.equal(filtresDeListe('/app/tickets?page=0').page, 0);
  assert.equal(filtresDeListe('/app/tickets?page=-1').page, -1);
});

test('adresse : valeurs inconnues ou illisibles ignorées (PG-03)', () => {
  const f = filtresDeListe('/app/tickets?vue=autre&texte=&categorie=abc&equipe=0&technicien=-4&page=deux&statut=FERME');
  assert.deepEqual([f.vue, f.texte, f.categorie, f.equipe, f.technicien, f.page, f.statuts], [null, null, null, null, null, null, []]);
  assert.equal(filtresDeListe('/app/tickets?page=1.5').page, null);
  assert.equal(adresseDeListe({ vue: 'tous', categorie: 'x', equipe: -1, technicien: 0, page: 'p', texte: '   ' }), '/app/tickets?vue=tous');
});

test('adresse : libellés des vues = entrées du menu (9.1, DF-28 B9) ; vue par défaut mes-demandes', () => {
  const entete = lire('WEB-INF/vues/commun/entete.html');
  assert.equal(VUE_PAR_DEFAUT, 'mes-demandes');
  assert.deepEqual(Object.keys(LIBELLES_VUES), [...VUES_LISTE]);
  for (const vue of VUES_LISTE) {
    assert.match(entete, new RegExp(`<a href="${adresseDeListe({ vue }).replace('?', '\\?')}">${LIBELLES_VUES[vue]}</a>`), vue);
  }
  assert.deepEqual(Object.values(LIBELLES_VUES), ['Mes demandes', 'Mes tickets', 'File de mon équipe', 'Tous les tickets']);
});

/* ---------- rechercher : vues, accès, statuts par défaut, tri ---------- */

test('B1 : vue absente ou inconnue -> mes-demandes, pour chaque rôle', async () => {
  const env = environnement();
  for (const u of COMPTES) {
    for (const adresse of ['/app/tickets', '/app/tickets?vue=inconnue']) {
      const r = await parAdresse(env, u, adresse);
      assert.deepEqual([r.vue, r.requete, r.libelleVue], ['mes-demandes', 'Q03', 'Mes demandes'], `${u.id} ${adresse}`);
    }
  }
});

test('B1 : vue d\'un autre rôle refusée par le service (ACCES_REFUSE), pour chaque rôle', async () => {
  const env = environnement();
  const permises = { ADMINISTRATEUR: ['mes-demandes'], DEMANDEUR: ['mes-demandes'], RESPONSABLE: ['mes-demandes', 'tous'], TECHNICIEN: ['mes-demandes', 'mes-tickets', 'file-equipe'] };
  for (const u of COMPTES) {
    for (const vue of VUES_LISTE) {
      const appel = env.tickets.rechercher(u, { vue });
      if (permises[ROLES[u.id]].includes(vue)) await assert.doesNotReject(appel, `${u.id} ${vue}`);
      else await assert.rejects(appel, { code: 'ACCES_REFUSE' }, `${u.id} ${vue}`);
    }
  }
});

test('B2 : statuts par défaut de chaque vue quand l\'adresse n\'en donne aucun', async () => {
  const env = environnement();
  const d = env.magasin.lire().tickets;
  const statutsDe = async (u, vue) => new Set((await toutesLesLignes(env, u, { vue })).map((l) => l.statut));
  // mes-demandes et tous : tous les statuts.
  assert.equal((await env.tickets.rechercher(DEM1, { vue: 'mes-demandes' })).total, d.filter((t) => t.demandeurId === DEM1.id).length);
  assert.equal((await env.tickets.rechercher(RESP, { vue: 'tous' })).total, 40);
  assert.ok((await statutsDe(RESP, 'tous')).has('CLOS'));
  // mes-tickets : tous sauf Clos et Annulé.
  for (const u of [PROX1, PROX2, RESEAU, APPLIS]) {
    const attendus = d.filter((t) => t.technicienId === u.id && !['CLOS', 'ANNULE'].includes(t.statut));
    const r = await env.tickets.rechercher(u, { vue: 'mes-tickets' });
    assert.equal(r.total, attendus.length, `technicien ${u.id}`);
    const vus = await statutsDe(u, 'mes-tickets');
    assert.ok(!vus.has('CLOS') && !vus.has('ANNULE'));
  }
  // file-equipe : Nouveau seulement, sans filtre de statut affiché (statut demandé ignoré).
  const file = await env.tickets.rechercher(PROX1, { vue: 'file-equipe', statuts: ['CLOS'], etatSla: 'DEPASSE' });
  assert.ok(file.lignes.every((l) => l.statut === 'NOUVEAU'));
  assert.deepEqual([file.filtresAppliques.statuts, file.filtresAppliques.etatSla, file.choix.statuts, file.choix.etatsSla], [[], null, [], []]);
  assert.equal(file.total, d.filter((t) => t.statut === 'NOUVEAU' && t.equipeId === 1).length);
});

test('tri : RG-AFF-08 pour file-equipe et mes-tickets ; DF-22 (récents d\'abord) pour mes-demandes et tous', async () => {
  const env = environnement();
  for (const u of [PROX1, PROX2, RESEAU, APPLIS]) {
    const file = await toutesLesLignes(env, u, { vue: 'file-equipe' });
    assert.ok(croissant(file.map((l) => l.priseEnCharge.echeance)), `file ${u.id}`);
    const mes = await toutesLesLignes(env, u, { vue: 'mes-tickets' });
    assert.ok(croissant(mes.map((l) => l.resolution.echeance)), `mes-tickets ${u.id}`);
  }
  for (const [u, vue] of [[DEM1, 'mes-demandes'], [RESP, 'tous'], [PROX1, 'mes-demandes']]) {
    const lignes = await toutesLesLignes(env, u, { vue });
    assert.ok(croissant(lignes.map((l) => l.dateCreation).reverse()), `${vue} ${u.id}`);
  }
  // TF-07 : la file de proximité est triée par échéance de prise en charge.
  const r = await env.tickets.rechercher(PROX1, { vue: 'file-equipe' });
  assert.equal(r.requete, 'Q04');
  assert.ok(r.total >= 2);
});

/* ---------- rechercher : filtres ---------- */

test('chaque filtre seul, puis combinés, dans la vue « tous » (EF-TIC-04, EF-TIC-05)', async () => {
  const env = environnement();
  const d = env.magasin.lire();
  const nb = (f) => d.tickets.filter(f).length;
  const total = async (filtres) => (await env.tickets.rechercher(RESP, { vue: 'tous', ...filtres })).total;
  assert.equal(await total({ statuts: ['EN_ATTENTE'] }), nb((t) => t.statut === 'EN_ATTENTE'));
  assert.equal(await total({ statuts: ['NOUVEAU', 'AFFECTE'] }), nb((t) => ['NOUVEAU', 'AFFECTE'].includes(t.statut)));
  assert.equal(await total({ priorites: ['BASSE'] }), nb((t) => t.priorite === 'BASSE'));
  assert.equal(await total({ categorie: 2 }), nb((t) => t.categorieId === 2));
  assert.equal(await total({ equipe: 1 }), nb((t) => t.equipeId === 1));
  assert.equal(await total({ technicien: 3 }), nb((t) => t.technicienId === 3));
  assert.equal(await total({ etatSla: 'DEPASSE' }), (await env.accueil.tableauDeBord(RESP)).compteurs.depasses);
  assert.equal(await total({ texte: 'imprimante' }), nb((t) => /imprimante/i.test(t.titre)));
  // Combinés : l'intersection.
  const combine = { statuts: ['EN_COURS', 'AFFECTE', 'NOUVEAU'], priorites: ['HAUTE', 'MOYENNE'], equipe: 1 };
  assert.equal(await total(combine), nb((t) => combine.statuts.includes(t.statut) && combine.priorites.includes(t.priorite) && t.equipeId === 1));
  const r = await env.tickets.rechercher(RESP, { vue: 'tous', statuts: ['EN_COURS'], priorites: ['HAUTE'], etatSla: 'A_RISQUE', technicien: 6 });
  assert.ok(r.lignes.every((l) => l.statut === 'EN_COURS' && l.priorite === 'HAUTE' && l.resolution.etat === 'A_RISQUE' && l.technicien.id === 6));
});

test('B5 : équipe et technicien seulement dans la vue « tous » ; catégorie et texte dans toutes', async () => {
  const env = environnement();
  const d = env.magasin.lire();
  const sans = await env.tickets.rechercher(DEM1, { vue: 'mes-demandes' });
  const avec = await env.tickets.rechercher(DEM1, { vue: 'mes-demandes', equipe: 2, technicien: 5 });
  assert.equal(avec.total, sans.total);
  assert.deepEqual([avec.filtresAppliques.equipe, avec.filtresAppliques.technicien], [null, null]);
  const cat = await env.tickets.rechercher(DEM1, { vue: 'mes-demandes', categorie: 2 });
  assert.equal(cat.total, d.tickets.filter((t) => t.demandeurId === DEM1.id && t.categorieId === 2).length);
  const file = await env.tickets.rechercher(PROX1, { vue: 'file-equipe', categorie: 2, priorites: ['MOYENNE', 'BASSE'] });
  assert.ok(file.lignes.every((l) => l.categorie.id === 2 && ['MOYENNE', 'BASSE'].includes(l.priorite)));
});

test('valeurs inconnues ignorées : statut, priorité, état SLA, identifiants inexistants ou d\'un autre rôle', async () => {
  const env = environnement();
  const r = await parAdresse(env, RESP, '/app/tickets?vue=tous&statut=FERME&priorite=URGENTE&etatSla=ROUGE&categorie=99&equipe=42&technicien=7');
  assert.equal(r.total, 40); // technicien=7 : un demandeur, pas un technicien
  assert.equal(r.avecFiltres, false);
  assert.equal(r.resume, '40 tickets');
  const f = r.filtresAppliques;
  assert.deepEqual([f.statuts, f.priorites, f.etatSla, f.categorie, f.equipe, f.technicien], [[], [], null, null, null, null]);
});

test('B5 : texte de 101 caractères non appliqué, message près du champ, autres filtres appliqués', async () => {
  const env = environnement();
  const long = 'é'.repeat(101);
  const r = await env.tickets.rechercher(RESP, { vue: 'tous', texte: long, statuts: ['NOUVEAU'] });
  assert.equal(r.total, env.magasin.lire().tickets.filter((t) => t.statut === 'NOUVEAU').length);
  assert.equal(r.erreurs.texte, MESSAGE_TEXTE_TROP_LONG);
  assert.equal(MESSAGE_TEXTE_TROP_LONG, 'Le texte recherché compte 100 caractères au plus.');
  assert.deepEqual([r.texteSaisi, r.filtresAppliques.texte], [long, null]);
  assert.equal(r.resume, `${r.total} tickets ; statut : Nouveau`);
  // 100 caractères : appliqué.
  const cent = await env.tickets.rechercher(RESP, { vue: 'tous', texte: 'x'.repeat(100) });
  assert.deepEqual([cent.erreurs, cent.filtresAppliques.texte, cent.total], [{}, 'x'.repeat(100), 0]);
});

test('B6 : page hors limites (0, -1, illisible, 99) ; total exact et 20 lignes au plus', async () => {
  const env = environnement();
  for (const [page, attendue] of [[0, 1], [-1, 1], ['deux', 1], [null, 1], [undefined, 1], [2, 2], [99, 2]]) {
    const r = await env.tickets.rechercher(RESP, { vue: 'tous', page });
    assert.equal(r.page, attendue, String(page));
    assert.deepEqual([r.total, r.pages], [40, 2]);
    assert.ok(r.lignes.length <= LIGNES_PAR_PAGE);
  }
  // Par l'adresse, comme la page : page=99 -> dernière page, filtres conservés.
  const r = await parAdresse(env, RESP, '/app/tickets?vue=tous&priorite=MOYENNE&priorite=BASSE&page=99');
  assert.equal(r.page, r.pages);
  assert.ok(r.lignes.every((l) => ['MOYENNE', 'BASSE'].includes(l.priorite)));
  // Une seule page quand la liste est vide.
  const vide = await env.tickets.rechercher(RESP, { vue: 'tous', texte: 'aucun ticket ne porte ce titre', page: 5 });
  assert.deepEqual([vide.total, vide.pages, vide.page, vide.lignes.length], [0, 1, 1, 0]);
  // Pour chaque vue et chaque compte : 20 lignes au plus, total = somme des pages.
  for (const u of COMPTES) {
    for (const vue of VUES_LISTE) {
      let r1;
      try {
        r1 = await env.tickets.rechercher(u, { vue });
      } catch {
        continue; // vue interdite au rôle
      }
      const lignes = await toutesLesLignes(env, u, { vue });
      assert.ok(r1.lignes.length <= 20);
      assert.equal(lignes.length, r1.total, `${u.id} ${vue}`);
      assert.equal(new Set(lignes.map((l) => l.reference)).size, r1.total);
    }
  }
});

test('B7 : résumé et légende citent chaque filtre en toutes lettres (codes du 5.4, libellés DF-13)', async () => {
  const env = environnement();
  const r = await parAdresse(env, RESP, '/app/tickets?vue=tous&etatSla=A_RISQUE');
  assert.equal(r.resume, '3 tickets ; état SLA : À risque');
  assert.equal(r.legende, 'Tous les tickets ; état SLA : À risque');
  const c = await parAdresse(env, RESP, '/app/tickets?vue=tous&statut=NOUVEAU&statut=AFFECTE&priorite=HAUTE&texte=poste&categorie=1&equipe=1&technicien=3');
  assert.deepEqual(c.filtresTexte, [
    `statut : ${StatutTicket.NOUVEAU}, ${StatutTicket.AFFECTE}`,
    `priorité : ${Priorite.HAUTE}`,
    'texte : « poste »',
    'catégorie : Poste de travail',
    'équipe : Assistance de proximité',
    'technicien : Walid Chaabane',
  ]);
  const un = await env.tickets.rechercher(RESP, { vue: 'tous', texte: (await env.tickets.rechercher(RESP, { vue: 'tous' })).lignes[0].reference });
  assert.equal(un.resume.split(' ; ')[0], '1 ticket');
  assert.equal(r.libelleVue, LIBELLES_VUES.tous);
  assert.equal(EtatSla.A_RISQUE, 'À risque');
});

test('choix selon la vue et le rôle (DF-28, B5)', async () => {
  const env = environnement();
  const d = env.magasin.lire();
  const tous = await env.tickets.rechercher(RESP, { vue: 'tous' });
  assert.equal(tous.choix.categories.length, d.categories.length);
  assert.deepEqual(tous.choix.equipes.map((e) => e.nom), [...d.equipes.map((e) => e.nom)].sort((a, b) => a.localeCompare(b, 'fr')));
  assert.equal(tous.choix.techniciens.length, d.utilisateurs.filter((u) => u.role === 'TECHNICIEN').length);
  assert.deepEqual(tous.choix.statuts.map((s) => s.code), Object.keys(StatutTicket));
  assert.deepEqual(tous.choix.priorites.map((s) => s.libelle), Object.values(Priorite));
  assert.deepEqual(tous.choix.etatsSla.map((s) => s.code), Object.keys(EtatSla));
  for (const [u, vue] of [[DEM1, 'mes-demandes'], [ADMIN, 'mes-demandes'], [PROX1, 'mes-tickets'], [PROX1, 'mes-demandes'], [RESP, 'mes-demandes']]) {
    const r = await env.tickets.rechercher(u, { vue });
    assert.deepEqual([r.choix.equipes, r.choix.techniciens], [[], []], `${u.id} ${vue}`);
    assert.equal(r.choix.categories.length, d.categories.length);
    assert.equal(r.choix.statuts.length, 8);
  }
  const file = await env.tickets.rechercher(PROX1, { vue: 'file-equipe' });
  assert.deepEqual([file.choix.statuts, file.choix.etatsSla, file.choix.equipes, file.choix.techniciens], [[], [], [], []]);
  assert.equal(file.choix.priorites.length, 4);
});

test('un seul appel au serveur simulé par affichage (E8)', async () => {
  const env = environnement();
  env.compteur.appels = 0;
  await parAdresse(env, RESP, '/app/tickets?vue=tous&statut=NOUVEAU&page=1');
  assert.equal(env.compteur.appels, 1);
});

/* ---------- Lignes (B3, B4, B8) ---------- */

test('B3 : seconde ligne « Prise en charge avant … » seulement avant le constat (Nouveau, Affecté)', async () => {
  const env = environnement();
  const lignes = await toutesLesLignes(env, RESP, { vue: 'tous' });
  const d = env.magasin.lire();
  for (const l of lignes) {
    const t = d.tickets.find((x) => x.reference === l.reference);
    const attendue = ['NOUVEAU', 'AFFECTE'].includes(t.statut) && !t.datePriseEnCharge;
    assert.equal(l.priseEnChargeAttendue !== null, attendue, l.reference);
    if (attendue) {
      assert.equal(l.priseEnChargeAttendue.texte, `Prise en charge avant ${l.priseEnCharge.echeanceTexte}`);
      assert.match(l.priseEnChargeAttendue.texte, /^Prise en charge avant \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
      assert.ok(['DANS_LES_DELAIS', 'DEPASSE'].includes(l.priseEnChargeAttendue.etat));
      assert.equal(l.priseEnChargeAttendue.etatLibelle, EtatSla[l.priseEnChargeAttendue.etat]);
    }
    // Engagement de résolution partout : état, échéance, jauge.
    assert.ok(l.resolution.etat && l.resolution.echeanceTexte);
    assert.equal(typeof l.jauge.consomme, 'number');
    assert.ok(l.jauge.seuil > 0 && l.jauge.seuil < 1);
    assert.ok(Array.isArray(l.jauge.segmentsSuspendus));
  }
  assert.ok(lignes.some((l) => l.priseEnChargeAttendue !== null));
  assert.ok(lignes.some((l) => l.priseEnChargeAttendue === null));
});

test('jauge : suspension en cours et passée relues dans l\'historique (RG-SLA-06, RG-SLA-07)', async () => {
  const env = environnement();
  const attente = await env.tickets.rechercher(RESP, { vue: 'tous', statuts: ['EN_ATTENTE'] });
  assert.ok(attente.total >= 1);
  for (const l of attente.lignes) {
    assert.equal(l.resolution.etat, 'SUSPENDU');
    assert.ok(l.jauge.segmentsSuspendus.length >= 1, l.reference);
    const [debut, fin] = l.jauge.segmentsSuspendus.at(-1);
    // La suspension en cours commence là où la consommation s'est arrêtée.
    assert.ok(Math.abs(debut - l.jauge.consomme) < 1e-9, l.reference);
    assert.ok(fin > debut);
  }
  // Ticket résolu : consommation = durée nette de résolution / délai (EF-SLA-04).
  const resolus = await env.tickets.rechercher(RESP, { vue: 'tous', statuts: ['RESOLU', 'CLOS'] });
  const d = env.magasin.lire();
  for (const l of resolus.lignes) {
    const t = d.tickets.find((x) => x.reference === l.reference);
    assert.ok(Math.abs(l.jauge.consomme - t.dureeResolutionMin / t.delaiResolutionMin) < 1e-9, l.reference);
  }
});

test('B4 : personne selon la vue ; marque d\'escalade ; version présente', async () => {
  const env = environnement();
  const tous = await toutesLesLignes(env, RESP, { vue: 'tous' });
  for (const l of tous) {
    assert.equal(l.personne.role, 'technicien');
    assert.equal(l.personne.nom, l.technicien ? l.technicien.nomComplet : 'Non affecté');
    assert.equal(typeof l.version, 'number');
    assert.equal(typeof l.escalade, 'boolean');
  }
  assert.ok(tous.some((l) => l.personne.nom === 'Non affecté'));
  assert.ok(tous.some((l) => l.escalade));
  assert.equal((await env.tickets.rechercher(RESP, { vue: 'tous' })).entetePersonne, 'Technicien');
  const demandes = await env.tickets.rechercher(DEM1, { vue: 'mes-demandes' });
  assert.equal(demandes.entetePersonne, 'Technicien');
  for (const vue of ['mes-tickets', 'file-equipe']) {
    const r = await env.tickets.rechercher(PROX1, { vue });
    assert.equal(r.entetePersonne, 'Demandeur');
    assert.ok(r.lignes.every((l) => l.personne.role === 'demandeur' && l.personne.nom === l.demandeur.nomComplet), vue);
  }
});

test('B8 : « M\'attribuer » dans la file seulement, absent quand le domaine l\'interdit (RG-AFF-09)', async () => {
  const env = environnement();
  // Le technicien déclare lui-même un ticket de la catégorie Impression (équipe de proximité).
  await env.tickets.declarer(PROX1, { titre: 'Imprimante de mon bureau en panne', description: 'L’imprimante de mon bureau affiche une erreur de bourrage permanente.', categorieId: 2, impact: 'FAIBLE', urgence: 'FAIBLE' });
  const file = await toutesLesLignes(env, PROX1, { vue: 'file-equipe' });
  const sien = file.find((l) => l.demandeur.id === PROX1.id);
  assert.ok(sien, 'le ticket du technicien est dans la file de son équipe');
  assert.equal(sien.actions.sAttribuer, false);
  assert.ok(file.filter((l) => l !== sien).every((l) => l.actions.sAttribuer === true));
  // Le collègue de la même équipe, lui, peut se l'attribuer.
  const collegue = await toutesLesLignes(env, PROX2, { vue: 'file-equipe' });
  assert.equal(collegue.find((l) => l.reference === sien.reference).actions.sAttribuer, true);
  // Hors de la file : aucune action.
  for (const [u, vue] of [[PROX1, 'mes-tickets'], [PROX1, 'mes-demandes'], [RESP, 'tous'], [DEM1, 'mes-demandes']]) {
    assert.ok((await env.tickets.rechercher(u, { vue })).lignes.every((l) => Object.keys(l.actions).length === 0), `${u.id} ${vue}`);
  }
});

/* ---------- « M'attribuer » : succès, conflit TF-10, panne ---------- */

test('M\'attribuer : succès -> ticket En cours, technicien = acteur, constat de prise en charge ; message et fiche', async () => {
  const env = environnement();
  const avant = await env.accueil.tableauDeBord(PROX1);
  const [ligne] = (await env.tickets.rechercher(PROX1, { vue: 'file-equipe' })).lignes;
  const fiche = await env.tickets.agir(PROX1, ligne.reference, 'sAttribuer', { versionAttendue: ligne.version });
  assert.deepEqual([fiche.statut, fiche.technicien.id, fiche.version], ['EN_COURS', PROX1.id, ligne.version + 1]);
  assert.equal(fiche.priseEnCharge.date, T0);
  assert.ok(['RESPECTE', 'NON_RESPECTE'].includes(fiche.priseEnCharge.etat));
  assert.equal(texteAttribution(fiche), `Ticket ${ligne.reference} attribué : il passe En cours.`);
  assert.equal(adresseFiche(ligne.reference), `/app/tickets/detail?ref=${ligne.reference}`);
  const h = env.magasin.lire().historique.filter((x) => x.ticketId === ligne.id && x.action === 'PRISE_EN_CHARGE');
  assert.equal(h.length, 1);
  // Accueil : « En cours » +1, « File de l'équipe » −1 ; la file ne le montre plus.
  const apres = await env.accueil.tableauDeBord(PROX1);
  assert.equal(apres.compteurs.enCours, avant.compteurs.enCours + 1);
  assert.equal(apres.compteurs.fileEquipe, avant.compteurs.fileEquipe - 1);
  assert.ok(!refs(await env.tickets.rechercher(PROX1, { vue: 'file-equipe' })).includes(ligne.reference));
  assert.ok(refs(await env.tickets.rechercher(PROX1, { vue: 'mes-tickets', statuts: ['EN_COURS'] })).includes(ligne.reference));
});

test('TF-10 : deux techniciens, même lecture de la file ; le second est refusé, un seul technicien', async () => {
  const env = environnement();
  const lecture1 = (await env.tickets.rechercher(PROX1, { vue: 'file-equipe' })).lignes[0];
  const lecture2 = (await env.tickets.rechercher(PROX2, { vue: 'file-equipe' })).lignes.find((l) => l.reference === lecture1.reference);
  assert.equal(lecture2.version, lecture1.version);
  await env.tickets.agir(PROX1, lecture1.reference, 'sAttribuer', { versionAttendue: lecture1.version });
  const donnees = env.stockage.getItem(CLE_MAGASIN);
  await assert.rejects(env.tickets.agir(PROX2, lecture2.reference, 'sAttribuer', { versionAttendue: lecture2.version }), { code: 'CONFLIT_VERSION' });
  assert.equal(env.stockage.getItem(CLE_MAGASIN), donnees); // rien n'est modifié
  const t = env.magasin.lire().tickets.find((x) => x.reference === lecture1.reference);
  assert.deepEqual([t.technicienId, t.statut], [PROX1.id, 'EN_COURS']);
  assert.equal(env.magasin.lire().historique.filter((x) => x.ticketId === t.id && x.action === 'PRISE_EN_CHARGE').length, 1);
  assert.equal(MESSAGE_CONFLIT, 'Ce ticket vient d\'être pris par un autre technicien. La liste a été rechargée.');
});

test('M\'attribuer : panne du serveur -> refus SERVEUR_INDISPONIBLE, rien n\'est écrit', async () => {
  const env = environnement();
  const [ligne] = (await env.tickets.rechercher(PROX1, { vue: 'file-equipe' })).lignes;
  const donnees = env.stockage.getItem(CLE_MAGASIN);
  env.serveur.definirPanne('serveur', true);
  await assert.rejects(env.tickets.agir(PROX1, ligne.reference, 'sAttribuer', { versionAttendue: ligne.version }), { code: 'SERVEUR_INDISPONIBLE' });
  await assert.rejects(env.tickets.rechercher(PROX1, { vue: 'file-equipe' }), { code: 'SERVEUR_INDISPONIBLE' });
  assert.equal(env.stockage.getItem(CLE_MAGASIN), donnees);
  assert.equal(MESSAGE_INDISPONIBLE, 'Le service est momentanément indisponible. Réessayez dans un instant.');
  assert.equal(texteEchecMiseAJour('10:32'), 'Mise à jour impossible ; liste calculée à 10:32.');
  assert.equal(PERIODE_RAFRAICHISSEMENT_MS, 30000);
});

test('M\'attribuer : autre refus du domaine transmis avec son message (RG-AFF-09)', async () => {
  const env = environnement();
  await env.tickets.declarer(PROX1, { titre: 'Imprimante de mon bureau en panne', description: 'L’imprimante de mon bureau affiche une erreur de bourrage permanente.', categorieId: 2, impact: 'FAIBLE', urgence: 'FAIBLE' });
  const sien = (await toutesLesLignes(env, PROX1, { vue: 'file-equipe' })).find((l) => l.demandeur.id === PROX1.id);
  await assert.rejects(env.tickets.agir(PROX1, sien.reference, 'sAttribuer', { versionAttendue: sien.version }), {
    code: 'CONDITION_NON_REMPLIE', message: 'Un technicien ne traite pas un ticket dont il est le demandeur.',
  });
});

/* ---------- Accueil et liste : chaque compteur vaut sa liste (DF-26) ---------- */

test('compteurs : pour les 10 comptes, le total de la liste ouverte égale le compteur', async () => {
  const env = environnement();
  for (const [libelle, avance] of [['chargement', 0], ['+1 h', 60]]) {
    if (avance) env.horloge.avancer(avance);
    for (const u of COMPTES) {
      const t = await env.accueil.tableauDeBord(u);
      for (const [cle, adresse] of Object.entries(ADRESSES_COMPTEURS[t.role])) {
        if (!adresse.startsWith(ADRESSE_LISTE)) continue; // supervision et administration : leurs pages
        const r = await parAdresse(env, u, adresse);
        assert.equal(r.total, t.compteurs[cle], `${libelle}, compte ${u.id}, ${cle}`);
        assert.equal(r.lignes.length, Math.min(t.compteurs[cle], LIGNES_PAR_PAGE));
      }
    }
  }
  // « À risque » du responsable : la liste filtrée le dit dans son résumé.
  const r = await parAdresse(env, RESP, ADRESSES_COMPTEURS.RESPONSABLE.aRisque);
  assert.match(r.resume, /; état SLA : À risque$/);
});

/* ---------- Titres (B9) ---------- */

test('B9 : titre de chaque vue = libellé du menu ; vue HTML : h1 par défaut et <title> de la vue par défaut', async () => {
  const env = environnement();
  for (const [u, vue] of [[DEM1, 'mes-demandes'], [PROX1, 'mes-tickets'], [PROX1, 'file-equipe'], [RESP, 'tous']]) {
    assert.equal((await env.tickets.rechercher(u, { vue })).libelleVue, LIBELLES_VUES[vue]);
  }
  const vue = lire('WEB-INF/vues/tickets/liste.html');
  assert.match(vue, /<h1>Mes demandes<\/h1>/);
  assert.match(vue, /<title>Mes demandes — HelpDesk SLA<\/title>/);
  const controleur = lire('ressources/js/pages/tickets-liste.js');
  assert.match(controleur, /document\.title = `\$\{libelle\} — HelpDesk SLA`/);
});

/* ---------- Vue : structure (E6, ENF-ACC-05) ---------- */

test('vue : table avec caption, th scope="col", lignes par <template> ; filtres GET ; M\'attribuer en POST', () => {
  const vue = lire('WEB-INF/vues/tickets/liste.html');
  assert.match(vue, /<table class="tableau liste-tableau"[^>]*>\s*<caption class="visuellement-masque"/);
  assert.equal((vue.match(/<th scope="col"/g) ?? []).length, 8);
  assert.match(vue, /<template data-modele="ligne">\s*<tr>/);
  assert.match(vue, /<form class="filtres" method="get" action="\/app\/tickets" data-filtres/);
  assert.match(vue, /<form method="post" action="\/app\/tickets\/action" data-formulaire-attribuer>/);
  assert.match(vue, /name="action" value="sAttribuer"/);
  assert.match(vue, /name="versionAttendue"/);
  // Statut et priorité : cases groupées dans un fieldset avec legend ; les filtres C marqués data-complementaire.
  assert.equal((vue.match(/<fieldset class="filtre-panneau">\s*<legend>/g) ?? []).length, 2);
  for (const nom of ['texte', 'categorie', 'equipe', 'technicien', 'etatSla']) {
    const debut = vue.lastIndexOf('<div class="filtre-champ', vue.indexOf(`name="${nom}"`));
    assert.match(vue.slice(debut, debut + 120), /data-complementaire/, nom);
  }
  assert.match(vue, /Aucun ticket\./);
  for (const consigne of ['Vous n\'avez encore déclaré aucun ticket.', 'Les tickets qui vous sont affectés apparaîtront ici.', 'Les nouveaux tickets de l\'équipe arriveront ici.', 'Aucun ticket ne correspond à ces filtres.']) {
    assert.ok(vue.includes(consigne), consigne);
  }
  // Aucun code ni libellé d'énumération recopié dans la vue (DF-13) : options fournies par le service.
  for (const code of ['EN_ATTENTE', 'A_RISQUE', 'CRITIQUE']) assert.ok(!vue.includes(code), code);
});

/* ---------- Volume (ENF-PER-01, ENF-PER-02) ---------- */

/** Jeu de 1 000 tickets construit par le domaine : le jeu du 10.2, puis 960 déclarations et attributions. */
function jeuDeVolume(instant) {
  const donnees = creerJeu(instant);
  const demandeurs = [7, 8, 9, 10];
  const equipeDe = Object.fromEntries(donnees.categories.map((c) => [c.id, c.equipeDefautId]));
  const technicienDe = { 1: [3, 4], 2: [5], 3: [6] };
  const impacts = ['FAIBLE', 'MOYEN', 'ELEVE'];
  const urgences = ['FAIBLE', 'MOYENNE', 'ELEVEE'];
  for (let i = 0; i < 960; i += 1) {
    const creation = ajouterMinutes(instant, -(2 * 1440) + i);
    const auteur = donnees.utilisateurs.find((u) => u.id === demandeurs[i % 4]);
    const categorieId = (i % 8) + 1;
    const r = appliquerAction(null, 'declarer', {
      titre: `Ticket de volume numéro ${i}`, description: 'Ticket créé pour le test de volume de la liste.', categorieId, impact: impacts[i % 3], urgence: urgences[(i >> 1) % 3],
    }, auteur, contexteDomaine(donnees, creation));
    if (r.erreur) throw new Error(r.erreur.message);
    enregistrerResultat(donnees, r);
    if (i % 3 !== 0) {
      const equipe = technicienDe[equipeDe[categorieId]];
      const technicien = donnees.utilisateurs.find((u) => u.id === equipe[i % equipe.length]);
      const prise = appliquerAction(r.ticket, 'sAttribuer', { versionAttendue: r.ticket.version }, technicien, contexteDomaine(donnees, ajouterMinutes(creation, 10)));
      if (prise.erreur) throw new Error(prise.erreur.message);
      enregistrerResultat(donnees, prise);
    }
  }
  return donnees;
}

test('volume : 1 000 tickets, chaque vue répond en moins de 300 ms avec 20 lignes au plus (ENF-PER-01, 02)', async () => {
  const env = environnement({ creerJeu: jeuDeVolume });
  assert.equal(env.magasin.lire().tickets.length, 1000);
  const cas = [
    [DEM1, '/app/tickets?vue=mes-demandes'],
    [PROX1, '/app/tickets?vue=mes-tickets'],
    [PROX1, '/app/tickets?vue=file-equipe'],
    [RESP, '/app/tickets?vue=tous'],
    [RESP, '/app/tickets?vue=tous&statut=EN_COURS&priorite=HAUTE&texte=volume&page=3'],
    [RESP, '/app/tickets?vue=tous&etatSla=DEPASSE&page=99'],
  ];
  for (const [u, adresse] of cas) {
    await parAdresse(env, u, adresse); // première lecture : chauffe
    const debut = performance.now();
    const r = await parAdresse(env, u, adresse);
    const duree = performance.now() - debut;
    assert.ok(duree < 300, `${adresse} : ${duree.toFixed(1)} ms`);
    assert.ok(r.lignes.length <= 20, adresse);
    assert.ok(r.total > 20 || adresse.includes('etatSla') || adresse.includes('file-equipe'), `${adresse} : ${r.total}`);
  }
  assert.equal((await parAdresse(env, RESP, '/app/tickets?vue=tous')).total, 1000);
});

/* ---------- Onglets de statut et menu « … » des lignes (refonte R8) ---------- */

test('R8 onglets de statut : Tous puis six statuts ; chaque nombre = total de la liste que l\'onglet ouvre (DF-26)', async () => {
  const env = environnement();
  for (const [u, filtres] of [[DEM1, { vue: 'mes-demandes' }], [PROX1, { vue: 'mes-tickets' }], [RESP, { vue: 'tous', priorites: ['HAUTE'] }], [RESP, { vue: 'tous', statuts: ['EN_COURS'] }]]) {
    const r = await env.tickets.rechercher(u, filtres);
    assert.deepEqual(r.ongletsStatut.map((o) => o.code), [null, 'NOUVEAU', 'AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'RESOLU', 'CLOS']);
    assert.deepEqual(r.ongletsStatut.slice(1).map((o) => o.libelle), r.ongletsStatut.slice(1).map((o) => StatutTicket[o.code]));
    for (const o of r.ongletsStatut) {
      assert.equal(o.nombre, (await env.tickets.rechercher(u, o.filtres)).total, `${filtres.vue} ${o.code}`);
      assert.deepEqual(o.filtres.statuts, o.code ? [o.code] : []);
      assert.equal(o.filtres.vue, r.vue);
      assert.deepEqual(o.filtres.priorites, r.filtresAppliques.priorites); // autres filtres gardés
      assert.equal(o.filtres.page, null);
    }
    const actifs = r.ongletsStatut.filter((o) => o.actif).map((o) => o.code);
    assert.deepEqual(actifs, filtres.statuts ? filtres.statuts : [null]);
  }
  // Plusieurs statuts filtrés : aucun onglet actif.
  const plusieurs = await env.tickets.rechercher(PROX1, { vue: 'mes-tickets', statuts: ['AFFECTE', 'EN_COURS'] });
  assert.equal(plusieurs.ongletsStatut.filter((o) => o.actif).length, 0);
  // File d'équipe : ni statut ni onglet (DF-28 B5).
  assert.deepEqual((await env.tickets.rechercher(PROX1, { vue: 'file-equipe' })).ongletsStatut, []);
});

test('R8 menu « … » : actionsLigne = actions de la fiche (presenterActions), pour chaque ligne et chaque rôle', async () => {
  const env = environnement();
  for (const [u, vue] of [[DEM1, 'mes-demandes'], [PROX1, 'mes-tickets'], [PROX1, 'file-equipe'], [RESP, 'tous']]) {
    const r = await env.tickets.rechercher(u, { vue });
    assert.ok(r.lignes.length > 0, vue);
    for (const l of r.lignes) {
      const fiche = await env.tickets.detail(u, l.reference);
      assert.deepEqual(l.actionsLigne, fiche.actionsFiche, `${vue} ${l.reference}`);
    }
  }
});
