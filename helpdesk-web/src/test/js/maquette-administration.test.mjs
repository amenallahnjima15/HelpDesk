// Administration (étape 14, décision DF-36) : écritures du service des
// référentiels (maquette/services/referentiels.js) pour PG-09 à PG-12.
// Chaque écriture nominale et chaque refus de B2 à B5 ; RG-REF-01 à 08,
// RG-AFF-07, RG-SLA-09 (quatre contraintes), RG-SLA-02 ; TF-23, TF-24, TF-25
// rejoués par les services.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  creerServiceReferentiels, MESSAGES_REFERENTIELS, COMPTES_PAR_PAGE, messageChargeTechnicien, filtresComptes,
} from '../../main/webapp/ressources/js/maquette/services/referentiels.js';
import { creerServiceComptes } from '../../main/webapp/ressources/js/maquette/services/comptes.js';
import { creerServiceTickets } from '../../main/webapp/ressources/js/maquette/services/tickets.js';
import { STATUTS_CHARGE } from '../../main/webapp/ressources/js/maquette/services/selections.js';
import { creerMagasin } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { creerServeur } from '../../main/webapp/ressources/js/maquette/serveur.js';
import { creerChangements } from '../../main/webapp/ressources/js/maquette/changements.js';
import { ajouterMinutes } from '../../main/webapp/ressources/js/domaine/sla.js';
import { estActif } from '../../main/webapp/ressources/js/domaine/enumerations.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lireParametres, adresseAdmin, PHRASE_MASQUEE } from '../../main/webapp/ressources/js/pages/administration.js';
import { MESSAGES_COMPTES, adresseCompte } from '../../main/webapp/ressources/js/pages/admin-utilisateurs.js';
import { MESSAGES_EQUIPES } from '../../main/webapp/ressources/js/pages/admin-equipes.js';
import { MESSAGES_CATEGORIES } from '../../main/webapp/ressources/js/pages/admin-categories.js';
import { messagePolitique } from '../../main/webapp/ressources/js/pages/admin-politiques-sla.js';

const T0 = '2026-12-08T10:00:00.000Z';
const ADMIN = { id: 1 };
const RESP = { id: 2 };
const TECH = { id: 3 };
const DEM = { id: 7 };
const RESEAU = 2; // équipe Réseau et systèmes (10.2)

const stockageFactice = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

/** Environnement isolé : horloge réglable, serveur sans latence, signaux comptés. */
function environnement() {
  const horloge = creerHorloge({ heureReelle: () => Date.parse(T0), stockage: stockageFactice() });
  const magasin = creerMagasin({ stockage: stockageFactice(), horloge, cible: null });
  const serveur = creerServeur({ latence: 0, attendre: async () => {}, reglages: magasin.reglages });
  const changements = creerChangements({ canal: null });
  const signaux = [];
  changements.ecouter((origine) => signaux.push(origine));
  const deps = { magasin, serveur, horloge, changements };
  return {
    horloge, magasin, signaux,
    referentiels: creerServiceReferentiels(deps),
    comptes: creerServiceComptes(deps),
    tickets: creerServiceTickets(deps),
  };
}

/** Refus attendu ; renvoie l'erreur. */
async function refus(promesse) {
  try {
    await promesse;
  } catch (erreur) {
    return erreur;
  }
  throw new Error('refus attendu');
}

const NOUVEAU_TECHNICIEN = Object.freeze({
  nom: 'Ben Salah', prenom: 'Youssef', email: 'Tech.Nouveau@HelpDesk.example', role: 'TECHNICIEN',
  equipeId: String(RESEAU), service: 'Support informatique', telephone: '70 100 299', motDePasse: 'Initial2026',
});

/** Technicien du jeu qui a la plus grande charge, et cette charge. */
function technicienCharge(donnees) {
  const charges = donnees.utilisateurs.filter((u) => u.role === 'TECHNICIEN')
    .map((u) => ({ u, n: donnees.tickets.filter((t) => t.technicienId === u.id && STATUTS_CHARGE.includes(t.statut)).length }))
    .sort((a, b) => b.n - a.n);
  return charges[0];
}

/* ---------- Lectures : pagination et filtres (B2, DF-26) ---------- */

test('comptes : pages de 20, filtres role et etat nettoyés ; « Techniciens » actifs = 4', async () => {
  const { referentiels, magasin } = environnement();
  const techniciens = await referentiels.listerUtilisateurs(ADMIN, { role: 'TECHNICIEN', etat: 'actif' });
  assert.equal(techniciens.total, 4);
  assert.deepEqual(techniciens.filtres, { role: 'TECHNICIEN', etat: 'actif' });
  assert.deepEqual(filtresComptes({ role: 'PIRATE', etat: 'peut-etre', page: '-3' }), { role: null, etat: null, page: null });
  magasin.modifier((d) => {
    for (let i = 0; i < 25; i += 1) {
      d.utilisateurs.push({ ...d.utilisateurs[6], id: 100 + i, email: `lot${i}@helpdesk.example`, nom: `Lot ${String(i).padStart(2, '0')}` });
    }
  });
  const p1 = await referentiels.listerUtilisateurs(ADMIN, {});
  const p2 = await referentiels.listerUtilisateurs(ADMIN, { page: '2' });
  const trop = await referentiels.listerUtilisateurs(ADMIN, { page: '99' });
  assert.deepEqual([p1.total, p1.pages, p1.lignes.length, p2.lignes.length, COMPTES_PAR_PAGE], [35, 2, 20, 15, 20]);
  assert.equal(trop.page, 2, 'page au-delà de la dernière : la dernière');
  assert.equal(new Set([...p1.lignes, ...p2.lignes].map((c) => c.id)).size, 35);
  assert.ok([...p1.lignes, ...p2.lignes].every((c) => !('motDePasse' in c)));
});

/* ---------- Comptes (B2, PG-09) ---------- */

test('TF-25, début : créer un technicien ; il se connecte, il est affectable (PG-06)', async () => {
  const env = environnement();
  const cree = await env.referentiels.creerCompte(ADMIN, NOUVEAU_TECHNICIEN);
  assert.equal(cree.email, 'tech.nouveau@helpdesk.example', 'adresse stockée en minuscules (5.2)');
  assert.deepEqual([cree.role, cree.equipe.nom, cree.actif, cree.id], ['TECHNICIEN', 'Réseau et systèmes', true, 11]);
  assert.equal(cree.dateCreation, T0);
  assert.ok(!('motDePasse' in cree), 'mot de passe jamais renvoyé');
  assert.deepEqual(env.signaux, ['donnees']);
  // Il se connecte avec son mot de passe initial (EF-AUT-01).
  const connecte = await env.comptes.authentifier('TECH.nouveau@helpdesk.example', 'Initial2026');
  assert.equal(connecte.id, 11);
  // Il figure parmi les techniciens proposés à l'affectation d'un ticket Nouveau (PG-06, Q11).
  const fiche = await env.tickets.declarer(DEM, {
    titre: 'Wi-Fi coupé au deuxième étage', description: 'Plus aucun poste ne capte le réseau sans fil depuis ce matin.',
    categorieId: '3', impact: 'MOYEN', urgence: 'MOYENNE',
  });
  const f = await env.tickets.formulaireAction(RESP, fiche.reference, 'affecter');
  assert.ok(f.choix.techniciens.some((t) => t.id === 11 && t.charge === 0));
});

test('création : chaque champ contrôlé (PG-09, RG-REF-02, RG-REF-03), rien n\'est écrit', async () => {
  const env = environnement();
  const avant = env.magasin.lire();
  const e = await refus(env.referentiels.creerCompte(ADMIN, {
    nom: '', prenom: 'x'.repeat(61), email: 'pas-une-adresse', role: 'CHEF', service: 's'.repeat(81), telephone: '0'.repeat(21), motDePasse: 'court',
  }));
  assert.equal(e.code, 'VALIDATION');
  assert.deepEqual(e.champs, {
    nom: MESSAGES_REFERENTIELS.nom,
    prenom: MESSAGES_REFERENTIELS.prenom,
    email: MESSAGES_REFERENTIELS.email,
    role: MESSAGES_REFERENTIELS.role,
    service: MESSAGES_REFERENTIELS.service,
    telephone: MESSAGES_REFERENTIELS.telephone,
    motDePasse: 'Le mot de passe compte au moins 8 caractères, dont une lettre et un chiffre.',
  });
  // RG-REF-03 : équipe obligatoire pour un technicien, active ; absente pour les autres rôles.
  const sansEquipe = await refus(env.referentiels.creerCompte(ADMIN, { ...NOUVEAU_TECHNICIEN, equipeId: '' }));
  assert.equal(sansEquipe.champs.equipeId, MESSAGES_REFERENTIELS.equipeTechnicien);
  const inconnue = await refus(env.referentiels.creerCompte(ADMIN, { ...NOUVEAU_TECHNICIEN, equipeId: '99' }));
  assert.equal(inconnue.champs.equipeId, MESSAGES_REFERENTIELS.equipeActive);
  const demandeurAvecEquipe = await refus(env.referentiels.creerCompte(ADMIN, { ...NOUVEAU_TECHNICIEN, role: 'DEMANDEUR' }));
  assert.equal(demandeurAvecEquipe.champs.equipeId, MESSAGES_REFERENTIELS.equipeHorsTechnicien);
  const demandeur = await env.referentiels.creerCompte(ADMIN, { ...NOUVEAU_TECHNICIEN, role: 'DEMANDEUR', equipeId: '' });
  assert.equal(demandeur.equipe, null);
  assert.equal(env.magasin.lire().utilisateurs.length, avant.utilisateurs.length + 1, 'seule la création valide est écrite');
});

test('RG-REF-01 : adresse unique sans distinction de casse (création et modification)', async () => {
  const env = environnement();
  const e = await refus(env.referentiels.creerCompte(ADMIN, { ...NOUVEAU_TECHNICIEN, email: 'DEMANDEUR1@HELPDESK.EXAMPLE' }));
  assert.equal(e.code, 'DOUBLON');
  assert.equal(e.message, 'Cette adresse est déjà utilisée.');
  assert.deepEqual(e.champs, { email: 'Cette adresse est déjà utilisée.' });
  const f = await env.referentiels.formulaireCompte(ADMIN, 8);
  const saisie = { ...f.compte, equipeId: '' };
  assert.equal((await refus(env.referentiels.modifierCompte(ADMIN, 8, { ...saisie, email: 'Demandeur1@helpdesk.example' }))).code, 'DOUBLON');
  // Sa propre adresse, autrement écrite : acceptée.
  const modifie = await env.referentiels.modifierCompte(ADMIN, 8, { ...saisie, email: 'DEMANDEUR2@helpdesk.example', telephone: '71 000 000' });
  assert.deepEqual([modifie.email, modifie.telephone], ['demandeur2@helpdesk.example', '71 000 000']);
});

test('modification : le mot de passe ne change pas ; formulaire sans mot de passe', async () => {
  const env = environnement();
  const f = await env.referentiels.formulaireCompte(ADMIN, 7);
  assert.ok(!('motDePasse' in f.compte));
  assert.deepEqual(f.roles.map((r) => r.code), ['DEMANDEUR', 'TECHNICIEN', 'RESPONSABLE', 'ADMINISTRATEUR']);
  assert.deepEqual(f.equipes.map((e) => e.id), [1, 2, 3]);
  await env.referentiels.modifierCompte(ADMIN, 7, { ...f.compte, nom: 'Mabrouki', equipeId: '', motDePasse: 'Autre2026' });
  const u = env.magasin.lire().utilisateurs.find((x) => x.id === 7);
  assert.deepEqual([u.nom, u.motDePasse], ['Mabrouki', 'Demo2026']);
  assert.equal((await refus(env.referentiels.formulaireCompte(ADMIN, 404))).code, 'INTROUVABLE');
});

test('TF-25, fin : désactiver un technicien qui a des tickets actifs -> refus avec leur nombre (RG-AFF-07)', async () => {
  const env = environnement();
  const { u, n } = technicienCharge(env.magasin.lire());
  assert.ok(n >= 2);
  const f = await env.referentiels.formulaireCompte(ADMIN, u.id);
  assert.equal(f.compte.ticketsActifs, n);
  const e = await refus(env.referentiels.desactiverCompte(ADMIN, u.id));
  assert.equal(e.code, 'CONDITION_NON_REMPLIE');
  assert.equal(e.regle, 'RG-AFF-07');
  assert.equal(e.message, `Ce technicien a ${n} tickets actifs : réaffectez-les avant de le désactiver.`);
  assert.equal(messageChargeTechnicien(1), 'Ce technicien a 1 ticket actif : réaffectez-les avant de le désactiver.');
  assert.equal(env.magasin.lire().utilisateurs.find((x) => x.id === u.id).actif, true);
  assert.deepEqual(env.signaux, []);
  // Changer son équipe ou son rôle : refusé de même.
  const saisie = { ...f.compte, equipeId: String(f.compte.equipe.id) };
  const autreEquipe = String(f.compte.equipe.id === 1 ? 2 : 1);
  assert.equal((await refus(env.referentiels.modifierCompte(ADMIN, u.id, { ...saisie, equipeId: autreEquipe }))).champs.equipeId,
    messageChargeTechnicien(n, 'changer son équipe'));
  assert.equal((await refus(env.referentiels.modifierCompte(ADMIN, u.id, { ...saisie, role: 'DEMANDEUR', equipeId: '' }))).champs.role,
    messageChargeTechnicien(n, 'changer son rôle'));
  // Même équipe : le reste se modifie.
  assert.equal((await env.referentiels.modifierCompte(ADMIN, u.id, { ...saisie, telephone: '70 999 999' })).telephone, '70 999 999');
});

test('désactivation puis activation ; compte inactif : ni connexion (même message) ni affectation', async () => {
  const env = environnement();
  const cree = await env.referentiels.creerCompte(ADMIN, NOUVEAU_TECHNICIEN);
  const desactive = await env.referentiels.desactiverCompte(ADMIN, cree.id);
  assert.equal(desactive.actif, false);
  const echec = await refus(env.comptes.authentifier(NOUVEAU_TECHNICIEN.email, NOUVEAU_TECHNICIEN.motDePasse));
  const mauvais = await refus(env.comptes.authentifier('demandeur1@helpdesk.example', 'Faux2026'));
  assert.deepEqual([echec.code, echec.message], [mauvais.code, mauvais.message], 'EF-AUT-01 : même message');
  const fiche = await env.tickets.declarer(DEM, {
    titre: 'Wi-Fi coupé au deuxième étage', description: 'Plus aucun poste ne capte le réseau sans fil depuis ce matin.',
    categorieId: '3', impact: 'MOYEN', urgence: 'MOYENNE',
  });
  const f = await env.tickets.formulaireAction(RESP, fiche.reference, 'affecter');
  assert.ok(!f.choix.techniciens.some((t) => t.id === cree.id), 'RG-REF-04, RG-AFF-02');
  assert.equal((await env.referentiels.activerCompte(ADMIN, cree.id)).actif, true);
  assert.equal((await env.comptes.authentifier(NOUVEAU_TECHNICIEN.email, NOUVEAU_TECHNICIEN.motDePasse)).id, cree.id);
});

test('RG-REF-08 : le dernier administrateur actif ne se désactive pas et garde son rôle', async () => {
  const env = environnement();
  const e = await refus(env.referentiels.desactiverCompte(ADMIN, 1));
  assert.deepEqual([e.code, e.regle, e.message], ['CONDITION_NON_REMPLIE', 'RG-REF-08', 'Il doit rester au moins un administrateur actif.']);
  const f = await env.referentiels.formulaireCompte(ADMIN, 1);
  assert.equal(f.compte.dernierAdministrateur, true);
  const role = await refus(env.referentiels.modifierCompte(ADMIN, 1, { ...f.compte, role: 'RESPONSABLE', equipeId: '' }));
  assert.equal(role.champs.role, MESSAGES_REFERENTIELS.dernierAdministrateur);
  // Avec un second administrateur, la désactivation passe.
  const second = await env.referentiels.creerCompte(ADMIN, { ...NOUVEAU_TECHNICIEN, email: 'admin2@helpdesk.example', role: 'ADMINISTRATEUR', equipeId: '' });
  assert.equal((await env.referentiels.desactiverCompte(ADMIN, second.id)).actif, false);
  assert.equal((await refus(env.referentiels.desactiverCompte(ADMIN, 1))).regle, 'RG-REF-08');
});

test('réinitialisation du mot de passe (EF-ADM-02) : RG-REF-02 et confirmation identique', async () => {
  const env = environnement();
  const faible = await refus(env.referentiels.reinitialiserMotDePasse(ADMIN, 7, { motDePasse: 'abcdefgh', confirmation: 'abcdefgh' }));
  assert.equal(faible.code, 'VALIDATION');
  assert.ok(faible.champs.motDePasse);
  const differente = await refus(env.referentiels.reinitialiserMotDePasse(ADMIN, 7, { motDePasse: 'Nouveau2027', confirmation: 'Nouveau2028' }));
  assert.deepEqual(differente.champs, { confirmation: MESSAGES_REFERENTIELS.confirmation });
  const vue = await env.referentiels.reinitialiserMotDePasse(ADMIN, 7, { motDePasse: 'Nouveau2027', confirmation: 'Nouveau2027' });
  assert.ok(!('motDePasse' in vue));
  assert.equal((await env.comptes.authentifier('demandeur1@helpdesk.example', 'Nouveau2027')).id, 7);
  await refus(env.comptes.authentifier('demandeur1@helpdesk.example', 'Demo2026'));
});

test('administrateur seulement (2.4) pour chaque écriture ; compte inconnu -> INTROUVABLE', async () => {
  const env = environnement();
  const ecritures = [
    (u) => env.referentiels.creerCompte(u, NOUVEAU_TECHNICIEN),
    (u) => env.referentiels.modifierCompte(u, 7, {}),
    (u) => env.referentiels.desactiverCompte(u, 7),
    (u) => env.referentiels.activerCompte(u, 7),
    (u) => env.referentiels.reinitialiserMotDePasse(u, 7, {}),
    (u) => env.referentiels.creerEquipe(u, {}),
    (u) => env.referentiels.modifierEquipe(u, 1, {}),
    (u) => env.referentiels.desactiverEquipe(u, 1),
    (u) => env.referentiels.creerCategorie(u, {}),
    (u) => env.referentiels.modifierCategorie(u, 1, {}),
    (u) => env.referentiels.desactiverCategorie(u, 1),
    (u) => env.referentiels.modifierPolitique(u, 'HAUTE', {}),
    (u) => env.referentiels.formulaireCompte(u, 7),
    (u) => env.referentiels.pageEquipes(u),
    (u) => env.referentiels.pageCategories(u),
    (u) => env.referentiels.formulairePolitique(u, 'HAUTE'),
  ];
  for (const u of [RESP, TECH, DEM]) {
    for (const ecriture of ecritures) assert.equal((await refus(ecriture(u))).code, 'ACCES_REFUSE');
  }
  assert.equal((await refus(env.referentiels.desactiverCompte(ADMIN, 404))).code, 'INTROUVABLE');
  assert.deepEqual(env.signaux, []);
});

/* ---------- Équipes (B3, PG-10) ---------- */

test('équipes : création, modification, nom unique sans casse de 2 à 80, niveau 1 ou 2', async () => {
  const env = environnement();
  const e = await refus(env.referentiels.creerEquipe(ADMIN, { nom: 'X', description: 'd'.repeat(256), niveau: '3' }));
  assert.deepEqual(e.champs, { nom: MESSAGES_REFERENTIELS.nomEquipe, description: MESSAGES_REFERENTIELS.description, niveau: MESSAGES_REFERENTIELS.niveau });
  const doublon = await refus(env.referentiels.creerEquipe(ADMIN, { nom: 'RÉSEAU ET SYSTÈMES', niveau: '2' }));
  assert.deepEqual([doublon.code, doublon.champs.nom], ['DOUBLON', MESSAGES_REFERENTIELS.nomEquipeDoublon]);
  const creee = await env.referentiels.creerEquipe(ADMIN, { nom: 'Sécurité', description: 'Pare-feu et comptes à privilèges', niveau: '2' });
  assert.deepEqual([creee.id, creee.niveau, creee.actif, creee.nbTechniciensActifs], [4, 2, true, 0]);
  const modifiee = await env.referentiels.modifierEquipe(ADMIN, 4, { nom: 'Sécurité informatique', description: '', niveau: '1' });
  assert.deepEqual([modifiee.nom, modifiee.niveau], ['Sécurité informatique', 1]);
  const page = await env.referentiels.pageEquipes(ADMIN, { etat: 'actif' });
  assert.deepEqual(page.equipes.map((x) => [x.nom, x.nbTechniciensActifs]),
    [['Assistance de proximité', 2], ['Réseau et systèmes', 1], ['Applications métier', 1], ['Sécurité informatique', 0]]);
});

test('RG-REF-06 : désactivation refusée avec ce qui bloque, en toutes lettres ; acceptée sinon', async () => {
  const env = environnement();
  const d = env.magasin.lire();
  const tickets = d.tickets.filter((t) => t.equipeId === RESEAU && estActif(t.statut)).length;
  const categories = d.categories.filter((c) => c.equipeDefautId === RESEAU && c.actif).length;
  const f = await env.referentiels.formulaireEquipe(ADMIN, RESEAU);
  const e = await refus(env.referentiels.desactiverEquipe(ADMIN, RESEAU));
  assert.deepEqual([e.code, e.regle, e.message], ['CONDITION_NON_REMPLIE', 'RG-REF-06', 'Cette équipe ne peut pas être désactivée.']);
  const pl = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
  assert.deepEqual(e.blocages, [
    '1 technicien actif : changez-les d’équipe ou désactivez leur compte.',
    `${pl(tickets, 'ticket actif', 'tickets actifs')} : transférez-les à une autre équipe ou menez-les à leur résolution.`,
    `${pl(categories, 'catégorie active rattachée', 'catégories actives rattachées')} : rattachez-les à une autre équipe ou désactivez-les.`,
  ]);
  assert.deepEqual(f.equipe.blocages, e.blocages, 'la confirmation montre les mêmes blocages');
  // Équipe neuve, sans rien : désactivée.
  const neuve = await env.referentiels.creerEquipe(ADMIN, { nom: 'Sécurité', niveau: '2' });
  assert.equal((await env.referentiels.desactiverEquipe(ADMIN, neuve.id)).actif, false);
  // Une équipe inactive n'est plus proposée aux comptes ni aux catégories.
  assert.ok(!(await env.referentiels.formulaireCompte(ADMIN)).equipes.some((x) => x.id === neuve.id));
  assert.equal((await refus(env.referentiels.creerCompte(ADMIN, { ...NOUVEAU_TECHNICIEN, equipeId: String(neuve.id) }))).champs.equipeId,
    MESSAGES_REFERENTIELS.equipeActive);
});

/* ---------- Catégories (B4, PG-11, 8.3) ---------- */

test('catégories : VALIDATION et DOUBLON du 8.3 ; création et modification', async () => {
  const env = environnement();
  const e = await refus(env.referentiels.creerCategorie(ADMIN, { nom: 'A', description: 'd'.repeat(256), type: 'PANNE', equipeDefautId: '' }));
  assert.equal(e.code, 'VALIDATION');
  assert.deepEqual(e.champs, {
    nom: MESSAGES_REFERENTIELS.nomCategorie, description: MESSAGES_REFERENTIELS.description,
    type: MESSAGES_REFERENTIELS.type, equipeDefautId: MESSAGES_REFERENTIELS.equipeDefaut,
  });
  const doublon = await refus(env.referentiels.creerCategorie(ADMIN, { nom: 'messagerie', type: 'INCIDENT', equipeDefautId: '3' }));
  assert.deepEqual([doublon.code, doublon.champs.nom], ['DOUBLON', MESSAGES_REFERENTIELS.nomCategorieDoublon]);
  const creee = await env.referentiels.creerCategorie(ADMIN, { nom: 'Téléphonie', description: 'Postes fixes', type: 'INCIDENT', equipeDefautId: '2', actif: true });
  assert.deepEqual([creee.id, creee.typeLibelle, creee.equipeDefaut.nom, creee.nbTickets, creee.typeFige, creee.actif], [9, 'Incident', 'Réseau et systèmes', 0, false, true]);
  // Sans ticket : le type change encore.
  const modifiee = await env.referentiels.modifierCategorie(ADMIN, 9, { nom: 'Téléphonie fixe', description: '', type: 'DEMANDE', equipeDefautId: '1', actif: true });
  assert.deepEqual([modifiee.nom, modifiee.type, modifiee.equipeDefaut.id], ['Téléphonie fixe', 'DEMANDE', 1]);
});

test('RG-REF-05 : type figé dès qu\'un ticket utilise la catégorie ; désactivée, absente de la déclaration', async () => {
  const env = environnement();
  const f = await env.referentiels.formulaireCategorie(ADMIN, 4);
  assert.ok(f.categorie.nbTickets > 0);
  assert.equal(f.categorie.typeFige, true);
  const saisie = { nom: f.categorie.nom, description: f.categorie.description, type: 'DEMANDE', equipeDefautId: String(f.categorie.equipeDefaut.id), actif: true };
  const e = await refus(env.referentiels.modifierCategorie(ADMIN, 4, saisie));
  assert.equal(e.champs.type, `Le type ne change plus : ${f.categorie.nbTickets} tickets utilisent cette catégorie.`);
  // Désactivation : plus proposée à la déclaration ; les tickets la gardent.
  await env.referentiels.desactiverCategorie(ADMIN, 4);
  const proposees = await env.tickets.formulaireDeclaration(DEM);
  assert.ok(!proposees.categories.some((c) => c.id === 4));
  assert.ok(env.magasin.lire().tickets.some((t) => t.categorieId === 4));
  const page = await env.referentiels.pageCategories(ADMIN, { etat: 'inactif' });
  assert.deepEqual(page.categories.map((c) => c.id), [4]);
  // Réactivée par le formulaire (champ actif du 8.3).
  assert.equal((await env.referentiels.modifierCategorie(ADMIN, 4, { ...saisie, type: 'INCIDENT', actif: 'true' })).actif, true);
});

test('Q15 : nombre de tickets de chaque catégorie dans la liste de PG-11', async () => {
  const env = environnement();
  const d = env.magasin.lire();
  const page = await env.referentiels.pageCategories(ADMIN);
  for (const c of page.categories) assert.equal(c.nbTickets, d.tickets.filter((t) => t.categorieId === c.id).length, c.nom);
});

/* ---------- Politiques (B5, PG-12) ---------- */

test('TF-24 et RG-SLA-09 : les quatre contraintes, messages près des champs, rien n\'est écrit', async () => {
  const env = environnement();
  const avant = env.magasin.lire().politiquesSla;
  const haute = { delaiPriseEnChargeMin: '60', delaiResolutionMin: '480', seuilAlertePct: '80' };
  const cas = [
    [{ ...haute, delaiPriseEnChargeMin: '0' }, 'delaiPriseEnChargeMin', /strictement positif/],
    [{ ...haute, delaiResolutionMin: '45' }, 'delaiResolutionMin', /supérieur au délai de prise en charge/], // TF-24
    [{ ...haute, seuilAlertePct: '49' }, 'seuilAlertePct', /entre 50 et 95/],
    [{ ...haute, seuilAlertePct: '96' }, 'seuilAlertePct', /entre 50 et 95/],
    [{ ...haute, delaiResolutionMin: '200' }, 'delaiResolutionMin', /ne peut pas être inférieur à celui de la priorité Critique/],
    [{ ...haute, delaiResolutionMin: '2000' }, 'delaiResolutionMin', /Moyenne : le délai de résolution ne peut pas être inférieur à celui de la priorité Haute/],
    [{ ...haute, delaiPriseEnChargeMin: 'abc' }, 'delaiPriseEnChargeMin', /nombre entier/],
  ];
  for (const [saisie, champ, motif] of cas) {
    const e = await refus(env.referentiels.modifierPolitique(ADMIN, 'HAUTE', saisie));
    assert.equal(e.code, 'VALIDATION', JSON.stringify(saisie));
    assert.match(e.champs[champ], motif, JSON.stringify(saisie));
  }
  assert.deepEqual(env.magasin.lire().politiquesSla, avant);
  assert.deepEqual(env.signaux, []);
  assert.equal((await refus(env.referentiels.modifierPolitique(ADMIN, 'URGENTE', haute))).code, 'INTROUVABLE');
});

test('TF-23 et RG-SLA-02 : Haute à 600 min ; nouveau ticket Haute à 10 h ; tickets existants inchangés', async () => {
  const env = environnement();
  const avant = env.magasin.lire().tickets.map((t) => [t.reference, t.delaiPriseEnChargeMin, t.delaiResolutionMin, t.echeanceResolution]);
  env.horloge.avancer(5);
  const p = await env.referentiels.modifierPolitique(ADMIN, 'HAUTE', { delaiPriseEnChargeMin: '60', delaiResolutionMin: '600', seuilAlertePct: '80' });
  assert.deepEqual([p.delaiResolutionMin, p.delaiResolutionTexte.replace(/ /g, ' '), p.delaiResolutionMinTexte.replace(/ /g, ' ')], [600, '10 h', '600 min']);
  assert.equal(p.dateModification, env.horloge.maintenant());
  assert.deepEqual(env.signaux, ['donnees']);
  const apres = env.magasin.lire().tickets.map((t) => [t.reference, t.delaiPriseEnChargeMin, t.delaiResolutionMin, t.echeanceResolution]);
  assert.deepEqual(apres, avant, 'les tickets existants conservent leurs délais');
  // Ticket Haute déclaré ensuite (impact Élevé, urgence Moyenne : matrice RG-PRI-02).
  const fiche = await env.tickets.declarer(DEM, {
    titre: 'Messagerie très lente pour le service', description: 'Les courriels mettent plus de dix minutes à partir depuis ce matin.',
    categorieId: '4', impact: 'ELEVE', urgence: 'MOYENNE',
  });
  const ticket = env.magasin.lire().tickets.find((t) => t.reference === fiche.reference);
  assert.equal(ticket.priorite, 'HAUTE');
  assert.equal(ticket.delaiResolutionMin, 600);
  assert.equal(ticket.echeanceResolution, ajouterMinutes(ticket.dateCreation, 600));
  const liste = await env.referentiels.listerPolitiques(RESP);
  assert.deepEqual(liste.map((x) => x.delaiResolutionMin), [240, 600, 1440, 4320]);
});

test('politiques : quatre lignes, délais en minutes et en heures, seuil ; formulaire par priorité', async () => {
  const env = environnement();
  const liste = await env.referentiels.listerPolitiques(ADMIN);
  const net = (t) => t.replace(/ /g, ' ');
  assert.deepEqual(liste.map((x) => [x.prioriteLibelle, net(x.delaiPriseEnChargeMinTexte), net(x.delaiPriseEnChargeTexte), net(x.delaiResolutionMinTexte), net(x.delaiResolutionTexte), net(x.seuilAlerteTexte)]), [
    ['Critique', '30 min', '30 min', '240 min', '4 h', '80 %'],
    ['Haute', '60 min', '1 h', '480 min', '8 h', '80 %'],
    ['Moyenne', '240 min', '4 h', '1440 min', '24 h', '80 %'],
    ['Basse', '480 min', '8 h', '4320 min', '72 h', '80 %'],
  ]);
  const f = await env.referentiels.formulairePolitique(ADMIN, 'BASSE');
  assert.equal(f.politique.delaiResolutionMin, 4320);
  assert.equal((await refus(env.referentiels.formulairePolitique(ADMIN, 'NULLE'))).code, 'INTROUVABLE');
});

/* ---------- Fonctions complémentaires (DF-06, DF-41) ---------- */

test('réglage C décoché : Équipes, Catégories et réinitialisation masquées ; permissions contrôlées avant', async () => {
  const env = environnement();
  env.magasin.reglages.ecrire({ ...env.magasin.reglages.lire(), complementaires: false });
  assert.deepEqual(await env.referentiels.pageEquipes(ADMIN), { masquee: true });
  assert.deepEqual(await env.referentiels.formulaireEquipe(ADMIN, 1), { masquee: true });
  assert.deepEqual(await env.referentiels.pageCategories(ADMIN), { masquee: true });
  assert.deepEqual(await env.referentiels.formulaireCategorie(ADMIN, 1), { masquee: true });
  assert.equal((await env.referentiels.formulaireCompte(ADMIN, 7)).reinitialisationMasquee, true);
  assert.equal((await refus(env.referentiels.pageEquipes(RESP))).code, 'ACCES_REFUSE');
  // La liste des comptes et les politiques (O) restent.
  assert.equal((await env.referentiels.listerUtilisateurs(ADMIN)).total, 10);
  assert.equal((await env.referentiels.listerPolitiques(ADMIN)).length, 4);
});

/* ---------- Pages (D) : adresses, messages, vues ---------- */


const RACINE_VUES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../main/webapp/WEB-INF/vues/admin');
const vue = (nom) => readFileSync(path.join(RACINE_VUES, `${nom}.html`), 'utf8').replace(/<!--[\s\S]*?-->/g, '');

test('B1 : schéma d\'adresses ; action inconnue -> liste (action null)', () => {
  assert.deepEqual(lireParametres('?id=7&action=desactiver'), { action: 'desactiver', id: '7', priorite: null, filtres: {} });
  assert.deepEqual(lireParametres('?priorite=HAUTE&action=modifier'), { action: 'modifier', id: null, priorite: 'HAUTE', filtres: {} });
  assert.deepEqual(lireParametres('?action=supprimer&role=TECHNICIEN&etat=actif'), { action: null, id: null, priorite: null, filtres: { role: 'TECHNICIEN', etat: 'actif' } });
  assert.equal(adresseCompte(7, 'mot-de-passe'), '/app/admin/utilisateurs?id=7&action=mot-de-passe');
  assert.equal(adresseAdmin('/app/admin/utilisateurs', { role: 'TECHNICIEN', etat: null, page: 2 }), '/app/admin/utilisateurs?role=TECHNICIEN&page=2');
  assert.equal(PHRASE_MASQUEE, 'Cette fonction complémentaire est masquée dans cette démonstration.');
});

test('B6 : messages de succès exacts', () => {
  assert.deepEqual(MESSAGES_COMPTES, {
    nouveau: 'Compte créé.', modifier: 'Compte modifié.', desactiver: 'Compte désactivé.', activer: 'Compte activé.',
    'mot-de-passe': 'Mot de passe réinitialisé.',
  });
  assert.deepEqual(MESSAGES_EQUIPES, { nouveau: 'Équipe créée.', modifier: 'Équipe modifiée.', desactiver: 'Équipe désactivée.' });
  assert.deepEqual(MESSAGES_CATEGORIES, { nouveau: 'Catégorie créée.', modifier: 'Catégorie modifiée.', desactiver: 'Catégorie désactivée.' });
  assert.equal(messagePolitique('Haute'), 'Politique Haute modifiée. Les tickets existants conservent leurs délais.');
});

test('vues : liste, formulaire et confirmation marqués par leur action ; tableaux avec caption et en-têtes', () => {
  const attendues = {
    utilisateurs: ['liste', 'formulaire', 'confirmation', 'mot-de-passe'],
    equipes: ['liste', 'formulaire', 'confirmation'],
    categories: ['liste', 'formulaire', 'confirmation'],
    'politiques-sla': ['liste', 'formulaire'], // ni création ni suppression (RG-REF-07)
  };
  for (const [nom, actions] of Object.entries(attendues)) {
    const html = vue(nom);
    assert.deepEqual([...html.matchAll(/data-vue-action="([^"]+)"/g)].map((m) => m[1]), actions, nom);
    assert.match(html, /<table class="tableau[^"]*">\s*<caption[^>]*>[^<]+<\/caption>/, `${nom} : caption`);
    assert.ok((html.match(/<th scope="col"/g) ?? []).length >= 4, `${nom} : en-têtes de colonne`);
    assert.match(html, /<template data-modele="ligne">/, `${nom} : lignes par <template>`);
    assert.doesNotMatch(html, /Cette page arrive/, nom);
    if (actions.includes('confirmation')) {
      const confirmation = html.match(/data-vue-action="confirmation"[\s\S]*?<\/section>/)[0];
      assert.match(confirmation, /data-consequence|admin-consequence/, `${nom} : ce qui va se passer`);
      assert.match(confirmation, /data-refus/, `${nom} : encart de refus`);
      assert.match(confirmation, />Renoncer</, `${nom} : Renoncer`);
      assert.match(confirmation, /method="post"/, nom);
    }
  }
});

test('vues : champs nommés comme le 5.2 (E7), chacun avec son libellé et son message près du champ', () => {
  const champs = {
    utilisateurs: ['nom', 'prenom', 'email', 'role', 'equipeId', 'service', 'telephone', 'motDePasse', 'confirmation'],
    equipes: ['nom', 'description', 'niveau'],
    categories: ['nom', 'description', 'type', 'equipeDefautId', 'actif'],
    'politiques-sla': ['delaiPriseEnChargeMin', 'delaiResolutionMin', 'seuilAlertePct'],
  };
  for (const [nom, liste] of Object.entries(champs)) {
    const html = vue(nom);
    for (const champ of liste) {
      if (champ !== 'type') assert.match(html, new RegExp(`name="${champ}"`), `${nom} : ${champ}`);
      assert.match(html, new RegExp(`data-erreur-champ="${champ}"`), `${nom} : message près de ${champ}`);
    }
  }
  assert.match(vue('categories'), /<template data-modele="type">[\s\S]*?name="type"/);
});

test('vues : le mot de passe n\'est jamais affiché ni prérempli (PG-09, E10)', () => {
  const html = vue('utilisateurs');
  const motsDePasse = [...html.matchAll(/<input\b[^>]*name="(motDePasse|confirmation)"[^>]*>/g)].map((m) => m[0]);
  assert.equal(motsDePasse.length, 3);
  for (const champ of motsDePasse) {
    assert.match(champ, /type="password"/);
    assert.match(champ, /autocomplete="new-password"/);
    assert.doesNotMatch(champ, /\bvalue=/);
  }
  assert.doesNotMatch(html, /data-champ="motDePasse"/);
  const ligne = html.match(/<template data-modele="ligne">[\s\S]*?<\/template>/)[0];
  assert.doesNotMatch(ligne, /motDePasse|mot de passe/i);
  // Contrôleurs : aucun mot de passe écrit dans la page.
  const controleur = readFileSync(path.resolve(RACINE_VUES, '../../../ressources/js/pages/admin-utilisateurs.js'), 'utf8');
  assert.doesNotMatch(controleur, /motDePasse/);
});

test('vues : fonctions complémentaires (DF-06) ; rappel de RG-SLA-02 toujours visible (PG-12)', () => {
  for (const nom of ['equipes', 'categories']) {
    const html = vue(nom);
    // Tout le contenu (liste, formulaire, confirmation) est dans le bloc complémentaire.
    const bloc = html.match(/<div class="admin-contenu" data-complementaire>[\s\S]*<\/section>\s*<\/div>/);
    assert.ok(bloc, nom);
    assert.equal((bloc[0].match(/data-vue-action=/g) ?? []).length, 3, nom);
    assert.match(html, /data-masquee hidden>\s*<p>Cette fonction complémentaire est masquée dans cette démonstration\.<\/p>/, nom);
  }
  const comptes = vue('utilisateurs');
  assert.match(comptes, /data-vue-action="mot-de-passe" hidden>\s*<div class="admin-vue" data-complementaire>/);
  assert.match(comptes, /data-masquee hidden>\s*<p>Cette fonction complémentaire est masquée dans cette démonstration\.<\/p>/);
  const politiques = vue('politiques-sla');
  const avantVues = politiques.slice(0, politiques.indexOf('data-vue-action'));
  assert.match(avantVues, /les tickets existants conservent leurs délais\./);
  assert.doesNotMatch(politiques, /data-complementaire/);
  assert.doesNotMatch(politiques, /action=nouveau|desactiver/);
});
