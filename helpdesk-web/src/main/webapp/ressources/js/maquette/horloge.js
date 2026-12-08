// horloge.js — seule source de l'instant courant dans la maquette (décision DF-21).
//
// maintenant() = heure réelle + décalage. Le décalage, en minutes, sert à la
// démonstration : avancer l'horloge fait vieillir les tickets et recalcule les
// états SLA à la lecture (RG-ECH-01). Il est conservé dans le stockage local
// du navigateur, sous une clé versionnée, pour survivre au changement de page.
// Dans l'application A, l'instant viendra du serveur (RG-TRA-05) : ce module
// disparaît avec le dossier maquette.
//
// Seuls ce module et donnees/magasin.js lisent le stockage local ; seuls ce
// module et serveur.js lisent l'heure réelle ou le hasard.

/** Clé du décalage dans le stockage local ; changer la version oublie l'ancien. */
export const CLE_HORLOGE = 'helpdesk-maquette:horloge:v1';

const MS_PAR_MINUTE = 60000;

/** Stockage local du navigateur, ou null s'il est absent ou refusé. */
function stockageNavigateur() {
  try {
    return globalThis.window?.localStorage ?? null;
  } catch {
    return null; // accès refusé (navigation privée, réglage du navigateur)
  }
}

/**
 * Crée une horloge de maquette.
 * @param {{ heureReelle?: () => number, stockage?: Storage|null }} [options]
 *   heureReelle : millisecondes depuis l'époque (injectable pour les tests) ;
 *   stockage : objet getItem/setItem/removeItem, ou null pour rester en mémoire
 * @returns {{ maintenant: () => string, avancer: (minutes: number) => string,
 *   remettreAZero: () => string, decalageMinutes: () => number }}
 */
export function creerHorloge({ heureReelle = () => Date.now(), stockage } = {}) {
  let memoire = 0;
  let source; // stockage résolu au premier usage, pour ne rien lire à l'import
  const acces = () => {
    if (source === undefined) source = stockage === undefined ? stockageNavigateur() : stockage;
    return source;
  };

  function decalageMinutes() {
    const s = acces();
    if (!s) return memoire;
    try {
      const n = Number.parseInt(s.getItem(CLE_HORLOGE) ?? '0', 10);
      return Number.isInteger(n) ? n : 0;
    } catch {
      return memoire;
    }
  }

  function enregistrer(minutes) {
    memoire = minutes;
    const s = acces();
    if (!s) return;
    try {
      if (minutes === 0) s.removeItem(CLE_HORLOGE);
      else s.setItem(CLE_HORLOGE, String(minutes));
    } catch {
      source = null; // stockage refusé : on garde la valeur en mémoire
    }
  }

  /** Instant courant de la maquette, ISO 8601 UTC (RG-TRA-05). */
  function maintenant() {
    return new Date(heureReelle() + decalageMinutes() * MS_PAR_MINUTE).toISOString();
  }

  /** Avance l'horloge d'un nombre entier de minutes (négatif : recule). */
  function avancer(minutes) {
    if (!Number.isInteger(minutes)) throw new TypeError(`Nombre entier de minutes attendu, reçu ${String(minutes)}`);
    enregistrer(decalageMinutes() + minutes);
    return maintenant();
  }

  /** Revient à l'heure réelle. */
  function remettreAZero() {
    enregistrer(0);
    return maintenant();
  }

  return { maintenant, avancer, remettreAZero, decalageMinutes };
}

/** Horloge de la maquette, sur le stockage local du navigateur. */
export const horloge = creerHorloge();
