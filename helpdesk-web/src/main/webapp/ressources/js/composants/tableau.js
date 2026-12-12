// tableau.js — tri des en-têtes, ligne vide et lignes squelette.
//
// Le composant ne trie pas lui-même : il met à jour aria-sort et émet
// « tri:demande » ({ cle, sens }) sur le <table>. Le tri appartient à la page
// (en GET dans l'application A). Aucun accès au DOM à l'import.
//
// En-tête triable attendu :
// <th scope="col" data-tri="echeance" aria-sort="none">
//   <button type="button" class="tableau-tri">Échéance <svg class="icone">…tri…</svg></button>
// </th>

import { changerIcone } from './icone.js';

export const CROISSANT = 'croissant';
export const DECROISSANT = 'decroissant';

const ARIA = { [CROISSANT]: 'ascending', [DECROISSANT]: 'descending' };
const ICONES = { none: 'tri', ascending: 'tri-haut', descending: 'tri-bas' };

/** Sens suivant après un clic (pur) : croissant d'abord, puis alternance. */
export function sensSuivant(ariaSortActuel) {
  return ariaSortActuel === 'ascending' ? DECROISSANT : CROISSANT;
}

function majEntete(th, ariaSort) {
  th.setAttribute('aria-sort', ariaSort);
  const icone = th.querySelector('.tableau-tri .icone');
  if (icone) changerIcone(icone, ICONES[ariaSort] ?? 'tri');
}

/** Met l'en-tête de la clé donnée dans le sens donné, les autres à « none ». */
export function afficherTri(table, cle, sens) {
  for (const th of table.querySelectorAll('th[data-tri]')) {
    majEntete(th, th.dataset.tri === cle ? ARIA[sens] : 'none');
  }
}

/** Branche les boutons de tri d'un tableau. */
export function initialiserTri(table) {
  for (const th of table.querySelectorAll('th[data-tri]')) {
    majEntete(th, th.getAttribute('aria-sort') ?? 'none');
    th.querySelector('.tableau-tri')?.addEventListener('click', () => {
      const sens = sensSuivant(th.getAttribute('aria-sort'));
      afficherTri(table, th.dataset.tri, sens);
      table.dispatchEvent(new CustomEvent('tri:demande', { bubbles: true, detail: { cle: th.dataset.tri, sens } }));
    });
  }
}

/** Ligne « Aucun ticket » sur toute la largeur. */
export function creerLigneVide(nbColonnes, texte = 'Aucun ticket') {
  const tr = document.createElement('tr');
  tr.className = 'tableau-ligne-vide';
  const td = document.createElement('td');
  td.colSpan = nbColonnes;
  td.textContent = texte;
  tr.append(td);
  return tr;
}

/** Lignes squelette pendant le chargement (masquées aux lecteurs d'écran). */
export function creerLignesSquelette(nbColonnes, nbLignes = 3) {
  const lignes = [];
  for (let i = 0; i < nbLignes; i += 1) {
    const tr = document.createElement('tr');
    tr.className = 'tableau-ligne-squelette';
    tr.setAttribute('aria-hidden', 'true');
    for (let j = 0; j < nbColonnes; j += 1) {
      const td = document.createElement('td');
      const bloc = document.createElement('span');
      bloc.className = 'squelette squelette-ligne';
      td.append(bloc);
      tr.append(td);
    }
    lignes.push(tr);
  }
  return lignes;
}

/**
 * En-tête collant sans défilement horizontal (refonte R5, pur) : vrai si le
 * tableau tient dans son cadre (au demi-pixel près) et si l'écran a la rangée
 * d'outils fixe (768 px et plus). Un tableau qui défile horizontalement garde
 * son cadre défilant et un en-tête non collant : position: sticky ne suit pas
 * la page dans un ancêtre overflow-x: auto (limite assumée, ENF-RSP-02).
 */
export function enteteCollantPossible(largeurTableau, largeurCadre, grandEcran) {
  return Boolean(grandEcran) && largeurTableau <= largeurCadre + 0.5;
}

/** Même seuil que gabarit.css (rangée d'outils fixe). */
const MEDIA_RANGEE_FIXE = '(min-width: 768px)';

/**
 * Suit chaque cadre marqué data-entete-collant : pose data-sans-defilement
 * quand son tableau y tient (tableau.css rend alors l'en-tête collant sous la
 * rangée d'outils), le retire dès qu'il déborde (redimensionnement, contenu).
 */
export function suivreEntetesCollants(racine = document, fenetre = window) {
  if (typeof fenetre.ResizeObserver !== 'function') return;
  const media = fenetre.matchMedia(MEDIA_RANGEE_FIXE);
  for (const cadre of racine.querySelectorAll('.tableau-cadre[data-entete-collant]')) {
    const table = cadre.querySelector('table');
    if (!table) continue;
    const mesurer = () => {
      const possible = enteteCollantPossible(table.getBoundingClientRect().width, cadre.clientWidth, media.matches);
      cadre.toggleAttribute('data-sans-defilement', possible);
    };
    const observateur = new fenetre.ResizeObserver(mesurer);
    observateur.observe(cadre);
    observateur.observe(table);
    media.addEventListener('change', mesurer);
    mesurer();
  }
}
