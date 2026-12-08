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
import { changements as changementsParDefaut } from '../changements.js';
import { Role } from '../../domaine/enumerations.js';

/** Mot de passe commun des comptes du jeu ; affiché seulement par le panneau. */
export { MOT_DE_PASSE_DEMO };

/**
 * Crée le service de démonstration.
 * @param {{ magasin?: object, serveur?: object, horloge?: object }} [dependances]
 */
export function creerServiceDemonstration({
  magasin = magasinParDefaut,
  serveur = serveurParDefaut,
  horloge = horlogeParDefaut,
  changements = changementsParDefaut,
} = {}) {
  /**
   * Réglage DF-06 : montrer les fonctions complémentaires (C) ? Rangé dans les
   * réglages du magasin, clé inchangée ; valeur absente = oui.
   */
  const complementaires = () => magasin.reglages.lire().complementaires !== false;

  /**
   * État de la maquette.
   * @returns {{ instant: string, decalageMin: number, pannes: { serveur: boolean, rapports: boolean }, rapportsLents: boolean, complementaires: boolean }}
   */
  function etat() {
    return {
      instant: horloge.maintenant(),
      decalageMin: horloge.decalageMinutes(),
      pannes: serveur.pannes(),
      rapportsLents: serveur.rapportsLents(),
      complementaires: complementaires(),
    };
  }

  /** Action du panneau : l'onglet courant et les autres sont prévenus. */
  function apres(origine) {
    changements.signaler(origine);
    return etat();
  }

  /** Recrée le jeu de démonstration et remet l'horloge à l'heure réelle (10.2). */
  function reinitialiser() {
    magasin.reinitialiser();
    return apres('donnees');
  }

  /** Avance l'horloge de la maquette d'un nombre entier de minutes. */
  function avancerHorloge(minutes) {
    horloge.avancer(minutes);
    return apres('horloge');
  }

  /** Revient à l'heure réelle. */
  function remettreHorloge() {
    horloge.remettreAZero();
    return apres('horloge');
  }

  /**
   * Active ou lève une panne simulée.
   * @param {'serveur'|'rapports'} nom
   * @param {boolean} actif
   */
  function definirPanne(nom, actif) {
    serveur.definirPanne(nom, actif);
    return apres('pannes');
  }

  /**
   * Réglage « Rapports lents » (DF-35 B3) : le reporting répond en 5 secondes,
   * au-delà du délai de 3 secondes de PG-08.
   * @param {boolean} actif
   */
  function definirRapportsLents(actif) {
    serveur.definirRapportsLents(actif);
    return apres('pannes');
  }

  /**
   * Réglage DF-06 : décoché, la maquette ne montre que les fonctions
   * obligatoires ([data-complementaire] masqué par maquette/gabarit.js).
   * @param {boolean} actif
   */
  function definirComplementaires(actif) {
    magasin.reglages.ecrire({ ...magasin.reglages.lire(), complementaires: Boolean(actif) });
    return apres('complementaires');
  }

  /**
   * Abonne `rappel` aux changements (action du panneau, écriture d'un service,
   * dans cet onglet ou un autre). Jamais émis par le magasin.
   * @param {(origine: string) => void} rappel
   * @returns {() => void}
   */
  function surveillerChangements(rappel) {
    return changements.ecouter(rappel);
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

  return Object.freeze({
    etat,
    reinitialiser,
    avancerHorloge,
    remettreHorloge,
    definirPanne,
    definirRapportsLents,
    definirComplementaires,
    surveillerChangements,
    listerComptes,
  });
}

const service = creerServiceDemonstration();

export const {
  etat,
  reinitialiser,
  avancerHorloge,
  remettreHorloge,
  definirPanne,
  definirRapportsLents,
  definirComplementaires,
  surveillerChangements,
  listerComptes,
} = service;
