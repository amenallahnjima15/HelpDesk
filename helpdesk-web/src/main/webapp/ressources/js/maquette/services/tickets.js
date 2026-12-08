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

import {
  StatutTicket, Priorite, Impact, Urgence, TypeTicket, EtatSla, MotifAttente, MotifAnnulation,
  TypeIntervention, ActionHistorique, Role, estCode,
} from '../../domaine/enumerations.js';
import { etatResolution, etatPriseEnCharge, tempsRestant, comparerInstants, dureeMinutes } from '../../domaine/sla.js';
import { appliquerAction, evaluerActions, ACTIONS, limiteValidation } from '../../domaine/cycle-de-vie.js';
import { peut, voitTicket } from '../../domaine/permissions.js';
import { longueurSaisie } from '../../domaine/validation.js';
import { formaterDateHeure, formaterHeure, formaterDuree, libelleTempsRestant } from '../../noyau/format.js';
import { LIBELLES_VUES, VUE_PAR_DEFAUT } from '../../noyau/adresse.js';
import { magasin as magasinParDefaut } from '../donnees/magasin.js';
import { contexteDomaine, enregistrerResultat } from '../donnees/jeu-demonstration.js';
import { serveur as serveurParDefaut } from '../serveur.js';
import { horloge as horlogeParDefaut } from '../horloge.js';
import { changements as changementsParDefaut } from '../changements.js';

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
const nomComplet = (u) => `${u.prenom} ${u.nom}`;

/**
 * Personne affichée : identifiant, nom complet, rôle ; null si absente.
 * @param {object} donnees
 * @param {number|null} id
 */
export function vuePersonne(donnees, id) {
  const u = donnees.utilisateurs.find((x) => x.id === id);
  return u ? { id: u.id, nomComplet: nomComplet(u), role: u.role, roleLibelle: Role[u.role], service: u.service ?? null } : null;
}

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
  let actions = {};
  if (vue === 'file-equipe') {
    const sAttribuer = evaluerActions(ticket, u, contexteDomaine(donnees, maintenant)).find((a) => a.action === 'sAttribuer');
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
  };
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
  return morceaux;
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
      return vueFiche(donnees, r.ticket, maintenant);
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
   *   texte?: string|null, categorie?: number|null, equipe?: number|null, technicien?: number|null,
   *   page?: number|null }} [filtres] paramètres GET lus par filtresDeListe
   * @param {number|string|null} [page] numéro de page ; à défaut, filtres.page
   * @returns {Promise<{ vue: string, libelleVue: string, requete: string, lignes: object[], page: number,
   *   pages: number, total: number, parPage: number, filtresAppliques: object, texteSaisi: string,
   *   erreurs: Record<string, string>, filtresTexte: string[], avecFiltres: boolean, resume: string,
   *   legende: string, entetePersonne: string, choix: { statuts: object[], priorites: object[],
   *   etatsSla: object[], categories: object[], equipes: object[], techniciens: object[] },
   *   calculeLe: string, calculeLeTexte: string }>}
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
      return {
        ticket: vueFiche(donnees, ticket, maintenant),
        commentaires,
        interventions,
        tempsPasseMin,
        tempsPasseTexte: tempsPasseMin === null ? null : formaterDuree(tempsPasseMin),
        historique,
        actions: evaluerActions(ticket, u, contexteDomaine(donnees, maintenant)),
      };
    });
  }

  /**
   * T1 — Déclarer un ticket (EF-TIC-01, EF-TIC-02, RG-TIC-01 à 04) : référence,
   * priorité, équipe, délais et échéances attribués en une seule écriture.
   * @param {{ id: number }} utilisateur
   * @param {{ titre: string, description: string, categorieId: number, impact: string,
   *   urgence: string, demandeurId?: number }} saisie
   * @returns {Promise<object>} fiche du ticket créé (sans échanges)
   */
  function declarer(utilisateur, saisie) {
    return serveur.appeler(() => ecrire(utilisateur, null, 'declarer', saisie));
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
      return ecrire(utilisateur, reference, action, donnees);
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
   * @returns {Promise<object>} fiche du ticket
   */
  function enregistrerIntervention(utilisateur, reference, saisie) {
    return serveur.appeler(() => ecrire(utilisateur, reference, 'enregistrerIntervention', saisie));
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

  return Object.freeze({ rechercher, detail, declarer, agir, commenter, enregistrerIntervention, surveillerChangements });
}

const service = creerServiceTickets();

export const { rechercher, detail, declarer, agir, commenter, enregistrerIntervention, surveillerChangements } = service;
