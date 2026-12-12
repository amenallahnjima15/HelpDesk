// fil-activite.js — fil d'activité de l'en-tête (décision DF-37, B2 ;
// amélioration intégrée, hypothèse H-04 : aucune messagerie).
//
// Bouton « Activité » (absent pour l'administrateur, data-roles) avec le
// nombre de nouveautés écrit en texte, sans pastille ; il ouvre et ferme un
// panneau dans le flux, sous l'en-tête (pas une couche flottante) : les 20
// événements calculés par le service activite, chacun avec la référence en
// lien vers la fiche (adresseFiche, retour = page courante), l'action en
// toutes lettres, l'auteur et l'ancienneté. L'ancienneté se calcule avec
// l'instant rendu par le service, jamais avec l'heure du navigateur.
// « Tout marquer comme lu » retient, par compte, l'instant du plus récent
// événement (noyau/preferences.js). Le fil se recalcule au signal de
// changement des services (écriture dans cet onglet ou un autre).

import { session } from '../maquette/session.js';
import { activite } from '../maquette/services/activite.js';
import { surveillerChangements } from '../maquette/services/tickets.js';
import { preferences as preferencesParDefaut, compterNouveautes } from '../noyau/preferences.js';
import { adresseFiche } from './tickets-liste.js';

/**
 * Ancienneté d'un événement, en toutes lettres : « à l'instant »,
 * « il y a 5 min », « il y a 3 h », « il y a 2 j ».
 * @param {string} date instant ISO de l'événement
 * @param {string} maintenant instant ISO rendu par le service
 */
export function formaterAnciennete(date, maintenant) {
  const minutes = Math.floor((Date.parse(maintenant) - Date.parse(date)) / 60000);
  if (!Number.isFinite(minutes) || minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const heures = Math.floor(minutes / 60);
  if (heures < 24) return `il y a ${heures} h`;
  return `il y a ${Math.floor(heures / 24)} j`;
}

/**
 * Nombre de nouveautés en texte (« 0 nouvelle », « 1 nouvelle », « 3 nouvelles ») ;
 * le nom accessible du bouton devient « Activité, 3 nouvelles ».
 * @param {number} n
 */
export function texteNouveautes(n) {
  return `${n} ${n > 1 ? 'nouvelles' : 'nouvelle'}`;
}

const cheminCourant = () => `${location.pathname}${location.search}`;

/**
 * Démarre le fil, si le bouton est présent (compte connecté hors administrateur).
 * @param {{ preferences?: object }} [options]
 */
export function demarrerFil({ preferences = preferencesParDefaut } = {}) {
  const bouton = document.querySelector('[data-ouvre-activite]');
  const panneau = document.getElementById(bouton?.getAttribute('aria-controls') ?? '');
  const courante = session.lire();
  if (!bouton || !panneau || !courante) return;
  const compteId = courante.compte.id;
  const liste = panneau.querySelector('[data-activite-liste]');
  const vide = panneau.querySelector('[data-activite-vide]');
  const etat = panneau.querySelector('[data-activite-etat]');
  const toutLu = panneau.querySelector('[data-activite-tout-lu]');
  let dernier = { evenements: [], maintenant: null };

  const estOuvert = () => bouton.getAttribute('aria-expanded') === 'true';

  function majNombre() {
    const n = compterNouveautes(dernier.evenements, preferences.lireLu(compteId));
    for (const element of bouton.querySelectorAll('[data-nombre-activite]')) element.textContent = String(n);
    for (const element of bouton.querySelectorAll('[data-mot-nouveautes]')) element.textContent = ` ${n > 1 ? 'nouvelles' : 'nouvelle'}`;
    bouton.dataset.nouveautes = String(n);
    toutLu.disabled = n === 0;
  }

  function ligne(evenement, lu) {
    const li = document.createElement('li');
    li.className = 'activite-element';
    const nouveau = !lu || Date.parse(evenement.date) > Date.parse(lu);
    if (nouveau) li.dataset.nouveau = '';
    const tete = document.createElement('p');
    tete.className = 'activite-tete';
    const lien = document.createElement('a');
    lien.className = 'activite-reference chiffres';
    lien.href = adresseFiche(evenement.reference, cheminCourant());
    lien.textContent = evenement.reference;
    const action = document.createElement('span');
    action.className = 'activite-action';
    action.textContent = evenement.action;
    // « Nouveau » suit la référence (courte) plutôt que l'action (longueur
    // variable) : à 360 px, il ne passe plus seul à la ligne (refonte R6).
    tete.append(lien, ' ');
    if (nouveau) {
      const marque = document.createElement('span');
      marque.className = 'activite-nouveau';
      marque.textContent = 'Nouveau';
      tete.append(marque, ' ');
    }
    tete.append(action);
    const titre = document.createElement('p');
    titre.className = 'activite-titre';
    titre.textContent = evenement.titre;
    titre.title = evenement.titre; // titre tronqué sur une ligne : texte complet au survol
    const pied = document.createElement('p');
    pied.className = 'activite-pied';
    const auteur = document.createElement('span');
    auteur.textContent = evenement.auteur;
    const quand = document.createElement('time');
    quand.dateTime = evenement.date;
    quand.title = evenement.dateTexte;
    quand.textContent = formaterAnciennete(evenement.date, dernier.maintenant);
    pied.append(auteur, ' · ', quand);
    li.append(tete, titre, pied);
    return li;
  }

  function rendre() {
    const lu = preferences.lireLu(compteId);
    liste.replaceChildren(...dernier.evenements.map((e) => ligne(e, lu)));
    vide.hidden = dernier.evenements.length > 0;
    liste.hidden = dernier.evenements.length === 0;
    majNombre();
  }

  async function charger() {
    try {
      dernier = await activite({ id: compteId });
      etat.hidden = true;
      rendre();
    } catch (erreur) {
      // Fil indisponible (panne simulée) : le bouton reste, le panneau le dit.
      etat.hidden = false;
      if (erreur?.code !== 'SERVEUR_INDISPONIBLE') console.error(erreur);
    }
  }

  function ouvrir() {
    document.querySelector('[data-ferme-tiroir]')?.click(); // le tiroir (sous 768 px) se ferme d'abord
    bouton.setAttribute('aria-expanded', 'true');
    panneau.hidden = false;
    panneau.querySelector('[data-activite-titre]').focus();
  }

  function fermer({ rendreFocus = true } = {}) {
    bouton.setAttribute('aria-expanded', 'false');
    panneau.hidden = true;
    if (rendreFocus && bouton.getClientRects().length > 0) bouton.focus();
    else if (rendreFocus) document.querySelector('[data-ouvre-tiroir]')?.focus();
  }

  bouton.addEventListener('click', () => (estOuvert() ? fermer() : ouvrir()));
  panneau.querySelector('[data-ferme-activite]')?.addEventListener('click', () => fermer());
  panneau.addEventListener('keydown', (evenement) => {
    if (evenement.key === 'Escape') {
      evenement.preventDefault();
      fermer();
    }
  });
  toutLu.addEventListener('click', () => {
    const plusRecent = dernier.evenements[0]?.date;
    if (plusRecent) preferences.marquerLu(compteId, plusRecent);
    rendre();
  });

  // Écriture d'un service (cet onglet ou un autre) ou « lu » changé ailleurs.
  surveillerChangements((origine) => {
    if (origine !== 'complementaires') charger(); // données, horloge, jeu ou pannes
  });
  preferences.ecouter((cle) => {
    if (cle.includes(':lu:')) rendre();
  });
  charger();
}
