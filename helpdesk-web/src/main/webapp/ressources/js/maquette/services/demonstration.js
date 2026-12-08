// demonstration.js — seul accès du panneau de démonstration aux données et
// aux réglages de la maquette (horloge, pannes, jeu de données).
//
// Outil de démonstration, absent de l'application A : aucun contrôle de rôle,
// et aucun passage par serveur.appeler. Les réglages doivent rester
// utilisables pendant une panne simulée (sinon on ne pourrait plus la lever)
// et ne sont pas des requêtes de l'application.
//
// L'importer charge magasin.js, qui branche les réglages du magasin sur le
// serveur simulé : l'état des pannes est donc relu dès l'import (DF-22).

import { magasin as magasinParDefaut } from '../donnees/magasin.js';
import { MOT_DE_PASSE_DEMO } from '../donnees/jeu-demonstration.js';
import { serveur as serveurParDefaut } from '../serveur.js';
import { horloge as horlogeParDefaut } from '../horloge.js';
import { Role } from '../../domaine/enumerations.js';

/** Mot de passe commun des comptes du jeu ; affiché seulement par le panneau. */
export { MOT_DE_PASSE_DEMO };

/**
 * Crée le service de démonstration.
 * @param {{ magasin?: object, serveur?: object, horloge?: object }} [dependances]
 */
export function creerServiceDemonstration({ magasin = magasinParDefaut, serveur = serveurParDefaut, horloge = horlogeParDefaut } = {}) {
  /**
   * État de la maquette.
   * @returns {{ instant: string, decalageMin: number, pannes: { serveur: boolean, rapports: boolean } }}
   */
  function etat() {
    return { instant: horloge.maintenant(), decalageMin: horloge.decalageMinutes(), pannes: serveur.pannes() };
  }

  /** Recrée le jeu de démonstration et remet l'horloge à l'heure réelle (10.2). */
  function reinitialiser() {
    magasin.reinitialiser();
    return etat();
  }

  /** Avance l'horloge de la maquette d'un nombre entier de minutes. */
  function avancerHorloge(minutes) {
    horloge.avancer(minutes);
    return etat();
  }

  /** Revient à l'heure réelle. */
  function remettreHorloge() {
    horloge.remettreAZero();
    return etat();
  }

  /**
   * Active ou lève une panne simulée.
   * @param {'serveur'|'rapports'} nom
   * @param {boolean} actif
   */
  function definirPanne(nom, actif) {
    serveur.definirPanne(nom, actif);
    return etat();
  }

  /**
   * Comptes du jeu, pour « Changer de compte » : nom, rôle, équipe ; jamais
   * le mot de passe.
   * @returns {Array<{ email: string, nomComplet: string, role: string, roleLibelle: string, equipe: string|null, actif: boolean }>}
   */
  function listerComptes() {
    const donnees = magasin.lire();
    return donnees.utilisateurs.map((u) => ({
      email: u.email,
      nomComplet: `${u.prenom} ${u.nom}`,
      role: u.role,
      roleLibelle: Role[u.role],
      equipe: donnees.equipes.find((e) => e.id === u.equipeId)?.nom ?? null,
      actif: u.actif,
    }));
  }

  return Object.freeze({ etat, reinitialiser, avancerHorloge, remettreHorloge, definirPanne, listerComptes });
}

const service = creerServiceDemonstration();

export const { etat, reinitialiser, avancerHorloge, remettreHorloge, definirPanne, listerComptes } = service;
