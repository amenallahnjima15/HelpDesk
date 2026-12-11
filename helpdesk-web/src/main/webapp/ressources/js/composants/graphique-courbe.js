// graphique-courbe.js — courbe d'une ou deux séries sur des abscisses
// régulières (refonte R7, référence « Évolution des tickets » et
// « Performance SLA »). SVG dessiné ici, sans bibliothèque.
//
// - Axe des ordonnées gradué (axeGradue de graphique-barres.js : paliers 5,
//   10, 20, 50…), abscisses étiquetées sous la courbe.
// - Interpolation monotone (Fritsch et Carlson) : la courbe passe par chaque
//   point et ne dépasse jamais l'intervalle de deux valeurs voisines ; elle ne
//   montre donc aucune valeur qui n'existe pas (pas de creux sous zéro).
// - Première série : trait plein bleu et aire légère ; seconde : trait
//   pointillé à l'encre. Les séries se distinguent par le style du trait et la
//   légende écrite, pas par la seule couleur.
// - Accessibilité : le dessin est aria-hidden ; un tableau des valeurs,
//   visuellement masqué, porte les mêmes données (en-têtes de ligne et de
//   colonne) pour les lecteurs d'écran.
//
// Fonctions de géométrie pures (testées sans DOM) ; aucun accès au DOM à l'import.

import { axeGradue } from './graphique-barres.js';

const ESPACE_SVG = 'http://www.w3.org/2000/svg';

/** Arrondi au dixième, pour des chemins SVG courts et stables. */
const r1 = (x) => Math.round(x * 10) / 10;

/**
 * Coordonnées des points d'une série dans un cadre (pur).
 * @param {number[]} valeurs une valeur par abscisse (non finie ou négative : 0)
 * @param {{ largeur: number, hauteur: number, borne: number }} cadre
 * @returns {{ x: number, y: number }[]} x de 0 à largeur, y de hauteur (0) à 0 (borne)
 */
export function pointsCourbe(valeurs, { largeur, hauteur, borne }) {
  const n = valeurs.length;
  const b = borne > 0 ? borne : 1;
  return valeurs.map((v, i) => {
    const valeur = Number.isFinite(v) && v > 0 ? Math.min(v, b) : 0;
    return { x: n > 1 ? r1((i / (n - 1)) * largeur) : r1(largeur / 2), y: r1(hauteur - (valeur / b) * hauteur) };
  });
}

/**
 * Pentes de l'interpolation monotone de Fritsch et Carlson (pur) : nulles à
 * un extremum local, bornées ailleurs pour qu'aucun arc ne dépasse ses deux
 * points.
 */
export function pentesMonotones(points) {
  const n = points.length;
  if (n < 2) return points.map(() => 0);
  const d = [];
  for (let i = 0; i < n - 1; i += 1) {
    const dx = points[i + 1].x - points[i].x;
    d.push(dx === 0 ? 0 : (points[i + 1].y - points[i].y) / dx);
  }
  const m = [d[0]];
  for (let i = 1; i < n - 1; i += 1) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i += 1) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return m;
}

/**
 * Chemin SVG (attribut d) de la courbe passant par les points (pur).
 * Un seul point : rien à relier, chemin vide.
 */
export function cheminCourbe(points) {
  if (points.length < 2) return '';
  const m = pentesMonotones(points);
  let d = `M${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p = points[i];
    const q = points[i + 1];
    const h = (q.x - p.x) / 3;
    d += ` C${r1(p.x + h)} ${r1(p.y + m[i] * h)} ${r1(q.x - h)} ${r1(q.y - m[i + 1] * h)} ${q.x} ${q.y}`;
  }
  return d;
}

/** Chemin de l'aire sous la courbe, fermée sur l'axe des abscisses (pur). */
export function cheminAire(points, hauteur) {
  const courbe = cheminCourbe(points);
  if (!courbe) return '';
  return `${courbe} L${points[points.length - 1].x} ${hauteur} L${points[0].x} ${hauteur} Z`;
}

/**
 * Axe des ordonnées commun aux séries (pur) : celui des barres (paliers
 * lisibles), ou une borne imposée (100 pour un pourcentage).
 * @param {{ valeurs: number[] }[]} series
 * @param {number} [borne]
 */
export function axeCourbe(series, borne) {
  if (Number.isFinite(borne) && borne > 0) {
    const pas = borne / 4;
    return { borne, graduations: Array.from({ length: 5 }, (_, i) => i * pas) };
  }
  const maximum = Math.max(0, ...series.flatMap((s) => s.valeurs.filter(Number.isFinite)));
  return axeGradue(maximum);
}

function svg(balise, attributs = {}) {
  const e = document.createElementNS(ESPACE_SVG, balise);
  for (const [nom, valeur] of Object.entries(attributs)) e.setAttribute(nom, String(valeur));
  return e;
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
 *   borne?: number,
 *   unite?: string,
 * }} donnees abscisses : étiquettes (déjà mises en forme) ; une ou deux séries
 *   de même longueur ; titre : légende du tableau accessible ; borne : 100 pour
 *   un pourcentage ; unite : suffixe des valeurs dans le tableau (« % »)
 * @returns {HTMLElement} <div class="graphique-courbe">
 */
export function creerGraphiqueCourbe({ abscisses, series, titre, borne, unite = '' }) {
  const L = 600;
  const H = 200;
  const axe = axeCourbe(series, borne);
  const racine = element('div', 'graphique-courbe');

  const legende = element('ul', 'graphique-legende');
  legende.setAttribute('aria-hidden', 'true');
  series.forEach((s, i) => {
    const li = element('li', `graphique-legende-element graphique-serie-${i + 1}`);
    li.append(element('span', 'graphique-legende-trait'), element('span', '', s.libelle));
    legende.append(li);
  });

  const dessin = element('div', 'graphique-courbe-dessin');
  dessin.setAttribute('aria-hidden', 'true');
  const graduations = element('div', 'graphique-courbe-graduations');
  for (const g of [...axe.graduations].reverse()) graduations.append(element('span', 'chiffres', String(g)));
  const zone = svg('svg', { viewBox: `0 0 ${L} ${H}`, preserveAspectRatio: 'none', class: 'graphique-courbe-svg', focusable: 'false' });
  for (const g of axe.graduations) {
    const y = r1(H - (g / axe.borne) * H);
    zone.append(svg('line', { x1: 0, x2: L, y1: y, y2: y, class: 'graphique-grille', 'vector-effect': 'non-scaling-stroke' }));
  }
  series.forEach((s, i) => {
    const points = pointsCourbe(s.valeurs, { largeur: L, hauteur: H, borne: axe.borne });
    if (i === 0) zone.append(svg('path', { d: cheminAire(points, H), class: 'graphique-aire' }));
    zone.append(svg('path', { d: cheminCourbe(points), class: `graphique-trait graphique-serie-${i + 1}`, 'vector-effect': 'non-scaling-stroke' }));
  });
  // Les points sont des repères HTML posés en pourcentage : ils restent ronds
  // quelle que soit la largeur (le SVG, lui, s'étire).
  const reperes = element('div', 'graphique-courbe-reperes');
  series.forEach((s, i) => {
    for (const p of pointsCourbe(s.valeurs, { largeur: 100, hauteur: 100, borne: axe.borne })) {
      const point = element('span', `graphique-point graphique-serie-${i + 1}`);
      point.style.left = `${p.x}%`;
      point.style.top = `${p.y}%`;
      reperes.append(point);
    }
  });
  const plan = element('div', 'graphique-courbe-plan');
  plan.append(zone, reperes);
  const etiquettes = element('div', 'graphique-courbe-abscisses');
  for (const a of abscisses) etiquettes.append(element('span', '', a));
  dessin.append(graduations, plan, etiquettes);

  // Données pour les lecteurs d'écran : une ligne par abscisse. Le tableau est
  // posé dans un bloc masqué : une table ignore width: 1px et garderait sa
  // largeur propre, qui ferait déborder la page sur un petit écran (R8).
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
    for (const s of series) tr.append(element('td', '', `${s.valeurs[j]}${unite}`));
    tbody.append(tr);
  });
  tableau.append(thead, tbody);
  masque.append(tableau);

  racine.append(legende, dessin, masque);
  return racine;
}
