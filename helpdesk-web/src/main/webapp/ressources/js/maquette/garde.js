// garde.js — garde d'accès de la maquette, à la place du filtre
// AuthentificationFilter de l'application A (7.3, 7.4 étape 2 ; E5).
//
// ATTENTION (E10) : cette garde ne protège rien réellement. Elle s'exécute
// dans le navigateur, sur des données fictives que l'utilisateur peut lire et
// modifier à sa guise. Elle montre seulement le comportement attendu. Dans
// l'application A, la sécurité vient du filtre Java exécuté sur le serveur
// (session HTTP, contrôle du rôle par préfixe d'adresse), puis du service qui
// vérifie le lien entre l'utilisateur et le ticket (contrôle à deux niveaux, 2.4).
//
// decider est une fonction pure : chemin, session et instant réel en entrée,
// décision en sortie.

import { Role } from '../domaine/enumerations.js';
import { ADRESSES, adresseConnexion } from '../noyau/adresse.js';
import { estExpiree } from './session.js';

const TOUS_LES_ROLES = Object.freeze(Object.keys(Role));

/**
 * Table d'accès du 7.3, de la plus précise à la plus générale. Toute adresse
 * hors de /app est publique : /connexion, /deconnexion, /erreur/*,
 * /styleguide (maquette) et /ressources/*.
 */
export const ACCES = Object.freeze([
  Object.freeze({ prefixe: '/app/admin', roles: Object.freeze(['ADMINISTRATEUR']) }),
  Object.freeze({ prefixe: '/app/supervision', roles: Object.freeze(['RESPONSABLE']) }),
  Object.freeze({ prefixe: '/app/rapports', roles: Object.freeze(['RESPONSABLE']) }),
  // Autres adresses sous /app/ : tout rôle authentifié ; le service contrôle
  // ensuite le lien avec le ticket (ENF-SEC-03).
  Object.freeze({ prefixe: '/app', roles: TOUS_LES_ROLES }),
]);

/** Message affiché sur la connexion après une expiration (EF-AUT-04). */
export const MESSAGE_EXPIRATION = 'Votre session a expiré après 30 minutes d\'inactivité. Reconnectez-vous.';

/** Le chemin est-il le préfixe lui-même ou situé sous lui (segment entier) ? */
const sous = (chemin, prefixe) => chemin === prefixe || chemin.startsWith(`${prefixe}/`);

/**
 * Règle d'accès d'un chemin, ou null s'il est public.
 * @param {string} chemin chemin, éventuellement suivi de « ?... »
 */
export function regleAcces(chemin) {
  const seul = String(chemin).split(/[?#]/, 1)[0];
  return ACCES.find((regle) => sous(seul, regle.prefixe)) ?? null;
}

/**
 * Décide de l'accès à une page (EF-AUT-03, EF-AUT-04, ENF-SEC-02).
 * @param {string} chemin chemin demandé, requête comprise (ex. /app/tickets?vue=tous)
 * @param {{ compte: { role: string }, derniereActivite: string }|null} session
 * @param {string} instant heure réelle, ISO 8601 UTC
 * @returns {{ decision: 'autoriser' }
 *   | { decision: 'connexion', vers: string, expiree: boolean }
 *   | { decision: 'refuser', vers: string }}
 *   connexion : pas de session valide, redirection vers /connexion?retour=... ;
 *   expiree : la session existait mais a dépassé 30 minutes d'inactivité ;
 *   refuser : rôle non admis, redirection vers la page 403
 */
export function decider(chemin, session, instant) {
  const regle = regleAcces(chemin);
  if (!regle) return { decision: 'autoriser' };
  if (!session?.compte?.role) return { decision: 'connexion', vers: adresseConnexion(chemin), expiree: false };
  if (estExpiree(session, instant)) return { decision: 'connexion', vers: adresseConnexion(chemin), expiree: true };
  if (!regle.roles.includes(session.compte.role)) return { decision: 'refuser', vers: ADRESSES.erreur403 };
  return { decision: 'autoriser' };
}
