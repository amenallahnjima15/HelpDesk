// messages.js — zone de messages du gabarit (9.1, ENF-ERG-04).
//
// Un message est { type, texte }, type parmi confirmation, erreur et
// information. Il est rendu nœud par nœud, texte par textContent : une donnée
// n'est jamais interprétée comme du HTML (ENF-SEC-05). Une erreur porte
// role="alert" ; une confirmation ou une information, role="status".
// Aucun accès au DOM à l'import.

import { creerIcone } from '../composants/icone.js';

export const TYPES_MESSAGE = Object.freeze(['confirmation', 'erreur', 'information']);

const ICONES = Object.freeze({ confirmation: 'coche', erreur: 'exclamation', information: 'information' });

/** Rôle ARIA d'un message selon son type. */
export function roleMessage(type) {
  return type === 'erreur' ? 'alert' : 'status';
}

/** Zone de messages de la page (fragment commun/messages.html), ou null. */
export function zoneMessages(racine = document) {
  return racine.querySelector('[data-zone-messages]');
}

/** Retire tous les messages affichés dans la zone. */
export function viderMessages(zone) {
  zone?.replaceChildren();
}

/**
 * Affiche un message, seul, dans la zone (le précédent est retiré).
 * @param {Element} zone
 * @param {{ type: string, texte: string }} message
 * @param {{ focus?: boolean }} [options] focus : place le focus sur le message
 * @returns {HTMLElement|null} l'élément du message
 */
export function afficherMessage(zone, { type, texte }, { focus = false } = {}) {
  if (!zone) return null;
  const sorte = TYPES_MESSAGE.includes(type) ? type : 'information';
  const element = document.createElement('div');
  element.className = `message message-${sorte}`;
  element.setAttribute('role', roleMessage(sorte));
  element.tabIndex = -1;
  const paragraphe = document.createElement('p');
  paragraphe.textContent = String(texte ?? '');
  element.append(creerIcone(ICONES[sorte]), paragraphe);
  zone.replaceChildren(element);
  if (focus) element.focus();
  return element;
}
