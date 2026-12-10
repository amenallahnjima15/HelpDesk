# Traçabilité des exigences (étape 17, DF-39)

Chaque exigence du cahier (docs/cahier-extrait-frontend.md) visible dans la maquette, avec sa priorité, son statut, sa preuve et le fichier de la preuve. Les tests de recette sont joués par `npm run recette` ; leurs identifiants (TF-NN, SD-N, ERG-NN, ROB-N, table d'accès…) renvoient au rapport target/recette/rapport.md. Les noms entre guillemets sont des cas node:test, joués par `npm test`.

Abréviations des fichiers : `recette/` = helpdesk-web/outils-maquette/recette/ ; `test/` = helpdesk-web/src/test/js/ ; `outils-maquette/` = helpdesk-web/outils-maquette/.

## Conventions

- Priorité : O obligatoire, C complémentaire, F facultative (colonne Priorité du cahier). Les règles de gestion n'ont pas de priorité dans le cahier : elles prennent celle de l'exigence fonctionnelle qui les cite (C pour les règles propres à une fonction complémentaire : requalification, transfert, escalade, reprise automatique, annulation, motif de dépassement, gestion des équipes).
- Couvert : prouvé par au moins un test rejouable. Couvert partiel : la partie visible dans la maquette est prouvée ; le reste (base, serveur) est hors maquette, ou la preuve est une inspection. Simulé : comportement de l'application B ou du serveur reproduit dans le navigateur (DF-35, panne simulée). Hors maquette : relève du serveur ou de la base, à vérifier dans les applications A et B. Non couvert : non réalisé.
- ENF-SEC-01, ENF-SEC-11 et ENF-SEC-12 ne sont pas visibles du client (base, dépôt) : ils sont tracés dans matrice-tests.md (TF-26, TF-32) et non ici.
- Aucune exigence O n'est « Non couvert ». Les « Non couvert » sont les quatre exigences F, non retenues, et EF-SLA-06 (C, heures ouvrées, laissée à la phase Java par DF-44).

## Décisions (DF-44, étape 18)

Les trois points « À confirmer » du compte rendu de l'étape 17 sont tranchés par l'architecte : option A pour les trois. Les statuts ci-dessous en tiennent compte ; ils sont inchangés.

| Point | Décision | Exigences |
|---|---|---|
| Politiques SLA et responsable | PG-12 reste réservée à l'administrateur : page 403 pour le responsable (PG-12, 7.3). Le responsable lit les politiques en vigueur sur la supervision (PG-07, bloc des politiques SLA en lecture), ce qui couvre la lecture seule du 2.4 | PG-12, PG-07, EF-AUT-03 |
| Heures ouvrées (C) | Laissées à la phase Java. Le calcul reste isolé dans domaine/sla.js, comme le prévoit RG-SLA-08 (temps calendaire continu, H-06) | EF-SLA-06, RG-SLA-08 |
| Moteur de surveillance (C) | Hors maquette, comme le décide DF-08 ; la clôture d'office par le responsable (RG-CLO-07) reste dans la maquette | EF-ESC-05, EF-CLO-04, RG-ESC-03, RG-CLO-07 |

## Totaux

| Famille | Exigences | Couvert | Couvert partiel | Simulé | Hors maquette | Non couvert |
|---|---|---|---|---|---|---|
| Exigences fonctionnelles (EF) | 71 | 53 | 0 | 6 | 7 | 5 |
| Règles de gestion (RG) | 99 | 91 | 8 | 0 | 0 | 0 |
| Exigences non fonctionnelles (ENF-ERG, ENF-ACC, ENF-RSP, ENF-SEC visibles du client) | 25 | 20 | 3 | 1 | 1 | 0 |
| Pages (PG-01 à PG-14) | 14 | 14 | 0 | 0 | 0 | 0 |
| **Total** | **209** | **178** | **11** | **7** | **8** | **5** |

| Priorité | Exigences | Couvert | Couvert partiel | Simulé | Hors maquette | Non couvert |
|---|---|---|---|---|---|---|
| O | 159 | 140 | 9 | 6 | 4 | 0 |
| C | 46 | 38 | 2 | 1 | 4 | 1 |
| F | 4 | 0 | 0 | 0 | 0 | 4 |

## Exigences fonctionnelles (EF)

| Exigence | Priorité | Statut | Preuve | Fichier |
|---|---|---|---|---|
| EF-AUT-01 | O | Couvert | TF-01 ; « connexion réussie : compte rendu sans mot de passe, dernière connexion enregistrée » | recette/tf.mjs ; test/maquette-comptes.test.mjs |
| EF-AUT-02 | O | Couvert | TF-30 ; « fermer : plus de session ; le message déposé survit à la fermeture » | recette/tf.mjs ; test/session.test.mjs |
| EF-AUT-03 | O | Couvert | TF-03 ; table d'accès (105 cellules) ; « table d'accès du 7.3 : chaque préfixe, pour chaque rôle » | recette/tf.mjs ; recette/transverses.mjs ; test/garde.test.mjs |
| EF-AUT-04 | O | Couvert | ROB-3 ; « expiration à 30 minutes exactement (EF-AUT-04) » ; « filtre de session : requête refusée -> opération jamais exécutée, réponse jamais rendue » (défaut corrigé à l'étape 17) | recette/transverses.mjs ; test/session.test.mjs ; test/maquette-serveur.test.mjs |
| EF-AUT-05 | C | Couvert | « changerMotDePasse : succès, une écriture, signal, session conservée, reconnexion avec le nouveau » | test/maquette-profil-activite.test.mjs |
| EF-AUT-06 | F | Non couvert | Exigence facultative, non retenue dans le périmètre (blocage après cinq échecs) | — |
| EF-TIC-01 | O | Couvert | TF-05, SD-1 ; « TF-05 : Messagerie, service entier, travail arrêté -> Nouveau, Critique… » | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-nouveau-ticket.test.mjs |
| EF-TIC-02 | O | Couvert | TF-05 ; « T1 — déclarer : référence suivante, ligne CREATION, séquences avancées (RG-TIC-03, RG-TIC-04) » | recette/tf.mjs ; test/maquette-tickets.test.mjs |
| EF-TIC-03 | O | Couvert | TF-07 ; « B6 : page hors limites (0, -1, illisible, 99) ; total exact et 20 lignes au plus » | recette/tf.mjs ; test/maquette-liste-tickets.test.mjs |
| EF-TIC-04 | O | Couvert | « filtres : statuts, priorités, catégorie, équipe ; valeur inconnue ignorée (EF-TIC-04, PG-03) » | test/maquette-tickets.test.mjs |
| EF-TIC-05 | C | Couvert | TF-28 ; « chaque filtre seul, puis combinés, dans la vue « tous » (EF-TIC-04, EF-TIC-05) » | recette/tf.mjs ; test/maquette-liste-tickets.test.mjs |
| EF-TIC-06 | O | Couvert | ERG-06 ; « detail : chaque rôle de la matrice 2.4 sur un même ticket ; un seul appel au serveur » | recette/transverses.mjs ; test/maquette-fiche-ticket.test.mjs |
| EF-TIC-07 | C | Couvert | « B7 : le collaborateur choisi devient le demandeur ; refusé à un demandeur ; compte inactif refusé ; vide = soi-même » | test/maquette-nouveau-ticket.test.mjs |
| EF-TIC-08 | F | Non couvert | Exigence facultative, non retenue (pièces jointes) | — |
| EF-QUA-01 | O | Couvert | TF-05 ; « impact …, urgence … -> … » (neuf cas) | recette/tf.mjs ; test/domaine-priorite.test.mjs |
| EF-QUA-02 | O | Couvert | « formulaireDeclaration : catégories actives groupées par type (Incidents, Demandes)… » ; « T1 Déclarer : Nouveau, priorité calculée, équipe par défaut… » | test/maquette-nouveau-ticket.test.mjs ; test/domaine-cycle-de-vie.test.mjs |
| EF-QUA-03 | O | Couvert | « vue PG-04 : POST, champs dans l'ordre, libellés associés, obligatoires signalés, textes exacts des deux questions » | test/maquette-nouveau-ticket.test.mjs |
| EF-QUA-04 | C | Couvert | TF-33 ; « TF-33 : requalifier l'urgence de Faible à Élevée recalcule la priorité et les échéances depuis la création » | recette/tf.mjs ; test/maquette-action-ticket.test.mjs |
| EF-AFF-01 | O | Couvert | TF-05 (équipe Applications métier) ; « T1 Déclarer : … équipe par défaut… » | recette/tf.mjs ; test/domaine-cycle-de-vie.test.mjs |
| EF-AFF-02 | O | Couvert | TF-07 ; « Q04 — File de mon équipe : tickets Nouveau de l'équipe, par échéance de prise en charge » | recette/tf.mjs ; test/maquette-tickets.test.mjs |
| EF-AFF-03 | O | Couvert | TF-10, ERG-01 ; « M'attribuer : succès -> ticket En cours, technicien = acteur… » | recette/tf.mjs ; recette/transverses.mjs ; test/maquette-liste-tickets.test.mjs |
| EF-AFF-04 | O | Couvert | TF-08, SD-1 ; « affecter : techniciens actifs avec équipe et charge de Q11… » | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-action-ticket.test.mjs |
| EF-TRT-01 | O | Couvert | TF-09, SD-1 ; « TF-09 : prise en charge avant l'échéance -> En cours, engagement respecté… » | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-fiche-ticket.test.mjs |
| EF-TRT-02 | O | Couvert | TF-11, TF-12, SD-2 ; « TF-12 puis TF-11 : attente refusée sans message… » | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-action-ticket.test.mjs |
| EF-TRT-03 | C | Couvert | « RG-COM-04 : réponse du demandeur à une attente d'information -> reprise, version +1… » | test/maquette-fiche-ticket.test.mjs |
| EF-TRT-04 | O | Couvert | TF-14, SD-1 ; « intervention : bornes de durée, de début et de compte rendu (RG-INT-01, RG-INT-03) » | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-fiche-ticket.test.mjs |
| EF-TRT-05 | O | Couvert | TF-14, SD-1 ; « TF-13 puis TF-14 : résoudre sans intervention est refusé… » | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-action-ticket.test.mjs |
| EF-TRT-06 | O | Couvert | ROB-2 ; « commentaire : bornes 1 et 4 000 ; vide et 4 001 refusés près du champ… » | recette/transverses.mjs ; test/maquette-fiche-ticket.test.mjs |
| EF-TRT-07 | O | Couvert | TF-15 ; « TF-15 : rien de réservé au support pour le demandeur… » | recette/tf.mjs ; test/maquette-fiche-ticket.test.mjs |
| EF-TRT-08 | C | Couvert | « retirer (T14) et annuler (T15) : motif imposé ou choisi, précision facultative » | test/maquette-action-ticket.test.mjs |
| EF-SLA-01 | O | Couvert | TF-05, TF-23 ; « échéances et date d'alerte de chaque priorité (RG-SLA-03 à 05) » | recette/tf.mjs ; test/domaine-sla.test.mjs |
| EF-SLA-02 | O | Couvert | TF-09, ERG-07 ; « objet de vue d'une ligne : libellés, dates formatées, états SLA et temps restant (RG-ECH-04) » | recette/tf.mjs ; recette/transverses.mjs ; test/maquette-tickets.test.mjs |
| EF-SLA-03 | O | Couvert | TF-11, SD-2 | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-action-ticket.test.mjs |
| EF-SLA-04 | O | Couvert | TF-09, TF-14 ; « constat de prise en charge avant, à l'échéance exacte, après (RG-VIO-01) » | recette/tf.mjs ; test/domaine-sla.test.mjs |
| EF-SLA-05 | C | Couvert | « résoudre : motif de dépassement exigé seulement après l'échéance (RG-VIO-03) » | test/maquette-action-ticket.test.mjs |
| EF-SLA-06 | C | Non couvert | Heures ouvrées laissées à la phase Java (DF-44) ; le calcul reste isolé dans domaine/sla.js pour les ajouter (RG-SLA-08) | — |
| EF-SLA-07 | F | Non couvert | Exigence facultative, non retenue (jours fériés) | — |
| EF-ESC-01 | C | Couvert | TF-34 | recette/tf.mjs ; test/maquette-action-ticket.test.mjs |
| EF-ESC-02 | C | Couvert | TF-35 | recette/tf.mjs ; test/maquette-action-ticket.test.mjs |
| EF-ESC-03 | C | Couvert | TF-35 ; « Q09 : escaladés du plus ancien au plus récent (RG-ESC-07) » | recette/tf.mjs ; test/maquette-supervision.test.mjs |
| EF-ESC-04 | C | Couvert | TF-36 | recette/tf.mjs ; test/maquette-action-ticket.test.mjs |
| EF-ESC-05 | C | Hors maquette | Moteur de surveillance : tâche de fond de l'application A (DemarrageListener), sans équivalent dans le navigateur (DF-08, DF-44) | — |
| EF-CLO-01 | O | Couvert | TF-16, SD-1 | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-action-ticket.test.mjs |
| EF-CLO-02 | O | Couvert | TF-17, SD-3 | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-action-ticket.test.mjs |
| EF-CLO-03 | O | Couvert | TF-18 | recette/tf.mjs ; test/maquette-action-ticket.test.mjs |
| EF-CLO-04 | C | Hors maquette | Moteur de surveillance (application A, DF-08, DF-44) ; la transition T10 par le moteur est déjà prouvée : « T10 Clôturer d'office : responsable, ou moteur (auteur null)… » | test/domaine-cycle-de-vie.test.mjs |
| EF-CLO-05 | C | Couvert | SD-1 ; « TF-16 : le demandeur confirme, avec une note facultative de 1 à 5… » | recette/scenarios.mjs ; test/maquette-action-ticket.test.mjs |
| EF-HIS-01 | O | Couvert | TF-08, SD-1 ; « une action ajoute exactement ses lignes d'historique, en une seule écriture (RG-TRA-01, E8) » | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-tickets.test.mjs |
| EF-HIS-02 | O | Couvert | « Q02, Q14 — fiche complète, historique du plus récent au plus ancien… » | test/maquette-tickets.test.mjs |
| EF-SUP-01 | O | Couvert | ERG-01 ; « égalité : pour les 10 comptes, … chaque compteur vaut sa liste » | recette/transverses.mjs ; test/maquette-accueil.test.mjs |
| EF-SUP-02 | O | Couvert | TF-21, SD-2 | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-supervision.test.mjs |
| EF-SUP-03 | O | Couvert | TF-22 ; « Q11 : charge par technicien égale au jeu de données (RG-AFF-06, TF-22) » | recette/tf.mjs ; test/maquette-supervision.test.mjs |
| EF-SUP-04 | O | Couvert | « Q10 : chaque compteur est égal au nombre de tickets actifs correspondants (EF-SUP-04) » | test/maquette-supervision.test.mjs |
| EF-ADM-01 | O | Couvert | TF-25, TF-02 ; « désactivation puis activation ; compte inactif : ni connexion (même message) ni affectation » | recette/tf.mjs ; test/maquette-administration.test.mjs |
| EF-ADM-02 | C | Couvert | « réinitialisation du mot de passe (EF-ADM-02) : RG-REF-02 et confirmation identique » | test/maquette-administration.test.mjs |
| EF-ADM-03 | C | Couvert | « équipes : création, modification, nom unique… » ; « RG-REF-06 : désactivation refusée avec ce qui bloque… » | test/maquette-administration.test.mjs |
| EF-ADM-04 | C | Couvert | « catégories : VALIDATION et DOUBLON du 8.3 ; création et modification » | test/maquette-administration.test.mjs |
| EF-ADM-05 | O | Couvert | TF-23, TF-24, SD-2 | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-administration.test.mjs |
| EF-API-01 | O | Hors maquette | API REST de l'application A (SD-5) : aucun serveur dans la maquette (règle 2 de CLAUDE.md) | — |
| EF-API-02 | O | Hors maquette | API REST de l'application A (SD-5) | — |
| EF-API-03 | O | Hors maquette | API REST de l'application A (SD-5) | — |
| EF-API-04 | O | Hors maquette | Collection Postman et fichier curl : dossier postman, futur (CLAUDE.md) | — |
| EF-API-05 | C | Hors maquette | API REST de l'application A | — |
| EF-API-06 | F | Non couvert | Exigence facultative, non retenue (API des politiques SLA) | — |
| EF-RPT-01 | O | Simulé | SD-6 ; « 8.6 : chaque indicateur de la synthèse sur un jeu construit à la main » (application B simulée, DF-35) | recette/scenarios.mjs ; test/maquette-rapports.test.mjs |
| EF-RPT-02 | O | Simulé | « sla-par-priorite : une entrée par priorité, de CRITIQUE à BASSE, même sans ticket » ; « 8.6 : respect par priorité et volumes sur le même jeu » | test/maquette-rapports.test.mjs |
| EF-RPT-03 | O | Simulé | SD-6 ; « cohérence : charge, à risque et dépassés identiques à la supervision, avant et après +1 jour » | recette/scenarios.mjs ; test/maquette-rapports.test.mjs |
| EF-RPT-04 | O | Simulé | « tickets/a-risque : actifs non suspendus à risque ou dépassés, par minutes restantes croissantes… » | test/maquette-rapports.test.mjs |
| EF-RPT-05 | O | Simulé | « sante : UP, base UP, horodatage à l'instant de la maquette ; 503 quand la panne « Rapports » est active » | test/maquette-rapports.test.mjs |
| EF-RPT-06 | C | Simulé | « 8.6 : respect par priorité et volumes sur le même jeu » | test/maquette-rapports.test.mjs |
| EF-RPT-07 | C | Couvert | TF-31, SD-6 ; « client : B arrêtée (panne « Rapports ») -> même message… » | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-rapports.test.mjs |

## Règles de gestion (RG)

| Exigence | Priorité | Statut | Preuve | Fichier |
|---|---|---|---|---|
| RG-TIC-01 | O | Couvert | TF-05 ; « B7 : le collaborateur choisi devient le demandeur… » | recette/tf.mjs ; test/maquette-nouveau-ticket.test.mjs |
| RG-TIC-02 | O | Couvert | TF-04 ; « déclaration : catégorie active, impact et urgence obligatoires (RG-TIC-02, TF-04) » | recette/tf.mjs ; test/domaine-validation.test.mjs |
| RG-TIC-03 | O | Couvert | « formaterReference : six chiffres, zéros à gauche » ; « estReferenceValide : … » ; « T1 la nuit du 31 décembre… » | test/domaine-reference.test.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-TIC-04 | O | Couvert partiel | TF-05, TF-29 (simulé) ; « une action ajoute exactement ses lignes d'historique, en une seule écriture » ; annulation d'une vraie transaction : hors maquette (TF-29, partie base) | recette/tf.mjs ; test/maquette-tickets.test.mjs |
| RG-TIC-05 | O | Couvert partiel | Aucun formulaire ni aucune action ne modifie titre, description ou demandeur (inspection des formulaires de PG-06) ; la requalification ne porte que sur catégorie, impact et urgence | test/domaine-validation.test.mjs |
| RG-TIC-06 | O | Couvert partiel | Annulation au lieu de suppression : « T15 Annuler : motif, suspension soldée » ; aucun service ne supprime un ticket (inspection) | test/domaine-cycle-de-vie.test.mjs |
| RG-TIC-07 | O | Couvert | TF-06, SD-4 ; « TF-06 : 404 identique pour une référence absente, mal formée, inexistante ou hors périmètre » | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-fiche-ticket.test.mjs |
| RG-TIC-08 | O | Couvert | TF-10 ; « conflit de version entre deux lectures : la seconde action est refusée (RG-TIC-08, TF-10) » | recette/tf.mjs ; test/maquette-tickets.test.mjs |
| RG-TIC-09 | O | Couvert | « statuts finals et tickets actifs (RG-STA-03, RG-TIC-09) » | test/domaine-enumerations.test.mjs |
| RG-COM-01 | O | Couvert | « commentaires et notes internes : contenu 1 à 4 000, notes réservées au support (RG-COM-01, 02) » | test/domaine-cycle-de-vie.test.mjs |
| RG-COM-02 | O | Couvert | TF-15 | recette/tf.mjs ; test/maquette-fiche-ticket.test.mjs |
| RG-COM-03 | O | Couvert | TF-16 ; « commentaire : note interne refusée au demandeur ; ticket clos refusé et formulaire fermé » | recette/tf.mjs ; test/maquette-fiche-ticket.test.mjs |
| RG-COM-04 | C | Couvert | « commentaire du demandeur sur un ticket en attente d'information : reprise par le système (RG-COM-04) » | test/maquette-tickets.test.mjs |
| RG-COM-05 | O | Couvert | TF-14 ; « T8 Résoudre : constat, solution publiée en commentaire public (RG-COM-05, TF-14) » | recette/tf.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-TYP-01 | O | Couvert | « formulaireDeclaration : catégories actives groupées par type (Incidents, Demandes), avec leur description » | test/maquette-nouveau-ticket.test.mjs |
| RG-TYP-02 | O | Couvert | « T1 Déclarer : Nouveau, priorité calculée, équipe par défaut… » ; catégories par type | test/domaine-cycle-de-vie.test.mjs ; test/maquette-nouveau-ticket.test.mjs |
| RG-TYP-03 | O | Couvert | Colonne Type de la liste (TF-07, capture) ; « 8.6 : respect par priorité et volumes sur le même jeu » (volumes par type) | recette/tf.mjs ; test/maquette-rapports.test.mjs |
| RG-TYP-04 | C | Couvert | « A2 : requalifier sur une catégorie devenue inactive… » | test/domaine-cycle-de-vie.test.mjs |
| RG-PRI-01 | O | Couvert | « vue PG-04 : … textes exacts des deux questions » | test/maquette-nouveau-ticket.test.mjs |
| RG-PRI-02 | O | Couvert | « vue PG-04 : … textes exacts des deux questions » | test/maquette-nouveau-ticket.test.mjs |
| RG-PRI-03 | O | Couvert | « impact …, urgence … -> … » (neuf cas) ; « B3 : les neuf combinaisons donnent la priorité de la matrice » | test/domaine-priorite.test.mjs ; test/maquette-nouveau-ticket.test.mjs |
| RG-PRI-04 | O | Couvert | TF-33 ; aucun champ de priorité dans PG-04 : « vue PG-04 : POST, champs dans l'ordre… » | recette/tf.mjs ; test/maquette-nouveau-ticket.test.mjs |
| RG-PRI-05 | C | Couvert | « requalification : au moins une valeur modifiée (RG-PRI-05) » | test/domaine-validation.test.mjs |
| RG-PRI-06 | C | Couvert | TF-33 ; « appliquerPolitique fige les délais et recalcule depuis la création, suspensions conservées (RG-PRI-06) » | recette/tf.mjs ; test/domaine-sla.test.mjs |
| RG-PRI-07 | C | Couvert | « Requalifier : priorité et échéances recalculées depuis la création (RG-PRI-05 à 07, TF-33) » | test/domaine-cycle-de-vie.test.mjs |
| RG-AFF-01 | O | Couvert | TF-05 | recette/tf.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-AFF-02 | O | Couvert | « affecter : un technicien d'une autre équipe transfère le ticket (RG-AFF-02) » | test/maquette-action-ticket.test.mjs |
| RG-AFF-03 | O | Couvert | TF-08 ; « En attente : réaffectation refusée tant que le ticket n'est pas repris » | recette/tf.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-AFF-04 | O | Couvert | TF-10 | recette/tf.mjs ; test/maquette-liste-tickets.test.mjs |
| RG-AFF-05 | O | Couvert | TF-34 (aucun technicien après transfert) ; « T2 Affecter : technicien renseigné, ligne AFFECTATION (TF-08) » | recette/tf.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-AFF-06 | O | Couvert | TF-22, SD-6 | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-supervision.test.mjs |
| RG-AFF-07 | O | Couvert | TF-25 ; « TF-25, fin : désactiver un technicien qui a des tickets actifs -> refus avec leur nombre (RG-AFF-07) » | recette/tf.mjs ; test/maquette-administration.test.mjs |
| RG-AFF-08 | O | Couvert | TF-07 ; « tri : RG-AFF-08 pour file-equipe et mes-tickets… » | recette/tf.mjs ; test/maquette-liste-tickets.test.mjs |
| RG-AFF-09 | O | Couvert | « technicien demandeur de son propre ticket : ni attribution, ni affectation (RG-AFF-09) » | test/domaine-cycle-de-vie.test.mjs |
| RG-STA-01 | O | Couvert | TF-19 ; « TRANSITIONS : les quinze du 4.5… » ; « pour chaque statut, les transitions qui n'en partent pas sont refusées » | recette/tf.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-STA-02 | O | Couvert | TF-20 ; « acteur non autorisé : rôle (ROLE_NON_AUTORISE) puis lien (LIEN_ABSENT) » | recette/tf.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-STA-03 | O | Couvert | TF-16 ; « statuts finals : aucune action ni aucun commentaire (RG-STA-03, TF-16) » | recette/tf.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-STA-04 | O | Couvert | « chaque action de transition part exactement des statuts de ses transitions » ; aucun champ de statut dans les formulaires (PG-04, PG-06) | test/domaine-cycle-de-vie.test.mjs |
| RG-STA-05 | O | Couvert | TF-12 ; « Mettre en attente sans message : refus (RG-STA-05, TF-12) » | recette/tf.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-STA-06 | O | Couvert | ERG-06 ; « RG-STA-06 : actions affichées exactement égales à evaluerActions, pour chaque statut et chaque rôle » | recette/transverses.mjs ; test/maquette-fiche-ticket.test.mjs |
| RG-INT-01 | O | Couvert | « intervention : bornes de durée, de début et de compte rendu (RG-INT-01, RG-INT-03) » | test/maquette-fiche-ticket.test.mjs |
| RG-INT-02 | O | Couvert | « intervention : technicien affecté et ticket En cours seulement… (RG-INT-02) » | test/maquette-fiche-ticket.test.mjs |
| RG-INT-03 | O | Couvert | « intervention : début entre la création et maintenant, bornes comprises (RG-INT-03) » | test/domaine-validation.test.mjs |
| RG-INT-04 | O | Couvert partiel | Aucune fonction ne modifie ni ne supprime une intervention (inspection de maquette/services/tickets.js) ; « En cours : intervention enregistrée sans versionAttendue, version inchangée » | test/domaine-cycle-de-vie.test.mjs |
| RG-INT-05 | O | Couvert | TF-13 ; « Résoudre : intervention exigée, motif si hors délai, solution de 20 caractères (RG-INT-05…) » | recette/tf.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-INT-06 | O | Couvert | TF-14 ; « TF-14 (début) : une intervention de 30 minutes -> « Temps passé : 30 min » » | recette/tf.mjs ; test/maquette-fiche-ticket.test.mjs |
| RG-INT-07 | O | Couvert | « Q12 — le demandeur ne lit aucune note interne ; ni interventions ni historique (RG-COM-02, RG-INT-07, TF-15) » | test/maquette-tickets.test.mjs |
| RG-ESC-01 | C | Couvert | TF-34 ; « Transférer : équipe cible active et différente, motif (T13, RG-ESC-01) » | recette/tf.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-ESC-02 | C | Couvert | TF-35 | recette/tf.mjs ; test/maquette-action-ticket.test.mjs |
| RG-ESC-03 | C | Couvert partiel | TF-36 (deuxième réouverture) ; escalade au dépassement d'une échéance : moteur de surveillance, hors maquette | recette/tf.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-ESC-04 | C | Couvert | « escalade : jamais deux fois tant qu'elle n'est pas levée ; levée par la clôture et l'annulation (RG-ESC-04 à 06) » | test/domaine-cycle-de-vie.test.mjs |
| RG-ESC-05 | C | Couvert | TF-35 | recette/tf.mjs ; test/maquette-action-ticket.test.mjs |
| RG-ESC-06 | C | Couvert | « escalade : jamais deux fois tant qu'elle n'est pas levée ; levée par la clôture et l'annulation (RG-ESC-04 à 06) » | test/domaine-cycle-de-vie.test.mjs |
| RG-ESC-07 | C | Couvert | « Q09 : escaladés du plus ancien au plus récent (RG-ESC-07) » | test/maquette-supervision.test.mjs |
| RG-SLA-01 | O | Couvert | « politiques de départ du 4.8, figées, cohérentes » | test/domaine-sla.test.mjs |
| RG-SLA-02 | O | Couvert | TF-23 ; « TF-23 et RG-SLA-02 : Haute à 600 min… » | recette/tf.mjs ; test/maquette-administration.test.mjs |
| RG-SLA-03 | O | Couvert | TF-05 ; « échéances et date d'alerte de chaque priorité (RG-SLA-03 à 05) » | recette/tf.mjs ; test/domaine-sla.test.mjs |
| RG-SLA-04 | O | Couvert | TF-05, TF-11 ; « exemple chiffré du 4.8, de bout en bout, affichage compris » | recette/tf.mjs ; test/domaine-sla.test.mjs |
| RG-SLA-05 | O | Couvert | « échéances et date d'alerte de chaque priorité » ; « décalage d'alerte en minutes entières… » | test/domaine-sla.test.mjs |
| RG-SLA-06 | O | Couvert | « une suspension : cumul, échéance et alerte reculées de la même durée » ; « réouverture après résolution… » | test/domaine-sla.test.mjs |
| RG-SLA-07 | O | Couvert | TF-11, SD-2 ; « deux suspensions successives… » | recette/tf.mjs ; recette/scenarios.mjs ; test/domaine-sla.test.mjs |
| RG-SLA-08 | O | Couvert | Temps calendaire continu, calcul isolé dans domaine/sla.js ; « exemple chiffré du 4.8, de bout en bout » | test/domaine-sla.test.mjs |
| RG-SLA-09 | O | Couvert | TF-24 ; les quatre tests « RG-SLA-09 : … » | recette/tf.mjs ; test/domaine-sla.test.mjs |
| RG-SLA-10 | O | Couvert | « arrondi à la minute inférieure (RG-SLA-10) : 59 s -> 0, 119 s -> 1 » | test/domaine-sla.test.mjs |
| RG-ECH-01 | O | Couvert | « horloge avancée de 3 h : au moins un ticket change d'état SLA, recalculé à la lecture (RG-ECH-01) » | test/maquette-tickets.test.mjs |
| RG-ECH-02 | O | Couvert | « Résolution, cas 1 à 7, dans l'ordre du tableau » ; « Résolution : instant égal à l'échéance… » | test/domaine-sla.test.mjs |
| RG-ECH-03 | O | Couvert | « Prise en charge, cas 1 à 5, dans l'ordre du tableau » ; « Prise en charge : instant égal à l'échéance… » | test/domaine-sla.test.mjs |
| RG-ECH-04 | O | Couvert | ERG-07 ; « objet de vue d'une ligne : … temps restant (RG-ECH-04) » | recette/transverses.mjs ; test/maquette-tickets.test.mjs |
| RG-ECH-05 | O | Couvert | TF-21 ; « files : tickets actifs non suspendus seulement (RG-ECH-05) » | recette/tf.mjs ; test/maquette-supervision.test.mjs |
| RG-ECH-06 | O | Couvert | « Q06, Q07, Q08 : les files du jeu contiennent les tickets prévus au 10.2, triées par échéance (TF-21, RG-ECH-06) » | test/maquette-supervision.test.mjs |
| RG-VIO-01 | O | Couvert | TF-09 ; « constat de prise en charge avant, à l'échéance exacte, après (RG-VIO-01) » | recette/tf.mjs ; test/domaine-sla.test.mjs |
| RG-VIO-02 | O | Couvert | TF-14 ; « constat de résolution avant, à l'échéance exacte, après (RG-VIO-02) » | recette/tf.mjs ; test/domaine-sla.test.mjs |
| RG-VIO-03 | C | Couvert | « résoudre : motif de dépassement exigé seulement après l'échéance (RG-VIO-03) » | test/maquette-action-ticket.test.mjs |
| RG-VIO-04 | O | Couvert | « constat de prise en charge unique : un second appel ne change rien » ; « A4 : la ligne RESOLUTION garde le motif de dépassement… » | test/domaine-sla.test.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-VIO-05 | O | Couvert | « 8.6 : tickets annulés exclus de tous les taux et moyennes, même pris en charge ou résolus » | test/maquette-rapports.test.mjs |
| RG-VIO-06 | O | Couvert | « Résolution, cas 1 à 7, dans l'ordre du tableau » (Dépassé sur un ticket actif) ; TF-21 (file des dépassés) | test/domaine-sla.test.mjs ; recette/tf.mjs |
| RG-CLO-01 | O | Couvert | ERG-06 ; « « Demandeur » est une relation : un technicien ou un administrateur valide sa propre demande » | recette/transverses.mjs ; test/domaine-permissions.test.mjs |
| RG-CLO-02 | O | Couvert | « Résolu : contester après le délai de validation -> CONDITION_NON_REMPLIE » ; « Q17 : un ticket résolu dont la validation est échue, avec sa limite » | test/domaine-cycle-de-vie.test.mjs ; test/maquette-supervision.test.mjs |
| RG-CLO-03 | O | Couvert | TF-16, SD-1 | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-action-ticket.test.mjs |
| RG-CLO-04 | O | Couvert | TF-17 ; « contester : refusé après le délai de validation (403 à l'affichage) » | recette/tf.mjs ; test/maquette-action-ticket.test.mjs |
| RG-CLO-05 | O | Couvert | « réouverture après résolution : durée depuis la résolution ajoutée, résolution réinitialisée (RG-CLO-05) » | test/domaine-sla.test.mjs |
| RG-CLO-06 | C | Couvert | TF-36 | recette/tf.mjs ; test/maquette-action-ticket.test.mjs |
| RG-CLO-07 | O | Couvert | TF-18 (clôture d'office par le responsable) ; clôture automatique par le moteur : EF-CLO-04, hors maquette | recette/tf.mjs ; test/maquette-action-ticket.test.mjs |
| RG-CLO-08 | O | Couvert | TF-16 (aucune action sur un ticket Clos) ; « statuts finals : aucune action ni aucun commentaire » | recette/tf.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-CLO-09 | C | Couvert | « annulation : motif du cahier ; précision facultative sans limite (RG-CLO-09) » ; « Résolu : un ticket Résolu ne s'annule pas (RG-CLO-09) » | test/domaine-validation.test.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-TRA-01 | O | Couvert | TF-08, TF-35 ; « une action ajoute exactement ses lignes d'historique, en une seule écriture » | recette/tf.mjs ; test/maquette-tickets.test.mjs |
| RG-TRA-02 | O | Couvert | « historique : ligne complète, codes de ActionHistorique et de StatutTicket (RG-TRA-01, 02) » | test/domaine-cycle-de-vie.test.mjs |
| RG-TRA-03 | O | Couvert partiel | Dans la maquette, l'historique ne reçoit que des ajouts (inspection de maquette/services) ; droit du compte de base : hors maquette | — |
| RG-TRA-04 | O | Couvert partiel | Désactivation au lieu de suppression : TF-25, « désactivation puis activation… » ; aucune suppression (inspection) | recette/tf.mjs ; test/maquette-administration.test.mjs |
| RG-TRA-05 | O | Couvert | « datetime-local : instant UTC <-> heure de Tunis, à la minute… » ; « contexte : instant courant exigé, en UTC » | test/maquette-fiche-ticket.test.mjs ; test/domaine-cycle-de-vie.test.mjs |
| RG-TRA-06 | O | Couvert | « Q02, Q14 — fiche complète, historique du plus récent au plus ancien… » | test/maquette-tickets.test.mjs |
| RG-REF-01 | O | Couvert | « Q01 — compte par adresse électronique, sans distinction de casse » ; « RG-REF-01 : adresse unique sans distinction de casse » | test/maquette-comptes.test.mjs ; test/maquette-administration.test.mjs |
| RG-REF-02 | O | Couvert partiel | « mot de passe : au moins 8 caractères, une lettre et un chiffre (RG-REF-02) » ; empreinte BCrypt : hors maquette (TF-26) | test/domaine-validation.test.mjs |
| RG-REF-03 | O | Couvert | « création : chaque champ contrôlé (PG-09, RG-REF-02, RG-REF-03), rien n'est écrit » | test/maquette-administration.test.mjs |
| RG-REF-04 | O | Couvert | TF-02 ; « désactivation puis activation ; compte inactif : ni connexion (même message) ni affectation » | recette/tf.mjs ; test/maquette-administration.test.mjs |
| RG-REF-05 | O | Couvert | « RG-REF-05 : type figé dès qu'un ticket utilise la catégorie ; désactivée, absente de la déclaration » | test/maquette-administration.test.mjs |
| RG-REF-06 | C | Couvert | « RG-REF-06 : désactivation refusée avec ce qui bloque, en toutes lettres ; acceptée sinon » | test/maquette-administration.test.mjs |
| RG-REF-07 | O | Couvert | « RG-REF-07 : exactement une politique par priorité » | test/domaine-sla.test.mjs |
| RG-REF-08 | O | Couvert | « RG-REF-08 : le dernier administrateur actif ne se désactive pas et garde son rôle » | test/maquette-administration.test.mjs |

## Exigences non fonctionnelles (ENF-ERG, ENF-ACC, ENF-RSP, ENF-SEC visibles du client)

| Exigence | Priorité | Statut | Preuve | Fichier |
|---|---|---|---|---|
| ENF-ERG-01 | O | Couvert | Table des trois clics (15 actions de SD-1 à SD-3, 3 clics au plus) | recette/transverses.mjs |
| ENF-ERG-02 | O | Couvert | npm run audit (colonnes de la liste à chaque largeur) ; « objet de vue d'une ligne… » | outils-maquette/audit-navigateur.mjs ; test/maquette-tickets.test.mjs |
| ENF-ERG-03 | O | Couvert | TF-04, TF-29, ROB-4 ; « B5 : un message par champ fautif, textes exacts » | recette/tf.mjs ; recette/transverses.mjs ; test/maquette-nouveau-ticket.test.mjs |
| ENF-ERG-04 | O | Couvert | TF-08, SD-1 (message après redirection) ; « messages de confirmation du prompt (B4) » | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-action-ticket.test.mjs |
| ENF-ERG-05 | O | Couvert | TF-01 (menu du rôle) ; inclusions des fragments communs ; menu par rôle | recette/tf.mjs ; test/inclusions.test.mjs ; test/gabarit.test.mjs |
| ENF-ERG-06 | O | Couvert | ERG-06 (un ticket, quatre profils) ; « RG-STA-06 : actions affichées exactement égales à evaluerActions… » | recette/transverses.mjs ; test/maquette-fiche-ticket.test.mjs |
| ENF-ERG-07 | O | Couvert | ERG-07 (Chrome en America/New_York et Asia/Tokyo) ; « formaterDateHeure et formaterDuree : mêmes résultats avec TZ=… » | recette/transverses.mjs ; test/format.test.mjs |
| ENF-ACC-01 | O | Couvert | npm run audit (libellés) ; accessibilite.test.mjs | outils-maquette/audit-navigateur.mjs ; test/accessibilite.test.mjs |
| ENF-ACC-02 | O | Couvert | npm run audit (pastilles en texte) | outils-maquette/audit-navigateur.mjs |
| ENF-ACC-03 | C | Couvert | npm run audit (ordre du focus, focus visible, nouveau ticket au clavier, dialogues) | outils-maquette/audit-navigateur.mjs ; test/accessibilite.test.mjs |
| ENF-ACC-04 | C | Couvert | npm run audit (contraste) ; contraste.test.mjs | outils-maquette/audit-navigateur.mjs ; test/contraste.test.mjs |
| ENF-ACC-05 | O | Couvert | npm run audit (lang, titres, repères, tableaux) | outils-maquette/audit-navigateur.mjs |
| ENF-RSP-01 | O | Couvert | npm run audit (360 à 1 920 px, aucun défilement horizontal) | outils-maquette/audit-navigateur.mjs |
| ENF-RSP-02 | O | Couvert | npm run audit (colonnes de la liste sous 768 px) | outils-maquette/audit-navigateur.mjs |
| ENF-RSP-03 | C | Couvert | npm run audit (cibles de 44 px à 360 px tactile) | outils-maquette/audit-navigateur.mjs |
| ENF-RSP-04 | O | Couvert | npm run verifier et npm run audit (aucune ressource externe) ; jetons.test.mjs | outils-maquette/verifier-routes.mjs ; test/jetons.test.mjs |
| ENF-SEC-02 | O | Simulé | Table d'accès (21 adresses × 5 profils) ; « table d'accès du 7.3… » ; la garde maquette/garde.js ne protège rien réellement : protection par AuthentificationFilter | recette/transverses.mjs ; test/garde.test.mjs |
| ENF-SEC-03 | O | Couvert | TF-06, TF-19, TF-20, SD-4 ; « voitTicket (RG-TIC-07) : les siens ; technicien, les siens et son équipe ; responsable, tous » | recette/tf.mjs ; recette/scenarios.mjs ; test/domaine-permissions.test.mjs |
| ENF-SEC-04 | O | Couvert partiel | TF-28 (partie maquette) ; requêtes JPQL paramétrées : hors maquette | recette/tf.mjs |
| ENF-SEC-05 | O | Couvert | TF-27, SD-4 ; « échappement : ni innerHTML, ni outerHTML, ni insertAdjacentHTML, ni document.write… » | recette/tf.mjs ; recette/scenarios.mjs ; test/gabarit.test.mjs |
| ENF-SEC-06 | O | Couvert partiel | TF-30, ROB-3 ; « expiration à 30 minutes exactement » ; renouvellement de l'identifiant et cookie HttpOnly : hors maquette | recette/tf.mjs ; recette/transverses.mjs ; test/session.test.mjs |
| ENF-SEC-07 | O | Couvert | TF-02 ; « connexion refusée : mot de passe faux, compte inconnu, compte inactif -> même refus » | recette/tf.mjs ; test/maquette-comptes.test.mjs |
| ENF-SEC-08 | C | Hors maquette | Jeton anti-CSRF et CsrfFilter : serveur (7.3) | — |
| ENF-SEC-09 | O | Couvert | npm run audit (page 500 provoquée, aucun détail technique) ; « erreur non rattrapée : journalisée, puis /erreur/500 » | outils-maquette/audit-navigateur.mjs ; test/garde.test.mjs |
| ENF-SEC-10 | C | Couvert partiel | TF-30 (page en cache gardée de nouveau au retour arrière) ; en-têtes HTTP : hors maquette | recette/tf.mjs |

## Pages (PG-01 à PG-14)

| Exigence | Priorité | Statut | Preuve | Fichier |
|---|---|---|---|---|
| PG-01 | O | Couvert | TF-01, TF-02 ; table d'accès (déjà connecté : accueil) | recette/tf.mjs ; recette/transverses.mjs |
| PG-02 | O | Couvert | TF-01 ; « égalité : pour les 10 comptes… » | recette/tf.mjs ; test/maquette-accueil.test.mjs |
| PG-03 | O | Couvert | TF-07, TF-28 | recette/tf.mjs ; test/maquette-liste-tickets.test.mjs |
| PG-04 | O | Couvert | TF-04, TF-05, TF-27 | recette/tf.mjs ; test/maquette-nouveau-ticket.test.mjs |
| PG-05 | O | Couvert | TF-14, TF-15, ERG-06 | recette/tf.mjs ; recette/transverses.mjs ; test/maquette-fiche-ticket.test.mjs |
| PG-06 | O | Couvert | TF-08 à TF-20, TF-33 à TF-36 | recette/tf.mjs ; test/maquette-action-ticket.test.mjs |
| PG-07 | O | Couvert | TF-21, TF-22, SD-2 | recette/tf.mjs ; test/maquette-supervision-page.test.mjs |
| PG-08 | C | Couvert | TF-31, SD-6 (application B simulée) | recette/tf.mjs ; recette/scenarios.mjs ; test/maquette-rapports.test.mjs |
| PG-09 | O | Couvert | TF-25, TF-02 | recette/tf.mjs ; test/maquette-administration.test.mjs |
| PG-10 | C | Couvert | « équipes : création, modification… » | test/maquette-administration.test.mjs |
| PG-11 | C | Couvert | « catégories : VALIDATION et DOUBLON du 8.3… » ; « Q15 : nombre de tickets de chaque catégorie… » | test/maquette-administration.test.mjs |
| PG-12 | O | Couvert | TF-23, TF-24, SD-2 ; responsable : page 403, lecture des politiques sur PG-07 (DF-44) | recette/tf.mjs ; test/maquette-administration.test.mjs |
| PG-13 | C | Couvert | « PG-13 : fiche en lecture… » ; « changerMotDePasse : … » | test/maquette-profil-activite.test.mjs |
| PG-14 | O | Couvert | Table d'accès (/erreur/403, 404, 500) ; TF-03, TF-06 ; npm run audit (page 500) | recette/transverses.mjs ; recette/tf.mjs ; outils-maquette/audit-navigateur.mjs |
