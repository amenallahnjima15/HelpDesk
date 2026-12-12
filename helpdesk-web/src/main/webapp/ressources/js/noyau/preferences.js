// preferences.js — préférences du navigateur (décision DF-37, B6).
//
// Exception déclarée à la règle du stockage local (CLAUDE.md) : ce module est,
// avec le magasin et l'horloge de la maquette, le seul à lire localStorage.
// À la différence du magasin, ces préférences survivront telles quelles dans
// l'application A : elles ne concernent que l'affichage, dans ce navigateur.
// - thème choisi : « sombre » ou « clair » ; absent = préférence du système (B4) ;
// - état « lu » du fil d'activité, par compte : instant du dernier événement
//   marqué comme lu (B2) ;
// - raccourcis d'une touche actifs ou non (B5, WCAG 2.1.4) ; actifs par défaut ;
// - menu réduit ou non (refonte R2, DF-47) : barre latérale en icônes, à partir
//   de 1 024 px ; non réduit par défaut et si la valeur est illisible.
// Clés préfixées « helpdesk-preferences: ». Tout accès est enveloppé de
// try/catch : stockage refusé ou plein (navigation privée, quota) -> repli
// en mémoire, pour la durée de la page. Aucun accès au DOM à l'import.

export const PREFIXE = 'helpdesk-preferences:';
export const CLES = Object.freeze({
  theme: `${PREFIXE}theme`,
  raccourcis: `${PREFIXE}raccourcis`,
  menuReduit: `${PREFIXE}menu-reduit`,
  lu: (compteId) => `${PREFIXE}lu:${compteId}`,
});
export const THEMES = Object.freeze(['clair', 'sombre']);

/** Stockage local du navigateur, ou null s'il est inaccessible. */
function stockageNavigateur() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Crée l'accès aux préférences.
 * @param {{ stockage?: Storage|null, fenetre?: EventTarget|null }} [options]
 *   stockage : Storage (localStorage par défaut) ; fenetre : cible de l'événement
 *   « storage » des autres onglets (window par défaut)
 */
export function creerPreferences({ stockage, fenetre } = {}) {
  const memoire = new Map();
  const source = () => (stockage === undefined ? stockageNavigateur() : stockage);

  function lire(cle) {
    try {
      const s = source();
      if (s) {
        const valeur = s.getItem(cle);
        if (valeur !== null) return valeur;
      }
    } catch {
      // stockage refusé : repli en mémoire
    }
    return memoire.has(cle) ? memoire.get(cle) : null;
  }

  function ecrire(cle, valeur) {
    memoire.set(cle, valeur);
    try {
      source()?.setItem(cle, valeur);
    } catch {
      // stockage refusé ou plein : la valeur reste en mémoire
    }
  }

  function retirer(cle) {
    memoire.delete(cle);
    try {
      source()?.removeItem(cle);
    } catch {
      // stockage refusé : rien d'autre à faire
    }
  }

  /** Thème choisi, ou null : la page suit alors la préférence du système (B4). */
  function lireTheme() {
    const t = lire(CLES.theme);
    return THEMES.includes(t) ? t : null;
  }

  /** Mémorise le thème choisi (« clair » ou « sombre ») ; null efface le choix. */
  function definirTheme(theme) {
    if (theme === null) retirer(CLES.theme);
    else if (THEMES.includes(theme)) ecrire(CLES.theme, theme);
  }

  /** Instant ISO du dernier événement lu par ce compte, ou null (rien de lu). */
  function lireLu(compteId) {
    const v = lire(CLES.lu(compteId));
    return v && !Number.isNaN(Date.parse(v)) ? v : null;
  }

  /** « Tout marquer comme lu » : retient l'instant du plus récent événement affiché. */
  function marquerLu(compteId, instant) {
    if (instant && !Number.isNaN(Date.parse(instant))) ecrire(CLES.lu(compteId), instant);
  }

  /** Raccourcis d'une touche actifs (vrai par défaut et si la valeur est illisible). */
  function raccourcisActifs() {
    return lire(CLES.raccourcis) !== 'non';
  }

  function definirRaccourcis(actifs) {
    ecrire(CLES.raccourcis, actifs ? 'oui' : 'non');
  }

  /** Menu réduit (DF-47) : faux par défaut et si la valeur est illisible. */
  function menuReduit() {
    return lire(CLES.menuReduit) === 'oui';
  }

  function definirMenuReduit(reduit) {
    ecrire(CLES.menuReduit, reduit ? 'oui' : 'non');
  }

  /**
   * Prévient `rappel(cle)` quand un autre onglet change une préférence
   * (événement « storage », émis seulement dans les autres onglets).
   * @returns {() => void} fonction qui arrête l'écoute
   */
  function ecouter(rappel) {
    const cible = fenetre === undefined ? globalThis.window ?? null : fenetre;
    if (!cible) return () => {};
    const surStockage = (evenement) => {
      if (typeof evenement.key === 'string' && evenement.key.startsWith(PREFIXE)) rappel(evenement.key);
    };
    cible.addEventListener('storage', surStockage);
    return () => cible.removeEventListener('storage', surStockage);
  }

  return Object.freeze({
    lireTheme, definirTheme, lireLu, marquerLu, raccourcisActifs, definirRaccourcis, menuReduit, definirMenuReduit, ecouter,
  });
}

export const preferences = creerPreferences();

/**
 * Nombre de nouveautés du fil : événements postérieurs au dernier lu.
 * @param {{ date: string }[]} evenements
 * @param {string|null} lu instant ISO, ou null
 */
export function compterNouveautes(evenements, lu) {
  if (!lu) return evenements.length;
  const limite = Date.parse(lu);
  return evenements.filter((e) => Date.parse(e.date) > limite).length;
}
