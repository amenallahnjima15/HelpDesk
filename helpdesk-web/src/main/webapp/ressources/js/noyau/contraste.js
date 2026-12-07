// contraste.js — fonctions pures de calcul du contraste (WCAG 2.1).
// Utilisées par la page /styleguide et par les tests (node:test).
// Aucune dépendance au DOM.

/** Seuil WCAG 2.1 niveau AA pour le texte courant. */
export const SEUIL_AA = 4.5;

/**
 * Lit une couleur et renvoie { r, g, b } avec des composantes de 0 à 255
 * (décimales possibles), ou null si le format n'est pas reconnu.
 * Formats : #rgb, #rrggbb, #rrggbbaa (alpha ignoré), rgb()/rgba() en
 * syntaxe virgules ou espaces, color(srgb r g b) tel que le renvoie
 * getComputedStyle pour un color-mix(in srgb, ...).
 */
export function lireCouleur(texte) {
  if (typeof texte !== 'string') return null;
  const valeur = texte.trim().toLowerCase();

  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(valeur);
  if (hex) {
    let chiffres = hex[1];
    if (chiffres.length === 3) chiffres = [...chiffres].map((c) => c + c).join('');
    return {
      r: parseInt(chiffres.slice(0, 2), 16),
      g: parseInt(chiffres.slice(2, 4), 16),
      b: parseInt(chiffres.slice(4, 6), 16),
    };
  }

  const rgb = /^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/.exec(valeur);
  if (rgb) {
    const composante = (c) => (c.endsWith('%') ? (parseFloat(c) * 255) / 100 : parseFloat(c));
    return { r: composante(rgb[1]), g: composante(rgb[2]), b: composante(rgb[3]) };
  }

  const srgb = /^color\(\s*srgb\s+([\d.e+-]+)\s+([\d.e+-]+)\s+([\d.e+-]+)\s*(?:\/\s*[\d.]+%?\s*)?\)$/.exec(valeur);
  if (srgb) {
    return { r: parseFloat(srgb[1]) * 255, g: parseFloat(srgb[2]) * 255, b: parseFloat(srgb[3]) * 255 };
  }

  return null;
}

function versCouleur(couleur) {
  const lue = typeof couleur === 'string' ? lireCouleur(couleur) : couleur;
  if (!lue) throw new TypeError(`Couleur illisible : ${couleur}`);
  return lue;
}

/** Écrit une couleur { r, g, b } en #RRGGBB (composantes arrondies). */
export function versHex(couleur) {
  const { r, g, b } = versCouleur(couleur);
  const deux = (c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0');
  return `#${deux(r)}${deux(g)}${deux(b)}`.toUpperCase();
}

/**
 * Mélange sRGB, comme color-mix(in srgb, a part%, b) : moyenne pondérée
 * des composantes gamma, sans arrondi. part entre 0 et 1.
 */
export function melangerSrgb(a, part, b) {
  const ca = versCouleur(a);
  const cb = versCouleur(b);
  return {
    r: ca.r * part + cb.r * (1 - part),
    g: ca.g * part + cb.g * (1 - part),
    b: ca.b * part + cb.b * (1 - part),
  };
}

/** Luminance relative WCAG 2.1, de 0 (noir) à 1 (blanc). */
export function luminanceRelative(couleur) {
  const { r, g, b } = versCouleur(couleur);
  const lineaire = (c) => {
    const s = c / 255;
    // Seuil 0.04045 (sRGB) ; WCAG 2.1 cite 0.03928 : aucune différence en 8 bits.
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lineaire(r) + 0.7152 * lineaire(g) + 0.0722 * lineaire(b);
}

/** Rapport de contraste WCAG 2.1, de 1 à 21, quel que soit l'ordre. */
export function rapportContraste(texte, fond) {
  const l1 = luminanceRelative(texte);
  const l2 = luminanceRelative(fond);
  const [clair, sombre] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (clair + 0.05) / (sombre + 0.05);
}

/** Vrai si le rapport atteint le niveau AA (texte courant). */
export function atteintAA(rapport) {
  return rapport >= SEUIL_AA;
}
