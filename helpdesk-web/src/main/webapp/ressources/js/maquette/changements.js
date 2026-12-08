// changements.js — signal « les données ou les réglages ont changé », émis par
// les services de la maquette après une écriture réussie ou une action du
// panneau de démonstration, et jamais par le magasin (étape 7, E).
//
// Dans l'onglet : un EventTarget ; vers les autres onglets : un canal
// BroadcastChannel. Les pages ne l'importent pas : elles s'abonnent par un
// service (accueil.js). Dans l'application A, il n'existe pas : l'accueil se
// recalcule à chaque requête GET.

/** Nom du canal partagé entre les onglets de la maquette. */
export const NOM_CANAL = 'helpdesk-maquette:changements:v1';

function canalNavigateur() {
  try {
    if (typeof globalThis.BroadcastChannel !== 'function') return null;
    const canal = new globalThis.BroadcastChannel(NOM_CANAL);
    canal.unref?.(); // sous Node (tests), le canal ne retient pas le processus
    return canal;
  } catch {
    return null; // canal refusé : le signal reste local à l'onglet
  }
}

/**
 * Crée un signal de changements.
 * @param {{ canal?: { postMessage: Function, addEventListener: Function, removeEventListener: Function }|null }} [options]
 *   canal : par défaut, un BroadcastChannel créé au premier usage ; null : onglet seul
 * @returns {{ signaler: (origine?: string) => void, ecouter: (rappel: (origine: string) => void) => () => void }}
 */
export function creerChangements({ canal } = {}) {
  const local = new EventTarget();
  let source; // canal résolu au premier usage : rien n'est ouvert à l'import
  const acces = () => {
    if (source === undefined) source = canal === undefined ? canalNavigateur() : canal;
    return source;
  };

  /** Prévient l'onglet courant et les autres onglets. */
  function signaler(origine = 'donnees') {
    local.dispatchEvent(new CustomEvent('changement', { detail: origine }));
    try {
      acces()?.postMessage({ origine });
    } catch {
      // canal fermé : seul l'onglet courant est prévenu
    }
  }

  /**
   * Abonne `rappel` aux changements de cet onglet et des autres.
   * @returns {() => void} fonction qui arrête l'écoute
   */
  function ecouter(rappel) {
    const ici = (evenement) => rappel(evenement.detail);
    const ailleurs = (evenement) => rappel(evenement.data?.origine ?? 'donnees');
    local.addEventListener('changement', ici);
    const c = acces();
    c?.addEventListener('message', ailleurs);
    return () => {
      local.removeEventListener('changement', ici);
      c?.removeEventListener('message', ailleurs);
    };
  }

  return Object.freeze({ signaler, ecouter });
}

/** Signal de la maquette. */
export const changements = creerChangements();
