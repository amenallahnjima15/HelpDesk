// dialogue.js — dialogue modal sur <dialog> natif.
// <button type="button" data-ouvre-dialogue="d1">…</button>
// <dialog id="d1" class="dialogue" aria-labelledby="d1-titre">
//   <form method="dialog"> … <button value="confirmer">…</button> </form>
// </dialog>
// showModal() rend le reste de la page inerte et ferme sur Échap ; Tab et
// Maj+Tab tournent entre les éléments du dialogue (sans cela, Chrome laisse le
// focus sortir vers le navigateur après le dernier élément : B4, WCAG 2.1.2 et
// 2.4.3) ; à la fermeture, le focus revient explicitement au déclencheur. Le choix est émis par
// « dialogue:ferme » ({ valeur }) sur le <dialog>. Aucun accès au DOM à l'import.

const declencheurs = new WeakMap();
/** Élément qui avait le focus à l'ouverture (le navigateur le lui rend à la fermeture). */
const avants = new WeakMap();

/** Éléments qui peuvent recevoir le focus dans un dialogue. */
export const FOCALISABLES = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/**
 * Élément à focaliser pour garder le focus dans le dialogue, ou null si la
 * tabulation native convient : du dernier on revient au premier (Tab), du
 * premier au dernier (Maj+Tab) ; un focus hors du dialogue y revient.
 * @param {Element[]} elements focalisables visibles, dans l'ordre du document
 * @param {Element|null} actif élément qui a le focus
 * @param {boolean} arriere Maj+Tab
 */
export function cibleTabulation(elements, actif, arriere) {
  if (elements.length === 0) return null;
  const premier = elements[0];
  const dernier = elements.at(-1);
  const dedans = elements.includes(actif);
  if (arriere && (actif === premier || !dedans)) return dernier;
  if (!arriere && (actif === dernier || !dedans)) return premier;
  return null;
}

export function ouvrirDialogue(dialogue, declencheur = document.activeElement) {
  if (dialogue.open) return;
  declencheurs.set(dialogue, declencheur);
  avants.set(dialogue, document.activeElement);
  dialogue.returnValue = '';
  dialogue.showModal();
}

/** Branche un dialogue : focus gardé, rendu du focus et événement de fermeture. */
export function initialiserDialogue(dialogue) {
  dialogue.addEventListener('keydown', (evenement) => {
    if (evenement.key !== 'Tab' || evenement.defaultPrevented) return;
    const elements = [...dialogue.querySelectorAll(FOCALISABLES)].filter((e) => e.getClientRects().length > 0);
    const cible = cibleTabulation(elements, document.activeElement, evenement.shiftKey);
    if (!cible) return;
    evenement.preventDefault();
    cible.focus();
  });
  dialogue.addEventListener('close', () => {
    const declencheur = declencheurs.get(dialogue);
    // L'événement close arrive après la fermeture (tâche suivante) : si le focus
    // a été placé ailleurs entre-temps (autre élément, autre dialogue ouvert),
    // il n'est pas repris (correction de défaut, lot R8).
    const actif = document.activeElement;
    const libre = !actif || actif === document.body || dialogue.contains(actif) || actif === avants.get(dialogue);
    if (declencheur && document.contains(declencheur) && libre && !document.querySelector('dialog[open]')) declencheur.focus();
    dialogue.dispatchEvent(new CustomEvent('dialogue:ferme', { detail: { valeur: dialogue.returnValue } }));
  });
}

/** Branche tous les déclencheurs [data-ouvre-dialogue] d'un conteneur. */
export function initialiserDialogues(racine = document) {
  for (const dialogue of racine.querySelectorAll('dialog.dialogue')) initialiserDialogue(dialogue);
  for (const bouton of racine.querySelectorAll('[data-ouvre-dialogue]')) {
    bouton.addEventListener('click', () => {
      const dialogue = document.getElementById(bouton.dataset.ouvreDialogue);
      if (dialogue) ouvrirDialogue(dialogue, bouton);
    });
  }
}
