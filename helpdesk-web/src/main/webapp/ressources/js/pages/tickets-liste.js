// tickets-liste.js — contrôleur de PG-03 : liste des tickets, quatre vues.
//
// La vue (tickets/liste.html) porte le formulaire de filtres, le tableau et
// les modèles de ligne ; ce contrôleur joue le rôle de TicketListeServlet et
// du rendu JSP : il lit les paramètres GET (filtresDeListe), appelle le
// service une fois par affichage, puis n'écrit que des valeurs, par
// textContent ou par attribut (ENF-SEC-05). Décision DF-28 :
// - B1 : vue absente ou inconnue -> mes-demandes ; vue d'un autre rôle ->
//   refus du service, puis /erreur/403 ;
// - B7 : le formulaire part en GET ; l'adresse est construite par
//   adresseDeListe, réciproque de filtresDeListe ; changer un filtre ramène
//   à la page 1 (le formulaire n'envoie pas de page) ;
// - B8 : « M'attribuer » est un POST intercepté (TicketActionServlet) :
//   succès -> fiche et message ; conflit ou autre refus -> même liste et
//   message ; panne -> message, rien n'est écrit. Le message transite par la
//   session et ne s'affiche qu'une fois (7.4, E5) ;
// - B10 : actualisation toutes les 30 s, au retour sur l'onglet et sur signal
//   de changement ; en pause quand l'onglet est caché ; ni focus déplacé ni
//   annonce ; échec : lignes conservées et note ; session non prolongée.
// Décision DF-50 (refonte R3, étendue en R8), refonte 9 écrans (D-04) :
// Statut, Priorité et Catégorie en ligne ; les autres filtres se replient
// derrière « Plus de filtres (n) », n = nombre de ces filtres appliqués ;
// repliés même avec un filtre appliqué (réponse du 11/12/2026, R4), ouverts
// d'office seulement si la recherche est refusée.
// Refonte R8 (référence « Liste des tickets ») : onglets de statut avec leur
// nombre (service, DF-26), colonne SLA (temps et état écrits), menu « … » par
// ligne avec les seules actions permises (ENF-ERG-06), liens vers PG-06.
// Correction 3 (refonte R3) : le titre complet est aussi dans title (titre coupé
// par des points de suspension entre 768 et 1 279 px) ; le type est repris en
// ligne secondaire de la colonne Catégorie.
// Refonte R4 : de 768 à 1 023 px, le statut est repris sous la priorité et la
// personne sous le titre (colonnes Statut et Technicien masquées) : l'échéance
// garde la largeur de ses lignes, aucune information n'est retirée.
// Décision DF-30 : filtres rapides « À risque », « Dépassés », « Escaladés »,
// liens vers la même vue (adresseDeListe) ; actif : aria-current="true", et
// son lien retire le filtre.

import { rechercher, agir, surveillerChangements } from '../maquette/services/tickets.js';
import { session } from '../maquette/session.js';
import { appliquerComplementaires, verifierSessionSansActivite } from '../maquette/gabarit.js';
import {
  ADRESSES, adresseDeListe, filtresDeListe, LIBELLES_VUES, VUE_PAR_DEFAUT, VALEUR_ESCALADE, allerVersErreurInterne,
} from '../noyau/adresse.js';
import { zoneMessages, afficherMessage } from '../noyau/messages.js';
import { creerPastilleStatut, creerPastilleSla, creerPriorite, creerMarqueEscalade, creerTempsSla } from '../composants/pastille.js';
import { initialiserMenu } from '../composants/menu.js';
import { creerPagination } from '../composants/pagination.js';
import { adresseAction } from './tickets-detail.js';
import { creerLignesSquelette } from '../composants/tableau.js';
import { definirEnCours, estInactif } from '../composants/bouton.js';
import { creerIcone } from '../composants/icone.js';

/** Période de l'actualisation automatique (B10). */
export const PERIODE_RAFRAICHISSEMENT_MS = 30000;

export const MESSAGE_INDISPONIBLE = 'Le service est momentanément indisponible. Réessayez dans un instant.';

/** Conflit de version sur « M'attribuer » (TF-10, CU-04 A2, DF-28 B8). */
export const MESSAGE_CONFLIT = 'Ce ticket vient d\'être pris par un autre technicien. La liste a été rechargée.';

/** Lignes squelettes pendant le chargement. */
const LIGNES_SQUELETTE = 5;

/** Phrases propres à la page (pures). */
export const texteEchecMiseAJour = (heure) => `Mise à jour impossible ; liste calculée à ${heure}.`;
export const texteAttribution = (fiche) => `Ticket ${fiche.reference} attribué : il passe ${fiche.statutLibelle}.`;

/**
 * Adresse de la fiche d'un ticket (PG-05) ; « retour » mémorise la page
 * d'origine, requête comprise : le lien « Retour à la liste » de la fiche y
 * ramène, filtres compris (DF-32 B9). Seule fabrique d'adresse de fiche.
 * @param {string} reference
 * @param {string|null} [retour] chemin d'origine (liste, accueil)
 */
export function adresseFiche(reference, retour = null) {
  const base = `/app/tickets/detail?ref=${encodeURIComponent(reference)}`;
  return retour ? `${base}&retour=${encodeURIComponent(retour)}` : base;
}

/**
 * Nombre de filtres appliqués parmi ceux que la vue propose (DF-50), pour la
 * bascule « Filtres » : chaque critère compte une fois (Statut, Priorité,
 * recherche, Catégorie, Équipe, Technicien, État SLA).
 * @param {object} f filtresAppliques du service (texte refusé : null)
 * @param {(nom: string) => boolean} propose le champ existe dans la vue
 */
export function nombreFiltresAppliques(f, propose) {
  const criteres = [
    ['statut', f.statuts.length > 0], ['priorite', f.priorites.length > 0], ['texte', f.texte !== null],
    ['categorie', f.categorie !== null], ['equipe', f.equipe !== null], ['technicien', f.technicien !== null], ['etatSla', f.etatSla !== null],
  ];
  return criteres.filter(([nom, applique]) => applique && propose(nom)).length;
}

const cheminCourant = () => `${location.pathname}${location.search}`;
const $ = (selecteur, racine = document) => racine.querySelector(selecteur);

function cloner(cle) {
  return $(`template[data-modele="${cle}"]`).content.firstElementChild.cloneNode(true);
}

/* ---------- Préparation selon la vue (futurs <c:if>) ---------- */

/** Retire ce qui n'appartient pas à la vue, dans la page et dans les modèles. */
function retirerAutresVues(vue) {
  const racines = [document, ...[...document.querySelectorAll('template')].map((t) => t.content)];
  for (const racine of racines) {
    for (const element of racine.querySelectorAll('[data-vues]')) {
      if (!element.dataset.vues.split(/\s+/).includes(vue)) element.remove();
    }
  }
}

function preparerVue(vue) {
  const libelle = LIBELLES_VUES[vue];
  $('.liste-tete h1').textContent = libelle;
  document.title = `${libelle} — HelpDesk SLA`;
  retirerAutresVues(vue);
  $('[data-champ-vue]').value = vue;
  $('[data-effacer]').href = adresseDeListe({ vue });
  // Entrée du menu de la vue (DF-24) : aussi quand la vue a été déduite (B1).
  if (!$('.menu-principal a[aria-current]')) {
    const entree = [...document.querySelectorAll('.menu-principal a[href]')].find((a) => a.getAttribute('href') === adresseDeListe({ vue }));
    entree?.setAttribute('aria-current', 'page');
  }
}

const nbColonnes = () => document.querySelectorAll('[data-tableau] thead th').length;

/* ---------- Formulaire de filtres ---------- */

/** Options des filtres (choix du service) et valeurs appliquées ; une seule fois. */
function remplirFiltres(resultat) {
  const f = resultat.filtresAppliques;
  const formulaire = $('[data-filtres]');
  for (const [cle, nom, coches] of [['statuts', 'statut', f.statuts], ['priorites', 'priorite', f.priorites]]) {
    const conteneur = $(`[data-options="${cle}"]`, formulaire);
    if (!conteneur) continue;
    conteneur.replaceChildren(
      ...resultat.choix[cle].map(({ code, libelle }) => {
        const etiquette = cloner('case');
        const caseACocher = $('[data-champ="case"]', etiquette);
        caseACocher.name = nom;
        caseACocher.value = code;
        caseACocher.checked = coches.includes(code);
        $('[data-champ="libelle"]', etiquette).textContent = libelle;
        return etiquette;
      }),
    );
  }
  const listes = [['categories', 'categorie'], ['equipes', 'equipe'], ['techniciens', 'technicien'], ['etatsSla', 'etatSla']];
  for (const [cle, champ] of listes) {
    const select = $(`select[data-options="${cle}"]`, formulaire);
    if (!select) continue;
    const valeur = f[champ];
    for (const choix of resultat.choix[cle]) {
      const option = cloner('option');
      option.value = String(choix.id ?? choix.code);
      option.textContent = choix.nom ?? choix.libelle;
      option.selected = valeur !== null && String(valeur) === option.value;
      select.append(option);
    }
  }
  const texte = $('[name="texte"]', formulaire);
  if (texte) texte.value = resultat.texteSaisi;
  $('[data-champ-escalade]', formulaire).disabled = !f.escalade;
  remplirFiltresRapides(resultat.filtresRapides);
  afficherErreurTexte(resultat.erreurs.texte ?? null);
  for (const menu of formulaire.querySelectorAll('[data-filtre-menu]')) compterCoches(menu);
  // « Plus de filtres (n) » (D-04) : n compte les filtres appliqués du panneau
  // seulement ; Statut, Priorité et Catégorie sont visibles en ligne.
  const panneau = $('[data-filtres-repli]', formulaire);
  const n = nombreFiltresAppliques(f, (nom) => Boolean(panneau?.querySelector(`[name="${nom}"]`)));
  $('[data-nombre-filtres]', formulaire).textContent = n > 0 ? ` (${n})` : '';
  ouvrirFiltresDOffice(Boolean(resultat.erreurs.texte));
}

/** Bascule « Filtres avancés » (DF-50, refonte R8) : ouverte d'office si la recherche est refusée. */
function ouvrirFiltresDOffice(ouvrir) {
  const repli = $('[data-filtres-repli]');
  if (repli && ouvrir) repli.open = true;
}

function afficherErreurTexte(message) {
  const zone = $('[data-erreur-champ="texte"]');
  const champ = $('[name="texte"]');
  if (!zone || !champ) return;
  if (message) {
    const libelle = document.createElement('span');
    libelle.textContent = message;
    zone.replaceChildren(creerIcone('exclamation'), libelle);
    zone.hidden = false;
    champ.setAttribute('aria-invalid', 'true');
  } else {
    zone.replaceChildren();
    zone.hidden = true;
    champ.removeAttribute('aria-invalid');
  }
}

/** Liens des filtres rapides (DF-30) : adresse canonique, filtre actif signalé. */
function remplirFiltresRapides(rapides) {
  for (const { cle, actif, filtres } of rapides) {
    const lien = $(`[data-filtre-rapide="${cle}"]`);
    if (!lien) continue;
    lien.href = adresseDeListe(filtres);
    if (actif) lien.setAttribute('aria-current', 'true');
    else lien.removeAttribute('aria-current');
  }
}

/** Nombre de cases cochées, rappelé sur le bouton du menu (« Statut (2) »). */
function compterCoches(menu) {
  const n = menu.querySelectorAll('input:checked').length;
  $('[data-nombre-coches]', menu).textContent = n > 0 ? ` (${n})` : '';
}

const identifiant = (valeur) => (valeur ? Number(valeur) : null);

/** Envoi GET intercepté : adresse canonique (adresseDeListe), page 1 (B6, B7). */
function brancherFiltres(vue) {
  const formulaire = $('[data-filtres]');
  formulaire.addEventListener('submit', (evenement) => {
    evenement.preventDefault();
    const d = new FormData(formulaire);
    location.assign(adresseDeListe({
      vue,
      statuts: d.getAll('statut'),
      priorites: d.getAll('priorite'),
      etatSla: d.get('etatSla') || null,
      escalade: d.get('escalade') === VALEUR_ESCALADE,
      texte: d.get('texte'),
      categorie: identifiant(d.get('categorie')),
      equipe: identifiant(d.get('equipe')),
      technicien: identifiant(d.get('technicien')),
    }));
  });
  formulaire.addEventListener('change', (evenement) => {
    const menu = evenement.target.closest('[data-filtre-menu]');
    if (menu) compterCoches(menu);
  });

  // Menus déroulants des cases à cocher : un seul ouvert ; Échap ou un clic ailleurs le ferme.
  const menus = [...formulaire.querySelectorAll('[data-filtre-menu]')];
  for (const menu of menus) {
    menu.addEventListener('toggle', () => {
      if (menu.open) for (const autre of menus) if (autre !== menu) autre.open = false;
    });
    menu.addEventListener('keydown', (evenement) => {
      if (evenement.key === 'Escape' && menu.open) {
        menu.open = false;
        $('summary', menu).focus();
      }
    });
  }
  document.addEventListener('click', (evenement) => {
    for (const menu of menus) if (menu.open && !menu.contains(evenement.target)) menu.open = false;
  });
}

/* ---------- Tableau ---------- */

function remplirLigne(ligne, rang) {
  const tr = cloner('ligne');
  const champ = (nom) => $(`[data-champ="${nom}"]`, tr);
  const emplacement = (nom) => $(`[data-emplacement="${nom}"]`, tr);

  champ('lien').href = adresseFiche(ligne.reference, cheminCourant());
  champ('reference').textContent = ligne.reference;
  champ('titre').textContent = ligne.titre;
  champ('titre').title = ligne.titre; // titre coupé entre 768 et 1 279 px : texte complet (correction 3)
  if (ligne.escalade) emplacement('escalade').replaceWith(creerMarqueEscalade());
  else emplacement('escalade').remove();
  emplacement('priorite').replaceWith(creerPriorite(ligne.priorite));
  emplacement('statut').replaceWith(creerPastilleStatut(ligne.statut));
  emplacement('statutSecondaire').replaceWith(creerPastilleStatut(ligne.statut));

  // SLA (refonte R8) : temps restant ou retard de la résolution, puis l'état écrit.
  const r = ligne.resolution;
  if (r.tempsRestantTexte) emplacement('temps').replaceWith(creerTempsSla(r.etat, r.tempsRestantTexte, { avecEtat: false }));
  else emplacement('temps').remove();
  emplacement('etat').replaceWith(creerPastilleSla(r.etat));
  // Échéance (B3) : résolution, puis prise en charge attendue.
  champ('echeance').textContent = r.echeanceTexte;
  if (ligne.priseEnChargeAttendue) {
    champ('priseTexte').textContent = ligne.priseEnChargeAttendue.texte;
    emplacement('priseEtat').replaceWith(creerPastilleSla(ligne.priseEnChargeAttendue.etat));
  } else {
    champ('prise').remove();
  }

  champ('personne').textContent = ligne.personne.nom;
  champ('personneSecondaire').textContent = ligne.personne.nom;
  champ('typeSecondaire').textContent = ligne.typeLibelle;
  champ('categorie').textContent = ligne.categorie.nom;

  // « M'attribuer » : seulement si le domaine le permet (ENF-ERG-06, RG-AFF-09).
  const attribuer = champ('attribuer');
  if (attribuer) {
    if (ligne.actions.sAttribuer) {
      champ('ref').value = ligne.reference;
      champ('version').value = String(ligne.version);
      champ('refBouton').textContent = ligne.reference;
    } else {
      attribuer.closest('form').remove();
    }
  }
  remplirMenuLigne(tr, ligne, rang);
  return tr;
}

/**
 * Menu « … » d'une ligne (refonte R8) : « Ouvrir la fiche », puis les actions
 * permises (actionsLigne du service, les mêmes que la fiche), chacune lien vers
 * sa page d'action PG-06 (adresseAction, retour = cette liste, DF-33).
 */
function remplirMenuLigne(tr, ligne, rang) {
  const menu = $('[data-menu-ligne]', tr);
  if (!menu) return;
  const champ = (nom) => $(`[data-champ="${nom}"]`, menu);
  const id = `menu-ligne-${rang}`;
  const nom = `Actions du ticket ${ligne.reference}`;
  menu.dataset.ref = ligne.reference;
  champ('menuBouton').setAttribute('aria-controls', id);
  champ('refMenu').textContent = ligne.reference;
  const liste = champ('menuListe');
  liste.id = id;
  liste.setAttribute('aria-label', nom);
  champ('menuFiche').href = adresseFiche(ligne.reference, cheminCourant());
  for (const a of ligne.actionsLigne) {
    const li = cloner('action-ligne');
    const lien = $('[data-champ="lien"]', li);
    lien.href = adresseAction(ligne.reference, a.action, cheminCourant());
    lien.textContent = a.libelle;
    if (a.complementaire) li.dataset.complementaire = '';
    liste.append(li);
  }
}

/** Après insertion dans la page : menus branchés (aria-controls), complémentaires masquées (DF-06). */
function brancherMenusLignes(corps) {
  for (const menu of corps.querySelectorAll('[data-menu-ligne]')) initialiserMenu(menu);
  appliquerComplementaires(corps);
}

/**
 * Texte du nombre d'une option de statut : « (3) » ; rien sans nombre. Espace
 * insécable devant : le nombre ne passe jamais seul à la ligne (relevé à 360 px).
 */
export const texteNombreStatut = (nombre) => (Number.isInteger(nombre) ? `\u00a0(${nombre})` : '');

/**
 * Nombres du menu « Statut » (refonte 9 écrans, phase 7, D-04 ; remplace les
 * onglets de statut de R8) : chaque option porte le nombre de lignes de la
 * liste ouverte par ce seul statut (ongletsStatut, DF-26), relu à chaque
 * actualisation. Rouvert et Annulé n'ont pas de nombre (pas d'onglet en R8).
 */
function remplirNombresStatut(onglets) {
  const nombres = new Map(onglets.filter((o) => o.code).map((o) => [o.code, o.nombre]));
  for (const caseACocher of document.querySelectorAll('[data-options="statuts"] input[name="statut"]')) {
    const zone = caseACocher.closest('label')?.querySelector('[data-champ="nombre"]');
    if (zone) zone.textContent = texteNombreStatut(nombres.get(caseACocher.value));
  }
}

function ligneVide(resultat) {
  const tr = cloner('vide');
  $('[data-champ="cellule"]', tr).colSpan = nbColonnes();
  const garde = resultat.avecFiltres ? 'filtres' : resultat.vue;
  for (const consigne of tr.querySelectorAll('[data-vide]')) if (consigne.dataset.vide !== garde) consigne.remove();
  const effacer = $('[data-champ="effacer"]', tr);
  if (effacer) effacer.href = adresseDeListe({ vue: resultat.vue });
  return tr;
}

/**
 * Remplace les lignes sans perdre le focus : le lien ou le bouton de même
 * cible le reprend, sans défilement (B10).
 */
function remplacerLignes(corps, lignes) {
  const actif = document.activeElement;
  let cible = null;
  if (actif && corps.contains(actif)) {
    cible = actif.matches('a[href]') ? `a[href="${CSS.escape(actif.getAttribute('href'))}"]` : null;
    const ref = actif.closest('form')?.elements.namedItem('ref')?.value;
    if (ref) cible = `[data-formulaire-attribuer]:has(input[name="ref"][value="${CSS.escape(ref)}"]) button`;
    // Bouton « … » d'une ligne : celui du même ticket reprend le focus.
    const menu = actif.closest('[data-menu-ligne]');
    if (menu) cible = `[data-menu-ligne][data-ref="${CSS.escape(menu.dataset.ref)}"] > button`;
  }
  corps.replaceChildren(...lignes);
  if (cible) $(cible, corps)?.focus({ preventScroll: true });
}

function afficher(resultat) {
  $('[data-indisponible]').hidden = true;
  $('[data-corps]').hidden = false;
  $('[data-note]').hidden = true;
  $('[data-resume]').textContent = resultat.resume;
  $('[data-legende]').textContent = resultat.legende;
  $('[data-entete-personne]').textContent = resultat.entetePersonne;
  $('[data-entete-personne-secondaire]').textContent = resultat.entetePersonne;
  remplirNombresStatut(resultat.ongletsStatut);
  const lignes = resultat.lignes.length > 0 ? resultat.lignes.map(remplirLigne) : [ligneVide(resultat)];
  remplacerLignes($('[data-lignes]'), lignes);
  brancherMenusLignes($('[data-lignes]'));

  const pagination = $('[data-pagination]');
  if (resultat.pages > 1) {
    const f = resultat.filtresAppliques;
    const nav = creerPagination({
      courante: resultat.page,
      parPage: resultat.parPage,
      totalElements: resultat.total,
      nom: 'tickets',
      lien: (n) => adresseDeListe({ ...f, page: n }),
    });
    remplacerLignes(pagination, [nav]);
  } else {
    pagination.replaceChildren();
  }
  $('[data-tableau]').setAttribute('aria-busy', 'false');
}

function afficherChargement() {
  $('[data-indisponible]').hidden = true;
  $('[data-corps]').hidden = false;
  $('[data-tableau]').setAttribute('aria-busy', 'true');
  $('[data-lignes]').replaceChildren(...creerLignesSquelette(nbColonnes(), LIGNES_SQUELETTE));
  $('[data-pagination]').replaceChildren();
}

function afficherIndisponible() {
  $('[data-corps]').hidden = true;
  const bloc = $('[data-indisponible]');
  bloc.hidden = false;
  // Texte écrit après l'affichage : la zone role="alert" l'annonce.
  const message = $('[data-indisponible-message]', bloc);
  message.textContent = '';
  requestAnimationFrame(() => {
    message.textContent = MESSAGE_INDISPONIBLE;
  });
}

/* ---------- « M'attribuer » (POST /app/tickets/action, B8) ---------- */

function brancherAttribution(utilisateur) {
  $('[data-lignes]').addEventListener('submit', async (evenement) => {
    const formulaire = evenement.target.closest('[data-formulaire-attribuer]');
    if (!formulaire) return;
    evenement.preventDefault();
    const bouton = $('button[type="submit"]', formulaire);
    if (estInactif(bouton)) return;
    const reference = formulaire.elements.namedItem('ref').value;
    const versionAttendue = Number(formulaire.elements.namedItem('versionAttendue').value);
    definirEnCours(bouton, true);
    try {
      const fiche = await agir(utilisateur, reference, formulaire.elements.namedItem('action').value, { versionAttendue });
      session.deposerMessage('confirmation', texteAttribution(fiche));
      location.assign(adresseFiche(fiche.reference, cheminCourant()));
    } catch (erreur) {
      if (erreur?.code === 'SERVEUR_INDISPONIBLE') {
        definirEnCours(bouton, false);
        afficherMessage(zoneMessages(), { type: 'erreur', texte: MESSAGE_INDISPONIBLE }, { focus: true });
      } else if (typeof erreur?.code === 'string' && erreur.code !== 'ERREUR_INTERNE') {
        // Refus : retour à la même liste (filtres conservés), message unique.
        session.deposerMessage('erreur', erreur.code === 'CONFLIT_VERSION' ? MESSAGE_CONFLIT : erreur.message);
        location.replace(cheminCourant());
      } else {
        allerVersErreurInterne(erreur);
      }
    }
  });
}

/* ---------- Cycle ---------- */

export async function demarrer() {
  const courante = session.lire();
  if (!courante) return; // la garde a déjà redirigé
  const utilisateur = { id: courante.compte.id };
  const demandes = filtresDeListe(cheminCourant());
  const vue = demandes.vue ?? VUE_PAR_DEFAUT; // B1
  preparerVue(vue);
  brancherFiltres(vue);
  brancherAttribution(utilisateur);

  let dernier = null; // dernière liste affichée
  let enCours = null; // calcul en cours
  let aRefaire = false; // un signal est arrivé pendant le calcul

  async function calculer({ automatique }) {
    if (enCours) {
      aRefaire = true;
      return enCours;
    }
    enCours = (async () => {
      try {
        if (automatique && !verifierSessionSansActivite()) return; // redirection vers /connexion
        const resultat = await rechercher(utilisateur, { ...demandes, vue });
        if (!dernier) remplirFiltres(resultat);
        dernier = resultat;
        afficher(resultat);
      } catch (erreur) {
        if (erreur?.code === 'ACCES_REFUSE') {
          location.replace(ADRESSES.erreur403); // B1 : vue d'un autre rôle
          return;
        }
        if (erreur?.code !== 'SERVEUR_INDISPONIBLE') throw erreur; // erreur inattendue : page 500 (app.js)
        if (dernier) {
          const note = $('[data-note]');
          note.textContent = texteEchecMiseAJour(dernier.calculeLeTexte);
          note.hidden = false;
        } else {
          afficherIndisponible();
        }
      } finally {
        enCours = null;
      }
    })();
    await enCours;
    if (aRefaire) {
      aRefaire = false;
      await calculer({ automatique: true });
    }
    return undefined;
  }

  const rafraichir = () => {
    if (document.hidden) return; // en pause : refait au retour sur l'onglet
    // Une erreur inattendue devient un rejet non traité : app.js mène à la page 500.
    calculer({ automatique: true });
  };

  $('[data-reessayer]').addEventListener('click', () => {
    afficherChargement();
    calculer({ automatique: false });
  });

  afficherChargement();
  await calculer({ automatique: false });

  setInterval(rafraichir, PERIODE_RAFRAICHISSEMENT_MS);
  document.addEventListener('visibilitychange', rafraichir);
  surveillerChangements(rafraichir);
}
