// admin-equipes.js — contrôleur de PG-10, équipes (EF-ADM-03, fonction C,
// décision DF-36). Liste filtrée par état ; formulaire ; confirmation de la
// désactivation, refusée avec ce qui bloque (RG-REF-06). Réglage C décoché :
// page masquée (DF-41). Aucune règle ici : tout vient du service.

import { pageEquipes, formulaireEquipe, creerEquipe, modifierEquipe, desactiverEquipe } from '../maquette/services/referentiels.js';
import { initialiserCompteurs } from '../composants/champ.js';
import {
  $, cloner, texte, lireParametres, adresseAdmin, montrerVue, definirTitre, afficherMasquee, traiterErreurChargement,
  creerPastilleEtat, creerActionsLigne, remplacerLignes, brancherEnvoi, lireSaisie, afficherRefus, utilisateurConnecte,
} from './administration.js';

export const ADRESSE_EQUIPES = '/app/admin/equipes';

/** Messages de succès (B6). */
export const MESSAGES_EQUIPES = Object.freeze({
  nouveau: 'Équipe créée.',
  modifier: 'Équipe modifiée.',
  desactiver: 'Équipe désactivée.',
});

/** Niveau affiché (5.2 : 1 première ligne, 2 expertise). */
export const texteNiveau = (niveau) => (niveau === 1 ? '1 : première ligne' : '2 : expertise');

const adresseEquipe = (id, action) => adresseAdmin(ADRESSE_EQUIPES, { id, action });
const RETOUR_MASQUEE = Object.freeze({ href: '/app/accueil', libelle: 'Retour à l’accueil' });

function ligneEquipe(e) {
  const ligne = cloner('ligne');
  texte(ligne, 'nom', e.nom);
  texte(ligne, 'niveau', texteNiveau(e.niveau));
  texte(ligne, 'techniciens', String(e.nbTechniciensActifs));
  $('[data-emplacement="etat"]', ligne).append(creerPastilleEtat(e.actif));
  $('[data-emplacement="actions"]', ligne).append(creerActionsLigne({
    cle: `equipe-${e.id}`,
    nom: e.nom,
    modifier: adresseEquipe(e.id, 'modifier'),
    // PG-10 : créer, modifier, désactiver ; aucune réactivation n'est prévue.
    menu: e.actif ? [{ libelle: 'Désactiver', href: adresseEquipe(e.id, 'desactiver') }] : [],
  }));
  return ligne;
}

async function afficherListe(utilisateur, filtres) {
  const r = await pageEquipes(utilisateur, filtres);
  if (r.masquee) return afficherMasquee(RETOUR_MASQUEE);
  $('[data-filtre-etat]').value = r.filtres.etat ?? '';
  $('[data-effacer]').hidden = !r.filtres.etat;
  $('[data-resume]').textContent = r.equipes.length > 1 ? `${r.equipes.length} équipes` : `${r.equipes.length} équipe`;
  remplacerLignes($('[data-lignes]'), r.equipes.length ? r.equipes.map(ligneEquipe) : [cloner('ligne-vide')]);
  return montrerVue('liste');
}

async function afficherFormulaire(utilisateur, action, id) {
  const f = await formulaireEquipe(utilisateur, action === 'nouveau' ? null : id);
  if (f.masquee) return afficherMasquee(RETOUR_MASQUEE);
  const vue = $('[data-vue-action="formulaire"]');
  const formulaire = $('[data-formulaire]', vue);
  const e = f.equipe;
  formulaire.elements.namedItem('nom').value = e?.nom ?? '';
  formulaire.elements.namedItem('description').value = e?.description ?? '';
  for (const radio of formulaire.querySelectorAll('input[name="niveau"]')) radio.checked = radio.value === String(e?.niveau ?? '');
  initialiserCompteurs(formulaire);
  definirTitre(e ? `Modifier l’équipe ${e.nom}` : 'Nouvelle équipe');
  brancherEnvoi(formulaire, {
    vue,
    envoyer: () => (e ? modifierEquipe(utilisateur, e.id, lireSaisie(formulaire)) : creerEquipe(utilisateur, lireSaisie(formulaire))),
    succes: () => MESSAGES_EQUIPES[action],
    adresse: ADRESSE_EQUIPES,
  });
  return montrerVue('formulaire');
}

async function afficherConfirmation(utilisateur, id) {
  const f = await formulaireEquipe(utilisateur, id);
  if (f.masquee) return afficherMasquee(RETOUR_MASQUEE);
  const e = f.equipe;
  if (!e.actif) return location.replace(ADRESSE_EQUIPES); // déjà inactive : la liste (B1)
  const vue = $('[data-vue-action="confirmation"]');
  texte(vue, 'nom', e.nom);
  texte(vue, 'detail', `Niveau ${texteNiveau(e.niveau)}`);
  const formulaire = $('[data-formulaire-confirmation]', vue);
  definirTitre('Désactiver l’équipe');
  if (e.refusDesactivation) {
    // RG-REF-06 connu d'avance : ce qui bloque, et aucun bouton qui échouerait.
    $('[data-envoi]', formulaire).remove();
    $('[data-renoncer]', formulaire).textContent = 'Retour à la liste';
    afficherRefus(vue, e.refusDesactivation, { focus: false });
  } else {
    $('[data-consequence="desactiver"]', vue).hidden = false;
    brancherEnvoi(formulaire, {
      vue,
      envoyer: () => desactiverEquipe(utilisateur, e.id),
      succes: () => MESSAGES_EQUIPES.desactiver,
      adresse: ADRESSE_EQUIPES,
    });
  }
  return montrerVue('confirmation');
}

export async function demarrer() {
  const utilisateur = utilisateurConnecte();
  if (!utilisateur) return;
  const { action, id, filtres } = lireParametres(location.search);
  const charger = async () => {
    try {
      if (action === 'nouveau' || action === 'modifier') await afficherFormulaire(utilisateur, action, id ?? '');
      else if (action === 'desactiver') await afficherConfirmation(utilisateur, id ?? '');
      else await afficherListe(utilisateur, filtres); // action absente ou sans objet ici : la liste
    } catch (erreur) {
      traiterErreurChargement(erreur, charger);
    }
  };
  await charger();
}
