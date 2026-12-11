// graphique-colonnes.js — colonnes groupées : une ou deux séries de petits
// entiers sur des abscisses régulières (refonte R10, « Évolution des
// tickets » de l'accueil, qui remplace la courbe : une courbe de petits
// entiers dessinait un zigzag peu lisible). Dessin en HTML et CSS, sans
// bibliothèque.
//
// - Axe des ordonnées gradué (axeGradue de graphique-barres.js : paliers 5,
//   10, 20, 50…), abscisses étiquetées sous les groupes.
// - Une colonne par série et par abscisse, côte à côte ; hauteur en
//   pourcentage de la borne de l'axe ; une valeur nulle ne dessine rien.
// - Deux bleus de la palette (série 1 : bleu principal ; série 2 : nuance
//   claire bordée du bleu principal, pour le contraste des éléments
//   graphiques) ; la légende écrite et le tableau des valeurs portent le sens,
//   jamais la seule couleur.
// - Accessibilité : le dessin est aria-hidden ; un tableau des valeurs,
//   visuellement masqué, porte les mêmes données (en-têtes de ligne et de
//   colonne) pour les lecteurs d'écran, comme la courbe.
//
// Fonction de géométrie pure (testée sans DOM) ; aucun accès au DOM à l'import.

import { axeGradue } from './graphique-barres.js';

/**
 * Hauteur de chaque colonne, en pourcentage de la borne (pur).
 * @param {number[]} valeurs une valeur par abscisse (non finie ou négative : 0)
 * @param {number} borne borne de l'axe des ordonnées
 * @returns {number[]} pourcentages de 0 à 100, au dixième
 */
export function hauteursColonnes(valeurs, borne) {
  const b = borne > 0 ? borne : 1;
  return valeurs.map((v) => {
    const valeur = Number.isFinite(v) && v > 0 ? Math.min(v, b) : 0;
    return Math.round((valeur / b) * 1000) / 10;
  });
}

/** Axe des ordonnées commun aux séries (pur) : celui des barres. */
export function axeColonnes(series) {
  const maximum = Math.max(0, ...series.flatMap((s) => s.valeurs.filter(Number.isFinite)));
  return axeGradue(maximum);
}

function element(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  return e;
}

/**
 * Crée le graphique.
 * @param {{
 *   abscisses: string[],
 *   series: { cle: string, libelle: string, valeurs: number[] }[],
 *   titre: string,
 * }} donnees abscisses : étiquettes (déjà mises en forme) ; une ou deux séries
 *   de même longueur ; titre : légende du tableau accessible
 * @returns {HTMLElement} <div class="graphique-colonnes">
 */
export function creerGraphiqueColonnes({ abscisses, series, titre }) {
  const axe = axeColonnes(series);
  const racine = element('div', 'graphique-colonnes');

  const legende = element('ul', 'graphique-legende');
  legende.setAttribute('aria-hidden', 'true');
  series.forEach((s, i) => {
    const li = element('li', `graphique-legende-element graphique-serie-${i + 1}`);
    li.append(element('span', 'graphique-legende-carre'), element('span', '', s.libelle));
    legende.append(li);
  });

  const dessin = element('div', 'graphique-colonnes-dessin');
  dessin.setAttribute('aria-hidden', 'true');
  const graduations = element('div', 'graphique-colonnes-graduations');
  for (const g of [...axe.graduations].reverse()) graduations.append(element('span', 'chiffres', String(g)));

  const plan = element('div', 'graphique-colonnes-plan');
  // Lignes de la grille, posées en pourcentage de la hauteur du plan.
  for (const g of axe.graduations) {
    const ligne = element('span', 'graphique-colonnes-grille');
    ligne.style.bottom = `${hauteursColonnes([g], axe.borne)[0]}%`;
    plan.append(ligne);
  }
  const hauteurs = series.map((s) => hauteursColonnes(s.valeurs, axe.borne));
  abscisses.forEach((_, j) => {
    const groupe = element('div', 'graphique-colonnes-groupe');
    series.forEach((_s, i) => {
      const colonne = element('span', `graphique-colonne graphique-serie-${i + 1}`);
      colonne.style.height = `${hauteurs[i][j]}%`;
      if (hauteurs[i][j] === 0) colonne.dataset.nulle = '';
      groupe.append(colonne);
    });
    plan.append(groupe);
  });

  const etiquettes = element('div', 'graphique-colonnes-abscisses');
  for (const a of abscisses) etiquettes.append(element('span', '', a));
  dessin.append(graduations, plan, etiquettes);

  // Données pour les lecteurs d'écran : une ligne par abscisse, dans un bloc
  // masqué (une table ignore width: 1px, R8).
  const masque = element('div', 'visuellement-masque');
  const tableau = element('table');
  tableau.append(element('caption', '', titre));
  const tete = element('tr');
  const coin = element('th', '', '');
  coin.setAttribute('scope', 'col');
  tete.append(coin);
  for (const s of series) {
    const th = element('th', '', s.libelle);
    th.setAttribute('scope', 'col');
    tete.append(th);
  }
  const thead = element('thead');
  thead.append(tete);
  const tbody = element('tbody');
  abscisses.forEach((a, j) => {
    const tr = element('tr');
    const th = element('th', '', a);
    th.setAttribute('scope', 'row');
    tr.append(th);
    for (const s of series) tr.append(element('td', '', String(s.valeurs[j])));
    tbody.append(tr);
  });
  tableau.append(thead, tbody);
  masque.append(tableau);

  racine.append(legende, dessin, masque);
  return racine;
}
