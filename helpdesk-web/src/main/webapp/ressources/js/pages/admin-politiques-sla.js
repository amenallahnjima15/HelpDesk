// admin-politiques-sla.js — contrôleur de PG-12, politiques SLA (EF-ADM-05,
// décision DF-36). Quatre lignes, de Critique à Basse, délais en minutes et en
// heures ; formulaire par priorité (?priorite=<CODE>&action=modifier), contrôlé
// par le service (RG-SLA-09). Sans effet rétroactif (RG-SLA-02) : rappel
// toujours visible et repris dans le message de succès.

import { listerPolitiques, formulairePolitique, modifierPolitique } from '../maquette/services/referentiels.js';
import { creerPriorite } from '../composants/pastille.js';
import {
  $, cloner, texte, lireParametres, adresseAdmin, montrerVue, definirTitre, traiterErreurChargement,
  brancherEnvoi, lireSaisie, utilisateurConnecte,
} from './administration.js';

export const ADRESSE_POLITIQUES = '/app/admin/politiques-sla';

/** Message de succès (B5), avec le rappel de RG-SLA-02. */
export const messagePolitique = (prioriteLibelle) =>
  `Politique ${prioriteLibelle} modifiée. Les tickets existants conservent leurs délais.`;

/** Délai « 600 min (10 h) » : minutes saisies et durée lisible. */
const delai = (p, cle) => `${p[`${cle}MinTexte`]} (${p[`${cle}Texte`]})`;

function lignePolitique(p) {
  const ligne = cloner('ligne');
  $('[data-emplacement="priorite"]', ligne).append(creerPriorite(p.priorite));
  texte(ligne, 'pecMin', p.delaiPriseEnChargeMinTexte);
  texte(ligne, 'pecHeures', p.delaiPriseEnChargeTexte);
  texte(ligne, 'resolutionMin', p.delaiResolutionMinTexte);
  texte(ligne, 'resolutionHeures', p.delaiResolutionTexte);
  texte(ligne, 'seuil', p.seuilAlerteTexte);
  texte(ligne, 'modification', p.dateModificationTexte);
  texte(ligne, 'nom', p.prioriteLibelle);
  $('[data-modifier]', ligne).href = adresseAdmin(ADRESSE_POLITIQUES, { priorite: p.priorite, action: 'modifier' });
  return ligne;
}

async function afficherListe(utilisateur) {
  const politiques = await listerPolitiques(utilisateur);
  $('[data-lignes]').replaceChildren(...politiques.map(lignePolitique));
  montrerVue('liste');
}

async function afficherFormulaire(utilisateur, priorite) {
  const { politique: p } = await formulairePolitique(utilisateur, priorite);
  const vue = $('[data-vue-action="formulaire"]');
  const formulaire = $('[data-formulaire]', vue);
  formulaire.elements.namedItem('delaiPriseEnChargeMin').value = String(p.delaiPriseEnChargeMin);
  formulaire.elements.namedItem('delaiResolutionMin').value = String(p.delaiResolutionMin);
  formulaire.elements.namedItem('seuilAlertePct').value = String(p.seuilAlertePct);
  texte(vue, 'pecActuel', delai(p, 'delaiPriseEnCharge'));
  texte(vue, 'resolutionActuel', delai(p, 'delaiResolution'));
  texte(vue, 'seuilActuel', p.seuilAlerteTexte);
  // Date de modification (colonne secondaire de la liste) : rappelée ici.
  texte(vue, 'modification', p.dateModificationTexte);
  definirTitre(`Modifier la politique ${p.prioriteLibelle}`);
  brancherEnvoi(formulaire, {
    vue,
    envoyer: () => modifierPolitique(utilisateur, p.priorite, lireSaisie(formulaire)),
    succes: (modifiee) => messagePolitique(modifiee.prioriteLibelle),
    adresse: ADRESSE_POLITIQUES,
  });
  montrerVue('formulaire');
}

export async function demarrer() {
  const utilisateur = utilisateurConnecte();
  if (!utilisateur) return;
  const { action, priorite } = lireParametres(location.search);
  const charger = async () => {
    try {
      // Ni création ni désactivation (RG-REF-07) : seule « modifier » ouvre une autre vue.
      if (action === 'modifier') await afficherFormulaire(utilisateur, priorite ?? '');
      else await afficherListe(utilisateur);
    } catch (erreur) {
      traiterErreurChargement(erreur, charger);
    }
  };
  await charger();
}
