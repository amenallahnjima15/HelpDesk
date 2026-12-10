// serveur.js — serveur simulé de la maquette : latence et pannes.
//
// Chaque service passe par appeler(operation) : l'opération s'exécute après
// une latence de 150 à 400 ms, comme un aller-retour HTTP vers l'application A.
// Deux pannes se simulent depuis le panneau de démonstration (étape 6) :
// - « serveur » : toute opération est rejetée avec SERVEUR_INDISPONIBLE, avant
//   toute écriture ;
// - « rapports » : les opérations de reporting (étape 13) sont rejetées avec
//   REPORTING_INDISPONIBLE, comme une application B arrêtée (TF-31, PG-08).
// Un réglage « Rapports lents » (étape 13, DF-35 B3) porte la latence des
// opérations de reporting à 5 secondes, pour montrer le délai de 3 secondes
// de PG-08 ; rangé dans les réglages du magasin comme les pannes.
// Les erreurs métier levées par l'opération sont transmises avec leur code.
//
// Filtre de session (étape 17, défaut ROB-3) : comme AuthentificationFilter
// (7.3) devant chaque requête de l'application A, un filtre branché par
// maquette/gabarit.js (brancherFiltre) est consulté avant chaque opération.
// S'il refuse (session expirée ou absente), il a lancé la redirection vers
// /connexion : l'opération n'est pas exécutée et la réponse n'arrive jamais,
// pour que la page ne réagisse pas pendant la redirection. Sans filtre
// branché (tests node), toute requête est admise.
//
// Décision DF-22 : l'état des pannes doit persister, mais seuls magasin.js et
// horloge.js lisent le stockage local. Retenu : il est rangé dans les
// réglages du magasin (clé « helpdesk-maquette:reglages:v1 », distincte des
// données), que magasin.js branche ici au chargement par brancherReglages.
// Seuls ce module et horloge.js lisent le hasard ou l'heure réelle.

const PANNES = Object.freeze(['serveur', 'rapports']);
const LATENCE_MIN = 150;
const LATENCE_MAX = 400;
/** Latence du reporting quand « Rapports lents » est coché (DF-35 B3). */
export const LATENCE_RAPPORTS_LENTS = 5000;

/** Erreur rendue par le serveur simulé : même forme que les refus du domaine. */
function erreurServeur(code, message) {
  return { code, regle: null, message };
}

/**
 * Crée un serveur simulé.
 * @param {{ aleatoire?: () => number, latence?: number|{ min: number, max: number },
 *   attendre?: (ms: number) => Promise<void>, reglages?: { lire: () => object, ecrire: (v: object) => void } }} [options]
 *   aleatoire : générateur dans [0, 1[ (injectable) ; latence : durée fixe
 *   (0 en test) ou bornes ; attendre : temporisation (injectable)
 */
export function creerServeur({
  aleatoire = Math.random,
  latence = { min: LATENCE_MIN, max: LATENCE_MAX },
  attendre = (ms) => new Promise((fin) => setTimeout(fin, ms)),
  reglages = null,
} = {}) {
  let persistance = reglages;
  let filtre = null;
  let enMemoire = { serveur: false, rapports: false };
  let lentsEnMemoire = false;

  const etat = () => ({ ...enMemoire, ...(persistance?.lire().pannes ?? {}) });
  const lents = () => persistance?.lire().rapportsLents ?? lentsEnMemoire;

  /** Durée de la prochaine réponse, en millisecondes. */
  function tirerLatence() {
    if (typeof latence === 'number') return latence;
    return latence.min + Math.floor(aleatoire() * (latence.max - latence.min + 1));
  }

  /**
   * Exécute une opération comme une requête au serveur.
   * @template R
   * @param {() => R} operation corps du service (lit ou modifie le magasin)
   * @param {{ rapports?: boolean }} [options] rapports : opération servie par l'application B
   * @returns {Promise<R>} rejetée avec { code, regle, message, champs? }
   */
  async function appeler(operation, { rapports = false } = {}) {
    await attendre(rapports && lents() ? LATENCE_RAPPORTS_LENTS : tirerLatence());
    const pannes = etat();
    if (pannes.serveur) throw erreurServeur('SERVEUR_INDISPONIBLE', 'Le serveur ne répond pas. Réessayez dans un instant.');
    if (filtre && !filtre()) return new Promise(() => {}); // redirection vers /connexion en cours
    if (rapports && pannes.rapports) throw erreurServeur('REPORTING_INDISPONIBLE', 'Service de reporting indisponible');
    try {
      return await operation();
    } catch (erreur) {
      if (erreur && typeof erreur.code === 'string') throw erreur; // refus métier : code transmis
      throw erreurServeur('ERREUR_INTERNE', `Erreur interne : ${erreur?.message ?? String(erreur)}`);
    }
  }

  /**
   * Active ou lève une panne simulée.
   * @param {'serveur'|'rapports'} panne
   * @param {boolean} actif
   */
  function definirPanne(panne, actif) {
    if (!PANNES.includes(panne)) throw new RangeError(`Panne inconnue : ${String(panne)}`);
    enMemoire = { ...etat(), [panne]: Boolean(actif) };
    if (persistance) persistance.ecrire({ ...persistance.lire(), pannes: enMemoire });
  }

  /** État des pannes : { serveur, rapports }. */
  function pannes() {
    return etat();
  }

  /**
   * Réglage « Rapports lents » : latence du reporting portée à 5 secondes.
   * @param {boolean} actif
   */
  function definirRapportsLents(actif) {
    lentsEnMemoire = Boolean(actif);
    if (persistance) persistance.ecrire({ ...persistance.lire(), rapportsLents: lentsEnMemoire });
  }

  /** État du réglage « Rapports lents ». */
  function rapportsLents() {
    return Boolean(lents());
  }

  /**
   * Branche le filtre de session (maquette/gabarit.js).
   * @param {() => boolean} f vrai si la requête est admise ; faux s'il a lancé une redirection
   */
  function brancherFiltre(f) {
    filtre = f;
  }

  /** Branche la persistance des pannes (réglages du magasin). */
  function brancherReglages(r) {
    persistance = r;
  }

  return Object.freeze({ appeler, definirPanne, pannes, definirRapportsLents, rapportsLents, brancherReglages, brancherFiltre });
}

/** Serveur simulé de la maquette. */
export const serveur = creerServeur();
