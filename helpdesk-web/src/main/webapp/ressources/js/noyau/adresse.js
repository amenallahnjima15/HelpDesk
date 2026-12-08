// adresse.js — adresses de l'application et contrôle du paramètre « retour ».
//
// Les adresses publiques ne changent jamais (9.2) : la future version JSP
// garde exactement les mêmes. Fonctions pures, sauf allerVersErreurInterne
// qui navigue (navigation injectable pour les tests). Aucun accès au DOM.
// Les codes des filtres viennent des énumérations du domaine (DF-13).

import { StatutTicket, Priorite, EtatSla, estCode } from '../domaine/enumerations.js';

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

/* ---------- Paramètres GET de la liste des tickets (PG-03, décisions DF-26 et DF-28) ---------- */

/** Adresse de la liste des tickets (PG-03). */
export const ADRESSE_LISTE = '/app/tickets';

/** Valeurs du paramètre « vue » (DF-24). */
export const VUES_LISTE = Object.freeze(['mes-demandes', 'mes-tickets', 'file-equipe', 'tous']);

/** Vue retenue quand l'adresse n'en donne aucune ou une inconnue (DF-28, B1). */
export const VUE_PAR_DEFAUT = 'mes-demandes';

/**
 * Libellé de chaque vue : titre de la page et entrée du menu (9.1, DF-28 B9).
 * Repris tel quel par commun/entete.html (vérifié par test).
 */
export const LIBELLES_VUES = Object.freeze({
  'mes-demandes': 'Mes demandes',
  'mes-tickets': 'Mes tickets',
  'file-equipe': 'File de mon équipe',
  tous: 'Tous les tickets',
});

/** Valeur du paramètre « escalade » du filtre rapide « Escaladés » (DF-30). */
export const VALEUR_ESCALADE = 'oui';

/** Entier écrit en chiffres (signe moins admis), sinon null. */
const entier = (valeur) => (typeof valeur === 'string' && /^-?\d{1,9}$/.test(valeur) ? Number(valeur) : null);
/** Identifiant d'entité : entier strictement positif, sinon null ; son existence est vérifiée par le service. */
const identifiant = (valeur) => {
  const n = entier(valeur);
  return n !== null && n > 0 ? n : null;
};

/**
 * Filtres d'une adresse de liste : vue (DF-24) ; statut et priorite,
 * répétables (:statuts de Q03 et Q05, :priorites de Q03) ; etatSla, état de
 * l'engagement de résolution (DF-26) ; escalade=oui, tickets escaladés
 * seulement (filtre rapide, DF-30), toute autre valeur ignorée ; texte (:motif de Q16) ; categorie,
 * equipe, technicien, identifiants des entités (EF-TIC-05, DF-28 B5) ; page.
 * Les codes sont ceux du 5.4 ; une valeur inconnue ou illisible est ignorée
 * (PG-03) ; l'ordre des paramètres est sans effet : les codes sont rendus
 * dans l'ordre de leur énumération, sans doublon. Le texte est rendu sans
 * blancs aux extrémités, sans contrôle de longueur ; la page est rendue
 * telle quelle si elle est entière : le service, qui connaît la longueur
 * autorisée et le nombre de pages, les contrôle (DF-28, B5 et B6).
 * @param {string} adresse ex. /app/tickets?vue=tous&statut=NOUVEAU
 * @returns {{ vue: string|null, statuts: string[], priorites: string[], etatSla: string|null, escalade: boolean,
 *   texte: string|null, categorie: number|null, equipe: number|null, technicien: number|null, page: number|null }}
 */
export function filtresDeListe(adresse) {
  const requete = String(adresse ?? '').split('#', 1)[0].split('?').slice(1).join('?');
  const p = new URLSearchParams(requete);
  const codes = (nom, enumeration) => {
    const demandes = p.getAll(nom);
    return Object.keys(enumeration).filter((code) => demandes.includes(code));
  };
  const vue = p.get('vue');
  const etatSla = p.get('etatSla');
  const texte = (p.get('texte') ?? '').trim();
  return {
    vue: VUES_LISTE.includes(vue) ? vue : null,
    statuts: codes('statut', StatutTicket),
    priorites: codes('priorite', Priorite),
    etatSla: estCode(EtatSla, etatSla) ? etatSla : null,
    escalade: p.get('escalade') === VALEUR_ESCALADE,
    texte: texte === '' ? null : texte,
    categorie: identifiant(p.get('categorie')),
    equipe: identifiant(p.get('equipe')),
    technicien: identifiant(p.get('technicien')),
    page: entier(p.get('page')),
  };
}

/**
 * Adresse de liste d'après ses filtres, réciproque de filtresDeListe : ordre
 * fixe vue, statut, priorite, etatSla, escalade, texte, categorie, equipe,
 * technicien, page ; codes dans l'ordre de leur énumération ; une valeur vide
 * ou invalide est omise ; escalade=oui seulement si escalade vaut true.
 * @param {{ vue?: string|null, statuts?: string[], priorites?: string[], etatSla?: string|null, escalade?: boolean,
 *   texte?: string|null, categorie?: number|null, equipe?: number|null, technicien?: number|null,
 *   page?: number|null }} [filtres]
 * @returns {string}
 */
export function adresseDeListe({
  vue = null, statuts = [], priorites = [], etatSla = null, escalade = false, texte = null, categorie = null, equipe = null, technicien = null, page = null,
} = {}) {
  const p = new URLSearchParams();
  if (VUES_LISTE.includes(vue)) p.append('vue', vue);
  for (const code of Object.keys(StatutTicket)) if (statuts.includes(code)) p.append('statut', code);
  for (const code of Object.keys(Priorite)) if (priorites.includes(code)) p.append('priorite', code);
  if (estCode(EtatSla, etatSla)) p.append('etatSla', etatSla);
  if (escalade === true) p.append('escalade', VALEUR_ESCALADE);
  const motif = String(texte ?? '').trim();
  if (motif !== '') p.append('texte', motif);
  for (const [nom, valeur] of [['categorie', categorie], ['equipe', equipe], ['technicien', technicien]]) {
    if (identifiant(String(valeur)) !== null) p.append(nom, String(valeur));
  }
  if (entier(String(page)) !== null) p.append('page', String(page));
  const requete = p.toString();
  return requete ? `${ADRESSE_LISTE}?${requete}` : ADRESSE_LISTE;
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
