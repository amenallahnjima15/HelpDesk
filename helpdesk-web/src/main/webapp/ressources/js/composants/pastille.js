// pastille.js — pastilles d'état SLA, de statut, priorité, type et escalade.
// Règle de design : seule la pastille d'état SLA est teintée ; statut,
// priorité et type restent à l'encre. Chaque pastille porte une icône et un
// libellé : lisible en niveaux de gris (ENF-ACC-02).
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

export function creerPriorite(priorite) {
  const texteLibelle = libelle(Priorite, priorite);
  const span = document.createElement('span');
  span.className = 'priorite';
  span.dataset.niveau = String(niveauPriorite(priorite));
  const barres = document.createElement('span');
  barres.className = 'priorite-barres';
  barres.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 4; i += 1) {
    const barre = document.createElement('span');
    barre.className = 'priorite-barre';
    barres.append(barre);
  }
  const texte = document.createElement('span');
  texte.textContent = texteLibelle;
  span.append(barres, texte);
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
