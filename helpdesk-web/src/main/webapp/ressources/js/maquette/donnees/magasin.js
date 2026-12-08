// magasin.js — source unique de vérité des données de la maquette.
//
// Tient lieu de base de données : un document JSON dans le stockage local du
// navigateur, sous la clé « helpdesk-maquette:v1 ». Seuls les modules de
// maquette/services l'importent (E4) : les pages n'y accèdent jamais.
//
// - lire() rend une copie : modifier la copie ne change rien.
// - modifier(fonction) applique la fonction à une copie de travail puis
//   l'enregistre ; si la fonction lève une erreur, rien n'est enregistré
//   (tout ou rien, comme une transaction du service Java, 7.4 et 7.5).
// - Clé absente, illisible ou d'une autre version : le jeu de démonstration
//   est créé à l'instant de l'horloge (10.2).
// - Stockage refusé par le navigateur : repli en mémoire, un seul
//   avertissement en console.
// - ecouter(rappel) : prévenu quand un autre onglet modifie les données
//   (événement « storage »).
//
// Les données sont relues dans le stockage à chaque opération : deux onglets
// partagent ainsi la même base, et une action fondée sur une fiche périmée
// est refusée par le contrôle de version (RG-TIC-08).

import { creerJeu as creerJeuParDefaut, VERSION_DONNEES } from './jeu-demonstration.js';
import { horloge as horlogeParDefaut } from '../horloge.js';
import { serveur } from '../serveur.js';

/** Clé versionnée des données dans le stockage local. */
export const CLE_MAGASIN = 'helpdesk-maquette:v1';

/**
 * Clé des réglages de la maquette : pannes simulées (étape 6), fonctions
 * complémentaires montrées (DF-06, étape 7). Clé inchangée.
 */
export const CLE_REGLAGES = 'helpdesk-maquette:reglages:v1';

/** Réglages par défaut : une valeur absente prend celle-ci (DF-06 : complémentaires montrées). */
export const REGLAGES_PAR_DEFAUT = Object.freeze({ complementaires: true });

const copier = (valeur) => (valeur === undefined ? undefined : JSON.parse(JSON.stringify(valeur)));

/**
 * Crée un magasin.
 * @param {{ stockage?: Storage|null, horloge?: { maintenant: () => string, remettreAZero: () => string },
 *   creerJeu?: (instant: string) => object, cible?: EventTarget|null, console?: Console }} [options]
 *   stockage : getItem/setItem/removeItem (par défaut, le stockage local du
 *   navigateur ; null : mémoire seule) ; cible : objet qui émet « storage »
 *   (par défaut, la fenêtre)
 */
export function creerMagasin({
  stockage,
  horloge = horlogeParDefaut,
  creerJeu = creerJeuParDefaut,
  cible,
  console: journal = globalThis.console,
} = {}) {
  let source; // stockage utilisable, ou null en mémoire ; résolu au premier usage
  let averti = false;
  const memoire = new Map();

  function replier(erreur) {
    source = null;
    if (!averti) {
      averti = true;
      journal.warn('Maquette : stockage local indisponible, données conservées en mémoire pour cet onglet.', erreur?.message ?? '');
    }
  }

  function acces() {
    if (source !== undefined) return source;
    try {
      source = stockage === undefined ? globalThis.window?.localStorage ?? null : stockage;
      source?.getItem(CLE_MAGASIN); // un navigateur peut refuser dès la lecture
    } catch (erreur) {
      replier(erreur);
    }
    return source;
  }

  function lireTexte(cle) {
    const s = acces();
    if (s) {
      try {
        return s.getItem(cle);
      } catch (erreur) {
        replier(erreur);
      }
    }
    return memoire.get(cle) ?? null;
  }

  function ecrireTexte(cle, texte) {
    memoire.set(cle, texte);
    const s = acces();
    if (!s) return;
    try {
      s.setItem(cle, texte);
    } catch (erreur) {
      replier(erreur);
    }
  }

  /** Document courant (objet neuf à chaque appel) ; crée le jeu s'il manque. */
  function charger() {
    const texte = lireTexte(CLE_MAGASIN);
    if (texte) {
      try {
        const donnees = JSON.parse(texte);
        if (donnees?.version === VERSION_DONNEES) return donnees;
      } catch {
        // document illisible : recréé ci-dessous
      }
    }
    const donnees = creerJeu(horloge.maintenant());
    ecrireTexte(CLE_MAGASIN, JSON.stringify(donnees));
    return donnees;
  }

  /**
   * Copie des données.
   * @returns {object}
   */
  function lire() {
    return charger();
  }

  /**
   * Applique `fonction` à une copie de travail, puis l'enregistre. Si la
   * fonction lève une erreur, rien n'est enregistré et l'erreur est relancée.
   * @template R
   * @param {(donnees: object) => R} fonction
   * @returns {R} la valeur rendue par la fonction, copiée
   */
  function modifier(fonction) {
    const travail = charger();
    const resultat = fonction(travail);
    ecrireTexte(CLE_MAGASIN, JSON.stringify(travail));
    return copier(resultat);
  }

  /**
   * Recrée le jeu de démonstration. Sans instant : l'horloge est remise à
   * l'heure réelle et le jeu créé à cet instant.
   * @param {string} [instant] ISO 8601 UTC
   */
  function reinitialiser(instant) {
    const t = instant ?? horloge.remettreAZero();
    ecrireTexte(CLE_MAGASIN, JSON.stringify(creerJeu(t)));
  }

  /**
   * Prévient `rappel` quand un autre onglet modifie les données.
   * @param {(donnees: object) => void} rappel
   * @returns {() => void} fonction qui arrête l'écoute
   */
  function ecouter(rappel) {
    const emetteur = cible === undefined ? globalThis.window ?? null : cible;
    if (!emetteur) return () => {};
    const surStockage = (evenement) => {
      if (evenement.key === CLE_MAGASIN || evenement.key === null) rappel(lire());
    };
    emetteur.addEventListener('storage', surStockage);
    return () => emetteur.removeEventListener('storage', surStockage);
  }

  /**
   * Réglages de la maquette, hors données métier (pannes simulées, DF-06) ;
   * lire() complète les valeurs absentes par REGLAGES_PAR_DEFAUT.
   * @returns {{ lire: () => object, ecrire: (valeur: object) => void }}
   */
  const reglages = Object.freeze({
    lire() {
      try {
        const lu = JSON.parse(lireTexte(CLE_REGLAGES) ?? '{}');
        return { ...REGLAGES_PAR_DEFAUT, ...(lu && typeof lu === 'object' ? lu : {}) };
      } catch {
        return { ...REGLAGES_PAR_DEFAUT };
      }
    },
    ecrire(valeur) {
      ecrireTexte(CLE_REGLAGES, JSON.stringify(valeur));
    },
  });

  return Object.freeze({ lire, modifier, reinitialiser, ecouter, reglages });
}

/** Magasin de la maquette, sur le stockage local du navigateur. */
export const magasin = creerMagasin();

// Les pannes simulées survivent au changement de page : le serveur simulé les
// range dans les réglages du magasin (le stockage local n'est lu qu'ici et
// dans horloge.js). Aucun accès au stockage avant la première opération.
serveur.brancherReglages(magasin.reglages);
