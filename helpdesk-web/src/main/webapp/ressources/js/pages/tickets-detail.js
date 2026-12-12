// tickets-detail.js — contrôleur de PG-05, fiche du ticket (étape 10, décision DF-32).
//
// La page lit la fiche par le service (detail : Q02, Q12, Q13, Q14 en un
// seul appel) et la remplit nœud par nœud, par textContent ou par attribut
// (ENF-SEC-05) : aucune règle ici. Les blocs réservés au support portent
// data-roles (retirés par le gabarit, futur <c:if>) ; les actions affichées
// sont exactement celles que le domaine permet (RG-STA-06).
//
// Écritures (commentaire, intervention, action sans champ) : chaque POST est
// intercepté, envoyé au service avec la version lue (RG-TIC-08), puis suivi
// d'un rechargement de la fiche, qui affiche le message une seule fois (7.4,
// E5). Panne : rien n'est écrit, message d'indisponibilité sur place.
// Engagements recalculés toutes les 30 secondes et à chaque changement de
// données ou d'horloge, sans toucher aux saisies en cours (DF-32 B3).

import { detail, agir, commenter, enregistrerIntervention, surveillerChangements } from '../maquette/services/tickets.js';
import { session } from '../maquette/session.js';
import { appliquerComplementaires, verifierSessionSansActivite } from '../maquette/gabarit.js';
import { ADRESSES, nettoyerRetour, allerVersErreurInterne } from '../noyau/adresse.js';
import { zoneMessages, afficherMessage } from '../noyau/messages.js';
import { creerJauge } from '../composants/jauge.js';
import { creerPastilleSla, creerPastilleStatut, creerPriorite, creerEtiquette, creerMarqueEscalade } from '../composants/pastille.js';
import { creerIcone } from '../composants/icone.js';
import { initialiserOnglets } from '../composants/onglets.js';
import { initialiserMenu } from '../composants/menu.js';
import { initialiserCompteurs } from '../composants/champ.js';
import { definirEnCours, estInactif } from '../composants/bouton.js';
import { etapesDuCycle } from '../domaine/cycle-de-vie.js';

/* ---------- Textes (purs, testés) ---------- */

/** Période du recalcul des engagements, comme l'accueil (DF-32 B3). */
export const PERIODE_RAFRAICHISSEMENT_MS = 30000;

export const MESSAGE_INDISPONIBLE = 'Le service est momentanément indisponible. Réessayez dans un instant.';

/** Conflit de version (RG-TIC-08, CU-03 A4, DF-32 B8). */
export const MESSAGE_CONFLIT_FICHE = 'Ce ticket a été modifié, rechargez la fiche.';

export const MESSAGE_INTERVENTION = 'Intervention enregistrée.';

/** Nombre maximal de boutons d'action visibles dans le bandeau ; les suivantes vont dans « Autres actions » (B8). */
export const ACTIONS_PRINCIPALES_MAX = 3;

/* ---------- Adresses de la fiche (DF-32 B8, B9) ---------- */

/** Adresse de la fiche (PG-05), jamais retenue comme retour. */
const ADRESSE_FICHE = '/app/tickets/detail';

/** Retour par défaut, quand l'adresse n'en donne aucun de valable (B9). */
export const RETOUR_FICHE_PAR_DEFAUT = '/app/tickets?vue=mes-demandes';

/**
 * Lien « Retour à la liste », lu dans la requête de la fiche (B9) : le
 * paramètre « retour » est nettoyé comme celui de la garde (nettoyerRetour :
 * chemin local sous /app/ seulement) ; absent, refusé ou désignant la fiche
 * elle-même -> /app/tickets?vue=mes-demandes.
 * @param {string} recherche partie « ?... » de l'adresse
 * @returns {string}
 */
export function lireRetourFiche(recherche) {
  const brut = new URLSearchParams(recherche ?? '').get('retour');
  if (brut === null) return RETOUR_FICHE_PAR_DEFAUT;
  const propre = nettoyerRetour(brut);
  if (propre !== brut || propre.split(/[?#]/, 1)[0] === ADRESSE_FICHE) return RETOUR_FICHE_PAR_DEFAUT;
  return propre;
}

/**
 * Lien d'une action à champs vers PG-06 (DF-33 B1), avec le code de ACTIONS ;
 * le retour de la fiche suit, pour que « Renoncer » et la redirection après
 * l'action rendent la fiche avec son lien de retour (DF-32 B9).
 * @param {string} reference
 * @param {string} action
 * @param {string|null} [retour] retour de la fiche, déjà nettoyé
 */
export function adresseAction(reference, action, retour = null) {
  const base = `/app/tickets/action?ref=${encodeURIComponent(reference)}&action=${encodeURIComponent(action)}`;
  return retour ? `${base}&retour=${encodeURIComponent(retour)}` : base;
}

/** Onglets de la fiche, gardés dans l'adresse (#echanges...) ; le premier est le défaut. */
export const ONGLETS = Object.freeze(['echanges', 'interventions', 'historique']);

/**
 * Message après une action sans champ (DF-32 B8) : « M'attribuer » reprend le
 * texte de la liste (étape 8) ; T4 = prise en charge, T7 et T12 = reprise.
 * @param {string} action code de ACTIONS
 * @param {{ reference: string, statutLibelle: string }} fiche fiche après l'action
 * @param {string|null} transition transition évaluée avant l'action
 */
export function texteActionSansChamp(action, fiche, transition) {
  if (action === 'sAttribuer') return `Ticket ${fiche.reference} attribué : il passe ${fiche.statutLibelle}.`;
  return transition === 'T4' ? 'Ticket pris en charge.' : 'Ticket repris.';
}

/**
 * Message après un commentaire (DF-32 B5) : la réponse du demandeur à une
 * mise en attente le fait reprendre (RG-COM-04, EF-TRT-03).
 * @param {{ interne: boolean, statutAvant: string, fiche: { statut: string, statutLibelle: string } }} p
 */
export function texteCommentaire({ interne, statutAvant, fiche }) {
  if (interne) return 'Note interne ajoutée.';
  if (statutAvant === 'EN_ATTENTE' && fiche.statut !== 'EN_ATTENTE') return `Commentaire publié. Le ticket a repris : il passe ${fiche.statutLibelle}.`;
  return 'Commentaire publié.';
}

/**
 * Actions qui font avancer le ticket vers sa résolution, puis sa clôture
 * (refonte R10) : parcours nominal du 4.5 et reprises (T2 Affecter un ticket
 * Nouveau, T3 M'attribuer, T4, T7, T12 Prendre en charge ou reprendre,
 * T8 Résoudre, T9 Confirmer, T10 Clôturer d'office). Mettre en attente (T6),
 * Contester (T11), réaffecter (T5) et les actions complémentaires ne font pas
 * avancer le ticket.
 */
export const ACTIONS_QUI_FONT_AVANCER = Object.freeze(['sAttribuer', 'prendreEnCharge', 'resoudre', 'confirmer', 'cloturerOffice']);

/** L'action fait-elle avancer le ticket (refonte R10) ? Affecter : seulement T2 (ticket Nouveau). */
export const faitAvancer = (a) => ACTIONS_QUI_FONT_AVANCER.includes(a.action) || (a.action === 'affecter' && a.transition === 'T2');

/**
 * Répartit les actions permises (DF-32 B8) : l'action qui fait avancer le
 * ticket d'abord (refonte R10 : elle seule est le bouton principal), puis les
 * actions sans champ, puis les autres actions de base, puis les
 * complémentaires ; au plus trois boutons, choisis parmi les actions de base ;
 * le reste dans le menu. Les actions sans champ font toutes avancer le ticket :
 * elles restent toujours des boutons.
 * @param {{ action: string, transition?: string|null, sansChamp: boolean, complementaire: boolean }[]} actions
 * @returns {{ principales: object[], autres: object[] }}
 */
export function repartirActions(actions) {
  const rang = (a) => (a.complementaire ? 3 : faitAvancer(a) ? 0 : a.sansChamp ? 1 : 2);
  const triees = actions.map((a, i) => ({ a, i })).sort((x, y) => rang(x.a) - rang(y.a) || x.i - y.i).map(({ a }) => a);
  const principales = triees.filter((a) => !a.complementaire).slice(0, ACTIONS_PRINCIPALES_MAX);
  return { principales, autres: triees.filter((a) => !principales.includes(a)) };
}

/**
 * Onglet à ouvrir d'après l'adresse (« #historique ») ; inconnu ou absent
 * pour ce rôle -> le premier disponible.
 * @param {string} ancre location.hash
 * @param {string[]} disponibles
 */
export function ongletDepuisAdresse(ancre, disponibles) {
  const nom = String(ancre ?? '').replace(/^#/, '');
  return disponibles.includes(nom) ? nom : disponibles[0];
}

/**
 * Grand texte d'un engagement (DF-32 B3, RG-ECH-04) : temps restant ou retard
 * tant que l'engagement court (figé pendant une suspension) ; sinon le
 * constat ; sinon l'état en toutes lettres (Sans objet).
 * @param {{ tempsRestantTexte: string|null, constatTexte: string|null, etatLibelle: string }} e
 */
export function texteEngagement(e) {
  return e.tempsRestantTexte ?? e.constatTexte ?? e.etatLibelle;
}

/**
 * Engagement montré dans la boîte « temps » du bandeau (refonte 9 écrans,
 * référence « Détail d'un ticket ») : la prise en charge tant qu'elle court
 * (temps restant ou retard calculé), sinon la résolution (RG-ECH-04).
 * @param {{ priseEnCharge: { tempsRestantTexte: string|null }, resolution: object }} t
 * @returns {{ cle: 'priseEnCharge'|'resolution', libelle: string }}
 */
export function engagementCourant(t) {
  return t.priseEnCharge.tempsRestantTexte
    ? { cle: 'priseEnCharge', libelle: 'Prise en charge' }
    : { cle: 'resolution', libelle: 'Résolution' };
}

/** Modificateur de couleur de la boîte « temps » : celui de l'état SLA écrit. */
const MODIFICATEURS_ETAT = Object.freeze({
  DANS_LES_DELAIS: 'delais', A_RISQUE: 'risque', DEPASSE: 'depasse', RESPECTE: 'delais', NON_RESPECTE: 'depasse',
});

/** Boîte « temps » du bandeau : engagement courant, grand texte et état écrit. */
function rendreTempsCourant(t) {
  const boite = $('[data-temps-courant]');
  if (!boite) return;
  const { cle, libelle } = engagementCourant(t);
  const e = t[cle];
  boite.dataset.ton = MODIFICATEURS_ETAT[e.etat] ?? 'neutre';
  // Grand texte pour un décompte qui court ; un constat (engagement fini) reste à la taille du texte.
  boite.toggleAttribute('data-constat', !e.tempsRestantTexte);
  texte(boite, 'tempsLibelle', libelle);
  texte(boite, 'tempsTexte', texteEngagement(e));
  remplacer(boite, 'tempsEtat', creerPastilleSla(e.etat));
}

/* ---------- Outils ---------- */

const $ = (selecteur, racine = document) => racine.querySelector(selecteur);
const $$ = (selecteur, racine = document) => [...racine.querySelectorAll(selecteur)];

function cloner(cle) {
  return document.querySelector(`template[data-modele="${cle}"]`).content.firstElementChild.cloneNode(true);
}

function texte(racine, nom, valeur) {
  $(`[data-champ="${nom}"]`, racine).textContent = valeur ?? '';
}

/** Remplace un emplacement par un élément ; null -> emplacement vide (marque d'escalade absente). */
function remplacer(racine, nom, element) {
  const emplacement = $(`[data-emplacement="${nom}"]`, racine);
  const nouveau = element ?? document.createElement('span');
  nouveau.dataset.emplacement = nom;
  emplacement.replaceWith(nouveau);
}

/** Recharge la fiche (GET) en gardant l'onglet : suite d'un POST réussi ou refusé (E5). */
function recharger(onglet) {
  history.replaceState(null, '', `${location.pathname}${location.search}#${onglet}`);
  location.reload();
}

const ongletActif = () => $('[role="tab"][aria-selected="true"]')?.dataset.onglet ?? ONGLETS[0];

/* ---------- Rendu ---------- */

function rendreBandeau(t) {
  const bandeau = $('.fiche-bandeau');
  texte(bandeau, 'reference', t.reference);
  texte(document, 'referenceAriane', t.reference);
  texte(bandeau, 'titre', t.titre);
  remplacer(bandeau, 'type', creerEtiquette(t.type));
  remplacer(bandeau, 'priorite', creerPriorite(t.priorite));
  remplacer(bandeau, 'statut', creerPastilleStatut(t.statut));
  remplacer(bandeau, 'escalade', t.escalade ? creerMarqueEscalade() : null);
  document.title = `${t.reference} ${t.titre} — HelpDesk SLA`;
}

/** État d'une étape de la frise, écrit pour les lecteurs d'écran (DF-52). */
export const ETATS_ETAPE = Object.freeze({
  franchie: 'étape franchie',
  courante: 'statut actuel',
  'a-venir': 'à venir',
  'non-atteinte': 'étape non atteinte',
});

/**
 * Frise du cycle de vie (DF-52, refonte R3) : aperçu en lecture seule, calculé
 * par une fonction pure du domaine (DF-31) sur le statut et, pour le support,
 * l'historique ; null pour le demandeur et l'administrateur (2.4).
 */
function rendreFrise(t, historique) {
  const etapes = etapesDuCycle(t.statut, historique).map((e) => {
    const li = cloner('etape');
    li.dataset.etat = e.etat;
    if (e.detour) li.dataset.detour = '';
    if (e.etat === 'courante') li.setAttribute('aria-current', 'step');
    texte(li, 'libelle', e.libelle);
    // Détour parcouru plusieurs fois (historique) : nombre de passages, sauf sur
    // une étape à venir (refonte R10 : passages lus dans l'historique).
    texte(li, 'passages', e.detour && e.passages > 1 && e.etat !== 'a-venir' ? `${e.passages} fois` : '');
    texte(li, 'etat', `, ${ETATS_ETAPE[e.etat]}`);
    return li;
  });
  $('[data-frise]').replaceChildren(...etapes);
}

function rendreEngagement(cle, libelle, e) {
  const bloc = $(`[data-engagement="${cle}"]`);
  const grand = texteEngagement(e);
  texte(bloc, 'temps', grand);
  const jauge = creerJauge({
    consomme: e.jauge.consomme,
    seuil: e.jauge.seuil,
    etat: e.etat,
    segmentsSuspendus: e.jauge.segmentsSuspendus,
    texte: e.etat === 'SANS_OBJET' ? '' : grand,
    taille: 'standard',
    libelle,
  });
  $('[data-emplacement="jauge"]', bloc).replaceChildren(jauge);
  texte(bloc, 'echeance', e.echeanceTexte);
  remplacer(bloc, 'etat', creerPastilleSla(e.etat));
}

function rendreEngagements(t, { rafraichi = false } = {}) {
  const panneau = $('[data-engagements]');
  // Le remplissage animé n'a lieu qu'à l'ouverture de la fiche (DF-32 B3).
  if (rafraichi) panneau.dataset.rafraichi = '';
  rendreEngagement('priseEnCharge', 'Prise en charge', t.priseEnCharge);
  rendreEngagement('resolution', 'Résolution', t.resolution);
  rendreTempsCourant(t);
  texte(panneau, 'suspension', t.suspensionCumuleeTexte);
  const attente = $('[data-bloc-attente]', panneau);
  attente.hidden = !t.motifAttenteLibelle;
  texte(panneau, 'motifAttente', t.motifAttenteLibelle ? `${t.motifAttenteLibelle}, depuis ${t.debutSuspensionTexte}` : '');
}

function rendreQualification(t) {
  const q = $('.qualification');
  texte(q, 'categorie', t.categorie.nom);
  texte(q, 'impact', t.impactTexte);
  texte(q, 'urgence', t.urgenceTexte);
  // Rangée d'informations du bandeau (refonte R8).
  const infos = $('.fiche-infos');
  texte(infos, 'demandeur', t.demandeur.nomComplet);
  texte(infos, 'service', t.demandeur.service ? `(${t.demandeur.service})` : '');
  texte(infos, 'equipe', t.equipe.nom);
  texte(infos, 'technicien', t.technicien ? t.technicien.nomComplet : 'Non affecté');
  texte(infos, 'echeanceResolution', t.resolution.echeanceTexte);
}

function rendreContenu(t) {
  texte(document, 'description', t.description);
  const solution = $('[data-bloc-solution]');
  solution.hidden = !(t.solution && ['RESOLU', 'CLOS'].includes(t.statut));
  texte(solution, 'solution', t.solution);
}

function rendreFil(commentaires) {
  const lignes = commentaires.map((c) => {
    const li = cloner('commentaire');
    texte(li, 'auteur', c.auteur ? c.auteur.nomComplet : '');
    const date = $('[data-champ="date"]', li);
    date.textContent = c.dateCreationTexte;
    date.dateTime = c.dateCreation;
    texte(li, 'contenu', c.contenu);
    if (c.interne) {
      li.classList.add('fil-element-interne');
      $('[data-bloc-note-interne]', li).hidden = false;
    }
    return li;
  });
  $('[data-fil]').replaceChildren(...lignes);
  $('[data-fil-vide]').hidden = lignes.length > 0;
  compteurOnglet('echanges', lignes.length);
}

function rendreInterventions(vue) {
  const lignes = vue.interventions.map((i) => {
    const li = cloner('intervention');
    texte(li, 'type', i.typeLibelle);
    texte(li, 'debut', i.dateDebutTexte);
    texte(li, 'duree', i.dureeTexte);
    texte(li, 'technicien', i.technicien ? i.technicien.nomComplet : '');
    texte(li, 'compteRendu', i.compteRendu);
    return li;
  });
  $('[data-interventions]').replaceChildren(...lignes);
  $('[data-interventions-vide]').hidden = lignes.length > 0;
  texte(document, 'tempsPasse', vue.tempsPasseTexte); // RG-INT-06
}

function rendreHistorique(historique) {
  const lignes = historique.map((h) => {
    const li = cloner('historique');
    const date = $('[data-champ="date"]', li);
    date.textContent = h.dateActionTexte;
    date.dateTime = h.dateAction;
    texte(li, 'auteur', h.auteurTexte); // « Système » quand l'auteur est vide (RG-TRA-02)
    texte(li, 'action', h.actionLibelle);
    $('[data-bloc-statuts]', li).hidden = !h.statutApresLibelle;
    texte(li, 'statutAvant', h.statutAvantLibelle ?? '—');
    texte(li, 'statutApres', h.statutApresLibelle);
    texte(li, 'detail', h.detail);
    return li;
  });
  $('[data-historique]').replaceChildren(...lignes);
}

function compteurOnglet(nom, valeur) {
  const compteur = $(`[data-compteur="${nom}"]`);
  if (compteur) compteur.textContent = String(valeur);
}

function rendreActions(vue, utilisateur) {
  const t = vue.ticket;
  const { principales, autres } = repartirActions(vue.actionsFiche);
  const elements = principales.map((a) => {
    if (a.sansChamp) {
      const formulaire = cloner('action-formulaire');
      $('[data-champ="ref"]', formulaire).value = t.reference;
      $('[data-champ="action"]', formulaire).value = a.action;
      $('[data-champ="version"]', formulaire).value = String(t.version);
      $('[data-champ="libelle"]', formulaire).textContent = a.libelle;
      formulaire.dataset.transition = a.transition ?? '';
      return formulaire;
    }
    const lien = cloner('action-lien');
    lien.href = adresseAction(t.reference, a.action, lireRetourFiche(location.search));
    lien.textContent = a.libelle;
    if (a.complementaire) lien.dataset.complementaire = '';
    return lien;
  });
  if (autres.length > 0) {
    const menu = cloner('autres-actions');
    const liste = $('[data-autres-actions]', menu);
    for (const a of autres) {
      const li = cloner('menu-lien');
      const lien = $('[data-champ="lien"]', li);
      lien.href = adresseAction(t.reference, a.action, lireRetourFiche(location.search));
      lien.textContent = a.libelle;
      if (a.complementaire) li.dataset.complementaire = '';
      liste.append(li);
    }
    // Menu fait uniquement d'actions complémentaires : masqué avec elles (DF-06).
    if (autres.every((a) => a.complementaire)) menu.dataset.complementaire = '';
    elements.push(menu);
  }
  // Une seule action principale par écran (DF-51) : la première, qui fait
  // avancer le ticket quand il y en a une (refonte R10) ; les autres en secondaire.
  elements.forEach((element, rang) => {
    const bouton = element.matches('a, button') ? element : $('button[type="submit"]', element);
    if (!bouton) return;
    bouton.classList.toggle('bouton-principal', rang === 0);
    bouton.classList.toggle('bouton-secondaire', rang !== 0);
  });
  const zone = $('[data-actions]');
  zone.replaceChildren(...elements);
  zone.hidden = elements.length === 0;
  appliquerComplementaires(zone);
  const menu = $('.menu', zone);
  if (menu) initialiserMenu(menu);
  for (const formulaire of $$('[data-formulaire-action]', zone)) brancherActionSansChamp(formulaire, utilisateur);
}

function preparerFormulaires(vue) {
  const t = vue.ticket;
  for (const champ of $$('[data-champ-ref]')) champ.value = t.reference;
  for (const champ of $$('[data-champ-version]')) champ.value = String(t.version); // RG-TIC-08, B10

  const commentaire = $('[data-formulaire-commentaire]');
  const fc = vue.formulaireCommentaire;
  commentaire.hidden = !fc.ouvert;
  $('[data-commentaire-clos]').hidden = !(fc.clos && !fc.ouvert);
  // Case « Note interne » : support seulement (RG-COM-02) ; le gabarit l'a déjà retirée pour le demandeur.
  const caseInterne = $('[data-bloc-interne]', commentaire);
  if (caseInterne && !fc.interneAutorise) caseInterne.remove();
  if (fc.ouvert) initialiserCompteurs(commentaire);

  const intervention = $('[data-formulaire-intervention]');
  if (!intervention) return;
  const fi = vue.formulaireIntervention;
  intervention.hidden = !fi;
  if (!fi) return;
  const types = $('[data-types]', intervention);
  types.replaceChildren(types.options[0], ...fi.types.map(({ code, libelle }) => new Option(libelle, code)));
  const debut = $('#intervention-debut');
  debut.min = fi.debutMin; // RG-INT-03
  debut.max = fi.debutMax;
  debut.value = fi.debutDefaut;
  initialiserCompteurs(intervention);
}

/** Onglets (D) : rôles ARIA et flèches par le composant ; onglet actif gardé dans l'adresse. */
function preparerOnglets(vue) {
  // Le demandeur n'a que les échanges (RG-INT-07, RG-TRA-06) : onglets retirés,
  // comme le ferait le <c:if> de la JSP (déjà fait par le gabarit selon le rôle).
  if (vue.interventions === null) {
    for (const nom of ['interventions', 'historique']) {
      $(`[data-onglet="${nom}"]`)?.remove();
      $(`#panneau-${nom}`)?.remove();
    }
  }
  const liste = $('[data-onglets]');
  const onglets = $$('[role="tab"]', liste);
  const choisi = ongletDepuisAdresse(location.hash, onglets.map((o) => o.dataset.onglet));
  for (const onglet of onglets) onglet.setAttribute('aria-selected', String(onglet.dataset.onglet === choisi));
  initialiserOnglets(liste);
  const memoriser = () => history.replaceState(null, '', `${location.pathname}${location.search}#${ongletActif()}`);
  liste.addEventListener('click', memoriser);
  liste.addEventListener('keydown', memoriser);
}

function rendre(vue, utilisateur) {
  const t = vue.ticket;
  rendreBandeau(t);
  rendreFrise(t, vue.historique);
  rendreEngagements(t);
  rendreQualification(t);
  rendreContenu(t);
  rendreFil(vue.commentaires);
  if (vue.interventions !== null) {
    rendreInterventions(vue);
    rendreHistorique(vue.historique);
    compteurOnglet('interventions', vue.interventions.length);
    compteurOnglet('historique', vue.historique.length);
  }
  rendreActions(vue, utilisateur);
  preparerFormulaires(vue);
  preparerOnglets(vue);
  const fiche = $('[data-fiche]');
  fiche.hidden = false;
  fiche.removeAttribute('aria-busy');
}

/* ---------- Erreurs ---------- */

function afficherIndisponible() {
  $('[data-fiche]').hidden = true;
  const bloc = $('[data-indisponible]');
  bloc.hidden = false;
  const message = $('[data-indisponible-message]', bloc);
  message.textContent = '';
  requestAnimationFrame(() => {
    message.textContent = MESSAGE_INDISPONIBLE;
  });
}

/** Erreur par champ, près du champ (texte + icône, jamais la couleur seule). */
function afficherErreursChamps(formulaire, erreurs) {
  let premier = null;
  for (const bloc of $$('[data-bloc]', formulaire)) {
    const message = erreurs[bloc.dataset.bloc] ?? null;
    const zone = $('[data-erreur-champ]', bloc);
    const controle = $('.champ-controle', bloc);
    bloc.classList.toggle('bloc-en-erreur', Boolean(message));
    if (message) {
      const libelle = document.createElement('span');
      libelle.textContent = message;
      zone.replaceChildren(creerIcone('exclamation'), libelle);
      zone.hidden = false;
      controle.setAttribute('aria-invalid', 'true');
      premier ??= controle;
    } else {
      zone.replaceChildren();
      zone.hidden = true;
      controle.removeAttribute('aria-invalid');
    }
  }
  premier?.focus();
}

/**
 * Suite commune d'un refus ou d'une panne (DF-32 B8) : panne -> message sur
 * place, rien n'est écrit ; ticket devenu invisible -> 404 ; conflit de
 * version ou autre refus du domaine -> fiche rechargée avec le message ;
 * erreur inattendue -> page 500.
 * @returns {boolean} vrai si l'erreur a été traitée
 */
function traiterRefus(erreur, bouton) {
  if (erreur?.code === 'SERVEUR_INDISPONIBLE') {
    definirEnCours(bouton, false);
    afficherMessage(zoneMessages(), { type: 'erreur', texte: MESSAGE_INDISPONIBLE }, { focus: true });
    return true;
  }
  if (erreur?.code === 'INTROUVABLE') {
    location.replace(ADRESSES.erreur404);
    return true;
  }
  if (typeof erreur?.code === 'string' && erreur.code !== 'ERREUR_INTERNE') {
    session.deposerMessage('erreur', erreur.code === 'CONFLIT_VERSION' ? MESSAGE_CONFLIT_FICHE : erreur.message);
    recharger(ongletActif());
    return true;
  }
  allerVersErreurInterne(erreur);
  return true;
}

/* ---------- Écritures (POST interceptés, E5) ---------- */

function brancherActionSansChamp(formulaire, utilisateur) {
  formulaire.addEventListener('submit', async (evenement) => {
    evenement.preventDefault();
    const bouton = $('button[type="submit"]', formulaire);
    if (estInactif(bouton)) return; // double clic : une seule action
    definirEnCours(bouton, true);
    const action = formulaire.elements.namedItem('action').value;
    const versionAttendue = Number(formulaire.elements.namedItem('versionAttendue').value);
    try {
      const fiche = await agir(utilisateur, formulaire.elements.namedItem('ref').value, action, { versionAttendue });
      session.deposerMessage('confirmation', texteActionSansChamp(action, fiche, formulaire.dataset.transition || null));
      recharger(ongletActif());
    } catch (erreur) {
      traiterRefus(erreur, bouton);
    }
  });
}

function brancherCommentaire(vue, utilisateur) {
  const formulaire = $('[data-formulaire-commentaire]');
  formulaire.addEventListener('submit', async (evenement) => {
    evenement.preventDefault();
    const bouton = $('[data-envoi]', formulaire);
    if (estInactif(bouton)) return;
    const interne = formulaire.elements.namedItem('interne')?.checked === true;
    definirEnCours(bouton, true);
    try {
      const fiche = await commenter(utilisateur, vue.ticket.reference, { contenu: formulaire.elements.namedItem('contenu').value, interne });
      session.deposerMessage('confirmation', texteCommentaire({ interne, statutAvant: vue.ticket.statut, fiche }));
      recharger('echanges');
    } catch (erreur) {
      if (erreur?.champs) {
        definirEnCours(bouton, false);
        afficherErreursChamps(formulaire, erreur.champs);
      } else {
        traiterRefus(erreur, bouton);
      }
    }
  });
}

function brancherIntervention(vue, utilisateur) {
  const formulaire = $('[data-formulaire-intervention]');
  if (!formulaire || !vue.formulaireIntervention) return;
  formulaire.addEventListener('submit', async (evenement) => {
    evenement.preventDefault();
    const bouton = $('[data-envoi]', formulaire);
    if (estInactif(bouton)) return;
    const champ = (nom) => formulaire.elements.namedItem(nom).value;
    const saisie = {
      type: champ('type'),
      // Valeur du champ en heure de Tunis : le service la convertit en UTC (RG-TRA-05).
      dateDebut: champ('dateDebut'),
      dureeMin: champ('dureeMin'),
      compteRendu: champ('compteRendu'),
    };
    definirEnCours(bouton, true);
    try {
      await enregistrerIntervention(utilisateur, vue.ticket.reference, saisie);
      session.deposerMessage('confirmation', MESSAGE_INTERVENTION);
      recharger('interventions');
    } catch (erreur) {
      if (erreur?.champs) {
        definirEnCours(bouton, false);
        afficherErreursChamps(formulaire, erreur.champs);
      } else {
        traiterRefus(erreur, bouton);
      }
    }
  });
}

/* ---------- Cycle ---------- */

export async function demarrer() {
  const courante = session.lire();
  if (!courante) return; // la garde a déjà redirigé
  const utilisateur = { id: courante.compte.id };
  const reference = new URLSearchParams(location.search).get('ref') ?? '';
  $('[data-retour]').href = lireRetourFiche(location.search); // B9

  let vue;
  const charger = async () => {
    try {
      vue = await detail(utilisateur, reference);
    } catch (erreur) {
      // Absente, mal formée, inexistante ou hors périmètre : même page (RG-TIC-07, TF-06).
      if (erreur?.code === 'INTROUVABLE') {
        location.replace(ADRESSES.erreur404);
        return false;
      }
      if (erreur?.code !== 'SERVEUR_INDISPONIBLE') throw erreur; // page 500 (app.js)
      afficherIndisponible();
      return false;
    }
    $('[data-indisponible]').hidden = true;
    rendre(vue, utilisateur);
    return true;
  };

  $('[data-reessayer]').addEventListener('click', async () => {
    if (await charger()) brancher();
  });

  let branche = false;
  function brancher() {
    if (branche) return;
    branche = true;
    brancherCommentaire(vue, utilisateur);
    brancherIntervention(vue, utilisateur);

    // Recalcul des engagements seulement : saisies, actions et version restent
    // celles de l'affichage (un conflit éventuel est signalé au POST, RG-TIC-08).
    let enCours = false;
    const rafraichir = async () => {
      if (enCours || document.hidden || !verifierSessionSansActivite()) return;
      enCours = true;
      try {
        const nouvelle = await detail(utilisateur, reference);
        rendreEngagements(nouvelle.ticket, { rafraichi: true });
      } catch (erreur) {
        if (!['SERVEUR_INDISPONIBLE', 'INTROUVABLE'].includes(erreur?.code)) throw erreur;
        // Panne ou ticket sorti du périmètre : on garde l'affichage ; le prochain POST le dira.
      } finally {
        enCours = false;
      }
    };
    setInterval(rafraichir, PERIODE_RAFRAICHISSEMENT_MS);
    document.addEventListener('visibilitychange', rafraichir);
    surveillerChangements(rafraichir);
  }

  if (await charger()) brancher();
}
