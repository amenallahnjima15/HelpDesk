// Accueil (PG-02, étape 7) : service maquette/services/accueil.js, paramètres
// de liste (noyau/adresse.js), cohérence de la vue accueil.html.
//
// Cœur de l'étape : chaque compteur vaut exactement le nombre de lignes de la
// liste qu'il ouvre, calculé par un appel indépendant au service de cette liste.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { RACINE_WEBAPP } from '../../../outils-maquette/serveur.mjs';
import {
  creerServiceAccueil,
  ADRESSES_COMPTEURS,
  ADRESSES_LISTES,
  ADRESSE_ESCALADES,
  LIGNES_PAR_LISTE,
  ROLES_GRAPHIQUES,
  ADRESSES_PRIORITAIRES,
} from '../../main/webapp/ressources/js/maquette/services/accueil.js';
import { voitTicket } from '../../main/webapp/ressources/js/domaine/permissions.js';
import { creerServiceTickets } from '../../main/webapp/ressources/js/maquette/services/tickets.js';
import { creerServiceSupervision } from '../../main/webapp/ressources/js/maquette/services/supervision.js';
import { creerServiceReferentiels } from '../../main/webapp/ressources/js/maquette/services/referentiels.js';
import { creerServiceDemonstration } from '../../main/webapp/ressources/js/maquette/services/demonstration.js';
import { creerMagasin, CLE_MAGASIN } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { creerServeur } from '../../main/webapp/ressources/js/maquette/serveur.js';
import { creerChangements } from '../../main/webapp/ressources/js/maquette/changements.js';
import { filtresDeListe, adresseDeListe, ADRESSE_LISTE } from '../../main/webapp/ressources/js/noyau/adresse.js';
import { estActif, Role, Priorite } from '../../main/webapp/ressources/js/domaine/enumerations.js';
import {
  comparerInstants, evolutionTickets, tauxRespectResolution, tauxRespectPeriode, tendance,
} from '../../main/webapp/ressources/js/domaine/sla.js';

const T0 = '2026-12-08T10:00:00.000Z';
const COMPTES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((id) => ({ id }));

const stockageFactice = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

function environnement() {
  const stockage = stockageFactice();
  const horloge = creerHorloge({ heureReelle: () => Date.parse(T0), stockage: stockageFactice() });
  const magasin = creerMagasin({ stockage, horloge, cible: null });
  const serveur = creerServeur({ latence: 0, attendre: async () => {}, reglages: magasin.reglages });
  // Compte les appels au serveur simulé : un seul par tableau de bord.
  const compteur = { appels: 0 };
  const serveurCompte = { ...serveur, appeler: (...a) => ((compteur.appels += 1), serveur.appeler(...a)) };
  const changements = creerChangements({ canal: null });
  const deps = { magasin, serveur, horloge, changements };
  return {
    stockage,
    horloge,
    magasin,
    serveur,
    compteur,
    changements,
    accueil: creerServiceAccueil({ ...deps, serveur: serveurCompte }),
    tickets: creerServiceTickets(deps),
    supervision: creerServiceSupervision({ magasin, serveur, horloge }),
    referentiels: creerServiceReferentiels({ magasin, serveur }),
    demonstration: creerServiceDemonstration(deps),
  };
}

/** Valeur attendue d'un compteur : appel indépendant au service de la liste qu'il ouvre. */
async function valeurIndependante(env, utilisateur, adresse) {
  const [chemin, requete = ''] = adresse.split('#', 1)[0].split('?');
  if (chemin === ADRESSE_LISTE) return (await env.tickets.rechercher(utilisateur, filtresDeListe(adresse))).total;
  if (adresse === ADRESSE_ESCALADES) return (await env.supervision.ticketsEscalades(utilisateur)).length;
  const p = Object.fromEntries(new URLSearchParams(requete));
  if (chemin === '/app/admin/utilisateurs') return (await env.referentiels.listerUtilisateurs(utilisateur, p)).total;
  if (chemin === '/app/admin/equipes') return (await env.referentiels.listerEquipes(utilisateur, p)).length;
  if (chemin === '/app/admin/categories') return (await env.referentiels.listerCategories(utilisateur, p)).length;
  throw new Error(`adresse non prévue : ${adresse}`);
}

/* ---------- noyau/adresse.js : filtresDeListe et adresseDeListe ---------- */

/** Filtres d'une adresse de liste sans paramètre (étape 8 : texte, entités et page en plus). */
const SANS_FILTRE = Object.freeze({
  vue: null, statuts: [], priorites: [], etatSla: null, escalade: false, texte: null, categorie: null, equipe: null, technicien: null, page: null,
});

test('adresse : filtresDeListe et adresseDeListe sont réciproques', () => {
  const adresses = [
    ...Object.values(ADRESSES_COMPTEURS).flatMap((r) => Object.values(r)),
    ...Object.values(ADRESSES_LISTES).flatMap((r) => Object.values(r)),
  ].filter((a) => a.startsWith(`${ADRESSE_LISTE}?`) || a === ADRESSE_LISTE);
  assert.ok(adresses.length >= 12);
  for (const a of adresses) assert.equal(adresseDeListe(filtresDeListe(a)), a, a);
  const filtres = { ...SANS_FILTRE, vue: 'tous', statuts: ['NOUVEAU', 'AFFECTE'], priorites: ['HAUTE'], etatSla: 'DEPASSE' };
  assert.deepEqual(filtresDeListe(adresseDeListe(filtres)), filtres);
  assert.equal(adresseDeListe({}), '/app/tickets');
  assert.deepEqual(filtresDeListe('/app/tickets'), SANS_FILTRE);
});

test('adresse : statut et priorite répétables, sans doublon, dans l\'ordre de l\'énumération', () => {
  const f = filtresDeListe('/app/tickets?statut=REOUVERT&statut=NOUVEAU&statut=NOUVEAU&priorite=BASSE&priorite=CRITIQUE');
  assert.deepEqual(f.statuts, ['NOUVEAU', 'REOUVERT']);
  assert.deepEqual(f.priorites, ['CRITIQUE', 'BASSE']);
});

test('adresse : une valeur inconnue est ignorée (PG-03)', () => {
  const f = filtresDeListe('/app/tickets?vue=autre&statut=INCONNU&statut=RESOLU&priorite=urgente&etatSla=ROUGE');
  assert.deepEqual(f, { ...SANS_FILTRE, statuts: ['RESOLU'] });
  assert.equal(adresseDeListe({ vue: 'x', statuts: ['X', 'CLOS'], etatSla: 'Y' }), '/app/tickets?statut=CLOS');
});

test('adresse : l\'ordre des paramètres est sans effet ; le fragment est ignoré', () => {
  const a = filtresDeListe('/app/tickets?statut=AFFECTE&etatSla=A_RISQUE&vue=tous&statut=NOUVEAU#haut');
  const b = filtresDeListe('/app/tickets?vue=tous&statut=NOUVEAU&statut=AFFECTE&etatSla=A_RISQUE');
  assert.deepEqual(a, b);
  assert.equal(adresseDeListe(a), adresseDeListe(b));
});

/* ---------- Vue accueil.html et ADRESSES_COMPTEURS ---------- */

const VUE = readFileSync(path.join(RACINE_WEBAPP, 'WEB-INF', 'vues', 'accueil.html'), 'utf8');
const html = (texte) => texte.replaceAll('&amp;', '&');

/** Liens data-compteur de la bande d'un rôle : clé -> adresse. */
function compteursDeLaVue(role) {
  const debut = VUE.indexOf(`<div class="bande-compteurs" data-roles="${role}">`);
  assert.ok(debut >= 0, role);
  const fin = VUE.indexOf('<div class="accueil-listes"', debut);
  const bloc = VUE.slice(debut, fin < 0 ? VUE.indexOf('</div>\n    </div>', debut) : fin);
  return Object.fromEntries([...bloc.matchAll(/data-compteur="([^"]+)"[^>]*href="([^"]+)"/g)].map((m) => [m[1], html(m[2])]));
}

const memeListe = (a, b) => (a.startsWith(ADRESSE_LISTE) ? assert.deepEqual(filtresDeListe(a), filtresDeListe(b)) : assert.equal(a, b));

test('vue : les clés data-compteur de chaque rôle sont celles de ADRESSES_COMPTEURS, avec la même adresse', () => {
  assert.deepEqual(Object.keys(ADRESSES_COMPTEURS).sort(), Object.keys(Role).sort());
  for (const role of Object.keys(ADRESSES_COMPTEURS)) {
    const vue = compteursDeLaVue(role);
    assert.deepEqual(Object.keys(vue).sort(), Object.keys(ADRESSES_COMPTEURS[role]).sort(), role);
    for (const [cle, adresse] of Object.entries(ADRESSES_COMPTEURS[role])) memeListe(vue[cle], adresse);
  }
});

test('vue : chaque « Voir tout » ouvre la liste dont l\'accueil montre les premières lignes', () => {
  const sections = [...VUE.matchAll(/<section class="liste-accueil[^"]*"[\s\S]*?<\/section>/g)].map((m) => m[0]);
  const trouves = {};
  for (const s of sections) {
    const cle = s.match(/data-liste="([^"]+)"/)?.[1];
    if (!cle) continue;
    trouves[cle] = html(s.match(/class="liste-accueil-tout" href="([^"]+)"/)[1]);
  }
  const attendus = Object.assign({}, ...Object.values(ADRESSES_LISTES));
  assert.deepEqual(Object.keys(trouves).sort(), Object.keys(attendus).sort());
  for (const [cle, adresse] of Object.entries(attendus)) memeListe(trouves[cle], adresse);
});

test('vue : titre, salutation, bouton de déclaration, répartition complémentaire, modèles de ligne', () => {
  assert.match(VUE, /<h1>Accueil<\/h1>/);
  assert.match(VUE, /Bonjour, <span data-session-champ="prenom"><\/span>\./);
  // Refonte R8 : icône « plus » décorative (aria-hidden) devant le libellé, comme la référence.
  assert.match(VUE, /<a class="bouton-principal[^"]*" href="\/app\/tickets\/nouveau">(<svg class="icone" aria-hidden="true" focusable="false">.*?<\/svg>)?Déclarer un ticket<\/a>/);
  assert.match(VUE, /<section class="[^"]*repartition" data-complementaire/);
  for (const cle of ['aTraiter', 'aValider', 'dernieresDemandes', 'escalades']) assert.match(VUE, new RegExp(`<template data-modele="${cle}">`));
  for (const phrase of [
    'Aucune demande à valider.',
    'Vous n\'avez encore déclaré aucun ticket.',
    'Aucun ticket à traiter. Les tickets qui vous sont affectés apparaîtront ici.',
    'Aucun ticket escaladé.',
  ]) assert.ok(VUE.includes(phrase), phrase);
});

/* ---------- Égalité compteur = liste ouverte ---------- */

test('égalité : pour les 10 comptes, à l\'instant du chargement, à +3 h et à +1 jour, chaque compteur vaut sa liste', async () => {
  const env = environnement();
  for (const [libelle, avance] of [['chargement', 0], ['+3 h', 180], ['+1 jour', 1440 - 180]]) {
    if (avance) env.horloge.avancer(avance);
    for (const u of COMPTES) {
      const t = await env.accueil.tableauDeBord(u);
      for (const [cle, adresse] of Object.entries(ADRESSES_COMPTEURS[t.role])) {
        assert.equal(t.compteurs[cle], await valeurIndependante(env, u, adresse), `${libelle}, compte ${u.id}, ${cle}`);
      }
      if (t.role === 'RESPONSABLE') {
        assert.equal(t.compteurs.aRisque, (await env.supervision.ticketsARisque(u)).length, `${libelle} : Q06`);
        assert.equal(t.compteurs.depasses, (await env.supervision.ticketsDepasses(u)).length, `${libelle} : Q07`);
        const r = t.repartition;
        const somme = (barres) => barres.reduce((s, b) => s + b.nombre, 0);
        const q10 = await env.supervision.compterTicketsActifs(u);
        const actifs = env.magasin.lire().tickets.filter((x) => estActif(x.statut)).length;
        assert.equal(somme(r.parStatut), actifs, libelle);
        assert.equal(somme(r.parPriorite), actifs, libelle);
        assert.equal(r.total, actifs);
        assert.equal(r.total, q10.total);
        for (const barre of [...r.parStatut, ...r.parPriorite]) {
          assert.equal(barre.nombre, (await env.tickets.rechercher(u, filtresDeListe(barre.adresse))).total, `${libelle}, barre ${barre.cle}`);
        }
      }
    }
  }
});

test('valeurs connues à l\'instant du chargement : responsable et administrateur', async () => {
  const env = environnement();
  const resp = await env.accueil.tableauDeBord({ id: 2 });
  assert.equal(resp.compteurs.nonAffectes, 6);
  const admin = await env.accueil.tableauDeBord({ id: 1 });
  assert.deepEqual(admin.compteurs, { administrateurs: 1, responsables: 1, techniciens: 4, demandeurs: 4, equipes: 3, categories: 8 });
  assert.deepEqual(admin.listes, {});
});

test('l\'horloge fait évoluer « À risque » et « Dépassés » sans écriture', async () => {
  const env = environnement();
  const avant = (await env.accueil.tableauDeBord({ id: 2 })).compteurs;
  const donnees = env.stockage.getItem(CLE_MAGASIN);
  env.horloge.avancer(1440);
  const apres = (await env.accueil.tableauDeBord({ id: 2 })).compteurs;
  assert.notDeepEqual([avant.aRisque, avant.depasses], [apres.aRisque, apres.depasses]);
  assert.ok(apres.depasses > avant.depasses);
  assert.equal(env.stockage.getItem(CLE_MAGASIN), donnees);
});

/* ---------- Listes ---------- */

test('listes : 5 lignes au plus, dans l\'ordre de la liste « Voir tout »', async () => {
  const env = environnement();
  for (const u of COMPTES) {
    const t = await env.accueil.tableauDeBord(u);
    for (const [cle, liste] of Object.entries(t.listes)) {
      assert.ok(liste.lignes.length <= LIGNES_PAR_LISTE, `${u.id} ${cle}`);
      assert.equal(liste.lignes.length, Math.min(liste.total, LIGNES_PAR_LISTE));
      const adresse = ADRESSES_LISTES[t.role][cle];
      const attendues = adresse === ADRESSE_ESCALADES
        ? await env.supervision.ticketsEscalades(u)
        : (await env.tickets.rechercher(u, filtresDeListe(adresse))).lignes;
      assert.deepEqual(liste.lignes.map((l) => l.reference), attendues.slice(0, LIGNES_PAR_LISTE).map((l) => l.reference), `${u.id} ${cle}`);
    }
  }
});

test('technicien : « À traiter en premier » = charge, par échéance de résolution, plafonnée à 5', async () => {
  const env = environnement();
  const t = await env.accueil.tableauDeBord({ id: 6 });
  const { lignes, total } = t.listes.aTraiter;
  assert.equal(total, 6);
  assert.equal(lignes.length, 5);
  for (const l of lignes) assert.ok(['AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'REOUVERT'].includes(l.statut));
  for (let i = 1; i < lignes.length; i += 1) {
    assert.ok(comparerInstants(lignes[i - 1].resolution.echeance, lignes[i].resolution.echeance) <= 0);
  }
  for (const l of lignes) assert.ok(Number.isFinite(l.jauge.consomme) && l.jauge.seuil > 0 && l.jauge.seuil < 1);
  assert.equal(t.equipe.nom.length > 0, true);
});

test('demandeur : dernières demandes, les plus récentes d\'abord ; à valider avec la limite de contestation', async () => {
  const env = environnement();
  const t = await env.accueil.tableauDeBord({ id: 7 });
  const d = t.listes.dernieresDemandes.lignes;
  assert.equal(d.length, 5);
  for (let i = 1; i < d.length; i += 1) assert.ok(comparerInstants(d[i - 1].dateCreation, d[i].dateCreation) >= 0);
  const [v] = t.listes.aValider.lignes;
  assert.equal(v.statut, 'RESOLU');
  assert.equal(Date.parse(v.limiteValidation) - Date.parse(v.resolution.date), 7 * 24 * 3600 * 1000); // RG-CLO-02
  assert.equal(v.delaiValidationEchu, false);
  env.horloge.avancer(8 * 1440);
  const [echu] = (await env.accueil.tableauDeBord({ id: 7 })).listes.aValider.lignes;
  assert.equal(echu.delaiValidationEchu, true);
});

test('responsable : escaladés, les plus anciens d\'abord (RG-ESC-07)', async () => {
  const env = environnement();
  const { lignes } = (await env.accueil.tableauDeBord({ id: 2 })).listes.escalades;
  assert.ok(lignes.length >= 1);
  for (const l of lignes) assert.equal(l.escalade, true);
  for (let i = 1; i < lignes.length; i += 1) assert.ok(comparerInstants(lignes[i - 1].dateEscalade, lignes[i].dateEscalade) <= 0);
});

/* ---------- Cloisonnement ---------- */

test('cloisonnement : un demandeur ne compte que ses tickets', async () => {
  const env = environnement();
  const donnees = env.magasin.lire();
  for (const id of [7, 8, 9, 10]) {
    const t = await env.accueil.tableauDeBord({ id });
    const siens = donnees.tickets.filter((x) => x.demandeurId === id);
    assert.equal(t.compteurs.enCours, siens.filter((x) => estActif(x.statut)).length);
    assert.equal(t.compteurs.aValider, siens.filter((x) => x.statut === 'RESOLU').length);
    assert.equal(t.listes.dernieresDemandes.total, siens.length);
    for (const l of [...t.listes.dernieresDemandes.lignes, ...t.listes.aValider.lignes]) assert.equal(l.demandeur.id, id);
  }
});

test('cloisonnement : chaque rôle ne reçoit que son tableau de bord', async () => {
  const env = environnement();
  for (const u of COMPTES) {
    const t = await env.accueil.tableauDeBord(u);
    const role = env.magasin.lire().utilisateurs.find((x) => x.id === u.id).role;
    assert.equal(t.role, role);
    assert.deepEqual(Object.keys(t.compteurs).sort(), Object.keys(ADRESSES_COMPTEURS[role]).sort());
    assert.deepEqual(Object.keys(t.listes).sort(), Object.keys(ADRESSES_LISTES[role]).sort());
    assert.equal('repartition' in t, role === 'RESPONSABLE');
    assert.equal('equipe' in t, role === 'TECHNICIEN');
  }
  // Le rôle vient du compte du magasin, jamais de l'appelant.
  const t = await env.accueil.tableauDeBord({ id: 7, role: 'RESPONSABLE' });
  assert.equal(t.role, 'DEMANDEUR');
  await assert.rejects(env.accueil.tableauDeBord({ id: 999 }));
});

/* ---------- Serveur simulé ---------- */

test('un seul appel au serveur par tableau de bord', async () => {
  const env = environnement();
  for (const u of COMPTES) {
    env.compteur.appels = 0;
    await env.accueil.tableauDeBord(u);
    assert.equal(env.compteur.appels, 1, `compte ${u.id}`);
  }
});

test('panne « Serveur » : rejet SERVEUR_INDISPONIBLE, magasin inchangé', async () => {
  const env = environnement();
  env.magasin.lire();
  const avant = env.stockage.getItem(CLE_MAGASIN);
  env.serveur.definirPanne('serveur', true);
  for (const u of COMPTES) {
    await assert.rejects(env.accueil.tableauDeBord(u), (e) => e.code === 'SERVEUR_INDISPONIBLE');
  }
  assert.equal(env.stockage.getItem(CLE_MAGASIN), avant);
  env.serveur.definirPanne('serveur', false);
  await assert.doesNotReject(env.accueil.tableauDeBord({ id: 2 }));
});

/* ---------- Signal de changement ---------- */

test('signal : une écriture d\'un service et une action du panneau préviennent l\'accueil', async () => {
  const env = environnement();
  const recus = [];
  const arreter = env.accueil.surveillerChangements((origine) => recus.push(origine));
  await env.tickets.declarer({ id: 7 }, {
    titre: 'Messagerie bloquée pour tout le service',
    description: 'Plus aucun courriel ne part ni n’arrive depuis dix minutes pour tout le service.',
    categorieId: 4,
    impact: 'ELEVE',
    urgence: 'ELEVEE',
  });
  await assert.rejects(env.tickets.declarer({ id: 7 }, { titre: 'abc' })); // refus : aucun signal
  env.demonstration.reinitialiser();
  arreter();
  env.demonstration.avancerHorloge(60);
  assert.deepEqual(recus, ['donnees', 'donnees']);
});

/* ---------- Graphiques de l'accueil (refonte R8) ---------- */

test('graphiques : calculés par le domaine sur les seuls tickets visibles du compte ; aucun pour l\'administrateur', async () => {
  const env = environnement();
  const donnees = env.magasin.lire();
  const maintenant = env.horloge.maintenant();
  for (const u of COMPTES) {
    const t = await env.accueil.tableauDeBord(u);
    const compte = donnees.utilisateurs.find((x) => x.id === u.id);
    if (!ROLES_GRAPHIQUES.includes(t.role)) {
      assert.equal(t.graphiques, undefined, `${u.id}`);
      continue;
    }
    const visibles = donnees.tickets.filter((x) => voitTicket(compte, x));
    const attendue = evolutionTickets(visibles, maintenant);
    assert.deepEqual(t.graphiques.evolution.jours.map(({ jour, crees, resolus }) => ({ jour, crees, resolus })), attendue.jours, `${u.id}`);
    assert.equal(t.graphiques.evolution.totalCrees, attendue.totalCrees);
    assert.equal(t.graphiques.evolution.jours.length, 7);
    assert.match(t.graphiques.evolution.du, /^\d{2}\/\d{2}\/\d{4}$/);
    assert.match(t.graphiques.evolution.jours[0].libelle, /^\d{2}\/\d{2}$/);
    assert.deepEqual(t.graphiques.respect, tauxRespectResolution(visibles, maintenant), `${u.id}`);
  }
  assert.deepEqual([...ROLES_GRAPHIQUES].sort(), ['DEMANDEUR', 'RESPONSABLE', 'TECHNICIEN']);
});

/* ---------- Refonte 9 écrans, phase 2 (D-02, D-03) ---------- */

test('graphiques : taux sur 7 jours, 7 jours précédents et tendance, par le domaine (D-03)', async () => {
  const env = environnement();
  const donnees = env.magasin.lire();
  const maintenant = env.horloge.maintenant();
  for (const u of COMPTES) {
    const t = await env.accueil.tableauDeBord(u);
    if (!t.graphiques) continue;
    const compte = donnees.utilisateurs.find((x) => x.id === u.id);
    const visibles = donnees.tickets.filter((x) => voitTicket(compte, x));
    const actuel = tauxRespectPeriode(visibles, maintenant, 7);
    const precedent = tauxRespectPeriode(visibles, maintenant, 7, 1);
    assert.deepEqual(t.graphiques.periode, { actuel, precedent, tendance: tendance(actuel.taux, precedent.taux) }, `${u.id}`);
  }
});

test('technicien : « Tickets prioritaires » vaut, par priorité, la liste qu\'il ouvre (DF-26)', async () => {
  const env = environnement();
  assert.deepEqual(Object.keys(ADRESSES_PRIORITAIRES), Object.keys(Priorite));
  for (const adresse of Object.values(ADRESSES_PRIORITAIRES)) {
    const f = filtresDeListe(adresse);
    assert.equal(f.vue, 'mes-tickets');
    assert.deepEqual(f.statuts, ['AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'REOUVERT']);
    assert.equal(f.priorites.length, 1);
    assert.equal(adresseDeListe(f), adresse);
  }
  for (const u of COMPTES) {
    const t = await env.accueil.tableauDeBord(u);
    if (t.role !== 'TECHNICIEN') {
      assert.equal(t.prioritaires, undefined, `${u.id}`);
      continue;
    }
    assert.deepEqual(Object.keys(t.prioritaires), Object.keys(Priorite));
    for (const [code, adresse] of Object.entries(ADRESSES_PRIORITAIRES)) {
      assert.equal(t.prioritaires[code], await valeurIndependante(env, u, adresse), `${u.id} ${code}`);
    }
    // Somme des priorités = la liste « À traiter en premier » entière.
    assert.equal(Object.values(t.prioritaires).reduce((s, n) => s + n, 0), t.listes.aTraiter.total);
  }
});

test('vue : chaque ligne de « Tickets prioritaires » porte l\'adresse de ADRESSES_PRIORITAIRES', () => {
  const liens = Object.fromEntries([...VUE.matchAll(/data-prioritaire="([^"]+)"[^>]*href="([^"]+)"/g)].map((m) => [m[1], html(m[2])]));
  assert.deepEqual(Object.keys(liens), Object.keys(Priorite));
  for (const [code, adresse] of Object.entries(ADRESSES_PRIORITAIRES)) memeListe(liens[code], adresse);
});
