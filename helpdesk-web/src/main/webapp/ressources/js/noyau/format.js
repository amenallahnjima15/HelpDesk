// format.js — mise en forme des dates et des durées pour l'affichage.
//
// Dates au format jj/mm/aaaa hh:mm, dans le fuseau Africa/Tunis (ENF-ERG-07) ;
// durées en heures et minutes (RG-ECH-04, 9.1). Espace insécable U+00A0
// entre un nombre et son unité, pour qu'une durée ne soit jamais coupée.
// Couche noyau : pas de règle métier, Intl autorisé ; aucun accès au DOM.

const ESPACE = ' ';
const FUSEAU = 'Africa/Tunis';

const FORMAT_DATE_HEURE = new Intl.DateTimeFormat('fr-FR', {
  timeZone: FUSEAU,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/**
 * Instant UTC -> « 07/12/2026 09:00 », heure de Tunis (ENF-ERG-07).
 * @param {string} iso instant ISO 8601 (RG-TRA-05)
 * @returns {string}
 */
export function formaterDateHeure(iso) {
  const ms = typeof iso === 'string' ? Date.parse(iso) : Number.NaN;
  if (!Number.isFinite(ms)) throw new RangeError(`Instant illisible : ${String(iso)}`);
  const p = Object.fromEntries(FORMAT_DATE_HEURE.formatToParts(ms).map(({ type, value }) => [type, value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

/**
 * Instant UTC -> « 09:00 », heure de Tunis (ENF-ERG-07) : « Calculé à … » de l'accueil.
 * @param {string} iso instant ISO 8601
 * @returns {string}
 */
export function formaterHeure(iso) {
  return formaterDateHeure(iso).slice(-5);
}

/**
 * Durée en minutes entières -> « 45 min », « 1 h 05 », « 72 h » : heures et
 * minutes seulement, jamais de jours (RG-ECH-04).
 * @param {number} minutes entier positif ou nul
 * @returns {string}
 */
export function formaterDuree(minutes) {
  if (!Number.isInteger(minutes) || minutes < 0) throw new RangeError(`Durée invalide : ${String(minutes)}`);
  if (minutes < 60) return `${minutes}${ESPACE}min`;
  const heures = Math.floor(minutes / 60);
  const reste = minutes % 60;
  if (reste === 0) return `${heures}${ESPACE}h`;
  return `${heures}${ESPACE}h${ESPACE}${String(reste).padStart(2, '0')}`;
}

/**
 * Temps restant ou retard (RG-ECH-04, 9.1) : « 3 h 20 restantes »,
 * « retard de 1 h 05 ».
 * @param {number} minutesSignees positif = temps restant, négatif = retard
 *   (valeur de sla.tempsRestant)
 * @returns {string}
 */
export function libelleTempsRestant(minutesSignees) {
  if (!Number.isInteger(minutesSignees)) throw new RangeError(`Durée invalide : ${String(minutesSignees)}`);
  if (minutesSignees < 0) return `retard de ${formaterDuree(-minutesSignees)}`;
  // Accord au singulier pour 0 ou 1 minute et pour une heure tout juste.
  const singulier = minutesSignees <= 1 || minutesSignees === 60;
  return `${formaterDuree(minutesSignees)} ${singulier ? 'restante' : 'restantes'}`;
}

/**
 * Adresse électronique découpée en segments, chacun finissant par « @ » ou
 * par un point (refonte R6) : l'affichage ne coupe l'adresse qu'à ces endroits
 * (<wbr> entre les segments), jamais au milieu d'un mot.
 * « tech.proximite1@helpdesk.example » -> ['tech.', 'proximite1@', 'helpdesk.', 'example']
 * @param {string} adresse
 * @returns {string[]} segments dont la concaténation redonne l'adresse
 */
export function segmentsAdresseElectronique(adresse) {
  return String(adresse ?? '').split(/(?<=[@.])/).filter((segment) => segment !== '');
}

/**
 * Adresse électronique en deux segments, coupée seulement après « @ »
 * (refonte R10, profil) : « tech.proximite1@helpdesk.example » ->
 * ['tech.proximite1@', 'helpdesk.example'].
 * @param {string} adresse
 * @returns {string[]} segments dont la concaténation redonne l'adresse
 */
export function segmentsApresArobase(adresse) {
  return String(adresse ?? '').split(/(?<=@)/).filter((segment) => segment !== '');
}
