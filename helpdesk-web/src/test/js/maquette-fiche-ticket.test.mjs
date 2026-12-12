// Étape 10 — fiche du ticket (PG-05, décision DF-32) : detail selon les rôles
// de la matrice 2.4 (TF-06, TF-15), engagements (B3, TF-09), commentaires
// (B5, RG-COM-01 à 04), interventions (B6, RG-INT-01 à 06, début de TF-14),
// actions affichées et actions sans champ (B8, RG-STA-06, RG-TIC-08),
// paramètre retour (B9), échappement (ENF-SEC-05) et vue tickets/detail.html.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  creerServiceTickets, presenterActions, ACTIONS_SANS_CHAMP, ACTIONS_COMPLEMENTAIRES, texteConstat,
  versSaisieLocale, depuisSaisieLocale,
} from '../../main/webapp/ressources/js/maquette/services/tickets.js';
import { creerMagasin } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { contexteDomaine } from '../../main/webapp/ressources/js/maquette/donnees/jeu-demonstration.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { creerServeur } from '../../main/webapp/ressources/js/maquette/serveur.js';
import { creerChangements } from '../../main/webapp/ressources/js/maquette/changements.js';
import { evaluerActions, ACTIONS } from '../../main/webapp/ressources/js/domaine/cycle-de-vie.js';
import { ajouterMinutes } from '../../main/webapp/ressources/js/domaine/sla.js';
import { formaterDateHeure } from '../../main/webapp/ressources/js/noyau/format.js';
import { adresseFiche } from '../../main/webapp/ressources/js/pages/tickets-liste.js';
import { geometrieJauge } from '../../main/webapp/ressources/js/composants/jauge.js';
import {
  texteActionSansChamp, texteCommentaire, repartirActions, ongletDepuisAdresse, texteEngagement,
  MESSAGE_CONFLIT_FICHE, MESSAGE_INTERVENTION, MESSAGE_INDISPONIBLE, ACTIONS_PRINCIPALES_MAX, ONGLETS,
  lireRetourFiche, adresseAction, RETOUR_FICHE_PAR_DEFAUT,
} from '../../main/webapp/ressources/js/pages/tickets-detail.js';
import { adresseFiche as adresseFicheAccueil } from '../../main/webapp/ressources/js/pages/accueil.js';

const RACINE_WEBAPP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../main/webapp');
const lire = (relatif) => readFileSync(path.join(RACINE_WEBAPP, relatif), 'utf8');
const sansCommentaires = (texte) => texte.replace(/<!--[\s\S]*?-->/g, '');
const espaces = (texte) => texte.normalize('NFKC');

const T0 = '2026-12-08T10:00:00.000Z';
const ADMIN = { id: 1 };
const RESP = { id: 2 };
const PROX1 = { id: 3 }; // technicien, équipe 1
const PROX2 = { id: 4 }; // technicien, équipe 1
const TECH_EQUIPE2 = { id: 5 }; // tech.reseau, équipe 2
const TECH_EQUIPE3 = { id: 6 }; // tech.applications, équipe 3
const DEM1 = { id: 7 };
const DEM2 = { id: 8 };

const stockageFactice = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

function environnement() {
  const horloge = creerHorloge({ heureReelle: () => Date.parse(T0), stockage: stockageFactice() });
  const magasin = creerMagasin({ stockage: stockageFactice(), horloge, cible: null });
  const brut = creerServeur({ latence: 0, attendre: async () => {}, reglages: magasin.reglages });
  const compteur = { appels: 0 };
  const serveur = { ...brut, appeler: (...a) => ((compteur.appels += 1), brut.appeler(...a)) };
  const changements = creerChangements({ canal: null });
  const signaux = [];
  changements.ecouter((origine) => signaux.push(origine));
  return { horloge, magasin, serveur: brut, compteur, signaux, tickets: creerServiceTickets({ magasin, serveur, horloge, changements }) };
}

const ticketDe = (magasin, reference) => magasin.lire().tickets.find((t) => t.reference === reference);
const empreinte = (magasin) => JSON.stringify(magasin.lire());

async function refus(promesse) {
  try {
    await promesse;
  } catch (erreur) {
    return erreur;
  }
  assert.fail('refus attendu');
  return null;
}

/* ---------- detail selon les rôles (matrice 2.4, TF-06, TF-15) ---------- */

test('detail : chaque rôle de la matrice 2.4 sur un même ticket ; un seul appel au serveur (Q02, Q12, Q13, Q14)', async () => {
  const env = environnement();
  const ref = 'TK-2026-000018'; // En attente, demandeur1, équipe 1, technicien PROX1
  const visibles = { DEM1, PROX1, PROX2, RESP };
  for (const [nom, u] of Object.entries(visibles)) {
    const avant = env.compteur.appels;
    const f = await env.tickets.detail(u, ref);
    assert.equal(env.compteur.appels - avant, 1, nom);
    assert.equal(f.ticket.reference, ref, nom);
    const support = nom !== 'DEM1';
    assert.equal(f.interventions !== null, support, nom);
    assert.equal(f.historique !== null, support, nom);
    assert.equal(f.formulaireCommentaire.interneAutorise, support, nom);
  }
  // Hors périmètre : demandeur2, technicien d'une autre équipe, administrateur (RG-TIC-07).
  for (const u of [DEM2, TECH_EQUIPE2, TECH_EQUIPE3, ADMIN]) assert.equal((await refus(env.tickets.detail(u, ref))).code, 'INTROUVABLE');
});

test('TF-06 : 404 identique pour une référence absente, mal formée, inexistante ou hors périmètre', async () => {
  const { tickets } = environnement();
  const horsPerimetre = await refus(tickets.detail(DEM2, 'TK-2026-000018'));
  for (const ref of ['', undefined, 'abc', 'TK-2026-999999', '<script>']) {
    assert.deepEqual(await refus(tickets.detail(DEM2, ref)), horsPerimetre, String(ref));
  }
  assert.equal(horsPerimetre.code, 'INTROUVABLE');
});

test('TF-15 : rien de réservé au support pour le demandeur ; une note interne nouvelle lui reste invisible', async () => {
  const { tickets, magasin } = environnement();
  const ref = 'TK-2026-000020'; // En cours, demandeur1, technicien PROX2
  await tickets.commenter(PROX2, ref, { contenu: 'Note secrète du support : mot de passe à réinitialiser.', interne: true });
  const vu = await tickets.detail(DEM1, ref);
  const texte = JSON.stringify(vu);
  assert.ok(!texte.includes('Note secrète du support'));
  assert.ok(vu.commentaires.every((c) => c.interne === false));
  assert.deepEqual([vu.interventions, vu.historique, vu.tempsPasseMin, vu.tempsPasseTexte, vu.formulaireIntervention], [null, null, null, null, null]);
  assert.equal(vu.formulaireCommentaire.interneAutorise, false);
  // Le technicien de l'équipe la lit, avec la mention interne.
  const support = await tickets.detail(PROX1, ref);
  assert.ok(support.commentaires.some((c) => c.interne && c.contenu.startsWith('Note secrète')));
  assert.ok(magasin.lire().commentaires.at(-1).interne);
});

test('B4 : qualification en mots courants de PG-04, demandeur et son service, « Non affecté » côté service seulement par la page', async () => {
  const { tickets } = environnement();
  const f = await tickets.detail(RESP, 'TK-2026-000029'); // Nouveau, sans technicien
  assert.ok(['Moi seulement', 'Plusieurs personnes', 'Tout un service, un site ou une application partagée'].includes(f.ticket.impactTexte));
  assert.ok(['Je peux continuer à travailler', 'Je travaille difficilement ou par un autre moyen', 'Le travail est arrêté'].includes(f.ticket.urgenceTexte));
  assert.equal(f.ticket.technicien, null);
  assert.ok(f.ticket.demandeur.nomComplet);
  assert.ok('service' in f.ticket.demandeur);
});

/* ---------- Engagements (B3) ---------- */

test('TF-09 : prise en charge avant l\'échéance -> En cours, engagement respecté, constat « Respecté, pris en charge le jj/mm/aaaa hh:mm »', async () => {
  const { tickets, magasin } = environnement();
  const ref = 'TK-2026-000030'; // Affecté à PROX2, échéance de prise en charge 14:00 UTC
  const avant = await tickets.detail(PROX2, ref);
  assert.equal(avant.ticket.priseEnCharge.etat, 'DANS_LES_DELAIS');
  assert.equal(avant.ticket.priseEnCharge.constatTexte, null);
  assert.equal(avant.ticket.priseEnCharge.jauge.seuil, null); // pas d'alerte sur la prise en charge (RG-SLA-05)
  assert.ok(avant.ticket.priseEnCharge.jauge.consomme > 0 && avant.ticket.priseEnCharge.jauge.consomme < 1);
  const action = avant.actionsFiche.find((a) => a.action === 'prendreEnCharge');
  assert.deepEqual([action.libelle, action.transition, action.sansChamp], ['Prendre en charge', 'T4', true]);

  const fiche = await tickets.agir(PROX2, ref, 'prendreEnCharge', { versionAttendue: avant.ticket.version });
  assert.equal(texteActionSansChamp('prendreEnCharge', fiche, action.transition), 'Ticket pris en charge.');
  const apres = await tickets.detail(PROX2, ref);
  assert.equal(apres.ticket.statut, 'EN_COURS');
  assert.equal(apres.ticket.priseEnCharge.etat, 'RESPECTE');
  // Refonte R10 : instant du constat en date-heure (ENF-ERG-07), jamais une heure seule.
  assert.equal(apres.ticket.priseEnCharge.constatTexte, `Respecté, pris en charge le ${formaterDateHeure(T0)}`);
  assert.equal(texteEngagement(apres.ticket.priseEnCharge), apres.ticket.priseEnCharge.constatTexte);
  assert.equal(ticketDe(magasin, ref).datePriseEnCharge, T0);
});

test('B3 : résolution en cours, résolue, suspendue ; suspensions cumulées et motif d\'attente', async () => {
  const { tickets } = environnement();
  const enCours = (await tickets.detail(RESP, 'TK-2026-000020')).ticket;
  assert.ok(['DANS_LES_DELAIS', 'A_RISQUE', 'DEPASSE'].includes(enCours.resolution.etat));
  assert.equal(texteEngagement(enCours.resolution), enCours.resolution.tempsRestantTexte);
  assert.ok(enCours.resolution.jauge.seuil > 0 && enCours.resolution.jauge.seuil < 1);

  const resolu = (await tickets.detail(RESP, 'TK-2026-000015')).ticket;
  assert.ok(['RESPECTE', 'NON_RESPECTE'].includes(resolu.resolution.etat));
  assert.equal(resolu.resolution.constatTexte, texteConstat(resolu.resolution.etatLibelle, resolu.resolution.date, 'résolu'));
  assert.match(resolu.resolution.constatTexte, /^(Respecté|Non respecté), résolu le \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
  assert.equal(resolu.resolution.tempsRestantTexte, null);
  assert.ok(resolu.solution);

  const enAttente = (await tickets.detail(RESP, 'TK-2026-000018')).ticket;
  assert.equal(enAttente.resolution.etat, 'SUSPENDU');
  assert.ok(enAttente.resolution.tempsRestantTexte); // figé au début de la suspension (RG-SLA-06)
  assert.ok(enAttente.motifAttenteLibelle && enAttente.debutSuspensionTexte);
  assert.ok(enAttente.resolution.jauge.segmentsSuspendus.length >= 1);
  assert.equal(typeof enAttente.suspensionCumuleeTexte, 'string');

  const annule = (await tickets.detail(RESP, 'TK-2026-000014')).ticket;
  assert.deepEqual([annule.priseEnCharge.etat, annule.resolution.etat], ['SANS_OBJET', 'SANS_OBJET']);
  assert.equal(texteEngagement(annule.resolution), 'Sans objet');
});

test('B3 : horloge avancée d\'une heure -> temps restant recalculé à la lecture (RG-ECH-01)', async () => {
  const { tickets, horloge } = environnement();
  const avant = (await tickets.detail(RESP, 'TK-2026-000020')).ticket.resolution;
  horloge.avancer(60);
  const apres = (await tickets.detail(RESP, 'TK-2026-000020')).ticket.resolution;
  assert.equal(apres.tempsRestantMin, avant.tempsRestantMin - 60);
  assert.ok(apres.jauge.consomme > avant.jauge.consomme);
});

test('jauge sans repère d\'alerte : seuil null (engagement de prise en charge)', () => {
  assert.equal(geometrieJauge({ consomme: 0.5, seuil: null }).seuil, null);
  assert.equal(typeof geometrieJauge({ consomme: 0.5 }).seuil, 'number');
});

/* ---------- Commentaires (B5) ---------- */

test('commentaire : bornes 1 et 4 000 ; vide et 4 001 refusés près du champ ; signal après succès seulement', async () => {
  const env = environnement();
  const ref = 'TK-2026-000020';
  for (const contenu of ['', '   ', 'x'.repeat(4001)]) {
    const e = await refus(env.tickets.commenter(DEM1, ref, { contenu }));
    assert.equal(e.code, 'CONDITION_NON_REMPLIE');
    assert.ok(e.champs.contenu);
  }
  assert.deepEqual(env.signaux, []);
  const version = ticketDe(env.magasin, ref).version;
  await env.tickets.commenter(DEM1, ref, { contenu: 'x' });
  await env.tickets.commenter(DEM1, ref, { contenu: 'y'.repeat(4000) });
  assert.deepEqual(env.signaux, ['donnees', 'donnees']);
  assert.equal(ticketDe(env.magasin, ref).version, version); // B10 : version inchangée
  assert.equal(texteCommentaire({ interne: false, statutAvant: 'EN_COURS', fiche: { statut: 'EN_COURS' } }), 'Commentaire publié.');
  assert.equal(texteCommentaire({ interne: true, statutAvant: 'EN_COURS', fiche: { statut: 'EN_COURS' } }), 'Note interne ajoutée.');
});

test('commentaire : note interne refusée au demandeur ; ticket clos refusé et formulaire fermé (RG-COM-02, RG-COM-03)', async () => {
  const { tickets, magasin } = environnement();
  await assert.rejects(tickets.commenter(DEM1, 'TK-2026-000020', { contenu: 'Note', interne: true }), { code: 'ROLE_NON_AUTORISE' });
  const avant = empreinte(magasin);
  const clos = 'TK-2026-000001'; // Clos, demandeur1
  const e = await refus(tickets.commenter(DEM1, clos, { contenu: 'Encore un souci.' }));
  assert.ok(e.code && e.code !== 'CONDITION_NON_REMPLIE');
  assert.equal(empreinte(magasin), avant);
  const f = await tickets.detail(DEM1, clos);
  assert.deepEqual(f.formulaireCommentaire, { ouvert: false, interneAutorise: false, clos: true });
  assert.deepEqual(f.actionsFiche, []); // aucune action sur un ticket clos (RG-STA-03)
});

test('RG-COM-04 : réponse du demandeur à une attente d\'information -> reprise, version +1, message de B5', async () => {
  const { tickets, magasin } = environnement();
  const t = magasin.lire().tickets.find((x) => x.statut === 'EN_ATTENTE' && x.motifAttente === 'INFORMATION_DEMANDEUR');
  const avant = await tickets.detail({ id: t.demandeurId }, t.reference);
  const fiche = await tickets.commenter({ id: t.demandeurId }, t.reference, { contenu: 'Voici le message d\'erreur demandé.' });
  assert.equal(fiche.statut, 'EN_COURS');
  assert.equal(fiche.version, t.version + 1); // la reprise modifie le ticket (DF-18)
  assert.equal(
    texteCommentaire({ interne: false, statutAvant: avant.ticket.statut, fiche }),
    'Commentaire publié. Le ticket a repris : il passe En cours.',
  );
});

/* ---------- Interventions (B6) ---------- */

test('intervention : technicien affecté et ticket En cours seulement ; formulaire ouvert selon le domaine (RG-INT-02)', async () => {
  const { tickets } = environnement();
  const saisie = { type: 'A_DISTANCE', dateDebut: '2026-12-08T09:00:00.000Z', dureeMin: '30', compteRendu: 'Prise de main à distance du poste.' };
  const ref = 'TK-2026-000020'; // En cours, PROX2
  const fi = (await tickets.detail(PROX2, ref)).formulaireIntervention;
  assert.deepEqual([fi.debutMax, fi.debutDefaut], [versSaisieLocale(T0), versSaisieLocale(T0)]);
  assert.equal(fi.debutMin, versSaisieLocale(ticketDe(environnement().magasin, ref).dateCreation));
  assert.deepEqual(fi.types.map((t) => t.libelle), ['À distance', 'Sur site', 'Téléphone', 'Atelier']);
  for (const u of [PROX1, RESP]) {
    assert.equal((await tickets.detail(u, ref)).formulaireIntervention, null);
    // Technicien de l'équipe non affecté : LIEN_ABSENT ; responsable : ROLE_NON_AUTORISE (RG-STA-02).
    await assert.rejects(tickets.enregistrerIntervention(u, ref, saisie), (e) => ['LIEN_ABSENT', 'ROLE_NON_AUTORISE'].includes(e.code));
  }
  // Ticket Affecté : pas encore pris en charge.
  assert.equal((await tickets.detail(PROX2, 'TK-2026-000030')).formulaireIntervention, null);
  await assert.rejects(tickets.enregistrerIntervention(PROX2, 'TK-2026-000030', saisie), (e) => e.code !== 'CONDITION_NON_REMPLIE');
});

test('intervention : bornes de durée, de début et de compte rendu (RG-INT-01, RG-INT-03)', async () => {
  const { tickets, magasin } = environnement();
  const ref = 'TK-2026-000020';
  const creation = ticketDe(magasin, ref).dateCreation;
  const base = { type: 'SUR_SITE', dateDebut: T0, dureeMin: '30', compteRendu: 'Contrôle du câblage.' };
  const refusSur = async (champ, valeur) => {
    const e = await refus(tickets.enregistrerIntervention(PROX2, ref, { ...base, [champ]: valeur }));
    assert.equal(e.code, 'CONDITION_NON_REMPLIE', `${champ}=${valeur}`);
    assert.ok(e.champs[champ], `${champ}=${valeur}`);
  };
  await refusSur('dureeMin', '0');
  await refusSur('dureeMin', '1441');
  await refusSur('dureeMin', '2.5');
  await refusSur('dateDebut', ajouterMinutes(creation, -1));
  await refusSur('dateDebut', ajouterMinutes(T0, 1));
  await refusSur('dateDebut', '');
  await refusSur('compteRendu', 'x'.repeat(9));
  await refusSur('compteRendu', 'x'.repeat(2001));
  await refusSur('type', 'COURRIER');
  for (const variante of [{ dureeMin: '1' }, { dureeMin: '1440' }, { dateDebut: creation }, { compteRendu: 'x'.repeat(10) }, { compteRendu: 'x'.repeat(2000) }]) {
    await tickets.enregistrerIntervention(PROX2, ref, { ...base, ...variante });
  }
});

test('TF-14 (début) : une intervention de 30 minutes -> « Temps passé : 30 min » ; version inchangée', async () => {
  const { tickets, magasin } = environnement();
  // Ticket En cours sans intervention : TK-2026-000024 est En attente ; on reprend celui-ci d'abord.
  const ref = 'TK-2026-000024';
  const t = ticketDe(magasin, ref);
  await tickets.agir({ id: t.technicienId }, ref, 'prendreEnCharge', { versionAttendue: t.version }); // T7, reprise
  const version = ticketDe(magasin, ref).version;
  await tickets.enregistrerIntervention({ id: t.technicienId }, ref, { type: 'TELEPHONE', dateDebut: T0, dureeMin: 30, compteRendu: 'Appel au demandeur et réglage du poste.' });
  const f = await tickets.detail({ id: t.technicienId }, ref);
  assert.equal(f.tempsPasseMin, 30);
  assert.equal(espaces(f.tempsPasseTexte), '30 min');
  assert.equal(f.interventions.length, 1);
  assert.deepEqual([f.interventions[0].typeLibelle, espaces(f.interventions[0].dureeTexte)], ['Téléphone', '30 min']);
  assert.equal(ticketDe(magasin, ref).version, version);
  assert.equal(MESSAGE_INTERVENTION, 'Intervention enregistrée.');
});

/* ---------- Actions (B8) ---------- */

test('RG-STA-06 : actions affichées exactement égales à evaluerActions, pour chaque statut et chaque rôle', async () => {
  const { tickets, magasin } = environnement();
  const d = magasin.lire();
  const vus = new Set();
  for (const t of d.tickets) {
    const acteurs = [{ id: t.demandeurId }, RESP, PROX1, PROX2, TECH_EQUIPE2, TECH_EQUIPE3];
    if (t.technicienId) acteurs.push({ id: t.technicienId });
    for (const acteur of acteurs) {
      const f = await tickets.detail(acteur, t.reference).catch((e) => e);
      if (f.code === 'INTROUVABLE') continue;
      const u = d.utilisateurs.find((x) => x.id === acteur.id);
      const attendu = evaluerActions(t, u, contexteDomaine(d, T0)).filter((a) => a.permise && ACTIONS[a.action].pg06);
      assert.deepEqual(f.actionsFiche.map((a) => [a.action, a.libelle]), attendu.map((a) => [a.action, a.libelle]), `${t.reference} / ${u.role} ${u.id}`);
      vus.add(`${t.statut}/${u.role}`);
    }
  }
  // Les huit statuts ont été vus par les trois rôles du support et du demandeur.
  for (const statut of ['NOUVEAU', 'AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'RESOLU', 'REOUVERT', 'CLOS', 'ANNULE']) {
    for (const role of ['DEMANDEUR', 'TECHNICIEN', 'RESPONSABLE']) assert.ok(vus.has(`${statut}/${role}`), `${statut}/${role}`);
  }
});

test('B8 : actions sans champ, complémentaires, répartition en boutons et menu « Autres actions »', () => {
  assert.deepEqual([...ACTIONS_SANS_CHAMP], ['sAttribuer', 'prendreEnCharge']);
  assert.deepEqual([...ACTIONS_COMPLEMENTAIRES], ['requalifier', 'transferer', 'escalader', 'leverEscalade', 'annuler']);
  const evaluees = Object.keys(ACTIONS).map((code) => ({ action: code, libelle: ACTIONS[code].libelle, transition: null, permise: ACTIONS[code].pg06 }));
  const toutes = presenterActions(evaluees);
  assert.equal(toutes.length, 13);
  const { principales, autres } = repartirActions(toutes);
  assert.ok(principales.length <= ACTIONS_PRINCIPALES_MAX);
  assert.deepEqual(principales.slice(0, 2).map((a) => a.action), ['sAttribuer', 'prendreEnCharge']); // toujours des boutons
  assert.ok(principales.every((a) => !a.complementaire));
  assert.deepEqual([...principales, ...autres].map((a) => a.action).sort(), toutes.map((a) => a.action).sort());
  // Technicien affecté, ticket En cours : deux boutons, le reste dans le menu ;
  // refonte R10 : « Résoudre » (fait avancer le ticket) d'abord, donc principal.
  const enCours = toutes.filter((a) => ['mettreEnAttente', 'resoudre', 'requalifier', 'transferer', 'escalader'].includes(a.action));
  const r = repartirActions(enCours);
  assert.deepEqual(r.principales.map((a) => a.action), ['resoudre', 'mettreEnAttente']);
  assert.deepEqual(r.autres.map((a) => a.action), ['requalifier', 'transferer', 'escalader']);
  assert.equal(adresseAction('TK-2026-000020', 'resoudre'), '/app/tickets/action?ref=TK-2026-000020&action=resoudre');
});

test('actions sans champ : M\'attribuer et Reprendre ; conflit de version entre deux fenêtres ; panne sans écriture', async () => {
  const env = environnement();
  // M'attribuer depuis la fiche (T3), même texte qu'à l'étape 8.
  const nouveau = 'TK-2026-000038'; // Nouveau, équipe 1
  const lu1 = await env.tickets.detail(PROX1, nouveau);
  const lu2 = await env.tickets.detail(PROX2, nouveau); // seconde fenêtre, ouverte avant
  assert.ok(lu1.actionsFiche.some((a) => a.action === 'sAttribuer' && a.libelle === "M'attribuer"));
  const fiche = await env.tickets.agir(PROX1, nouveau, 'sAttribuer', { versionAttendue: lu1.ticket.version });
  assert.equal(texteActionSansChamp('sAttribuer', fiche, 'T3'), `Ticket ${nouveau} attribué : il passe En cours.`);
  const conflit = await refus(env.tickets.agir(PROX2, nouveau, 'sAttribuer', { versionAttendue: lu2.ticket.version }));
  assert.equal(conflit.code, 'CONFLIT_VERSION');
  assert.equal(MESSAGE_CONFLIT_FICHE, 'Ce ticket a été modifié, rechargez la fiche.');

  // Reprendre (T12) un ticket Rouvert.
  const rouvert = env.magasin.lire().tickets.find((t) => t.statut === 'REOUVERT');
  const lu = await env.tickets.detail({ id: rouvert.technicienId }, rouvert.reference);
  const reprendre = lu.actionsFiche.find((a) => a.action === 'prendreEnCharge');
  assert.deepEqual([reprendre.libelle, reprendre.transition], ['Reprendre', 'T12']);
  const repris = await env.tickets.agir({ id: rouvert.technicienId }, rouvert.reference, 'prendreEnCharge', { versionAttendue: lu.ticket.version });
  assert.equal(texteActionSansChamp('prendreEnCharge', repris, 'T12'), 'Ticket repris.');

  // Panne : rien n'est écrit, aucun signal.
  const affecte = await env.tickets.detail(PROX1, 'TK-2026-000036');
  const avant = empreinte(env.magasin);
  const signaux = env.signaux.length;
  env.serveur.definirPanne('serveur', true);
  assert.equal((await refus(env.tickets.agir(PROX1, 'TK-2026-000036', 'prendreEnCharge', { versionAttendue: affecte.ticket.version }))).code, 'SERVEUR_INDISPONIBLE');
  assert.equal((await refus(env.tickets.commenter(PROX1, 'TK-2026-000036', { contenu: 'Bonjour' }))).code, 'SERVEUR_INDISPONIBLE');
  env.serveur.definirPanne('serveur', false);
  assert.equal(empreinte(env.magasin), avant);
  assert.equal(env.signaux.length, signaux);
  assert.equal(MESSAGE_INDISPONIBLE, 'Le service est momentanément indisponible. Réessayez dans un instant.');
});

/* ---------- Retour à la liste (B9) ---------- */

test('B9 : paramètre retour nettoyé comme celui de la garde ; défaut /app/tickets?vue=mes-demandes', () => {
  assert.equal(RETOUR_FICHE_PAR_DEFAUT, '/app/tickets?vue=mes-demandes');
  const liste = '/app/tickets?vue=tous&statut=EN_COURS&page=2';
  const adresse = adresseFiche('TK-2026-000020', liste);
  assert.ok(adresse.startsWith('/app/tickets/detail?ref=TK-2026-000020&retour='));
  assert.equal(lireRetourFiche(new URL(adresse, 'http://localhost').search), liste);
  assert.equal(lireRetourFiche('?ref=TK-2026-000020&retour=%2Fapp%2Faccueil'), '/app/accueil');
  for (const mauvais of ['https://exemple.org/app/', '//exemple.org/app/', '/connexion', '/app/../erreur', '/app/%2e%2e/x', '/app\\x', '/app/tickets/detail?ref=TK-2026-000001', '']) {
    assert.equal(lireRetourFiche(`?retour=${encodeURIComponent(mauvais)}`), RETOUR_FICHE_PAR_DEFAUT, mauvais);
  }
  assert.equal(lireRetourFiche('?ref=TK-2026-000020'), RETOUR_FICHE_PAR_DEFAUT);
  assert.equal(adresseFiche('TK-2026-000020'), '/app/tickets/detail?ref=TK-2026-000020');
});

test('B9 : la liste et l\'accueil renseignent le retour de leurs liens vers la fiche', () => {
  assert.equal(adresseFicheAccueil('TK-2026-000020'), '/app/tickets/detail?ref=TK-2026-000020&retour=%2Fapp%2Faccueil');
  const liste = lire('/ressources/js/pages/tickets-liste.js');
  assert.match(liste, /champ\('lien'\)\.href = adresseFiche\(ligne\.reference, cheminCourant\(\)\)/);
  assert.match(liste, /location\.assign\(adresseFiche\(fiche\.reference, cheminCourant\(\)\)\)/);
  // Une seule fabrique d'adresse de fiche : adresseFiche ; l'accueil et la fiche ne l'assemblent pas à la main.
  assert.equal((liste.match(/tickets\/detail\?ref=/g) ?? []).length, 1);
  for (const page of ['accueil.js', 'tickets-detail.js', 'tickets-nouveau.js']) {
    assert.doesNotMatch(lire(`/ressources/js/pages/${page}`), /tickets\/detail\?ref=/, page);
  }
});

/* ---------- Saisie d'une date et heure (heure de Tunis) ---------- */

test('datetime-local : instant UTC <-> heure de Tunis, à la minute ; valeur impossible refusée', async () => {
  // Le service accepte la valeur du champ (heure de Tunis) et l'enregistre en UTC.
  const { tickets, magasin } = environnement();
  await tickets.enregistrerIntervention(PROX2, 'TK-2026-000020', { type: 'ATELIER', dateDebut: versSaisieLocale(T0), dureeMin: '15', compteRendu: 'Remplacement du rouleau.' });
  assert.equal(magasin.lire().interventions.at(-1).dateDebut, T0);
  const e = await refus(tickets.enregistrerIntervention(PROX2, 'TK-2026-000020', { type: 'ATELIER', dateDebut: '2026-02-31T10:00', dureeMin: '15', compteRendu: 'Remplacement du rouleau.' }));
  assert.ok(e.champs.dateDebut);
  assert.equal(versSaisieLocale('2026-12-08T09:05:30.000Z'), '2026-12-08T10:05');
  assert.equal(depuisSaisieLocale('2026-12-08T10:05'), '2026-12-08T09:05:00.000Z');
  assert.equal(depuisSaisieLocale(versSaisieLocale(T0)), T0);
  for (const mauvais of ['', '2026-02-31T10:00', '2026-12-08 10:05', '2026-12-08T25:00', null]) assert.equal(depuisSaisieLocale(mauvais), null);
});

/* ---------- Échappement (ENF-SEC-05) ---------- */

test('échappement : un commentaire et un titre contenant une balise script reviennent tels quels, en texte', async () => {
  const { tickets } = environnement();
  const piege = '<script>alert("x")</script>';
  await tickets.commenter(DEM1, 'TK-2026-000020', { contenu: piege });
  const f = await tickets.detail(DEM1, 'TK-2026-000020');
  assert.equal(f.commentaires.at(-1).contenu, piege);
  const fiche = await tickets.declarer(DEM1, {
    titre: `Titre ${piege}`, description: 'Description assez longue pour être acceptée.', categorieId: 4, impact: 'FAIBLE', urgence: 'FAIBLE',
  });
  assert.equal((await tickets.detail(DEM1, fiche.reference)).ticket.titre, `Titre ${piege}`);
  // Le contrôleur écrit par textContent ou par attribut, jamais par innerHTML (gabarit.test.mjs le vérifie aussi).
  const controleur = lire('/ressources/js/pages/tickets-detail.js');
  assert.doesNotMatch(controleur, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});

/* ---------- Vue et contrôleur ---------- */

test('vue detail.html : onglets ARIA, blocs du support en data-roles, modèles, formulaires portant la version', () => {
  const html = sansCommentaires(lire('/WEB-INF/vues/tickets/detail.html'));
  assert.match(html, /<body data-page="tickets-detail" data-acces="protege">/);
  assert.match(html, /role="tablist"/);
  for (const nom of ONGLETS) {
    assert.match(html, new RegExp(`role="tab" id="onglet-${nom}" aria-controls="panneau-${nom}"`));
    assert.match(html, new RegExp(`role="tabpanel" id="panneau-${nom}" aria-labelledby="onglet-${nom}"`));
  }
  for (const nom of ['interventions', 'historique']) {
    assert.match(html, new RegExp(`id="onglet-${nom}"[^>]*data-roles="TECHNICIEN RESPONSABLE"`));
    assert.match(html, new RegExp(`id="panneau-${nom}"[^>]*data-roles="TECHNICIEN RESPONSABLE"`));
  }
  assert.match(html, /class="case-note-interne" data-roles="TECHNICIEN RESPONSABLE"/);
  for (const modele of ['commentaire', 'intervention', 'historique', 'action-formulaire', 'action-lien', 'autres-actions', 'menu-lien']) {
    assert.match(html, new RegExp(`<template data-modele="${modele}">`), modele);
  }
  assert.equal((html.match(/name="versionAttendue"/g) ?? []).length, 3); // commentaire, intervention, action sans champ
  assert.match(html, /action="\/app\/tickets\/commentaires"/); // EchangeServlet (7.3)
  assert.match(html, /action="\/app\/tickets\/interventions"/);
  assert.match(html, /action="\/app\/tickets\/action"/);
  assert.match(html, /Ce ticket est clos : il n'accepte plus de commentaire\./);
  assert.match(html, />Publier</);
  assert.match(html, /data-compteur-max="4000"/);
  assert.match(html, /data-compteur-max="2000"/);
  assert.match(html, /min="1" max="1440"/);
  assert.match(html, /Note interne\s*<\/span>/);
  assert.match(html, /Retour à la liste/);
  assert.match(html, /Autres actions/);
  assert.match(html, /Temps passé : /);
  assert.doesNotMatch(html, /Cette page arrive/);
});

test('onglet gardé dans l\'adresse ; textes des messages', () => {
  assert.equal(ongletDepuisAdresse('#historique', ONGLETS), 'historique');
  assert.equal(ongletDepuisAdresse('#historique', ['echanges']), 'echanges'); // demandeur
  assert.equal(ongletDepuisAdresse('', ONGLETS), 'echanges');
  assert.equal(ongletDepuisAdresse('#inconnu', ONGLETS), 'echanges');
  assert.equal(texteActionSansChamp('prendreEnCharge', {}, 'T7'), 'Ticket repris.');
});
