// admin-utilisateurs.js — contrôleur de PG-09, comptes (CU-10, EF-ADM-01,
// EF-ADM-02, décision DF-36). Adresses du schéma B1 (pages/administration.js).
// Liste filtrée (role, etat) par pages de 20 ; formulaire de création ou de
// modification ; confirmation de la désactivation et de l'activation ;
// réinitialisation du mot de passe (fonction C, DF-41 si masquée).
// Aucune règle ici : refus, messages et choix viennent du service.

import {
  listerUtilisateurs, formulaireCompte, creerCompte, modifierCompte, desactiverCompte, activerCompte, reinitialiserMotDePasse,
} from '../maquette/services/referentiels.js';
import { creerPagination } from '../composants/pagination.js';
import {
  $, cloner, texte, texteAdresse, lireParametres, adresseAdmin, montrerVue, definirTitre, afficherMasquee, traiterErreurChargement,
  creerPastilleEtat, creerActionsLigne, remplacerLignes, remplirSelect, brancherEnvoi, lireSaisie, afficherRefus, utilisateurConnecte,
} from './administration.js';

export const ADRESSE_COMPTES = '/app/admin/utilisateurs';

/** Messages de succès (B6), affichés une fois sur la liste après la redirection. */
export const MESSAGES_COMPTES = Object.freeze({
  nouveau: 'Compte créé.',
  modifier: 'Compte modifié.',
  desactiver: 'Compte désactivé.',
  activer: 'Compte activé.',
  'mot-de-passe': 'Mot de passe réinitialisé.',
});

const TITRES = Object.freeze({
  nouveau: 'Nouveau compte',
  modifier: 'Modifier le compte',
  desactiver: 'Désactiver le compte',
  activer: 'Activer le compte',
  'mot-de-passe': 'Réinitialiser le mot de passe',
});

/** Adresse d'une action sur un compte (B1). */
export const adresseCompte = (id, action) => adresseAdmin(ADRESSE_COMPTES, { id, action });

/* ---------- Liste ---------- */

function ligneCompte(c) {
  const ligne = cloner('ligne');
  texte(ligne, 'nom', c.nom);
  texte(ligne, 'prenom', c.prenom);
  texteAdresse(ligne, 'email', c.email);
  texte(ligne, 'role', c.roleLibelle);
  texte(ligne, 'equipe', c.equipe?.nom ?? '—');
  texte(ligne, 'derniereConnexion', c.derniereConnexionTexte ?? 'Jamais');
  $('[data-emplacement="etat"]', ligne).append(creerPastilleEtat(c.actif));
  $('[data-emplacement="actions"]', ligne).append(creerActionsLigne({
    cle: `compte-${c.id}`,
    nom: c.nomComplet,
    modifier: adresseCompte(c.id, 'modifier'),
    menu: [
      c.actif
        ? { libelle: 'Désactiver', href: adresseCompte(c.id, 'desactiver') }
        : { libelle: 'Activer', href: adresseCompte(c.id, 'activer') },
      { libelle: 'Réinitialiser le mot de passe', href: adresseCompte(c.id, 'mot-de-passe'), complementaire: true },
    ],
  }));
  return ligne;
}

async function afficherListe(utilisateur, filtres) {
  const r = await listerUtilisateurs(utilisateur, filtres);
  remplirSelect($('[data-filtre-role]'), r.roles.map((x) => ({ valeur: x.code, libelle: x.libelle })), r.filtres.role);
  $('[data-filtre-etat]').value = r.filtres.etat ?? '';
  $('[data-effacer]').hidden = !r.filtres.role && !r.filtres.etat;
  $('[data-resume]').textContent = r.total > 1 ? `${r.total} comptes` : `${r.total} compte`;
  remplacerLignes($('[data-lignes]'), r.total ? r.lignes.map(ligneCompte) : [cloner('ligne-vide')]);
  const pagination = $('[data-pagination]');
  pagination.replaceChildren();
  if (r.pages > 1) {
    pagination.append(creerPagination({
      courante: r.page, parPage: r.parPage, totalElements: r.total, nom: 'comptes',
      lien: (n) => adresseAdmin(ADRESSE_COMPTES, { ...r.filtres, page: n }),
    }));
  }
  montrerVue('liste');
}

/* ---------- Formulaire ---------- */

async function afficherFormulaire(utilisateur, action, id) {
  const f = await formulaireCompte(utilisateur, action === 'nouveau' ? null : id);
  const vue = $('[data-vue-action="formulaire"]');
  const formulaire = $('[data-formulaire]', vue);
  const role = $('[data-choix-roles]', formulaire);
  const blocEquipe = $('[data-bloc-equipe]', formulaire);
  const c = f.compte;
  remplirSelect(role, f.roles.map((x) => ({ valeur: x.code, libelle: x.libelle })), c?.role ?? null);
  remplirSelect($('[data-choix-equipes]', formulaire), f.equipes.map((e) => ({ valeur: e.id, libelle: e.nom })), c?.equipe?.id ?? null);
  for (const nom of ['nom', 'prenom', 'email', 'service', 'telephone']) formulaire.elements.namedItem(nom).value = c?.[nom] ?? '';
  // Le mot de passe initial n'existe qu'à la création (RG-REF-02) ; jamais prérempli.
  $('[data-bloc-creation]', formulaire).hidden = action !== 'nouveau';
  // Dernière connexion (colonne secondaire de la liste) : rappelée en modification.
  $('[data-bloc-modification]', formulaire).hidden = !c;
  if (c) texte(formulaire, 'derniereConnexion', c.derniereConnexionTexte ?? 'Jamais');
  // Équipe : seulement pour le rôle qui en a une (RG-REF-03).
  const majEquipe = () => {
    blocEquipe.hidden = role.value !== f.roleAvecEquipe;
  };
  role.addEventListener('change', majEquipe);
  majEquipe();
  definirTitre(c ? `${TITRES.modifier} de ${c.nomComplet}` : TITRES.nouveau);
  brancherEnvoi(formulaire, {
    vue,
    envoyer: () => (c ? modifierCompte(utilisateur, c.id, lireSaisie(formulaire)) : creerCompte(utilisateur, lireSaisie(formulaire))),
    succes: () => MESSAGES_COMPTES[action],
    adresse: ADRESSE_COMPTES,
  });
  montrerVue('formulaire');
}

/* ---------- Confirmation (9.1) ---------- */

async function afficherConfirmation(utilisateur, action, id) {
  const f = await formulaireCompte(utilisateur, id);
  const c = f.compte;
  // Action sans objet (compte déjà dans cet état) : retour à la liste (B1).
  if ((action === 'desactiver') !== c.actif) {
    location.replace(ADRESSE_COMPTES);
    return;
  }
  const vue = $('[data-vue-action="confirmation"]');
  texte(vue, 'nomComplet', c.nomComplet);
  texteAdresse(vue, 'email', c.email);
  texte(vue, 'role', c.equipe ? `${c.roleLibelle}, ${c.equipe.nom}` : c.roleLibelle);
  $(`[data-consequence="${action}"]`, vue).hidden = false;
  const formulaire = $('[data-formulaire-confirmation]', vue);
  const bouton = $('[data-envoi]', formulaire);
  bouton.textContent = action === 'desactiver' ? 'Désactiver' : 'Activer';
  // DF-51 : la désactivation en style danger ; l'activation reste l'action principale.
  bouton.className = action === 'desactiver' ? 'bouton-danger' : 'bouton-principal';
  definirTitre(TITRES[action]);
  if (action === 'desactiver' && c.refusDesactivation) {
    // Refus connu d'avance (RG-AFF-07, RG-REF-08) : aucun bouton qui échouerait.
    $(`[data-consequence="${action}"]`, vue).hidden = true;
    bouton.remove();
    $('[data-renoncer]', formulaire).textContent = 'Retour à la liste';
    afficherRefus(vue, c.refusDesactivation, { focus: false });
  } else {
    brancherEnvoi(formulaire, {
      vue,
      envoyer: () => (action === 'desactiver' ? desactiverCompte(utilisateur, c.id) : activerCompte(utilisateur, c.id)),
      succes: () => MESSAGES_COMPTES[action],
      adresse: ADRESSE_COMPTES,
    });
  }
  montrerVue('confirmation');
}

/* ---------- Réinitialisation du mot de passe (EF-ADM-02, C) ---------- */

async function afficherMotDePasse(utilisateur, id) {
  const f = await formulaireCompte(utilisateur, id);
  definirTitre(TITRES['mot-de-passe']);
  if (f.reinitialisationMasquee) {
    afficherMasquee({ href: ADRESSE_COMPTES, libelle: 'Retour à la liste des comptes' });
    return;
  }
  const vue = $('[data-vue-action="mot-de-passe"]');
  texte(vue, 'nomComplet', f.compte.nomComplet);
  texteAdresse(vue, 'email', f.compte.email);
  const formulaire = $('[data-formulaire-mot-de-passe]', vue);
  brancherEnvoi(formulaire, {
    vue,
    envoyer: () => reinitialiserMotDePasse(utilisateur, f.compte.id, lireSaisie(formulaire)),
    succes: () => MESSAGES_COMPTES['mot-de-passe'],
    adresse: ADRESSE_COMPTES,
  });
  montrerVue('mot-de-passe');
}

/* ---------- Cycle ---------- */

export async function demarrer() {
  const utilisateur = utilisateurConnecte();
  if (!utilisateur) return; // la garde a déjà redirigé
  const { action, id, filtres } = lireParametres(location.search);
  const charger = async () => {
    try {
      if (action === null) await afficherListe(utilisateur, filtres);
      else if (action === 'nouveau') await afficherFormulaire(utilisateur, action, null);
      else if (action === 'modifier') await afficherFormulaire(utilisateur, action, id ?? '');
      else if (action === 'mot-de-passe') await afficherMotDePasse(utilisateur, id ?? '');
      else await afficherConfirmation(utilisateur, action, id ?? '');
    } catch (erreur) {
      traiterErreurChargement(erreur, charger);
    }
  };
  await charger();
}
