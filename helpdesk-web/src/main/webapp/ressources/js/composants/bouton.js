// bouton.js — comportements des boutons : bascule (aria-pressed) et
// état « en cours » (aria-busy). Aucun accès au DOM à l'import.

/** Vrai si le bouton est inactif (disabled ou aria-disabled="true"). */
export function estInactif(bouton) {
  return bouton.disabled || bouton.getAttribute('aria-disabled') === 'true';
}

/** Inverse aria-pressed et renvoie le nouvel état. */
export function basculer(bouton) {
  const presse = bouton.getAttribute('aria-pressed') !== 'true';
  bouton.setAttribute('aria-pressed', String(presse));
  return presse;
}

/**
 * Passe le bouton en cours (indicateur de chargement, texte conservé) ou l'en
 * sort. Le bouton reste focalisable ; aria-disabled empêche une double action.
 */
export function definirEnCours(bouton, enCours) {
  if (enCours) {
    bouton.setAttribute('aria-busy', 'true');
    bouton.setAttribute('aria-disabled', 'true');
  } else {
    bouton.removeAttribute('aria-busy');
    bouton.removeAttribute('aria-disabled');
  }
}

/** Branche les boutons [data-bascule] d'un conteneur : clic -> aria-pressed inversé. */
export function initialiserBascules(racine = document) {
  for (const bouton of racine.querySelectorAll('button[data-bascule][aria-pressed]')) {
    bouton.addEventListener('click', () => {
      if (estInactif(bouton)) return;
      const presse = basculer(bouton);
      bouton.dispatchEvent(new CustomEvent('bascule:changement', { bubbles: true, detail: { presse } }));
    });
  }
}
