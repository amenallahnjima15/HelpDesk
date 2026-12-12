// rapports.js — client du reporting côté application A (PG-08, EF-RPT-07,
// décision DF-35 C).
//
// Préfigure RapportServlet et le client HTTP de l'application A vers
// l'application B (reporting.js) :
// - accès réservé au responsable (2.4), contrôlé par le serveur de A ;
// - période contrôlée avant tout appel (PG-08) : une période refusée
//   n'interroge pas le reporting ;
// - un appel au reporting par bloc affiché (E8) : synthèse, respect par
//   priorité, charge, tickets à risque, volumes (C) ;
// - délai de 3 secondes (PG-08, B3) : au-delà, ou si B est arrêtée, l'erreur
//   devient REPORTING_INDISPONIBLE, message « Service de reporting
//   indisponible », sans détail technique ; le reste de A n'en dépend pas (TF-31) ;
// - mise en forme : taux « 82,9 % », délais « 10 h 12 », « — » sans valeur.
// Le délai est une minuterie (setTimeout), pas une lecture de l'heure.

import { Priorite, StatutTicket, TypeTicket, EtatSla } from '../../domaine/enumerations.js';
import { peut } from '../../domaine/permissions.js';
import { periodeGlissante, PERIODES_RAPIDES } from '../../domaine/sla.js';
import { formaterDateHeure, formaterDuree, libelleTempsRestant } from '../../noyau/format.js';
import { magasin as magasinParDefaut } from '../donnees/magasin.js';
import { serveur as serveurParDefaut } from '../serveur.js';
import { horloge as horlogeParDefaut } from '../horloge.js';
import { changements as changementsParDefaut } from '../changements.js';
import { compteConnecte, refus } from './tickets.js';
import { creerServiceReporting, controlerPeriode, MESSAGES_PERIODE } from './reporting.js';

export { MESSAGES_PERIODE };

/** Délai d'attente de l'application B (PG-08). */
export const DELAI_REPORTING_MS = 3000;

/** Message d'indisponibilité de B (PG-08), sans détail technique. */
export const MESSAGE_REPORTING_INDISPONIBLE = 'Service de reporting indisponible';

/** Valeur absente (PG-08) : un tiret. */
export const SANS_VALEUR = '—';

const ESPACE = String.fromCodePoint(0xa0);
const UNE_DECIMALE = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Taux -> « 82,9 % » ; null -> « — » (PG-08). */
export function texteTaux(taux) {
  return taux === null || taux === undefined ? SANS_VALEUR : `${UNE_DECIMALE.format(taux)}${ESPACE}%`;
}

/** Délai en minutes -> « 10 h 12 », « 47 min » ; null -> « — » (ENF-ERG-07). */
export function texteDelai(minutes) {
  return minutes === null || minutes === undefined ? SANS_VALEUR : formaterDuree(minutes);
}

/** Erreur d'indisponibilité de B, telle que la page la reçoit. */
function indisponible() {
  return { code: 'REPORTING_INDISPONIBLE', regle: 'PG-08', message: MESSAGE_REPORTING_INDISPONIBLE };
}

/* ---------- Vue (mise en forme pure des réponses du 8.5) ---------- */

/** Bandeau et mesures de la synthèse (B5). */
export function vueSynthese(s) {
  return {
    compteurs: [
      { cle: 'ticketsCrees', libelle: 'Créés', nombre: s.ticketsCrees },
      { cle: 'ticketsResolus', libelle: 'Résolus', nombre: s.ticketsResolus },
      { cle: 'ticketsClos', libelle: 'Clos', nombre: s.ticketsClos },
      { cle: 'ticketsAnnules', libelle: 'Annulés', nombre: s.ticketsAnnules },
      { cle: 'ticketsRouverts', libelle: 'Rouverts', nombre: s.ticketsRouverts },
      { cle: 'stockOuvert', libelle: 'Stock ouvert', nombre: s.stockOuvert },
    ],
    mesures: [
      { cle: 'tauxRespectPriseEnCharge', libelle: 'Respect de la prise en charge', valeur: s.tauxRespectPriseEnCharge, texte: texteTaux(s.tauxRespectPriseEnCharge) },
      { cle: 'tauxRespectResolution', libelle: 'Respect de la résolution', valeur: s.tauxRespectResolution, texte: texteTaux(s.tauxRespectResolution) },
      { cle: 'delaiMoyenPriseEnChargeMin', libelle: 'Délai moyen de prise en charge', valeur: s.delaiMoyenPriseEnChargeMin, texte: texteDelai(s.delaiMoyenPriseEnChargeMin) },
      { cle: 'delaiMoyenResolutionMin', libelle: 'Délai moyen de résolution', valeur: s.delaiMoyenResolutionMin, texte: texteDelai(s.delaiMoyenResolutionMin) },
    ],
  };
}

/** Lignes du respect par priorité (B5). */
export function vuePriorites(lignes) {
  return lignes.map((l) => ({
    ...l,
    libelle: Priorite[l.priorite],
    delaiCibleTexte: texteDelai(l.delaiCibleResolutionMin),
    tauxTexte: texteTaux(l.tauxRespectResolution),
    delaiMoyenTexte: texteDelai(l.delaiMoyenResolutionMin),
  }));
}

/**
 * Anneau « Respect de la résolution » (refonte R9) : parts = somme, sur les
 * priorités rendues par /indicateurs/sla-par-priorite, des tickets résolus dans
 * le délai et hors délai ; centre = tauxRespectResolution rendu tel quel par
 * /indicateurs/synthese (8.5, 8.6, même période). Aucun taux calculé ici.
 * @param {{ resolusDansDelai: number, resolusHorsDelai: number }[]} lignes
 * @param {{ tauxRespectResolution: number|null }} synthese
 */
export function vueRespect(lignes, synthese) {
  const dansDelai = lignes.reduce((s, l) => s + l.resolusDansDelai, 0);
  const horsDelai = lignes.reduce((s, l) => s + l.resolusHorsDelai, 0);
  const valeur = synthese.tauxRespectResolution ?? null;
  return { dansDelai, horsDelai, total: dansDelai + horsDelai, taux: valeur, texte: texteTaux(valeur) };
}

/** Lignes des tickets à risque et dépassés (B5). */
export function vueARisque(lignes) {
  return lignes.map((l) => ({
    ...l,
    prioriteLibelle: Priorite[l.priorite],
    statutLibelle: StatutTicket[l.statut],
    etatLibelle: EtatSla[l.etatResolution],
    technicienTexte: l.technicien ?? 'Non affecté',
    echeanceTexte: formaterDateHeure(l.echeanceResolution),
    tempsTexte: libelleTempsRestant(l.minutesRestantes),
  }));
}

/** Lignes des volumes par catégorie (C). */
export function vueVolumes(lignes) {
  return lignes.map((l) => ({ ...l, typeLibelle: TypeTicket[l.type] ?? l.type, partTexte: texteTaux(l.part) }));
}

/* ---------- Service ---------- */

/**
 * Crée le client du reporting.
 * @param {{ magasin?: object, serveur?: object, horloge?: object, changements?: object,
 *   reporting?: object, delaiMs?: number,
 *   minuterie?: { programmer: (f: () => void, ms: number) => unknown, annuler: (id: unknown) => void } }} [dependances]
 */
export function creerServiceRapports({
  magasin = magasinParDefaut,
  serveur = serveurParDefaut,
  horloge = horlogeParDefaut,
  changements = changementsParDefaut,
  reporting = null,
  delaiMs = DELAI_REPORTING_MS,
  minuterie = { programmer: (f, ms) => setTimeout(f, ms), annuler: (id) => clearTimeout(id) },
} = {}) {
  const b = reporting ?? creerServiceReporting({ magasin, serveur, horloge });

  /**
   * Période demandée par la page (PG-08) : valeurs à écrire dans le
   * formulaire (par défaut, les trente derniers jours) et erreurs à afficher
   * près des champs. Contrôle fait avant tout appel au reporting.
   * @param {{ du?: string|null, au?: string|null }} filtres paramètres GET
   */
  function periodeDemandee(filtres = {}) {
    return controlerPeriode(filtres, horloge.maintenant());
  }

  /**
   * Raccourcis de période (refonte R9, PG-08) : 7, 30 et 90 jours glissants
   * jusqu'à aujourd'hui (domaine/sla.js:periodeGlissante), chacun lien GET
   * vers la même page (du, au) ; « 30 j » est la période par défaut du 8.5.
   * Le reporting gère déjà toute période valide : rien de nouveau n'est demandé à B.
   * @returns {{ jours: number, du: string, au: string }[]}
   */
  function periodesRapides() {
    const maintenant = horloge.maintenant();
    return PERIODES_RAPIDES.map((jours) => ({ jours, ...periodeGlissante(maintenant, jours) }));
  }

  /** Attente bornée à `delaiMs` ; au-delà, REPORTING_INDISPONIBLE (PG-08). */
  function avecDelai(operation) {
    return new Promise((resoudre, rejeter) => {
      let fini = false;
      const id = minuterie.programmer(() => {
        if (fini) return;
        fini = true;
        rejeter(indisponible());
      }, delaiMs);
      operation().then(
        (valeur) => {
          if (fini) return;
          fini = true;
          minuterie.annuler(id);
          resoudre(valeur);
        },
        (erreur) => {
          if (fini) return;
          fini = true;
          minuterie.annuler(id);
          // B arrêtée (503) : même message que le délai dépassé, sans détail.
          rejeter(erreur?.code === 'REPORTING_INDISPONIBLE' ? indisponible() : erreur);
        },
      );
    });
  }

  /**
   * Rapports SLA d'une période (PG-08, CU-12), lus dans l'application B à
   * chaque affichage : un appel par bloc (E8), délai de 3 secondes.
   * Réglage « complementaires » décoché (DF-06, DF-41) : { masquee: true },
   * sans appel au reporting.
   * @param {{ id: number }} utilisateur responsable
   * @param {{ du?: string|null, au?: string|null }} [filtres] paramètres GET
   * @returns {Promise<object>} rejetée avec ACCES_REFUSE, PERIODE_INVALIDE,
   *   REPORTING_INDISPONIBLE ou SERVEUR_INDISPONIBLE
   */
  function lireRapports(utilisateur, filtres = {}) {
    return avecDelai(async () => {
      // Requête à l'application A (RapportServlet) : accès et période.
      const acces = await serveur.appeler(() => {
        const donnees = magasin.lire();
        const u = compteConnecte(donnees, utilisateur);
        if (!peut(u, 'CONSULTER_SUPERVISION')) throw refus('ACCES_REFUSE', '2.4', 'Les rapports SLA sont réservés au responsable.');
        if (magasin.reglages.lire().complementaires === false) return { masquee: true };
        const p = controlerPeriode(filtres, horloge.maintenant());
        if (p.erreurs.du || p.erreurs.au) throw { code: 'PERIODE_INVALIDE', regle: 'PG-08', message: 'Période invalide.', champs: p.erreurs };
        return { masquee: false, periode: { du: p.du, au: p.au } };
      });
      if (acces.masquee) return { masquee: true };
      const { du, au } = acces.periode;
      // Un appel par bloc affiché (E8), en parallèle.
      const [synthese, priorites, charge, aRisque, volumes] = await Promise.all([
        b.synthese(du, au),
        b.slaParPriorite(du, au),
        b.chargeTechniciens(),
        b.ticketsARisque(),
        b.volumesParCategorie(du, au),
      ]);
      const calculeLe = horloge.maintenant();
      return {
        masquee: false,
        periode: { du, au },
        brut: { synthese, slaParPriorite: priorites, chargeTechniciens: charge, ticketsARisque: aRisque, volumesParCategorie: volumes },
        synthese: vueSynthese(synthese),
        priorites: vuePriorites(priorites),
        respect: vueRespect(priorites, synthese),
        charge,
        aRisque: vueARisque(aRisque),
        volumes: vueVolumes(volumes),
        calculeLe,
        calculeLeTexte: formaterDateHeure(calculeLe),
      };
    });
  }

  /**
   * Prévient la page d'un changement de réglage (fonctions complémentaires,
   * pannes) : la page se relit.
   * @param {(origine: string) => void} rappel
   * @returns {() => void}
   */
  function surveillerChangements(rappel) {
    return changements.ecouter(rappel);
  }

  return Object.freeze({ periodeDemandee, periodesRapides, lireRapports, surveillerChangements });
}

const service = creerServiceRapports();

export const { periodeDemandee, periodesRapides, lireRapports, surveillerChangements } = service;
