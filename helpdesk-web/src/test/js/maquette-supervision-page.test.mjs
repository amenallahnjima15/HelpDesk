// Étape 12 — supervision (PG-07, décision DF-34) : tableauSupervision
// (TF-21, TF-22), tri RG-ECH-06 et RG-ESC-07, limite de 20 lignes et file
// entière, compteurs statut × priorité, filtre par équipe, refus des autres
// rôles ; égalité de chaque file et de chaque cellule avec la liste qu'elle
// ouvre (DF-26) ; affectation et clôture d'office lancées depuis la
// supervision (TF-18) ; horloge avancée ; vue supervision.html.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  creerServiceSupervision, chargesTechniciens, FILES, FILES_ENTIERES, LIGNES_PAR_FILE, MESSAGE_EQUIPE_INCONNUE,
  adresseSupervision, selectionnerNonAffectes,
} from '../../main/webapp/ressources/js/maquette/services/supervision.js';
import { creerServiceTickets } from '../../main/webapp/ressources/js/maquette/services/tickets.js';
import { creerServiceAccueil, ADRESSE_ESCALADES } from '../../main/webapp/ressources/js/maquette/services/accueil.js';
import { creerMagasin } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { creerServeur } from '../../main/webapp/ressources/js/maquette/serveur.js';
import { creerChangements } from '../../main/webapp/ressources/js/maquette/changements.js';
import { comparerInstants, ajouterMinutes } from '../../main/webapp/ressources/js/domaine/sla.js';
import { estActif, StatutTicket, Priorite } from '../../main/webapp/ressources/js/domaine/enumerations.js';
import { filtresDeListe, ADRESSE_LISTE } from '../../main/webapp/ressources/js/noyau/adresse.js';
import { retourDepuisFile, lireFiltres, texteCalcul, LIBELLES_ACTIONS, adresseSynthese, FILES_SANS_LISTE, FILES_DE_LA_PAGE } from '../../main/webapp/ressources/js/pages/supervision.js';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const lire = (relatif) => readFileSync(path.join(RACINE, relatif), 'utf8');
const sansCommentaires = (texte) => texte.replace(/<!--[\s\S]*?-->/g, '');

const T0 = '2026-12-08T10:00:00.000Z';
const RESP = { id: 2 };
const ref = (n) => `TK-2026-${String(n).padStart(6, '0')}`;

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
  const deps = { magasin, serveur: brut, horloge, changements };
  return {
    horloge, magasin, serveur: brut, compteur,
    supervision: creerServiceSupervision({ ...deps, serveur }),
    tickets: creerServiceTickets(deps),
    accueil: creerServiceAccueil(deps),
  };
}

const file = (t, cle) => t.files.find((f) => f.cle === cle);
const refs = (f) => f.lignes.map((l) => l.reference);
async function refus(promesse) {
  try {
    await promesse;
  } catch (e) {
    return e;
  }
  throw new Error('refus attendu');
}
const totalListe = async (env, adresse) => (await env.tickets.rechercher(RESP, filtresDeListe(adresse))).total;

/** Ajoute n tickets Nouveau en retard de prise en charge, copies de TK-34 (pour la limite de 20). */
function ajouterNouveauxEnRetard(env, n) {
  env.magasin.modifier((d) => {
    const modele = d.tickets.find((t) => t.reference === ref(34));
    let id = Math.max(...d.tickets.map((t) => t.id));
    for (let i = 0; i < n; i += 1) {
      id += 1;
      d.tickets.push({ ...modele, id, reference: ref(100 + i), titre: `Copie ${i + 1}`, echeancePriseEnCharge: ajouterMinutes(modele.echeancePriseEnCharge, -i) });
    }
  });
}

/* ---------- TF-21 : files du jeu (10.2) ---------- */

test('TF-21 : files du jeu à l\'instant du chargement, conformes au 10.2 ; un seul appel au serveur', async () => {
  const env = environnement();
  const t = await env.supervision.tableauSupervision(RESP);
  assert.equal(env.compteur.appels, 1);
  assert.deepEqual(t.files.map((f) => f.cle), ['escalades', 'retard-prise-en-charge', 'a-risque', 'depasses', 'non-affectes', 'validations-echues']);
  const nombres = Object.fromEntries(t.files.map((f) => [f.cle, f.nombre]));
  assert.equal(nombres['retard-prise-en-charge'], 2); // « Nouveau, prise en charge en retard » : 2
  assert.ok(nombres['a-risque'] >= 3); // « En cours, à risque » : 3
  assert.ok(nombres.depasses >= 2); // « En cours, dépassé » : 2
  assert.equal(nombres['non-affectes'], 6); // 4 + 2 tickets Nouveau
  assert.equal(nombres.escalades, 1); // « Rouvert, dont un ticket escaladé »
  assert.equal(nombres['validations-echues'], 1); // « Résolu, validation échue » : 1
  assert.deepEqual(refs(file(t, 'retard-prise-en-charge')), [ref(34), ref(29)]);
  assert.deepEqual(refs(file(t, 'escalades')), [ref(13)]);
  assert.deepEqual(refs(file(t, 'validations-echues')), [ref(7)]);
  for (const f of t.files) {
    assert.equal(f.lignes.length, f.nombre, f.cle);
    assert.equal(f.ancre, f.cle);
  }
  assert.equal(t.compteurs.total, 24);
});

test('files : tri par échéance croissante (RG-ECH-06), escaladés du plus ancien au plus récent (RG-ESC-07) ; actifs non suspendus', async () => {
  const env = environnement();
  const t = await env.supervision.tableauSupervision(RESP);
  const donnees = env.magasin.lire();
  const ticket = (r) => donnees.tickets.find((x) => x.reference === r);
  const croissant = (valeurs) => valeurs.every((v, i) => i === 0 || comparerInstants(valeurs[i - 1], v) <= 0);
  const champs = { 'retard-prise-en-charge': 'echeancePriseEnCharge', 'a-risque': 'echeanceResolution', depasses: 'echeanceResolution', 'non-affectes': 'echeancePriseEnCharge', escalades: 'dateEscalade', 'validations-echues': 'dateResolution' };
  for (const [cle, champ] of Object.entries(champs)) assert.ok(croissant(refs(file(t, cle)).map((r) => ticket(r)[champ])), cle);
  for (const cle of ['retard-prise-en-charge', 'a-risque', 'depasses']) {
    for (const r of refs(file(t, cle))) {
      assert.ok(estActif(ticket(r).statut), r);
      assert.equal(ticket(r).debutSuspension, null, r);
    }
  }
});

test('lignes : priorité, statut, équipe, technicien ou null, engagement concerné avec jauge ; actions permises par le domaine', async () => {
  const env = environnement();
  const t = await env.supervision.tableauSupervision(RESP);
  const retard = file(t, 'retard-prise-en-charge').lignes[0];
  assert.equal(retard.engagement.libelle, 'Prise en charge');
  assert.equal(retard.engagement.etat, 'DEPASSE');
  assert.match(retard.engagement.tempsTexte, /^retard de /);
  assert.equal(retard.technicien, null);
  assert.equal(retard.action, 'affecter');
  assert.ok(retard.engagement.jauge.consomme > 1);
  assert.equal(retard.engagement.jauge.seuil, null);
  for (const l of file(t, 'a-risque').lignes) {
    assert.equal(l.engagement.libelle, 'Résolution');
    assert.equal(l.engagement.etat, 'A_RISQUE');
    assert.ok(l.engagement.jauge.seuil > 0 && l.engagement.jauge.seuil < 1);
    assert.equal(l.action, null);
  }
  const echu = file(t, 'validations-echues').lignes[0];
  assert.deepEqual([echu.engagement.libelle, echu.engagement.etat, echu.action], ['Limite de validation', 'DEPASSE', 'cloturerOffice']);
  for (const l of file(t, 'non-affectes').lignes) assert.equal(l.action, 'affecter');
  assert.ok(file(t, 'escalades').lignes[0].escalade);
});

/* ---------- Limite de 20 et file entière (B3, ENF-PER-02) ---------- */

test('limite : au plus 20 lignes ; file entière sur la page par le paramètre file ; « Voir les N tickets » vers la liste', async () => {
  const env = environnement();
  ajouterNouveauxEnRetard(env, 25);
  const t = await env.supervision.tableauSupervision(RESP);
  const retard = file(t, 'retard-prise-en-charge');
  assert.equal(retard.nombre, 27);
  assert.equal(retard.lignes.length, LIGNES_PAR_FILE);
  assert.deepEqual(retard.lien, { texte: 'Afficher les 27 tickets', adresse: '/app/supervision?file=retard-prise-en-charge#retard-prise-en-charge' });
  const nonAffectes = file(t, 'non-affectes');
  assert.equal(nonAffectes.nombre, 31);
  assert.equal(nonAffectes.lignes.length, LIGNES_PAR_FILE);
  assert.equal(nonAffectes.lien.texte, 'Voir les 31 tickets');
  assert.equal(await totalListe(env, nonAffectes.lien.adresse), 31);
  // File entière : toutes les lignes, sans lien ; les autres files restent limitées.
  const entiere = await env.supervision.tableauSupervision(RESP, { file: 'retard-prise-en-charge' });
  assert.equal(entiere.fileEntiere, 'retard-prise-en-charge');
  assert.equal(file(entiere, 'retard-prise-en-charge').lignes.length, 27);
  assert.equal(file(entiere, 'retard-prise-en-charge').lien, null);
  assert.equal(file(entiere, 'non-affectes').lignes.length, LIGNES_PAR_FILE);
  // Une file filtrable n'est jamais affichée en entier ; un nom inconnu est ignoré.
  for (const inconnue of ['non-affectes', 'zzz', '']) {
    const u = await env.supervision.tableauSupervision(RESP, { file: inconnue });
    assert.equal(u.fileEntiere, null, inconnue);
  }
  assert.deepEqual([...FILES_ENTIERES], ['retard-prise-en-charge', 'validations-echues']);
  // Un seul ticket : libellé au singulier.
  assert.equal(file(t, 'escalades').lien.texte, 'Voir le ticket');
  assert.equal(file(t, 'a-risque').lien.texte, `Voir les ${file(t, 'a-risque').nombre} tickets`);
});

/* ---------- Égalités avec les listes (DF-26, B2, B3) ---------- */

test('égalité : le nombre de chaque file filtrable vaut le total de la liste qu\'elle ouvre, avec et sans filtre d\'équipe', async () => {
  const env = environnement();
  for (const equipe of [null, '1', '2', '3']) {
    const t = await env.supervision.tableauSupervision(RESP, { equipe });
    for (const f of t.files) {
      const def = FILES.find((x) => x.cle === f.cle);
      if (def.liste === null) {
        assert.ok(f.lien === null || f.lien.adresse.startsWith('/app/supervision?'), f.cle);
        continue;
      }
      if (f.nombre === 0) {
        assert.equal(f.lien, null, f.cle);
        continue;
      }
      assert.ok(f.lien.adresse.startsWith(`${ADRESSE_LISTE}?vue=tous`), f.lien.adresse);
      assert.equal(await totalListe(env, f.lien.adresse), f.nombre, `${equipe} ${f.cle}`);
    }
  }
});

test('égalité : chaque cellule, chaque total de ligne et de colonne du tableau statut × priorité vaut sa liste ; total = actifs', async () => {
  const env = environnement();
  for (const equipe of [null, '2']) {
    const t = await env.supervision.tableauSupervision(RESP, { equipe });
    const c = t.compteurs;
    assert.deepEqual(c.lignes.map((l) => l.statut), Object.keys(StatutTicket).filter(estActif));
    assert.deepEqual(c.totaux.map((x) => x.priorite), Object.keys(Priorite));
    const nombres = [];
    for (const ligne of c.lignes) {
      assert.equal(ligne.total, ligne.cellules.reduce((s, x) => s + x.nombre, 0));
      for (const cellule of [...ligne.cellules, ligne]) {
        const n = cellule.nombre ?? cellule.total;
        if (n === 0) assert.equal(cellule.adresse, null);
        else nombres.push([cellule.adresse, n]);
      }
    }
    for (const x of c.totaux) if (x.nombre > 0) nombres.push([x.adresse, x.nombre]);
    nombres.push([c.adresseTotal, c.total]);
    for (const [adresse, n] of nombres) assert.equal(await totalListe(env, adresse), n, adresse);
    const actifs = env.magasin.lire().tickets.filter((x) => estActif(x.statut) && (equipe === null || String(x.equipeId) === equipe));
    assert.equal(c.total, actifs.length);
  }
});

test('compteurs égaux à la répartition de l\'accueil du responsable (24 tickets actifs)', async () => {
  const env = environnement();
  const t = await env.supervision.tableauSupervision(RESP);
  const r = (await env.accueil.tableauDeBord(RESP)).repartition;
  assert.equal(t.compteurs.total, r.total);
  assert.equal(t.compteurs.total, 24);
  for (const b of r.parStatut) assert.equal(t.compteurs.lignes.find((l) => l.statut === b.cle || l.libelle === b.libelle).total, b.nombre, b.libelle);
  for (const b of r.parPriorite) assert.equal(t.compteurs.totaux.find((x) => x.priorite === b.cle || x.libelle === b.libelle).nombre, b.nombre, b.libelle);
  // Le lien « Escaladés » de l'accueil arrive sur la file des escaladés.
  assert.equal(ADRESSE_ESCALADES, '/app/supervision#escalades');
});

/* ---------- TF-22 : charge par technicien ---------- */

test('TF-22 : charge par technicien égale au jeu ; par équipe puis par nom ; même sélection que Q11', async () => {
  const env = environnement();
  const t = await env.supervision.tableauSupervision(RESP);
  const donnees = env.magasin.lire();
  const attendu = donnees.utilisateurs.filter((u) => u.role === 'TECHNICIEN' && u.actif).map((u) => {
    const siens = donnees.tickets.filter((x) => x.technicienId === u.id);
    const n = (s) => siens.filter((x) => x.statut === s).length;
    return [u.id, n('AFFECTE'), n('EN_COURS'), n('EN_ATTENTE'), n('REOUVERT')];
  });
  for (const [id, a, c, w, r] of attendu) {
    const ligne = t.charge.find((x) => x.technicien.id === id);
    assert.deepEqual([ligne.affectes, ligne.enCours, ligne.enAttente, ligne.rouverts, ligne.total], [a, c, w, r, a + c + w + r], String(id));
  }
  assert.deepEqual(t.charge.map((x) => [x.technicien.nomComplet, x.total]), [['Walid Chaabane', 5], ['Rim Jebali', 4], ['Anis Mejri', 3], ['Salma Dridi', 6]]);
  assert.deepEqual(t.charge, chargesTechniciens(donnees, T0));
  assert.deepEqual(t.charge, await env.supervision.chargeParTechnicien(RESP));
});

/* ---------- Politiques (B6) ---------- */

test('politiques SLA en lecture : de Critique à Basse, en minutes et en heures, seuil d\'alerte', async () => {
  const env = environnement();
  const t = await env.supervision.tableauSupervision(RESP);
  const sansEspaces = (s) => s.normalize('NFKC').replace(/\s+/g, ' ');
  assert.deepEqual(t.politiques.map((p) => [p.libelle, sansEspaces(p.priseEnChargeTexte), sansEspaces(p.resolutionTexte), p.seuilTexte]), [
    ['Critique', '30 min', '4 h (240 min)', '80 %'],
    ['Haute', '1 h (60 min)', '8 h (480 min)', '80 %'],
    ['Moyenne', '4 h (240 min)', '24 h (1 440 min)', '80 %'],
    ['Basse', '8 h (480 min)', '72 h (4 320 min)', '80 %'],
  ]);
});

/* ---------- Filtre par équipe (B7) et rôles ---------- */

test('filtre par équipe : compteurs, files et charge limités à l\'équipe ; liens avec l\'équipe', async () => {
  const env = environnement();
  const t = await env.supervision.tableauSupervision(RESP, { equipe: '1' });
  assert.deepEqual(t.filtre, { equipe: 1, equipeNom: 'Assistance de proximité', message: null });
  for (const f of t.files) for (const l of f.lignes) assert.equal(l.equipe.id, 1, `${f.cle} ${l.reference}`);
  assert.deepEqual(t.charge.map((c) => c.equipe.id), [1, 1]);
  for (const f of t.files) if (f.lien) assert.match(f.lien.adresse, /equipe=1/, f.cle);
  assert.ok(t.compteurs.lignes.every((l) => l.cellules.every((x) => x.adresse === null || /equipe=1/.test(x.adresse))));
  assert.deepEqual(t.equipes.map((e) => e.nom), ['Applications métier', 'Assistance de proximité', 'Réseau et systèmes']);
  assert.equal(adresseSupervision({ equipe: 1, file: 'validations-echues' }), '/app/supervision?equipe=1&file=validations-echues#validations-echues');
});

test('équipe inconnue : filtre non appliqué et message de B7 ; valeur vide = toutes les équipes', async () => {
  const env = environnement();
  const tous = await env.supervision.tableauSupervision(RESP);
  for (const valeur of ['99', 'abc', '1 OR 1=1', '-1']) {
    const t = await env.supervision.tableauSupervision(RESP, { equipe: valeur });
    assert.deepEqual(t.filtre, { equipe: null, equipeNom: null, message: MESSAGE_EQUIPE_INCONNUE }, valeur);
    assert.equal(t.compteurs.total, tous.compteurs.total);
    assert.equal(t.charge.length, 4);
  }
  assert.equal(MESSAGE_EQUIPE_INCONNUE, 'Équipe inconnue : toutes les équipes sont affichées.');
  assert.equal((await env.supervision.tableauSupervision(RESP, { equipe: '' })).filtre.message, null);
});

test('réservée au responsable (2.4) : refus ACCES_REFUSE pour les autres rôles ; panne SERVEUR_INDISPONIBLE', async () => {
  const env = environnement();
  for (const id of [1, 3, 4, 5, 6, 7, 8, 9, 10]) {
    assert.equal((await refus(env.supervision.tableauSupervision({ id }))).code, 'ACCES_REFUSE', String(id));
  }
  env.serveur.definirPanne('serveur', true);
  assert.equal((await refus(env.supervision.tableauSupervision(RESP))).code, 'SERVEUR_INDISPONIBLE');
});

/* ---------- DF-41 : file complémentaire ouverte en entier, réglage décoché (étape 18) ---------- */

test('DF-41 : validations échues ouvertes par ?file=, réglage décoché -> titre de la file et retour seulement ; rôle contrôlé avant ; recoché -> page normale', async () => {
  const env = environnement();
  env.magasin.reglages.ecrire({ ...env.magasin.reglages.lire(), complementaires: false });
  const masquee = await env.supervision.tableauSupervision(RESP, { file: 'validations-echues' });
  assert.deepEqual(masquee, { masquee: true, file: { cle: 'validations-echues', titre: 'Résolus dont la validation est échue' }, adresseRetour: '/app/supervision' });
  // Le filtre d'équipe est gardé dans le lien de retour.
  assert.equal((await env.supervision.tableauSupervision(RESP, { file: 'validations-echues', equipe: '1' })).adresseRetour, '/app/supervision?equipe=1');
  // DF-06 masque, n'interdit pas : les autres rôles restent refusés avant, jamais une page réduite.
  assert.equal((await refus(env.supervision.tableauSupervision({ id: 7 }, { file: 'validations-echues' }))).code, 'ACCES_REFUSE');
  // File obligatoire en entier, ou supervision sans file : page normale, même réglage décoché.
  for (const filtres of [{ file: 'retard-prise-en-charge' }, {}]) {
    const t = await env.supervision.tableauSupervision(RESP, filtres);
    assert.equal(t.masquee, undefined);
    assert.equal(t.files.length, FILES.length);
  }
  env.magasin.reglages.ecrire({ ...env.magasin.reglages.lire(), complementaires: true });
  const normale = await env.supervision.tableauSupervision(RESP, { file: 'validations-echues' });
  assert.equal(normale.masquee, undefined);
  assert.equal(normale.fileEntiere, 'validations-echues');
});

test('DF-41 : vue et contrôleur de la supervision, bloc masqué avec la phrase et « Retour à la supervision »', () => {
  const html = sansCommentaires(lire('src/main/webapp/WEB-INF/vues/supervision.html'));
  assert.match(html, /<div class="supervision-masquee" data-masquee hidden>\s*<p>Cette fonction complémentaire est masquée dans cette démonstration\.<\/p>\s*<p><a class="lien-retour" href="\/app\/supervision" data-lien-masquee>Retour à la supervision<\/a><\/p>/);
  // Le bloc masqué ne porte pas data-complementaire : le réglage ne le cache pas.
  assert.doesNotMatch(html, /data-masquee[^>]*data-complementaire|data-complementaire[^>]*data-masquee/);
  const js = lire('src/main/webapp/ressources/js/pages/supervision.js');
  assert.match(js, /function rendreMasquee\(vue\)/);
  // Rien d'autre : calcul, filtre, avertissement, indisponibilité et corps sont retirés.
  for (const s of ['[data-calcul]', '[data-filtre]', '[data-equipe-inconnue]', '[data-indisponible]', '[data-corps]']) assert.ok(js.includes(`'${s}'`), s);
});

/* ---------- Actions lancées depuis la supervision ---------- */

test('TF-18 depuis la supervision : clôture d\'office du ticket échu, la file des validations échues devient vide', async () => {
  const env = environnement();
  const avant = await env.supervision.tableauSupervision(RESP);
  const ligne = file(avant, 'validations-echues').lignes[0];
  assert.equal(ligne.action, 'cloturerOffice');
  const f = await env.tickets.formulaireAction(RESP, ligne.reference, 'cloturerOffice');
  const fiche = await env.tickets.agir(RESP, ligne.reference, 'cloturerOffice', { versionAttendue: f.version });
  assert.equal(fiche.statut, 'CLOS');
  const apres = await env.supervision.tableauSupervision(RESP);
  assert.equal(file(apres, 'validations-echues').nombre, 0);
  assert.deepEqual(file(apres, 'validations-echues').lignes, []);
});

test('affecter depuis les non affectés : la file perd le ticket et la charge du technicien augmente de 1', async () => {
  const env = environnement();
  const avant = await env.supervision.tableauSupervision(RESP);
  const cible = file(avant, 'non-affectes').lignes.find((l) => l.reference === ref(38));
  assert.equal(cible.action, 'affecter');
  const chargeAvant = avant.charge.find((c) => c.technicien.id === 4).total;
  const f = await env.tickets.formulaireAction(RESP, ref(38), 'affecter');
  await env.tickets.agir(RESP, ref(38), 'affecter', { technicienId: '4', versionAttendue: f.version });
  const apres = await env.supervision.tableauSupervision(RESP);
  assert.equal(file(apres, 'non-affectes').nombre, 5);
  assert.ok(!refs(file(apres, 'non-affectes')).includes(ref(38)));
  assert.equal(apres.charge.find((c) => c.technicien.id === 4).total, chargeAvant + 1);
  assert.equal(apres.compteurs.total, 24);
});

/* ---------- Horloge (E12) ---------- */

test('horloge +1 jour : des tickets passent de « À risque » à « Dépassés », sans écriture', async () => {
  const env = environnement();
  const avant = await env.supervision.tableauSupervision(RESP);
  const instantane = JSON.stringify(env.magasin.lire().tickets);
  env.horloge.avancer(24 * 60);
  const apres = await env.supervision.tableauSupervision(RESP);
  const passes = refs(file(avant, 'a-risque')).filter((r) => refs(file(apres, 'depasses')).includes(r));
  assert.ok(passes.length >= 1, 'au moins un ticket passe de À risque à Dépassés');
  assert.ok(file(apres, 'depasses').nombre > file(avant, 'depasses').nombre);
  assert.equal(JSON.stringify(env.magasin.lire().tickets), instantane);
  assert.notEqual(apres.calculeLe, avant.calculeLe);
});

test('selectionnerNonAffectes : statut Nouveau seulement, par échéance de prise en charge', () => {
  const t = (reference, statut, echeance) => ({ reference, statut, echeancePriseEnCharge: echeance });
  const choisis = selectionnerNonAffectes([t('B', 'NOUVEAU', '2026-12-08T12:00:00Z'), t('A', 'AFFECTE', '2026-12-08T09:00:00Z'), t('C', 'NOUVEAU', '2026-12-08T11:00:00Z')]);
  assert.deepEqual(choisis.map((x) => x.reference), ['C', 'B']);
});

/* ---------- Contrôleur : fonctions pures ---------- */

test('contrôleur : filtres lus dans l\'adresse, retour vers la file, libellés', () => {
  assert.deepEqual(lireFiltres('?equipe=2&file=validations-echues'), { equipe: '2', file: 'validations-echues' });
  assert.deepEqual(lireFiltres(''), { equipe: null, file: null });
  assert.equal(retourDepuisFile('?equipe=1', 'non-affectes'), '/app/supervision?equipe=1#non-affectes');
  assert.equal(retourDepuisFile('', 'escalades'), '/app/supervision#escalades');
  assert.match(texteCalcul('08/12/2026 11:00'), /08\/12\/2026 11:00/);
  assert.deepEqual(LIBELLES_ACTIONS, { affecter: 'Affecter', cloturerOffice: 'Clôturer d’office' });
});

/* ---------- Vue supervision.html (B1, B8, D) et CLAUDE.md (E) ---------- */

test('vue : ordre des blocs et ancres de B1 ; files complémentaires ; tableaux avec légende et en-têtes ; filtre en GET', () => {
  const html = sansCommentaires(lire('src/main/webapp/WEB-INF/vues/supervision.html'));
  assert.match(html, /<h1>Supervision<\/h1>/);
  const ordre = [...html.matchAll(/<section class="(file|supervision-bloc)"(?: id="([^"]+)")?[^>]*aria-labelledby="([^"]+)"/g)].map((m) => m[2] ?? m[3]);
  assert.deepEqual(ordre, ['escalades', 'compteurs-titre', 'retard-prise-en-charge', 'a-risque', 'depasses', 'non-affectes', 'validations-echues', 'charge-titre', 'politiques-titre']);
  for (const f of FILES) {
    const section = html.match(new RegExp(`<section class="file" id="${f.cle}"[^>]*>`))[0];
    assert.match(section, new RegExp(`data-file="${f.cle}"`));
    assert.equal(/data-complementaire/.test(section), f.complementaire, f.cle);
  }
  const tables = [...html.matchAll(/<table\b[\s\S]*?<\/table>/g)].map((m) => m[0]);
  assert.equal(tables.length, 9);
  for (const table of tables) {
    assert.match(table, /<caption\b/);
    assert.match(table, /<th scope="col"/);
  }
  assert.match(html, /<form class="supervision-filtre" method="get" action="\/app\/supervision" data-filtre>/);
  assert.match(html, /<select class="champ-controle" id="supervision-equipe" name="equipe"/);
  assert.match(html, /<label for="supervision-equipe">Équipe<\/label>/);
  assert.match(html, /<td data-champ="cellule">Aucun ticket\.<\/td>/);
  assert.match(html, /class="tableau-cadre charge-cadre"/);
});

test('synthèse des files (DF-53, refonte R4) : nombre du service, lien vers la liste filtrée, vers la file entière (DF-34) ou, pour « Escaladés », vers sa file comme à l\'accueil ; pas de lien à zéro', async () => {
  const env = environnement();
  const html = sansCommentaires(lire('src/main/webapp/WEB-INF/vues/supervision.html'));
  const synthese = html.match(/<section class="supervision-synthese[\s\S]*?<\/section>/)[0];
  // Une entrée par file, dans l'ordre de la page ; complémentaires marquées.
  const cles = [...synthese.matchAll(/data-synthese="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(cles, FILES.map((f) => f.cle));
  for (const f of FILES) {
    // Refonte R9 : classe visuelle « carte-indicateur » ajoutée (référence, cartes à icône).
    const li = synthese.match(new RegExp(`<li[^>]*><a class="indicateur carte-indicateur" data-synthese="${f.cle}"`))[0];
    assert.equal(/data-complementaire/.test(li), f.complementaire, f.cle);
  }
  assert.ok(synthese.indexOf('data-synthese="a-risque" data-etat-sla="A_RISQUE"') > 0);
  assert.ok(synthese.indexOf('data-synthese="depasses" data-etat-sla="DEPASSE"') > 0);
  assert.deepEqual([...FILES_SANS_LISTE], FILES.filter((f) => f.liste === null).map((f) => f.cle));

  for (const equipe of [null, 1]) {
    const t = await env.supervision.tableauSupervision(RESP, { equipe });
    for (const f of t.files) {
      const adresse = adresseSynthese(f, t.filtre.equipe, !FILES_SANS_LISTE.includes(f.cle));
      if (f.nombre === 0) {
        assert.equal(adresse, null, f.cle);
      } else if (FILES_DE_LA_PAGE.includes(f.cle)) {
        // Réponse R4 : « Escaladés » mène, comme le compteur de l'accueil, à sa file sur cette page.
        assert.equal(adresse, `${adresseSupervision({ equipe: t.filtre.equipe })}#${f.ancre}`, f.cle);
        if (t.filtre.equipe === null) assert.equal(adresse, ADRESSE_ESCALADES, f.cle);
      } else if (FILES_SANS_LISTE.includes(f.cle)) {
        assert.equal(adresse, adresseSupervision({ equipe: t.filtre.equipe, file: f.cle }), f.cle);
        assert.ok(adresse.endsWith(`#${f.ancre}`), f.cle);
      } else {
        // Même liste que le lien de la file : son nombre de lignes vaut le nombre (DF-26).
        assert.equal(adresse, f.lien.adresse, f.cle);
        assert.equal(await totalListe(env, adresse), f.nombre, f.cle);
      }
    }
  }
});

test('CLAUDE.md : ancres de la supervision (E) et règles DF-41 et des cycles d\'import', () => {
  const regles = readFileSync(path.join(RACINE, '..', 'CLAUDE.md'), 'utf8');
  for (const f of FILES) assert.ok(regles.includes(`#${f.cle}`), f.cle);
  assert.ok(regles.includes('Cette fonction\n   complémentaire est masquée dans cette démonstration.') || regles.includes('Cette fonction complémentaire est masquée dans cette démonstration.'));
  assert.ok(regles.includes('aucun cycle d\'import'));
});
