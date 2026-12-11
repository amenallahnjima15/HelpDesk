// theme.js — thème clair ou sombre (décision DF-37, B4).
// <button type="button" class="…" role="switch" aria-checked="false" data-bascule-theme>
//   <svg class="icone">…</svg> Thème sombre <span class="interrupteur"></span>
// </button>
// Interrupteur (refonte R6, role="switch") : libellé fixe « Thème sombre »,
// état dans aria-checked (vrai = thème sombre affiché). Avant tout choix, la page suit la préférence du système
// (prefers-color-scheme, jetons.css) ; le choix fait est mémorisé par
// noyau/preferences.js et posé en html[data-theme], que jetons.css lit.
// Un choix fait dans un autre onglet s'applique aussitôt (événement storage).
// Aucun accès au DOM à l'import.

export const MEDIA_SOMBRE = '(prefers-color-scheme: dark)';

/**
 * Thème réellement affiché.
 * @param {'clair'|'sombre'|null} choix thème mémorisé, ou null
 * @param {boolean} systemeSombre préférence du système
 * @returns {'clair'|'sombre'}
 */
export function themeEffectif(choix, systemeSombre) {
  if (choix === 'clair' || choix === 'sombre') return choix;
  return systemeSombre ? 'sombre' : 'clair';
}

/** Pose le thème choisi sur la racine ; null le retire (préférence du système). */
export function appliquerTheme(racine, choix) {
  if (choix === 'clair' || choix === 'sombre') racine.dataset.theme = choix;
  else delete racine.dataset.theme;
}

/**
 * Branche le bouton « Thème sombre ».
 * @param {HTMLButtonElement|null} bouton
 * @param {{ preferences: object, racine?: HTMLElement, media?: MediaQueryList }} options
 */
export function initialiserBasculeTheme(bouton, { preferences, racine = document.documentElement, media = window.matchMedia(MEDIA_SOMBRE) }) {
  const actuel = () => themeEffectif(preferences.lireTheme(), media.matches);
  const majBouton = () => bouton?.setAttribute('aria-checked', String(actuel() === 'sombre'));

  appliquerTheme(racine, preferences.lireTheme());
  majBouton();

  bouton?.addEventListener('click', () => {
    const choix = actuel() === 'sombre' ? 'clair' : 'sombre';
    preferences.definirTheme(choix);
    appliquerTheme(racine, choix);
    majBouton();
  });

  // Préférence du système changée : suivie tant qu'aucun choix n'est fait.
  media.addEventListener?.('change', majBouton);
  // Choix fait dans un autre onglet.
  preferences.ecouter((cle) => {
    if (!cle.endsWith(':theme')) return;
    appliquerTheme(racine, preferences.lireTheme());
    majBouton();
  });
}
