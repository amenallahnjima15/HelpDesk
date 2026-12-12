// supervision.js — service simulé de la supervision (PG-07, EF-SUP-02 à 04).
//
// Réservé au responsable (matrice 2.4 : « Consulter la supervision »). Tout
// est calculé à la lecture, à l'instant de l'horloge (RG-ECH-01) : avancer
// l'horloge déplace les tickets d'une file à l'autre sans rien écrire.
// Filtre facultatif par équipe (PG-07), qui doit exister.
//
// Requêtes du catalogue 7.6 servies ici : Q06, Q07, Q08, Q09, Q10, Q11, Q17.
// Chaque requête a sa sélection pure (selectionner…), partagée par la
// fonction de la requête et par tableauSupervision (PG-07, DF-34), qui les
// sert toutes en un seul appel au serveur (E8).

import { StatutTicket, Priorite, EtatSla, estActif } from '../../domaine/enumerations.js';
import {
  etatResolution, etatPriseEnCharge, comparerInstants, tempsRestant, dureeMinutes, tauxRespectParJour, actifsParEquipe,
} from '../../domaine/sla.js';
import { delaiValidationEchu, limiteValidation, evaluerActions } from '../../domaine/cycle-de-vie.js';
import { peut } from '../../domaine/permissions.js';
import { formaterDateHeure, formaterDuree, libelleTempsRestant } from '../../noyau/format.js';
import { adresseDeListe } from '../../noyau/adresse.js';
import { magasin as magasinParDefaut } from '../donnees/magasin.js';
import { contexteDomaine } from '../donnees/jeu-demonstration.js';
import { serveur as serveurParDefaut } from '../serveur.js';
import { horloge as horlogeParDefaut } from '../horloge.js';
import { changements as changementsParDefaut } from '../changements.js';
import { compteConnecte, refus, vueTicket } from './tickets.js';
import { chargesTechniciens } from './selections.js';

/** Sélection de Q11, définie dans selections.js (sans cycle d'import). */
export { chargesTechniciens };

/** Lignes affichées par file (PG-07, ENF-PER-02) ; au-delà, lien vers la liste complète. */
export const LIGNES_PAR_FILE = 20;

/** Adresse de la page de supervision (PG-07). */
export const ADRESSE_SUPERVISION = '/app/supervision';

/** Message d'une équipe inconnue dans le filtre (DF-34 B7). */
export const MESSAGE_EQUIPE_INCONNUE = 'Équipe inconnue : toutes les équipes sont affichées.';

/** Statuts actifs, dans l'ordre de l'énumération (RG-TIC-09). */
const STATUTS_ACTIFS = Object.freeze(Object.keys(StatutTicket).filter(estActif));

const parEcheance = (champ) => (a, b) => comparerInstants(a[champ], b[champ]) || a.reference.localeCompare(b.reference);

/* ---------- Sélections pures, une par requête ---------- */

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

/** Sélection de Q08 : Nouveau ou Affecté, échéance de prise en charge dépassée (RG-ECH-05, RG-ECH-06). */
export function selectionnerRetardPriseEnCharge(tickets, maintenant) {
  return tickets
    .filter((t) => ['NOUVEAU', 'AFFECTE'].includes(t.statut) && etatPriseEnCharge(t, maintenant) === 'DEPASSE')
    .sort(parEcheance('echeancePriseEnCharge'));
}

/** Sélection de Q06 : actifs non suspendus, alerte atteinte, échéance non dépassée (RG-ECH-05, RG-ECH-06). */
export function selectionnerARisque(tickets, maintenant) {
  return tickets.filter((t) => estActif(t.statut) && etatResolution(t, maintenant) === 'A_RISQUE').sort(parEcheance('echeanceResolution'));
}

/** Sélection de Q07 : actifs non suspendus, échéance de résolution dépassée, le plus en retard en premier. */
export function selectionnerDepasses(tickets, maintenant) {
  return tickets.filter((t) => estActif(t.statut) && etatResolution(t, maintenant) === 'DEPASSE').sort(parEcheance('echeanceResolution'));
}

/**
 * Tickets non affectés (EF-SUP-02) : statut Nouveau, donc sans technicien ;
 * par échéance de prise en charge croissante (RG-ECH-06). C'est la sélection
 * de la liste « Tous les tickets » filtrée sur Nouveau (Q16).
 */
export function selectionnerNonAffectes(tickets) {
  return tickets.filter((t) => t.statut === 'NOUVEAU').sort(parEcheance('echeancePriseEnCharge'));
}

/**
 * Sélection de Q17 : résolus dont le délai de validation est échu
 * (RG-CLO-07), du plus ancien au plus récent.
 * @param {object[]} tickets
 * @param {{ maintenant: string, parametres?: object }} contexte
 */
export function selectionnerValidationsEchues(tickets, contexte) {
  return tickets.filter((t) => t.statut === 'RESOLU' && delaiValidationEchu(t, contexte)).sort(parEcheance('dateResolution'));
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
    parStatut: compter(StatutTicket, 'statut', STATUTS_ACTIFS),
    parPriorite: compter(Priorite, 'priorite', Object.keys(Priorite)),
  };
}

/**
 * Tableau croisé de Q10 (DF-34 B2) : une ligne par statut actif, une colonne
 * par priorité, totaux de ligne et de colonne. Chaque nombre non nul a
 * l'adresse de la liste « Tous les tickets » qui le contient (DF-26).
 * @param {object[]} tickets tickets du périmètre
 * @param {number|null} equipe équipe filtrée, reportée dans les adresses
 */
export function croiserActifs(tickets, equipe = null) {
  const actifs = tickets.filter((t) => estActif(t.statut));
  const priorites = Object.keys(Priorite);
  const adresse = (statuts, prios, nombre) => (nombre > 0 ? adresseDeListe({ vue: 'tous', statuts, priorites: prios, equipe }) : null);
  const lignes = STATUTS_ACTIFS.map((statut) => {
    const cellules = priorites.map((priorite) => {
      const nombre = actifs.filter((t) => t.statut === statut && t.priorite === priorite).length;
      return { priorite, nombre, adresse: adresse([statut], [priorite], nombre) };
    });
    const total = cellules.reduce((s, c) => s + c.nombre, 0);
    return { statut, libelle: StatutTicket[statut], cellules, total, adresse: adresse([statut], [], total) };
  });
  // Totaux de colonne : les statuts actifs sont repris dans l'adresse, pour
  // que la liste ne compte pas les tickets clos ou annulés de cette priorité.
  const totaux = priorites.map((priorite) => {
    const nombre = actifs.filter((t) => t.priorite === priorite).length;
    return { priorite, libelle: Priorite[priorite], nombre, adresse: adresse(STATUTS_ACTIFS, [priorite], nombre) };
  });
  return { lignes, totaux, total: actifs.length, adresseTotal: adresse(STATUTS_ACTIFS, [], actifs.length) };
}

/* ---------- Graphiques de PG-07 (refonte 9 écrans, référence « Supervision ») ---------- */

const jourCourt = (jour) => `${jour.slice(8, 10)}/${jour.slice(5, 7)}`;
const jourLong = (jour) => `${jourCourt(jour)}/${jour.slice(0, 4)}`;

/**
 * Graphiques de la supervision, sur les tickets du périmètre (filtre d'équipe
 * compris) : taux de respect de la résolution par jour des 7 derniers jours
 * (D-05 : null pour un jour sans ticket résolu, trou dans la courbe) et
 * tickets actifs par équipe (RG-TIC-09). Aucune tendance (D-03).
 * @param {object} donnees magasin (noms des équipes)
 * @param {object[]} tickets tickets du périmètre
 * @param {string} maintenant
 */
export function graphiquesSupervision(donnees, tickets, maintenant) {
  const jours = tauxRespectParJour(tickets, maintenant);
  const nomEquipe = (id) => donnees.equipes.find((e) => e.id === id)?.nom ?? `Équipe ${id}`;
  const parEquipe = actifsParEquipe(tickets).map((p) => ({ ...p, nom: nomEquipe(p.equipeId) }));
  return {
    respect: {
      jours: jours.map((j) => ({ ...j, libelle: jourCourt(j.jour) })),
      du: jourLong(jours[0].jour),
      au: jourLong(jours.at(-1).jour),
      resolus: jours.reduce((s, j) => s + j.resolus, 0),
    },
    parEquipe,
    actifs: parEquipe.reduce((s, p) => s + p.nombre, 0),
  };
}

/* ---------- Files de PG-07 (DF-34 B1, B3, B4) ---------- */

/**
 * Les six files, dans l'ordre de la page (B1) : ancre, titre, engagement
 * affiché, action, fonction complémentaire (B8) et filtres de la liste
 * complète /app/tickets (null : file entière sur la page, paramètre file).
 */
export const FILES = Object.freeze([
  { cle: 'escalades', titre: 'Escaladés', engagement: 'resolution', action: null, complementaire: true, liste: { escalade: true } },
  { cle: 'retard-prise-en-charge', titre: 'En retard de prise en charge', engagement: 'priseEnCharge', action: 'affecter', complementaire: false, liste: null },
  { cle: 'a-risque', titre: 'À risque', engagement: 'resolution', action: null, complementaire: false, liste: { etatSla: 'A_RISQUE' } },
  { cle: 'depasses', titre: 'Dépassés', engagement: 'resolution', action: null, complementaire: false, liste: { etatSla: 'DEPASSE' } },
  { cle: 'non-affectes', titre: 'Non affectés', engagement: 'priseEnCharge', action: 'affecter', complementaire: false, liste: { statuts: ['NOUVEAU'] } },
  { cle: 'validations-echues', titre: 'Résolus dont la validation est échue', engagement: 'validation', action: 'cloturerOffice', complementaire: true, liste: null },
].map((f) => Object.freeze(f)));

/** Clés des files affichables en entier sur la page (paramètre file, B3). */
export const FILES_ENTIERES = Object.freeze(FILES.filter((f) => f.liste === null).map((f) => f.cle));

/**
 * Adresse de la page de supervision (B3, B7) : équipe filtrée, file entière
 * et ancre de cette file.
 * @param {{ equipe?: number|null, file?: string|null }} [p]
 */
export function adresseSupervision({ equipe = null, file = null } = {}) {
  const q = new URLSearchParams();
  if (equipe !== null && equipe !== undefined) q.append('equipe', String(equipe));
  if (file) q.append('file', file);
  const requete = q.toString();
  return `${ADRESSE_SUPERVISION}${requete ? `?${requete}` : ''}${file ? `#${file}` : ''}`;
}

/** Engagement affiché dans une ligne de file (B4) : échéance, état, temps, jauge compacte. */
function engagementDeLigne(ticket, ligne, type, contexte) {
  if (type === 'validation') {
    // Délai de validation (RG-CLO-07) : de la résolution à la limite.
    const limite = limiteValidation(ticket, contexte);
    const delai = dureeMinutes(ticket.dateResolution, limite);
    const reste = tempsRestant(limite, contexte.maintenant);
    const etat = reste < 0 ? 'DEPASSE' : 'DANS_LES_DELAIS';
    return {
      libelle: 'Limite de validation',
      echeanceTexte: formaterDateHeure(limite),
      etat,
      etatLibelle: EtatSla[etat],
      tempsTexte: libelleTempsRestant(reste),
      jauge: { consomme: delai > 0 ? (delai - reste) / delai : 1, seuil: null, segmentsSuspendus: [] },
    };
  }
  const prise = type === 'priseEnCharge';
  const e = prise ? ligne.priseEnCharge : ligne.resolution;
  const delai = prise ? ticket.delaiPriseEnChargeMin : ticket.delaiResolutionMin;
  const reste = e.tempsRestantMin;
  // Repère d'alerte : résolution seulement (RG-SLA-05) ; la prise en charge n'en a pas.
  const seuil = prise ? null : (delai ? 1 - dureeMinutes(ticket.dateAlerteResolution, ticket.echeanceResolution) / delai : 0.8);
  return {
    libelle: prise ? 'Prise en charge' : 'Résolution',
    echeanceTexte: e.echeanceTexte,
    etat: e.etat,
    etatLibelle: e.etatLibelle,
    tempsTexte: e.tempsRestantTexte ?? '',
    jauge: { consomme: delai && reste !== null ? (delai - reste) / delai : 0, seuil, segmentsSuspendus: [] },
  };
}

/** Durée d'une politique en lecture (B6) : « 30 min » ou « 4 h (240 min) ». */
const minutes = new Intl.NumberFormat('fr-FR');
const texteDelai = (min) => (min < 60 ? `${min} min` : `${formaterDuree(min)} (${minutes.format(min)} min)`);

/* ---------- Service ---------- */

/**
 * Crée le service de supervision.
 * @param {{ magasin?: object, serveur?: object, horloge?: object, changements?: object }} [dependances]
 */
export function creerServiceSupervision({
  magasin = magasinParDefaut, serveur = serveurParDefaut, horloge = horlogeParDefaut, changements = changementsParDefaut,
} = {}) {
  /** Compte connecté, s'il peut consulter la supervision (2.4). */
  function responsable(donnees, utilisateur) {
    const u = compteConnecte(donnees, utilisateur);
    if (!peut(u, 'CONSULTER_SUPERVISION')) throw refus('ACCES_REFUSE', '2.4', 'La supervision est réservée au responsable.');
    return u;
  }

  /**
   * Lecture réservée au responsable : données, instant, tickets du périmètre
   * (toutes les équipes, ou l'équipe demandée, qui doit exister).
   */
  function lireSupervision(utilisateur, { equipeId } = {}) {
    const donnees = magasin.lire();
    responsable(donnees, utilisateur);
    let tickets = donnees.tickets;
    if (equipeId !== undefined && equipeId !== null && equipeId !== '') {
      const equipe = donnees.equipes.find((e) => String(e.id) === String(equipeId));
      if (!equipe) throw refus('CONDITION_NON_REMPLIE', 'PG-07', 'Cette équipe n’existe pas.', { equipeId: 'Choisissez une équipe existante.' });
      tickets = tickets.filter((t) => t.equipeId === equipe.id);
    }
    return { donnees, tickets, maintenant: horloge.maintenant() };
  }

  /** File d'après sa sélection pure : objets de vue. */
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
    return selection(utilisateur, options, selectionnerARisque);
  }

  /**
   * Q07 — Tickets dépassés : échéance de résolution dépassée, tickets actifs
   * non suspendus (RG-ECH-05), le plus en retard en premier (RG-ECH-06).
   * @param {{ id: number }} utilisateur responsable
   * @param {{ equipeId?: number }} [options]
   * @returns {Promise<object[]>}
   */
  function ticketsDepasses(utilisateur, options) {
    return selection(utilisateur, options, selectionnerDepasses);
  }

  /**
   * Q08 — Tickets en retard de prise en charge : Nouveau ou Affecté, échéance
   * de prise en charge dépassée (RG-ECH-05), échéance croissante (RG-ECH-06).
   * @param {{ id: number }} utilisateur responsable
   * @param {{ equipeId?: number }} [options]
   * @returns {Promise<object[]>}
   */
  function ticketsEnRetardDePriseEnCharge(utilisateur, options) {
    return selection(utilisateur, options, selectionnerRetardPriseEnCharge);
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
      return selectionnerValidationsEchues(tickets, contexte).map((t) => {
        const limite = limiteValidation(t, contexte);
        return { ...vueTicket(donnees, t, maintenant), limiteValidation: limite, limiteValidationTexte: formaterDateHeure(limite) };
      });
    });
  }

  /**
   * Page de supervision (PG-07, DF-34), en un seul appel au serveur : Q06 à
   * Q11 et Q17 (E8). Compteurs croisés statut × priorité, six files (au plus
   * 20 lignes chacune, sauf la file demandée en entier par le paramètre file),
   * charge par technicien, politiques SLA en vigueur, équipes du filtre.
   * Équipe inconnue : filtre non appliqué, message (B7). Responsable seulement.
   * File complémentaire demandée en entier, réglage C décoché (DF-41) :
   * { masquee: true, file: { cle, titre }, adresseRetour } et rien d'autre.
   * @param {{ id: number }} utilisateur
   * @param {{ equipe?: string|number|null, file?: string|null }} [filtres] paramètres GET
   * @returns {Promise<object>}
   */
  function tableauSupervision(utilisateur, filtres = {}) {
    return serveur.appeler(() => {
      const donnees = magasin.lire();
      const u = responsable(donnees, utilisateur);
      const maintenant = horloge.maintenant();
      const contexte = { maintenant, parametres: donnees.parametres };
      const contexteActions = contexteDomaine(donnees, maintenant);

      // Filtre par équipe (B7) : appliqué seulement si l'équipe existe.
      const brut = filtres.equipe === undefined || filtres.equipe === null ? '' : String(filtres.equipe).trim();
      const equipe = brut === '' ? null : donnees.equipes.find((e) => String(e.id) === brut) ?? null;
      const equipeId = equipe?.id ?? null;
      const tickets = equipeId === null ? donnees.tickets : donnees.tickets.filter((t) => t.equipeId === equipeId);
      const fileEntiere = FILES_ENTIERES.includes(filtres.file) ? filtres.file : null;

      // DF-41 : file complémentaire ouverte en entier par son adresse, réglage
      // « complementaires » décoché : titre de la file et retour seulement ; le
      // rôle a été contrôlé avant (DF-06 masque, n'interdit pas).
      const demandee = FILES.find((f) => f.cle === fileEntiere);
      if (demandee?.complementaire && magasin.reglages.lire().complementaires === false) {
        return { masquee: true, file: { cle: demandee.cle, titre: demandee.titre }, adresseRetour: adresseSupervision({ equipe: equipeId }) };
      }

      const selections = {
        escalades: selectionnerEscalades(tickets),
        'retard-prise-en-charge': selectionnerRetardPriseEnCharge(tickets, maintenant),
        'a-risque': selectionnerARisque(tickets, maintenant),
        depasses: selectionnerDepasses(tickets, maintenant),
        'non-affectes': selectionnerNonAffectes(tickets),
        'validations-echues': selectionnerValidationsEchues(tickets, contexte),
      };

      const files = FILES.map((f) => {
        const tous = selections[f.cle];
        const entiere = fileEntiere === f.cle;
        const lignes = (entiere ? tous : tous.slice(0, LIGNES_PAR_FILE)).map((t) => {
          const ligne = vueTicket(donnees, t, maintenant);
          // Action proposée seulement si le domaine la permet (RG-STA-06).
          const permise = f.action !== null
            && evaluerActions(t, u, contexteActions).find((a) => a.action === f.action)?.permise === true;
          return {
            reference: ligne.reference,
            titre: ligne.titre,
            priorite: ligne.priorite,
            prioriteLibelle: ligne.prioriteLibelle,
            statut: ligne.statut,
            statutLibelle: ligne.statutLibelle,
            equipe: ligne.equipe,
            technicien: ligne.technicien ? ligne.technicien.nomComplet : null,
            escalade: ligne.escalade,
            engagement: engagementDeLigne(t, ligne, f.engagement, contexte),
            action: permise ? f.action : null,
          };
        });
        const nombre = tous.length;
        let lien = null;
        if (nombre > 0 && f.liste) {
          lien = { texte: nombre === 1 ? 'Voir le ticket' : `Voir les ${nombre} tickets`, adresse: adresseDeListe({ vue: 'tous', ...f.liste, equipe: equipeId }) };
        } else if (nombre > LIGNES_PAR_FILE && !entiere) {
          lien = { texte: `Afficher les ${nombre} tickets`, adresse: adresseSupervision({ equipe: equipeId, file: f.cle }) };
        }
        return { cle: f.cle, ancre: f.cle, titre: f.titre, complementaire: f.complementaire, nombre, entiere, lignes, lien };
      });

      const politiques = Object.keys(Priorite).map((priorite) => {
        const p = donnees.politiquesSla.find((x) => x.priorite === priorite);
        return {
          priorite,
          libelle: Priorite[priorite],
          delaiPriseEnChargeMin: p.delaiPriseEnChargeMin,
          delaiResolutionMin: p.delaiResolutionMin,
          seuilAlertePct: p.seuilAlertePct,
          priseEnChargeTexte: texteDelai(p.delaiPriseEnChargeMin),
          resolutionTexte: texteDelai(p.delaiResolutionMin),
          seuilTexte: `${p.seuilAlertePct} %`,
        };
      });

      return {
        filtre: {
          equipe: equipeId,
          equipeNom: equipe?.nom ?? null,
          message: brut !== '' && equipe === null ? MESSAGE_EQUIPE_INCONNUE : null,
        },
        equipes: [...donnees.equipes].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map((e) => ({ id: e.id, nom: e.nom })),
        fileEntiere,
        compteurs: croiserActifs(tickets, equipeId),
        graphiques: graphiquesSupervision(donnees, tickets, maintenant),
        files,
        charge: chargesTechniciens(donnees, maintenant, equipeId),
        politiques,
        calculeLe: maintenant,
        calculeLeTexte: formaterDateHeure(maintenant),
      };
    });
  }

  /**
   * Prévient la page d'un changement de données, d'horloge ou de réglage (B9),
   * comme l'accueil : la supervision se recalcule sans rechargement.
   * @param {(origine: string) => void} rappel
   * @returns {() => void} fonction qui arrête l'écoute
   */
  function surveillerChangements(rappel) {
    return changements.ecouter(rappel);
  }

  return Object.freeze({
    ticketsARisque,
    ticketsDepasses,
    ticketsEnRetardDePriseEnCharge,
    ticketsEscalades,
    compterTicketsActifs,
    chargeParTechnicien,
    ticketsValidationEchue,
    tableauSupervision,
    surveillerChangements,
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
  tableauSupervision,
  surveillerChangements,
} = service;
