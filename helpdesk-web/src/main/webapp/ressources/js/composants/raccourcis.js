// raccourcis.js — raccourcis clavier (décision DF-37, B5).
//
// Deux sortes de raccourcis :
// - Ctrl+K (Cmd+K sur Mac) : palette de commandes ; toujours actif, même
//   dans un champ, car il n'écrit aucun caractère ;
// - raccourcis d'une touche (« ? », « / », « n », « c », « 1 » à « 3 ») :
//   actifs seulement hors des champs de saisie, sans Ctrl, Alt ni Cmd, quand
//   aucun dialogue n'est ouvert, et désactivables (WCAG 2.1.4).
// Le module ne sait rien des pages : il reçoit la table des touches.
// Aucun accès au DOM à l'import.

/** Types de <input> qui ne reçoivent pas de texte : une touche n'y écrit rien. */
const SANS_SAISIE = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file', 'image']);

/**
 * Vrai si l'élément reçoit une saisie de texte : la touche doit alors s'y
 * écrire, sans déclencher de raccourci.
 * @param {Element|null} element
 */
export function estDansUnChamp(element) {
  if (!element) return false;
  if (element.isContentEditable) return true;
  const nom = element.tagName;
  if (nom === 'TEXTAREA' || nom === 'SELECT') return true;
  if (nom === 'INPUT') return !SANS_SAISIE.has(String(element.type).toLowerCase());
  return false;
}

/**
 * Vrai si l'événement est Ctrl+K, ou Cmd+K sur Mac.
 * @param {KeyboardEvent} evenement
 */
export function estOuverturePalette(evenement) {
  return String(evenement.key).toLowerCase() === 'k' && Boolean(evenement.ctrlKey || evenement.metaKey) && !evenement.altKey && !evenement.shiftKey;
}

/**
 * Décide de l'action d'une touche.
 * @param {{ key: string, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean, isComposing?: boolean }} evenement
 * @param {{ cible: Element|null, actifs: boolean, bloque: boolean, touches: Record<string, Function> }} contexte
 *   cible : élément qui a le focus ; actifs : raccourcis d'une touche permis ;
 *   bloque : un dialogue ou le tiroir est ouvert ; touches : action par touche
 * @returns {'palette'|string|null} « palette », la touche d'une action, ou null
 */
export function deciderRaccourci(evenement, { cible, actifs, bloque, touches }) {
  if (evenement.isComposing) return null;
  if (estOuverturePalette(evenement)) return 'palette';
  if (!actifs || bloque || evenement.ctrlKey || evenement.metaKey || evenement.altKey) return null;
  if (estDansUnChamp(cible)) return null;
  return Object.hasOwn(touches, evenement.key) ? evenement.key : null;
}

/**
 * Installe l'écoute du clavier.
 * @param {{ cible?: EventTarget, palette: () => void, touches: Record<string, () => void>,
 *   actifs: () => boolean, bloque: () => boolean }} options
 * @returns {() => void} fonction qui retire l'écoute
 */
export function installerRaccourcis({ cible = document, palette, touches, actifs, bloque }) {
  const surTouche = (evenement) => {
    if (evenement.defaultPrevented) return;
    const decision = deciderRaccourci(evenement, { cible: document.activeElement, actifs: actifs(), bloque: bloque(), touches });
    if (decision === null) return;
    evenement.preventDefault();
    if (decision === 'palette') palette();
    else touches[decision]();
  };
  cible.addEventListener('keydown', surTouche);
  return () => cible.removeEventListener('keydown', surTouche);
}
