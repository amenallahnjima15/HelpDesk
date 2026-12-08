// reference.js — référence des tickets, de la forme TK-AAAA-NNNNNN (RG-TIC-03).
// Couche domaine : fonctions pures (DF-16). Le numéro vient de la séquence
// seq_reference_ticket de la base (5.2) ; il est fourni en paramètre.

const FORME_REFERENCE = /^TK-\d{4}-\d{6}$/;

// Fuseau de l'affichage (ENF-ERG-07). Un formateur construit une fois ; il ne
// lit pas l'horloge : l'instant lui est toujours fourni.
const ANNEE_TUNIS = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tunis', year: 'numeric' });

/**
 * Année civile d'un instant dans le fuseau Africa/Tunis (RG-TIC-03, décision
 * DF-17) : l'année de TK-AAAA-NNNNNN est celle que l'utilisateur lit sur la
 * date de création affichée (ENF-ERG-07), pas l'année UTC. Le 31 décembre à
 * 23 h 30 UTC, il est déjà 0 h 30 le 1er janvier à Tunis.
 * @param {string} iso instant ISO 8601 UTC, ex. '2026-12-31T23:00:00Z'
 * @returns {number} ex. anneeCivileTunis('2026-12-31T23:00:00Z') === 2027
 * @throws {RangeError} si le texte n'est pas un instant lisible
 */
export function anneeCivileTunis(iso) {
  const instant = typeof iso === 'string' ? new Date(iso) : new Date(NaN);
  if (Number.isNaN(instant.getTime())) throw new RangeError(`Instant invalide : ${String(iso)}`);
  return Number(ANNEE_TUNIS.formatToParts(instant).find((p) => p.type === 'year').value);
}

/**
 * Compose la référence d'un ticket (RG-TIC-03) : année de création et numéro
 * de séquence sur six chiffres, complété de zéros à gauche.
 * @param {number} annee année de création, sur quatre chiffres
 * @param {number} numero numéro tiré de la séquence
 * @returns {string} ex. formaterReference(2026, 41) === 'TK-2026-000041'
 * @throws {RangeError} si l'année ou le numéro ne tient pas dans le format
 */
export function formaterReference(annee, numero) {
  if (!Number.isInteger(annee) || annee < 1000 || annee > 9999) {
    throw new RangeError(`Année invalide pour une référence : ${String(annee)}`);
  }
  // Décision DF-19 : une séquence PostgreSQL commence à 1 ; le format ne prévoit
  // que six chiffres, donc au plus 999 999 tickets par numérotation.
  if (!Number.isInteger(numero) || numero < 1 || numero > 999999) {
    throw new RangeError(`Numéro invalide pour une référence : ${String(numero)}`);
  }
  return `TK-${annee}-${String(numero).padStart(6, '0')}`;
}

/**
 * Vrai si le texte a exactement la forme TK-AAAA-NNNNNN (RG-TIC-03).
 * Sert à contrôler une recherche par référence (EF-TIC-05).
 * @param {unknown} texte
 * @returns {boolean}
 */
export function estReferenceValide(texte) {
  return typeof texte === 'string' && FORME_REFERENCE.test(texte);
}
