// Étape 9 — nouveau ticket (PG-04, décision DF-31) et filtres rapides de la
// liste (décision DF-30) : formulaireDeclaration, declarer (TF-04, TF-05,
// erreurs de B5, catégorie désactivée, panne, collaborateur, historique),
// aperçu de la priorité (B3), vue tickets/nouveau.html, paramètre escalade
// et filtres rapides de PG-03.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  creerServiceTickets, MESSAGES_DECLARATION, MESSAGE_CATEGORIE_INDISPONIBLE, MESSAGE_DECLARATION_REFUSEE,
  REPONSES_QUALIFICATION, controlerDeclaration, texteDeclaration,
} from '../../main/webapp/ressources/js/maquette/services/tickets.js';
import { creerServiceAccueil } from '../../main/webapp/ressources/js/maquette/services/accueil.js';
import { creerMagasin } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { creerServeur } from '../../main/webapp/ressources/js/maquette/serveur.js';
import { creerChangements } from '../../main/webapp/ressources/js/maquette/changements.js';
import { filtresDeListe, adresseDeListe, VALEUR_ESCALADE } from '../../main/webapp/ressources/js/noyau/adresse.js';
import { MATRICE_PRIORITE } from '../../main/webapp/ressources/js/domaine/priorite.js';
import { ajouterMinutes } from '../../main/webapp/ressources/js/domaine/sla.js';
import { Impact, Urgence, Priorite } from '../../main/webapp/ressources/js/domaine/enumerations.js';
import { formaterDateHeure } from '../../main/webapp/ressources/js/noyau/format.js';
import {
  apercuPriorite, ligneResume, LIBELLE_ENVOI, LIBELLE_ENREGISTRER, MESSAGE_INDISPONIBLE,
} from '../../main/webapp/ressources/js/pages/tickets-nouveau.js';

const RACINE_WEBAPP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../main/webapp');
const lire = (relatif) => readFileSync(path.join(RACINE_WEBAPP, relatif), 'utf8');
const sansCommentaires = (html) => html.replace(/<!--[\s\S]*?-->/g, '');
/** Espaces insécables des durées (noyau/format.js) ramenées à l'espace simple : NFKC change U+00A0 et U+202F en U+0020. */
const espaces = (texte) => texte.normalize('NFKC');

const T0 = '2026-12-08T10:00:00.000Z';
const ADMIN = { id: 1 };
const RESP = { id: 2 };
const PROX1 = { id: 3 };
const DEM1 = { id: 7 };
const DEM2 = { id: 8 };
const MESSAGERIE = 4; // catégorie Messagerie (10.2), équipe Applications métier

const stockageFactice = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

/** Environnement isolé : horloge fixe, serveur sans latence qui compte ses appels, signaux comptés. */
function environnement() {
  const horloge = creerHorloge({ heureReelle: () => Date.parse(T0), stockage: stockageFactice() });
  const magasin = creerMagasin({ stockage: stockageFactice(), horloge, cible: null });
  const brut = creerServeur({ latence: 0, attendre: async () => {}, reglages: magasin.reglages });
  const compteur = { appels: 0 };
  const serveur = { ...brut, appeler: (...a) => ((compteur.appels += 1), brut.appeler(...a)) };
  const changements = creerChangements({ canal: null });
  const signaux = [];
  changements.ecouter((origine) => signaux.push(origine));
  const deps = { magasin, serveur, horloge, changements };
  return { horloge, magasin, serveur: brut, compteur, signaux, tickets: creerServiceTickets(deps), accueil: creerServiceAccueil(deps) };
}

const VALIDE = Object.freeze({
  titre: 'Messagerie indisponible pour le service',
  description: 'Plus aucun courriel ne part ni n’arrive depuis ce matin.',
  categorieId: String(MESSAGERIE),
  impact: 'ELEVE',
  urgence: 'ELEVEE',
});

/** Refus attendu ; renvoie l'erreur. */
async function refus(promesse) {
  try {
    await promesse;
  } catch (erreur) {
    return erreur;
  }
  assert.fail('refus attendu');
  return null;
}

const empreinte = (env) => {
  const d = env.magasin.lire();
  return { tickets: d.tickets.length, historique: d.historique.length, numero: d.prochainNumero };
};

/* ---------- formulaireDeclaration ---------- */

test('formulaireDeclaration : catégories actives groupées par type (Incidents, Demandes), avec leur description ; un appel', async () => {
  const env = environnement();
  env.magasin.modifier((d) => {
    d.categories.find((c) => c.nom === 'Impression').actif = false;
  });
  env.compteur.appels = 0;
  const f = await env.tickets.formulaireDeclaration(DEM1);
  assert.equal(env.compteur.appels, 1);
  assert.deepEqual(f.groupes.map((g) => g.libelle), ['Incidents', 'Demandes']);
  const [incidents, demandes] = f.groupes;
  assert.deepEqual(incidents.categories.map((c) => c.nom), ['Application métier', 'Messagerie', 'Poste de travail', 'Réseau et Wi-Fi']);
  assert.deepEqual(demandes.categories.map((c) => c.nom), ['Compte et accès', 'Installation de logiciel', 'Matériel']);
  assert.ok(f.groupes.every((g) => g.categories.every((c) => typeof c.description === 'string' && c.description.length > 0)));
  assert.ok(!f.categories.some((c) => c.nom === 'Impression'), 'catégorie inactive non proposée (RG-REF-05)');
  assert.equal(f.categories.length, 7);
});

test('formulaireDeclaration : politiques en vigueur et durées ; réponses du tableau de PG-04', async () => {
  const env = environnement();
  const f = await env.tickets.formulaireDeclaration(DEM1);
  assert.deepEqual(
    Object.fromEntries(Object.entries(f.politiques).map(([p, v]) => [p, [espaces(v.priseEnChargeTexte), espaces(v.resolutionTexte)]])),
    { CRITIQUE: ['30 min', '4 h'], HAUTE: ['1 h', '8 h'], MOYENNE: ['4 h', '24 h'], BASSE: ['8 h', '72 h'] },
  );
  assert.deepEqual(f.reponses.impact.map((r) => [r.texte, r.code]), [
    ['Moi seulement', 'FAIBLE'], ['Plusieurs personnes', 'MOYEN'], ['Tout un service, un site ou une application partagée', 'ELEVE'],
  ]);
  assert.deepEqual(f.reponses.urgence.map((r) => [r.texte, r.code]), [
    ['Je peux continuer à travailler', 'FAIBLE'], ['Je travaille difficilement ou par un autre moyen', 'MOYENNE'], ['Le travail est arrêté', 'ELEVEE'],
  ]);
  for (const r of f.reponses.impact) assert.ok(Object.hasOwn(Impact, r.code));
  for (const r of f.reponses.urgence) assert.ok(Object.hasOwn(Urgence, r.code));
});

test('formulaireDeclaration : collaborateurs pour le technicien et le responsable seulement, comptes actifs, sans soi-même (B7)', async () => {
  const env = environnement();
  env.magasin.modifier((d) => {
    d.utilisateurs.find((u) => u.id === DEM2.id).actif = false;
  });
  assert.equal((await env.tickets.formulaireDeclaration(DEM1)).collaborateurs, null);
  assert.equal((await env.tickets.formulaireDeclaration(ADMIN)).collaborateurs, null);
  for (const u of [PROX1, RESP]) {
    const { collaborateurs } = await env.tickets.formulaireDeclaration(u);
    const ids = collaborateurs.map((c) => c.id);
    assert.ok(!ids.includes(u.id), 'pas soi-même');
    assert.ok(!ids.includes(DEM2.id), 'compte inactif exclu');
    assert.ok(ids.includes(DEM1.id));
    assert.equal(ids.length, 8);
    assert.ok(collaborateurs.every((c) => c.nomComplet && c.roleLibelle));
  }
});

/* ---------- declarer ---------- */

test('TF-04 : titre de 3 caractères, sans catégorie -> deux messages près des champs, rien n\'est écrit', async () => {
  const env = environnement();
  const avant = empreinte(env);
  const e = await refus(env.tickets.declarer(DEM1, { ...VALIDE, titre: 'Wif', categorieId: '' }));
  assert.equal(e.code, 'CONDITION_NON_REMPLIE');
  assert.equal(e.message, MESSAGE_DECLARATION_REFUSEE);
  assert.deepEqual(e.champs, { titre: 'Le titre compte 5 à 120 caractères.', categorieId: 'Choisissez une catégorie.' });
  assert.deepEqual(empreinte(env), avant);
});

test('TF-05 : Messagerie, service entier, travail arrêté -> Nouveau, Critique, Applications métier, 30 min et 4 h ; message de B4', async () => {
  const env = environnement();
  const maintenant = env.horloge.maintenant();
  const fiche = await env.tickets.declarer(DEM1, VALIDE);
  assert.match(fiche.reference, /^TK-2026-\d{6}$/);
  assert.equal(fiche.statut, 'NOUVEAU');
  assert.equal(fiche.priorite, 'CRITIQUE');
  assert.equal(fiche.equipe.nom, 'Applications métier');
  assert.equal(fiche.demandeur.id, DEM1.id);
  assert.equal(fiche.typeLibelle, 'Incident');
  assert.equal(fiche.priseEnCharge.echeance, ajouterMinutes(maintenant, 30));
  assert.equal(fiche.resolution.echeance, ajouterMinutes(maintenant, 240));
  assert.equal(
    fiche.messageConfirmation,
    `Ticket ${fiche.reference} enregistré. Priorité Critique ; prise en charge avant ${formaterDateHeure(ajouterMinutes(maintenant, 30))}, `
      + `résolution avant ${formaterDateHeure(ajouterMinutes(maintenant, 240))}.`,
  );
  assert.equal(fiche.messageConfirmation, texteDeclaration(fiche));
  // Une seule ligne d'historique, CREATION ; signal de changement après le succès.
  const d = env.magasin.lire();
  const lignes = d.historique.filter((h) => h.ticketId === fiche.id);
  assert.deepEqual(lignes.map((h) => [h.action, h.statutApres, h.auteurId]), [['CREATION', 'NOUVEAU', DEM1.id]]);
  assert.deepEqual(env.signaux, ['donnees']);
  // En tête de « Mes demandes ».
  const liste = await env.tickets.rechercher(DEM1, { vue: 'mes-demandes' });
  assert.equal(liste.lignes[0].reference, fiche.reference);
});

test('B5 : un message par champ fautif, textes exacts', async () => {
  const env = environnement();
  // Textes de DF-31 B5 ; « 4 000 » s'écrit avec l'espace fine insécable des compteurs.
  assert.deepEqual(Object.fromEntries(Object.entries(MESSAGES_DECLARATION).map(([c, m]) => [c, espaces(m)])), {
    titre: 'Le titre compte 5 à 120 caractères.',
    description: 'La description compte 20 à 4 000 caractères.',
    categorieId: 'Choisissez une catégorie.',
    impact: 'Choisissez une réponse.',
    urgence: 'Choisissez une réponse.',
    demandeurId: 'Choisissez un collaborateur actif.',
  });
  assert.ok(MESSAGES_DECLARATION.description.includes(`4${String.fromCodePoint(0x202f)}000`));
  const cas = [
    [{ titre: 'x'.repeat(121) }, { titre: MESSAGES_DECLARATION.titre }],
    [{ titre: '    ' }, { titre: MESSAGES_DECLARATION.titre }],
    [{ description: 'Trop court.' }, { description: MESSAGES_DECLARATION.description }],
    [{ description: 'd'.repeat(4001) }, { description: MESSAGES_DECLARATION.description }],
    [{ categorieId: '' }, { categorieId: 'Choisissez une catégorie.' }],
    [{ impact: null }, { impact: 'Choisissez une réponse.' }],
    [{ urgence: '' }, { urgence: 'Choisissez une réponse.' }],
    [{ titre: '', description: '', categorieId: '', impact: null, urgence: null }, {
      titre: MESSAGES_DECLARATION.titre, description: MESSAGES_DECLARATION.description, categorieId: 'Choisissez une catégorie.',
      impact: 'Choisissez une réponse.', urgence: 'Choisissez une réponse.',
    }],
  ];
  for (const [modif, attendu] of cas) {
    const e = await refus(env.tickets.declarer(DEM1, { ...VALIDE, ...modif }));
    assert.deepEqual(e.champs, attendu, JSON.stringify(modif).slice(0, 60));
    // La page affiche exactement les mêmes messages avant l'envoi.
    const f = await env.tickets.formulaireDeclaration(DEM1);
    assert.deepEqual(controlerDeclaration({ ...VALIDE, ...modif }, f.categories), attendu);
  }
  // Limites atteintes : 5 et 120, 20 et 4 000 caractères acceptés.
  await env.tickets.declarer(DEM1, { ...VALIDE, titre: 'x'.repeat(5), description: 'd'.repeat(4000) });
  await env.tickets.declarer(DEM1, { ...VALIDE, titre: 'x'.repeat(120), description: 'd'.repeat(20) });
  assert.deepEqual(controlerDeclaration(VALIDE, (await env.tickets.formulaireDeclaration(DEM1)).categories), {});
});

test('CU-02 A2 : catégorie désactivée entre l\'affichage et l\'envoi -> « Catégorie indisponible. », rien n\'est écrit', async () => {
  const env = environnement();
  const f = await env.tickets.formulaireDeclaration(DEM1);
  assert.deepEqual(controlerDeclaration(VALIDE, f.categories), {}, 'la page ne la voit pas encore');
  env.magasin.modifier((d) => {
    d.categories.find((c) => c.id === MESSAGERIE).actif = false;
  });
  const avant = empreinte(env);
  const e = await refus(env.tickets.declarer(DEM1, VALIDE));
  assert.deepEqual(e.champs, { categorieId: MESSAGE_CATEGORIE_INDISPONIBLE });
  assert.equal(MESSAGE_CATEGORIE_INDISPONIBLE, 'Catégorie indisponible.');
  assert.deepEqual(empreinte(env), avant);
  // Identifiant inconnu : même message.
  assert.deepEqual((await refus(env.tickets.declarer(DEM1, { ...VALIDE, categorieId: '999' }))).champs, { categorieId: MESSAGE_CATEGORIE_INDISPONIBLE });
});

test('panne au moment de l\'envoi : SERVEUR_INDISPONIBLE, rien n\'est écrit ; message de la page', async () => {
  const env = environnement();
  const avant = empreinte(env);
  env.serveur.definirPanne('serveur', true);
  const e = await refus(env.tickets.declarer(DEM1, VALIDE));
  assert.equal(e.code, 'SERVEUR_INDISPONIBLE');
  env.serveur.definirPanne('serveur', false);
  assert.deepEqual(empreinte(env), avant);
  assert.deepEqual(env.signaux, []);
  assert.equal(MESSAGE_INDISPONIBLE, 'Le service est momentanément indisponible. Réessayez dans un instant.');
});

test('B7 : le collaborateur choisi devient le demandeur ; refusé à un demandeur ; compte inactif refusé ; vide = soi-même', async () => {
  const env = environnement();
  const pour = await env.tickets.declarer(PROX1, { ...VALIDE, demandeurId: String(DEM1.id) });
  assert.equal(pour.demandeur.id, DEM1.id);
  assert.equal((await env.tickets.rechercher(DEM1, { vue: 'mes-demandes' })).lignes[0].reference, pour.reference);
  const historique = env.magasin.lire().historique.filter((h) => h.ticketId === pour.id);
  assert.deepEqual(historique.map((h) => [h.action, h.auteurId]), [['CREATION', PROX1.id]]);

  const soi = await env.tickets.declarer(RESP, { ...VALIDE, demandeurId: '' });
  assert.equal(soi.demandeur.id, RESP.id);

  const avant = empreinte(env);
  const e = await refus(env.tickets.declarer(DEM1, { ...VALIDE, demandeurId: String(DEM2.id) }));
  assert.equal(e.code, 'ROLE_NON_AUTORISE');
  env.magasin.modifier((d) => {
    d.utilisateurs.find((u) => u.id === DEM2.id).actif = false;
  });
  const inactif = await refus(env.tickets.declarer(PROX1, { ...VALIDE, demandeurId: String(DEM2.id) }));
  assert.deepEqual(inactif.champs, { demandeurId: MESSAGES_DECLARATION.demandeurId });
  assert.deepEqual(empreinte(env), { ...avant, tickets: avant.tickets, historique: avant.historique });
});

test('TF-27 : un titre avec une balise script est enregistré et rendu tel quel (texte, jamais du HTML)', async () => {
  const env = environnement();
  const titre = '<script>alert(1)</script> Test';
  const fiche = await env.tickets.declarer(DEM1, { ...VALIDE, titre });
  assert.equal(fiche.titre, titre);
  assert.equal((await env.tickets.rechercher(DEM1, { vue: 'mes-demandes' })).lignes[0].titre, titre);
  // Le contrôleur écrit par textContent seulement (vérifié aussi par gabarit.test.mjs).
  const source = lire('ressources/js/pages/tickets-nouveau.js');
  for (const interdit of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write']) assert.ok(!source.includes(interdit), interdit);
});

/* ---------- Aperçu de la priorité (B3) ---------- */

test('B3 : les neuf combinaisons donnent la priorité de la matrice ; durées de la politique en vigueur', async () => {
  const env = environnement();
  const { politiques, reponses } = await env.tickets.formulaireDeclaration(DEM1);
  let n = 0;
  for (const { code: impact } of reponses.impact) {
    for (const { code: urgence } of reponses.urgence) {
      const a = apercuPriorite(impact, urgence, politiques);
      assert.equal(a.priorite, MATRICE_PRIORITE[impact][urgence], `${impact} / ${urgence}`);
      assert.equal(a.libelle, Priorite[a.priorite]);
      assert.equal(a.priseEnChargeTexte, politiques[a.priorite].priseEnChargeTexte);
      assert.equal(a.resolutionTexte, politiques[a.priorite].resolutionTexte);
      n += 1;
    }
  }
  assert.equal(n, 9);
  const critique = apercuPriorite('ELEVE', 'ELEVEE', politiques);
  assert.deepEqual([critique.libelle, critique.priseEnChargeTexte, critique.resolutionTexte].map(espaces), ['Critique', '30 min', '4 h']);
  assert.equal(apercuPriorite(null, 'ELEVEE', politiques), null);
  assert.equal(apercuPriorite('ELEVE', null, politiques), null);
  assert.equal(apercuPriorite('INCONNU', 'ELEVEE', politiques), null);
  // Politique modifiée : l'aperçu suit la politique en vigueur (RG-SLA-01, RG-SLA-02).
  env.magasin.modifier((d) => {
    const p = d.politiquesSla.find((x) => x.priorite === 'CRITIQUE');
    p.delaiPriseEnChargeMin = 45;
    p.delaiResolutionMin = 300;
  });
  const apres = apercuPriorite('ELEVE', 'ELEVEE', (await env.tickets.formulaireDeclaration(DEM1)).politiques);
  assert.deepEqual([apres.priseEnChargeTexte, apres.resolutionTexte].map(espaces), ['45 min', '5 h']);
});

test('page : libellés du bouton d\'envoi (B9) et lignes du résumé des erreurs (B5)', () => {
  assert.equal(LIBELLE_ENREGISTRER, 'Enregistrer');
  assert.equal(LIBELLE_ENVOI, 'Enregistrement…');
  assert.equal(ligneResume('Qui est touché ?', 'Choisissez une réponse.'), 'Qui est touché ? : Choisissez une réponse.');
});

/* ---------- Vue tickets/nouveau.html ---------- */

test('vue PG-04 : POST, champs dans l\'ordre, libellés associés, obligatoires signalés, textes exacts des deux questions', () => {
  const vue = sansCommentaires(lire('WEB-INF/vues/tickets/nouveau.html'));
  assert.match(vue, /<h1>Nouveau ticket<\/h1>/);
  assert.match(vue, /<form class="formulaire-ticket" method="post" action="\/app\/tickets\/nouveau" novalidate data-formulaire-declaration/);
  // Ordre de la rubrique 3 D.
  const ordre = ['name="titre"', 'name="description"', 'name="categorieId"', 'data-reponses="impact"', 'data-reponses="urgence"', 'data-apercu', 'name="demandeurId"', 'data-enregistrer', 'data-abandonner'];
  const positions = ordre.map((m) => vue.indexOf(m));
  assert.ok(positions.every((p) => p > 0), positions.join());
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);
  // Libellés associés (ENF-ACC-01) et obligatoires signalés comme sur la connexion.
  for (const [id, texte] of [['ticket-titre', 'Titre'], ['ticket-description', 'Description'], ['ticket-categorie', 'Catégorie']]) {
    assert.match(vue, new RegExp(`<label for="${id}">${texte} <span class="champ-obligatoire">obligatoire</span></label>`), id);
    assert.match(vue, new RegExp(`id="${id}"`), id);
  }
  assert.match(vue, /<label for="ticket-collaborateur">Collaborateur concerné<\/label>/);
  assert.match(vue, /<legend>Qui est touché \? <span class="champ-obligatoire">obligatoire<\/span><\/legend>/);
  assert.match(vue, /<legend>À quel point le travail est-il bloqué \? <span class="champ-obligatoire">obligatoire<\/span><\/legend>/);
  assert.ok(vue.includes('Pensez au nombre de personnes gênées.'));
  assert.ok(vue.includes('Pensez à ce que vous pouvez encore faire en attendant.'));
  assert.ok(vue.includes('La priorité s\'affichera quand vous aurez répondu aux deux questions.'));
  assert.match(vue, /class="apercu-priorite" aria-live="polite"/);
  // Réponses en cartes radio (modèle) ; réponses fournies par le service (REPONSES_QUALIFICATION).
  assert.match(vue, /<label class="choix-carte">\s*<input type="radio" data-champ="radio">/);
  assert.equal(REPONSES_QUALIFICATION.impact.length + REPONSES_QUALIFICATION.urgence.length, 6);
  // Aucune priorité saisie (RG-PRI-04) ; aucun code d'énumération recopié (DF-13).
  assert.ok(!/name="priorite"/.test(vue));
  for (const code of ['FAIBLE', 'MOYEN', 'ELEVE', 'CRITIQUE', 'INCIDENT', 'DEMANDE']) assert.ok(!vue.includes(code), code);
});

test('vue PG-04 : collaborateur complémentaire, réservé au technicien et au responsable ; « Moi-même » par défaut', () => {
  const vue = lire('WEB-INF/vues/tickets/nouveau.html');
  const debut = vue.lastIndexOf('<div class="champ"', vue.indexOf('name="demandeurId"'));
  const bloc = vue.slice(debut, vue.indexOf('</div>', vue.indexOf('name="demandeurId"')));
  assert.match(bloc, /data-complementaire/);
  assert.match(bloc, /data-roles="TECHNICIEN RESPONSABLE"/);
  assert.match(bloc, /<option value="">Moi-même<\/option>/);
});

test('vue PG-04 : « Abandonner » vers « Mes demandes » (adresseDeListe) ; dialogue de B6 ; résumé des erreurs role alert', () => {
  const vue = sansCommentaires(lire('WEB-INF/vues/tickets/nouveau.html'));
  const href = vue.match(/<a class="bouton-discret" href="([^"]+)" data-abandonner>Abandonner<\/a>/)?.[1];
  assert.equal(href, adresseDeListe({ vue: 'mes-demandes' }));
  assert.match(vue, /<h2 id="dialogue-abandon-titre">Abandonner la saisie \?<\/h2>/);
  assert.ok(vue.includes('Les informations saisies seront perdues.'));
  assert.match(vue, /<button type="submit" class="bouton-secondaire" value="continuer" autofocus>Continuer la saisie<\/button>/);
  assert.match(vue, /<button type="submit" class="bouton-principal" value="abandonner">Abandonner<\/button>/);
  assert.match(vue, /class="resume-erreurs" role="alert" tabindex="-1"/);
  // Compteurs de caractères (B8).
  assert.match(vue, /data-compteur-max="4000" data-compteur="ticket-description-compteur"/);
  assert.match(vue, /data-compteur-titre="120"/);
});

/* ---------- Filtres rapides de la liste (DF-30) ---------- */

test('adresse : paramètre escalade=oui lu et réécrit ; toute autre valeur ignorée', () => {
  assert.equal(VALEUR_ESCALADE, 'oui');
  assert.equal(filtresDeListe('/app/tickets?vue=tous&escalade=oui').escalade, true);
  for (const a of ['/app/tickets', '/app/tickets?escalade=non', '/app/tickets?escalade=1', '/app/tickets?escalade=']) assert.equal(filtresDeListe(a).escalade, false, a);
  const a = '/app/tickets?vue=tous&statut=EN_COURS&etatSla=DEPASSE&escalade=oui&texte=poste&page=2';
  assert.equal(adresseDeListe(filtresDeListe(a)), a);
  assert.equal(adresseDeListe({ vue: 'tous', escalade: false }), '/app/tickets?vue=tous');
  assert.equal(adresseDeListe({ vue: 'tous', escalade: 'oui' }), '/app/tickets?vue=tous', 'seul true ajoute le paramètre');
});

test('rechercher : escalade=oui -> escaladés seulement, cité dans le résumé ; sans objet dans la file d\'équipe', async () => {
  const env = environnement();
  const tous = await env.tickets.rechercher(RESP, filtresDeListe('/app/tickets?vue=tous&escalade=oui'));
  const attendus = env.magasin.lire().tickets.filter((t) => t.escalade).length;
  assert.ok(attendus > 0);
  assert.equal(tous.total, attendus);
  assert.ok(tous.lignes.every((l) => l.escalade));
  assert.equal(tous.resume, `${attendus} ticket${attendus > 1 ? 's' : ''} ; escaladés seulement`);
  const file = await env.tickets.rechercher(PROX1, filtresDeListe('/app/tickets?vue=file-equipe&escalade=oui'));
  const fileSans = await env.tickets.rechercher(PROX1, filtresDeListe('/app/tickets?vue=file-equipe'));
  assert.equal(file.filtresAppliques.escalade, false);
  assert.equal(file.total, fileSans.total);
  assert.deepEqual(file.filtresRapides, []);
});

test('filtres rapides : chacun ajoute son filtre sans toucher aux autres ; actif, son lien le retire (page 1)', async () => {
  const env = environnement();
  const adresses = async (adresse) => {
    const r = await env.tickets.rechercher(RESP, filtresDeListe(adresse));
    return Object.fromEntries(r.filtresRapides.map((q) => [q.cle, [q.actif, adresseDeListe(q.filtres)]]));
  };
  const base = await adresses('/app/tickets?vue=tous&priorite=HAUTE&texte=poste&page=2');
  assert.deepEqual(base, {
    'a-risque': [false, '/app/tickets?vue=tous&priorite=HAUTE&etatSla=A_RISQUE&texte=poste'],
    depasses: [false, '/app/tickets?vue=tous&priorite=HAUTE&etatSla=DEPASSE&texte=poste'],
    escalades: [false, '/app/tickets?vue=tous&priorite=HAUTE&escalade=oui&texte=poste'],
  });
  // Second clic : le filtre actif est retiré ; « Dépassés » remplace « À risque ».
  const risque = await adresses(base['a-risque'][1]);
  assert.deepEqual(risque['a-risque'], [true, '/app/tickets?vue=tous&priorite=HAUTE&texte=poste']);
  assert.deepEqual(risque.depasses, [false, '/app/tickets?vue=tous&priorite=HAUTE&etatSla=DEPASSE&texte=poste']);
  assert.deepEqual(risque.escalades, [false, '/app/tickets?vue=tous&priorite=HAUTE&etatSla=A_RISQUE&escalade=oui&texte=poste']);
  const escalades = await adresses(base.escalades[1]);
  assert.deepEqual(escalades.escalades, [true, '/app/tickets?vue=tous&priorite=HAUTE&texte=poste']);
  // Mêmes filtres rapides dans « Mes demandes » et « Mes tickets ».
  assert.deepEqual(Object.keys(await (async () => Object.fromEntries((await env.tickets.rechercher(DEM1, { vue: 'mes-demandes' })).filtresRapides.map((q) => [q.cle, 1])))()), ['a-risque', 'depasses', 'escalades']);
  assert.equal((await env.tickets.rechercher(PROX1, { vue: 'mes-tickets' })).filtresRapides.length, 3);
});

test('vue PG-03 : trois filtres rapides au-dessus de la barre ; « Escaladés » complémentaire ; absents de la file', () => {
  const vue = sansCommentaires(lire('WEB-INF/vues/tickets/liste.html'));
  const nav = vue.match(/<nav class="filtres-rapides"[^>]*>[\s\S]*?<\/nav>/)?.[0] ?? '';
  assert.match(nav, /aria-label="Filtres rapides"/);
  assert.match(nav, /data-vues="mes-demandes mes-tickets tous"/);
  assert.deepEqual([...nav.matchAll(/data-filtre-rapide="([^"]+)">([^<]+)</g)].map((m) => [m[1], m[2]]), [['a-risque', 'À risque'], ['depasses', 'Dépassés'], ['escalades', 'Escaladés']]);
  assert.match(nav, /<li data-complementaire><a class="filtre-rapide" data-filtre-rapide="escalades">/);
  assert.ok(vue.indexOf('class="filtres-rapides"') < vue.indexOf('data-filtres'), 'au-dessus de la barre de filtres');
  assert.match(vue, /<input type="hidden" name="escalade" value="oui" data-champ-escalade disabled>/);
});
