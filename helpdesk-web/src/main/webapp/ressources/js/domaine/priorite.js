// priorite.js — calcul de la priorité à partir de l'impact et de l'urgence.
// Couche domaine : fonctions pures (DF-16). Transposable en PrioriteService.

import { Impact, Urgence, estCode } from './enumerations.js';

/**
 * Matrice de priorité (RG-PRI-03) : MATRICE_PRIORITE[impact][urgence].
 * Lignes : impact ; colonnes : urgence.
 */
export const MATRICE_PRIORITE = Object.freeze({
  ELEVE: Object.freeze({ ELEVEE: 'CRITIQUE', MOYENNE: 'HAUTE', FAIBLE: 'MOYENNE' }),
  MOYEN: Object.freeze({ ELEVEE: 'HAUTE', MOYENNE: 'MOYENNE', FAIBLE: 'BASSE' }),
  FAIBLE: Object.freeze({ ELEVEE: 'MOYENNE', MOYENNE: 'BASSE', FAIBLE: 'BASSE' }),
});

/**
 * Priorité calculée, jamais saisie (RG-PRI-03, RG-PRI-04).
 * @param {string} impact code de Impact (FAIBLE, MOYEN, ELEVE)
 * @param {string} urgence code de Urgence (FAIBLE, MOYENNE, ELEVEE)
 * @returns {string} code de Priorite
 * @throws {RangeError} si l'impact ou l'urgence est inconnu
 */
export function calculerPriorite(impact, urgence) {
  if (!estCode(Impact, impact)) throw new RangeError(`Impact inconnu : ${String(impact)}`);
  if (!estCode(Urgence, urgence)) throw new RangeError(`Urgence inconnue : ${String(urgence)}`);
  return MATRICE_PRIORITE[impact][urgence];
}
