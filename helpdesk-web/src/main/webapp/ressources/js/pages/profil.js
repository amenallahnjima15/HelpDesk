// profil.js — contrôleur de PG-13, Mon profil (EF-AUT-05, décision DF-37 B1).
//
// Fiche en lecture (nom, prénom, adresse, rôle, équipe, service) relue par le
// service des comptes. Changement du mot de passe (fonction C, bloc
// data-complementaire) : POST intercepté, service changerMotDePasse, message
// « Mot de passe modifié. » déposé puis redirection vers /app/profil, qui
// l'affiche une fois (E5) ; la session n'est pas touchée (PG-13). Refus :
// message près de chaque champ et résumé ; les trois champs sont vidés, car
// un mot de passe n'est jamais réaffiché (E10). Aucune règle ici : contrôles
// et messages viennent du service.

//
// Refonte R9 : carte d'identité, onglets Informations, Sécurité (fonction C)
// et Préférences (composants/onglets.js), activité récente tirée du fil
// d'activité (même service que l'en-tête), interrupteurs de préférence qui
// actionnent ceux de l'en-tête et en suivent l'état (une seule préférence).

import { profil, changerMotDePasse } from '../maquette/services/comptes.js';
import { activite } from '../maquette/services/activite.js';
import { $, texte, texteAdresse, brancherEnvoi, utilisateurConnecte, traiterErreurChargement, lireSaisie, creerPastilleEtat, cloner } from './administration.js';
import { initiales } from '../composants/pastille.js';
import { initialiserOnglets } from '../composants/onglets.js';
import { adresseFiche } from './tickets-liste.js';
import { segmentsApresArobase } from '../noyau/format.js';

/** Adresse de PG-13 (9.2) : retour après l'envoi. */
export const ADRESSE_PROFIL = '/app/profil';

/** Événements de l'activité récente du profil : les premiers du fil (refonte R9). */
export const EVENEMENTS_PROFIL = 5;

/**
 * Onglet à ouvrir d'après le fragment de l'adresse (#informations, #securite,
 * #preferences) ; inconnu ou absent : Informations.
 * @param {string} fragment location.hash
 * @param {string[]} disponibles onglets affichés
 */
export function ongletDemande(fragment, disponibles) {
  const nom = String(fragment ?? '').replace(/^#/, '');
  return disponibles.includes(nom) ? nom : 'informations';
}

/** Interrupteur du profil branché sur celui de l'en-tête : même action, même état. */
function brancherPreference(interrupteur, cible, attribut) {
  if (!interrupteur) return;
  if (!cible) {
    interrupteur.closest('li').hidden = true;
    return;
  }
  const maj = () => interrupteur.setAttribute('aria-checked', String(cible.getAttribute(attribut) === 'true'));
  maj();
  new MutationObserver(maj).observe(cible, { attributes: true, attributeFilter: [attribut] });
  interrupteur.addEventListener('click', () => cible.click());
}

async function rendreActivite(section, utilisateur) {
  if (!section) return;
  const liste = $('[data-activite-profil-liste]', section);
  try {
    const fil = await activite(utilisateur);
    if (!fil.actif) {
      section.hidden = true; // administrateur : aucun fil (DF-37)
      return;
    }
    const retour = ADRESSE_PROFIL;
    liste.replaceChildren(...fil.evenements.slice(0, EVENEMENTS_PROFIL).map((e) => {
      const li = cloner('activite');
      const lien = $('[data-champ="lien"]', li);
      lien.href = adresseFiche(e.reference, retour);
      lien.textContent = e.reference;
      texte(li, 'action', e.action);
      texte(li, 'titre', e.titre);
      $('[data-champ="titre"]', li).title = e.titre; // tronqué sur une ligne : texte complet au survol
      texte(li, 'auteur', e.auteur);
      const date = $('[data-champ="date"]', li);
      date.dateTime = e.date;
      date.textContent = e.dateTexte;
      return li;
    }));
    liste.hidden = fil.evenements.length === 0;
    $('[data-activite-profil-vide]', section).hidden = fil.evenements.length > 0;
  } catch (erreur) {
    // Fil indisponible (panne simulée) : la fiche reste, la carte le dit.
    liste.hidden = true;
    $('[data-activite-profil-etat]', section).hidden = false;
    if (erreur?.code !== 'SERVEUR_INDISPONIBLE') throw erreur;
  }
}

/** Texte de l'équipe : son nom, ou « Aucune » (RG-REF-03 : seuls les techniciens en ont une). */
export const texteEquipe = (compte) => compte.equipe?.nom ?? 'Aucune';

/** Texte du service : le service, ou « Non renseigné ». */
export const texteService = (compte) => (compte.service ? compte.service : 'Non renseigné');

export async function demarrer() {
  const corps = $('[data-profil]');
  const utilisateur = utilisateurConnecte();
  let compte;
  try {
    compte = await profil(utilisateur);
  } catch (erreur) {
    traiterErreurChargement(erreur, () => location.reload());
    return;
  }
  texte(corps, 'nom', compte.nom);
  texte(corps, 'prenom', compte.prenom);
  // Refonte R10 : sur une ligne à partir de 1 024 px ; plus étroit, coupée après « @ » seulement.
  texteAdresse(corps, 'email', compte.email, segmentsApresArobase);
  texte(corps, 'roleLibelle', compte.roleLibelle);
  texte(corps, 'equipe', texteEquipe(compte));
  texte(corps, 'service', texteService(compte));
  // Phase 7 : dernière connexion, comme la liste des comptes (PG-09) ; « Jamais » sans connexion.
  texte(corps, 'derniereConnexion', compte.derniereConnexionTexte ?? 'Jamais');
  // En-tête d'identité (refonte R5) : prénom et nom, initiales décoratives (aria-hidden).
  const nomComplet = `${compte.prenom} ${compte.nom}`;
  texte(corps, 'nomComplet', nomComplet);
  $('[data-avatar]', corps).textContent = initiales(nomComplet);
  const etat = creerPastilleEtat(compte.actif);
  etat.dataset.champ = 'etat';
  $('[data-champ="etat"]', corps).replaceWith(etat);

  // Onglets (refonte R9) : celui du fragment, s'il est affiché ; sinon Informations.
  const liste = $('[data-onglets]', corps);
  const onglets = [...liste.querySelectorAll('[role="tab"]')];
  const choisi = ongletDemande(location.hash, onglets.filter((o) => !o.hidden).map((o) => o.dataset.onglet));
  for (const o of onglets) o.setAttribute('aria-selected', String(o.dataset.onglet === choisi));
  initialiserOnglets(liste);

  brancherPreference($('[data-preference="theme"]', corps), document.querySelector('[data-bascule-theme]'), 'aria-checked');
  brancherPreference($('[data-preference="menu"]', corps), document.querySelector('[data-bascule-menu]'), 'aria-pressed');

  corps.hidden = false;
  corps.removeAttribute('aria-busy');
  rendreActivite($('[data-activite-profil]', corps), utilisateur);

  const vue = $('[data-vue-mot-de-passe]');
  const formulaire = $('[data-formulaire-mot-de-passe]', vue);
  // Envoi (même au clavier depuis un autre onglet, ou par la recette) : l'onglet
  // Sécurité est ouvert, pour que messages et résumé soient visibles (ENF-ERG-03).
  formulaire.addEventListener('submit', () => {
    const securite = $('#onglet-securite', corps);
    if (securite.getAttribute('aria-selected') !== 'true') securite.click();
  });
  const viderMotsDePasse = () => {
    for (const champ of formulaire.querySelectorAll('input[type="password"]')) champ.value = '';
  };
  brancherEnvoi(formulaire, {
    vue,
    envoyer: async () => {
      const saisie = lireSaisie(formulaire);
      try {
        return await changerMotDePasse(utilisateur, saisie.motDePasseActuel, saisie.nouveauMotDePasse, saisie.confirmation);
      } catch (erreur) {
        viderMotsDePasse(); // jamais réaffiché (E10)
        throw erreur;
      }
    },
    succes: (resultat) => resultat.message,
    adresse: ADRESSE_PROFIL,
  });
}
