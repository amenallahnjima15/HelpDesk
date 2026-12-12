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

/**
 * Suites d'indices consécutifs dont la valeur est un nombre fini (pur,
 * refonte 9 écrans, D-05) : une valeur absente (null) est un trou dans la
 * courbe, jamais un zéro.
 * @param {(number|null)[]} valeurs
 * @returns {number[][]} ex. [1, null, 2, 3] → [[0], [2, 3]]
 */
export function suitesFinies(valeurs) {
  const suites = [];
  let courante = [];
  valeurs.forEach((v, i) => {
    if (Number.isFinite(v)) courante.push(i);
    else if (courante.length) { suites.push(courante); courante = []; }
  });
  if (courante.length) suites.push(courante);
  return suites;
}

/**
 * Texte d'une abscisse pour l'info-bulle et le curseur clavier (pur) :
 * « 08/12 : Créés 3, Résolus 1 » ; une valeur absente dit « aucune donnée ».
 */
export function texteAbscisse(abscisse, series, indice, unite = '') {
  const valeurs = series.map((s) => {
    const v = s.valeurs[indice];
    return `${s.libelle} ${Number.isFinite(v) ? `${v}${unite}` : 'aucune donnée'}`;
  });
  return `${abscisse} : ${valeurs.join(', ')}`;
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
 *   indice?: number,
 * }} donnees abscisses : étiquettes (déjà mises en forme) ; une ou deux séries
 *   de même longueur ; titre : légende du tableau accessible ; borne : 100 pour
 *   un pourcentage ; unite : suffixe des valeurs dans le tableau (« % ») ;
 *   indice : abscisse lue au départ (par défaut la dernière)
 * @returns {HTMLElement} <div class="graphique-courbe">
 */
export function creerGraphiqueCourbe({ abscisses, series, titre, borne, unite = '', indice: indiceDepart }) {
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

  // Refonte 9 écrans : le dessin n'est plus masqué en bloc ; chacune de ses
  // parties l'est, sauf le curseur de lecture (clavier et survol), seul élément
  // focalisable, qui donne la valeur de chaque abscisse.
  const dessin = element('div', 'graphique-courbe-dessin');
  const graduations = element('div', 'graphique-courbe-graduations');
  graduations.setAttribute('aria-hidden', 'true');
  for (const g of [...axe.graduations].reverse()) graduations.append(element('span', 'chiffres', String(g)));
  const zone = svg('svg', { viewBox: `0 0 ${L} ${H}`, preserveAspectRatio: 'none', class: 'graphique-courbe-svg', focusable: 'false', 'aria-hidden': 'true' });
  for (const g of axe.graduations) {
    const y = r1(H - (g / axe.borne) * H);
    zone.append(svg('line', { x1: 0, x2: L, y1: y, y2: y, class: 'graphique-grille', 'vector-effect': 'non-scaling-stroke' }));
  }
  series.forEach((s, i) => {
    const points = pointsCourbe(s.valeurs, { largeur: L, hauteur: H, borne: axe.borne });
    // Une valeur absente coupe la courbe : un chemin par suite de valeurs (D-05).
    for (const suite of suitesFinies(s.valeurs)) {
      const morceau = suite.map((j) => points[j]);
      if (i === 0) zone.append(svg('path', { d: cheminAire(morceau, H), class: 'graphique-aire' }));
      zone.append(svg('path', { d: cheminCourbe(morceau), class: `graphique-trait graphique-serie-${i + 1}`, 'vector-effect': 'non-scaling-stroke' }));
    }
  });
  // Les points sont des repères HTML posés en pourcentage : ils restent ronds
  // quelle que soit la largeur (le SVG, lui, s'étire).
  const reperes = element('div', 'graphique-courbe-reperes');
  reperes.setAttribute('aria-hidden', 'true');
  const enPourcent = series.map((s) => pointsCourbe(s.valeurs, { largeur: 100, hauteur: 100, borne: axe.borne }));
  series.forEach((s, i) => {
    enPourcent[i].forEach((p, j) => {
      if (!Number.isFinite(s.valeurs[j])) return;
      const point = element('span', `graphique-point graphique-serie-${i + 1}`);
      point.style.left = `${p.x}%`;
      point.style.top = `${p.y}%`;
      reperes.append(point);
    });
  });
  // Repère vertical et info-bulle (bulle bleu marine de la référence), décoratifs :
  // le curseur porte le même texte dans aria-valuetext.
  const repere = element('span', 'graphique-courbe-repere');
  const bulle = element('span', 'graphique-courbe-bulle chiffres');
  repere.hidden = true;
  bulle.hidden = true;
  reperes.append(repere, bulle);

  const lecture = element('div', 'graphique-courbe-lecture');
  lecture.tabIndex = 0;
  lecture.setAttribute('role', 'slider');
  lecture.setAttribute('aria-label', `${titre}, valeur par abscisse`);
  lecture.setAttribute('aria-valuemin', '1');
  lecture.setAttribute('aria-valuemax', String(abscisses.length));
  const montrer = (j) => {
    const indice = Math.max(0, Math.min(abscisses.length - 1, j));
    const texte = texteAbscisse(abscisses[indice], series, indice, unite);
    lecture.dataset.indice = String(indice);
    lecture.setAttribute('aria-valuenow', String(indice + 1));
    lecture.setAttribute('aria-valuetext', texte);
    const x = enPourcent[0]?.[indice]?.x ?? 50;
    const ys = enPourcent.map((pts, i) => (Number.isFinite(series[i].valeurs[indice]) ? pts[indice].y : 100));
    repere.style.left = `${x}%`;
    bulle.style.left = `${x}%`;
    bulle.style.top = `${Math.min(...ys)}%`;
    bulle.textContent = texte;
    bulle.dataset.cote = x > 60 ? 'gauche' : (x < 40 ? 'droite' : 'centre');
    repere.hidden = false;
    bulle.hidden = false;
  };
  const cacher = () => { repere.hidden = true; bulle.hidden = true; };
  montrer(Number.isInteger(indiceDepart) ? indiceDepart : abscisses.length - 1);
  cacher();
  lecture.addEventListener('focus', () => montrer(Number(lecture.dataset.indice)));
  lecture.addEventListener('blur', cacher);
  lecture.addEventListener('pointerleave', () => { if (document.activeElement !== lecture) cacher(); });
  lecture.addEventListener('pointermove', (evenement) => {
    const r = lecture.getBoundingClientRect();
    if (r.width <= 0) return;
    montrer(Math.round(((evenement.clientX - r.left) / r.width) * (abscisses.length - 1)));
  });
  lecture.addEventListener('keydown', (evenement) => {
    const actuel = Number(lecture.dataset.indice);
    const cibles = { ArrowLeft: actuel - 1, ArrowDown: actuel - 1, ArrowRight: actuel + 1, ArrowUp: actuel + 1, Home: 0, End: abscisses.length - 1 };
    if (!(evenement.key in cibles)) return;
    evenement.preventDefault();
    montrer(cibles[evenement.key]);
  });

  const plan = element('div', 'graphique-courbe-plan');
  plan.append(zone, reperes, lecture);
  const etiquettes = element('div', 'graphique-courbe-abscisses');
  etiquettes.setAttribute('aria-hidden', 'true');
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
    for (const s of series) tr.append(element('td', '', Number.isFinite(s.valeurs[j]) ? `${s.valeurs[j]}${unite}` : 'aucune donnée'));
    tbody.append(tr);
  });
  tableau.append(thead, tbody);
  masque.append(tableau);

  racine.append(legende, dessin, masque);
  return racine;
}

/**
 * Pose (ou retire, donnees nul) la courbe dans son conteneur, pour une page
 * actualisée toutes les 30 secondes (B10 : ni focus déplacé ni annonce) :
 * mêmes données, rien n'est redessiné ; données changées, la courbe est
 * redessinée en gardant l'abscisse lue et le focus du curseur.
 * @param {HTMLElement} conteneur
 * @param {object|null} donnees mêmes données que creerGraphiqueCourbe
 */
export function poserGraphiqueCourbe(conteneur, donnees) {
  const signature = donnees ? JSON.stringify(donnees) : '';
  if (conteneur.dataset.signature === signature && conteneur.childElementCount === (donnees ? 1 : 0)) return;
  conteneur.dataset.signature = signature;
  const ancienne = conteneur.querySelector('.graphique-courbe-lecture');
  const avaitFocus = Boolean(ancienne) && ancienne === document.activeElement;
  const indice = ancienne ? Number(ancienne.dataset.indice) : undefined;
  if (!donnees) {
    conteneur.replaceChildren();
    return;
  }
  conteneur.replaceChildren(creerGraphiqueCourbe({ ...donnees, indice: Number.isInteger(indice) ? indice : undefined }));
  if (avaitFocus) conteneur.querySelector('.graphique-courbe-lecture')?.focus({ preventScroll: true });
}
