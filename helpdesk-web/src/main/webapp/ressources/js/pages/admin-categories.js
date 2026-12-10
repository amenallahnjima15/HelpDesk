// admin-categories.js — contrôleur de PG-11, catégories (EF-ADM-04, fonction C,
// décision DF-36). Liste avec le nombre de tickets (Q15) ; formulaire selon la
// ressource REST du 8.3 (même service que l'API, mêmes messages) ; type figé
// dès qu'un ticket utilise la catégorie (RG-REF-05) ; confirmation de la
// désactivation. Réglage C décoché : page masquée (DF-41).

import {
  pageCategories, formulaireCategorie, creerCategorie, modifierCategorie, desactiverCategorie,
} from '../maquette/services/referentiels.js';
import { creerEtiquette } from '../composants/pastille.js';
import { initialiserCompteurs } from '../composants/champ.js';
import {
  $, cloner, texte, lireParametres, adresseAdmin, montrerVue, definirTitre, afficherMasquee, traiterErreurChargement,
  creerPastilleEtat, creerActionsLigne, remplacerLignes, remplirSelect, brancherEnvoi, lireSaisie, utilisateurConnecte,
} from './administration.js';

export const ADRESSE_CATEGORIES = '/app/admin/categories';

/** Messages de succès (B6). */
export const MESSAGES_CATEGORIES = Object.freeze({
  nouveau: 'Catégorie créée.',
  modifier: 'Catégorie modifiée.',
  desactiver: 'Catégorie désactivée.',
});

const adresseCategorie = (id, action) => adresseAdmin(ADRESSE_CATEGORIES, { id, action });
const RETOUR_MASQUEE = Object.freeze({ href: '/app/accueil', libelle: 'Retour à l’accueil' });
const nombreTickets = (n) => `${n} ticket${n > 1 ? 's' : ''}`;

function ligneCategorie(c) {
  const ligne = cloner('ligne');
  texte(ligne, 'nom', c.nom);
  texte(ligne, 'equipe', c.equipeDefaut.nom);
  texte(ligne, 'tickets', String(c.nbTickets));
  $('[data-emplacement="type"]', ligne).append(creerEtiquette(c.type));
  $('[data-emplacement="etat"]', ligne).append(creerPastilleEtat(c.actif));
  $('[data-emplacement="actions"]', ligne).append(creerActionsLigne({
    cle: `categorie-${c.id}`,
    nom: c.nom,
    modifier: adresseCategorie(c.id, 'modifier'),
    // Une catégorie inactive se réactive par son formulaire (champ actif du 8.3).
    menu: c.actif ? [{ libelle: 'Désactiver', href: adresseCategorie(c.id, 'desactiver') }] : [],
  }));
  return ligne;
}

async function afficherListe(utilisateur, filtres) {
  const r = await pageCategories(utilisateur, filtres);
  if (r.masquee) return afficherMasquee(RETOUR_MASQUEE);
  $('[data-filtre-etat]').value = r.filtres.etat ?? '';
  $('[data-effacer]').hidden = !r.filtres.etat;
  $('[data-resume]').textContent = r.categories.length > 1 ? `${r.categories.length} catégories` : `${r.categories.length} catégorie`;
  remplacerLignes($('[data-lignes]'), r.categories.length ? r.categories.map(ligneCategorie) : [cloner('ligne-vide')]);
  return montrerVue('liste');
}

async function afficherFormulaire(utilisateur, action, id) {
  const f = await formulaireCategorie(utilisateur, action === 'nouveau' ? null : id);
  if (f.masquee) return afficherMasquee(RETOUR_MASQUEE);
  const vue = $('[data-vue-action="formulaire"]');
  const formulaire = $('[data-formulaire]', vue);
  const c = f.categorie;
  formulaire.elements.namedItem('nom').value = c?.nom ?? '';
  formulaire.elements.namedItem('description').value = c?.description ?? '';
  formulaire.elements.namedItem('actif').checked = c?.actif ?? true;
  // Types du domaine, par textContent ; figés si un ticket utilise la catégorie (RG-REF-05).
  const types = $('[data-choix-types]', formulaire);
  types.replaceChildren(...f.types.map((t, rang) => {
    const choix = cloner('type');
    const radio = $('[data-champ="radio"]', choix);
    radio.id = `categorie-type-${rang + 1}`;
    radio.value = t.code;
    radio.checked = c?.type === t.code;
    radio.disabled = Boolean(c?.typeFige);
    texte(choix, 'libelle', t.libelle);
    return choix;
  }));
  if (c?.typeFige) $('[data-aide-type]', formulaire).textContent = c.typeFigeTexte;
  remplirSelect($('[data-choix-equipes]', formulaire), f.equipes.map((e) => ({ valeur: e.id, libelle: e.nom })),
    f.equipes.some((e) => e.id === c?.equipeDefaut.id) ? c.equipeDefaut.id : null);
  initialiserCompteurs(formulaire);
  definirTitre(c ? `Modifier la catégorie ${c.nom}` : 'Nouvelle catégorie');
  // Type figé : le bouton radio désactivé n'est pas lu ; le type actuel est envoyé tel quel.
  const saisie = () => ({ ...lireSaisie(formulaire), ...(c?.typeFige ? { type: c.type } : {}) });
  brancherEnvoi(formulaire, {
    vue,
    envoyer: () => (c ? modifierCategorie(utilisateur, c.id, saisie()) : creerCategorie(utilisateur, saisie())),
    succes: () => MESSAGES_CATEGORIES[action],
    adresse: ADRESSE_CATEGORIES,
  });
  return montrerVue('formulaire');
}

async function afficherConfirmation(utilisateur, id) {
  const f = await formulaireCategorie(utilisateur, id);
  if (f.masquee) return afficherMasquee(RETOUR_MASQUEE);
  const c = f.categorie;
  if (!c.actif) return location.replace(ADRESSE_CATEGORIES); // déjà inactive : la liste (B1)
  const vue = $('[data-vue-action="confirmation"]');
  texte(vue, 'nom', c.nom);
  texte(vue, 'detail', `${c.typeLibelle}, équipe ${c.equipeDefaut.nom}`);
  texte(vue, 'tickets', c.nbTickets
    ? `Les ${nombreTickets(c.nbTickets)} qui l’utilisent la gardent ; elle pourra être réactivée par son formulaire.`
    : 'Aucun ticket ne l’utilise ; elle pourra être réactivée par son formulaire.');
  definirTitre('Désactiver la catégorie');
  brancherEnvoi($('[data-formulaire-confirmation]', vue), {
    vue,
    envoyer: () => desactiverCategorie(utilisateur, c.id),
    succes: () => MESSAGES_CATEGORIES.desactiver,
    adresse: ADRESSE_CATEGORIES,
  });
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
      else await afficherListe(utilisateur, filtres);
    } catch (erreur) {
      traiterErreurChargement(erreur, charger);
    }
  };
  await charger();
}
