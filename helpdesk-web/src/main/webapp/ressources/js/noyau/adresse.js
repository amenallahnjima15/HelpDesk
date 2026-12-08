// adresse.js — adresses de l'application et contrôle du paramètre « retour ».
//
// Les adresses publiques ne changent jamais (9.2) : la future version JSP
// garde exactement les mêmes. Fonctions pures, sauf allerVersErreurInterne
// qui navigue (navigation injectable pour les tests). Aucun accès au DOM.

/** Adresses fixes de l'application (9.2, 7.3). */
export const ADRESSES = Object.freeze({
  connexion: '/connexion',
  deconnexion: '/deconnexion',
  accueil: '/app/accueil',
  erreur403: '/erreur/403',
  erreur404: '/erreur/404',
  erreur500: '/erreur/500',
});

/** Préfixe des pages authentifiées (ENF-SEC-02). */
export const PREFIXE_APPLICATION = '/app/';

/**
 * Nettoie la page demandée avant la connexion (PG-01) : seul un chemin local
 * commençant par /app/ est suivi. Tout le reste (adresse d'un autre site
 * « //exemple », schéma « https: », barre oblique inverse, segment « .. »
 * même encodé, caractère de contrôle) mène à l'accueil : la connexion ne
 * doit jamais servir de rebond vers une adresse arbitraire.
 * @param {unknown} retour valeur brute du paramètre, déjà décodée
 * @returns {string} chemin sûr
 */
export function nettoyerRetour(retour) {
  if (typeof retour !== 'string' || !retour.startsWith(PREFIXE_APPLICATION)) return ADRESSES.accueil;
  if (retour.includes('\\') || retour.includes('//')) return ADRESSES.accueil;
  if (/[\x00-\x20\x7f]/.test(retour)) return ADRESSES.accueil; // contrôle ou espace
  if (/%(2e|2f|5c|00)/i.test(retour)) return ADRESSES.accueil;
  const chemin = retour.split(/[?#]/, 1)[0];
  if (chemin.split('/').some((segment) => segment === '..' || segment === '.')) return ADRESSES.accueil;
  return retour;
}

/**
 * Adresse de connexion qui mémorise la page demandée (EF-AUT-03, PG-01).
 * @param {string} chemin chemin d'origine, requête comprise (ex. /app/tickets?vue=tous)
 */
export function adresseConnexion(chemin) {
  return `${ADRESSES.connexion}?retour=${encodeURIComponent(chemin)}`;
}

/**
 * Page où aller après la connexion, lue dans la requête (« ?retour=... »).
 * @param {string} recherche partie « ?... » de l'adresse
 */
export function lireRetour(recherche) {
  return nettoyerRetour(new URLSearchParams(recherche ?? '').get('retour'));
}

/**
 * Vrai si une entrée de menu désigne la page affichée : même chemin et, si
 * l'entrée précise une vue de liste (?vue=..., DF-24), même vue.
 * @param {string} href adresse de l'entrée (ex. /app/tickets?vue=mes-demandes)
 * @param {string} chemin chemin de la page affichée
 * @param {string} recherche partie « ?... » de la page affichée
 */
export function estEntreeActive(href, chemin, recherche) {
  const [cheminCible, requeteCible = ''] = String(href).split('#', 1)[0].split('?');
  if (cheminCible !== chemin) return false;
  const vue = new URLSearchParams(requeteCible).get('vue');
  return vue === null || new URLSearchParams(recherche ?? '').get('vue') === vue;
}

/**
 * Erreur non rattrapée : journalisée dans la console (journal de la maquette,
 * ENF-SEC-09), puis page 500 sans détail technique.
 * @param {unknown} erreur
 * @param {{ journal?: Console, naviguer?: (adresse: string) => void }} [options]
 */
export function allerVersErreurInterne(erreur, { journal = globalThis.console, naviguer } = {}) {
  journal.error('Erreur inattendue :', erreur);
  const aller = naviguer ?? ((adresse) => globalThis.location.replace(adresse));
  aller(ADRESSES.erreur500);
}
