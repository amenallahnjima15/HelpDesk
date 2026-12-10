// hors-maquette.mjs — tests et parties de scénarios qui relèvent de la base ou
// du serveur (DF-39 B3) : ils restent dans le rapport, avec l'application et
// la vérification à faire plus tard. Repris dans matrice-tests.md et scenarios.md.

export const HORS_MAQUETTE = Object.freeze([
  { id: 'TF-26', objet: 'Mot de passe haché (E10, ENF-SEC-01)', plusTard: 'Application A et base : lire en SQL la colonne mot_de_passe_hash ; chaque valeur commence par $2a$12$ (BCrypt, coût 12), aucun mot de passe en clair ni dans les journaux.' },
  { id: 'TF-32', objet: 'Lecture seule de B (ENF-SEC-11)', plusTard: 'Base PostgreSQL : avec le compte helpdesk_lecture de l’application B, un INSERT, un UPDATE et un DELETE sont refusés par la base.' },
  { id: 'TF-28 (partie serveur)', objet: 'Requêtes paramétrées (ENF-SEC-04)', plusTard: 'Application A : revue du code, toutes les requêtes JPQL Q01 à Q17 utilisent des paramètres nommés ; la recherche avec apostrophe et point-virgule s’exécute sans erreur SQL.' },
  { id: 'TF-29 (partie base)', objet: 'Annulation de transaction (E8, ENF-FIA-01)', plusTard: 'Application A et base : retirer au compte de l’application le droit INSERT sur historique_ticket, déclarer un ticket : message d’erreur, ni ticket ni historique en base (rollback).' },
  { id: 'TF-31 (partie B)', objet: 'Indépendance de B (ENF-FIA-04)', plusTard: 'Applications A et B : arrêter l’application B ; A fonctionne, PG-08 affiche « Service de reporting indisponible » après 3 secondes au plus.' },
  { id: 'SD-4 (partie base)', objet: 'Empreinte BCrypt en base (E10)', plusTard: 'Base : requête SQL sur utilisateur.mot_de_passe_hash, préfixe $2a$12$.' },
  { id: 'SD-5', objet: 'API REST de l’application A (E9)', plusTard: 'Application A : client REST, REQ-01, REQ-06, REQ-07, REQ-09, REQ-11, REQ-10 ; ressource complète et codes HTTP (200, 201, 400, 401, 403, 404, 409).' },
  { id: 'SD-6 (partie REST)', objet: 'Application B, appels REST réels (E11)', plusTard: 'Application B : REQ-12 à REQ-15 avant et après la résolution d’un ticket dans A ; mêmes changements que dans la maquette (8.5, 8.6).' },
]);
