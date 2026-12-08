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
import { etatResolution, etatPriseEnCharge, tempsRestant, comparerInstants } from '../../domaine/sla.js';
import { appliquerAction, evaluerActions, ACTIONS, limiteValidation } from '../../domaine/cycle-de-vie.js';
import { peut, voitTicket } from '../../domaine/permissions.js';
import { longueurSaisie } from '../../domaine/validation.js';
import { formaterDateHeure, formaterDuree, libelleTempsRestant } from '../../noyau/format.js';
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

/** Vues de PG-03 et rôle exigé (9.1). */
const VUES = Object.freeze({
  mesDemandes: { requete: 'Q03', roles: null, filtre: (t, u) => t.demandeurId === u.id },
  mesTickets: { requete: 'Q05', roles: ['TECHNICIEN'], filtre: (t, u) => t.technicienId === u.id },
  file: { requete: 'Q04', roles: ['TECHNICIEN'], filtre: (t, u) => t.statut === 'NOUVEAU' && t.equipeId === u.equipeId },
  tous: { requete: 'Q16', roles: ['RESPONSABLE'], filtre: () => true },
});

const parEcheance = (champ) => (a, b) => comparerInstants(a[champ], b[champ]) || a.reference.localeCompare(b.reference);
const plusRecentDAbord = (a, b) => comparerInstants(b.dateCreation, a.dateCreation) || b.reference.localeCompare(a.reference);

/** Tri de chaque vue : RG-AFF-08 pour la file et les tickets d'un technicien. */
const TRIS = Object.freeze({
  file: parEcheance('echeancePriseEnCharge'), // RG-AFF-08
  mesTickets: parEcheance('echeanceResolution'), // RG-AFF-08
  // Décision DF-22 : RG-AFF-08 ne fixe pas le tri de « Mes demandes » ni de
  // « Tous les tickets ». Retenu : les plus récents d'abord.
  mesDemandes: plusRecentDAbord,
  tous: plusRecentDAbord,
});

/** Texte sans casse ni accents, pour la recherche par mot du titre (Q16). */
const replier = (texte) => String(texte).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('fr');

/**
 * Valeur du paramètre GET « vue » (DF-24, noyau/adresse.js) -> clé de VUES.
 * Les deux formes sont acceptées : filtresDeListe(adresse) se passe tel quel.
 */
const VUE_DE_PARAMETRE = Object.freeze({ 'mes-demandes': 'mesDemandes', 'mes-tickets': 'mesTickets', 'file-equipe': 'file', tous: 'tous' });

/** Filtres de PG-03 : une valeur inconnue est ignorée (PG-03, règles de validation). */
function normaliserFiltres(donnees, filtres) {
  const liste = (valeurs, enumeration) => [...new Set([].concat(valeurs ?? []).filter((v) => estCode(enumeration, v)))];
  const id = (valeur, table) => (table.some((x) => String(x.id) === String(valeur)) ? Number(valeur) : null);
  const texte = String(filtres.texte ?? '').trim();
  if (longueurSaisie(texte) > LONGUEUR_RECHERCHE) {
    throw refus('CONDITION_NON_REMPLIE', 'PG-03', `Le texte recherché compte ${LONGUEUR_RECHERCHE} caractères au plus.`, { texte: `${LONGUEUR_RECHERCHE} caractères au plus.` });
  }
  const vue = Object.hasOwn(VUE_DE_PARAMETRE, filtres.vue) ? VUE_DE_PARAMETRE[filtres.vue] : filtres.vue;
  return {
    vue: Object.hasOwn(VUES, vue) ? vue : 'mesDemandes',
    statuts: liste(filtres.statuts, StatutTicket),
    priorites: liste(filtres.priorites, Priorite),
    type: estCode(TypeTicket, filtres.type) ? filtres.type : null,
    equipeId: id(filtres.equipeId, donnees.equipes),
    categorieId: id(filtres.categorieId, donnees.categories),
    etatSla: estCode(EtatSla, filtres.etatSla) ? filtres.etatSla : null,
    texte,
  };
}

/**
 * Sélection d'une liste de PG-03 (Q03, Q04, Q05, Q16), triée, sans pagination :
 * même fonction pour la liste et pour chaque compteur qui l'ouvre (accueil,
 * DF-26, E8). Vue refusée au rôle : ACCES_REFUSE.
 * @param {object} donnees
 * @param {object} u compte connecté (ligne du magasin)
 * @param {object} filtres filtres bruts (vue, statuts, priorites, etatSla...)
 * @param {string} maintenant instant de l'horloge (états SLA, RG-ECH-01)
 * @returns {{ filtres: object, requete: string, tickets: object[] }} tickets du magasin
 */
export function selectionnerTickets(donnees, u, filtres, maintenant) {
  const f = normaliserFiltres(donnees, filtres ?? {});
  const vue = VUES[f.vue];
  if (vue.roles && !vue.roles.includes(u.role)) throw refus('ACCES_REFUSE', '2.4', 'Cette liste n’est pas accessible à votre rôle.');
  const motif = replier(f.texte);
  const typeDe = (t) => donnees.categories.find((c) => c.id === t.categorieId)?.type;
  const tickets = donnees.tickets
    .filter((t) => voitTicket(u, t) && vue.filtre(t, u))
    .filter((t) => f.statuts.length === 0 || f.statuts.includes(t.statut))
    .filter((t) => f.priorites.length === 0 || f.priorites.includes(t.priorite))
    .filter((t) => f.type === null || typeDe(t) === f.type)
    .filter((t) => f.equipeId === null || t.equipeId === f.equipeId)
    .filter((t) => f.categorieId === null || t.categorieId === f.categorieId)
    // etatSla : engagement de résolution (DF-26, B2) ; A_RISQUE et DEPASSE
    // sont exactement les files de RG-ECH-05 (actifs non suspendus).
    .filter((t) => f.etatSla === null || etatResolution(t, maintenant) === f.etatSla)
    .filter((t) => motif === '' || replier(t.reference).includes(motif) || replier(t.titre).includes(motif))
    .sort(TRIS[f.vue]);
  return { filtres: f, requete: vue.requete, tickets };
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
   * Q03 — Tickets d'un demandeur ; Q04 — File d'une équipe ; Q05 — Tickets
   * affectés à un technicien ; Q16 — Recherche par référence ou mot du titre.
   * Liste paginée de PG-03 (EF-TIC-03 à 05) : 20 lignes par page, tri
   * RG-AFF-08, périmètre RG-TIC-07. Vues : mesDemandes (Q03, tous les rôles),
   * mesTickets (Q05) et file (Q04) pour le technicien, tous (responsable).
   * Le texte cherche dans la référence et le titre, dans toutes les vues (Q16).
   * Une page hors limites est ramenée à la dernière (PG-03).
   * @param {{ id: number }} utilisateur compte connecté
   * @param {{ vue?: string, statuts?: string[], priorites?: string[], type?: string,
   *   equipeId?: number, categorieId?: number, etatSla?: string, texte?: string }} [filtres]
   * @param {number} [page] numéro de page, à partir de 1
   * @returns {Promise<{ vue: string, requete: string, filtres: object, lignes: object[],
   *   page: number, nbPages: number, total: number, parPage: number }>}
   */
  function rechercher(utilisateur, filtres = {}, page = 1) {
    return serveur.appeler(() => {
      const donnees = magasin.lire();
      const u = compteConnecte(donnees, utilisateur);
      const maintenant = horloge.maintenant();
      const { filtres: f, requete, tickets: retenus } = selectionnerTickets(donnees, u, filtres, maintenant);
      const total = retenus.length;
      const nbPages = Math.max(1, Math.ceil(total / LIGNES_PAR_PAGE));
      const n = Number.parseInt(page, 10);
      const numero = Math.min(Math.max(Number.isInteger(n) ? n : 1, 1), nbPages);
      const lignes = retenus.slice((numero - 1) * LIGNES_PAR_PAGE, numero * LIGNES_PAR_PAGE).map((t) => vueTicket(donnees, t, maintenant));
      return { vue: f.vue, requete, filtres: f, lignes, page: numero, nbPages, total, parPage: LIGNES_PAR_PAGE };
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

  return Object.freeze({ rechercher, detail, declarer, agir, commenter, enregistrerIntervention });
}

const service = creerServiceTickets();

export const { rechercher, detail, declarer, agir, commenter, enregistrerIntervention } = service;
