// tickets-nouveau.js — contrôleur de PG-04 : déclaration d'un ticket (CU-02).
//
// La vue (tickets/nouveau.html) porte le formulaire et ses modèles ; ce
// contrôleur joue le rôle de TicketCreationServlet et du rendu JSP : il
// demande au service les données du formulaire (un appel), intercepte le
// POST, puis n'écrit que des valeurs, par textContent ou par attribut
// (ENF-SEC-05, TF-27). Décision DF-31 :
// - B3 : aperçu de la priorité calculé dans la page avec les fonctions pures
//   du domaine (calculerPriorite) et les politiques rendues par le service ;
//   le service recalcule tout à l'enregistrement (RG-PRI-04) ;
// - B4 : succès -> fiche du ticket et message unique, déposé dans la
//   session puis affiché une fois après la redirection (7.4, E5) ;
// - B5 : contrôle dans la page pour aider la saisie (mêmes textes que le
//   service, qui refait tous les contrôles) ; refus -> formulaire réaffiché
//   sans changer de page, saisie conservée, message près de chaque champ,
//   résumé en tête (role alert, focus) dont chaque ligne mène au champ ;
//   panne -> message d'indisponibilité, saisie conservée ;
// - B6 : « Abandonner » demande confirmation si un champ a été rempli ;
// - B9 : « Enregistrer » désactivé, libellé « Enregistrement… » jusqu'à la
//   réponse ; un double clic n'enregistre qu'un ticket.

import {
  formulaireDeclaration, declarer, controlerDeclaration, MESSAGE_DECLARATION_REFUSEE,
} from '../maquette/services/tickets.js';
import { session } from '../maquette/session.js';
import { calculerPriorite } from '../domaine/priorite.js';
import { Impact, Urgence, Priorite, estCode } from '../domaine/enumerations.js';
import { allerVersErreurInterne, adresseDeListe } from '../noyau/adresse.js';
import { zoneMessages, afficherMessage, viderMessages } from '../noyau/messages.js';
import { creerPriorite } from '../composants/pastille.js';
import { initialiserCompteurs, texteCompteur } from '../composants/champ.js';
import { ouvrirDialogue, initialiserDialogue } from '../composants/dialogue.js';
import { creerIcone } from '../composants/icone.js';
import { adresseFiche } from './tickets-liste.js';

export const MESSAGE_INDISPONIBLE = 'Le service est momentanément indisponible. Réessayez dans un instant.';

/** Libellés du bouton d'envoi (B9). */
export const LIBELLE_ENREGISTRER = 'Enregistrer';
export const LIBELLE_ENVOI = 'Enregistrement…';

/**
 * Aperçu de la priorité (B3), pur : null tant qu'une des deux réponses
 * manque ; sinon priorité de la matrice (RG-PRI-03) et délais de sa
 * politique en vigueur (RG-SLA-01).
 * @param {string|null} impact
 * @param {string|null} urgence
 * @param {Record<string, { priseEnChargeTexte: string, resolutionTexte: string }>} politiques
 * @returns {{ priorite: string, libelle: string, priseEnChargeTexte: string, resolutionTexte: string }|null}
 */
export function apercuPriorite(impact, urgence, politiques) {
  if (!estCode(Impact, impact) || !estCode(Urgence, urgence)) return null;
  const priorite = calculerPriorite(impact, urgence);
  const politique = politiques[priorite];
  return {
    priorite,
    libelle: Priorite[priorite],
    priseEnChargeTexte: politique.priseEnChargeTexte,
    resolutionTexte: politique.resolutionTexte,
  };
}

/** Texte d'une ligne du résumé des erreurs (B5) : « Titre : Le titre compte… ». */
export const ligneResume = (libelle, message) => `${libelle} : ${message}`;

const $ = (selecteur, racine = document) => racine.querySelector(selecteur);

function cloner(cle) {
  return $(`template[data-modele="${cle}"]`).content.firstElementChild.cloneNode(true);
}

/* ---------- Remplissage du formulaire ---------- */

function remplirCategories(select, groupes) {
  for (const groupe of select.querySelectorAll('optgroup')) groupe.remove();
  for (const { libelle, categories } of groupes) {
    if (categories.length === 0) continue;
    const optgroup = cloner('groupe');
    optgroup.label = libelle;
    for (const categorie of categories) {
      const option = cloner('option');
      option.value = String(categorie.id);
      option.textContent = categorie.nom;
      optgroup.append(option);
    }
    select.append(optgroup);
  }
}

function remplirReponses(formulaire, reponses) {
  for (const [question, liste] of Object.entries(reponses)) {
    const conteneur = $(`[data-reponses="${question}"]`, formulaire);
    const bloc = conteneur.closest('[data-bloc]');
    conteneur.replaceChildren(
      ...liste.map(({ code, texte }, rang) => {
        const carte = cloner('reponse');
        const radio = $('[data-champ="radio"]', carte);
        radio.name = question;
        radio.value = code;
        radio.id = `${bloc.id}-${rang + 1}`;
        $('[data-champ="texte"]', carte).textContent = texte;
        return carte;
      }),
    );
  }
}

function remplirCollaborateurs(select, collaborateurs) {
  if (!select || !collaborateurs) return;
  for (const option of [...select.options].slice(1)) option.remove();
  for (const c of collaborateurs) {
    const option = cloner('option');
    option.value = String(c.id);
    option.textContent = `${c.nomComplet} (${c.roleLibelle})`;
    select.append(option);
  }
}

/* ---------- Saisie ---------- */

/** Saisie du formulaire ; collaborateur masqué (fonction C décochée) -> soi-même. */
function lireSaisie(formulaire) {
  const champ = (nom) => formulaire.elements.namedItem(nom);
  const collaborateur = champ('demandeurId');
  const blocCollaborateur = collaborateur?.closest('[data-bloc]');
  return {
    titre: champ('titre').value,
    description: champ('description').value,
    categorieId: champ('categorieId').value,
    impact: champ('impact')?.value || null,
    urgence: champ('urgence')?.value || null,
    demandeurId: collaborateur && !blocCollaborateur.hidden ? collaborateur.value : '',
  };
}

/** Vrai si au moins un champ a été rempli (B6). */
function saisieCommencee(formulaire) {
  const s = lireSaisie(formulaire);
  return s.titre.trim() !== '' || s.description.trim() !== '' || s.categorieId !== ''
    || s.impact !== null || s.urgence !== null || s.demandeurId !== '';
}

/* ---------- Erreurs (B5) ---------- */

/** Élément qui reçoit le focus pour un champ : le contrôle, ou la première réponse d'une question. */
function cibleDuBloc(bloc) {
  return bloc.matches('fieldset') ? $('input[type="radio"]', bloc) : $('.champ-controle', bloc);
}

function afficherErreurChamp(bloc, texte) {
  const zone = $(`[data-erreur-champ="${bloc.dataset.bloc}"]`, bloc);
  const controles = bloc.matches('fieldset') ? [...bloc.querySelectorAll('input[type="radio"]')] : [$('.champ-controle', bloc)];
  bloc.classList.toggle('bloc-en-erreur', Boolean(texte));
  if (texte) {
    const libelle = document.createElement('span');
    libelle.textContent = texte;
    zone.replaceChildren(creerIcone('exclamation'), libelle);
    zone.hidden = false;
    for (const controle of controles) controle.setAttribute('aria-invalid', 'true');
  } else {
    zone.replaceChildren();
    zone.hidden = true;
    for (const controle of controles) controle.removeAttribute('aria-invalid');
  }
}

function effacerErreurs(formulaire) {
  for (const bloc of formulaire.querySelectorAll('[data-bloc]')) afficherErreurChamp(bloc, null);
  const resume = $('[data-resume-erreurs]');
  resume.hidden = true;
  $('[data-resume-liste]', resume).replaceChildren();
}

/**
 * Messages près des champs fautifs et résumé en tête, dans l'ordre du
 * formulaire ; le focus va au résumé. La saisie n'est pas touchée.
 * @param {HTMLFormElement} formulaire
 * @param {Record<string, string>} erreurs message par champ
 * @param {string} titre titre du résumé
 */
function afficherErreurs(formulaire, erreurs, titre) {
  const lignes = [];
  for (const bloc of formulaire.querySelectorAll('[data-bloc]')) {
    const texte = erreurs[bloc.dataset.bloc] ?? null;
    afficherErreurChamp(bloc, texte);
    if (!texte) continue;
    const ligne = cloner('erreur');
    const lien = $('[data-champ="lien"]', ligne);
    const cible = cibleDuBloc(bloc);
    lien.href = `#${cible.id}`;
    lien.textContent = ligneResume(bloc.dataset.libelleErreur, texte);
    lien.addEventListener('click', (evenement) => {
      evenement.preventDefault();
      cible.focus();
    });
    lignes.push(ligne);
  }
  const resume = $('[data-resume-erreurs]');
  $('[data-resume-titre]', resume).textContent = titre;
  $('[data-resume-liste]', resume).replaceChildren(...lignes);
  resume.hidden = false;
  viderMessages(zoneMessages());
  resume.focus();
}

/* ---------- Aperçu (B3) et aide de la catégorie (B1) ---------- */

function majApercu(formulaire, politiques) {
  const s = lireSaisie(formulaire);
  const apercu = apercuPriorite(s.impact, s.urgence, politiques);
  const resultat = $('[data-apercu-resultat]');
  $('[data-apercu-attente]').hidden = apercu !== null;
  resultat.hidden = apercu === null;
  if (!apercu) return;
  const emplacement = $('[data-emplacement="priorite"]', resultat);
  const glyphe = creerPriorite(apercu.priorite);
  glyphe.dataset.emplacement = 'priorite';
  emplacement.replaceWith(glyphe);
  $('[data-champ="priseEnCharge"]', resultat).textContent = apercu.priseEnChargeTexte;
  $('[data-champ="resolution"]', resultat).textContent = apercu.resolutionTexte;
}

function majDescriptionCategorie(select, categories) {
  const zone = $('[data-description-categorie]');
  const categorie = categories.find((c) => String(c.id) === select.value);
  zone.textContent = categorie?.description ?? '';
  zone.hidden = !categorie?.description;
}

/**
 * Premier élément du fil d'Ariane (phase 7, référence « Mes tickets › Nouveau
 * ticket ») : la liste du rôle, sous le libellé de son menu (9.1). Le
 * technicien ouvre « Mes tickets », le responsable « Tous les tickets » ; le
 * demandeur et l'administrateur, « Mes demandes » (lien écrit dans la vue).
 * @param {string} role code du rôle connecté
 * @returns {{ adresse: string, libelle: string }}
 */
export function listeDuRole(role) {
  if (role === 'TECHNICIEN') return { adresse: adresseDeListe({ vue: 'mes-tickets' }), libelle: 'Mes tickets' };
  if (role === 'RESPONSABLE') return { adresse: adresseDeListe({ vue: 'tous' }), libelle: 'Tous les tickets' };
  return { adresse: adresseDeListe({ vue: 'mes-demandes' }), libelle: 'Mes demandes' };
}

/* ---------- Cycle ---------- */

export async function demarrer() {
  const courante = session.lire();
  if (!courante) return; // la garde a déjà redirigé
  const utilisateur = { id: courante.compte.id };
  const filListe = $('[data-fil-liste]');
  if (filListe) {
    const { adresse, libelle } = listeDuRole(courante.compte.role);
    filListe.href = adresse;
    filListe.textContent = libelle;
  }
  const formulaire = $('[data-formulaire-declaration]');
  const bouton = $('[data-enregistrer]', formulaire);
  const titre = formulaire.elements.namedItem('titre');
  const compteurTitre = $('#ticket-titre-compteur');
  const categorie = formulaire.elements.namedItem('categorieId');
  const abandon = $('[data-abandonner]', formulaire);
  const dialogue = $('[data-dialogue-abandon]');
  const zone = zoneMessages();

  let donnees = null; // réponse de formulaireDeclaration
  let envoiEnCours = false;

  // Compteurs (B8) : composant existant ; le titre est un champ d'une ligne.
  initialiserCompteurs(formulaire);
  const maximumTitre = Number(titre.dataset.compteurTitre);
  const majCompteurTitre = () => {
    compteurTitre.textContent = texteCompteur(titre.value.length, maximumTitre);
    compteurTitre.classList.toggle('champ-compteur-depasse', titre.value.length > maximumTitre);
  };
  titre.addEventListener('input', majCompteurTitre);
  majCompteurTitre();

  bouton.disabled = true; // jusqu'au chargement du formulaire

  async function charger() {
    $('[data-indisponible]').hidden = true;
    formulaire.hidden = false;
    formulaire.setAttribute('aria-busy', 'true');
    try {
      donnees = await formulaireDeclaration(utilisateur);
    } catch (erreur) {
      if (erreur?.code !== 'SERVEUR_INDISPONIBLE') throw erreur; // page 500 (app.js)
      formulaire.hidden = true;
      const bloc = $('[data-indisponible]');
      bloc.hidden = false;
      const message = $('[data-indisponible-message]', bloc);
      message.textContent = '';
      requestAnimationFrame(() => {
        message.textContent = MESSAGE_INDISPONIBLE;
      });
      return;
    }
    remplirCategories(categorie, donnees.groupes);
    remplirReponses(formulaire, donnees.reponses);
    remplirCollaborateurs(formulaire.elements.namedItem('demandeurId'), donnees.collaborateurs);
    majApercu(formulaire, donnees.politiques);
    majDescriptionCategorie(categorie, donnees.categories);
    formulaire.setAttribute('aria-busy', 'false');
    bouton.disabled = false;
  }

  formulaire.addEventListener('change', (evenement) => {
    if (!donnees) return;
    if (evenement.target.type === 'radio') majApercu(formulaire, donnees.politiques);
    if (evenement.target === categorie) majDescriptionCategorie(categorie, donnees.categories);
  });

  formulaire.addEventListener('submit', async (evenement) => {
    evenement.preventDefault();
    if (!donnees || envoiEnCours) return; // B9 : un seul envoi à la fois
    const saisie = lireSaisie(formulaire);
    const erreurs = controlerDeclaration(saisie, donnees.categories);
    if (Object.keys(erreurs).length > 0) {
      afficherErreurs(formulaire, erreurs, MESSAGE_DECLARATION_REFUSEE);
      return;
    }
    effacerErreurs(formulaire);
    envoiEnCours = true;
    bouton.disabled = true;
    bouton.textContent = LIBELLE_ENVOI;
    try {
      const fiche = await declarer(utilisateur, saisie);
      session.deposerMessage('confirmation', fiche.messageConfirmation);
      location.assign(adresseFiche(fiche.reference));
    } catch (erreur) {
      envoiEnCours = false;
      bouton.disabled = false;
      bouton.textContent = LIBELLE_ENREGISTRER;
      if (erreur?.champs) {
        afficherErreurs(formulaire, erreur.champs, erreur.message);
      } else if (erreur?.code === 'SERVEUR_INDISPONIBLE') {
        afficherMessage(zone, { type: 'erreur', texte: MESSAGE_INDISPONIBLE }, { focus: true });
      } else if (typeof erreur?.code === 'string' && erreur.code !== 'ERREUR_INTERNE') {
        afficherMessage(zone, { type: 'erreur', texte: erreur.message }, { focus: true });
      } else {
        allerVersErreurInterne(erreur);
      }
    }
  });

  // Abandon (B6) : vers la liste ; confirmation si la saisie est commencée.
  initialiserDialogue(dialogue);
  abandon.addEventListener('click', (evenement) => {
    if (!saisieCommencee(formulaire)) return;
    evenement.preventDefault();
    ouvrirDialogue(dialogue, abandon);
  });
  dialogue.addEventListener('dialogue:ferme', (evenement) => {
    if (evenement.detail.valeur === 'abandonner') location.assign(abandon.href);
  });

  $('[data-reessayer]').addEventListener('click', () => charger());

  await charger();
}
