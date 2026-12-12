// pastille.js — pastilles d'état SLA, de temps SLA, de statut, priorité,
// type et escalade.
// Règle de design (refonte R7, DF-55) : chaque couleur accompagne un texte ;
// priorités et statuts ont un point (ou le glyphe du statut) de couleur, le
// temps SLA la couleur de son état. Chaque pastille porte une icône ou un
// point et un libellé : lisible en niveaux de gris (ENF-ACC-02).
// Codes et libellés viennent de domaine/enumerations.js (DF-13) : ce module
// n'ajoute que la présentation (icône, nombre de barres, classe CSS).
// Aucun accès au DOM à l'import.

import { creerIcone } from './icone.js';
import { EtatSla, StatutTicket, Priorite, TypeTicket, libelle } from '../domaine/enumerations.js';

/** Icône de chaque état SLA (clés = codes de EtatSla). */
export const ICONES_SLA = Object.freeze({
  DANS_LES_DELAIS: 'cercle-plein',
  A_RISQUE: 'alerte',
  DEPASSE: 'exclamation',
  SUSPENDU: 'pause',
  RESPECTE: 'coche',
  NON_RESPECTE: 'croix',
  SANS_OBJET: 'tiret',
});

/** Icône de chaque statut, par famille (clés = codes de StatutTicket). */
export const ICONES_STATUT = Object.freeze({
  NOUVEAU: 'cercle-plein',
  AFFECTE: 'cercle-plein',
  EN_COURS: 'cercle-plein',
  EN_ATTENTE: 'pause',
  RESOLU: 'coche',
  REOUVERT: 'cercle-plein',
  CLOS: 'coche',
  ANNULE: 'barre-oblique',
});

/** Modificateur CSS d'un code : A_RISQUE -> « a-risque ». */
export function modificateur(code) {
  return String(code).toLowerCase().replaceAll('_', '-');
}

/**
 * Nombre de barres actives sur quatre : déduit de l'ordre de Priorite,
 * de CRITIQUE (4) à BASSE (1).
 */
export function niveauPriorite(code) {
  const codes = Object.keys(Priorite);
  const rang = codes.indexOf(code);
  if (rang < 0) throw new RangeError(`Priorité inconnue : ${String(code)}`);
  return codes.length - rang;
}

function pastille(classes, icone, texteLibelle) {
  const span = document.createElement('span');
  span.className = classes;
  const texte = document.createElement('span');
  texte.textContent = texteLibelle;
  span.append(creerIcone(icone), texte);
  return span;
}

/** Pastille d'état SLA ; un code inconnu est affiché « Sans objet ». */
export function creerPastilleSla(etat) {
  const code = Object.hasOwn(EtatSla, etat) ? etat : 'SANS_OBJET';
  return pastille(`pastille pastille-sla pastille-sla-${modificateur(code)}`, ICONES_SLA[code], EtatSla[code]);
}

export function creerPastilleStatut(statut) {
  const texte = libelle(StatutTicket, statut);
  return pastille(`pastille pastille-statut pastille-statut-${modificateur(statut)}`, ICONES_STATUT[statut], texte);
}

/**
 * Pastille de priorité (refonte R7) : point de couleur et libellé. Le niveau
 * (4 Critique à 1 Basse) choisit la couleur dans pastille.css ; le libellé
 * reste écrit : la couleur ne porte jamais seule l'information.
 */
export function creerPriorite(priorite) {
  const texteLibelle = libelle(Priorite, priorite);
  const span = document.createElement('span');
  span.className = `priorite priorite-${modificateur(priorite)}`;
  span.dataset.niveau = String(niveauPriorite(priorite));
  const point = document.createElement('span');
  point.className = 'priorite-point';
  point.setAttribute('aria-hidden', 'true');
  const texte = document.createElement('span');
  texte.textContent = texteLibelle;
  span.append(point, texte);
  return span;
}

/**
 * Temps SLA (refonte R7, référence « Liste des tickets ») : horloge, durée
 * déjà mise en forme par le service (temps restant ou retard) et état écrit,
 * dans la couleur de l'état. Aucune valeur n'est calculée ici.
 * @param {string} etat code de EtatSla
 * @param {string} duree texte de la durée (par exemple « 1 h 23 min »), ou vide
 * @param {{ avecEtat?: boolean }} [options] avecEtat faux : l'état est écrit à
 *   côté par une pastille SLA (colonne SLA de la liste, refonte R8)
 */
export function creerTempsSla(etat, duree, { avecEtat = true } = {}) {
  const code = Object.hasOwn(EtatSla, etat) ? etat : 'SANS_OBJET';
  const span = document.createElement('span');
  span.className = `temps-sla temps-sla-${modificateur(code)}`;
  span.append(creerIcone('horloge'));
  if (duree) {
    const texteDuree = document.createElement('span');
    texteDuree.className = 'temps-sla-duree';
    texteDuree.textContent = duree;
    span.append(texteDuree);
  }
  if (!avecEtat) return span;
  const texteEtat = document.createElement('span');
  texteEtat.className = 'temps-sla-etat';
  texteEtat.textContent = EtatSla[code];
  span.append(texteEtat);
  return span;
}

export function creerEtiquette(type) {
  const span = document.createElement('span');
  span.className = 'etiquette';
  span.textContent = libelle(TypeTicket, type);
  return span;
}

export function creerMarqueEscalade() {
  return pastille('marque-escalade', 'fleche-montante', 'Escaladé');
}

/** Initiales d'un nom (pur) : « Amen Allah Njima » -> « AN ». */
export function initiales(nom) {
  const mots = String(nom).trim().split(/[\s-]+/).filter(Boolean);
  if (mots.length === 0) return '?';
  const premiere = mots[0][0];
  const derniere = mots.length > 1 ? mots[mots.length - 1][0] : '';
  return (premiere + derniere).toLocaleUpperCase('fr-FR');
}

/** Avatar : initiales sur fond givre ; le nom complet reste écrit à côté. */
export function creerAvatar(nom, { grand = false } = {}) {
  const span = document.createElement('span');
  span.className = grand ? 'avatar avatar-grand' : 'avatar';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = initiales(nom);
  return span;
}
