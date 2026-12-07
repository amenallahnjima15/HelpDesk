// notification.js — notifications passagères.
// Zone unique role="status" aria-live="polite" ; types confirmation, erreur,
// information ; disparition après 5 s, suspendue au survol et au focus ;
// bouton « Fermer » ; 3 notifications au plus (la plus ancienne part).
// Aucun accès au DOM à l'import.

import { creerIcone } from './icone.js';

export const DUREE_AFFICHAGE = 5000;
export const MAXIMUM_EMPILEES = 3;

const ICONES = { confirmation: 'coche', erreur: 'exclamation', information: 'information' };

function zoneNotifications() {
  let zone = document.querySelector('[data-notifications]');
  if (!zone) {
    zone = document.createElement('div');
    zone.className = 'notifications';
    zone.dataset.notifications = '';
    zone.setAttribute('role', 'status');
    zone.setAttribute('aria-live', 'polite');
    document.body.append(zone);
  }
  return zone;
}

/** Minuterie qui se suspend et reprend en gardant le temps restant. */
function minuterie(duree, fin) {
  let reste = duree;
  let depart = 0;
  let id = 0;
  let enMarche = false;
  return {
    demarrer() {
      if (enMarche) return;
      enMarche = true;
      depart = Date.now();
      id = setTimeout(fin, reste);
    },
    suspendre() {
      if (!enMarche) return;
      enMarche = false;
      clearTimeout(id);
      reste -= Date.now() - depart;
    },
    arreter() {
      enMarche = false;
      clearTimeout(id);
    },
  };
}

/**
 * Affiche une notification passagère.
 * @param {{ type?: 'confirmation'|'erreur'|'information', texte: string, duree?: number }} options
 * @returns {HTMLElement} la notification
 */
export function notifier({ type = 'confirmation', texte, duree = DUREE_AFFICHAGE }) {
  const zone = zoneNotifications();
  const genre = ICONES[type] ? type : 'information';

  const notification = document.createElement('div');
  notification.className = `notification notification-${genre}`;

  const message = document.createElement('p');
  message.className = 'notification-texte';
  message.textContent = texte;

  const fermer = document.createElement('button');
  fermer.type = 'button';
  fermer.className = 'bouton-discret bouton-compact bouton-icone notification-fermer';
  fermer.setAttribute('aria-label', 'Fermer');
  fermer.append(creerIcone('fermer'));

  notification.append(creerIcone(ICONES[genre], 'notification-icone'), message, fermer);

  const temps = minuterie(duree, () => retirer());
  let survol = false;
  let focus = false;
  const majPause = () => (survol || focus ? temps.suspendre() : temps.demarrer());

  function retirer() {
    temps.arreter();
    notification.remove();
  }

  notification.addEventListener('mouseenter', () => {
    survol = true;
    majPause();
  });
  notification.addEventListener('mouseleave', () => {
    survol = false;
    majPause();
  });
  notification.addEventListener('focusin', () => {
    focus = true;
    majPause();
  });
  notification.addEventListener('focusout', (evenement) => {
    if (notification.contains(evenement.relatedTarget)) return;
    focus = false;
    majPause();
  });
  fermer.addEventListener('click', retirer);

  zone.append(notification);
  while (zone.children.length > MAXIMUM_EMPILEES) zone.firstElementChild.remove();
  temps.demarrer();
  return notification;
}
