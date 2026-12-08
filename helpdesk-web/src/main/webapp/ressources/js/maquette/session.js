// session.js — session simulée de la maquette (décision DF-23).
//
// Tient lieu de la session HTTP de l'application A (HttpSession, 7.4) :
// - rangée dans le stockage de l'onglet (sessionStorage) : deux fenêtres
//   peuvent montrer deux rôles côte à côte (E12) ; seul ce module y accède ;
// - expire après 30 minutes d'inactivité (EF-AUT-04, ENF-SEC-06), mesurées
//   sur l'heure réelle lue par horloge.js, jamais sur l'horloge avancée de
//   la démonstration : avancer l'horloge fait vieillir les tickets, pas la
//   session ;
// - porte le message unique affiché après une redirection (9.1, 7.4 étape 8),
//   sous sa propre clé pour survivre à la fermeture de la session (« Vous
//   êtes déconnecté. »).
//
// La session ne contient que la vue du compte, jamais de mot de passe.
// Elle disparaît avec le dossier maquette au passage aux JSP.

import { horloge as horlogeParDefaut } from './horloge.js';

export const CLE_SESSION = 'helpdesk-maquette:session:v1';
export const CLE_MESSAGE = 'helpdesk-maquette:message:v1';

/** Durée d'inactivité qui ferme la session, en minutes (EF-AUT-04). */
export const INACTIVITE_MAXIMALE_MIN = 30;

const MS_PAR_MINUTE = 60000;

/**
 * Vrai si la session a expiré à l'instant donné : dès que l'inactivité
 * atteint 30 minutes (29 min 59 s : encore valide ; 30 min : expirée).
 * Fonction pure.
 * @param {{ derniereActivite: string }} session
 * @param {string} instant ISO 8601 UTC, heure réelle
 */
export function estExpiree(session, instant) {
  const derniere = Date.parse(session?.derniereActivite);
  const maintenant = Date.parse(instant);
  if (!Number.isFinite(derniere) || !Number.isFinite(maintenant)) return true;
  return maintenant - derniere >= INACTIVITE_MAXIMALE_MIN * MS_PAR_MINUTE;
}

/** Stockage de l'onglet, ou null s'il est absent ou refusé. */
function stockageOnglet() {
  try {
    return globalThis.window?.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** Heure réelle d'après l'horloge de la maquette : son instant moins le décalage de démonstration. */
function heureReelleDe(horloge) {
  return () => new Date(Date.parse(horloge.maintenant()) - horloge.decalageMinutes() * MS_PAR_MINUTE).toISOString();
}

/** Partie du compte conservée en session (équivalent de l'attribut de session « utilisateur »). */
function compteDeSession(compte) {
  return {
    id: compte.id,
    prenom: compte.prenom,
    nom: compte.nom,
    nomComplet: compte.nomComplet,
    email: compte.email,
    role: compte.role,
    roleLibelle: compte.roleLibelle,
    equipe: compte.equipe ? { id: compte.equipe.id, nom: compte.equipe.nom } : null,
  };
}

/**
 * Crée une session simulée.
 * @param {{ stockage?: Storage|null, heureReelle?: () => string, horloge?: object }} [options]
 *   stockage : getItem/setItem/removeItem (null : mémoire seule) ;
 *   heureReelle : instant réel ISO (injectable pour les tests)
 */
export function creerSession({ stockage, horloge = horlogeParDefaut, heureReelle } = {}) {
  const memoire = new Map();
  let source;
  const acces = () => {
    if (source === undefined) source = stockage === undefined ? stockageOnglet() : stockage;
    return source;
  };
  const maintenant = heureReelle ?? heureReelleDe(horloge);

  function lireCle(cle) {
    const s = acces();
    if (s) {
      try {
        return s.getItem(cle);
      } catch {
        source = null;
      }
    }
    return memoire.get(cle) ?? null;
  }

  function ecrireCle(cle, valeur) {
    if (valeur === null) memoire.delete(cle);
    else memoire.set(cle, valeur);
    const s = acces();
    if (!s) return;
    try {
      if (valeur === null) s.removeItem(cle);
      else s.setItem(cle, valeur);
    } catch {
      source = null;
    }
  }

  function lireJson(cle) {
    try {
      return JSON.parse(lireCle(cle) ?? 'null');
    } catch {
      return null;
    }
  }

  /**
   * Ouvre une session neuve pour le compte (la précédente est remplacée,
   * comme le renouvellement de session à la connexion, ENF-SEC-06).
   * @param {object} compte vue du compte rendue par comptes.authentifier
   * @returns {object} la session
   */
  function ouvrir(compte) {
    if (!compte?.role) throw new TypeError('Compte attendu pour ouvrir une session.');
    const instant = maintenant();
    const session = { compte: compteDeSession(compte), ouverture: instant, derniereActivite: instant };
    ecrireCle(CLE_SESSION, JSON.stringify(session));
    return session;
  }

  /** Session de l'onglet, ou null. L'expiration se juge avec estExpiree. */
  function lire() {
    const session = lireJson(CLE_SESSION);
    return session?.compte?.role ? session : null;
  }

  /** Ferme la session (EF-AUT-02). */
  function fermer() {
    ecrireCle(CLE_SESSION, null);
  }

  /** Note une activité (une requête vers une page) : l'inactivité repart de zéro. */
  function toucher() {
    const session = lire();
    if (!session) return null;
    session.derniereActivite = maintenant();
    ecrireCle(CLE_SESSION, JSON.stringify(session));
    return session;
  }

  /**
   * Dépose le message à afficher une seule fois après la redirection.
   * @param {'confirmation'|'erreur'|'information'} type
   * @param {string} texte
   */
  function deposerMessage(type, texte) {
    ecrireCle(CLE_MESSAGE, JSON.stringify({ type, texte: String(texte) }));
  }

  /** Rend le message déposé et le retire : il ne s'affiche qu'une fois. */
  function retirerMessage() {
    const message = lireJson(CLE_MESSAGE);
    ecrireCle(CLE_MESSAGE, null);
    return message?.texte ? message : null;
  }

  return Object.freeze({ ouvrir, lire, fermer, toucher, deposerMessage, retirerMessage, maintenant });
}

/** Session de l'onglet. */
export const session = creerSession();
