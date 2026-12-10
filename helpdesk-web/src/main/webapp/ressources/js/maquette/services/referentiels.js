// referentiels.js — service simulé des référentiels : comptes, équipes,
// catégories, politiques SLA (futurs services d'administration de l'application A,
// pages PG-09 à PG-12, décision DF-36).
//
// - Lectures : listes filtrées (DF-26), liste des comptes par pages de 20,
//   formulaires (objet de vue + choix). Le mot de passe n'apparaît dans aucun
//   objet de vue (PG-09, E10).
// - Écritures : administrateur seulement (matrice 2.4) ; contrôles du domaine
//   (validation.js, sla.js) et règles des référentiels (RG-REF-01 à 08,
//   RG-AFF-07, RG-SLA-09) ; un seul magasin.modifier par écriture, tout ou rien
//   (E8) ; signal « donnees » après l'écriture réussie.
// - Refus : { code, regle, message, champs? , blocages? }. Champs fautifs :
//   VALIDATION ; nom ou adresse déjà pris : DOUBLON (codes de la ressource REST
//   Catégories du 8.3, repris pour les autres référentiels) ; désactivation
//   impossible : CONDITION_NON_REMPLIE, avec ce qui bloque et comment le lever.
// - Fonctions complémentaires (DF-06, DF-41) : les lectures des pages Équipes,
//   Catégories et de la réinitialisation du mot de passe disent si elles sont
//   masquées ; les écritures restent permises (DF-06 masque, n'interdit pas).
//
// Requêtes du catalogue 7.6 servies ici : Q15.

import { Role, TypeTicket, Priorite, estActif } from '../../domaine/enumerations.js';
import { peut } from '../../domaine/permissions.js';
import { longueurSaisie, validerMotDePasse, validerPolitiqueSla } from '../../domaine/validation.js';
import { formaterDateHeure, formaterDuree } from '../../noyau/format.js';
import { magasin as magasinParDefaut } from '../donnees/magasin.js';
import { serveur as serveurParDefaut } from '../serveur.js';
import { horloge as horlogeParDefaut } from '../horloge.js';
import { changements as changementsParDefaut } from '../changements.js';
import { STATUTS_CHARGE } from './selections.js';
import { compteConnecte, refus } from './tickets.js';

const texteDate = (iso) => (iso ? formaterDateHeure(iso) : null);

/** Comptes par page de PG-09 (comme EF-TIC-03). */
export const COMPTES_PAR_PAGE = 20;

/** Valeurs du filtre « etat » des pages d'administration (DF-26). */
const ETATS = Object.freeze({ actif: true, inactif: false });

/** Filtre sur l'état ; une valeur inconnue est ignorée (comme PG-03). */
const garderEtat = (etat) => (ligne) => !Object.hasOwn(ETATS, etat) || ligne.actif === ETATS[etat];

/** Messages des refus (B2 à B5), repris tels quels par les pages. */
export const MESSAGES_REFERENTIELS = Object.freeze({
  nom: 'Le nom compte de 1 à 60 caractères.',
  prenom: 'Le prénom compte de 1 à 60 caractères.',
  email: 'Saisissez une adresse électronique valide, de 120 caractères au plus.',
  emailDoublon: 'Cette adresse est déjà utilisée.',
  role: 'Choisissez un rôle.',
  equipeTechnicien: 'Choisissez l’équipe du technicien.',
  equipeHorsTechnicien: 'Seul un technicien appartient à une équipe.',
  equipeActive: 'Choisissez une équipe active.',
  service: 'Le service compte 80 caractères au plus.',
  telephone: 'Le téléphone compte 20 caractères au plus.',
  confirmation: 'La confirmation ne correspond pas au mot de passe.',
  dernierAdministrateur: 'Il doit rester au moins un administrateur actif.',
  nomEquipe: 'Le nom compte de 2 à 80 caractères.',
  nomEquipeDoublon: 'Une équipe porte déjà ce nom.',
  niveau: 'Choisissez le niveau 1 ou 2.',
  description: 'La description compte 255 caractères au plus.',
  nomCategorie: 'Le nom compte de 2 à 80 caractères.',
  nomCategorieDoublon: 'Une catégorie porte déjà ce nom.',
  type: 'Choisissez le type : incident ou demande.',
  equipeDefaut: 'Choisissez une équipe par défaut active.',
});

const LONGUEURS = Object.freeze({
  nom: [1, 60], prenom: [1, 60], email: [3, 120], service: [0, 80], telephone: [0, 20], // 5.2, PG-09
  nomEquipe: [2, 80], nomCategorie: [2, 80], description: [0, 255], // PG-10, 8.3
});

/* ---------- Sélections (DF-26 : mêmes fonctions pour les pages et les compteurs) ---------- */

/**
 * Comptes de PG-09, filtrés par rôle et par état (DF-26), par rôle puis par
 * nom. Même fonction pour la page et pour les compteurs « Comptes actifs » de
 * l'accueil, qui l'ouvrent. Valeur inconnue : ignorée.
 * @param {object} donnees
 * @param {{ role?: string, etat?: string }} [filtres]
 * @returns {object[]} lignes du magasin
 */
export function selectionnerUtilisateurs(donnees, { role, etat } = {}) {
  const ordre = Object.keys(Role);
  return donnees.utilisateurs
    .filter((u) => !Object.hasOwn(Role, role ?? '') || u.role === role)
    .filter(garderEtat(etat))
    .sort((a, b) => ordre.indexOf(a.role) - ordre.indexOf(b.role) || a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'));
}

/**
 * Équipes de PG-10, filtrées par état (DF-26) : page et compteur « Équipes actives ».
 * @param {object} donnees
 * @param {{ etat?: string }} [filtres]
 * @returns {object[]}
 */
export function selectionnerEquipes(donnees, { etat } = {}) {
  return donnees.equipes.filter(garderEtat(etat));
}

/**
 * Catégories de PG-11, filtrées par état (DF-26), par type puis par nom :
 * page et compteur « Catégories actives ».
 * @param {object} donnees
 * @param {{ etat?: string }} [filtres]
 * @returns {object[]}
 */
export function selectionnerCategories(donnees, { etat } = {}) {
  const ordre = Object.keys(TypeTicket);
  return donnees.categories
    .filter(garderEtat(etat))
    .sort((a, b) => ordre.indexOf(a.type) - ordre.indexOf(b.type) || a.nom.localeCompare(b.nom, 'fr'));
}

/** Filtres de PG-09 nettoyés : valeur inconnue -> absente. */
export function filtresComptes({ role, etat, page } = {}) {
  const numero = Number.parseInt(page, 10);
  return {
    role: Object.hasOwn(Role, role ?? '') ? role : null,
    etat: Object.hasOwn(ETATS, etat ?? '') ? etat : null,
    page: Number.isInteger(numero) && numero > 1 ? numero : null,
  };
}

/* ---------- Comptages des règles ---------- */

/** Charge d'un technicien (RG-AFF-06, RG-AFF-07) : ses tickets Affecté, En cours, En attente, Rouvert. */
export function ticketsActifsTechnicien(donnees, technicienId) {
  return donnees.tickets.filter((t) => t.technicienId === technicienId && STATUTS_CHARGE.includes(t.statut)).length;
}

const administrateursActifs = (donnees) => donnees.utilisateurs.filter((u) => u.role === 'ADMINISTRATEUR' && u.actif);

/** Vrai si le compte est le dernier administrateur actif (RG-REF-08). */
const estDernierAdministrateur = (donnees, u) =>
  u.role === 'ADMINISTRATEUR' && u.actif && administrateursActifs(donnees).length === 1;

const nombreDeTickets = (donnees, categorieId) => donnees.tickets.filter((t) => t.categorieId === categorieId).length;

/** Comment lever le refus RG-REF-08. */
export const LEVER_DERNIER_ADMINISTRATEUR = 'Créez ou activez d’abord un autre compte administrateur.';

/**
 * Refus de désactivation d'un compte, connu avant l'envoi (page de
 * confirmation) : RG-AFF-07 puis RG-REF-08 ; null si rien ne bloque.
 * @returns {{ code: string, regle: string, message: string, blocages: string[] }|null}
 */
function refusDesactivationCompte(donnees, u) {
  if (!u.actif) return null;
  const charge = u.role === 'TECHNICIEN' ? ticketsActifsTechnicien(donnees, u.id) : 0;
  if (charge > 0) return { ...refus('CONDITION_NON_REMPLIE', 'RG-AFF-07', messageChargeTechnicien(charge)), blocages: [] };
  if (estDernierAdministrateur(donnees, u)) {
    return { ...refus('CONDITION_NON_REMPLIE', 'RG-REF-08', MESSAGES_REFERENTIELS.dernierAdministrateur), blocages: [LEVER_DERNIER_ADMINISTRATEUR] };
  }
  return null;
}

/** Refus de désactivation d'une équipe (RG-REF-06), une ligne par motif ; null si rien ne bloque. */
function refusDesactivationEquipe(donnees, e) {
  const blocages = lignesBlocagesEquipe(blocagesEquipe(donnees, e.id));
  if (!e.actif || blocages.length === 0) return null;
  return { ...refus('CONDITION_NON_REMPLIE', 'RG-REF-06', 'Cette équipe ne peut pas être désactivée.'), blocages };
}

/**
 * Ce qui empêche de désactiver une équipe (RG-REF-06) : techniciens actifs,
 * tickets actifs (RG-TIC-09), catégories actives rattachées.
 * @returns {{ techniciens: number, tickets: number, categories: number }}
 */
export function blocagesEquipe(donnees, equipeId) {
  return {
    techniciens: donnees.utilisateurs.filter((u) => u.role === 'TECHNICIEN' && u.actif && u.equipeId === equipeId).length,
    tickets: donnees.tickets.filter((t) => t.equipeId === equipeId && estActif(t.statut)).length,
    categories: donnees.categories.filter((c) => c.equipeDefautId === equipeId && c.actif).length,
  };
}

const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;

/** Refus RG-AFF-07, avec le nombre de tickets (TF-25). */
export function messageChargeTechnicien(nombre, avant = 'le désactiver') {
  return `Ce technicien a ${pluriel(nombre, 'ticket actif', 'tickets actifs')} : réaffectez-les avant de ${avant}.`;
}

/**
 * Lignes du refus de désactivation d'une équipe (PG-10) : ce qui bloque et
 * comment le lever, une ligne par motif.
 * @param {{ techniciens: number, tickets: number, categories: number }} b
 * @returns {string[]}
 */
export function lignesBlocagesEquipe(b) {
  const lignes = [];
  if (b.techniciens) lignes.push(`${pluriel(b.techniciens, 'technicien actif', 'techniciens actifs')} : changez-les d’équipe ou désactivez leur compte.`);
  if (b.tickets) lignes.push(`${pluriel(b.tickets, 'ticket actif', 'tickets actifs')} : transférez-les à une autre équipe ou menez-les à leur résolution.`);
  if (b.categories) lignes.push(`${pluriel(b.categories, 'catégorie active rattachée', 'catégories actives rattachées')} : rattachez-les à une autre équipe ou désactivez-les.`);
  return lignes;
}

/* ---------- Objets de vue ---------- */

/**
 * Compte affiché (PG-09) : sans mot de passe.
 * @param {object} donnees
 * @param {object} u ligne utilisateur
 * @returns {object}
 */
export function vueCompte(donnees, u) {
  const equipe = donnees.equipes.find((e) => e.id === u.equipeId);
  return {
    id: u.id,
    nom: u.nom,
    prenom: u.prenom,
    nomComplet: `${u.prenom} ${u.nom}`,
    email: u.email,
    role: u.role,
    roleLibelle: Role[u.role],
    equipe: equipe ? { id: equipe.id, nom: equipe.nom } : null,
    service: u.service,
    telephone: u.telephone,
    actif: u.actif,
    dateCreation: u.dateCreation,
    dateCreationTexte: texteDate(u.dateCreation),
    derniereConnexion: u.derniereConnexion,
    derniereConnexionTexte: texteDate(u.derniereConnexion),
  };
}

function vueEquipe(donnees, e) {
  return {
    id: e.id,
    nom: e.nom,
    description: e.description ?? '',
    niveau: e.niveau,
    actif: e.actif,
    nbTechniciensActifs: blocagesEquipe(donnees, e.id).techniciens,
  };
}

function vueCategorie(donnees, c, { admin = true } = {}) {
  const equipe = donnees.equipes.find((e) => e.id === c.equipeDefautId);
  const nbTickets = nombreDeTickets(donnees, c.id);
  return {
    id: c.id,
    nom: c.nom,
    description: c.description ?? '',
    type: c.type,
    typeLibelle: TypeTicket[c.type],
    equipeDefaut: { id: equipe.id, nom: equipe.nom, actif: equipe.actif },
    actif: c.actif,
    // Q15 : décide entre suppression et désactivation, et fige le type (RG-REF-05).
    ...(admin ? {
      nbTickets,
      typeFige: nbTickets > 0,
      typeFigeTexte: nbTickets > 0 ? `Le type ne change plus : ${pluriel(nbTickets, 'ticket utilise', 'tickets utilisent')} cette catégorie.` : null,
    } : {}),
  };
}

const minutesTexte = (n) => `${n} min`;

function vuePolitique(p) {
  return {
    ...p,
    prioriteLibelle: Priorite[p.priorite],
    delaiPriseEnChargeTexte: formaterDuree(p.delaiPriseEnChargeMin),
    delaiResolutionTexte: formaterDuree(p.delaiResolutionMin),
    delaiPriseEnChargeMinTexte: minutesTexte(p.delaiPriseEnChargeMin),
    delaiResolutionMinTexte: minutesTexte(p.delaiResolutionMin),
    seuilAlerteTexte: `${p.seuilAlertePct} %`,
    dateModificationTexte: texteDate(p.dateModification),
  };
}

const choixEquipes = (donnees) => donnees.equipes
  .filter((e) => e.actif)
  .map((e) => ({ id: e.id, nom: e.nom }));

/* ---------- Contrôles de saisie ---------- */

const texteSaisi = (v) => String(v ?? '').trim();
const horsLongueur = (valeur, [min, max]) => longueurSaisie(valeur) < min || longueurSaisie(valeur) > max;
const memeTexte = (a, b) => texteSaisi(a).toLocaleLowerCase('fr') === texteSaisi(b).toLocaleLowerCase('fr');
const ADRESSE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Identifiant saisi (liste déroulante) : entier ou null. */
function identifiant(v) {
  const texte = texteSaisi(v);
  return /^\d+$/.test(texte) ? Number(texte) : null;
}

/** Entier saisi (minutes, pourcentage) ; autre chose : NaN, refusé par sla.js. */
function entier(v) {
  const texte = texteSaisi(v);
  return /^-?\d+$/.test(texte) ? Number(texte) : Number.NaN;
}

const erreurValidation = (regle, champs) =>
  refus('VALIDATION', regle, 'Le formulaire contient des erreurs : corrigez les champs signalés.', champs);

/**
 * Contrôle d'un compte (PG-09 ; RG-REF-01, 03 ; 5.2) et normalisation.
 * @returns {{ valeurs: object, erreurs: Record<string, string>, doublon: boolean }}
 */
function controlerCompte(donnees, saisie, existant) {
  const erreurs = {};
  const valeurs = {
    nom: texteSaisi(saisie.nom),
    prenom: texteSaisi(saisie.prenom),
    email: texteSaisi(saisie.email).toLowerCase(), // stockée en minuscules (5.2)
    role: texteSaisi(saisie.role),
    equipeId: identifiant(saisie.equipeId),
    service: texteSaisi(saisie.service),
    telephone: texteSaisi(saisie.telephone),
  };
  if (horsLongueur(valeurs.nom, LONGUEURS.nom)) erreurs.nom = MESSAGES_REFERENTIELS.nom;
  if (horsLongueur(valeurs.prenom, LONGUEURS.prenom)) erreurs.prenom = MESSAGES_REFERENTIELS.prenom;
  let doublon = false;
  if (horsLongueur(valeurs.email, LONGUEURS.email) || !ADRESSE.test(valeurs.email)) {
    erreurs.email = MESSAGES_REFERENTIELS.email;
  } else if (donnees.utilisateurs.some((u) => u.id !== existant?.id && u.email.toLowerCase() === valeurs.email)) {
    // RG-REF-01 : unique sans distinction de casse.
    erreurs.email = MESSAGES_REFERENTIELS.emailDoublon;
    doublon = true;
  }
  if (!Object.hasOwn(Role, valeurs.role)) {
    erreurs.role = MESSAGES_REFERENTIELS.role;
  } else if (valeurs.role === 'TECHNICIEN') {
    // RG-REF-03 : une équipe et une seule, existante et active.
    const equipe = donnees.equipes.find((e) => e.id === valeurs.equipeId);
    if (valeurs.equipeId === null) erreurs.equipeId = MESSAGES_REFERENTIELS.equipeTechnicien;
    else if (!equipe || (!equipe.actif && equipe.id !== existant?.equipeId)) erreurs.equipeId = MESSAGES_REFERENTIELS.equipeActive;
  } else if (texteSaisi(saisie.equipeId) !== '') {
    erreurs.equipeId = MESSAGES_REFERENTIELS.equipeHorsTechnicien; // RG-REF-03 : les autres rôles n'en ont pas
  }
  if (valeurs.role !== 'TECHNICIEN') valeurs.equipeId = null;
  if (horsLongueur(valeurs.service, LONGUEURS.service)) erreurs.service = MESSAGES_REFERENTIELS.service;
  if (horsLongueur(valeurs.telephone, LONGUEURS.telephone)) erreurs.telephone = MESSAGES_REFERENTIELS.telephone;
  return { valeurs, erreurs, doublon };
}

/** Contrôle d'une équipe (PG-10, 5.2). */
function controlerEquipe(donnees, saisie, existante) {
  const erreurs = {};
  const valeurs = {
    nom: texteSaisi(saisie.nom),
    description: texteSaisi(saisie.description),
    niveau: entier(saisie.niveau),
  };
  let doublon = false;
  if (horsLongueur(valeurs.nom, LONGUEURS.nomEquipe)) {
    erreurs.nom = MESSAGES_REFERENTIELS.nomEquipe;
  } else if (donnees.equipes.some((e) => e.id !== existante?.id && memeTexte(e.nom, valeurs.nom))) {
    erreurs.nom = MESSAGES_REFERENTIELS.nomEquipeDoublon;
    doublon = true;
  }
  if (horsLongueur(valeurs.description, LONGUEURS.description)) erreurs.description = MESSAGES_REFERENTIELS.description;
  if (valeurs.niveau !== 1 && valeurs.niveau !== 2) erreurs.niveau = MESSAGES_REFERENTIELS.niveau;
  return { valeurs, erreurs, doublon };
}

/** Contrôle d'une catégorie (PG-11, règles de la ressource REST du 8.3, RG-REF-05). */
function controlerCategorie(donnees, saisie, existante) {
  const erreurs = {};
  const valeurs = {
    nom: texteSaisi(saisie.nom),
    description: texteSaisi(saisie.description),
    type: texteSaisi(saisie.type),
    equipeDefautId: identifiant(saisie.equipeDefautId),
    actif: saisie.actif === undefined ? (existante?.actif ?? true) : saisie.actif === true || saisie.actif === 'true' || saisie.actif === 'on',
  };
  let doublon = false;
  if (horsLongueur(valeurs.nom, LONGUEURS.nomCategorie)) {
    erreurs.nom = MESSAGES_REFERENTIELS.nomCategorie;
  } else if (donnees.categories.some((c) => c.id !== existante?.id && memeTexte(c.nom, valeurs.nom))) {
    erreurs.nom = MESSAGES_REFERENTIELS.nomCategorieDoublon;
    doublon = true;
  }
  if (horsLongueur(valeurs.description, LONGUEURS.description)) erreurs.description = MESSAGES_REFERENTIELS.description;
  if (!Object.hasOwn(TypeTicket, valeurs.type)) {
    erreurs.type = MESSAGES_REFERENTIELS.type;
  } else if (existante && valeurs.type !== existante.type) {
    // RG-REF-05, RG-TYP-02 : le type d'une catégorie référencée ne change plus.
    const n = nombreDeTickets(donnees, existante.id);
    if (n > 0) erreurs.type = vueCategorie(donnees, existante).typeFigeTexte;
  }
  const equipe = donnees.equipes.find((e) => e.id === valeurs.equipeDefautId);
  if (!equipe || !equipe.actif) erreurs.equipeDefautId = MESSAGES_REFERENTIELS.equipeDefaut;
  return { valeurs, erreurs, doublon };
}

/** Refus de saisie : DOUBLON si le seul défaut est un nom ou une adresse déjà pris (8.3). */
function leverSiErreurs({ erreurs, doublon }, regle) {
  if (Object.keys(erreurs).length === 0) return;
  if (doublon && Object.keys(erreurs).length === 1) {
    throw refus('DOUBLON', regle, Object.values(erreurs)[0], erreurs);
  }
  throw erreurValidation(regle, erreurs);
}

/* ---------- Service ---------- */

/**
 * Crée le service des référentiels.
 * @param {{ magasin?: object, serveur?: object, horloge?: object, changements?: object }} [dependances]
 */
export function creerServiceReferentiels({
  magasin = magasinParDefaut,
  serveur = serveurParDefaut,
  horloge = horlogeParDefaut,
  changements = changementsParDefaut,
} = {}) {
  const ACCES_REFUSE = () => refus('ACCES_REFUSE', '2.4', 'Cette page n’est pas accessible à votre rôle.');

  /** Contrôle d'une ligne de la matrice 2.4 pour le compte connecté (relu : RG-REF-04). */
  function controler(donnees, utilisateur, fonction) {
    const u = compteConnecte(donnees, utilisateur);
    if (fonction && !peut(u, fonction)) throw ACCES_REFUSE();
    return u;
  }

  /** Lecture par un compte connecté, avec contrôle d'une ligne de la matrice 2.4. */
  function lirePour(utilisateur, fonction) {
    const donnees = magasin.lire();
    controler(donnees, utilisateur, fonction);
    return donnees;
  }

  /** Réglage DF-06 « complementaires » : vrai par défaut et si absent. */
  const complementairesMasquees = () => magasin.reglages.lire().complementaires === false;

  /** Écriture : un seul magasin.modifier (tout ou rien, E8), puis le signal. */
  async function ecrire(utilisateur, fonction, operation) {
    const resultat = await serveur.appeler(() => magasin.modifier((donnees) => {
      const u = controler(donnees, utilisateur, fonction);
      return operation(donnees, u, horloge.maintenant());
    }));
    changements.signaler('donnees');
    return resultat;
  }

  const trouver = (liste, id, message, regle) => {
    const ligne = liste.find((x) => String(x.id) === String(id));
    if (!ligne) throw refus('INTROUVABLE', regle, message);
    return ligne;
  };
  const trouverCompte = (donnees, id) => trouver(donnees.utilisateurs, id, 'Ce compte est introuvable.', 'RG-REF-04');
  const trouverEquipe = (donnees, id) => trouver(donnees.equipes, id, 'Cette équipe est introuvable.', 'RG-REF-06');
  const trouverCategorie = (donnees, id) => trouver(donnees.categories, id, 'Cette catégorie est introuvable.', 'RG-REF-05');

  /* ----- Comptes (PG-09) ----- */

  /**
   * Comptes de l'application (PG-09, RG-REF-01 à 04) par pages de 20 :
   * administrateur seulement.
   * @param {{ id: number }} utilisateur
   * @param {{ role?: string, etat?: 'actif'|'inactif', page?: number|string }} [filtres] paramètres GET (DF-26)
   * @returns {Promise<{ lignes: object[], page: number, pages: number, total: number, parPage: number,
   *   filtres: { role: string|null, etat: string|null }, roles: { code: string, libelle: string }[] }>}
   */
  function listerUtilisateurs(utilisateur, filtres = {}) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, 'GERER_REFERENTIELS');
      const f = filtresComptes(filtres ?? {});
      const retenus = selectionnerUtilisateurs(donnees, f);
      const total = retenus.length;
      const pages = Math.max(1, Math.ceil(total / COMPTES_PAR_PAGE));
      const page = Math.min(f.page ?? 1, pages);
      return {
        lignes: retenus.slice((page - 1) * COMPTES_PAR_PAGE, page * COMPTES_PAR_PAGE).map((u) => vueCompte(donnees, u)),
        page,
        pages,
        total,
        parPage: COMPTES_PAR_PAGE,
        filtres: { role: f.role, etat: f.etat },
        roles: Object.entries(Role).map(([code, libelle]) => ({ code, libelle })),
      };
    });
  }

  /**
   * Formulaire et confirmations d'un compte (PG-09) : le compte (sans mot de
   * passe), ses tickets actifs (RG-AFF-07), s'il est le dernier administrateur
   * actif (RG-REF-08), les rôles et les équipes actives.
   * @param {{ id: number }} utilisateur
   * @param {number|string|null} [id] absent : création
   */
  function formulaireCompte(utilisateur, id = null) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, 'GERER_REFERENTIELS');
      const ligne = id === null ? null : trouverCompte(donnees, id);
      const equipes = choixEquipes(donnees);
      // Équipe inactive d'un ancien technicien : gardée dans la liste pour l'afficher.
      if (ligne?.equipeId && !equipes.some((e) => e.id === ligne.equipeId)) {
        const e = donnees.equipes.find((x) => x.id === ligne.equipeId);
        if (e) equipes.push({ id: e.id, nom: `${e.nom} (inactive)` });
      }
      return {
        compte: ligne ? {
          ...vueCompte(donnees, ligne),
          ticketsActifs: ligne.role === 'TECHNICIEN' ? ticketsActifsTechnicien(donnees, ligne.id) : 0,
          dernierAdministrateur: estDernierAdministrateur(donnees, ligne),
          refusDesactivation: refusDesactivationCompte(donnees, ligne),
        } : null,
        roles: Object.entries(Role).map(([code, libelle]) => ({ code, libelle })),
        roleAvecEquipe: 'TECHNICIEN', // RG-REF-03 : seul rôle qui a une équipe
        equipes,
        reinitialisationMasquee: complementairesMasquees(),
      };
    });
  }

  /**
   * Création d'un compte (EF-ADM-01, TF-25) ; mot de passe initial (RG-REF-02).
   * Maquette (DF-21, DF-22) : le mot de passe est rangé en clair dans le champ
   * motDePasse ; l'application A n'en garde que l'empreinte BCrypt
   * (mot_de_passe_hash, 5.2). Il n'est jamais renvoyé ni réaffiché.
   * @param {{ id: number }} utilisateur
   * @param {{ nom, prenom, email, role, equipeId, service, telephone, motDePasse }} saisie
   * @returns {Promise<object>} compte créé, sans mot de passe
   */
  function creerCompte(utilisateur, saisie = {}) {
    return ecrire(utilisateur, 'GERER_REFERENTIELS', (donnees, _u, maintenant) => {
      const controle = controlerCompte(donnees, saisie, null);
      const mdp = validerMotDePasse(saisie.motDePasse);
      if (!mdp.valide) Object.assign(controle.erreurs, mdp.erreurs);
      leverSiErreurs(controle, 'RG-REF-01');
      const ligne = {
        id: donnees.prochainId.utilisateur,
        ...controle.valeurs,
        motDePasse: String(saisie.motDePasse), // maquette : en clair (DF-22) ; A : empreinte BCrypt
        actif: true,
        dateCreation: maintenant,
        derniereConnexion: null,
      };
      donnees.prochainId.utilisateur += 1;
      donnees.utilisateurs.push(ligne);
      return vueCompte(donnees, ligne);
    });
  }

  /**
   * Modification d'un compte (EF-ADM-01) : le mot de passe ne se modifie pas
   * ici. Refus : RG-AFF-07 (technicien chargé qui change d'équipe ou de rôle),
   * RG-REF-08 (dernier administrateur actif qui change de rôle).
   * @param {{ id: number }} utilisateur
   * @param {number|string} id
   * @param {object} saisie
   */
  function modifierCompte(utilisateur, id, saisie = {}) {
    return ecrire(utilisateur, 'GERER_REFERENTIELS', (donnees) => {
      const ligne = trouverCompte(donnees, id);
      const controle = controlerCompte(donnees, saisie, ligne);
      const { valeurs, erreurs } = controle;
      if (ligne.role === 'TECHNICIEN' && !erreurs.role && !erreurs.equipeId) {
        const charge = ticketsActifsTechnicien(donnees, ligne.id);
        if (charge > 0 && valeurs.role !== 'TECHNICIEN') erreurs.role = messageChargeTechnicien(charge, 'changer son rôle');
        else if (charge > 0 && valeurs.equipeId !== ligne.equipeId) erreurs.equipeId = messageChargeTechnicien(charge, 'changer son équipe');
      }
      if (!erreurs.role && valeurs.role !== 'ADMINISTRATEUR' && estDernierAdministrateur(donnees, ligne)) {
        erreurs.role = MESSAGES_REFERENTIELS.dernierAdministrateur;
      }
      leverSiErreurs(controle, 'RG-REF-01');
      Object.assign(ligne, valeurs);
      return vueCompte(donnees, ligne);
    });
  }

  /**
   * Désactivation d'un compte (RG-REF-04) : refusée pour un technicien chargé
   * (RG-AFF-07, TF-25) et pour le dernier administrateur actif (RG-REF-08).
   * Le compte ne se connecte plus (EF-AUT-01) et n'est plus affectable (RG-AFF-02).
   */
  function desactiverCompte(utilisateur, id) {
    return ecrire(utilisateur, 'GERER_REFERENTIELS', (donnees) => {
      const ligne = trouverCompte(donnees, id);
      const bloque = refusDesactivationCompte(donnees, ligne);
      if (bloque) throw bloque;
      ligne.actif = false;
      return vueCompte(donnees, ligne);
    });
  }

  /** Réactivation d'un compte (EF-ADM-01) ; un technicien doit avoir une équipe active (RG-REF-03). */
  function activerCompte(utilisateur, id) {
    return ecrire(utilisateur, 'GERER_REFERENTIELS', (donnees) => {
      const ligne = trouverCompte(donnees, id);
      if (ligne.role === 'TECHNICIEN' && !donnees.equipes.find((e) => e.id === ligne.equipeId)?.actif) {
        throw refus('CONDITION_NON_REMPLIE', 'RG-REF-03', 'L’équipe de ce technicien est inactive : modifiez d’abord son équipe.');
      }
      ligne.actif = true;
      return vueCompte(donnees, ligne);
    });
  }

  /**
   * Réinitialisation du mot de passe (EF-ADM-02, fonction C) : nouveau mot de
   * passe (RG-REF-02) et confirmation identique. Maquette : en clair (DF-22).
   * @param {{ id: number }} utilisateur
   * @param {number|string} id
   * @param {{ motDePasse: string, confirmation: string }} saisie
   */
  function reinitialiserMotDePasse(utilisateur, id, saisie = {}) {
    return ecrire(utilisateur, 'GERER_REFERENTIELS', (donnees) => {
      const ligne = trouverCompte(donnees, id);
      const { erreurs } = validerMotDePasse(saisie.motDePasse);
      if (!erreurs.motDePasse && String(saisie.confirmation ?? '') !== String(saisie.motDePasse)) {
        erreurs.confirmation = MESSAGES_REFERENTIELS.confirmation;
      }
      if (Object.keys(erreurs).length) throw erreurValidation('RG-REF-02', erreurs);
      ligne.motDePasse = String(saisie.motDePasse);
      return vueCompte(donnees, ligne);
    });
  }

  /* ----- Équipes (PG-10, fonction C) ----- */

  /**
   * Équipes (PG-10, RG-REF-06) : lisibles par tout compte connecté, pour le
   * transfert (T13) et les filtres (PG-03, PG-07).
   * @param {{ id: number }} utilisateur
   * @param {{ etat?: 'actif'|'inactif' }} [filtres] paramètre GET de PG-10 (DF-26)
   * @returns {Promise<{ id: number, nom: string, description: string, niveau: number, actif: boolean }[]>}
   */
  function listerEquipes(utilisateur, filtres = {}) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, null);
      return selectionnerEquipes(donnees, filtres).map((e) => ({ ...e }));
    });
  }

  /**
   * Liste de PG-10 : nom, niveau, techniciens actifs, état ; masquée si le
   * réglage C est décoché (DF-41).
   * @returns {Promise<{ masquee: boolean, equipes?: object[], filtres?: object }>}
   */
  function pageEquipes(utilisateur, filtres = {}) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, 'GERER_REFERENTIELS');
      if (complementairesMasquees()) return { masquee: true };
      const etat = Object.hasOwn(ETATS, filtres?.etat ?? '') ? filtres.etat : null;
      return { masquee: false, filtres: { etat }, equipes: selectionnerEquipes(donnees, { etat }).map((e) => vueEquipe(donnees, e)) };
    });
  }

  /** Formulaire et confirmation d'une équipe : l'équipe et ce qui bloque sa désactivation. */
  function formulaireEquipe(utilisateur, id = null) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, 'GERER_REFERENTIELS');
      if (complementairesMasquees()) return { masquee: true };
      const e = id === null ? null : trouverEquipe(donnees, id);
      return {
        masquee: false,
        equipe: e ? {
          ...vueEquipe(donnees, e),
          blocages: lignesBlocagesEquipe(blocagesEquipe(donnees, e.id)),
          refusDesactivation: refusDesactivationEquipe(donnees, e),
        } : null,
      };
    });
  }

  /** Création d'une équipe (EF-ADM-03) : nom unique de 2 à 80 caractères, niveau 1 ou 2. */
  function creerEquipe(utilisateur, saisie = {}) {
    return ecrire(utilisateur, 'GERER_REFERENTIELS', (donnees) => {
      const controle = controlerEquipe(donnees, saisie, null);
      leverSiErreurs(controle, 'PG-10');
      const e = { id: donnees.prochainId.equipe, ...controle.valeurs, actif: true };
      donnees.prochainId.equipe += 1;
      donnees.equipes.push(e);
      return vueEquipe(donnees, e);
    });
  }

  function modifierEquipe(utilisateur, id, saisie = {}) {
    return ecrire(utilisateur, 'GERER_REFERENTIELS', (donnees) => {
      const e = trouverEquipe(donnees, id);
      const controle = controlerEquipe(donnees, saisie, e);
      leverSiErreurs(controle, 'PG-10');
      Object.assign(e, controle.valeurs);
      return vueEquipe(donnees, e);
    });
  }

  /**
   * Désactivation d'une équipe (RG-REF-06) : refusée tant qu'elle a un
   * technicien actif, un ticket actif ou une catégorie active ; le refus porte
   * une ligne par motif (blocages).
   */
  function desactiverEquipe(utilisateur, id) {
    return ecrire(utilisateur, 'GERER_REFERENTIELS', (donnees) => {
      const e = trouverEquipe(donnees, id);
      const bloque = refusDesactivationEquipe(donnees, e);
      if (bloque) throw bloque;
      e.actif = false;
      return vueEquipe(donnees, e);
    });
  }

  /* ----- Catégories (PG-11, fonction C ; ressource REST du 8.3) ----- */

  /**
   * Catégories (PG-04, PG-11, RG-TYP-02, RG-REF-05) : lisibles par tout compte
   * connecté (matrice 2.4) ; `actives` ne garde que celles proposées à la
   * déclaration. L'administrateur reçoit aussi le nombre de tickets de chaque
   * catégorie (Q15), qui décide entre suppression et désactivation.
   * @param {{ id: number }} utilisateur
   * `etat` est le paramètre GET de PG-11 (DF-26) ; `actives: true` vaut etat=actif.
   * @param {{ actives?: boolean, etat?: 'actif'|'inactif' }} [options]
   * @returns {Promise<object[]>} par type puis par nom
   */
  function listerCategories(utilisateur, { actives = false, etat } = {}) {
    return serveur.appeler(() => {
      const donnees = magasin.lire();
      const u = controler(donnees, utilisateur, 'LIRE_CATEGORIES_API');
      const admin = peut(u, 'GERER_REFERENTIELS');
      return selectionnerCategories(donnees, { etat: actives ? 'actif' : etat })
        .map((c) => {
          const { typeFige, typeFigeTexte, ...vue } = vueCategorie(donnees, c, { admin });
          return vue;
        });
    });
  }

  /** Liste de PG-11 : nom, type, équipe par défaut, état, nombre de tickets (Q15) ; masquée (DF-41). */
  function pageCategories(utilisateur, filtres = {}) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, 'GERER_REFERENTIELS');
      if (complementairesMasquees()) return { masquee: true };
      const etat = Object.hasOwn(ETATS, filtres?.etat ?? '') ? filtres.etat : null;
      return { masquee: false, filtres: { etat }, categories: selectionnerCategories(donnees, { etat }).map((c) => vueCategorie(donnees, c)) };
    });
  }

  /** Formulaire et confirmation d'une catégorie : la catégorie (type figé ?), les types, les équipes actives. */
  function formulaireCategorie(utilisateur, id = null) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, 'GERER_REFERENTIELS');
      if (complementairesMasquees()) return { masquee: true };
      const c = id === null ? null : trouverCategorie(donnees, id);
      return {
        masquee: false,
        categorie: c ? vueCategorie(donnees, c) : null,
        types: Object.entries(TypeTicket).map(([code, libelle]) => ({ code, libelle })),
        equipes: choixEquipes(donnees),
      };
    });
  }

  /**
   * Création d'une catégorie (EF-ADM-04, 8.3) : la page et l'API appellent ce
   * même service (PG-11) ; refus VALIDATION ou DOUBLON.
   */
  function creerCategorie(utilisateur, saisie = {}) {
    return ecrire(utilisateur, 'MODIFIER_CATEGORIES_API', (donnees) => {
      const controle = controlerCategorie(donnees, saisie, null);
      leverSiErreurs(controle, '8.3');
      const c = { id: donnees.prochainId.categorie, ...controle.valeurs };
      donnees.prochainId.categorie += 1;
      donnees.categories.push(c);
      return vueCategorie(donnees, c);
    });
  }

  /** Modification d'une catégorie (8.3) ; type figé dès qu'un ticket l'utilise (RG-REF-05). */
  function modifierCategorie(utilisateur, id, saisie = {}) {
    return ecrire(utilisateur, 'MODIFIER_CATEGORIES_API', (donnees) => {
      const c = trouverCategorie(donnees, id);
      const controle = controlerCategorie(donnees, saisie, c);
      leverSiErreurs(controle, '8.3');
      Object.assign(c, controle.valeurs);
      return vueCategorie(donnees, c);
    });
  }

  /** Désactivation (RG-REF-05) : la catégorie n'est plus proposée à la déclaration ; ses tickets la gardent. */
  function desactiverCategorie(utilisateur, id) {
    return ecrire(utilisateur, 'MODIFIER_CATEGORIES_API', (donnees) => {
      const c = trouverCategorie(donnees, id);
      c.actif = false;
      return vueCategorie(donnees, c);
    });
  }

  /**
   * Q15 — Nombre de tickets d'une catégorie (RG-REF-05) : administrateur seulement.
   * @param {{ id: number }} utilisateur
   * @param {number} categorieId
   * @returns {Promise<number>}
   */
  function compterTicketsCategorie(utilisateur, categorieId) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, 'GERER_REFERENTIELS');
      return nombreDeTickets(donnees, trouverCategorie(donnees, categorieId).id);
    });
  }

  /* ----- Politiques SLA (PG-12) ----- */

  /**
   * Politiques SLA en vigueur (PG-12, RG-SLA-01, RG-REF-07) : responsable en
   * lecture seule, administrateur (matrice 2.4). De Critique à Basse.
   * @param {{ id: number }} utilisateur
   * @returns {Promise<object[]>}
   */
  function listerPolitiques(utilisateur) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, 'LIRE_POLITIQUES');
      const ordre = Object.keys(Priorite);
      return donnees.politiquesSla
        .slice()
        .sort((a, b) => ordre.indexOf(a.priorite) - ordre.indexOf(b.priorite))
        .map(vuePolitique);
    });
  }

  const trouverPolitique = (donnees, priorite) => {
    const p = donnees.politiquesSla.find((x) => x.priorite === priorite);
    if (!p) throw refus('INTROUVABLE', 'RG-REF-07', 'Cette politique est introuvable.');
    return p;
  };

  /** Formulaire d'une politique (PG-12) : administrateur seulement. */
  function formulairePolitique(utilisateur, priorite) {
    return serveur.appeler(() => {
      const donnees = lirePour(utilisateur, 'MODIFIER_POLITIQUES');
      return { politique: vuePolitique(trouverPolitique(donnees, priorite)) };
    });
  }

  /**
   * Modification d'une politique (EF-ADM-05) : délais en minutes, seuil en
   * pourcentage, contrôlés avec les trois autres politiques (RG-SLA-09). Sans
   * effet rétroactif (RG-SLA-02) : les tickets gardent les délais figés à leur
   * création ; seuls les tickets créés ou requalifiés ensuite prennent les
   * nouveaux. Ni création ni suppression (RG-REF-07).
   * @param {{ id: number }} utilisateur
   * @param {string} priorite code de Priorite
   * @param {{ delaiPriseEnChargeMin, delaiResolutionMin, seuilAlertePct }} saisie
   * @returns {Promise<object>} politique modifiée
   */
  function modifierPolitique(utilisateur, priorite, saisie = {}) {
    return ecrire(utilisateur, 'MODIFIER_POLITIQUES', (donnees, _u, maintenant) => {
      const p = trouverPolitique(donnees, priorite);
      const nouvelle = {
        priorite: p.priorite,
        delaiPriseEnChargeMin: entier(saisie.delaiPriseEnChargeMin),
        delaiResolutionMin: entier(saisie.delaiResolutionMin),
        seuilAlertePct: entier(saisie.seuilAlertePct),
      };
      const enVigueur = Object.fromEntries(donnees.politiquesSla.map((x) => [x.priorite, x]));
      const v = validerPolitiqueSla(nouvelle, enVigueur);
      if (!v.valide) throw erreurValidation('RG-SLA-09', v.erreurs);
      Object.assign(p, nouvelle, { dateModification: maintenant });
      return vuePolitique(p);
    });
  }

  return Object.freeze({
    listerUtilisateurs, formulaireCompte, creerCompte, modifierCompte, desactiverCompte, activerCompte, reinitialiserMotDePasse,
    listerEquipes, pageEquipes, formulaireEquipe, creerEquipe, modifierEquipe, desactiverEquipe,
    listerCategories, pageCategories, formulaireCategorie, creerCategorie, modifierCategorie, desactiverCategorie, compterTicketsCategorie,
    listerPolitiques, formulairePolitique, modifierPolitique,
  });
}

const service = creerServiceReferentiels();

export const {
  listerUtilisateurs, formulaireCompte, creerCompte, modifierCompte, desactiverCompte, activerCompte, reinitialiserMotDePasse,
  listerEquipes, pageEquipes, formulaireEquipe, creerEquipe, modifierEquipe, desactiverEquipe,
  listerCategories, pageCategories, formulaireCategorie, creerCategorie, modifierCategorie, desactiverCategorie, compterTicketsCategorie,
  listerPolitiques, formulairePolitique, modifierPolitique,
} = service;
