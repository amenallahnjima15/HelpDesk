// tickets.js — service simulé des tickets (futur TicketService de l'application A).
//
// Seul accès aux tickets pour les pages (étape 6 et suivantes). Chaque
// fonction est asynchrone, passe par le serveur simulé, reçoit l'utilisateur
// connecté, contrôle son périmètre et applique le domaine. Un ticket hors
// périmètre est traité comme inexistant : même réponse INTROUVABLE qu'une
// référence inconnue (RG-TIC-07). Chaque écriture est un seul
// magasin.modifier : tout ou rien, comme une transaction (7.4, 7.5, E8).
// Les objets rendus sont des objets de vue complets et copiés : dates et
// durées déjà formatées, états SLA et libellés calculés (7.3, règle 4 des JSP).
//
// Requêtes du catalogue 7.6 servies ici : Q02, Q03, Q04, Q05, Q12, Q13, Q14, Q16.
// PG-04 (déclaration, DF-31) : formulaireDeclaration et declarer.
// PG-05 (fiche, DF-32) : detail, commenter, enregistrerIntervention, agir.
// PG-06 (actions, DF-33) : formulaireAction, agir ; charge des techniciens
// par la sélection de Q11 (selections.js).

import {
  StatutTicket, Priorite, Impact, Urgence, TypeTicket, EtatSla, MotifAttente, MotifAnnulation,
  TypeIntervention, ActionHistorique, Role, estCode,
} from '../../domaine/enumerations.js';
import { etatResolution, etatPriseEnCharge, tempsRestant, comparerInstants, dureeMinutes, appliquerPolitique, estHorsDelai } from '../../domaine/sla.js';
import { appliquerAction, evaluerActions, ACTIONS, limiteValidation } from '../../domaine/cycle-de-vie.js';
import { peut, voitTicket } from '../../domaine/permissions.js';
import { longueurSaisie, validerTicket } from '../../domaine/validation.js';
import { formaterDateHeure, formaterHeure, formaterDuree, libelleTempsRestant } from '../../noyau/format.js';
import { LIBELLES_VUES, VUE_PAR_DEFAUT } from '../../noyau/adresse.js';
import { magasin as magasinParDefaut } from '../donnees/magasin.js';
import { contexteDomaine, enregistrerResultat } from '../donnees/jeu-demonstration.js';
import { serveur as serveurParDefaut } from '../serveur.js';
import { horloge as horlogeParDefaut } from '../horloge.js';
import { changements as changementsParDefaut } from '../changements.js';
import { chargesTechniciens, vuePersonne, nomComplet } from './selections.js';

/** Lignes par page des listes (EF-TIC-03, 9.1). */
export const LIGNES_PAR_PAGE = 20;
/** Longueur maximale du texte recherché (PG-03). */
export const LONGUEUR_RECHERCHE = 100;

/* ---------- Erreurs ---------- */

/**
 * Refus rendu par un service : même forme que les refus du domaine.
 * @param {string} code
 * @param {string|null} regle
 * @param {string} message
 * @param {Record<string, string>} [champs]
 */
export function refus(code, regle, message, champs) {
  return { code, regle, message, ...(champs ? { champs } : {}) };
}

/** Ticket inexistant ou hors périmètre : une seule réponse (RG-TIC-07, TF-06). */
export const INTROUVABLE = Object.freeze(refus('INTROUVABLE', 'RG-TIC-07', 'Ce ticket est introuvable.'));

/**
 * Compte connecté, relu dans les données : un compte désactivé ou supprimé
 * entre-temps ne fait plus rien (RG-REF-04).
 * @param {object} donnees
 * @param {{ id: number }} utilisateur
 * @returns {object}
 */
export function compteConnecte(donnees, utilisateur) {
  const u = donnees.utilisateurs.find((x) => x.id === utilisateur?.id);
  if (!u || !u.actif) throw refus('NON_AUTHENTIFIE', 'RG-REF-04', 'Votre session n’est plus valide. Reconnectez-vous.');
  return u;
}

/* ---------- Objets de vue ---------- */

const texteDate = (iso) => (iso ? formaterDateHeure(iso) : null);

/* ---------- Début d'une intervention : champ datetime-local, heure de Tunis (DF-32 B6) ---------- */

// Le champ « Début » se saisit à la minute, en heure de Tunis (ENF-ERG-07) ;
// le service le convertit en instant UTC (RG-TRA-05), comme le fera la
// servlet en lisant le paramètre de la requête.
const FORMAT_SAISIE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const partiesTunis = (ms) => Object.fromEntries(FORMAT_SAISIE.formatToParts(ms).map(({ type, value }) => [type, value]));
const MOTIF_SAISIE = /^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2})$/;

/**
 * Instant UTC -> valeur d'un champ datetime-local, heure de Tunis : « 2026-12-08T10:05 ».
 * @param {string} iso
 * @returns {string}
 */
export function versSaisieLocale(iso) {
  const p = partiesTunis(Date.parse(iso));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/**
 * Valeur d'un champ datetime-local (heure de Tunis) -> instant ISO 8601 UTC ;
 * null si la valeur est illisible ou n'existe pas (31 février, 25 h).
 * @param {string} texte « AAAA-MM-JJThh:mm »
 * @returns {string|null}
 */
export function depuisSaisieLocale(texte) {
  const m = MOTIF_SAISIE.exec(String(texte ?? ''));
  if (!m) return null;
  const naif = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  if (!Number.isFinite(naif)) return null;
  const p = partiesTunis(naif);
  const decalage = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute)) - naif;
  const iso = new Date(naif - decalage).toISOString();
  return versSaisieLocale(iso) === texte ? iso : null;
}
/** Personne affichée (selections.js) : réexportée pour les autres services. */
export { vuePersonne };

/** Engagement : échéance, état, temps restant ou retard (RG-ECH-01 à 04). */
function engagement(echeance, etat, minutes, date) {
  return {
    echeance,
    echeanceTexte: texteDate(echeance),
    etat,
    etatLibelle: EtatSla[etat],
    tempsRestantMin: minutes,
    tempsRestantTexte: minutes === null ? null : libelleTempsRestant(minutes),
    date: date ?? null,
    dateTexte: texteDate(date),
  };
}

/**
 * Ligne de liste d'un ticket (EF-TIC-03, PG-03) : états SLA calculés à
 * l'instant donné, jamais stockés (RG-ECH-01).
 * @param {object} donnees
 * @param {object} ticket
 * @param {string} maintenant
 * @returns {object}
 */
export function vueTicket(donnees, ticket, maintenant) {
  const categorie = donnees.categories.find((c) => c.id === ticket.categorieId);
  const equipe = donnees.equipes.find((e) => e.id === ticket.equipeId);
  const etatP = etatPriseEnCharge(ticket, maintenant);
  const etatR = etatResolution(ticket, maintenant);
  const resteP = ['DANS_LES_DELAIS', 'DEPASSE'].includes(etatP) ? tempsRestant(ticket.echeancePriseEnCharge, maintenant) : null;
  let resteR = null;
  if (['DANS_LES_DELAIS', 'A_RISQUE', 'DEPASSE'].includes(etatR)) resteR = tempsRestant(ticket.echeanceResolution, maintenant);
  // Suspendu : le temps restant est figé au début de la suspension (RG-SLA-06).
  if (etatR === 'SUSPENDU') resteR = tempsRestant(ticket.echeanceResolution, ticket.debutSuspension);
  return {
    id: ticket.id,
    reference: ticket.reference,
    titre: ticket.titre,
    version: ticket.version,
    type: categorie.type,
    typeLibelle: TypeTicket[categorie.type],
    categorie: { id: categorie.id, nom: categorie.nom },
    impact: ticket.impact,
    impactLibelle: Impact[ticket.impact],
    urgence: ticket.urgence,
    urgenceLibelle: Urgence[ticket.urgence],
    priorite: ticket.priorite,
    prioriteLibelle: Priorite[ticket.priorite],
    statut: ticket.statut,
    statutLibelle: StatutTicket[ticket.statut],
    demandeur: vuePersonne(donnees, ticket.demandeurId),
    equipe: { id: equipe.id, nom: equipe.nom },
    technicien: vuePersonne(donnees, ticket.technicienId),
    dateCreation: ticket.dateCreation,
    dateCreationTexte: texteDate(ticket.dateCreation),
    priseEnCharge: engagement(ticket.echeancePriseEnCharge, etatP, resteP, ticket.datePriseEnCharge),
    resolution: { ...engagement(ticket.echeanceResolution, etatR, resteR, ticket.dateResolution), dateAlerte: ticket.dateAlerteResolution, dateAlerteTexte: texteDate(ticket.dateAlerteResolution) },
    escalade: ticket.escalade,
    dateEscalade: ticket.dateEscalade,
    dateEscaladeTexte: texteDate(ticket.dateEscalade),
    motifEscalade: ticket.motifEscalade,
    nbReouvertures: ticket.nbReouvertures,
  };
}

/** Fiche complète (PG-05) : la ligne, plus description, suspensions, solution, clôture. */
function vueFiche(donnees, ticket, maintenant) {
  const limite = ticket.statut === 'RESOLU' ? limiteValidation(ticket, { parametres: donnees.parametres }) : null;
  return {
    ...vueTicket(donnees, ticket, maintenant),
    description: ticket.description,
    suspensionCumuleeMin: ticket.suspensionCumuleeMin,
    suspensionCumuleeTexte: formaterDuree(ticket.suspensionCumuleeMin),
    debutSuspension: ticket.debutSuspension,
    debutSuspensionTexte: texteDate(ticket.debutSuspension),
    motifAttente: ticket.motifAttente,
    motifAttenteLibelle: ticket.motifAttente ? MotifAttente[ticket.motifAttente] : null,
    dureePriseEnChargeMin: ticket.dureePriseEnChargeMin,
    dureeResolutionMin: ticket.dureeResolutionMin,
    solution: ticket.solution,
    motifDepassement: ticket.motifDepassement,
    limiteValidation: limite,
    limiteValidationTexte: texteDate(limite),
    dateCloture: ticket.dateCloture,
    dateClotureTexte: texteDate(ticket.dateCloture),
    motifAnnulation: ticket.motifAnnulation,
    motifAnnulationLibelle: ticket.motifAnnulation ? MotifAnnulation[ticket.motifAnnulation] : null,
    noteSatisfaction: ticket.noteSatisfaction,
  };
}

const parIdCroissant = (a, b) => a.id - b.id;

/* ---------- Fiche du ticket (PG-05, décision DF-32) ---------- */

/** Actions de PG-06 lancées sans champ depuis la fiche, en POST direct (DF-32 B8). */
export const ACTIONS_SANS_CHAMP = Object.freeze(['sAttribuer', 'prendreEnCharge']);

/**
 * Actions des fonctions complémentaires (DF-06) : requalifier (EF-QUA-04),
 * transférer, escalader, lever l'escalade (EF-ESC-01 à 03), retirer et
 * annuler (EF-TRT-08). Leur bouton porte data-complementaire (DF-32 B8).
 */
export const ACTIONS_COMPLEMENTAIRES = Object.freeze(['requalifier', 'transferer', 'escalader', 'leverEscalade', 'annuler']);

/**
 * Actions affichées sur la fiche (RG-STA-06, ENF-ERG-06) : exactement les
 * actions de PG-06 que evaluerActions déclare permises, dans l'ordre de
 * ACTIONS, avec leur libellé selon la transition (« Reprendre », « Retirer »).
 * @param {object[]} actions résultat de evaluerActions
 * @returns {{ action: string, libelle: string, transition: string|null, sansChamp: boolean, complementaire: boolean }[]}
 */
export function presenterActions(actions) {
  return actions
    .filter((a) => a.permise && ACTIONS[a.action]?.pg06)
    .map((a) => ({
      action: a.action,
      libelle: a.libelle,
      transition: a.transition,
      sansChamp: ACTIONS_SANS_CHAMP.includes(a.action),
      complementaire: ACTIONS_COMPLEMENTAIRES.includes(a.action),
    }));
}

/* ---------- Page d'action (PG-06, décision DF-33) ---------- */

/** Action inconnue à l'adresse de PG-06 : traitée comme un ticket introuvable (DF-33 B1). */
export const ACTION_INCONNUE = Object.freeze(refus('ACTION_INCONNUE', 'RG-STA-01', 'Cette action est introuvable.'));

/** Action non permise par le statut, le rôle ou le lien : page d'accès refusé (PG-06, DF-33 B1). */
export const CODE_ACTION_NON_PERMISE = 'ACTION_NON_PERMISE';

/** Raison affichée quand « Résoudre » est impossible faute d'intervention (RG-INT-05, TF-13). */
export const RAISON_SANS_INTERVENTION = 'Ce ticket ne peut pas être résolu : aucune intervention n’est enregistrée. Ajoutez d’abord une intervention depuis la fiche.';

/**
 * Conséquence de l'action en une phrase (DF-33 B2), selon la transition et le
 * ticket. Le transfert d'équipe par l'affectation est ajouté par la page au
 * choix du technicien (RG-AFF-02), avec texteTransfertAffectation.
 * @param {string} code
 * @param {string|null} transition
 * @param {{ statut: string, technicien: { nomComplet: string }|null, nbReouvertures: number }} t vue du ticket
 * @param {{ delaiValidationJours: number }} parametres
 * @returns {string}
 */
export function texteConsequence(code, transition, t, { delaiValidationJours = 7 } = {}) {
  switch (code) {
    case 'affecter':
      return transition === 'T5'
        ? 'Le ticket passera Affecté chez le technicien choisi, qui le recevra dans « Mes tickets ».'
        : 'Le ticket passera Affecté : le technicien choisi le recevra dans « Mes tickets ».';
    case 'sAttribuer':
      return 'Le ticket passera En cours et vous en deviendrez le technicien : la prise en charge sera constatée maintenant.';
    case 'prendreEnCharge':
      if (transition === 'T4') return 'Le ticket passera En cours : la prise en charge sera constatée maintenant.';
      if (transition === 'T7') return 'Le ticket reprendra En cours : l’échéance de résolution reculera de la durée de l’attente.';
      return 'Le ticket reprendra En cours chez le même technicien.';
    case 'mettreEnAttente':
      return 'Le ticket passera En attente : l’échéance de résolution s’arrêtera jusqu’à la reprise.';
    case 'resoudre':
      return `Le ticket passera Résolu : la solution sera publiée dans le fil et le demandeur aura ${delaiValidationJours} jours pour confirmer ou contester.`;
    case 'confirmer':
      return 'Le ticket passera Clos : il n’acceptera plus ni action ni commentaire.';
    case 'contester': {
      const qui = t.technicien ? ` chez ${t.technicien.nomComplet}` : '';
      const escalade = (t.nbReouvertures ?? 0) >= 1 ? ' C’est sa deuxième réouverture : il sera escaladé au responsable.' : '';
      return `Le ticket sera rouvert${qui} et votre motif publié dans le fil.${escalade}`;
    }
    case 'annuler':
      return transition === 'T14'
        ? 'Le ticket passera Annulé : ce retrait est définitif, le ticket n’acceptera plus ni action ni commentaire.'
        : 'Le ticket passera Annulé : cette annulation est définitive, le ticket n’acceptera plus ni action ni commentaire.';
    case 'requalifier':
      return t.statut === 'NOUVEAU'
        ? 'La priorité et les échéances seront recalculées depuis la création ; une nouvelle catégorie fera rejoindre au ticket la file de son équipe.'
        : 'La priorité et les échéances seront recalculées depuis la création ; le statut et l’équipe ne changent pas.';
    case 'transferer':
      return 'Le ticket retournera Nouveau dans la file de l’équipe choisie, sans technicien ; ses échéances ne changent pas.';
    case 'escalader':
      return 'Le ticket sera marqué escaladé et signalé au responsable ; son statut ne change pas.';
    case 'leverEscalade':
      return 'La marque d’escalade sera retirée ; votre décision sera consignée dans l’historique.';
    case 'cloturerOffice':
      return 'Le ticket passera Clos : le délai de validation est échu ; cette clôture est définitive.';
    default:
      return '';
  }
}

/** Complément de la conséquence quand le technicien choisi est d'une autre équipe (RG-AFF-02, CU-03 A2). */
export const texteTransfertAffectation = (equipe) => `Ce technicien appartient à l’équipe ${equipe} : le ticket sera transféré à cette équipe.`;

const entierOuNull = (valeur) => (valeur === undefined || valeur === null || String(valeur).trim() === '' ? null : Number(valeur));

/**
 * Saisie de PG-06 telle que la recevrait la servlet (DF-33 C) : identifiants
 * et note convertis en nombres, champ vide de la requalification = valeur
 * actuelle ; le reste est transmis tel quel au domaine, qui le contrôle.
 * @param {string} code
 * @param {object} saisie
 * @returns {object}
 */
export function saisieAction(code, saisie = {}) {
  const d = { ...saisie };
  if ('versionAttendue' in d) d.versionAttendue = entierOuNull(d.versionAttendue);
  if (code === 'affecter') d.technicienId = entierOuNull(d.technicienId);
  if (code === 'transferer') d.equipeId = entierOuNull(d.equipeId);
  if (code === 'confirmer') d.noteSatisfaction = entierOuNull(d.noteSatisfaction);
  if (code === 'requalifier') {
    const categorieId = entierOuNull(d.categorieId);
    if (categorieId === null) delete d.categorieId;
    else d.categorieId = categorieId;
    for (const champ of ['impact', 'urgence']) if (d[champ] === '' || d[champ] === null) delete d[champ];
  }
  return d;
}

/**
 * Constat d'un engagement (EF-SLA-04, DF-32 B3). La valeur est l'instant du
 * constat (datePriseEnCharge ou dateResolution), pas une durée. Refonte R10 :
 * « Respecté, 09:12 » se lisait comme une heure ou comme une durée ; il devient
 * « Respecté, pris en charge le 11/12/2026 09:12 » (date-heure de Tunis au
 * format jj/mm/aaaa hh:mm, ENF-ERG-07).
 * @param {string} etatLibelle « Respecté » ou « Non respecté »
 * @param {string} date instant ISO 8601 UTC du constat
 * @param {string} evenement « pris en charge » ou « résolu »
 */
export const texteConstat = (etatLibelle, date, evenement) => `${etatLibelle}, ${evenement} le ${formaterDateHeure(date)}`;

/** Événement constaté par chaque engagement (refonte R10). */
export const EVENEMENTS_CONSTAT = Object.freeze({ priseEnCharge: 'pris en charge', resolution: 'résolu' });

/** Libellé en mots courants d'une réponse de PG-04 (DF-32 B4). */
const reponseEnMots = (question, code) => REPONSES_QUALIFICATION[question].find((r) => r.code === code)?.texte ?? null;

/**
 * Engagements de la fiche (EF-SLA-02, RG-ECH-04, DF-32 B3) : jauge de chaque
 * engagement — prise en charge sans repère d'alerte (RG-SLA-05 n'en fixe que
 * pour la résolution) —, constat une fois établi (EF-SLA-04), et réponses de
 * la qualification en mots courants (B4).
 */
function engagementsDeFiche(donnees, ticket, fiche, maintenant) {
  const chrono = donnees.historique
    .filter((h) => h.ticketId === ticket.id)
    .sort((a, b) => comparerInstants(a.dateAction, b.dateAction) || a.id - b.id);
  const delaiP = ticket.delaiPriseEnChargeMin;
  let consommeP = 0;
  if (delaiP && ticket.datePriseEnCharge) consommeP = ticket.dureePriseEnChargeMin / delaiP;
  else if (delaiP && fiche.priseEnCharge.tempsRestantMin !== null) consommeP = (delaiP - fiche.priseEnCharge.tempsRestantMin) / delaiP;
  const constate = (e) => ['RESPECTE', 'NON_RESPECTE'].includes(e.etat) && e.date;
  return {
    ...fiche,
    impactTexte: reponseEnMots('impact', ticket.impact),
    urgenceTexte: reponseEnMots('urgence', ticket.urgence),
    priseEnCharge: {
      ...fiche.priseEnCharge,
      constatTexte: constate(fiche.priseEnCharge) ? texteConstat(fiche.priseEnCharge.etatLibelle, fiche.priseEnCharge.date, EVENEMENTS_CONSTAT.priseEnCharge) : null,
      jauge: { consomme: consommeP, seuil: null, segmentsSuspendus: [] },
    },
    resolution: {
      ...fiche.resolution,
      constatTexte: constate(fiche.resolution) ? texteConstat(fiche.resolution.etatLibelle, fiche.resolution.date, EVENEMENTS_CONSTAT.resolution) : null,
      jauge: jaugeResolution(ticket, fiche, chrono, maintenant),
    },
  };
}

/* ---------- Recherche (Q03, Q04, Q05, Q16) ---------- */

/** Statuts de « Mes tickets » quand l'adresse n'en donne aucun : tous sauf les finals (DF-28, B2). */
const STATUTS_MES_TICKETS = Object.freeze(Object.keys(StatutTicket).filter((s) => !['CLOS', 'ANNULE'].includes(s)));

/**
 * Vues de PG-03 (paramètre « vue », DF-24) : requête du 7.6, rôles admis
 * (null = tous, 9.1), périmètre propre à la vue, statuts quand l'adresse n'en
 * donne aucun (null = tous, DF-28 B2), filtres propres (DF-28 B5) et tri.
 */
const VUES = Object.freeze({
  'mes-demandes': { requete: 'Q03', roles: null, filtre: (t, u) => t.demandeurId === u.id, statutsParDefaut: null, personne: 'technicien' },
  'mes-tickets': { requete: 'Q05', roles: ['TECHNICIEN'], filtre: (t, u) => t.technicienId === u.id, statutsParDefaut: STATUTS_MES_TICKETS, personne: 'demandeur' },
  // Q04 : le statut Nouveau fait partie de la requête ; ni statut ni état SLA à filtrer (B2, B5).
  'file-equipe': { requete: 'Q04', roles: ['TECHNICIEN'], filtre: (t, u) => t.statut === 'NOUVEAU' && t.equipeId === u.equipeId, statutsParDefaut: null, personne: 'demandeur', sansStatut: true },
  tous: { requete: 'Q16', roles: ['RESPONSABLE'], filtre: () => true, statutsParDefaut: null, personne: 'technicien', avecEquipeEtTechnicien: true },
});

const parEcheance = (champ) => (a, b) => comparerInstants(a[champ], b[champ]) || a.reference.localeCompare(b.reference);
const plusRecentDAbord = (a, b) => comparerInstants(b.dateCreation, a.dateCreation) || b.reference.localeCompare(a.reference);

/** Tri de chaque vue : RG-AFF-08 pour la file et les tickets d'un technicien. */
const TRIS = Object.freeze({
  'file-equipe': parEcheance('echeancePriseEnCharge'), // RG-AFF-08
  'mes-tickets': parEcheance('echeanceResolution'), // RG-AFF-08
  // Décision DF-22 : RG-AFF-08 ne fixe pas le tri de « Mes demandes » ni de
  // « Tous les tickets ». Retenu : les plus récents d'abord.
  'mes-demandes': plusRecentDAbord,
  tous: plusRecentDAbord,
});

/** Texte sans casse ni accents, pour la recherche par mot du titre (Q16). */
const replier = (texte) => String(texte).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('fr');

/** Message du texte recherché trop long (PG-03, DF-28 B5). */
export const MESSAGE_TEXTE_TROP_LONG = `Le texte recherché compte ${LONGUEUR_RECHERCHE} caractères au plus.`;

/**
 * Filtres de PG-03, d'après les paramètres GET lus par filtresDeListe
 * (noyau/adresse.js) : une valeur inconnue est ignorée (PG-03) ; vue absente
 * ou inconnue -> mes-demandes (DF-28, B1) ; équipe et technicien dans la
 * vue « tous » seulement, ni statut ni état SLA dans la file (B5) ; texte de
 * plus de 100 caractères non appliqué, avec son message (B5).
 * @returns {{ appliques: object, texteSaisi: string, erreurs: Record<string, string> }}
 */
function normaliserFiltres(donnees, filtres) {
  const liste = (valeurs, enumeration) => Object.keys(enumeration).filter((code) => [].concat(valeurs ?? []).includes(code));
  const id = (valeur, table) => (valeur !== null && valeur !== undefined && table.some((x) => String(x.id) === String(valeur)) ? Number(valeur) : null);
  const vue = Object.hasOwn(VUES, filtres.vue) ? filtres.vue : VUE_PAR_DEFAUT;
  const def = VUES[vue];
  const texteSaisi = String(filtres.texte ?? '').trim();
  const erreurs = {};
  let texte = texteSaisi;
  if (longueurSaisie(texteSaisi) > LONGUEUR_RECHERCHE) {
    erreurs.texte = MESSAGE_TEXTE_TROP_LONG;
    texte = '';
  }
  const techniciens = donnees.utilisateurs.filter((x) => x.role === 'TECHNICIEN');
  return {
    appliques: {
      vue,
      statuts: def.sansStatut ? [] : liste(filtres.statuts, StatutTicket),
      priorites: liste(filtres.priorites, Priorite),
      etatSla: !def.sansStatut && estCode(EtatSla, filtres.etatSla) ? filtres.etatSla : null,
      texte: texte === '' ? null : texte,
      categorie: id(filtres.categorie, donnees.categories),
      equipe: def.avecEquipeEtTechnicien ? id(filtres.equipe, donnees.equipes) : null,
      technicien: def.avecEquipeEtTechnicien ? id(filtres.technicien, techniciens) : null,
      // Filtre rapide « Escaladés » (DF-30) : sans objet dans la file (tickets Nouveau).
      escalade: !def.sansStatut && filtres.escalade === true,
    },
    texteSaisi,
    erreurs,
  };
}

/**
 * Sélection d'une liste de PG-03 (Q03, Q04, Q05, Q16), triée, sans pagination :
 * même fonction pour la liste et pour chaque compteur qui l'ouvre (accueil,
 * DF-26, E8). Vue refusée au rôle : ACCES_REFUSE (DF-28, B1), comme la servlet.
 * @param {object} donnees
 * @param {object} u compte connecté (ligne du magasin)
 * @param {object} filtres paramètres lus par filtresDeListe (vue, statuts, priorites,
 *   etatSla, texte, categorie, equipe, technicien)
 * @param {string} maintenant instant de l'horloge (états SLA, RG-ECH-01)
 * @returns {{ filtres: object, requete: string, tickets: object[], texteSaisi: string,
 *   erreurs: Record<string, string> }} tickets du magasin ; filtres = filtres appliqués
 */
export function selectionnerTickets(donnees, u, filtres, maintenant) {
  const { appliques: f, texteSaisi, erreurs } = normaliserFiltres(donnees, filtres ?? {});
  const vue = VUES[f.vue];
  if (vue.roles && !vue.roles.includes(u.role)) throw refus('ACCES_REFUSE', '2.4', 'Cette liste n’est pas accessible à votre rôle.');
  const statuts = f.statuts.length > 0 ? f.statuts : vue.statutsParDefaut;
  const motif = f.texte === null ? '' : replier(f.texte);
  const tickets = donnees.tickets
    .filter((t) => voitTicket(u, t) && vue.filtre(t, u))
    .filter((t) => statuts === null || statuts.includes(t.statut))
    .filter((t) => f.priorites.length === 0 || f.priorites.includes(t.priorite))
    .filter((t) => f.categorie === null || t.categorieId === f.categorie)
    .filter((t) => f.equipe === null || t.equipeId === f.equipe)
    .filter((t) => f.technicien === null || t.technicienId === f.technicien)
    .filter((t) => !f.escalade || t.escalade === true) // DF-30
    // etatSla : engagement de résolution (DF-26) ; A_RISQUE et DEPASSE
    // sont exactement les files de RG-ECH-05 (actifs non suspendus).
    .filter((t) => f.etatSla === null || etatResolution(t, maintenant) === f.etatSla)
    .filter((t) => motif === '' || replier(t.reference).includes(motif) || replier(t.titre).includes(motif))
    .sort(TRIS[f.vue]);
  return { filtres: f, requete: vue.requete, tickets, texteSaisi, erreurs };
}

/* ---------- Lignes de la liste (PG-03) ---------- */

/**
 * Périodes de suspension de l'horloge de résolution, relues dans l'historique
 * (RG-SLA-06) : mise en attente jusqu'à la sortie d'En attente, et, pour une
 * réouverture, de la résolution à la réouverture (RG-CLO-05). Chacune est
 * placée en parts du délai : début = temps net écoulé à son début, longueur =
 * sa durée (même convention que la jauge du styleguide).
 * @returns {[number, number][]}
 */
function segmentsSuspension(ticket, historique, maintenant) {
  const delai = ticket.delaiResolutionMin;
  if (!delai) return [];
  const segments = [];
  let suspenduAvant = 0;
  let debut = null;
  const fermer = (fin) => {
    const duree = Math.max(0, dureeMinutes(debut, fin));
    const net = dureeMinutes(ticket.dateCreation, debut) - suspenduAvant;
    if (duree > 0) segments.push([net / delai, (net + duree) / delai]);
    suspenduAvant += duree;
    debut = null;
  };
  for (const h of historique) {
    const entre = ['EN_ATTENTE', 'RESOLU'].includes(h.statutApres) && h.statutAvant !== h.statutApres;
    const sort = ['EN_ATTENTE', 'RESOLU'].includes(h.statutAvant) && h.statutAvant !== h.statutApres;
    if (sort && debut !== null) {
      if (['CLOS', 'ANNULE'].includes(h.statutApres)) debut = null; // horloge arrêtée : rien à dessiner après
      else fermer(h.dateAction);
    }
    if (entre) debut = h.dateAction;
  }
  if (debut !== null && ticket.statut === 'EN_ATTENTE') fermer(maintenant);
  return segments;
}

/**
 * Jauge de l'engagement de résolution (DF-28, B3) : part du délai consommée,
 * nette des suspensions (RG-SLA-07) — à la résolution pour un ticket résolu
 * ou clos (durée nette, EF-SLA-04) —, seuil d'alerte (RG-SLA-05) et périodes
 * suspendues.
 */
function jaugeResolution(ticket, ligne, historique, maintenant) {
  const delai = ticket.delaiResolutionMin;
  const reste = ligne.resolution.tempsRestantMin;
  let consomme = 0;
  if (delai && ['RESOLU', 'CLOS'].includes(ticket.statut) && ticket.dureeResolutionMin !== null) consomme = ticket.dureeResolutionMin / delai;
  else if (delai && reste !== null) consomme = (delai - reste) / delai;
  const avance = dureeMinutes(ticket.dateAlerteResolution, ticket.echeanceResolution);
  return {
    consomme,
    seuil: delai ? 1 - avance / delai : 0.8,
    segmentsSuspendus: segmentsSuspension(ticket, historique, maintenant),
  };
}

/**
 * Ligne de PG-03 (DF-28, B3, B4, B8) : la ligne de vueTicket, plus la jauge
 * de résolution ; la prise en charge attendue tant qu'elle n'est pas
 * constatée (Nouveau, Affecté) ; la personne de la vue ; l'action
 * « M'attribuer » évaluée par le domaine, dans la file seulement (RG-STA-06).
 */
function ligneDeListe(donnees, ticket, maintenant, u, vue, historique) {
  const ligne = vueTicket(donnees, ticket, maintenant);
  const attendue = ['NOUVEAU', 'AFFECTE'].includes(ticket.statut) && !ticket.datePriseEnCharge;
  const technicien = VUES[vue].personne === 'technicien';
  const evaluees = evaluerActions(ticket, u, contexteDomaine(donnees, maintenant));
  let actions = {};
  if (vue === 'file-equipe') {
    const sAttribuer = evaluees.find((a) => a.action === 'sAttribuer');
    actions = { sAttribuer: sAttribuer.permise };
  }
  return {
    ...ligne,
    jauge: jaugeResolution(ticket, ligne, historique, maintenant),
    priseEnChargeAttendue: attendue
      ? { texte: `Prise en charge avant ${ligne.priseEnCharge.echeanceTexte}`, etat: ligne.priseEnCharge.etat, etatLibelle: ligne.priseEnCharge.etatLibelle }
      : null,
    personne: technicien
      ? { role: 'technicien', nom: ligne.technicien ? ligne.technicien.nomComplet : 'Non affecté' }
      : { role: 'demandeur', nom: ligne.demandeur.nomComplet },
    actions,
    // Menu « … » de la ligne (refonte R8) : exactement les actions de la fiche
    // (presenterActions, RG-STA-06, ENF-ERG-06), dans le même ordre.
    actionsLigne: presenterActions(evaluees),
  };
}

/**
 * Onglets de statut de PG-03 (refonte R8, référence « Liste des tickets ») :
 * « Tous », puis un onglet par statut. Chaque onglet est un lien vers la même
 * liste avec ce seul statut (les autres filtres gardés, page 1) ; son nombre
 * est celui des lignes de cette liste, par la même sélection (DF-26). Actif :
 * aucun statut filtré (« Tous ») ou exactement ce statut. Rouvert et Annulé
 * restent dans le filtre Statut. Absents de la file d'équipe (DF-28 B5).
 */
export const STATUTS_ONGLETS = Object.freeze(['NOUVEAU', 'AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'RESOLU', 'CLOS']);

function ongletsStatut(donnees, u, f, maintenant) {
  if (VUES[f.vue].sansStatut) return [];
  return [null, ...STATUTS_ONGLETS].map((code) => {
    const filtres = { ...f, statuts: code ? [code] : [], page: null };
    return {
      code,
      libelle: code ? StatutTicket[code] : null,
      nombre: selectionnerTickets(donnees, u, filtres, maintenant).tickets.length,
      actif: code ? f.statuts.length === 1 && f.statuts[0] === code : f.statuts.length === 0,
      filtres,
    };
  });
}

const parNom = (a, b) => a.nom.localeCompare(b.nom, 'fr');

/** Codes et libellés d'une énumération, dans son ordre (DF-13). */
const options = (enumeration) => Object.entries(enumeration).map(([code, libelle]) => ({ code, libelle }));

/**
 * Choix proposés par les filtres, selon la vue (DF-28, B5) : statuts et
 * états SLA (sauf dans la file), priorités, catégories ; équipes et
 * techniciens dans la vue « tous » seulement.
 */
function choixDeVue(donnees, vue) {
  const { avecEquipeEtTechnicien: avec, sansStatut } = VUES[vue];
  return {
    statuts: sansStatut ? [] : options(StatutTicket),
    priorites: options(Priorite),
    etatsSla: sansStatut ? [] : options(EtatSla),
    categories: donnees.categories.map((c) => ({ id: c.id, nom: c.nom })).sort(parNom),
    equipes: avec ? donnees.equipes.map((e) => ({ id: e.id, nom: e.nom })).sort(parNom) : [],
    techniciens: avec
      ? donnees.utilisateurs.filter((x) => x.role === 'TECHNICIEN').map((x) => ({ id: x.id, nom: nomComplet(x) })).sort(parNom)
      : [],
  };
}

const nombreDeTickets = (n) => `${new Intl.NumberFormat('fr-FR').format(n)} ${n > 1 ? 'tickets' : 'ticket'}`;

/**
 * Filtres appliqués, en toutes lettres (DF-28, B7), y compris ceux dont le
 * contrôle est masqué : « état SLA : À risque ». Les statuts par défaut de
 * la vue (B2) ne sont pas des filtres : ils ne sont pas cités.
 * @returns {string[]}
 */
function filtresEnLettres(donnees, f) {
  const morceaux = [];
  const nom = (table, id) => table.find((x) => x.id === id);
  if (f.statuts.length > 0) morceaux.push(`statut : ${f.statuts.map((s) => StatutTicket[s]).join(', ')}`);
  if (f.priorites.length > 0) morceaux.push(`priorité : ${f.priorites.map((p) => Priorite[p]).join(', ')}`);
  if (f.etatSla !== null) morceaux.push(`état SLA : ${EtatSla[f.etatSla]}`);
  if (f.texte !== null) morceaux.push(`texte : « ${f.texte} »`);
  if (f.categorie !== null) morceaux.push(`catégorie : ${nom(donnees.categories, f.categorie).nom}`);
  if (f.equipe !== null) morceaux.push(`équipe : ${nom(donnees.equipes, f.equipe).nom}`);
  if (f.technicien !== null) morceaux.push(`technicien : ${nomComplet(nom(donnees.utilisateurs, f.technicien))}`);
  if (f.escalade) morceaux.push('escaladés seulement'); // DF-30
  return morceaux;
}

/**
 * Filtres rapides de PG-03 (décision DF-30) : chacun ajoute un filtre à ceux
 * de l'adresse, sans toucher aux autres ; actif, son lien le retire. Absents
 * de la file d'équipe, où ni l'état SLA ni l'escalade ne filtrent (DF-28 B5).
 */
const FILTRES_RAPIDES = Object.freeze([
  { cle: 'a-risque', actif: (f) => f.etatSla === 'A_RISQUE', avec: { etatSla: 'A_RISQUE' }, sans: { etatSla: null } },
  { cle: 'depasses', actif: (f) => f.etatSla === 'DEPASSE', avec: { etatSla: 'DEPASSE' }, sans: { etatSla: null } },
  { cle: 'escalades', actif: (f) => f.escalade, avec: { escalade: true }, sans: { escalade: false } },
]);

/**
 * Filtres rapides d'une liste : pour chacun, s'il est actif et les filtres
 * de son lien (page 1). L'adresse est écrite par la page avec adresseDeListe.
 * @returns {{ cle: string, actif: boolean, filtres: object }[]}
 */
function filtresRapides(f) {
  if (VUES[f.vue].sansStatut) return [];
  return FILTRES_RAPIDES.map((r) => {
    const actif = r.actif(f);
    return { cle: r.cle, actif, filtres: { ...f, ...(actif ? r.sans : r.avec), page: null } };
  });
}

/* ---------- Déclaration (PG-04, décision DF-31) ---------- */

/** Espace fine insécable des nombres, comme les compteurs de saisie (« 4 000 »). */
const FINE = '\u202f';

/**
 * Messages de PG-04, un par champ fautif (DF-31 B5, ENF-ERG-03). Le domaine
 * contrôle (RG-TIC-02) ; le service rend ces textes, près de chaque champ.
 */
export const MESSAGES_DECLARATION = Object.freeze({
  titre: 'Le titre compte 5 à 120 caractères.',
  description: `La description compte 20 à 4${FINE}000 caractères.`,
  categorieId: 'Choisissez une catégorie.',
  impact: 'Choisissez une réponse.',
  urgence: 'Choisissez une réponse.',
  demandeurId: 'Choisissez un collaborateur actif.',
});

/** Catégorie désactivée entre l'affichage et l'envoi (CU-02 A2, RG-REF-05). */
export const MESSAGE_CATEGORIE_INDISPONIBLE = 'Catégorie indisponible.';

/** Message d'ensemble du refus d'une saisie de PG-04 (titre du résumé des erreurs). */
export const MESSAGE_DECLARATION_REFUSEE = 'Le ticket n’est pas enregistré. Corrigez les champs signalés :';

/**
 * Réponses des deux questions (PG-04, EF-QUA-03) : textes exacts du tableau
 * des deux questions, dans son ordre ; la valeur enregistrée est le code.
 */
export const REPONSES_QUALIFICATION = Object.freeze({
  impact: Object.freeze([
    Object.freeze({ code: 'FAIBLE', texte: 'Moi seulement' }),
    Object.freeze({ code: 'MOYEN', texte: 'Plusieurs personnes' }),
    Object.freeze({ code: 'ELEVE', texte: 'Tout un service, un site ou une application partagée' }),
  ]),
  urgence: Object.freeze([
    Object.freeze({ code: 'FAIBLE', texte: 'Je peux continuer à travailler' }),
    Object.freeze({ code: 'MOYENNE', texte: 'Je travaille difficilement ou par un autre moyen' }),
    Object.freeze({ code: 'ELEVEE', texte: 'Le travail est arrêté' }),
  ]),
});

/** Intitulés des groupes de la liste des catégories (RG-TYP-02, DF-31 B1). */
export const GROUPES_CATEGORIES = Object.freeze({ INCIDENT: 'Incidents', DEMANDE: 'Demandes' });

const vide = (valeur) => valeur === undefined || valeur === null || String(valeur).trim() === '';

/**
 * Erreurs du domaine traduites en messages de PG-04 (DF-31 B5) : une
 * catégorie choisie mais refusée est une catégorie désactivée entre
 * l'affichage et l'envoi (CU-02 A2).
 * @param {Record<string, string>} champs erreurs par champ (validerTicket, EFFETS.declarer)
 * @param {object} saisie
 * @returns {Record<string, string>}
 */
export function messagesDeclaration(champs, saisie = {}) {
  const messages = {};
  for (const champ of Object.keys(champs ?? {})) {
    if (champ === 'categorieId' && !vide(saisie.categorieId)) messages[champ] = MESSAGE_CATEGORIE_INDISPONIBLE;
    else messages[champ] = MESSAGES_DECLARATION[champ] ?? champs[champ];
  }
  return messages;
}

/**
 * Contrôle de la saisie dans la page (aide à la saisie, DF-31 B5), avec les
 * catégories affichées : mêmes règles et mêmes textes que le service, qui
 * refait tous les contrôles à l'enregistrement.
 * @param {object} saisie
 * @param {{ id: number }[]} categories catégories proposées par formulaireDeclaration
 * @returns {Record<string, string>} vide si la saisie est recevable
 */
export function controlerDeclaration(saisie, categories) {
  const v = validerTicket(saisie, { categories: categories.map((c) => ({ id: c.id, actif: true })) });
  return messagesDeclaration(v.erreurs, saisie);
}

/**
 * Saisie du formulaire ramenée aux types du domaine : identifiants en
 * nombres ; collaborateur vide (« Moi-même ») -> le compte connecté.
 */
function saisieDeclaration(saisie = {}) {
  const nombreOuNul = (valeur) => (vide(valeur) ? null : Number(valeur));
  const d = {
    titre: String(saisie.titre ?? ''),
    description: String(saisie.description ?? ''),
    categorieId: vide(saisie.categorieId) ? null : (Number.isInteger(Number(saisie.categorieId)) ? Number(saisie.categorieId) : String(saisie.categorieId)),
    impact: saisie.impact ?? null,
    urgence: saisie.urgence ?? null,
  };
  const demandeurId = nombreOuNul(saisie.demandeurId);
  if (demandeurId !== null) d.demandeurId = demandeurId;
  return d;
}

/** Message de confirmation de la déclaration (DF-31 B4, CU-02). */
export function texteDeclaration(fiche) {
  return `Ticket ${fiche.reference} enregistré. Priorité ${fiche.prioriteLibelle} ; `
    + `prise en charge avant ${fiche.priseEnCharge.echeanceTexte}, résolution avant ${fiche.resolution.echeanceTexte}.`;
}

/* ---------- Service ---------- */

/**
 * Crée le service des tickets.
 * @param {{ magasin?: object, serveur?: object, horloge?: object }} [dependances]
 */
export function creerServiceTickets({
  magasin = magasinParDefaut,
  serveur = serveurParDefaut,
  horloge = horlogeParDefaut,
  changements = changementsParDefaut,
} = {}) {
  /** Ticket visible par l'utilisateur, ou refus INTROUVABLE (RG-TIC-07). */
  function ticketVisible(donnees, u, reference) {
    const ticket = donnees.tickets.find((t) => t.reference === String(reference ?? '').trim().toUpperCase());
    if (!ticket || !voitTicket(u, ticket)) throw INTROUVABLE;
    return ticket;
  }

  /** Applique une action du domaine en une seule écriture (tout ou rien). */
  function ecrire(utilisateur, reference, code, saisie) {
    const fiche = magasin.modifier((donnees) => {
      const u = compteConnecte(donnees, utilisateur);
      const ticket = reference === null ? null : ticketVisible(donnees, u, reference);
      const maintenant = horloge.maintenant();
      const r = appliquerAction(ticket, code, saisie, u, contexteDomaine(donnees, maintenant));
      if (r.erreur) throw r.erreur;
      enregistrerResultat(donnees, r);
      // Le ticket peut sortir du périmètre de l'auteur (transfert par un technicien,
      // RG-TIC-07) : la page d'action renvoie alors à la liste, pas à la fiche.
      return { ...vueFiche(donnees, r.ticket, maintenant), resteVisible: voitTicket(u, r.ticket) };
    });
    changements.signaler('donnees'); // après l'écriture réussie : l'accueil se recalcule
    return fiche;
  }

  /**
   * Liste paginée de PG-03 (EF-TIC-03 à 05, EF-AFF-02), une requête par vue :
   * - mes-demandes : Q03 — Tickets d'un demandeur, filtrés par statut et priorité (tous les rôles) ;
   * - mes-tickets : Q05 — Tickets affectés à un technicien, triés par échéance de résolution ;
   * - file-equipe : Q04 — File d'une équipe : tickets Nouveau triés par échéance de prise en charge ;
   * - tous : Q16 — Recherche par référence ou mot du titre (responsable).
   * 20 lignes par page (ENF-PER-02), tri RG-AFF-08 et DF-22, périmètre
   * RG-TIC-07, filtres et page selon DF-28 (B1, B2, B5, B6) : page absente,
   * illisible ou inférieure à 1 -> 1 ; au-delà de la dernière -> dernière.
   * Un seul appel au serveur. Vue interdite au rôle : refus ACCES_REFUSE.
   * @param {{ id: number }} utilisateur compte connecté
   * @param {{ vue?: string|null, statuts?: string[], priorites?: string[], etatSla?: string|null,
   *   escalade?: boolean, texte?: string|null, categorie?: number|null, equipe?: number|null, technicien?: number|null,
   *   page?: number|null }} [filtres] paramètres GET lus par filtresDeListe
   * @param {number|string|null} [page] numéro de page ; à défaut, filtres.page
   * @returns {Promise<{ vue: string, libelleVue: string, requete: string, lignes: object[], page: number,
   *   pages: number, total: number, parPage: number, filtresAppliques: object, texteSaisi: string,
   *   erreurs: Record<string, string>, filtresTexte: string[], avecFiltres: boolean, resume: string,
   *   legende: string, entetePersonne: string, choix: { statuts: object[], priorites: object[],
   *   etatsSla: object[], categories: object[], equipes: object[], techniciens: object[] },
   *   filtresRapides: { cle: string, actif: boolean, filtres: object }[],
   *   ongletsStatut: { code: string|null, libelle: string|null, nombre: number, actif: boolean, filtres: object }[],
   *   calculeLe: string, calculeLeTexte: string }>} chaque ligne porte actionsLigne (presenterActions)
   */
  function rechercher(utilisateur, filtres = {}, page = undefined) {
    return serveur.appeler(() => {
      const donnees = magasin.lire();
      const u = compteConnecte(donnees, utilisateur);
      const maintenant = horloge.maintenant();
      const { filtres: f, requete, tickets: retenus, texteSaisi, erreurs } = selectionnerTickets(donnees, u, filtres ?? {}, maintenant);
      const total = retenus.length;
      const pages = Math.max(1, Math.ceil(total / LIGNES_PAR_PAGE));
      const demandee = Number.parseInt(page ?? filtres?.page, 10);
      const numero = Math.min(Math.max(Number.isInteger(demandee) ? demandee : 1, 1), pages);
      const affiches = retenus.slice((numero - 1) * LIGNES_PAR_PAGE, numero * LIGNES_PAR_PAGE);
      // Historique des seuls tickets affichés, dans l'ordre chronologique (segments de la jauge).
      const ids = new Set(affiches.map((t) => t.id));
      const historiques = new Map(affiches.map((t) => [t.id, []]));
      for (const h of donnees.historique) if (ids.has(h.ticketId)) historiques.get(h.ticketId).push(h);
      for (const lignes of historiques.values()) lignes.sort((a, b) => comparerInstants(a.dateAction, b.dateAction) || a.id - b.id);
      const lignes = affiches.map((t) => ligneDeListe(donnees, t, maintenant, u, f.vue, historiques.get(t.id)));
      const filtresTexte = filtresEnLettres(donnees, f);
      const libelleVue = LIBELLES_VUES[f.vue];
      return {
        vue: f.vue,
        libelleVue,
        requete,
        lignes,
        page: numero,
        pages,
        total,
        parPage: LIGNES_PAR_PAGE,
        filtresAppliques: f,
        texteSaisi,
        erreurs,
        filtresTexte,
        avecFiltres: filtresTexte.length > 0,
        resume: [nombreDeTickets(total), ...filtresTexte].join(' ; '),
        legende: [libelleVue, ...filtresTexte].join(' ; '),
        entetePersonne: VUES[f.vue].personne === 'technicien' ? 'Technicien' : 'Demandeur',
        choix: choixDeVue(donnees, f.vue),
        filtresRapides: filtresRapides(f),
        ongletsStatut: ongletsStatut(donnees, u, f, maintenant),
        calculeLe: maintenant,
        calculeLeTexte: formaterHeure(maintenant),
      };
    });
  }

  /**
   * Q02 — Ticket par référence, avec demandeur, catégorie, équipe et technicien ;
   * Q12 — Commentaires avec leur auteur, selon la visibilité ; Q13 — Interventions
   * avec leur technicien ; Q14 — Historique avec son auteur.
   * Fiche PG-05 (EF-TIC-06) : notes internes, interventions et historique
   * selon la matrice 2.4 (RG-COM-02, RG-INT-07, RG-TRA-06), actions évaluées
   * par le domaine (RG-STA-06). Hors périmètre : INTROUVABLE (RG-TIC-07).
   * @param {{ id: number }} utilisateur
   * @param {string} reference TK-AAAA-NNNNNN
   * @returns {Promise<{ ticket: object, commentaires: object[], interventions: object[]|null,
   *   tempsPasseMin: number|null, tempsPasseTexte: string|null, historique: object[]|null, actions: object[] }>}
   */
  function detail(utilisateur, reference) {
    return serveur.appeler(() => {
      const donnees = magasin.lire();
      const u = compteConnecte(donnees, utilisateur);
      const ticket = ticketVisible(donnees, u, reference);
      const maintenant = horloge.maintenant();
      const avecInternes = peut(u, 'NOTE_INTERNE', ticket); // paramètre :avecInternes de Q12
      const support = peut(u, 'LIRE_INTERVENTIONS_HISTORIQUE', ticket);

      const commentaires = donnees.commentaires
        .filter((c) => c.ticketId === ticket.id && (avecInternes || !c.interne))
        .sort((a, b) => comparerInstants(a.dateCreation, b.dateCreation) || parIdCroissant(a, b))
        .map((c) => ({
          id: c.id,
          auteur: vuePersonne(donnees, c.auteurId),
          contenu: c.contenu,
          interne: c.interne,
          dateCreation: c.dateCreation,
          dateCreationTexte: texteDate(c.dateCreation),
        }));

      let interventions = null;
      let tempsPasseMin = null;
      let historique = null;
      if (support) {
        const propres = donnees.interventions.filter((i) => i.ticketId === ticket.id);
        interventions = propres
          .sort((a, b) => comparerInstants(a.dateDebut, b.dateDebut) || parIdCroissant(a, b))
          .map((i) => ({
            id: i.id,
            technicien: vuePersonne(donnees, i.technicienId),
            type: i.type,
            typeLibelle: TypeIntervention[i.type],
            dateDebut: i.dateDebut,
            dateDebutTexte: texteDate(i.dateDebut),
            dureeMin: i.dureeMin,
            dureeTexte: formaterDuree(i.dureeMin),
            compteRendu: i.compteRendu,
            dateSaisie: i.dateSaisie,
            dateSaisieTexte: texteDate(i.dateSaisie),
          }));
        tempsPasseMin = propres.reduce((somme, i) => somme + i.dureeMin, 0); // RG-INT-06
        // Du plus récent au plus ancien (RG-TRA-06) ; auteur vide = système (RG-TRA-02).
        historique = donnees.historique
          .filter((h) => h.ticketId === ticket.id)
          .sort((a, b) => comparerInstants(b.dateAction, a.dateAction) || b.id - a.id)
          .map((h) => ({
            id: h.id,
            action: h.action,
            actionLibelle: ActionHistorique[h.action],
            auteur: h.auteurId === null ? null : vuePersonne(donnees, h.auteurId),
            auteurTexte: h.auteurId === null ? 'Système' : nomComplet(donnees.utilisateurs.find((x) => x.id === h.auteurId)),
            dateAction: h.dateAction,
            dateActionTexte: texteDate(h.dateAction),
            statutAvant: h.statutAvant,
            statutAvantLibelle: h.statutAvant ? StatutTicket[h.statutAvant] : null,
            statutApres: h.statutApres,
            statutApresLibelle: h.statutApres ? StatutTicket[h.statutApres] : null,
            detail: h.detail,
          }));
      }
      const actions = evaluerActions(ticket, u, contexteDomaine(donnees, maintenant));
      const permise = (code) => actions.some((a) => a.action === code && a.permise);
      return {
        ticket: engagementsDeFiche(donnees, ticket, vueFiche(donnees, ticket, maintenant), maintenant),
        commentaires,
        interventions,
        tempsPasseMin,
        tempsPasseTexte: tempsPasseMin === null ? null : formaterDuree(tempsPasseMin),
        historique,
        actions,
        actionsFiche: presenterActions(actions),
        // Formulaires de PG-05 (DF-32 B5, B6) : ouverts selon le domaine (RG-COM-02, RG-COM-03, RG-INT-02).
        formulaireCommentaire: { ouvert: permise('commenter'), interneAutorise: permise('noterEnInterne'), clos: ['CLOS', 'ANNULE'].includes(ticket.statut) },
        formulaireIntervention: permise('enregistrerIntervention')
          ? {
              // Bornes du début (RG-INT-03) en heure de Tunis, pour le champ datetime-local ; défaut : maintenant.
              debutMin: versSaisieLocale(ticket.dateCreation),
              debutMax: versSaisieLocale(maintenant),
              debutDefaut: versSaisieLocale(maintenant),
              types: options(TypeIntervention),
            }
          : null,
      };
    });
  }

  /**
   * Données de la page d'action (PG-06, DF-33 B1 à B3), en un seul appel :
   * rappel du ticket (avec la jauge de résolution), conséquence, version lue,
   * choix des champs selon l'action ; raison quand l'action est permise mais
   * impossible faute d'intervention (RG-INT-05). Refus : INTROUVABLE (ticket
   * inexistant ou hors périmètre) et ACTION_INCONNUE -> 404 ; action non
   * permise par le statut, le rôle, le lien ou une condition -> 403.
   * @param {{ id: number }} utilisateur
   * @param {string} reference
   * @param {string} code clé de ACTIONS
   * @returns {Promise<object>}
   */
  function formulaireAction(utilisateur, reference, code) {
    return serveur.appeler(() => {
      const donnees = magasin.lire();
      const u = compteConnecte(donnees, utilisateur);
      const ticket = ticketVisible(donnees, u, reference);
      if (!Object.hasOwn(ACTIONS, String(code)) || !ACTIONS[code].pg06) throw ACTION_INCONNUE;
      const maintenant = horloge.maintenant();
      const evaluee = evaluerActions(ticket, u, contexteDomaine(donnees, maintenant)).find((a) => a.action === code);
      if (!evaluee.permise) throw refus(CODE_ACTION_NON_PERMISE, evaluee.raison.regle, evaluee.raison.message);
      // DF-41 : fonction complémentaire ouverte par son adresse, réglage décoché
      // (DF-06) : ni 403 ni rappel ; la page montre son titre, une phrase et le
      // retour à la fiche. Les permissions restent contrôlées avant.
      if (ACTIONS_COMPLEMENTAIRES.includes(code) && magasin.reglages.lire().complementaires === false) {
        return { action: code, libelle: evaluee.libelle, transition: evaluee.transition, complementaire: true, masquee: true };
      }
      const rappel = engagementsDeFiche(donnees, ticket, vueFiche(donnees, ticket, maintenant), maintenant);
      const parametres = { delaiValidationJours: donnees.parametres?.delaiValidationJours ?? 7 };
      const choix = {};
      let raison = null;
      let horsDelai = false;

      if (code === 'affecter') {
        // Q11 : charge de chaque technicien actif ; l'équipe du ticket d'abord (CU-03) ;
        // ni le demandeur (RG-AFF-09) ni, pour une réaffectation, le technicien actuel (T5).
        choix.techniciens = chargesTechniciens(donnees, maintenant)
          .filter((c) => c.technicien.id !== ticket.demandeurId && c.technicien.id !== ticket.technicienId)
          .sort((a, b) => Number(b.equipe.id === ticket.equipeId) - Number(a.equipe.id === ticket.equipeId))
          .map((c) => ({ id: c.technicien.id, nomComplet: c.technicien.nomComplet, equipe: c.equipe, charge: c.total, memeEquipe: c.equipe.id === ticket.equipeId }));
      }
      if (code === 'mettreEnAttente') choix.motifsAttente = options(MotifAttente);
      if (code === 'resoudre') {
        horsDelai = estHorsDelai(ticket, maintenant); // RG-VIO-03
        if (!donnees.interventions.some((i) => i.ticketId === ticket.id)) raison = { regle: 'RG-INT-05', message: RAISON_SANS_INTERVENTION };
      }
      if (code === 'annuler') {
        choix.motifsAnnulation = options(MotifAnnulation);
        choix.motifRetrait = MotifAnnulation.RETRAIT_DEMANDEUR; // T14 : motif imposé
      }
      if (code === 'transferer') {
        choix.equipes = donnees.equipes.filter((e) => e.actif && e.id !== ticket.equipeId).sort(parNom).map((e) => ({ id: e.id, nom: e.nom }));
      }
      if (code === 'requalifier') {
        // Catégories actives, plus l'actuelle même désactivée : la garder reste permis (DF-19).
        const proposees = donnees.categories.filter((c) => c.actif || c.id === ticket.categorieId).sort(parNom);
        choix.groupes = Object.keys(TypeTicket).map((type) => ({
          type,
          libelle: GROUPES_CATEGORIES[type],
          categories: proposees.filter((c) => c.type === type).map((c) => ({ id: c.id, nom: c.nom })),
        }));
        choix.reponses = REPONSES_QUALIFICATION;
        choix.actuel = { categorieId: ticket.categorieId, impact: ticket.impact, urgence: ticket.urgence, priorite: ticket.priorite };
        // Aperçu (RG-PRI-06) : échéances recalculées depuis la création pour chaque priorité.
        choix.apercu = Object.fromEntries(donnees.politiquesSla.map((p) => {
          const recalcule = appliquerPolitique({ ...ticket, priorite: p.priorite }, p);
          return [p.priorite, {
            echeancePriseEnChargeTexte: texteDate(recalcule.echeancePriseEnCharge),
            echeanceResolutionTexte: texteDate(recalcule.echeanceResolution),
          }];
        }));
      }
      return {
        action: code,
        libelle: evaluee.libelle,
        transition: evaluee.transition,
        sansChamp: ACTIONS_SANS_CHAMP.includes(code) || code === 'cloturerOffice',
        complementaire: ACTIONS_COMPLEMENTAIRES.includes(code),
        masquee: false,
        rappel,
        version: ticket.version,
        consequence: texteConsequence(code, evaluee.transition, rappel, parametres),
        horsDelai,
        raison,
        choix,
      };
    });
  }

  /**
   * Données du formulaire de PG-04 (DF-31) : catégories actives groupées par
   * type, avec leur description (RG-TYP-02, RG-REF-05, B1) ; réponses des deux
   * questions (EF-QUA-03, B2) ; politiques en vigueur et leurs durées, pour
   * l'aperçu de la priorité (RG-SLA-01, B3) ; collaborateurs proposés à un
   * technicien ou à un responsable (EF-TIC-07, B7), null pour les autres
   * rôles. Un seul appel au serveur.
   * @param {{ id: number }} utilisateur
   * @returns {Promise<{ groupes: { type: string, libelle: string, categories: { id: number, nom: string,
   *   description: string }[] }[], categories: object[], reponses: object, politiques: Record<string, {
   *   delaiPriseEnChargeMin: number, delaiResolutionMin: number, priseEnChargeTexte: string,
   *   resolutionTexte: string }>, collaborateurs: { id: number, nomComplet: string, roleLibelle: string }[]|null }>}
   */
  function formulaireDeclaration(utilisateur) {
    return serveur.appeler(() => {
      const donnees = magasin.lire();
      const u = compteConnecte(donnees, utilisateur);
      const actives = donnees.categories
        .filter((c) => c.actif)
        .sort(parNom)
        .map((c) => ({ id: c.id, nom: c.nom, description: c.description ?? '', type: c.type }));
      const groupes = Object.keys(TypeTicket).map((type) => ({
        type,
        libelle: GROUPES_CATEGORIES[type],
        categories: actives.filter((c) => c.type === type).map(({ id, nom, description }) => ({ id, nom, description })),
      }));
      const politiques = Object.fromEntries(donnees.politiquesSla.map((p) => [p.priorite, {
        delaiPriseEnChargeMin: p.delaiPriseEnChargeMin,
        delaiResolutionMin: p.delaiResolutionMin,
        priseEnChargeTexte: formaterDuree(p.delaiPriseEnChargeMin),
        resolutionTexte: formaterDuree(p.delaiResolutionMin),
      }]));
      const support = ['TECHNICIEN', 'RESPONSABLE'].includes(u.role); // EF-TIC-07
      const collaborateurs = support
        ? donnees.utilisateurs
          .filter((x) => x.actif && x.id !== u.id)
          .sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'))
          .map((x) => ({ id: x.id, nomComplet: nomComplet(x), roleLibelle: Role[x.role] }))
        : null;
      return { groupes, categories: actives, reponses: REPONSES_QUALIFICATION, politiques, collaborateurs };
    });
  }

  /**
   * T1 — Déclarer un ticket (EF-TIC-01, EF-TIC-02, RG-TIC-01 à 04, CU-02) :
   * référence, priorité, équipe, délais et échéances attribués en une seule
   * écriture, tout ou rien, avec sa ligne d'historique CREATION ; signal de
   * changement après le succès. Tous les contrôles sont refaits ici. Saisie
   * refusée : refus CONDITION_NON_REMPLIE avec un message par champ (B5) ;
   * catégorie désactivée entre-temps : « Catégorie indisponible. » (CU-02 A2).
   * @param {{ id: number }} utilisateur
   * @param {{ titre: string, description: string, categorieId: number|string, impact: string,
   *   urgence: string, demandeurId?: number|string|null }} saisie
   * @returns {Promise<object>} fiche du ticket créé (sans échanges), avec
   *   messageConfirmation, texte du message de B4
   */
  function declarer(utilisateur, saisie) {
    return serveur.appeler(() => {
      const d = saisieDeclaration(saisie);
      try {
        const fiche = ecrire(utilisateur, null, 'declarer', d);
        return { ...fiche, messageConfirmation: texteDeclaration(fiche) };
      } catch (erreur) {
        if (erreur?.champs) throw refus(erreur.code, erreur.regle, MESSAGE_DECLARATION_REFUSEE, messagesDeclaration(erreur.champs, d));
        throw erreur;
      }
    });
  }

  /**
   * Action de PG-06 sur un ticket (T2 à T15, requalifier, escalader, lever
   * l'escalade) : périmètre (RG-TIC-07), version (RG-TIC-08), contrôles et
   * effets du domaine (RG-STA-02), historique dans la même écriture (RG-TRA-01).
   * @param {{ id: number }} utilisateur
   * @param {string} reference
   * @param {string} action clé de ACTIONS (cycle-de-vie.js), ligne de PG-06
   * @param {object} donnees saisie de PG-06, avec versionAttendue
   * @returns {Promise<object>} fiche du ticket après l'action
   */
  function agir(utilisateur, reference, action, donnees = {}) {
    return serveur.appeler(() => {
      if (!Object.hasOwn(ACTIONS, action) || !ACTIONS[action].pg06) {
        throw refus('ACTION_INCONNUE', 'RG-STA-01', `Action inconnue : ${String(action)}.`);
      }
      return ecrire(utilisateur, reference, action, saisieAction(action, donnees));
    });
  }

  /**
   * Commentaire public ou note interne (RG-COM-01 à 04, PG-05). La réponse du
   * demandeur à une mise en attente pour information reprend le ticket (T7).
   * @param {{ id: number }} utilisateur
   * @param {string} reference
   * @param {{ contenu: string, interne?: boolean }} saisie
   * @returns {Promise<object>} fiche du ticket
   */
  function commenter(utilisateur, reference, { contenu, interne = false } = {}) {
    return serveur.appeler(() => ecrire(utilisateur, reference, interne ? 'noterEnInterne' : 'commenter', { contenu }));
  }

  /**
   * Intervention du technicien affecté sur un ticket En cours (RG-INT-01 à 03).
   * @param {{ id: number }} utilisateur
   * @param {string} reference
   * @param {{ type: string, dateDebut: string, dureeMin: number|string, compteRendu: string }} saisie
   *   dateDebut : valeur du champ datetime-local (heure de Tunis) ou instant ISO UTC
   * @returns {Promise<object>} fiche du ticket
   */
  function enregistrerIntervention(utilisateur, reference, saisie = {}) {
    // Début saisi dans le champ de la fiche (heure de Tunis) : converti en UTC ;
    // un instant ISO est accepté tel quel ; illisible -> vide, refusé par le domaine.
    const brut = String(saisie.dateDebut ?? '');
    const dateDebut = MOTIF_SAISIE.test(brut) ? depuisSaisieLocale(brut) ?? '' : saisie.dateDebut;
    return serveur.appeler(() => ecrire(utilisateur, reference, 'enregistrerIntervention', { ...saisie, dateDebut }));
  }

  /**
   * Prévient `rappel` quand les données ou les réglages changent (écriture
   * d'un service, action du panneau, dans cet onglet ou un autre) : la liste
   * se recalcule (DF-28, B10). Signal des services, jamais du magasin.
   * @param {(origine: string) => void} rappel
   * @returns {() => void} fonction qui arrête l'écoute
   */
  function surveillerChangements(rappel) {
    return changements.ecouter(rappel);
  }

  return Object.freeze({ rechercher, detail, formulaireDeclaration, declarer, formulaireAction, agir, commenter, enregistrerIntervention, surveillerChangements });
}

const service = creerServiceTickets();

export const {
  rechercher, detail, formulaireDeclaration, declarer, formulaireAction, agir, commenter, enregistrerIntervention, surveillerChangements,
} = service;
