// selections.js — sélections pures partagées par les services simulés.
//
// Ce module n'importe aucun service : tickets.js (affectation, PG-06) et
// supervision.js (PG-07) l'importent tous deux, sans cycle d'import entre
// eux (reliquat A0.2 de l'étape 12 ; contrôle permanent dans le vérificateur).
// Il n'importe que le domaine.

import { Role } from '../../domaine/enumerations.js';
import { etatResolution } from '../../domaine/sla.js';

/** Statuts comptés dans la charge d'un technicien (RG-AFF-06). */
export const STATUTS_CHARGE = Object.freeze(['AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'REOUVERT']);

/** Nom affiché d'un compte : prénom puis nom. */
export const nomComplet = (u) => `${u.prenom} ${u.nom}`;

/**
 * Personne affichée : identifiant, nom complet, rôle ; null si absente.
 * @param {object} donnees
 * @param {number|null} id
 */
export function vuePersonne(donnees, id) {
  const u = donnees.utilisateurs.find((x) => x.id === id);
  return u ? { id: u.id, nomComplet: nomComplet(u), role: u.role, roleLibelle: Role[u.role], service: u.service ?? null } : null;
}

/**
 * Sélection de Q11 — charge par technicien (RG-AFF-06, EF-SUP-03, EF-AFF-04) :
 * techniciens actifs, par équipe puis par nom ; affectés, en cours, en
 * attente, rouverts, total, et parmi eux à risque et dépassés. Même fonction
 * pour la supervision et pour la liste de l'affectation (PG-06, DF-33 B3).
 * @param {object} donnees contenu du magasin
 * @param {string} maintenant instant courant
 * @param {number|string|null} [equipeFiltre] équipe à retenir, ou toutes
 * @returns {object[]}
 */
export function chargesTechniciens(donnees, maintenant, equipeFiltre = null) {
  return donnees.utilisateurs
    .filter((u) => u.role === 'TECHNICIEN' && u.actif)
    .filter((u) => equipeFiltre === undefined || equipeFiltre === null || equipeFiltre === '' || String(u.equipeId) === String(equipeFiltre))
    .sort((a, b) => a.equipeId - b.equipeId || a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'))
    .map((u) => {
      const siens = donnees.tickets.filter((t) => t.technicienId === u.id && STATUTS_CHARGE.includes(t.statut));
      const nombre = (statut) => siens.filter((t) => t.statut === statut).length;
      const equipe = donnees.equipes.find((e) => e.id === u.equipeId);
      return {
        technicien: vuePersonne(donnees, u.id),
        equipe: { id: equipe.id, nom: equipe.nom },
        affectes: nombre('AFFECTE'),
        enCours: nombre('EN_COURS'),
        enAttente: nombre('EN_ATTENTE'),
        rouverts: nombre('REOUVERT'),
        total: siens.length,
        aRisque: siens.filter((t) => etatResolution(t, maintenant) === 'A_RISQUE').length,
        depasses: siens.filter((t) => etatResolution(t, maintenant) === 'DEPASSE').length,
      };
    });
}
