// pastille.js — pastilles d'état SLA, de statut, priorité, type et escalade.
// Règle de design : seule la pastille d'état SLA est teintée ; statut,
// priorité et type restent à l'encre. Chaque pastille porte une icône et un
// libellé : lisible en niveaux de gris (ENF-ACC-02).
// Aucun accès au DOM à l'import.

import { creerIcone } from './icone.js';

/** États SLA : libellé et icône. Les clés sont celles de la jauge. */
export const ETATS_SLA = {
  delais: { libelle: 'Dans les délais', icone: 'cercle-plein' },
  risque: { libelle: 'À risque', icone: 'alerte' },
  depasse: { libelle: 'Dépassé', icone: 'exclamation' },
  suspendu: { libelle: 'Suspendu', icone: 'pause' },
  respecte: { libelle: 'Respecté', icone: 'coche' },
  'non-respecte': { libelle: 'Non respecté', icone: 'croix' },
  'sans-objet': { libelle: 'Sans objet', icone: 'tiret' },
};

/** Statuts du ticket : libellé et icône par famille. */
export const STATUTS = {
  NOUVEAU: { libelle: 'Nouveau', icone: 'cercle-plein' },
  AFFECTE: { libelle: 'Affecté', icone: 'cercle-plein' },
  EN_COURS: { libelle: 'En cours', icone: 'cercle-plein' },
  ROUVERT: { libelle: 'Rouvert', icone: 'cercle-plein' },
  EN_ATTENTE: { libelle: 'En attente', icone: 'pause' },
  RESOLU: { libelle: 'Résolu', icone: 'coche' },
  CLOS: { libelle: 'Clos', icone: 'coche' },
  ANNULE: { libelle: 'Annulé', icone: 'barre-oblique' },
};

/** Priorités : libellé et nombre de barres actives sur quatre. */
export const PRIORITES = {
  BASSE: { libelle: 'Basse', niveau: 1 },
  MOYENNE: { libelle: 'Moyenne', niveau: 2 },
  HAUTE: { libelle: 'Haute', niveau: 3 },
  CRITIQUE: { libelle: 'Critique', niveau: 4 },
};

export const TYPES = {
  INCIDENT: 'Incident',
  DEMANDE: 'Demande',
};

function pastille(classes, icone, libelle) {
  const span = document.createElement('span');
  span.className = classes;
  const texte = document.createElement('span');
  texte.textContent = libelle;
  span.append(creerIcone(icone), texte);
  return span;
}

export function creerPastilleSla(etat) {
  const def = ETATS_SLA[etat] ?? ETATS_SLA['sans-objet'];
  const cle = ETATS_SLA[etat] ? etat : 'sans-objet';
  return pastille(`pastille pastille-sla pastille-sla-${cle}`, def.icone, def.libelle);
}

export function creerPastilleStatut(statut) {
  const def = STATUTS[statut];
  if (!def) throw new Error(`Statut inconnu : ${statut}`);
  return pastille(`pastille pastille-statut pastille-statut-${statut.toLowerCase().replaceAll('_', '-')}`, def.icone, def.libelle);
}

export function creerPriorite(priorite) {
  const def = PRIORITES[priorite];
  if (!def) throw new Error(`Priorité inconnue : ${priorite}`);
  const span = document.createElement('span');
  span.className = 'priorite';
  span.dataset.niveau = String(def.niveau);
  const barres = document.createElement('span');
  barres.className = 'priorite-barres';
  barres.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 4; i += 1) {
    const barre = document.createElement('span');
    barre.className = 'priorite-barre';
    barres.append(barre);
  }
  const texte = document.createElement('span');
  texte.textContent = def.libelle;
  span.append(barres, texte);
  return span;
}

export function creerEtiquette(type) {
  const span = document.createElement('span');
  span.className = 'etiquette';
  span.textContent = TYPES[type] ?? type;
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
