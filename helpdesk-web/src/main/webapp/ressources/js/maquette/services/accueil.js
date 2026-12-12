// accueil.js — service simulé de l'accueil (PG-02, EF-SUP-01) : tableau de
// bord du rôle connecté, calculé à l'affichage (RG-ECH-01).
//
// Règle du compteur (DF-26, E8) : chaque compteur passe par la même sélection
// que la liste qu'il ouvre. La valeur est calculée d'après l'adresse de
// ADRESSES_COMPTEURS :
// - /app/tickets?… : selectionnerTickets (tickets.js), celle de rechercher,
//   avec filtresDeListe (noyau/adresse.js) ;
// - /app/supervision#escalades : selectionnerEscalades (Q09, supervision.js) ;
// - /app/admin/… : selectionnerUtilisateurs, selectionnerEquipes,
//   selectionnerCategories (referentiels.js).
// Le service ne rend que les valeurs ; les liens sont écrits dans la vue
// (accueil.html), qui doit reprendre exactement ces adresses (test).
//
// Requêtes du catalogue 7.6 servies ici, par les sélections ci-dessus :
// Q03, Q04, Q05, Q06, Q07, Q09, Q10 (voir la JSDoc de chaque clé).

import { StatutTicket, Priorite, estActif } from '../../domaine/enumerations.js';
import {
  dureeMinutes, evolutionTickets, tauxRespectResolution, tauxRespectPeriode, tendance,
} from '../../domaine/sla.js';
import { limiteValidation, delaiValidationEchu } from '../../domaine/cycle-de-vie.js';
import { peut, voitTicket } from '../../domaine/permissions.js';
import { adresseDeListe, filtresDeListe, ADRESSE_LISTE } from '../../noyau/adresse.js';
import { formaterDateHeure, formaterHeure } from '../../noyau/format.js';
import { magasin as magasinParDefaut } from '../donnees/magasin.js';
import { serveur as serveurParDefaut } from '../serveur.js';
import { horloge as horlogeParDefaut } from '../horloge.js';
import { changements as changementsParDefaut } from '../changements.js';
import { compteConnecte, refus, selectionnerTickets, vueTicket } from './tickets.js';
import { selectionnerEscalades, compterActifs } from './supervision.js';
import { selectionnerUtilisateurs, selectionnerEquipes, selectionnerCategories } from './referentiels.js';

/** Nombre de lignes de chaque liste de l'accueil ; « Voir tout » ouvre la liste entière. */
export const LIGNES_PAR_LISTE = 5;

/** Statuts actifs (RG-TIC-09) : « En cours » du demandeur (DF-26, B3) et répartition. */
const ACTIFS = Object.freeze(Object.keys(StatutTicket).filter(estActif));

/** Statuts de la charge d'un technicien (RG-AFF-06) : « À traiter en premier ». */
const STATUTS_CHARGE = Object.freeze(['AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'REOUVERT']);

/** File des escaladés de la supervision (Q09, DF-26 B4). */
export const ADRESSE_ESCALADES = '/app/supervision#escalades';

const liste = (vue, { statuts = [], priorites = [], etatSla = null } = {}) => adresseDeListe({ vue, statuts, priorites, etatSla });
const administration = (page, parametres) => `/app/admin/${page}?${new URLSearchParams(parametres)}`;

const geler = (objet) => Object.freeze(Object.fromEntries(Object.entries(objet).map(([k, v]) => [k, Object.freeze(v)])));

/**
 * Adresse de la liste que chaque compteur résume, par rôle puis par clé.
 * La vue écrit ces liens ; le service calcule chaque valeur d'après eux.
 */
export const ADRESSES_COMPTEURS = geler({
  DEMANDEUR: {
    /** Q03 — Tickets du demandeur aux statuts actifs (DF-26, B3). */
    enCours: liste('mes-demandes', { statuts: ACTIFS }),
    /** Q03 — Tickets du demandeur au statut Résolu : à valider ou contester (RG-CLO-02). */
    aValider: liste('mes-demandes', { statuts: ['RESOLU'] }),
  },
  TECHNICIEN: {
    /** Q05 — Tickets affectés au technicien, statut Affecté. */
    affectes: liste('mes-tickets', { statuts: ['AFFECTE'] }),
    /** Q05 — statut En cours. */
    enCours: liste('mes-tickets', { statuts: ['EN_COURS'] }),
    /** Q05 — statut En attente. */
    enAttente: liste('mes-tickets', { statuts: ['EN_ATTENTE'] }),
    /** Q05 — statut Rouvert. */
    rouverts: liste('mes-tickets', { statuts: ['REOUVERT'] }),
    /** Q05 — résolution À risque (RG-ECH-05, DF-26 B2). */
    aRisque: liste('mes-tickets', { etatSla: 'A_RISQUE' }),
    /** Q05 — résolution Dépassée (RG-ECH-05, DF-26 B2). */
    depasses: liste('mes-tickets', { etatSla: 'DEPASSE' }),
    /** Q04 — File de l'équipe : tickets Nouveau de l'équipe du technicien. */
    fileEquipe: liste('file-equipe'),
  },
  RESPONSABLE: {
    /** Q16 sans texte (vue « tous ») au statut Nouveau : non affectés (DF-26, B3). */
    nonAffectes: liste('tous', { statuts: ['NOUVEAU'] }),
    /** Q06 — Tickets à risque : vue « tous », résolution À risque (égalité testée). */
    aRisque: liste('tous', { etatSla: 'A_RISQUE' }),
    /** Q07 — Tickets dépassés : vue « tous », résolution Dépassée (égalité testée). */
    depasses: liste('tous', { etatSla: 'DEPASSE' }),
    /** Q09 — Tickets escaladés (RG-ESC-07). */
    escalades: ADRESSE_ESCALADES,
  },
  ADMINISTRATEUR: {
    /** Référentiel des comptes (PG-09) : comptes actifs du rôle Administrateur. */
    administrateurs: administration('utilisateurs', { role: 'ADMINISTRATEUR', etat: 'actif' }),
    /** Référentiel des comptes : Responsable actifs. */
    responsables: administration('utilisateurs', { role: 'RESPONSABLE', etat: 'actif' }),
    /** Référentiel des comptes : Technicien actifs. */
    techniciens: administration('utilisateurs', { role: 'TECHNICIEN', etat: 'actif' }),
    /** Référentiel des comptes : Demandeur actifs. */
    demandeurs: administration('utilisateurs', { role: 'DEMANDEUR', etat: 'actif' }),
    /** Référentiel des équipes (PG-10) : équipes actives. */
    equipes: administration('equipes', { etat: 'actif' }),
    /** Référentiel des catégories (PG-11) : catégories actives. */
    categories: administration('categories', { etat: 'actif' }),
  },
});

/** Adresse « Voir tout » de chaque liste de l'accueil (5 premières lignes de cette liste). */
export const ADRESSES_LISTES = geler({
  DEMANDEUR: {
    /** Q03 — à valider : même liste que le compteur. */
    aValider: ADRESSES_COMPTEURS.DEMANDEUR.aValider,
    /** Q03 — toutes les demandes, les plus récentes d'abord (décision DF-22). */
    dernieresDemandes: liste('mes-demandes'),
  },
  TECHNICIEN: {
    /** Q05 — charge du technicien, par échéance de résolution (RG-AFF-08). */
    aTraiter: liste('mes-tickets', { statuts: STATUTS_CHARGE }),
  },
  RESPONSABLE: {
    /** Q09 — les plus anciens d'abord (RG-ESC-07). */
    escalades: ADRESSE_ESCALADES,
  },
  ADMINISTRATEUR: {},
});

/**
 * « Tickets prioritaires » du technicien (refonte 9 écrans, D-02) : sa charge
 * (Q05, statuts de RG-AFF-06) par priorité, dans l'ordre de l'énumération.
 * Comme un compteur (DF-26) : la vue écrit ces liens, le service rend le
 * nombre de lignes de la liste que chacun ouvre.
 */
export const ADRESSES_PRIORITAIRES = Object.freeze(Object.fromEntries(
  Object.keys(Priorite).map((code) => [code, liste('mes-tickets', { statuts: STATUTS_CHARGE, priorites: [code] })]),
));

/** Longueur des périodes comparées par « Performance SLA » (D-03) : 7 jours. */
export const JOURS_PERIODE = 7;

/**
 * Sélection désignée par une adresse de compteur ou de liste : la même que
 * celle de la page qu'elle ouvre. Le contrôle de rôle est celui de la page.
 * @returns {object[]} lignes du magasin, dans l'ordre de la liste
 */
function selectionner(adresse, donnees, u, maintenant) {
  const [chemin, requete = ''] = adresse.split('#', 1)[0].split('?');
  if (chemin === ADRESSE_LISTE) return selectionnerTickets(donnees, u, filtresDeListe(adresse), maintenant).tickets;
  if (adresse === ADRESSE_ESCALADES) {
    if (!peut(u, 'CONSULTER_SUPERVISION')) throw refus('ACCES_REFUSE', '2.4', 'La supervision est réservée au responsable.');
    return selectionnerEscalades(donnees.tickets);
  }
  if (chemin.startsWith('/app/admin/')) {
    if (!peut(u, 'GERER_REFERENTIELS')) throw refus('ACCES_REFUSE', '2.4', 'Cette page n’est pas accessible à votre rôle.');
    const p = new URLSearchParams(requete);
    const filtres = { role: p.get('role') ?? undefined, etat: p.get('etat') ?? undefined };
    if (chemin === '/app/admin/utilisateurs') return selectionnerUtilisateurs(donnees, filtres);
    if (chemin === '/app/admin/equipes') return selectionnerEquipes(donnees, filtres);
    if (chemin === '/app/admin/categories') return selectionnerCategories(donnees, filtres);
  }
  throw new RangeError(`Adresse de compteur inconnue : ${adresse}`);
}

/**
 * Jauge de résolution d'une ligne : part du délai consommée, nette des
 * suspensions (RG-SLA-07), et seuil d'alerte (RG-SLA-05).
 */
function jaugeResolution(ticket, ligne) {
  const delai = ticket.delaiResolutionMin;
  const reste = ligne.resolution.tempsRestantMin;
  const avance = dureeMinutes(ticket.dateAlerteResolution, ticket.echeanceResolution);
  return {
    consomme: reste === null || !delai ? 0 : (delai - reste) / delai,
    seuil: delai ? 1 - avance / delai : 0.8,
  };
}

/** Ligne à valider : date de résolution et limite de contestation (RG-CLO-02). */
function ligneAValider(donnees, ticket, maintenant) {
  const contexte = { maintenant, parametres: donnees.parametres };
  const limite = limiteValidation(ticket, contexte);
  return {
    ...vueTicket(donnees, ticket, maintenant),
    limiteValidation: limite,
    limiteValidationTexte: formaterDateHeure(limite),
    delaiValidationEchu: delaiValidationEchu(ticket, contexte),
  };
}

/** « 2026-12-04 » -> « 04/12 » (abscisse) ; « 04/12/2026 » (période écrite). */
const jourCourt = (jour) => `${jour.slice(8, 10)}/${jour.slice(5, 7)}`;
const jourLong = (jour) => `${jourCourt(jour)}/${jour.slice(0, 4)}`;

/**
 * Graphiques de l'accueil (refonte R8, fonction complémentaire DF-06) :
 * calculés par le domaine (evolutionTickets, tauxRespectResolution) sur les
 * seuls tickets que le compte voit (RG-TIC-07, voitTicket). Rien n'est
 * stocké. Refonte 9 écrans (D-03) : « Performance SLA » ajoute le taux des
 * 7 derniers jours, celui des 7 jours précédents et leur écart (tendance,
 * null si l'une des deux périodes n'a aucun ticket résolu).
 */
function graphiquesAccueil(donnees, u, maintenant) {
  const visibles = donnees.tickets.filter((t) => voitTicket(u, t));
  const evolution = evolutionTickets(visibles, maintenant);
  const actuel = tauxRespectPeriode(visibles, maintenant, JOURS_PERIODE);
  const precedent = tauxRespectPeriode(visibles, maintenant, JOURS_PERIODE, 1);
  return {
    periode: { actuel, precedent, tendance: tendance(actuel.taux, precedent.taux) },
    evolution: {
      ...evolution,
      jours: evolution.jours.map((j) => ({ ...j, libelle: jourCourt(j.jour) })),
      du: jourLong(evolution.jours[0].jour),
      au: jourLong(evolution.jours.at(-1).jour),
    },
    respect: tauxRespectResolution(visibles, maintenant),
  };
}

/** Rôles dont l'accueil montre les graphiques : ceux dont l'accueil porte sur des tickets. */
export const ROLES_GRAPHIQUES = Object.freeze(['DEMANDEUR', 'TECHNICIEN', 'RESPONSABLE']);

/**
 * Crée le service de l'accueil.
 * @param {{ magasin?: object, serveur?: object, horloge?: object, changements?: object }} [dependances]
 */
export function creerServiceAccueil({
  magasin = magasinParDefaut,
  serveur = serveurParDefaut,
  horloge = horlogeParDefaut,
  changements = changementsParDefaut,
} = {}) {
  /**
   * Tableau de bord PG-02 du rôle connecté, et de lui seul (EF-SUP-01) : un
   * seul appel au serveur. Compteurs : clé -> nombre (ADRESSES_COMPTEURS) ;
   * listes : 5 premières lignes et total ; répartition (Q10, responsable,
   * fonction complémentaire) : barres avec leur clé et leur adresse.
   * @param {{ id: number }} utilisateur compte connecté
   * @returns {Promise<{ role: string, calculeLe: string, calculeLeTexte: string,
   *   equipe?: { id: number, nom: string }, compteurs: Record<string, number>,
   *   listes: Record<string, { lignes: object[], total: number }>, repartition?: object,
   *   graphiques?: { evolution: object, respect: object } }>} graphiques : ROLES_GRAPHIQUES seulement
   */
  function tableauDeBord(utilisateur) {
    return serveur.appeler(() => {
      const donnees = magasin.lire();
      const u = compteConnecte(donnees, utilisateur);
      const maintenant = horloge.maintenant();
      const role = u.role;
      const selection = (adresse) => selectionner(adresse, donnees, u, maintenant);

      const compteurs = Object.fromEntries(Object.entries(ADRESSES_COMPTEURS[role]).map(([cle, adresse]) => [cle, selection(adresse).length]));

      const listes = {};
      for (const [cle, adresse] of Object.entries(ADRESSES_LISTES[role])) {
        const tickets = selection(adresse);
        const lignes = tickets.slice(0, LIGNES_PAR_LISTE).map((t) => {
          if (cle === 'aValider') return ligneAValider(donnees, t, maintenant);
          const ligne = vueTicket(donnees, t, maintenant);
          return cle === 'aTraiter' ? { ...ligne, jauge: jaugeResolution(t, ligne) } : ligne;
        });
        listes[cle] = { lignes, total: tickets.length };
      }

      const resultat = { role, calculeLe: maintenant, calculeLeTexte: formaterHeure(maintenant), compteurs, listes };
      if (role === 'TECHNICIEN') {
        const equipe = donnees.equipes.find((e) => e.id === u.equipeId);
        resultat.equipe = { id: equipe.id, nom: equipe.nom };
        resultat.prioritaires = Object.fromEntries(Object.entries(ADRESSES_PRIORITAIRES).map(([code, adresse]) => [code, selection(adresse).length]));
      }
      if (ROLES_GRAPHIQUES.includes(role)) resultat.graphiques = graphiquesAccueil(donnees, u, maintenant);
      if (role === 'RESPONSABLE') {
        // Q10 — Nombre de tickets actifs par statut et par priorité (EF-SUP-04) :
        // chaque barre ouvre la vue « tous » filtrée qu'elle compte.
        const q10 = compterActifs(donnees.tickets);
        resultat.repartition = {
          total: q10.total,
          parStatut: q10.parStatut.map((b) => ({ ...b, cle: b.code, adresse: liste('tous', { statuts: [b.code] }) })),
          parPriorite: q10.parPriorite.map((b) => ({ ...b, cle: b.code, adresse: liste('tous', { statuts: ACTIFS, priorites: [b.code] }) })),
        };
      }
      return resultat;
    });
  }

  /**
   * Prévient `rappel` quand les données ou les réglages changent (écriture
   * d'un service, action du panneau, dans cet onglet ou un autre) : l'accueil
   * se recalcule. Signal des services, jamais du magasin.
   * @param {(origine: string) => void} rappel
   * @returns {() => void} fonction qui arrête l'écoute
   */
  function surveillerChangements(rappel) {
    return changements.ecouter(rappel);
  }

  return Object.freeze({ tableauDeBord, surveillerChangements });
}

const service = creerServiceAccueil();

export const { tableauDeBord, surveillerChangements } = service;
