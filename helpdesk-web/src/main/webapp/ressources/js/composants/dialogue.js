// dialogue.js — dialogue modal sur <dialog> natif.
// <button type="button" data-ouvre-dialogue="d1">…</button>
// <dialog id="d1" class="dialogue" aria-labelledby="d1-titre">
//   <form method="dialog"> … <button value="confirmer">…</button> </form>
// </dialog>
// showModal() piège le focus et ferme sur Échap ; à la fermeture, le focus
// revient explicitement au déclencheur. Le choix est émis par
// « dialogue:ferme » ({ valeur }) sur le <dialog>. Aucun accès au DOM à l'import.

const declencheurs = new WeakMap();

export function ouvrirDialogue(dialogue, declencheur = document.activeElement) {
  if (dialogue.open) return;
  declencheurs.set(dialogue, declencheur);
  dialogue.returnValue = '';
  dialogue.showModal();
}

/** Branche un dialogue : rendu du focus et événement de fermeture. */
export function initialiserDialogue(dialogue) {
  dialogue.addEventListener('close', () => {
    const declencheur = declencheurs.get(dialogue);
    if (declencheur && document.contains(declencheur)) declencheur.focus();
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
