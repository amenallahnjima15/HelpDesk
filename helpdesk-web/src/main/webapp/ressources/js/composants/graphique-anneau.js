// graphique-anneau.js — anneau de parts avec valeur au centre (refonte R7,
// référence « Taux de respect SLA » et « Tickets par équipe »). SVG dessiné
// ici, sans bibliothèque.
//
// - Chaque part est un arc de cercle (stroke-dasharray) proportionnel à son
//   nombre ; un petit écart sépare les parts quand il y en a plusieurs.
// - Ton de chaque part : delais, risque, depasse (couleurs du temps, pour des
//   parts qui sont des états SLA), principal, neutre, ou nuance-1 à nuance-4
//   (nuances du bleu, pour des catégories sans sens d'état) : aucune couleur
//   décorative (règle 8). Des parts en nuances se rangent du plus grand au
//   plus petit (ordonnerParts, décision 4 de R7 validée en R8).
// - La légende écrit chaque libellé, son nombre et sa part en pourcentage ;
//   la valeur du centre est écrite. Le dessin est aria-hidden.
//
// Fonctions de géométrie pures (testées sans DOM) ; aucun accès au DOM à l'import.

const ESPACE_SVG = 'http://www.w3.org/2000/svg';
export const RAYON_ANNEAU = 42;
export const CIRCONFERENCE_ANNEAU = 2 * Math.PI * RAYON_ANNEAU;

/**
 * Parts en pourcentage entier dont la somme vaut exactement 100 (méthode du
 * plus fort reste), ou toutes à 0 si le total est nul (pur).
 * @param {number[]} nombres
 * @returns {number[]}
 */
export function pourcentagesEntiers(nombres) {
  const n = nombres.map((x) => (Number.isFinite(x) && x > 0 ? x : 0));
  const total = n.reduce((a, b) => a + b, 0);
  if (total === 0) return n.map(() => 0);
  const bruts = n.map((x) => (x / total) * 100);
  const entiers = bruts.map(Math.floor);
  let reste = 100 - entiers.reduce((a, b) => a + b, 0);
  const ordre = bruts.map((b, i) => [b - Math.floor(b), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of ordre) {
    if (reste === 0) break;
    if (n[i] > 0) {
      entiers[i] += 1;
      reste -= 1;
    }
  }
  return entiers;
}

/**
 * Arcs de l'anneau (pur) : longueur et décalage de chaque part sur la
 * circonférence, dans l'ordre, en partant du haut. Écart entre parts non
 * nulles seulement s'il y en a au moins deux ; une part nulle n'a pas d'arc.
 * @param {number[]} nombres
 * @param {{ circonference?: number, ecart?: number }} [options]
 * @returns {{ longueur: number, decalage: number }[]}
 */
export function arcsAnneau(nombres, { circonference = CIRCONFERENCE_ANNEAU, ecart = 2 } = {}) {
  const n = nombres.map((x) => (Number.isFinite(x) && x > 0 ? x : 0));
  const total = n.reduce((a, b) => a + b, 0);
  const nonNulles = n.filter((x) => x > 0).length;
  const e = nonNulles > 1 ? ecart : 0;
  let parcouru = 0;
  return n.map((x) => {
    const brut = total === 0 ? 0 : (x / total) * circonference;
    const arc = { longueur: x > 0 ? Math.max(0, brut - e) : 0, decalage: -parcouru };
    parcouru += brut;
    return arc;
  });
}

/**
 * Ordre des parts (pur ; réponse à la décision 4 de R7, lot R8) : des parts en
 * nuances du bleu (catégories sans sens d'état) se rangent du plus grand
 * nombre au plus petit, à égalité dans l'ordre reçu, pour que deux nuances
 * proches restent repérables par leur rang dans l'anneau et dans la légende.
 * Aucune part n'est fusionnée ni ajoutée. Les autres parts (états SLA)
 * gardent leur ordre. L'entrée n'est pas modifiée.
 * @param {{ nombre: number, ton?: string }[]} parts
 */
export function ordonnerParts(parts) {
  const enNuances = parts.length > 1 && parts.every((p) => /^nuance-\d$/.test(p.ton ?? ''));
  if (!enNuances) return [...parts];
  return parts.map((p, i) => [p, i]).sort((a, b) => (b[0].nombre - a[0].nombre) || (a[1] - b[1])).map(([p]) => p);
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
 * Crée l'anneau et sa légende.
 * @param {{
 *   parts: { cle: string, libelle: string, nombre: number, ton?: string }[],
 *   centre: { valeur: string, libelle: string },
 *   etiquette: string,
 * }} donnees centre : valeur déjà mise en forme (« 92 % », « 124 ») et son
 *   libellé ; etiquette : nom de la liste de la légende
 * @returns {HTMLElement} <div class="graphique-anneau">
 */
export function creerGraphiqueAnneau({ parts: recues, centre, etiquette }) {
  const parts = ordonnerParts(recues);
  const racine = element('div', 'graphique-anneau');
  const nombres = parts.map((p) => p.nombre);
  const arcs = arcsAnneau(nombres);
  const pourcents = pourcentagesEntiers(nombres);

  const dessin = element('div', 'graphique-anneau-dessin');
  const zone = svg('svg', { viewBox: '0 0 100 100', class: 'graphique-anneau-svg', 'aria-hidden': 'true', focusable: 'false' });
  zone.append(svg('circle', { cx: 50, cy: 50, r: RAYON_ANNEAU, class: 'graphique-anneau-piste' }));
  parts.forEach((p, i) => {
    if (arcs[i].longueur <= 0) return;
    zone.append(svg('circle', {
      cx: 50,
      cy: 50,
      r: RAYON_ANNEAU,
      class: `graphique-anneau-part graphique-ton-${p.ton ?? 'principal'}`,
      'stroke-dasharray': `${Math.round(arcs[i].longueur * 100) / 100} ${Math.round(CIRCONFERENCE_ANNEAU * 100) / 100}`,
      'stroke-dashoffset': Math.round(arcs[i].decalage * 100) / 100,
      transform: 'rotate(-90 50 50)',
    }));
  });
  const milieu = element('p', 'graphique-anneau-centre');
  milieu.append(element('span', 'graphique-anneau-valeur chiffres', centre.valeur), element('span', 'graphique-anneau-libelle', centre.libelle));
  dessin.append(zone, milieu);

  const legende = element('ul', 'graphique-anneau-legende');
  if (etiquette) legende.setAttribute('aria-label', etiquette);
  parts.forEach((p, i) => {
    const li = element('li', `graphique-anneau-legende-element graphique-ton-${p.ton ?? 'principal'}`);
    if (p.cle) li.dataset.part = p.cle;
    const point = element('span', 'graphique-anneau-point');
    point.setAttribute('aria-hidden', 'true');
    li.append(
      point,
      element('span', 'graphique-anneau-legende-libelle', p.libelle),
      element('span', 'visuellement-masque', ' : '),
      element('span', 'graphique-anneau-legende-nombre chiffres', String(p.nombre)),
      element('span', 'graphique-anneau-legende-part chiffres', ` (${pourcents[i]}${String.fromCodePoint(0x202f)}%)`),
    );
    legende.append(li);
  });

  racine.append(dessin, legende);
  return racine;
}
