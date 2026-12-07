// icone.js — crée une icône du sprite du projet.
// Rendu : <svg class="icone" aria-hidden="true" focusable="false">
//           <use href="/ressources/icones/sprite.svg#id"></use></svg>
// Une icône est toujours décorative : le sens est porté par le texte voisin
// ou par l'aria-label du bouton qui la contient.

const ESPACE_SVG = 'http://www.w3.org/2000/svg';
export const SPRITE = '/ressources/icones/sprite.svg';

/**
 * @param {string} id identifiant du symbole (ex. « coche »)
 * @param {string} [classe] classes supplémentaires
 * @returns {SVGSVGElement}
 */
export function creerIcone(id, classe = '') {
  const svg = document.createElementNS(ESPACE_SVG, 'svg');
  svg.setAttribute('class', `icone ${classe}`.trim());
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(ESPACE_SVG, 'use');
  use.setAttribute('href', `${SPRITE}#${id}`);
  svg.append(use);
  return svg;
}

/** Change le symbole affiché par une icône existante. */
export function changerIcone(svg, id) {
  svg.querySelector('use')?.setAttribute('href', `${SPRITE}#${id}`);
}
