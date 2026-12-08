// supervision.js — service simulé de la supervision (PG-07, EF-SUP-02 à 04).
//
// Réservé au responsable (matrice 2.4 : « Consulter la supervision »). Tout
// est calculé à la lecture, à l'instant de l'horloge (RG-ECH-01) : avancer
// l'horloge déplace les tickets d'une file à l'autre sans rien écrire.
// Filtre facultatif par équipe (PG-07), qui doit exister.
//
// Requêtes du catalogue 7.6 servies ici : Q06, Q07, Q08, Q09, Q10, Q11, Q17.

import { StatutTicket, Priorite, estActif } from '../../domaine/enumerations.js';
import { etatResolution, etatPriseEnCharge, comparerInstants } from '../../domaine/sla.js';
import { delaiValidationEchu, limiteValidation } from '../../domaine/cycle-de-vie.js';
import { peut } from '../../domaine/permissions.js';
import { formaterDateHeure } from '../../noyau/format.js';
import { magasin as magasinParDefaut } from '../donnees/magasin.js';
import { serveur as serveurParDefaut } from '../serveur.js';
import { horloge as horlogeParDefaut } from '../horloge.js';
import { compteConnecte, refus, vueTicket, vuePersonne } from './tickets.js';

/** Statuts comptés dans la charge d'un technicien (RG-AFF-06). */
const STATUTS_CHARGE = Object.freeze(['AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'REOUVERT']);

const parEcheance = (champ) => (a, b) => comparerInstants(a[champ], b[champ]) || a.reference.localeCompare(b.reference);

/**
 * Sélection de Q09 : tickets escaladés, du plus ancien au plus récent
 * (RG-ESC-07). Même fonction pour la file de supervision et pour le compteur
 * « Escaladés » de l'accueil, qui l'ouvre (DF-26).
 * @param {object[]} tickets tickets du magasin (périmètre déjà appliqué)
 * @returns {object[]}
 */
export function selectionnerEscalades(tickets) {
  return tickets.filter((t) => t.escalade).sort(parEcheance('dateEscalade'));
}

/**
 * Décompte de Q10 : tickets actifs par statut et par priorité (RG-TIC-09) ;
 * chaque statut actif et chaque priorité figurent, même à zéro. Même fonction
 * pour la supervision et pour la répartition de l'accueil.
 * @param {object[]} tickets tickets du magasin (périmètre déjà appliqué)
 * @returns {{ total: number, parStatut: { code: string, libelle: string, nombre: number }[],
 *   parPriorite: { code: string, libelle: string, nombre: number }[] }}
 */
export function compterActifs(tickets) {
  const actifs = tickets.filter((t) => estActif(t.statut));
  const compter = (enumeration, champ, codes) =>
    codes.map((code) => ({ code, libelle: enumeration[code], nombre: actifs.filter((t) => t[champ] === code).length }));
  return {
    total: actifs.length,
    parStatut: compter(StatutTicket, 'statut', Object.keys(StatutTicket).filter(estActif)),
    parPriorite: compter(Priorite, 'priorite', Object.keys(Priorite)),
  };
}

/**
 * Sélection de Q11 — charge par technicien (RG-AFF-06, EF-SUP-03, EF-AFF-04) :
 * techniciens actifs, par équipe puis par nom ; affectés, en cours, en
 * attente, rouverts, total, et parmi eux à risque et dépassés. Même fonction
 * pour la supervision et pour la liste de l'affectation (PG-06, DF-33 B3).
 * @param {object} donnees contenu du magasin
 * @param {string} maintenant instant courant
 * @param {number|string|null} [equipeFiltre] équipe à retenir, ou toutes
 * @returns {object[]}
 */
export function chargesTechniciens(donnees, maintenant, equipeFiltre = null) {
  return donnees.utilisateurs
    .filter((u) => u.role === 'TECHNICIEN' && u.actif)
    .filter((u) => equipeFiltre === undefined || equipeFiltre === null || equipeFiltre === '' || String(u.equipeId) === String(equipeFiltre))
    .sort((a, b) => a.equipeId - b.equipeId || a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'))
    .map((u) => {
      const siens = donnees.tickets.filter((t) => t.technicienId === u.id && STATUTS_CHARGE.includes(t.statut));
      const nombre = (statut) => siens.filter((t) => t.statut === statut).length;
      const equipe = donnees.equipes.find((e) => e.id === u.equipeId);
      return {
        technicien: vuePersonne(donnees, u.id),
        equipe: { id: equipe.id, nom: equipe.nom },
        affectes: nombre('AFFECTE'),
        enCours: nombre('EN_COURS'),
        enAttente: nombre('EN_ATTENTE'),
        rouverts: nombre('REOUVERT'),
        total: siens.length,
        aRisque: siens.filter((t) => etatResolution(t, maintenant) === 'A_RISQUE').length,
        depasses: siens.filter((t) => etatResolution(t, maintenant) === 'DEPASSE').length,
      };
    });
}

/**
 * Crée le service de supervision.
 * @param {{ magasin?: object, serveur?: object, horloge?: object }} [dependances]
 */
export function creerServiceSupervision({ magasin = magasinParDefaut, serveur = serveurParDefaut, horloge = horlogeParDefaut } = {}) {
  /**
   * Lecture réservée au responsable : données, instant, tickets du périmètre
   * (toutes les équipes, ou l'équipe demandée).
   */
  function lireSupervision(utilisateur, { equipeId } = {}) {
    const donnees = magasin.lire();
    const u = compteConnecte(donnees, utilisateur);
    if (!peut(u, 'CONSULTER_SUPERVISION')) throw refus('ACCES_REFUSE', '2.4', 'La supervision est réservée au responsable.');
    let tickets = donnees.tickets;
    if (equipeId !== undefined && equipeId !== null && equipeId !== '') {
      const equipe = donnees.equipes.find((e) => String(e.id) === String(equipeId));
      if (!equipe) throw refus('CONDITION_NON_REMPLIE', 'PG-07', 'Cette équipe n’existe pas.', { equipeId: 'Choisissez une équipe existante.' });
      tickets = tickets.filter((t) => t.equipeId === equipe.id);
    }
    return { donnees, tickets, maintenant: horloge.maintenant() };
  }

  /** File de supervision : filtre, tri, objets de vue. */
  function file(utilisateur, options, garder, tri) {
    return selection(utilisateur, options, (tickets, maintenant) => tickets.filter((t) => garder(t, maintenant)).sort(tri));
  }

  /** File de supervision d'après une fonction de sélection (tickets triés). */
  function selection(utilisateur, options, selectionner) {
    return serveur.appeler(() => {
      const { donnees, tickets, maintenant } = lireSupervision(utilisateur, options);
      return selectionner(tickets, maintenant).map((t) => vueTicket(donnees, t, maintenant));
    });
  }

  /**
   * Q06 — Tickets à risque : date d'alerte atteinte, échéance de résolution non
   * dépassée, tickets actifs non suspendus (RG-ECH-05), échéance croissante (RG-ECH-06).
   * @param {{ id: number }} utilisateur responsable
   * @param {{ equipeId?: number }} [options]
   * @returns {Promise<object[]>}
   */
  function ticketsARisque(utilisateur, options) {
    return file(utilisateur, options, (t, m) => estActif(t.statut) && etatResolution(t, m) === 'A_RISQUE', parEcheance('echeanceResolution'));
  }

  /**
   * Q07 — Tickets dépassés : échéance de résolution dépassée, tickets actifs
   * non suspendus (RG-ECH-05), le plus en retard en premier (RG-ECH-06).
   * @param {{ id: number }} utilisateur responsable
   * @param {{ equipeId?: number }} [options]
   * @returns {Promise<object[]>}
   */
  function ticketsDepasses(utilisateur, options) {
    return file(utilisateur, options, (t, m) => estActif(t.statut) && etatResolution(t, m) === 'DEPASSE', parEcheance('echeanceResolution'));
  }

  /**
   * Q08 — Tickets en retard de prise en charge : Nouveau ou Affecté, échéance
   * de prise en charge dépassée (RG-ECH-05), échéance croissante (RG-ECH-06).
   * @param {{ id: number }} utilisateur responsable
   * @param {{ equipeId?: number }} [options]
   * @returns {Promise<object[]>}
   */
  function ticketsEnRetardDePriseEnCharge(utilisateur, options) {
    return file(
      utilisateur,
      options,
      (t, m) => ['NOUVEAU', 'AFFECTE'].includes(t.statut) && etatPriseEnCharge(t, m) === 'DEPASSE',
      parEcheance('echeancePriseEnCharge'),
    );
  }

  /**
   * Q09 — Tickets escaladés, du plus ancien au plus récent (RG-ESC-07,
   * EF-ESC-03) : en tête de la supervision.
   * @param {{ id: number }} utilisateur responsable
   * @param {{ equipeId?: number }} [options]
   * @returns {Promise<object[]>}
   */
  function ticketsEscalades(utilisateur, options) {
    return selection(utilisateur, options, selectionnerEscalades);
  }

  /**
   * Q10 — Nombre de tickets actifs par statut et par priorité (EF-SUP-04,
   * RG-TIC-09). Chaque statut actif et chaque priorité figurent, même à zéro.
   * @param {{ id: number }} utilisateur responsable
   * @param {{ equipeId?: number }} [options]
   * @returns {Promise<{ total: number, parStatut: { code: string, libelle: string, nombre: number }[],
   *   parPriorite: { code: string, libelle: string, nombre: number }[] }>}
   */
  function compterTicketsActifs(utilisateur, options) {
    return serveur.appeler(() => compterActifs(lireSupervision(utilisateur, options).tickets));
  }

  /**
   * Q11 — Charge par technicien (RG-AFF-06, EF-SUP-03, EF-AFF-04) : affectés,
   * en cours, en attente, rouverts, total, et parmi eux à risque et dépassés.
   * Techniciens actifs, par équipe puis par nom.
   * @param {{ id: number }} utilisateur responsable
   * @param {{ equipeId?: number }} [options]
   * @returns {Promise<object[]>}
   */
  function chargeParTechnicien(utilisateur, options) {
    return serveur.appeler(() => {
      const { donnees, maintenant } = lireSupervision(utilisateur, options);
      return chargesTechniciens(donnees, maintenant, options?.equipeId);
    });
  }

  /**
   * Q17 — Tickets résolus dont le délai de validation est échu (RG-CLO-07,
   * EF-CLO-03), du plus ancien au plus récent : à clôturer d'office (T10).
   * @param {{ id: number }} utilisateur responsable
   * @param {{ equipeId?: number }} [options]
   * @returns {Promise<object[]>} lignes, avec la limite de validation
   */
  function ticketsValidationEchue(utilisateur, options) {
    return serveur.appeler(() => {
      const { donnees, tickets, maintenant } = lireSupervision(utilisateur, options);
      const contexte = { maintenant, parametres: donnees.parametres };
      return tickets
        .filter((t) => t.statut === 'RESOLU' && delaiValidationEchu(t, contexte))
        .sort(parEcheance('dateResolution'))
        .map((t) => {
          const limite = limiteValidation(t, contexte);
          return { ...vueTicket(donnees, t, maintenant), limiteValidation: limite, limiteValidationTexte: formaterDateHeure(limite) };
        });
    });
  }

  return Object.freeze({
    ticketsARisque,
    ticketsDepasses,
    ticketsEnRetardDePriseEnCharge,
    ticketsEscalades,
    compterTicketsActifs,
    chargeParTechnicien,
    ticketsValidationEchue,
  });
}

const service = creerServiceSupervision();

export const {
  ticketsARisque,
  ticketsDepasses,
  ticketsEnRetardDePriseEnCharge,
  ticketsEscalades,
  compterTicketsActifs,
  chargeParTechnicien,
  ticketsValidationEchue,
} = service;
