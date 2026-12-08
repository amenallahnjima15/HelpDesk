// Service des tickets (maquette/services/tickets.js) : listes Q03, Q04, Q05,
// Q16 (tri, filtres, pagination), fiche Q02, Q12 à Q14 selon la matrice 2.4,
// cloisonnement (RG-TIC-07), écritures tout ou rien, version (RG-TIC-08),
// horloge avancée (RG-ECH-01).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { creerServiceTickets, LIGNES_PAR_PAGE } from '../../main/webapp/ressources/js/maquette/services/tickets.js';
import { creerMagasin, CLE_MAGASIN } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { creerServeur } from '../../main/webapp/ressources/js/maquette/serveur.js';
import { comparerInstants } from '../../main/webapp/ressources/js/domaine/sla.js';

const T0 = '2026-12-08T10:00:00.000Z';
const stockageFactice = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

/** Environnement isolé : stockage factice, horloge fixe, serveur sans latence. */
function environnement() {
  const stockage = stockageFactice();
  const horloge = creerHorloge({ heureReelle: () => Date.parse(T0), stockage: stockageFactice() });
  const magasin = creerMagasin({ stockage, horloge, cible: null });
  const serveur = creerServeur({ latence: 0, attendre: async () => {}, reglages: magasin.reglages });
  return { stockage, horloge, magasin, serveur, tickets: creerServiceTickets({ magasin, serveur, horloge }) };
}

const ADMIN = { id: 1 };
const RESP = { id: 2 };
const PROX1 = { id: 3 };
const RESEAU = { id: 5 };
const APPLIS = { id: 6 };
const DEM1 = { id: 7 };
const DEM2 = { id: 8 };
const DATE_TEXTE = /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/;

const croissant = (valeurs) => valeurs.every((v, i) => i === 0 || comparerInstants(valeurs[i - 1], v) <= 0);

test('Q03 — Mes demandes : les seuls tickets du demandeur, les plus récents d\'abord', async () => {
  const { tickets, magasin } = environnement();
  const r = await tickets.rechercher(DEM1, { vue: 'mes-demandes' });
  const attendus = magasin.lire().tickets.filter((t) => t.demandeurId === DEM1.id);
  assert.equal(r.requete, 'Q03');
  assert.equal(r.total, attendus.length);
  assert.ok(r.lignes.every((l) => l.demandeur.id === DEM1.id));
  assert.ok(croissant(r.lignes.map((l) => l.dateCreation).reverse()));
});

test('Q04 — File de mon équipe : tickets Nouveau de l\'équipe, par échéance de prise en charge (RG-AFF-08, TF-07)', async () => {
  const { tickets, magasin } = environnement();
  const r = await tickets.rechercher(RESEAU, { vue: 'file-equipe' });
  const attendus = magasin.lire().tickets.filter((t) => t.statut === 'NOUVEAU' && t.equipeId === 2);
  assert.equal(r.requete, 'Q04');
  assert.equal(r.total, attendus.length);
  assert.ok(r.total >= 2);
  assert.ok(r.lignes.every((l) => l.statut === 'NOUVEAU' && l.equipe.id === 2));
  assert.ok(croissant(r.lignes.map((l) => l.priseEnCharge.echeance)));
  await assert.rejects(tickets.rechercher(DEM1, { vue: 'file-equipe' }), { code: 'ACCES_REFUSE' });
});

test('Q05 — Mes tickets : tickets affectés au technicien, par échéance de résolution (RG-AFF-08)', async () => {
  const { tickets, magasin } = environnement();
  const r = await tickets.rechercher(APPLIS, { vue: 'mes-tickets' });
  assert.equal(r.requete, 'Q05');
  // Sans statut dans l'adresse : tous sauf Clos et Annulé (DF-28, B2).
  assert.equal(r.total, magasin.lire().tickets.filter((t) => t.technicienId === APPLIS.id && !['CLOS', 'ANNULE'].includes(t.statut)).length);
  assert.ok(croissant(r.lignes.map((l) => l.resolution.echeance)));
  const actifs = await tickets.rechercher(APPLIS, { vue: 'mes-tickets', statuts: ['AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'REOUVERT'] });
  assert.ok(actifs.lignes.every((l) => ['AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'REOUVERT'].includes(l.statut)));
  assert.ok(actifs.total <= r.total);
  // Un statut final demandé explicitement est servi.
  const clos = await tickets.rechercher(APPLIS, { vue: 'mes-tickets', statuts: ['CLOS'] });
  assert.equal(clos.total, magasin.lire().tickets.filter((t) => t.technicienId === APPLIS.id && t.statut === 'CLOS').length);
});

test('Q16 — Tous les tickets : 20 lignes par page, page hors limites ramenée à la dernière (PG-03)', async () => {
  const { tickets } = environnement();
  const p1 = await tickets.rechercher(RESP, { vue: 'tous' }, 1);
  const p2 = await tickets.rechercher(RESP, { vue: 'tous' }, 2);
  const p9 = await tickets.rechercher(RESP, { vue: 'tous' }, 9);
  assert.equal(LIGNES_PAR_PAGE, 20);
  assert.deepEqual([p1.total, p1.pages, p1.lignes.length, p2.lignes.length], [40, 2, 20, 20]);
  assert.equal(p9.page, 2);
  assert.deepEqual(p9.lignes.map((l) => l.reference), p2.lignes.map((l) => l.reference));
  assert.equal((await tickets.rechercher(RESP, { vue: 'tous' }, 'x')).page, 1);
  const toutes = [...p1.lignes, ...p2.lignes].map((l) => l.reference);
  assert.equal(new Set(toutes).size, 40);
  assert.ok(croissant([...p1.lignes, ...p2.lignes].map((l) => l.dateCreation).reverse()));
  await assert.rejects(tickets.rechercher(DEM1, { vue: 'tous' }), { code: 'ACCES_REFUSE' });
  await assert.rejects(tickets.rechercher(PROX1, { vue: 'tous' }), { code: 'ACCES_REFUSE' });
});

test('Q16 — recherche par mot du titre (sans casse ni accents) ou par référence ; texte de 100 caractères au plus', async () => {
  const { tickets, magasin } = environnement();
  const wifi = await tickets.rechercher(RESP, { vue: 'tous', texte: 'WI-FI' });
  assert.ok(wifi.total >= 1);
  assert.ok(wifi.lignes.every((l) => /wi-fi/i.test(l.titre)));
  const accents = await tickets.rechercher(RESP, { vue: 'tous', texte: 'ecran' });
  assert.ok(accents.lignes.some((l) => l.titre.includes('écran') || l.titre.includes('Écran')));
  const ref = magasin.lire().tickets[4].reference;
  const parRef = await tickets.rechercher(RESP, { vue: 'tous', texte: ref.toLowerCase() });
  assert.deepEqual(parRef.lignes.map((l) => l.reference), [ref]);
  // TF-28 : apostrophe et point-virgule sans erreur ni effet de bord.
  assert.equal((await tickets.rechercher(RESP, { vue: 'tous', texte: "l'imprimante; DROP" })).total, 0);
  // Plus de 100 caractères : non appliqué, message près du champ (DF-28, B5).
  const long = await tickets.rechercher(RESP, { vue: 'tous', texte: 'x'.repeat(101) });
  assert.deepEqual([long.total, long.erreurs.texte], [40, 'Le texte recherché compte 100 caractères au plus.']);
  // Le demandeur ne trouve que dans ses tickets.
  const autre = magasin.lire().tickets.find((t) => t.demandeurId === DEM2.id);
  assert.equal((await tickets.rechercher(DEM1, { texte: autre.reference })).total, 0);
});

test('filtres : statuts, priorités, catégorie, équipe ; valeur inconnue ignorée (EF-TIC-04, PG-03)', async () => {
  const { tickets, magasin } = environnement();
  const d = magasin.lire();
  const nb = (filtre) => d.tickets.filter(filtre).length;
  assert.equal((await tickets.rechercher(RESP, { vue: 'tous', statuts: ['EN_COURS'] })).total, nb((t) => t.statut === 'EN_COURS'));
  assert.equal((await tickets.rechercher(RESP, { vue: 'tous', priorites: ['CRITIQUE', 'HAUTE'] })).total, nb((t) => ['CRITIQUE', 'HAUTE'].includes(t.priorite)));
  assert.equal((await tickets.rechercher(RESP, { vue: 'tous', categorie: 6 })).total, nb((t) => t.categorieId === 6));
  assert.equal((await tickets.rechercher(RESP, { vue: 'tous', equipe: 3 })).total, nb((t) => t.equipeId === 3));
  assert.equal((await tickets.rechercher(RESP, { vue: 'tous', etatSla: 'A_RISQUE' })).total, 3);
  // Valeurs inconnues : ignorées.
  const r = await tickets.rechercher(RESP, { vue: 'tous', statuts: ['FERME'], priorites: 'URGENTE', categorie: 99, equipe: 99 });
  assert.equal(r.total, 40);
  const f = r.filtresAppliques;
  assert.deepEqual([f.statuts, f.priorites, f.categorie, f.equipe], [[], [], null, null]);
});

test('objet de vue d\'une ligne : libellés, dates formatées, états SLA et temps restant (RG-ECH-04)', async () => {
  const { tickets } = environnement();
  const { lignes } = await tickets.rechercher(RESP, { vue: 'tous', etatSla: 'DEPASSE' });
  const l = lignes[0];
  assert.match(l.dateCreationTexte, DATE_TEXTE);
  assert.match(l.resolution.echeanceTexte, DATE_TEXTE);
  assert.equal(l.resolution.etatLibelle, 'Dépassé');
  assert.ok(l.resolution.tempsRestantMin < 0);
  assert.match(l.resolution.tempsRestantTexte, /^retard de /);
  assert.ok(l.statutLibelle && l.prioriteLibelle && l.typeLibelle && l.categorie.nom && l.equipe.nom && l.demandeur.nomComplet);
  // Copie : modifier la vue ne change rien.
  l.titre = 'modifié';
  assert.notEqual((await tickets.rechercher(RESP, { vue: 'tous', etatSla: 'DEPASSE' })).lignes[0].titre, 'modifié');
});

test('cloisonnement : demandeur2 ne voit pas un ticket de demandeur1 -> INTROUVABLE, comme une référence inexistante (RG-TIC-07, TF-06)', async () => {
  const { tickets, magasin } = environnement();
  const deDem1 = magasin.lire().tickets.find((t) => t.demandeurId === DEM1.id);
  const horsPerimetre = await tickets.detail(DEM2, deDem1.reference).catch((e) => e);
  const inexistant = await tickets.detail(DEM2, 'TK-2026-999999').catch((e) => e);
  assert.equal(horsPerimetre.code, 'INTROUVABLE');
  assert.deepEqual(horsPerimetre, inexistant);
  await assert.rejects(tickets.commenter(DEM2, deDem1.reference, { contenu: 'Bonjour' }), { code: 'INTROUVABLE' });
  await assert.rejects(tickets.agir(DEM2, deDem1.reference, 'confirmer', { versionAttendue: deDem1.version }), { code: 'INTROUVABLE' });
  // L'administrateur ne voit que ses tickets (matrice 2.4).
  await assert.rejects(tickets.detail(ADMIN, deDem1.reference), { code: 'INTROUVABLE' });
  assert.equal((await tickets.detail(DEM1, deDem1.reference)).ticket.reference, deDem1.reference);
});

test('Q12 — le demandeur ne lit aucune note interne ; ni interventions ni historique (RG-COM-02, RG-INT-07, TF-15)', async () => {
  const { tickets, magasin } = environnement();
  const d = magasin.lire();
  const note = d.commentaires.find((c) => c.interne);
  const ticket = d.tickets.find((t) => t.id === note.ticketId);
  const demandeur = { id: ticket.demandeurId };
  const vu = await tickets.detail(demandeur, ticket.reference);
  const tous = d.commentaires.filter((c) => c.ticketId === ticket.id);
  assert.equal(vu.commentaires.length, tous.filter((c) => !c.interne).length);
  assert.ok(vu.commentaires.length < tous.length);
  assert.ok(vu.commentaires.every((c) => c.interne === false));
  assert.equal(vu.interventions, null);
  assert.equal(vu.historique, null);
  assert.equal(vu.tempsPasseMin, null);
  // Le technicien de l'équipe et le responsable lisent tout (Q12 avec internes, Q13, Q14).
  for (const support of [{ id: ticket.technicienId }, RESP]) {
    const complet = await tickets.detail(support, ticket.reference);
    assert.ok(complet.commentaires.some((c) => c.interne));
    assert.ok(complet.interventions.length >= 1);
    assert.equal(complet.tempsPasseMin, complet.interventions.reduce((s, i) => s + i.dureeMin, 0)); // RG-INT-06
    assert.ok(complet.historique.length >= 1);
  }
});

test('Q02, Q14 — fiche complète, historique du plus récent au plus ancien, actions évaluées par le domaine', async () => {
  const { tickets, magasin } = environnement();
  const t = magasin.lire().tickets.find((x) => x.escalade);
  const f = await tickets.detail(RESP, t.reference);
  assert.equal(f.ticket.reference, t.reference);
  assert.equal(f.ticket.version, t.version);
  assert.equal(f.ticket.escalade, true);
  assert.ok(croissant(f.historique.map((h) => h.dateAction).reverse()));
  assert.equal(f.historique.at(-1).action, 'CREATION');
  assert.ok(f.historique.some((h) => h.auteur === null && h.auteurTexte === 'Système' && h.action === 'ESCALADE'));
  assert.equal(f.actions.find((a) => a.action === 'leverEscalade').permise, true);
  assert.equal(f.actions.find((a) => a.action === 'resoudre').permise, false);
});

test('une action ajoute exactement ses lignes d\'historique, en une seule écriture (RG-TRA-01, E8)', async () => {
  const { tickets, magasin } = environnement();
  const avant = magasin.lire();
  const t = avant.tickets.find((x) => x.statut === 'NOUVEAU' && x.equipeId === 1);
  const fiche = await tickets.agir(RESP, t.reference, 'affecter', { technicienId: PROX1.id, versionAttendue: t.version });
  assert.equal(fiche.statut, 'AFFECTE');
  assert.equal(fiche.technicien.id, PROX1.id);
  assert.equal(fiche.version, t.version + 1);
  const apres = magasin.lire();
  const ajoutees = apres.historique.slice(avant.historique.length);
  assert.deepEqual(ajoutees.map((h) => [h.ticketId, h.action, h.auteurId, h.statutAvant, h.statutApres]), [[t.id, 'AFFECTATION', RESP.id, 'NOUVEAU', 'AFFECTE']]);
  assert.equal(ajoutees[0].id, avant.prochainId.historiqueTicket);
  assert.equal(ajoutees[0].dateAction, T0);
  assert.equal(apres.prochainId.historiqueTicket, avant.prochainId.historiqueTicket + 1);

  // Contestation d'un Résolu dans le délai de validation : une ligne REOUVERTURE
  // et le motif publié en commentaire public (RG-CLO-04).
  const resolu = apres.tickets.filter((x) => x.statut === 'RESOLU').sort((a, b) => comparerInstants(b.dateResolution, a.dateResolution))[0];
  const contestation = await tickets.agir({ id: resolu.demandeurId }, resolu.reference, 'contester', { motif: 'Le problème est revenu ce matin.', versionAttendue: resolu.version });
  const fin = magasin.lire();
  assert.equal(contestation.statut, 'REOUVERT');
  assert.deepEqual(fin.historique.slice(apres.historique.length).map((h) => h.action), ['REOUVERTURE']);
  assert.deepEqual(fin.commentaires.slice(apres.commentaires.length).map((c) => [c.ticketId, c.interne, c.contenu]), [[resolu.id, false, 'Le problème est revenu ce matin.']]);
});

test('action refusée par le domaine : erreur transmise avec son code, rien n\'est écrit', async () => {
  const { tickets, magasin, stockage } = environnement();
  const t = magasin.lire().tickets.find((x) => x.statut === 'AFFECTE');
  const avant = stockage.getItem(CLE_MAGASIN);
  await assert.rejects(tickets.agir({ id: t.technicienId }, t.reference, 'resoudre', { solution: 'x'.repeat(30), versionAttendue: t.version }), { code: 'STATUT_INCOMPATIBLE' });
  await assert.rejects(tickets.agir(RESP, t.reference, 'prendreEnCharge', { versionAttendue: t.version }), { code: 'ROLE_NON_AUTORISE' });
  await assert.rejects(tickets.agir(RESP, t.reference, 'declarer', {}), { code: 'ACTION_INCONNUE' });
  await assert.rejects(tickets.agir(RESP, t.reference, 'affecter', { technicienId: 4 }), { code: 'VERSION_ABSENTE' });
  assert.equal(stockage.getItem(CLE_MAGASIN), avant);
});

test('conflit de version entre deux lectures : la seconde action est refusée (RG-TIC-08, TF-10)', async () => {
  const { tickets, magasin } = environnement();
  const t = magasin.lire().tickets.find((x) => x.statut === 'NOUVEAU' && x.equipeId === 1);
  const prox2 = { id: 4 };
  // Deux techniciens affichent la même fiche (deux onglets).
  const lecture1 = await tickets.detail(PROX1, t.reference);
  const lecture2 = await tickets.detail(prox2, t.reference);
  assert.equal(lecture1.ticket.version, lecture2.ticket.version);
  await tickets.agir(PROX1, t.reference, 'sAttribuer', { versionAttendue: lecture1.ticket.version });
  await assert.rejects(tickets.agir(prox2, t.reference, 'sAttribuer', { versionAttendue: lecture2.ticket.version }), { code: 'CONFLIT_VERSION', regle: 'RG-TIC-08' });
  const final = magasin.lire().tickets.find((x) => x.id === t.id);
  assert.equal(final.technicienId, PROX1.id);
});

test('T1 — déclarer : référence suivante, ligne CREATION, séquences avancées (RG-TIC-03, RG-TIC-04)', async () => {
  const { tickets, magasin } = environnement();
  const fiche = await tickets.declarer(DEM1, {
    titre: 'Messagerie bloquée pour tout le service',
    description: 'Plus aucun courriel ne part ni n’arrive depuis dix minutes pour tout le service.',
    categorieId: 4,
    impact: 'ELEVE',
    urgence: 'ELEVEE',
  });
  assert.equal(fiche.reference, 'TK-2026-000041');
  assert.deepEqual([fiche.statut, fiche.priorite, fiche.equipe.nom], ['NOUVEAU', 'CRITIQUE', 'Applications métier']); // TF-05
  const d = magasin.lire();
  assert.equal(d.prochainNumero, 42);
  assert.equal(d.prochainId.ticket, 42);
  assert.deepEqual(d.historique.filter((h) => h.ticketId === 41).map((h) => h.action), ['CREATION']);
  await assert.rejects(tickets.declarer(DEM1, { titre: 'abc' }), (e) => e.code === 'CONDITION_NON_REMPLIE' && Boolean(e.champs?.titre));
  assert.equal(magasin.lire().tickets.length, 41);
});

test('commentaire du demandeur sur un ticket en attente d\'information : reprise par le système (RG-COM-04)', async () => {
  const { tickets, magasin } = environnement();
  const t = magasin.lire().tickets.find((x) => x.statut === 'EN_ATTENTE' && x.motifAttente === 'INFORMATION_DEMANDEUR');
  const fiche = await tickets.commenter({ id: t.demandeurId }, t.reference, { contenu: 'Le message est « accès refusé », vers 9 h.' });
  assert.equal(fiche.statut, 'EN_COURS');
  const reprise = magasin.lire().historique.at(-1);
  assert.deepEqual([reprise.action, reprise.auteurId], ['REPRISE', null]);
  // Note interne : réservée au support.
  await assert.rejects(tickets.commenter({ id: t.demandeurId }, t.reference, { contenu: 'Note', interne: true }), { code: 'ROLE_NON_AUTORISE' });
  await tickets.commenter({ id: t.technicienId }, t.reference, { contenu: 'Droits à vérifier.', interne: true });
  assert.equal(magasin.lire().commentaires.at(-1).interne, true);
});

test('intervention du technicien affecté sur un ticket En cours (RG-INT-01 à 03)', async () => {
  const { tickets, magasin } = environnement();
  const t = magasin.lire().tickets.find((x) => x.statut === 'EN_COURS');
  const saisie = { type: 'SUR_SITE', dateDebut: '2026-12-08T09:30:00Z', dureeMin: '20', compteRendu: 'Contrôle du câblage du poste.' };
  await tickets.enregistrerIntervention({ id: t.technicienId }, t.reference, saisie);
  const i = magasin.lire().interventions.at(-1);
  assert.deepEqual([i.ticketId, i.technicienId, i.dureeMin, i.dateSaisie], [t.id, t.technicienId, 20, T0]);
  await assert.rejects(tickets.enregistrerIntervention(RESP, t.reference, saisie), { code: 'ROLE_NON_AUTORISE' });
});

test('horloge avancée de 3 h : au moins un ticket change d\'état SLA, recalculé à la lecture (RG-ECH-01)', async () => {
  const { tickets, horloge, stockage } = environnement();
  const etats = async () => {
    const pages = [await tickets.rechercher(RESP, { vue: 'tous' }, 1), await tickets.rechercher(RESP, { vue: 'tous' }, 2)];
    return Object.fromEntries(pages.flatMap((p) => p.lignes).map((l) => [l.reference, `${l.priseEnCharge.etat}/${l.resolution.etat}`]));
  };
  const avant = await etats();
  const donnees = stockage.getItem(CLE_MAGASIN);
  horloge.avancer(180);
  const apres = await etats();
  const changes = Object.keys(avant).filter((ref) => avant[ref] !== apres[ref]);
  assert.ok(changes.length >= 1, 'aucun état changé');
  assert.equal(stockage.getItem(CLE_MAGASIN), donnees); // rien n'est écrit (RG-ECH-01)
});

test('compte inconnu ou désactivé : NON_AUTHENTIFIE (RG-REF-04)', async () => {
  const { tickets, magasin } = environnement();
  await assert.rejects(tickets.rechercher({ id: 999 }), { code: 'NON_AUTHENTIFIE' });
  magasin.modifier((d) => {
    d.utilisateurs.find((u) => u.id === DEM1.id).actif = false;
  });
  await assert.rejects(tickets.rechercher(DEM1), { code: 'NON_AUTHENTIFIE' });
});
