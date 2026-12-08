// validation.js — contrôles de saisie des formulaires (limites du cahier).
//
// Chaque validateur renvoie { valide, erreurs: { champ: message } }, messages
// en français, un par champ fautif (ENF-ERG-03). Les mêmes contrôles seront
// refaits par les services Java (RG-STA-06).
//
// Choix de la maquette : la longueur d'un texte est comptée après suppression
// des espaces de début et de fin, en caractères Unicode (un caractère accentué
// ou un emoji compte pour un). Le cahier ne précise pas ce point.
// Couche domaine : fonctions pures (DF-16).

import { Impact, Urgence, MotifAttente, MotifAnnulation, TypeIntervention, estCode } from './enumerations.js';
import { estInstant, comparerInstants, validerPolitiques } from './sla.js';

/* ---------- Outils ---------- */

/**
 * Longueur retenue pour les limites du cahier (RG-TIC-02, RG-COM-01…) : texte
 * sans espaces de début et de fin, en caractères Unicode (choix de la maquette).
 */
export function longueurSaisie(valeur) {
  return [...String(valeur ?? '').trim()].length;
}

/** « 4000 » -> « 4 000 » (espace fine insécable, comme les compteurs de saisie). */
function nombre(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function resultat(erreurs) {
  return { valide: Object.keys(erreurs).length === 0, erreurs };
}

/** Contrôle d'un texte obligatoire de min à max caractères ; écrit l'erreur éventuelle. */
function texte(erreurs, champ, valeur, min, max, nom) {
  const n = longueurSaisie(valeur);
  if (n === 0) erreurs[champ] = `${nom} est obligatoire.`;
  else if (n < min || n > max) {
    erreurs[champ] = `${nom} doit compter de ${nombre(min)} à ${nombre(max)} caractères (${nombre(n)} actuellement).`;
  }
}

/** Contrôle d'un entier de min à max ; accepte un nombre ou une chaîne de chiffres (saisie de formulaire). */
function entier(valeur) {
  if (typeof valeur === 'number') return Number.isInteger(valeur) ? valeur : null;
  if (typeof valeur === 'string' && /^\s*-?\d+\s*$/.test(valeur)) return Number(valeur);
  return null;
}

/* ---------- Tickets ---------- */

export const LIMITES = Object.freeze({
  titre: Object.freeze([5, 120]), // RG-TIC-02
  description: Object.freeze([20, 4000]), // RG-TIC-02
  messageAttente: Object.freeze([10, 1000]), // RG-STA-05
  solution: Object.freeze([20, 4000]), // PG-06
  motif: Object.freeze([10, 500]), // RG-PRI-05, RG-ESC-01, RG-ESC-02, RG-ESC-05, RG-VIO-03
  contestation: Object.freeze([10, 1000]), // RG-CLO-04
  commentaire: Object.freeze([1, 4000]), // RG-COM-01
  compteRendu: Object.freeze([10, 2000]), // RG-INT-01
  dureeIntervention: Object.freeze([1, 1440]), // RG-INT-01
  note: Object.freeze([1, 5]), // RG-CLO-03
  motDePasse: Object.freeze([8]), // RG-REF-02
});

/**
 * Déclaration d'un ticket (RG-TIC-02, PG-04) : titre 5 à 120, description
 * 20 à 4 000, catégorie active, impact et urgence (une réponse à chaque question).
 * @param {{ titre?: string, description?: string, categorieId?: number, impact?: string, urgence?: string }} saisie
 * @param {{ categories?: { id: number, actif: boolean }[] }} [references] catégories connues
 */
export function validerTicket(saisie = {}, { categories } = {}) {
  const erreurs = {};
  texte(erreurs, 'titre', saisie.titre, ...LIMITES.titre, 'Le titre');
  texte(erreurs, 'description', saisie.description, ...LIMITES.description, 'La description');
  if (saisie.categorieId == null || saisie.categorieId === '') {
    erreurs.categorieId = 'Choisissez une catégorie.';
  } else if (categories && !categories.some((c) => String(c.id) === String(saisie.categorieId) && c.actif !== false)) {
    erreurs.categorieId = "Cette catégorie n'existe pas ou n'est plus proposée.";
  }
  if (!estCode(Impact, saisie.impact)) erreurs.impact = 'Indiquez qui est touché.';
  if (!estCode(Urgence, saisie.urgence)) erreurs.urgence = 'Indiquez à quel point le travail est bloqué.';
  return resultat(erreurs);
}

/**
 * Mise en attente (RG-STA-05) : motif « Information du demandeur » ou
 * « Intervention d'un tiers », message public de 10 à 1 000 caractères.
 */
export function validerMiseEnAttente(saisie = {}) {
  const erreurs = {};
  if (!estCode(MotifAttente, saisie.motifAttente)) erreurs.motifAttente = "Choisissez le motif de l'attente.";
  texte(erreurs, 'message', saisie.message, ...LIMITES.messageAttente, 'Le message au demandeur');
  return resultat(erreurs);
}

/**
 * Résolution (PG-06, RG-VIO-03) : solution de 20 à 4 000 caractères ; motif
 * de dépassement de 10 à 500 caractères si la résolution est hors délai.
 * @param {{ solution?: string, motifDepassement?: string }} saisie
 * @param {{ horsDelai?: boolean }} [contexte]
 */
export function validerResolution(saisie = {}, { horsDelai = false } = {}) {
  const erreurs = {};
  texte(erreurs, 'solution', saisie.solution, ...LIMITES.solution, 'La solution');
  if (horsDelai) texte(erreurs, 'motifDepassement', saisie.motifDepassement, ...LIMITES.motif, 'Le motif de dépassement');
  return resultat(erreurs);
}

/** Confirmation (RG-CLO-03, PG-06) : note de satisfaction facultative, entier de 1 à 5. */
export function validerConfirmation(saisie = {}) {
  const erreurs = {};
  const { noteSatisfaction } = saisie;
  if (noteSatisfaction != null && noteSatisfaction !== '') {
    const n = entier(noteSatisfaction);
    if (n === null || n < LIMITES.note[0] || n > LIMITES.note[1]) erreurs.noteSatisfaction = 'La note est un nombre entier de 1 à 5.';
  }
  return resultat(erreurs);
}

/** Contestation (RG-CLO-04) : motif de 10 à 1 000 caractères. */
export function validerContestation(saisie = {}) {
  const erreurs = {};
  texte(erreurs, 'motif', saisie.motif, ...LIMITES.contestation, 'Le motif de la contestation');
  return resultat(erreurs);
}

/**
 * Retrait ou annulation (RG-CLO-09, PG-06) : motif parmi Doublon, Hors
 * périmètre, Erreur de saisie, Retrait par le demandeur. La précision est
 * facultative et l'extrait du cahier ne la borne pas : aucune limite ici.
 */
export function validerAnnulation(saisie = {}) {
  const erreurs = {};
  if (!estCode(MotifAnnulation, saisie.motifAnnulation)) erreurs.motifAnnulation = "Choisissez le motif de l'annulation.";
  return resultat(erreurs);
}

/**
 * Requalification (RG-PRI-05) : motif de 10 à 500 caractères et au moins une
 * valeur modifiée parmi catégorie, impact et urgence.
 * @param {{ categorieId?: number, impact?: string, urgence?: string, motif?: string }} saisie
 * @param {{ categorieId: number, impact: string, urgence: string }} ticket valeurs actuelles
 * @param {{ categories?: { id: number, actif: boolean }[] }} [references]
 */
export function validerRequalification(saisie = {}, ticket = {}, { categories } = {}) {
  const erreurs = {};
  const categorieId = saisie.categorieId ?? ticket.categorieId;
  const impact = saisie.impact ?? ticket.impact;
  const urgence = saisie.urgence ?? ticket.urgence;
  if (!estCode(Impact, impact)) erreurs.impact = 'Impact inconnu.';
  if (!estCode(Urgence, urgence)) erreurs.urgence = 'Urgence inconnue.';
  // Décision DF-19 : RG-PRI-05 ne le dit pas ; par prudence, la nouvelle catégorie
  // doit être active, comme à la déclaration (RG-TIC-02, RG-REF-05).
  // Ce contrôle ne vaut que si la catégorie change : requalifier l'impact ou
  // l'urgence d'un ticket dont la catégorie est devenue inactive reste permis
  // (RG-PRI-05, RG-REF-05 ; décision DF-19).
  if (String(categorieId) !== String(ticket.categorieId) && categories
    && !categories.some((c) => String(c.id) === String(categorieId) && c.actif !== false)) {
    erreurs.categorieId = "Cette catégorie n'existe pas ou n'est plus proposée.";
  }
  const modifie = String(categorieId) !== String(ticket.categorieId) || impact !== ticket.impact || urgence !== ticket.urgence;
  if (!modifie) erreurs.requalification = 'Modifiez au moins la catégorie, l’impact ou l’urgence.';
  texte(erreurs, 'motif', saisie.motif, ...LIMITES.motif, 'Le motif de la requalification');
  return resultat(erreurs);
}

/** Transfert à une autre équipe (RG-ESC-01, T13) : équipe cible et motif de 10 à 500 caractères. */
export function validerTransfert(saisie = {}) {
  const erreurs = {};
  if (saisie.equipeId == null || saisie.equipeId === '') erreurs.equipeId = "Choisissez l'équipe cible.";
  texte(erreurs, 'motif', saisie.motif, ...LIMITES.motif, 'Le motif du transfert');
  return resultat(erreurs);
}

/** Escalade au responsable (RG-ESC-02) : motif de 10 à 500 caractères. */
export function validerEscalade(saisie = {}) {
  const erreurs = {};
  texte(erreurs, 'motif', saisie.motif, ...LIMITES.motif, "Le motif de l'escalade");
  return resultat(erreurs);
}

/** Levée d'escalade (RG-ESC-05) : décision de 10 à 500 caractères. */
export function validerLeveeEscalade(saisie = {}) {
  const erreurs = {};
  texte(erreurs, 'decision', saisie.decision, ...LIMITES.motif, 'La décision');
  return resultat(erreurs);
}

/** Commentaire public ou note interne (RG-COM-01) : 1 à 4 000 caractères. */
export function validerCommentaire(saisie = {}) {
  const erreurs = {};
  texte(erreurs, 'contenu', saisie.contenu, ...LIMITES.commentaire, 'Le commentaire');
  return resultat(erreurs);
}

/**
 * Intervention (RG-INT-01, RG-INT-03) : type connu ; début entre la création
 * du ticket et l'instant de la saisie ; durée entière de 1 à 1 440 minutes ;
 * compte rendu de 10 à 2 000 caractères.
 * @param {{ type?: string, dateDebut?: string, dureeMin?: number|string, compteRendu?: string }} saisie
 * @param {{ dateCreation: string, maintenant: string }} bornes
 */
export function validerIntervention(saisie = {}, { dateCreation, maintenant }) {
  const erreurs = {};
  if (!estCode(TypeIntervention, saisie.type)) erreurs.type = "Choisissez le type d'intervention.";
  if (!estInstant(saisie.dateDebut)) {
    erreurs.dateDebut = 'Indiquez la date et l’heure de début.';
  } else if (comparerInstants(saisie.dateDebut, dateCreation) < 0 || comparerInstants(saisie.dateDebut, maintenant) > 0) {
    erreurs.dateDebut = 'Le début doit se situer entre la création du ticket et maintenant.';
  }
  const duree = entier(saisie.dureeMin);
  const [dureeMin, dureeMax] = LIMITES.dureeIntervention;
  if (duree === null || duree < dureeMin || duree > dureeMax) {
    erreurs.dureeMin = `La durée est un nombre entier de minutes, de ${dureeMin} à ${nombre(dureeMax)}.`;
  }
  texte(erreurs, 'compteRendu', saisie.compteRendu, ...LIMITES.compteRendu, 'Le compte rendu');
  return resultat(erreurs);
}

/* ---------- Comptes et paramétrage ---------- */

/**
 * Mot de passe (RG-REF-02) : au moins 8 caractères, dont une lettre et un chiffre.
 * @param {string} motDePasse
 */
export function validerMotDePasse(motDePasse) {
  const erreurs = {};
  const valeur = String(motDePasse ?? '');
  if (longueurSaisie(valeur) < LIMITES.motDePasse[0] || !/\p{L}/u.test(valeur) || !/\p{Nd}/u.test(valeur)) {
    erreurs.motDePasse = 'Le mot de passe compte au moins 8 caractères, dont une lettre et un chiffre.';
  }
  return resultat(erreurs);
}

/**
 * Modification d'une politique SLA (PG-12) : contrôlée avec les trois autres
 * politiques par sla.js (RG-SLA-09).
 * @param {{ priorite: string, delaiPriseEnChargeMin: number, delaiResolutionMin: number, seuilAlertePct: number }} politique
 * @param {Record<string, object>} politiques politiques en vigueur, indexées par priorité
 */
export function validerPolitiqueSla(politique, politiques) {
  const erreurs = {};
  const ensemble = { ...politiques, [politique.priorite]: politique };
  for (const e of validerPolitiques(ensemble)) {
    const champ = e.champ ?? 'politique';
    erreurs[champ] ??= e.message;
  }
  return resultat(erreurs);
}
