// administration.js — comportements communs des pages PG-09 à PG-12
// (décision DF-36). Aucun accès au DOM à l'import ; aucune règle métier :
// les contrôles, les refus et leurs textes viennent du service des référentiels.
//
// Schéma d'adresses (B1), comme une servlet qui lit un paramètre action :
//   /app/admin/<page>                         liste (filtres GET)
//   /app/admin/<page>?action=nouveau          formulaire de création
//   /app/admin/<page>?id=<id>&action=modifier formulaire de modification
//   /app/admin/<page>?id=<id>&action=desactiver | activer   confirmation
//   /app/admin/utilisateurs?id=<id>&action=mot-de-passe     réinitialisation
//   /app/admin/politiques-sla?priorite=<CODE>&action=modifier
// Identifiant inconnu -> /erreur/404 ; action inconnue -> la liste.
//
// Chaque vue contient la liste, le formulaire et la confirmation, marqués par
// data-vue-action (futurs <c:if> sur l'action) ; le contrôleur montre la bonne.
// Envoi : POST intercepté, appel du service, message déposé en session puis
// redirection vers la liste, qui l'affiche une fois (E5, ENF-ERG-04). Refus :
// saisie conservée, message près de chaque champ et résumé (ENF-ERG-03), ou
// encart qui dit ce qui bloque et comment le lever.

import { session } from '../maquette/session.js';
import { appliquerComplementaires } from '../maquette/gabarit.js';
import { ADRESSES, allerVersErreurInterne } from '../noyau/adresse.js';
import { zoneMessages, afficherMessage, viderMessages } from '../noyau/messages.js';
import { creerIcone } from '../composants/icone.js';
import { initialiserMenu } from '../composants/menu.js';
import { definirEnCours, estInactif } from '../composants/bouton.js';
import { MESSAGE_INDISPONIBLE } from './tickets-liste.js';
import { segmentsAdresseElectronique } from '../noyau/format.js';

export { MESSAGE_INDISPONIBLE };

/** Phrase de DF-41 : fonction complémentaire masquée, ouverte par son adresse. */
export const PHRASE_MASQUEE = 'Cette fonction complémentaire est masquée dans cette démonstration.';

/** Titre du résumé des erreurs d'un formulaire refusé (ENF-ERG-03). */
export const TITRE_RESUME = 'L’enregistrement a échoué : corrigez les champs signalés.';

/** Actions reconnues par les pages (B1). */
export const ACTIONS_ADMIN = Object.freeze(['nouveau', 'modifier', 'desactiver', 'activer', 'mot-de-passe']);

export const $ = (selecteur, racine = document) => racine.querySelector(selecteur);
export const $$ = (selecteur, racine = document) => [...racine.querySelectorAll(selecteur)];

/** Copie d'un modèle <template data-modele="…"> (futur <c:forEach>). */
export function cloner(cle) {
  return $(`template[data-modele="${cle}"]`).content.firstElementChild.cloneNode(true);
}

/** Écrit une valeur par textContent dans [data-champ="nom"] (ENF-SEC-05). */
export function texte(racine, nom, valeur) {
  for (const element of $$(`[data-champ="${nom}"]`, racine)) element.textContent = valeur ?? '';
}

/**
 * Comme texte(), pour une adresse électronique : segments écrits en nœuds de
 * texte séparés par <wbr>, pour que la coupure ne tombe qu'après « @ » ou un
 * point (refonte R6). Le texte lu (textContent) reste l'adresse entière.
 * Dans la JSP : un <c:out> par segment, séparés par <wbr>.
 * decouper : segmentsAdresseElectronique par défaut ; le profil passe
 * segmentsApresArobase (refonte R10 : coupure après « @ » seulement).
 */
export function texteAdresse(racine, nom, adresse, decouper = segmentsAdresseElectronique) {
  for (const element of $$(`[data-champ="${nom}"]`, racine)) {
    const noeuds = [];
    for (const segment of decouper(adresse)) {
      if (noeuds.length > 0) noeuds.push(document.createElement('wbr'));
      noeuds.push(document.createTextNode(segment));
    }
    element.replaceChildren(...noeuds);
  }
}

/**
 * Paramètres d'une adresse d'administration (B1) : action reconnue ou null
 * (liste), identifiant, priorité, autres paramètres (filtres de la liste).
 * @param {string} recherche partie « ?… » de l'adresse
 * @returns {{ action: string|null, id: string|null, priorite: string|null, filtres: Record<string, string> }}
 */
export function lireParametres(recherche) {
  const p = new URLSearchParams(recherche);
  const action = p.get('action');
  const filtres = {};
  for (const [cle, valeur] of p) if (!['action', 'id', 'priorite'].includes(cle)) filtres[cle] = valeur;
  return {
    action: ACTIONS_ADMIN.includes(action) ? action : null,
    id: p.get('id'),
    priorite: p.get('priorite'),
    filtres,
  };
}

/**
 * Adresse d'une page d'administration (B1) : paramètres vides omis.
 * @param {string} chemin /app/admin/…
 * @param {Record<string, string|number|null|undefined>} [parametres]
 * @returns {string}
 */
export function adresseAdmin(chemin, parametres = {}) {
  const p = new URLSearchParams();
  for (const [cle, valeur] of Object.entries(parametres)) {
    if (valeur !== null && valeur !== undefined && valeur !== '') p.set(cle, String(valeur));
  }
  const requete = p.toString();
  return requete ? `${chemin}?${requete}` : chemin;
}

/* ---------- Affichage des vues ---------- */

/** Montre la vue de l'action (data-vue-action) et la page ; cache les autres. */
export function montrerVue(nom) {
  for (const vue of $$('[data-vue-action]')) vue.hidden = vue.dataset.vueAction !== nom;
  const page = $('[data-page-admin]');
  page.hidden = false;
  page.removeAttribute('aria-busy');
  $('[data-indisponible]').hidden = true;
}

/** Titre de la page (h1 et onglet) selon l'action. */
export function definirTitre(titre) {
  $('[data-titre]').textContent = titre;
  document.title = `${titre} — HelpDesk SLA`;
}

/**
 * DF-41 : titre, phrase et lien de retour, rien d'autre.
 * @param {{ href: string, libelle: string }} retour
 */
export function afficherMasquee({ href, libelle }) {
  for (const vue of $$('[data-vue-action]')) vue.remove();
  const bloc = $('[data-masquee]');
  const lien = $('[data-lien-masquee]', bloc);
  lien.href = href;
  lien.textContent = libelle;
  bloc.hidden = false;
  const page = $('[data-page-admin]');
  page.hidden = false;
  page.removeAttribute('aria-busy');
}

/** Chargement impossible (panne simulée) : message et « Réessayer ». */
export function afficherIndisponible(relancer) {
  $('[data-page-admin]').hidden = true;
  const bloc = $('[data-indisponible]');
  bloc.hidden = false;
  const message = $('[data-indisponible-message]', bloc);
  message.textContent = '';
  requestAnimationFrame(() => {
    message.textContent = MESSAGE_INDISPONIBLE;
  });
  const bouton = $('[data-reessayer]', bloc);
  bouton.onclick = () => relancer();
}

/** Erreur de chargement : panne -> message ; refus -> 403 ; introuvable -> 404 ; reste -> 500. */
export function traiterErreurChargement(erreur, relancer) {
  const code = erreur?.code;
  if (code === 'SERVEUR_INDISPONIBLE') afficherIndisponible(relancer);
  else if (code === 'ACCES_REFUSE') location.replace(ADRESSES.erreur403);
  else if (code === 'INTROUVABLE') location.replace(ADRESSES.erreur404);
  else allerVersErreurInterne(erreur);
}

/* ---------- Éléments de liste ---------- */

/**
 * État d'un référentiel, sans couleur (DF-05) : « Actif » discret (point plein
 * et texte), « Inactif » avec un point creux ; la ligne inactive est atténuée
 * par la feuille (refonte R5). Le texte porte toujours l'état.
 */
export function creerPastilleEtat(actif) {
  const span = document.createElement('span');
  span.className = actif ? 'pastille pastille-etat' : 'pastille pastille-etat pastille-etat-inactif';
  span.textContent = actif ? 'Actif' : 'Inactif';
  return span;
}

/**
 * Le menu flotte au-dessus du cadre du tableau (qui défile) : placé en
 * position fixe sous son bouton à l'ouverture, refermé au défilement.
 */
function placerMenu(conteneur) {
  const bouton = $('[aria-haspopup="menu"]', conteneur);
  const liste = $('[role="menu"]', conteneur);
  const placer = () => {
    if (bouton.getAttribute('aria-expanded') !== 'true') return;
    const cadre = bouton.getBoundingClientRect();
    liste.classList.add('menu-liste-fixe');
    const largeur = liste.offsetWidth;
    const gauche = Math.max(8, Math.min(cadre.right - largeur, document.documentElement.clientWidth - largeur - 8));
    liste.style.left = `${gauche}px`;
    const hauteur = liste.offsetHeight;
    const dessous = cadre.bottom + 4;
    liste.style.top = `${dessous + hauteur > document.documentElement.clientHeight ? Math.max(8, cadre.top - hauteur - 4) : dessous}px`;
  };
  bouton.addEventListener('click', placer);
  bouton.addEventListener('keydown', () => requestAnimationFrame(placer));
  window.addEventListener('scroll', () => {
    if (bouton.getAttribute('aria-expanded') === 'true') bouton.click();
  }, { passive: true, capture: true });
  window.addEventListener('resize', placer);
}

/**
 * Cellule d'actions d'une ligne (DF-05) : « Modifier », puis un menu pour les
 * autres actions (désactiver, activer, réinitialiser le mot de passe).
 * @param {{ cle: string, nom: string, modifier: string,
 *   menu?: { libelle: string, href: string, complementaire?: boolean }[] }} options
 * @returns {HTMLElement}
 */
export function creerActionsLigne({ cle, nom, modifier, menu = [] }) {
  const cellule = cloner('actions');
  const lien = $('[data-modifier]', cellule);
  lien.href = modifier;
  texte(lien, 'nom', nom);
  const conteneur = $('[data-menu]', cellule);
  if (menu.length === 0) {
    // Aucune autre action (équipe ou catégorie inactive) : place réservée, alignement gardé.
    const vide = document.createElement('span');
    vide.className = 'admin-actions-vide';
    conteneur.replaceWith(vide);
    return cellule;
  }
  const bouton = $('[aria-haspopup="menu"]', conteneur);
  const liste = $('[role="menu"]', conteneur);
  liste.id = `menu-${cle}`;
  bouton.setAttribute('aria-controls', liste.id);
  bouton.setAttribute('aria-label', `Autres actions : ${nom}`);
  liste.setAttribute('aria-label', `Autres actions : ${nom}`);
  for (const element of menu) {
    const li = cloner('menu-element');
    const entree = $('[role="menuitem"]', li);
    entree.textContent = element.libelle;
    entree.dataset.valeur = element.href;
    if (element.complementaire) li.dataset.complementaire = '';
    liste.append(li);
  }
  conteneur.addEventListener('menu:choix', (evenement) => location.assign(evenement.detail.valeur));
  return cellule;
}

/**
 * Remplace les lignes d'un tableau, puis branche les menus des lignes : le
 * composant retrouve sa liste par son id, une fois la ligne dans la page.
 * Les blocs complémentaires créés suivent le réglage (DF-06).
 */
export function remplacerLignes(corps, lignes) {
  corps.replaceChildren(...lignes);
  for (const conteneur of $$('[data-menu]', corps)) {
    initialiserMenu(conteneur);
    placerMenu(conteneur);
  }
  appliquerComplementaires(corps);
}

/**
 * Remplit une liste déroulante : options gardées (« Choisissez… »), puis une
 * option par choix, par textContent.
 * @param {HTMLSelectElement} select
 * @param {{ valeur: string|number, libelle: string }[]} choix
 * @param {string|number|null} [valeur]
 */
export function remplirSelect(select, choix, valeur = null) {
  for (const option of $$('option[data-choix]', select)) option.remove();
  for (const c of choix) {
    const option = document.createElement('option');
    option.value = String(c.valeur);
    option.textContent = c.libelle;
    option.dataset.choix = '';
    select.append(option);
  }
  select.value = valeur === null || valeur === undefined ? '' : String(valeur);
}

/* ---------- Formulaires ---------- */

function cibleDuBloc(bloc) {
  if (bloc.matches('fieldset')) return $('input', bloc);
  return $('.champ-controle', bloc) ?? bloc;
}

function afficherErreurChamp(bloc, message) {
  const zone = $(`[data-erreur-champ="${bloc.dataset.bloc}"]`, bloc);
  const controles = bloc.matches('fieldset') ? $$('input', bloc) : $$('.champ-controle', bloc);
  bloc.classList.toggle('bloc-en-erreur', Boolean(message));
  if (message) {
    const libelle = document.createElement('span');
    libelle.textContent = message;
    zone.replaceChildren(creerIcone('exclamation'), libelle);
    zone.hidden = false;
    for (const c of controles) c.setAttribute('aria-invalid', 'true');
  } else {
    zone.replaceChildren();
    zone.hidden = true;
    for (const c of controles) c.removeAttribute('aria-invalid');
  }
}

/** Retire les messages d'erreur, le résumé et l'encart de refus d'une vue. */
export function effacerErreurs(vue) {
  for (const bloc of $$('[data-bloc]', vue)) afficherErreurChamp(bloc, null);
  const resume = $('[data-resume-erreurs]', vue);
  if (resume) {
    resume.hidden = true;
    $('[data-resume-liste]', resume).replaceChildren();
  }
  const refus = $('[data-refus]', vue);
  if (refus) refus.hidden = true;
}

/**
 * Message près de chaque champ fautif et résumé en tête, focus sur le résumé ;
 * la saisie reste (ENF-ERG-03).
 * @param {HTMLElement} vue
 * @param {Record<string, string>} champs message par champ
 */
export function afficherErreurs(vue, champs) {
  const lignes = [];
  const connus = new Set();
  for (const bloc of $$('[data-bloc]', vue)) {
    const message = champs[bloc.dataset.bloc] ?? null;
    afficherErreurChamp(bloc, message);
    if (!message || bloc.closest('[hidden]')) continue;
    connus.add(bloc.dataset.bloc);
    const ligne = cloner('erreur');
    const lien = $('[data-champ="lien"]', ligne);
    const cible = cibleDuBloc(bloc);
    if (cible.id) lien.href = `#${cible.id}`;
    lien.textContent = `${bloc.dataset.libelleErreur} : ${message}`;
    lien.addEventListener('click', (evenement) => {
      evenement.preventDefault();
      cible.focus();
    });
    lignes.push(ligne);
  }
  for (const [champ, message] of Object.entries(champs)) {
    if (connus.has(champ)) continue;
    const li = document.createElement('li');
    li.textContent = message;
    lignes.push(li);
  }
  const resume = $('[data-resume-erreurs]', vue);
  $('[data-resume-titre]', resume).textContent = TITRE_RESUME;
  $('[data-resume-liste]', resume).replaceChildren(...lignes);
  resume.hidden = false;
  viderMessages(zoneMessages());
  resume.focus();
}

/**
 * Encart de refus (DF-05) : ce qui bloque, puis comment le lever.
 * @param {HTMLElement} vue
 * @param {{ message: string, blocages?: string[] }} refus
 * @param {{ focus?: boolean }} [options]
 */
export function afficherRefus(vue, { message, blocages = [] }, { focus = true } = {}) {
  const bloc = $('[data-refus]', vue);
  texte(bloc, 'refus', message);
  const liste = $('[data-refus-liste]', bloc);
  liste.replaceChildren(...blocages.map((ligne) => {
    const li = document.createElement('li');
    li.textContent = ligne;
    return li;
  }));
  liste.hidden = blocages.length === 0;
  bloc.hidden = false;
  if (focus) bloc.focus();
}

/**
 * Branche l'envoi d'un formulaire (POST intercepté, E5) : une seule écriture
 * par clic ; succès -> message déposé et redirection ; refus -> champs,
 * encart ou page d'erreur.
 * @param {HTMLFormElement} formulaire
 * @param {{ vue: HTMLElement, envoyer: () => Promise<object>, succes: (resultat: object) => string, adresse: string }} options
 */
export function brancherEnvoi(formulaire, { vue, envoyer, succes, adresse }) {
  formulaire.addEventListener('submit', async (evenement) => {
    evenement.preventDefault();
    const bouton = $('[data-envoi]', formulaire);
    if (estInactif(bouton)) return; // double clic : une seule écriture
    effacerErreurs(vue);
    definirEnCours(bouton, true);
    try {
      const resultat = await envoyer();
      session.deposerMessage('confirmation', succes(resultat));
      location.replace(adresse);
    } catch (erreur) {
      definirEnCours(bouton, false);
      const code = erreur?.code;
      if (code === 'SERVEUR_INDISPONIBLE') {
        afficherMessage(zoneMessages(), { type: 'erreur', texte: MESSAGE_INDISPONIBLE }, { focus: true });
      } else if (erreur?.champs) {
        afficherErreurs(vue, erreur.champs);
      } else if (code === 'CONDITION_NON_REMPLIE') {
        afficherRefus(vue, erreur);
      } else if (code === 'ACCES_REFUSE') {
        location.replace(ADRESSES.erreur403);
      } else if (code === 'INTROUVABLE') {
        location.replace(ADRESSES.erreur404);
      } else {
        allerVersErreurInterne(erreur);
      }
    }
  });
}

/**
 * Saisie d'un formulaire : valeur de chaque champ nommé, champs cachés de
 * la vue exclus (bloc masqué) ; cases à cocher : vrai ou faux.
 * @param {HTMLFormElement} formulaire
 * @returns {Record<string, string|boolean>}
 */
export function lireSaisie(formulaire) {
  const saisie = {};
  for (const element of formulaire.elements) {
    if (!element.name || element.type === 'submit' || element.closest('[hidden]')) continue;
    if (element.type === 'checkbox') saisie[element.name] = element.checked;
    else if (element.type === 'radio') {
      if (element.checked) saisie[element.name] = element.value;
      else saisie[element.name] ??= '';
    } else saisie[element.name] = element.value;
  }
  return saisie;
}

/** Compte connecté (la garde a déjà redirigé sinon). */
export function utilisateurConnecte() {
  const courante = session.lire();
  return courante ? { id: courante.compte.id } : null;
}
