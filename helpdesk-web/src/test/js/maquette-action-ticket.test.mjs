// Étape 11 — actions du cycle de vie (PG-06, décision DF-33) : formulaireAction
// pour chaque action (B1 à B3), agir nominal et refusé (B5), bornes des
// champs, historique, conflit de version, panne ; TF-08, TF-11 à TF-14,
// TF-16 à TF-20, TF-33 à TF-36 rejoués par les services ; compteurs de
// l'accueil égaux aux listes et charge (Q11) recalculée après les actions ;
// messages de confirmation (B4) et vue tickets/action.html (D, B6).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  creerServiceTickets, saisieAction, texteConsequence, texteTransfertAffectation, RAISON_SANS_INTERVENTION,
  CODE_ACTION_NON_PERMISE, ACTIONS_COMPLEMENTAIRES,
} from '../../main/webapp/ressources/js/maquette/services/tickets.js';
import { creerServiceSupervision, chargesTechniciens } from '../../main/webapp/ressources/js/maquette/services/supervision.js';
import { creerServiceAccueil, ADRESSES_COMPTEURS, ADRESSE_ESCALADES } from '../../main/webapp/ressources/js/maquette/services/accueil.js';
import { creerServiceReferentiels } from '../../main/webapp/ressources/js/maquette/services/referentiels.js';
import { creerMagasin } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { creerServeur } from '../../main/webapp/ressources/js/maquette/serveur.js';
import { creerChangements } from '../../main/webapp/ressources/js/maquette/changements.js';
import { ACTIONS } from '../../main/webapp/ressources/js/domaine/cycle-de-vie.js';
import { MotifAnnulation, MotifAttente, Priorite } from '../../main/webapp/ressources/js/domaine/enumerations.js';
import { ajouterMinutes } from '../../main/webapp/ressources/js/domaine/sla.js';
import { filtresDeListe, ADRESSE_LISTE } from '../../main/webapp/ressources/js/noyau/adresse.js';
import { adresseAction } from '../../main/webapp/ressources/js/pages/tickets-detail.js';
import {
  messageSucces, apercuRequalification, MESSAGE_CONFLIT_FICHE, TITRE_RESUME,
} from '../../main/webapp/ressources/js/pages/tickets-action.js';

const RACINE_WEBAPP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../main/webapp');
const lire = (relatif) => readFileSync(path.join(RACINE_WEBAPP, relatif), 'utf8');
const sansCommentaires = (texte) => texte.replace(/<!--[\s\S]*?-->/g, '');

const T0 = '2026-12-08T10:00:00.000Z';
const RESP = { id: 2 };
const PROX1 = { id: 3 }; // technicien, équipe 1
const PROX2 = { id: 4 }; // technicien, équipe 1
const TECH_EQUIPE3 = { id: 6 }; // tech.applications, équipe 3
const DEM7 = { id: 7 };
const DEM8 = { id: 8 };
const DEM9 = { id: 9 };
const COMPTES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((id) => ({ id }));
const ref = (n) => `TK-2026-${String(n).padStart(6, '0')}`;
const CODES_PG06 = Object.keys(ACTIONS).filter((c) => ACTIONS[c].pg06);

const stockageFactice = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

function environnement() {
  const horloge = creerHorloge({ heureReelle: () => Date.parse(T0), stockage: stockageFactice() });
  const magasin = creerMagasin({ stockage: stockageFactice(), horloge, cible: null });
  const serveur = creerServeur({ latence: 0, attendre: async () => {}, reglages: magasin.reglages });
  const ecritures = { nombre: 0 };
  const magasinCompte = { ...magasin, modifier: (...a) => ((ecritures.nombre += 1), magasin.modifier(...a)) };
  const changements = creerChangements({ canal: null });
  const signaux = [];
  changements.ecouter((origine) => signaux.push(origine));
  const deps = { magasin, serveur, horloge, changements };
  return {
    horloge, magasin, serveur, ecritures, signaux,
    tickets: creerServiceTickets({ ...deps, magasin: magasinCompte }),
    supervision: creerServiceSupervision({ magasin, serveur, horloge }),
    accueil: creerServiceAccueil(deps),
    referentiels: creerServiceReferentiels({ magasin, serveur }),
  };
}

const ticketDe = (magasin, reference) => magasin.lire().tickets.find((t) => t.reference === reference);
const empreinte = (magasin) => JSON.stringify(magasin.lire());
const historiqueDe = (magasin, reference) => {
  const t = ticketDe(magasin, reference);
  return magasin.lire().historique.filter((h) => h.ticketId === t.id);
};
const texteDe = (n) => 'x'.repeat(n);

async function refus(promesse) {
  try {
    await promesse;
  } catch (e) {
    return e;
  }
  throw new Error('refus attendu');
}

/** Action complète, comme la page : formulaire lu, puis envoi avec la version affichée. */
async function agirDepuisPage(env, u, reference, code, saisie = {}) {
  const f = await env.tickets.formulaireAction(u, reference, code);
  return env.tickets.agir(u, reference, code, { ...saisie, versionAttendue: String(f.version) });
}

/* ---------- formulaireAction (B1 à B3) ---------- */

test('formulaireAction : chaque action de PG-06 a son rappel, sa conséquence, sa version et son libellé', async () => {
  const cas = [
    ['affecter', RESP, 38, 'Affecter'],
    ['sAttribuer', PROX1, 35, null],
    ['prendreEnCharge', PROX2, 30, null],
    ['mettreEnAttente', PROX2, 20, null],
    ['resoudre', PROX2, 20, null],
    ['confirmer', DEM9, 15, null],
    ['contester', DEM8, 11, null],
    ['annuler', RESP, 35, 'Annuler'],
    ['annuler', DEM7, 35, 'Retirer'],
    ['requalifier', PROX2, 19, null],
    ['transferer', PROX1, 23, null],
    ['escalader', TECH_EQUIPE3, 33, null],
    ['leverEscalade', RESP, 13, null],
    ['cloturerOffice', RESP, 7, null],
  ];
  const env = environnement();
  for (const [code, u, n, libelle] of cas) {
    const f = await env.tickets.formulaireAction(u, ref(n), code);
    assert.equal(f.action, code);
    assert.equal(f.rappel.reference, ref(n));
    assert.equal(f.version, ticketDe(env.magasin, ref(n)).version, code);
    assert.ok(f.consequence.length > 20 && f.consequence.endsWith('.'), `${code} : ${f.consequence}`);
    assert.ok(f.rappel.resolution.echeanceTexte, code);
    assert.ok(f.rappel.resolution.jauge, code);
    assert.equal(f.complementaire, ACTIONS_COMPLEMENTAIRES.includes(code), code);
    if (libelle) assert.equal(f.libelle, libelle, code);
    else assert.ok(f.libelle, code);
  }
  // Rien n'est écrit par l'affichage.
  assert.equal(env.ecritures.nombre, 0);
});

test('formulaireAction : ticket introuvable ou hors périmètre, code inconnu -> 404 ; action non permise -> 403 (B1)', async () => {
  const { tickets } = environnement();
  assert.equal((await refus(tickets.formulaireAction(RESP, 'TK-2026-999999', 'affecter'))).code, 'INTROUVABLE');
  assert.equal((await refus(tickets.formulaireAction(DEM8, ref(30), 'confirmer'))).code, 'INTROUVABLE'); // pas son ticket
  for (const code of ['zzz', 'declarer', 'commenter', '', '__proto__', 'constructor']) {
    assert.equal((await refus(tickets.formulaireAction(RESP, ref(38), code))).code, 'ACTION_INCONNUE', code);
  }
  // Statut, rôle, lien, condition : 403.
  for (const [u, n, code] of [[PROX2, 30, 'resoudre'], [DEM8, 29, 'affecter'], [PROX1, 20, 'mettreEnAttente'], [RESP, 11, 'cloturerOffice'], [RESP, 13, 'escalader']]) {
    const e = await refus(tickets.formulaireAction(u, ref(n), code));
    assert.equal(e.code, CODE_ACTION_NON_PERMISE, `${code} ${n}`);
    assert.ok(e.message, code);
  }
});

test('affecter : techniciens actifs avec équipe et charge de Q11, équipe du ticket en tête, sans le demandeur (RG-AFF-06, 09)', async () => {
  const env = environnement();
  const f = await env.tickets.formulaireAction(RESP, ref(38), 'affecter');
  const charges = chargesTechniciens(env.magasin.lire(), T0);
  const q11 = await env.supervision.chargeParTechnicien(RESP);
  assert.deepEqual(charges.map((c) => [c.technicien.id, c.total]), q11.map((c) => [c.technicien.id, c.total]));
  for (const t of f.choix.techniciens) assert.equal(t.charge, charges.find((c) => c.technicien.id === t.id).total);
  const equipe = ticketDe(env.magasin, ref(38)).equipeId;
  const rangs = f.choix.techniciens.map((t) => t.equipe.id === equipe);
  assert.deepEqual(rangs, [...rangs].sort((a, b) => Number(b) - Number(a)), 'équipe du ticket d\'abord');
  assert.ok(rangs[0]);
  // RG-AFF-09 : un technicien demandeur n'est pas proposé. Ticket déclaré par PROX1 pour lui-même.
  const fiche = await env.tickets.declarer(PROX1, { titre: 'Écran qui clignote', description: 'L’écran du poste clignote depuis ce matin.', categorieId: 1, impact: 'FAIBLE', urgence: 'FAIBLE' });
  const g = await env.tickets.formulaireAction(RESP, fiche.reference, 'affecter');
  assert.ok(!g.choix.techniciens.some((t) => t.id === PROX1.id));
  // Réaffectation (T5) : le technicien actuel n'est pas proposé.
  const h = await env.tickets.formulaireAction(RESP, ref(30), 'affecter');
  assert.equal(h.transition, 'T5');
  assert.ok(!h.choix.techniciens.some((t) => t.id === PROX2.id));
  assert.match(texteTransfertAffectation('Réseau et systèmes'), /transféré à cette équipe/);
});

test('choix par action : motifs d\'attente, motifs d\'annulation, retrait imposé, équipes, catégories et aperçu', async () => {
  const { tickets } = environnement();
  const attente = await tickets.formulaireAction(PROX2, ref(20), 'mettreEnAttente');
  assert.deepEqual(attente.choix.motifsAttente.map((m) => m.code), Object.keys(MotifAttente));
  const annulation = await tickets.formulaireAction(RESP, ref(35), 'annuler');
  assert.equal(annulation.transition, 'T15');
  assert.deepEqual(annulation.choix.motifsAnnulation.map((m) => m.libelle), ['Doublon', 'Hors périmètre', 'Erreur de saisie', 'Retrait par le demandeur']);
  const retrait = await tickets.formulaireAction(DEM7, ref(35), 'annuler');
  assert.equal(retrait.transition, 'T14');
  assert.equal(retrait.choix.motifRetrait, MotifAnnulation.RETRAIT_DEMANDEUR);
  const transfert = await tickets.formulaireAction(PROX1, ref(23), 'transferer');
  assert.deepEqual(transfert.choix.equipes.map((e) => e.nom).sort(), ['Applications métier', 'Réseau et systèmes']); // actives, pas l'actuelle
  const requalif = await tickets.formulaireAction(PROX2, ref(19), 'requalifier');
  assert.deepEqual(requalif.choix.actuel, { categorieId: 7, impact: 'MOYEN', urgence: 'FAIBLE', priorite: 'BASSE' });
  assert.deepEqual(Object.keys(requalif.choix.apercu).sort(), Object.keys(Priorite).sort());
  assert.deepEqual(requalif.choix.groupes.map((g) => g.type), ['INCIDENT', 'DEMANDE']);
  assert.ok(requalif.choix.reponses.impact.length === 3 && requalif.choix.reponses.urgence.length === 3);
  const a = apercuRequalification('MOYEN', 'ELEVEE', requalif.choix.apercu);
  assert.equal(a.priorite, 'HAUTE');
  assert.equal(apercuRequalification(null, 'ELEVEE', requalif.choix.apercu), null);
});

test('requalifier : une catégorie désactivée reste proposée si c\'est l\'actuelle (DF-19), jamais une autre', async () => {
  const env = environnement();
  env.magasin.modifier((d) => {
    d.categories.find((c) => c.id === 7).actif = false; // catégorie actuelle de TK-19
    d.categories.find((c) => c.id === 8).actif = false;
  });
  const f = await env.tickets.formulaireAction(PROX2, ref(19), 'requalifier');
  const ids = f.choix.groupes.flatMap((g) => g.categories.map((c) => c.id));
  assert.ok(ids.includes(7));
  assert.ok(!ids.includes(8));
  // La garder, en changeant l'urgence : permis.
  const fiche = await agirDepuisPage(env, PROX2, ref(19), 'requalifier', { categorieId: '7', impact: 'MOYEN', urgence: 'ELEVEE', motif: 'Le demandeur est bloqué toute la journée.' });
  assert.equal(fiche.priorite, 'HAUTE');
  // Passé en priorité Haute, le ticket est hors délai : seul le responsable le requalifie (RG-PRI-05).
  assert.equal((await refus(env.tickets.formulaireAction(PROX2, ref(19), 'requalifier'))).code, CODE_ACTION_NON_PERMISE);
  const e = await refus(agirDepuisPage(env, RESP, ref(19), 'requalifier', { categorieId: '8', motif: 'Mauvaise catégorie choisie au départ.' }));
  assert.ok(e.champs?.categorieId);
});

test('résoudre : motif de dépassement exigé seulement après l\'échéance (RG-VIO-03)', async () => {
  const env = environnement();
  const dansDelai = await env.tickets.formulaireAction(PROX2, ref(20), 'resoudre');
  assert.equal(dansDelai.horsDelai, false);
  const horsDelai = await env.tickets.formulaireAction(PROX1, ref(27), 'resoudre');
  assert.equal(horsDelai.horsDelai, true);
  const solution = 'Remplacement du câble réseau et redémarrage du poste.';
  const e = await refus(agirDepuisPage(env, PROX1, ref(27), 'resoudre', { solution }));
  assert.equal(e.code, 'CONDITION_NON_REMPLIE');
  assert.ok(e.champs.motifDepassement);
  assert.ok(!e.champs.solution);
  const fiche = await agirDepuisPage(env, PROX1, ref(27), 'resoudre', { solution, motifDepassement: 'Pièce attendue chez le fournisseur.' });
  assert.equal(fiche.statut, 'RESOLU');
  assert.match(historiqueDe(env.magasin, ref(27)).at(-1).detail, /Hors délai\. Motif de dépassement : Pièce attendue/);
  assert.equal(messageSucces('resoudre', 'T8', fiche), 'Ticket résolu.');
});

/* ---------- TF rejoués par les services ---------- */

test('TF-08 : le responsable affecte un ticket Nouveau ; ligne AFFECTATION ; la charge du technicien augmente de 1', async () => {
  const env = environnement();
  const avant = (await env.supervision.chargeParTechnicien(RESP)).find((c) => c.technicien.id === PROX2.id).total;
  const fiche = await agirDepuisPage(env, RESP, ref(38), 'affecter', { technicienId: String(PROX2.id) });
  assert.deepEqual([fiche.statut, fiche.technicien.id, fiche.resteVisible], ['AFFECTE', PROX2.id, true]);
  assert.equal(historiqueDe(env.magasin, ref(38)).at(-1).action, 'AFFECTATION');
  const apres = (await env.supervision.chargeParTechnicien(RESP)).find((c) => c.technicien.id === PROX2.id).total;
  assert.equal(apres, avant + 1);
  const f = await env.tickets.formulaireAction(RESP, ref(36), 'affecter');
  assert.equal(f.choix.techniciens.find((t) => t.id === PROX2.id).charge, apres);
  assert.equal(messageSucces('affecter', 'T2', fiche), `Ticket affecté à ${fiche.technicien.nomComplet}.`);
  assert.deepEqual(env.signaux, ['donnees']);
  assert.equal(env.ecritures.nombre, 1);
});

test('affecter : un technicien d\'une autre équipe transfère le ticket (RG-AFF-02)', async () => {
  const env = environnement();
  const fiche = await agirDepuisPage(env, RESP, ref(38), 'affecter', { technicienId: '5' });
  assert.equal(fiche.equipe.nom, 'Réseau et systèmes');
  assert.match(historiqueDe(env.magasin, ref(38)).at(-1).detail, /transféré/);
  const e = await refus(agirDepuisPage(env, RESP, ref(36), 'affecter', { technicienId: '' }));
  assert.ok(e.champs.technicienId);
});

test('TF-12 puis TF-11 : attente refusée sans message ; avec message, Suspendu ; +2 min puis reprise : échéance reculée de 2 min', async () => {
  const env = environnement();
  const sans = await refus(agirDepuisPage(env, PROX2, ref(20), 'mettreEnAttente', { motifAttente: 'INFORMATION_DEMANDEUR', message: '' }));
  assert.equal(sans.code, 'CONDITION_NON_REMPLIE');
  assert.ok(sans.champs.message);
  assert.equal(ticketDe(env.magasin, ref(20)).statut, 'EN_COURS');
  const echeance = ticketDe(env.magasin, ref(20)).echeanceResolution;
  const fiche = await agirDepuisPage(env, PROX2, ref(20), 'mettreEnAttente', { motifAttente: 'INFORMATION_DEMANDEUR', message: 'Pouvez-vous indiquer le modèle exact de l’imprimante ?' });
  assert.equal(fiche.statut, 'EN_ATTENTE');
  assert.equal(fiche.resolution?.etat ?? (await env.tickets.detail(PROX2, ref(20))).ticket.resolution.etat, 'SUSPENDU');
  const fil = (await env.tickets.detail(DEM7, ref(20))).commentaires;
  assert.match(fil.at(-1).contenu, /modèle exact/); // message publié dans le fil
  assert.equal(messageSucces('mettreEnAttente', 'T6', fiche), 'Ticket mis en attente.');
  env.horloge.avancer(2);
  const reprise = await agirDepuisPage(env, PROX2, ref(20), 'prendreEnCharge');
  assert.equal(reprise.statut, 'EN_COURS');
  const t = ticketDe(env.magasin, ref(20));
  assert.equal(t.echeanceResolution, ajouterMinutes(echeance, 2));
  assert.equal(t.suspensionCumuleeMin, 2);
});

test('mettre en attente : message de 10 à 1 000 caractères ; motif obligatoire', async () => {
  const env = environnement();
  for (const [longueur, accepte] of [[9, false], [10, true]]) {
    const e = environnement();
    const r = agirDepuisPage(e, PROX2, ref(20), 'mettreEnAttente', { motifAttente: 'INTERVENTION_TIERS', message: texteDe(longueur) });
    if (accepte) assert.equal((await r).statut, 'EN_ATTENTE');
    else assert.ok((await refus(r)).champs.message, String(longueur));
  }
  assert.ok((await refus(agirDepuisPage(env, PROX2, ref(20), 'mettreEnAttente', { motifAttente: 'INTERVENTION_TIERS', message: texteDe(1001) }))).champs.message);
  const ok = environnement();
  assert.equal((await agirDepuisPage(ok, PROX2, ref(20), 'mettreEnAttente', { motifAttente: 'INTERVENTION_TIERS', message: texteDe(1000) })).statut, 'EN_ATTENTE');
  assert.ok((await refus(agirDepuisPage(env, PROX2, ref(20), 'mettreEnAttente', { message: texteDe(20) }))).champs.motifAttente);
});

test('TF-13 puis TF-14 : résoudre sans intervention est refusé avec une raison ; après 30 min d\'intervention, Résolu', async () => {
  const env = environnement();
  await agirDepuisPage(env, PROX1, ref(36), 'prendreEnCharge'); // T4 : Affecté -> En cours
  const f = await env.tickets.formulaireAction(PROX1, ref(36), 'resoudre');
  assert.deepEqual(f.raison, { regle: 'RG-INT-05', message: RAISON_SANS_INTERVENTION });
  const avant = empreinte(env.magasin);
  const e = await refus(env.tickets.agir(PROX1, ref(36), 'resoudre', { versionAttendue: f.version, solution: 'Réglage effectué sur le poste du demandeur.' }));
  assert.equal(e.regle, 'RG-INT-05');
  assert.equal(empreinte(env.magasin), avant);
  await env.tickets.enregistrerIntervention(PROX1, ref(36), { type: 'TELEPHONE', dateDebut: T0, dureeMin: 30, compteRendu: 'Appel au demandeur et réglage du poste.' });
  assert.equal((await env.tickets.formulaireAction(PROX1, ref(36), 'resoudre')).raison, null);
  const solution = 'Réglage effectué sur le poste du demandeur.';
  const fiche = await agirDepuisPage(env, PROX1, ref(36), 'resoudre', { solution });
  assert.equal(fiche.statut, 'RESOLU');
  const vu = await env.tickets.detail(PROX1, ref(36));
  assert.equal(vu.tempsPasseMin, 30);
  assert.ok(ticketDe(env.magasin, ref(36)).dateResolution);
  const demandeur = await env.tickets.detail({ id: 10 }, ref(36));
  assert.ok(demandeur.commentaires.some((c) => c.contenu === solution)); // RG-COM-05
});

test('résoudre : solution de 20 à 4 000 caractères', async () => {
  for (const [longueur, accepte] of [[19, false], [20, true], [4000, true], [4001, false]]) {
    const env = environnement();
    const r = agirDepuisPage(env, PROX2, ref(20), 'resoudre', { solution: texteDe(longueur) });
    if (accepte) assert.equal((await r).statut, 'RESOLU', String(longueur));
    else assert.ok((await refus(r)).champs.solution, String(longueur));
  }
});

test('TF-16 : le demandeur confirme, avec une note facultative de 1 à 5 ; plus aucune action proposée', async () => {
  const env = environnement();
  assert.ok((await refus(agirDepuisPage(env, DEM9, ref(15), 'confirmer', { noteSatisfaction: '6' }))).champs.noteSatisfaction);
  const fiche = await agirDepuisPage(env, DEM9, ref(15), 'confirmer', { noteSatisfaction: '4' });
  assert.equal(fiche.statut, 'CLOS');
  assert.equal(ticketDe(env.magasin, ref(15)).noteSatisfaction, 4);
  assert.equal(messageSucces('confirmer', 'T9', fiche), 'Résolution confirmée : le ticket est clos.');
  const vu = await env.tickets.detail(DEM9, ref(15));
  assert.equal(vu.actionsFiche.length, 0);
  // Sans note (champ « Sans note » ou masqué avec les fonctions C).
  const autre = environnement();
  await agirDepuisPage(autre, DEM9, ref(15), 'confirmer', { noteSatisfaction: '' });
  assert.equal(ticketDe(autre.magasin, ref(15)).noteSatisfaction, null);
});

test('TF-17 : contestation avec un motif : Rouvert, même technicien, une réouverture, motif dans le fil', async () => {
  const env = environnement();
  assert.ok((await refus(agirDepuisPage(env, DEM8, ref(11), 'contester', { motif: texteDe(9) }))).champs.motif);
  assert.ok((await refus(agirDepuisPage(env, DEM8, ref(11), 'contester', { motif: texteDe(1001) }))).champs.motif);
  const motif = 'L’imprimante refuse toujours les impressions recto verso.';
  const fiche = await agirDepuisPage(env, DEM8, ref(11), 'contester', { motif });
  assert.deepEqual([fiche.statut, fiche.technicien.id, fiche.nbReouvertures, fiche.escalade], ['REOUVERT', PROX1.id, 1, false]);
  assert.ok((await env.tickets.detail(DEM8, ref(11))).commentaires.some((c) => c.contenu === motif));
  assert.equal(messageSucces('contester', 'T11', fiche, { escalade: false }), 'Résolution contestée : le ticket est rouvert.');
});

test('contester : refusé après le délai de validation (403 à l\'affichage)', async () => {
  const env = environnement();
  const e = await refus(env.tickets.formulaireAction({ id: 10 }, ref(7), 'contester'));
  assert.equal(e.code, CODE_ACTION_NON_PERMISE);
  assert.equal(e.regle, 'RG-CLO-04');
});

test('TF-36 : une deuxième contestation escalade le ticket au responsable', async () => {
  const env = environnement();
  const tech = TECH_EQUIPE3;
  const f = await env.tickets.formulaireAction(DEM9, ref(17), 'contester').catch((e) => e);
  assert.equal(f.code, CODE_ACTION_NON_PERMISE); // Rouvert : pas encore contestable
  await agirDepuisPage(env, tech, ref(17), 'prendreEnCharge'); // T12
  await agirDepuisPage(env, tech, ref(17), 'resoudre', { solution: 'Correction du paramétrage de l’application métier.' });
  const formulaire = await env.tickets.formulaireAction(DEM9, ref(17), 'contester');
  assert.match(formulaire.consequence, /deuxième réouverture : il sera escaladé/);
  const fiche = await agirDepuisPage(env, DEM9, ref(17), 'contester', { motif: 'Le problème réapparaît à chaque ouverture.' });
  assert.deepEqual([fiche.statut, fiche.nbReouvertures, fiche.escalade], ['REOUVERT', 2, true]);
  assert.deepEqual(historiqueDe(env.magasin, ref(17)).slice(-2).map((h) => h.action), ['REOUVERTURE', 'ESCALADE']);
  assert.equal(messageSucces('contester', 'T11', fiche, { escalade: false }), 'Résolution contestée : le ticket est rouvert. Il est escaladé au responsable.');
});

test('TF-18 : le responsable clôture d\'office un ticket échu ; un ticket non échu est refusé (403)', async () => {
  const env = environnement();
  const f = await env.tickets.formulaireAction(RESP, ref(7), 'cloturerOffice');
  assert.equal(f.sansChamp, true);
  const fiche = await agirDepuisPage(env, RESP, ref(7), 'cloturerOffice');
  assert.equal(fiche.statut, 'CLOS');
  assert.equal(historiqueDe(env.magasin, ref(7)).at(-1).action, 'CLOTURE_OFFICE');
  assert.equal(messageSucces('cloturerOffice', 'T10', fiche), 'Ticket clôturé d’office.');
  assert.equal((await refus(env.tickets.formulaireAction(RESP, ref(11), 'cloturerOffice'))).code, CODE_ACTION_NON_PERMISE);
  const avant = empreinte(env.magasin);
  const e = await refus(env.tickets.agir(RESP, ref(11), 'cloturerOffice', { versionAttendue: ticketDe(env.magasin, ref(11)).version }));
  assert.equal(e.regle, 'RG-CLO-07');
  assert.equal(empreinte(env.magasin), avant);
});

test('TF-19 : résoudre à la main un ticket Affecté est refusé, ticket inchangé (403 à l\'affichage)', async () => {
  const env = environnement();
  assert.equal((await refus(env.tickets.formulaireAction(PROX2, ref(30), 'resoudre'))).code, CODE_ACTION_NON_PERMISE);
  const avant = empreinte(env.magasin);
  const e = await refus(env.tickets.agir(PROX2, ref(30), 'resoudre', { versionAttendue: '2', solution: 'Solution envoyée à la main sans prise en charge.' }));
  assert.equal(e.code, 'STATUT_INCOMPATIBLE');
  assert.equal(empreinte(env.magasin), avant);
});

test('TF-20 : mettre en attente le ticket d\'un collègue est refusé (403 à l\'affichage)', async () => {
  const env = environnement();
  assert.equal((await refus(env.tickets.formulaireAction(PROX1, ref(20), 'mettreEnAttente'))).code, CODE_ACTION_NON_PERMISE);
  const avant = empreinte(env.magasin);
  const e = await refus(env.tickets.agir(PROX1, ref(20), 'mettreEnAttente', { versionAttendue: '2', motifAttente: 'INTERVENTION_TIERS', message: 'Message envoyé par un collègue.' }));
  assert.equal(e.code, 'LIEN_ABSENT');
  assert.equal(empreinte(env.magasin), avant);
});

test('retirer (T14) et annuler (T15) : motif imposé ou choisi, précision facultative', async () => {
  const env = environnement();
  const retrait = await agirDepuisPage(env, DEM7, ref(34), 'annuler', { motifAnnulation: 'DOUBLON', precision: 'Résolu de mon côté.' });
  assert.equal(retrait.statut, 'ANNULE');
  assert.equal(ticketDe(env.magasin, ref(34)).motifAnnulation, 'RETRAIT_DEMANDEUR'); // imposé, saisie ignorée
  assert.equal(messageSucces('annuler', 'T14', retrait), 'Ticket retiré.');
  assert.ok((await refus(agirDepuisPage(env, RESP, ref(35), 'annuler', {}))).champs.motifAnnulation);
  const annule = await agirDepuisPage(env, RESP, ref(35), 'annuler', { motifAnnulation: 'DOUBLON' });
  assert.equal(ticketDe(env.magasin, ref(35)).motifAnnulation, 'DOUBLON');
  assert.equal(historiqueDe(env.magasin, ref(35)).at(-1).detail, 'Motif : Doublon');
  assert.equal(messageSucces('annuler', 'T15', annule), 'Ticket annulé.');
});

test('TF-33 : requalifier l\'urgence de Faible à Élevée recalcule la priorité et les échéances depuis la création', async () => {
  const env = environnement();
  const avant = ticketDe(env.magasin, ref(19));
  const f = await env.tickets.formulaireAction(PROX2, ref(19), 'requalifier');
  const apercu = apercuRequalification('MOYEN', 'ELEVEE', f.choix.apercu);
  assert.ok((await refus(agirDepuisPage(env, PROX2, ref(19), 'requalifier', { categorieId: '7', impact: 'MOYEN', urgence: 'FAIBLE', motif: 'Rien ne change en réalité.' }))).champs.requalification);
  assert.ok((await refus(agirDepuisPage(env, PROX2, ref(19), 'requalifier', { urgence: 'ELEVEE', motif: texteDe(9) }))).champs.motif);
  const fiche = await agirDepuisPage(env, PROX2, ref(19), 'requalifier', { categorieId: '7', impact: 'MOYEN', urgence: 'ELEVEE', motif: 'Le demandeur ne peut plus travailler.' });
  const apres = ticketDe(env.magasin, ref(19));
  assert.equal(fiche.priorite, 'HAUTE');
  assert.equal(apercu.priorite, 'HAUTE');
  const politique = env.magasin.lire().politiquesSla.find((p) => p.priorite === 'HAUTE');
  assert.equal(apres.echeanceResolution, ajouterMinutes(avant.dateCreation, politique.delaiResolutionMin + (avant.suspensionCumuleeMin ?? 0)));
  assert.notEqual(apres.echeanceResolution, avant.echeanceResolution);
  assert.equal(messageSucces('requalifier', null, fiche), `Ticket requalifié : priorité ${Priorite.HAUTE}.`);
  assert.equal(historiqueDe(env.magasin, ref(19)).at(-1).action, 'REQUALIFICATION');
});

test('TF-34 : transférer vers Réseau et systèmes : Nouveau, équipe cible, sans technicien, échéances inchangées', async () => {
  const env = environnement();
  const avant = ticketDe(env.magasin, ref(23));
  assert.ok((await refus(agirDepuisPage(env, PROX1, ref(23), 'transferer', { equipeId: '2', motif: texteDe(501) }))).champs.motif);
  assert.ok((await refus(agirDepuisPage(env, PROX1, ref(23), 'transferer', { equipeId: '', motif: 'Panne du commutateur de l’étage.' }))).champs.equipeId);
  const fiche = await agirDepuisPage(env, PROX1, ref(23), 'transferer', { equipeId: '2', motif: 'Panne du commutateur de l’étage.' });
  const apres = ticketDe(env.magasin, ref(23));
  assert.deepEqual([apres.statut, apres.equipeId, apres.technicienId], ['NOUVEAU', 2, null]);
  assert.deepEqual([apres.echeancePriseEnCharge, apres.echeanceResolution], [avant.echeancePriseEnCharge, avant.echeanceResolution]);
  assert.equal(messageSucces('transferer', 'T13', fiche), 'Ticket transféré à Réseau et systèmes.');
  // Le ticket sort du périmètre du technicien : la page renvoie à la liste.
  assert.equal(fiche.resteVisible, false);
  assert.equal((await refus(env.tickets.detail(PROX1, ref(23)))).code, 'INTROUVABLE');
});

test('TF-35 : escalader puis lever l\'escalade avec une décision : marque posée puis retirée, deux lignes', async () => {
  const env = environnement();
  const escalade = await agirDepuisPage(env, TECH_EQUIPE3, ref(33), 'escalader', { motif: 'Le fournisseur ne répond plus depuis deux jours.' });
  assert.equal(escalade.escalade, true);
  assert.equal(messageSucces('escalader', null, escalade), 'Ticket escaladé.');
  assert.equal((await refus(env.tickets.formulaireAction(TECH_EQUIPE3, ref(33), 'escalader'))).code, CODE_ACTION_NON_PERMISE);
  assert.ok((await refus(agirDepuisPage(env, RESP, ref(33), 'leverEscalade', { decision: '' }))).champs.decision);
  const levee = await agirDepuisPage(env, RESP, ref(33), 'leverEscalade', { decision: 'Relance du fournisseur par la direction.' });
  assert.equal(levee.escalade, false);
  assert.deepEqual(historiqueDe(env.magasin, ref(33)).slice(-2).map((h) => h.action), ['ESCALADE', 'LEVEE_ESCALADE']);
  assert.equal(messageSucces('leverEscalade', null, levee), 'Escalade levée.');
});

/* ---------- Conflit, panne, une écriture ---------- */

test('conflit de version : deux fenêtres, la seconde est refusée sans rien écrire (RG-TIC-08, B5)', async () => {
  const env = environnement();
  const fenetre1 = await env.tickets.formulaireAction(RESP, ref(38), 'affecter');
  const fenetre2 = await env.tickets.formulaireAction(RESP, ref(38), 'affecter');
  await env.tickets.agir(RESP, ref(38), 'affecter', { technicienId: '4', versionAttendue: String(fenetre1.version) });
  const avant = empreinte(env.magasin);
  const e = await refus(env.tickets.agir(RESP, ref(38), 'affecter', { technicienId: '3', versionAttendue: String(fenetre2.version) }));
  assert.equal(e.code, 'CONFLIT_VERSION');
  assert.equal(empreinte(env.magasin), avant);
  assert.equal(MESSAGE_CONFLIT_FICHE, 'Ce ticket a été modifié, rechargez la fiche.');
});

test('panne « Serveur » : formulaireAction et agir rejettent SERVEUR_INDISPONIBLE, rien n\'est écrit', async () => {
  const env = environnement();
  const f = await env.tickets.formulaireAction(RESP, ref(38), 'affecter');
  const avant = empreinte(env.magasin);
  env.serveur.definirPanne('serveur', true);
  assert.equal((await refus(env.tickets.formulaireAction(RESP, ref(38), 'affecter'))).code, 'SERVEUR_INDISPONIBLE');
  assert.equal((await refus(env.tickets.agir(RESP, ref(38), 'affecter', { technicienId: '4', versionAttendue: f.version }))).code, 'SERVEUR_INDISPONIBLE');
  assert.equal(empreinte(env.magasin), avant);
  assert.deepEqual(env.signaux, []);
});

test('une écriture par action, historique dans la même écriture ; un refus n\'écrit rien et ne signale rien', async () => {
  const env = environnement();
  const h0 = env.magasin.lire().historique.length;
  await agirDepuisPage(env, TECH_EQUIPE3, ref(33), 'escalader', { motif: 'Le fournisseur ne répond plus.' });
  assert.equal(env.ecritures.nombre, 1);
  assert.equal(env.magasin.lire().historique.length, h0 + 1);
  await refus(agirDepuisPage(env, RESP, ref(33), 'leverEscalade', { decision: 'court' }));
  assert.equal(env.magasin.lire().historique.length, h0 + 1);
  assert.deepEqual(env.signaux, ['donnees']);
});

test('saisieAction : identifiants et note convertis ; champ vide de la requalification = valeur actuelle', () => {
  assert.deepEqual(saisieAction('affecter', { technicienId: '4', versionAttendue: '2' }), { technicienId: 4, versionAttendue: 2 });
  assert.deepEqual(saisieAction('affecter', { technicienId: '' }), { technicienId: null });
  assert.deepEqual(saisieAction('confirmer', { noteSatisfaction: '' }), { noteSatisfaction: null });
  assert.deepEqual(saisieAction('transferer', { equipeId: '2' }), { equipeId: 2 });
  assert.deepEqual(saisieAction('requalifier', { categorieId: '', impact: '', urgence: 'ELEVEE' }), { urgence: 'ELEVEE' });
});

/* ---------- Accueil et supervision après les actions (DF-26) ---------- */

async function valeurIndependante(env, utilisateur, adresse) {
  const [chemin, requete = ''] = adresse.split('?');
  if (chemin === ADRESSE_LISTE) return (await env.tickets.rechercher(utilisateur, filtresDeListe(adresse))).total;
  if (adresse === ADRESSE_ESCALADES) return (await env.supervision.ticketsEscalades(utilisateur)).length;
  const p = Object.fromEntries(new URLSearchParams(requete));
  if (chemin === '/app/admin/utilisateurs') return (await env.referentiels.listerUtilisateurs(utilisateur, p)).length;
  if (chemin === '/app/admin/equipes') return (await env.referentiels.listerEquipes(utilisateur, p)).length;
  if (chemin === '/app/admin/categories') return (await env.referentiels.listerCategories(utilisateur, p)).length;
  throw new Error(`adresse non prévue : ${adresse}`);
}

async function verifierCompteurs(env, etape) {
  for (const u of COMPTES) {
    const t = await env.accueil.tableauDeBord(u);
    for (const [cle, adresse] of Object.entries(ADRESSES_COMPTEURS[t.role])) {
      assert.equal(t.compteurs[cle], await valeurIndependante(env, u, adresse), `${etape}, compte ${u.id}, ${cle}`);
    }
  }
}

test('après chaque action, chaque compteur de l\'accueil vaut sa liste ; la charge de Q11 suit', async () => {
  const env = environnement();
  const etapes = [
    ['affecter', RESP, 38, { technicienId: '4' }],
    ['prendreEnCharge', PROX2, 38, {}],
    ['mettreEnAttente', PROX2, 38, { motifAttente: 'INTERVENTION_TIERS', message: 'Commande du matériel en cours.' }],
    ['escalader', TECH_EQUIPE3, 33, { motif: 'Le fournisseur ne répond plus.' }],
    ['transferer', PROX1, 23, { equipeId: '2', motif: 'Panne du commutateur de l’étage.' }],
    ['cloturerOffice', RESP, 7, {}],
    ['contester', DEM8, 11, { motif: 'L’imprimante refuse toujours le recto verso.' }],
    ['annuler', DEM7, 34, {}],
  ];
  await verifierCompteurs(env, 'départ');
  for (const [code, u, n, saisie] of etapes) {
    const chargeAvant = (await env.supervision.chargeParTechnicien(RESP)).map((c) => c.total).reduce((a, b) => a + b, 0);
    await agirDepuisPage(env, u, ref(n), code, saisie);
    await verifierCompteurs(env, `${code} ${n}`);
    const q11 = await env.supervision.chargeParTechnicien(RESP);
    const attendu = chargesTechniciens(env.magasin.lire(), env.horloge.maintenant());
    assert.deepEqual(q11.map((c) => c.total), attendu.map((c) => c.total), code);
    const chargeApres = q11.map((c) => c.total).reduce((a, b) => a + b, 0);
    const delta = { affecter: 1, transferer: -1, contester: 1 }[code] ?? 0;
    assert.equal(chargeApres, chargeAvant + delta, code);
  }
});

/* ---------- Conséquences et messages (B2, B4) ---------- */

test('conséquences : une phrase par action ; mise en attente selon le prompt', () => {
  const vue = { statut: 'EN_COURS', technicien: { nomComplet: 'Rim Jebali' }, nbReouvertures: 0 };
  assert.equal(texteConsequence('mettreEnAttente', 'T6', vue), 'Le ticket passera En attente : l’échéance de résolution s’arrêtera jusqu’à la reprise.');
  assert.match(texteConsequence('transferer', 'T13', vue), /sans technicien ; ses échéances ne changent pas/);
  assert.match(texteConsequence('contester', 'T11', vue), /chez Rim Jebali/);
  assert.doesNotMatch(texteConsequence('contester', 'T11', vue), /escaladé/);
  assert.match(texteConsequence('resoudre', 'T8', vue, { delaiValidationJours: 7 }), /7 jours/);
  for (const code of CODES_PG06) assert.ok(texteConsequence(code, null, vue).endsWith('.'), code);
});

test('messages de confirmation du prompt (B4)', () => {
  const fiche = { reference: ref(1), statutLibelle: 'En cours', technicien: { nomComplet: 'Rim Jebali' }, prioriteLibelle: 'Haute', equipe: { nom: 'Réseau et systèmes' }, escalade: false };
  const attendus = {
    affecter: 'Ticket affecté à Rim Jebali.',
    mettreEnAttente: 'Ticket mis en attente.',
    resoudre: 'Ticket résolu.',
    confirmer: 'Résolution confirmée : le ticket est clos.',
    contester: 'Résolution contestée : le ticket est rouvert.',
    requalifier: 'Ticket requalifié : priorité Haute.',
    transferer: 'Ticket transféré à Réseau et systèmes.',
    escalader: 'Ticket escaladé.',
    leverEscalade: 'Escalade levée.',
    cloturerOffice: 'Ticket clôturé d’office.',
  };
  for (const [code, texte] of Object.entries(attendus)) assert.equal(messageSucces(code, null, fiche), texte, code);
  assert.equal(messageSucces('annuler', 'T14', fiche), 'Ticket retiré.');
  assert.equal(messageSucces('annuler', 'T15', fiche), 'Ticket annulé.');
  // Déjà escaladé avant la contestation : pas de seconde phrase.
  assert.equal(messageSucces('contester', 'T11', { ...fiche, escalade: true }, { escalade: true }), 'Résolution contestée : le ticket est rouvert.');
  assert.ok(TITRE_RESUME.length > 0);
});

/* ---------- Vue tickets/action.html (D, B6, E6) ---------- */

test('vue : un formulaire POST par action de PG-06, avec ref, code, versionAttendue et bouton principal', () => {
  const html = sansCommentaires(lire('WEB-INF/vues/tickets/action.html'));
  const formulaires = [...html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)];
  const codes = formulaires.map((f) => f[1].match(/data-formulaire="([^"]+)"/)?.[1]);
  assert.deepEqual([...codes].sort(), [...CODES_PG06].sort());
  for (const [, attributs, corps] of formulaires) {
    const code = attributs.match(/data-formulaire="([^"]+)"/)[1];
    assert.match(attributs, /method="post"/, code);
    assert.match(attributs, /action="\/app\/tickets\/action"/, code);
    assert.match(attributs, /\bhidden\b/, code);
    assert.match(corps, new RegExp(`<input type="hidden" name="action" value="${code}">`), code);
    assert.match(corps, /name="versionAttendue"/, code);
    assert.match(corps, /name="ref"/, code);
    assert.match(corps, /<button type="submit" class="bouton-principal" data-envoi><\/button>/, code);
    assert.match(corps, /data-renoncer>Renoncer<\/a>/, code);
    // Fonctions complémentaires (B6, DF-06).
    assert.equal(/data-complementaire/.test(attributs), ACTIONS_COMPLEMENTAIRES.includes(code), code);
  }
  // Note de satisfaction : fonction C (EF-CLO-05).
  assert.match(html, /<fieldset[^>]*id="action-note"[^>]*data-complementaire/);
});

test('vue : champs obligatoires marqués, compteurs aux bornes du cahier', () => {
  const html = sansCommentaires(lire('WEB-INF/vues/tickets/action.html'));
  const bornes = { message: 1000, solution: 4000, motifDepassement: 500, decision: 500 };
  for (const [nom, max] of Object.entries(bornes)) {
    assert.match(html, new RegExp(`<textarea[^>]*name="${nom}"[^>]*data-compteur-max="${max}"`), nom);
  }
  for (const id of ['action-contestation', 'action-motif-requalification', 'action-motif-transfert', 'action-motif-escalade']) {
    const max = id === 'action-contestation' ? 1000 : 500;
    assert.match(html, new RegExp(`<textarea[^>]*id="${id}"[^>]*data-compteur-max="${max}"`), id);
  }
  assert.ok((html.match(/champ-obligatoire">obligatoire/g) ?? []).length >= 10);
  assert.doesNotMatch(html, /maxlength/);
});

test('adresseAction : retour de la fiche transmis (DF-33, DF-32 B9)', () => {
  assert.equal(adresseAction(ref(20), 'resoudre'), '/app/tickets/action?ref=TK-2026-000020&action=resoudre');
  assert.equal(adresseAction(ref(20), 'resoudre', '/app/tickets?vue=tous'), '/app/tickets/action?ref=TK-2026-000020&action=resoudre&retour=%2Fapp%2Ftickets%3Fvue%3Dtous');
});

/* ---------- DF-41 : fonction complémentaire masquée, ouverte par son adresse (reliquat A0.1, étape 12) ---------- */

test('DF-41 : réglage décoché, une action complémentaire ouverte par son adresse est masquée, sans 403 ni rappel', async () => {
  const env = environnement();
  env.magasin.reglages.ecrire({ ...env.magasin.reglages.lire(), complementaires: false });
  const f = await env.tickets.formulaireAction(TECH_EQUIPE3, ref(33), 'escalader');
  assert.deepEqual(f, { action: 'escalader', libelle: f.libelle, transition: f.transition, complementaire: true, masquee: true });
  assert.ok(f.libelle);
  for (const [code, u, n] of [['requalifier', PROX2, 19], ['transferer', PROX1, 23], ['leverEscalade', RESP, 13], ['annuler', RESP, 35]]) {
    assert.equal((await env.tickets.formulaireAction(u, ref(n), code)).masquee, true, code);
  }
  // Action de base : inchangée ; action non permise : toujours 403.
  assert.equal((await env.tickets.formulaireAction(PROX2, ref(20), 'mettreEnAttente')).masquee, false);
  assert.equal((await refus(env.tickets.formulaireAction(DEM7, ref(34), 'escalader'))).code, CODE_ACTION_NON_PERMISE);
  // Réglage recoché : la page normale revient.
  env.magasin.reglages.ecrire({ ...env.magasin.reglages.lire(), complementaires: true });
  const g = await env.tickets.formulaireAction(TECH_EQUIPE3, ref(33), 'escalader');
  assert.equal(g.masquee, false);
  assert.ok(g.rappel);
  assert.equal(env.ecritures.nombre, 0);
});

test('DF-41 : vue de la page d\'action, bloc masqué : titre, phrase et « Retour à la fiche », rien d\'autre', () => {
  const html = sansCommentaires(lire('WEB-INF/vues/tickets/action.html'));
  const bloc = html.match(/<div class="action-masquee" data-masquee hidden>([\s\S]*?)<\/div>/);
  assert.ok(bloc, 'bloc data-masquee');
  assert.match(bloc[1], /<p>Cette fonction complémentaire est masquée dans cette démonstration\.<\/p>/);
  assert.match(bloc[1], /<a class="lien-retour" href="[^"]*" data-lien-retour-masquee>Retour à la fiche<\/a>/);
  assert.equal((bloc[1].match(/<(p|a)\b/g) ?? []).length, 3, 'deux paragraphes et un lien, rien d\'autre');
  assert.doesNotMatch(bloc[0], /data-complementaire/, 'le bloc lui-même ne se masque pas');
  // Le bloc suit immédiatement le titre, dans le conteneur de la page.
  assert.match(html, /<h1 class="action-titre" data-champ="libelle">Action sur un ticket<\/h1>\s*<div class="action-masquee"/);
});
