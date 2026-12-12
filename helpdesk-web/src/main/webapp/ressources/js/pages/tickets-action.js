// tickets-action.js — contrôleur de PG-06, action sur un ticket (CU-03 à
// CU-08, décision DF-33).
//
// Adresse /app/tickets/action?ref=<référence>&action=<code>[&retour=...].
// Le service rend en un appel le rappel, la conséquence, la version et les
// choix (formulaireAction) ; ticket introuvable ou code inconnu -> 404,
// action non permise -> 403 (B1). La page montre le seul formulaire de
// l'action (data-formulaire), l'envoie au service (POST intercepté, E5) puis
// redirige vers la fiche, qui affiche le message une fois (B4). Refus (B5) :
// saisie gardée, message près du champ et résumé ; conflit de version :
// message et lien vers la fiche ; panne : message, rien n'est écrit.
// Aucune règle métier ici : l'aperçu de la requalification appelle la
// matrice pure du domaine (DF-31) et le service recalcule tout.

import { formulaireAction, agir, texteTransfertAffectation } from '../maquette/services/tickets.js';
import { session } from '../maquette/session.js';
import { appliquerComplementaires } from '../maquette/gabarit.js';
import { calculerPriorite } from '../domaine/priorite.js';
import { Impact, Urgence, estCode } from '../domaine/enumerations.js';
import { ADRESSES, allerVersErreurInterne } from '../noyau/adresse.js';
import { zoneMessages, afficherMessage, viderMessages } from '../noyau/messages.js';
import { creerJauge } from '../composants/jauge.js';
import { creerPastilleSla, creerPastilleStatut, creerPriorite, creerMarqueEscalade } from '../composants/pastille.js';
import { creerIcone } from '../composants/icone.js';
import { initialiserCompteurs } from '../composants/champ.js';
import { definirEnCours, estInactif } from '../composants/bouton.js';
import { adresseFiche } from './tickets-liste.js';
import { lireRetourFiche, MESSAGE_CONFLIT_FICHE, MESSAGE_INDISPONIBLE, texteEngagement } from './tickets-detail.js';

export { MESSAGE_CONFLIT_FICHE, MESSAGE_INDISPONIBLE };

/** Titre du résumé des erreurs (B5). */
/**
 * Actions sans retour (DF-51, refonte R3) : bouton en style danger sur leur page
 * de confirmation (annulation ou retrait, clôture d'office) ; libellé inchangé,
 * la phrase de conséquence dit toujours la gravité.
 */
export const ACTIONS_DEFINITIVES = Object.freeze(['annuler', 'cloturerOffice']);

export const TITRE_RESUME = 'L’action n’a pas été enregistrée : corrigez les champs signalés.';

/** Refus du domaine sans champ (condition devenue fausse entre l'affichage et l'envoi). */
export const TITRE_REFUS = 'L’action n’a pas été enregistrée.';

/** Refus qui signifient « action non permise » au moment de l'envoi : page 403 (E10). */
const NON_PERMIS = Object.freeze(['ACTION_NON_PERMISE', 'STATUT_INCOMPATIBLE', 'ROLE_NON_AUTORISE', 'LIEN_ABSENT']);

/**
 * Message de confirmation après l'action (DF-33 B4), écrit sur la fiche
 * après la redirection.
 * @param {string} code code de l'action
 * @param {string|null} transition transition évaluée à l'affichage (T14 = retrait)
 * @param {{ reference: string, statutLibelle: string, technicien: { nomComplet: string }|null,
 *   prioriteLibelle: string, equipe: { nom: string }, escalade: boolean, nbReouvertures: number }} fiche fiche après l'action
 * @param {{ escalade: boolean }} [avant] ticket avant l'action
 * @returns {string}
 */
export function messageSucces(code, transition, fiche, avant = { escalade: false }) {
  switch (code) {
    case 'affecter':
      return `Ticket affecté à ${fiche.technicien?.nomComplet ?? ''}.`;
    case 'sAttribuer':
      return `Ticket ${fiche.reference} attribué : il passe ${fiche.statutLibelle}.`;
    case 'prendreEnCharge':
      return transition === 'T4' ? 'Ticket pris en charge.' : 'Ticket repris.';
    case 'mettreEnAttente':
      return 'Ticket mis en attente.';
    case 'resoudre':
      return 'Ticket résolu.';
    case 'confirmer':
      return 'Résolution confirmée : le ticket est clos.';
    case 'contester':
      // Deuxième contestation : escalade automatique (RG-CLO-06, TF-36).
      return fiche.escalade && !avant.escalade
        ? 'Résolution contestée : le ticket est rouvert. Il est escaladé au responsable.'
        : 'Résolution contestée : le ticket est rouvert.';
    case 'annuler':
      return transition === 'T14' ? 'Ticket retiré.' : 'Ticket annulé.';
    case 'requalifier':
      return `Ticket requalifié : priorité ${fiche.prioriteLibelle}.`;
    case 'transferer':
      return `Ticket transféré à ${fiche.equipe.nom}.`;
    case 'escalader':
      return 'Ticket escaladé.';
    case 'leverEscalade':
      return 'Escalade levée.';
    case 'cloturerOffice':
      return 'Ticket clôturé d’office.';
    default:
      return 'Action enregistrée.';
  }
}

/**
 * Aperçu de la requalification (RG-PRI-06), pur : priorité de la matrice et
 * échéances recalculées depuis la création, préparées par le service.
 * @param {string|null} impact
 * @param {string|null} urgence
 * @param {Record<string, { echeancePriseEnChargeTexte: string, echeanceResolutionTexte: string }>} apercu
 * @returns {{ priorite: string, echeancePriseEnChargeTexte: string, echeanceResolutionTexte: string }|null}
 */
export function apercuRequalification(impact, urgence, apercu) {
  if (!estCode(Impact, impact) || !estCode(Urgence, urgence)) return null;
  const priorite = calculerPriorite(impact, urgence);
  return { priorite, ...apercu[priorite] };
}

/**
 * Saisie d'un formulaire, telle qu'une servlet la lirait (paramètres POST) :
 * sans ref ni action ; les champs des blocs masqués ne sont pas envoyés
 * (motif de dépassement sans objet, note masquée avec les fonctions C).
 * @param {HTMLFormElement} formulaire
 * @returns {Record<string, string>}
 */
function lireSaisie(formulaire) {
  const saisie = {};
  for (const [nom, valeur] of new FormData(formulaire)) {
    if (nom === 'ref' || nom === 'action') continue;
    const element = formulaire.elements.namedItem(nom);
    const premier = element instanceof RadioNodeList ? element[0] : element;
    if (premier?.closest('[hidden]')) continue;
    saisie[nom] = valeur;
  }
  return saisie;
}

const $ = (selecteur, racine = document) => racine.querySelector(selecteur);
const $$ = (selecteur, racine = document) => [...racine.querySelectorAll(selecteur)];

function cloner(cle) {
  return $(`template[data-modele="${cle}"]`).content.firstElementChild.cloneNode(true);
}

function texte(racine, nom, valeur) {
  $(`[data-champ="${nom}"]`, racine).textContent = valeur ?? '';
}

function remplacer(racine, nom, element) {
  const emplacement = $(`[data-emplacement="${nom}"]`, racine);
  const nouveau = element ?? document.createElement('span');
  nouveau.dataset.emplacement = nom;
  emplacement.replaceWith(nouveau);
}

/* ---------- Rendu ---------- */

function rendreRappel(vue) {
  const t = vue.rappel;
  const zone = $('.action-rappel');
  texte(zone, 'reference', t.reference);
  texte(zone, 'titre', t.titre);
  remplacer(zone, 'statut', creerPastilleStatut(t.statut));
  remplacer(zone, 'priorite', creerPriorite(t.priorite));
  remplacer(zone, 'escalade', t.escalade ? creerMarqueEscalade() : null);
  const r = t.resolution;
  texte(zone, 'echeance', r.echeanceTexte);
  remplacer(zone, 'etat', creerPastilleSla(r.etat));
  const grand = texteEngagement(r);
  $('[data-emplacement="jauge"]', zone).replaceChildren(creerJauge({
    consomme: r.jauge.consomme,
    seuil: r.jauge.seuil,
    etat: r.etat,
    segmentsSuspendus: r.jauge.segmentsSuspendus,
    texte: r.etat === 'SANS_OBJET' ? '' : grand,
    taille: 'standard',
    libelle: 'Résolution',
  }));
}

function remplirRadios(conteneur, liste, nom) {
  conteneur.replaceChildren(...liste.map(({ code, libelle }, rang) => {
    const element = cloner('radio');
    const radio = $('[data-champ="radio"]', element);
    radio.name = nom;
    radio.value = code;
    radio.id = `${conteneur.closest('[id]').id}-${rang + 1}`;
    texte(element, 'texte', libelle);
    return element;
  }));
}

function remplirSelect(select, liste, { valeur = (x) => x.code, libelle = (x) => x.libelle } = {}) {
  for (const option of [...select.options].slice(1)) option.remove();
  for (const element of liste) {
    const option = document.createElement('option');
    option.value = String(valeur(element));
    option.textContent = libelle(element);
    select.append(option);
  }
}

/** Liste des techniciens (Q11) : nom, équipe, charge ; un autre choix d'équipe annonce le transfert (RG-AFF-02). */
function preparerAffecter(formulaire, vue) {
  const conteneur = $('[data-techniciens]', formulaire);
  conteneur.replaceChildren(...vue.choix.techniciens.map((t, rang) => {
    const ligne = cloner('technicien');
    const radio = $('[data-champ="radio"]', ligne);
    radio.value = String(t.id);
    radio.id = `action-technicien-${rang + 1}`;
    radio.dataset.equipe = t.memeEquipe ? '' : t.equipe.nom;
    texte(ligne, 'nom', t.nomComplet);
    texte(ligne, 'equipe', t.equipe.nom);
    texte(ligne, 'charge', String(t.charge));
    if (!t.memeEquipe) ligne.classList.add('technicien-autre-equipe');
    return ligne;
  }));
  const transfert = $('[data-consequence-transfert]');
  conteneur.addEventListener('change', (evenement) => {
    const equipe = evenement.target.dataset.equipe;
    transfert.textContent = equipe ? texteTransfertAffectation(equipe) : '';
    transfert.hidden = !equipe;
  });
}

function preparerRequalifier(formulaire, vue) {
  const { groupes, reponses, actuel, apercu } = vue.choix;
  const select = $('[data-categories]', formulaire);
  for (const { libelle, categories } of groupes) {
    if (categories.length === 0) continue;
    const groupe = document.createElement('optgroup');
    groupe.label = libelle;
    for (const c of categories) {
      const option = document.createElement('option');
      option.value = String(c.id);
      option.textContent = c.nom;
      groupe.append(option);
    }
    select.append(groupe);
  }
  select.value = String(actuel.categorieId);
  for (const [question, liste] of Object.entries(reponses)) {
    const conteneur = $(`[data-reponses="${question}"]`, formulaire);
    const bloc = conteneur.closest('[data-bloc]');
    conteneur.replaceChildren(...liste.map(({ code, texte: phrase }, rang) => {
      const carte = cloner('reponse');
      const radio = $('[data-champ="radio"]', carte);
      radio.name = question;
      radio.value = code;
      radio.id = `${bloc.id}-${rang + 1}`;
      radio.checked = code === actuel[question];
      texte(carte, 'texte', phrase);
      return carte;
    }));
  }
  const zone = $('[data-apercu]', formulaire);
  const maj = () => {
    const valeur = (nom) => formulaire.elements.namedItem(nom)?.value || null;
    const a = apercuRequalification(valeur('impact'), valeur('urgence'), apercu);
    if (!a) return;
    remplacer(zone, 'apercu-priorite', creerPriorite(a.priorite));
    texte(zone, 'apercuPriseEnCharge', a.echeancePriseEnChargeTexte);
    texte(zone, 'apercuResolution', a.echeanceResolutionTexte);
  };
  formulaire.addEventListener('change', maj);
  maj();
}

function preparerFormulaire(formulaire, vue, { adresseRetour }) {
  for (const champ of $$('[data-champ-ref]', formulaire)) champ.value = vue.rappel.reference;
  for (const champ of $$('[data-champ-version]', formulaire)) champ.value = String(vue.version);
  const envoi = $('[data-envoi]', formulaire);
  envoi.textContent = vue.libelle;
  if (ACTIONS_DEFINITIVES.includes(formulaire.dataset.formulaire)) envoi.classList.replace('bouton-principal', 'bouton-danger');
  for (const lien of $$('[data-renoncer]')) lien.href = adresseRetour;
  for (const conteneur of $$('[data-options-radio]', formulaire)) {
    remplirRadios(conteneur, vue.choix[conteneur.dataset.optionsRadio], conteneur.dataset.nom);
  }
  for (const select of $$('select[data-options]', formulaire)) {
    const liste = vue.choix[select.dataset.options];
    if (select.dataset.options === 'equipes') remplirSelect(select, liste, { valeur: (e) => e.id, libelle: (e) => e.nom });
    else remplirSelect(select, liste);
  }
  // Blocs sans objet retirés, comme le ferait un <c:if> : retrait (T14) = motif
  // imposé affiché, annulation (T15) = motif à choisir ; motif de dépassement
  // seulement si l'échéance est dépassée (RG-VIO-03).
  for (const bloc of $$('[data-transition]', formulaire)) if (bloc.dataset.transition !== vue.transition) bloc.remove();
  const motifRetrait = $('[data-champ="motifRetrait"]', formulaire);
  if (motifRetrait) motifRetrait.textContent = vue.choix.motifRetrait ?? '';
  const depassement = $('[data-bloc-depassement]', formulaire);
  if (depassement && !vue.horsDelai) depassement.remove();
  else if (depassement) depassement.hidden = false;
  if (vue.action === 'affecter') preparerAffecter(formulaire, vue);
  if (vue.action === 'requalifier') preparerRequalifier(formulaire, vue);
  initialiserCompteurs(formulaire);
}

/**
 * Fonction complémentaire masquée (DF-41) : le titre, la phrase et le lien de
 * retour à la fiche ; tout le reste est retiré de la page.
 */
function rendreMasquee(vue, contexte) {
  const page = $('[data-action]');
  texte(page, 'libelle', vue.libelle);
  document.title = `${vue.libelle} — HelpDesk SLA`;
  const bloc = $('[data-masquee]', page);
  for (const enfant of [...page.children]) if (!enfant.matches('h1, [data-masquee]')) enfant.remove();
  $('[data-lien-retour-masquee]', bloc).href = contexte.adresseRetourMasquee;
  bloc.hidden = false;
  page.hidden = false;
  page.removeAttribute('aria-busy');
}

function rendre(vue, contexte) {
  if (vue.masquee) {
    rendreMasquee(vue, contexte);
    return;
  }
  const page = $('[data-action]');
  $('[data-masquee]', page).remove();
  texte(page, 'libelle', vue.libelle);
  document.title = `${vue.libelle} — ${vue.rappel.reference} — HelpDesk SLA`;
  rendreRappel(vue);
  texte(page, 'consequence', vue.consequence);
  const consequence = $('.action-consequence', page);
  if (vue.complementaire) consequence.dataset.complementaire = '';

  // Seul le formulaire de l'action reste (futur <c:if> sur l'action) : les autres
  // sont retirés, pour que le réglage des fonctions C ne les fasse pas réapparaître.
  const formulaire = $(`form[data-formulaire="${vue.action}"]`, page);
  for (const autre of $$('form[data-formulaire]', page)) if (autre !== formulaire || vue.raison) autre.remove();
  if (vue.raison) {
    // Résoudre sans intervention (RG-INT-05, TF-13) : explication et lien vers l'onglet.
    const bloc = $('[data-raison]', page);
    texte(bloc, 'raison', vue.raison.message);
    $('[data-lien-interventions]', bloc).href = `${contexte.adresseRetour}#interventions`;
    $('[data-renoncer]', bloc).href = contexte.adresseRetour;
    bloc.hidden = false;
    consequence.hidden = true;
  } else {
    $('[data-raison]', page).remove();
    preparerFormulaire(formulaire, vue, contexte);
    formulaire.hidden = false;
  }
  $('[data-lien-fiche]').href = contexte.adresseRetour;
  appliquerComplementaires(page);
  page.hidden = false;
  page.removeAttribute('aria-busy');
}

/* ---------- Erreurs (B5) ---------- */

function cibleDuBloc(bloc) {
  if (bloc.matches('fieldset')) return $('input[type="radio"]', bloc);
  return $('.champ-controle', bloc) ?? bloc;
}

function afficherErreurChamp(bloc, message) {
  const zone = bloc.matches('[data-erreur-champ]') ? bloc : $(`[data-erreur-champ="${bloc.dataset.bloc}"]`, bloc);
  const controles = bloc.matches('fieldset') ? $$('input[type="radio"]', bloc) : $$('.champ-controle', bloc);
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

function effacerErreurs(formulaire) {
  for (const bloc of $$('[data-bloc]', formulaire)) afficherErreurChamp(bloc, null);
  const resume = $('[data-resume-erreurs]');
  resume.hidden = true;
  $('[data-resume-liste]', resume).replaceChildren();
  $('[data-conflit]').hidden = true;
}

/** Message près de chaque champ fautif, résumé en tête, focus sur le résumé ; la saisie reste. */
function afficherErreurs(formulaire, erreurs, titre) {
  const lignes = [];
  const connus = new Set();
  for (const bloc of $$('[data-bloc]', formulaire)) {
    const message = erreurs[bloc.dataset.bloc] ?? null;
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
      (cible.matches('input, textarea, select') ? cible : bloc).focus();
    });
    lignes.push(ligne);
  }
  // Erreur sans champ affiché : ligne simple du résumé.
  for (const [champ, message] of Object.entries(erreurs)) {
    if (connus.has(champ)) continue;
    const li = document.createElement('li');
    li.textContent = message;
    lignes.push(li);
  }
  const resume = $('[data-resume-erreurs]');
  $('[data-resume-titre]', resume).textContent = titre;
  $('[data-resume-liste]', resume).replaceChildren(...lignes);
  resume.hidden = false;
  viderMessages(zoneMessages());
  resume.focus();
}

function afficherConflit() {
  const bloc = $('[data-conflit]');
  $('[data-conflit-texte]', bloc).textContent = MESSAGE_CONFLIT_FICHE;
  bloc.hidden = false;
  bloc.focus();
}

function afficherIndisponible() {
  $('[data-action]').hidden = true;
  const bloc = $('[data-indisponible]');
  bloc.hidden = false;
  const message = $('[data-indisponible-message]', bloc);
  message.textContent = '';
  requestAnimationFrame(() => {
    message.textContent = MESSAGE_INDISPONIBLE;
  });
}

/* ---------- Envoi (POST intercepté, E5) ---------- */

function brancherEnvoi(formulaire, vue, utilisateur, contexte) {
  formulaire.addEventListener('submit', async (evenement) => {
    evenement.preventDefault();
    const bouton = $('[data-envoi]', formulaire);
    if (estInactif(bouton)) return; // double clic : une seule écriture
    effacerErreurs(formulaire);
    definirEnCours(bouton, true);
    try {
      const fiche = await agir(utilisateur, vue.rappel.reference, vue.action, lireSaisie(formulaire));
      session.deposerMessage('confirmation', messageSucces(vue.action, vue.transition, fiche, vue.rappel));
      // Le ticket a quitté le périmètre (transfert par un technicien) : retour à la liste.
      location.replace(fiche.resteVisible ? contexte.adresseRetour : contexte.retourFiche);
    } catch (erreur) {
      definirEnCours(bouton, false);
      const code = erreur?.code;
      if (code === 'SERVEUR_INDISPONIBLE') {
        afficherMessage(zoneMessages(), { type: 'erreur', texte: MESSAGE_INDISPONIBLE }, { focus: true });
      } else if (code === 'CONFLIT_VERSION') {
        afficherConflit();
      } else if (erreur?.champs) {
        afficherErreurs(formulaire, erreur.champs, TITRE_RESUME);
      } else if (code === 'CONDITION_NON_REMPLIE') {
        afficherErreurs(formulaire, { action: erreur.message }, TITRE_REFUS);
      } else if (NON_PERMIS.includes(code)) {
        location.replace(ADRESSES.erreur403);
      } else if (code === 'INTROUVABLE' || code === 'ACTION_INCONNUE') {
        location.replace(ADRESSES.erreur404);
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
  const parametres = new URLSearchParams(location.search);
  const reference = parametres.get('ref') ?? '';
  const code = parametres.get('action') ?? '';
  const retourFiche = lireRetourFiche(location.search);
  const contexte = {
    retourFiche,
    adresseRetour: adresseFiche(reference, retourFiche),
    // DF-41 : le lien « Retour à la fiche » ne garde le retour que s'il est présent.
    adresseRetourMasquee: parametres.has('retour') ? adresseFiche(reference, retourFiche) : adresseFiche(reference),
  };

  const charger = async () => {
    let vue;
    try {
      vue = await formulaireAction(utilisateur, reference, code);
    } catch (erreur) {
      if (erreur?.code === 'INTROUVABLE' || erreur?.code === 'ACTION_INCONNUE') {
        location.replace(ADRESSES.erreur404); // B1 : ticket hors périmètre, code inconnu
        return;
      }
      if (erreur?.code === 'ACTION_NON_PERMISE') {
        location.replace(ADRESSES.erreur403); // B1 : statut, rôle, lien ou condition
        return;
      }
      if (erreur?.code !== 'SERVEUR_INDISPONIBLE') throw erreur; // page 500 (app.js)
      afficherIndisponible();
      return;
    }
    $('[data-indisponible]').hidden = true;
    rendre(vue, contexte);
    if (!vue.raison && !vue.masquee) brancherEnvoi($(`form[data-formulaire="${vue.action}"]`), vue, utilisateur, contexte);
  };

  $('[data-reessayer]').addEventListener('click', charger);
  await charger();
}
