# HelpDesk SLA — extrait du cahier des charges : architecture et requêtes (7.2 à 7.6)

Usage : ce fichier complète docs/cahier-extrait-frontend.md et fait foi pour les couches, les servlets, les filtres, le cycle d'une requête, les transactions et les requêtes Q01 à Q17. Ne pas le modifier. En cas de doute ou de contradiction, s'arrêter et poser la question à l'architecte du projet.

## 7.2 Application A : couches et paquets

L'application A sépare trois couches dans des paquets distincts, sous la racine `tn.esen.helpdesk` (E4).

| Couche | Paquets | Composants | Responsabilité | Interdit |
|---|---|---|---|---|
| Présentation web | `web.servlet`, `web.filtre`, `web.ecoute`, `web.vue` ; pages sous `/WEB-INF/vues` | Servlets, filtres, écouteur de démarrage, objets de formulaire et de vue, JSP | Lire la requête, appeler un service, choisir la vue ou la redirection | Règle de gestion, accès à la base |
| Présentation API | `api.ressource`, `api.dto`, `api.erreur` | Ressources JAX-RS, objets de transfert, traducteurs d'exceptions | Exposer les services en JSON avec les bons codes HTTP | Règle de gestion, accès à la base |
| Métier | `service`, `service.regle` | Services, calculateurs de priorité et d'échéances, machine à états, exceptions métier | Appliquer les règles, délimiter les transactions | Dépendance vers les servlets ou la requête HTTP |
| Données | `dao`, `domaine` | DAO JPA, entités, énumérations | Lire et écrire par JPA et JPQL | Règle de gestion, ouverture de transaction |
| Transverse | `util` | Fabrique JPA, exécuteur de transaction, hachage, configuration | Services techniques communs | Règle de gestion |

## 7.3 Application A : composants web

Douze servlets contrôleurs sont prévues, dont dix pour le périmètre obligatoire ; l'énoncé en exige trois (E5).

| Servlet | Adresses | En GET | En POST |
|---|---|---|---|
| ConnexionServlet | /connexion, /deconnexion | Formulaire de connexion | Authentifie ; déconnecte |
| AccueilServlet | /app/accueil | Tableau de bord du rôle | Sans objet |
| TicketListeServlet | /app/tickets | Liste filtrée et paginée | Sans objet |
| TicketCreationServlet | /app/tickets/nouveau | Formulaire de déclaration | Crée le ticket |
| TicketDetailServlet | /app/tickets/detail | Fiche du ticket | Sans objet |
| TicketActionServlet | /app/tickets/action | Formulaire de l'action demandée | Exécute la transition |
| EchangeServlet | /app/tickets/commentaires, /app/tickets/interventions | Sans objet | Ajoute un commentaire ou une intervention |
| SupervisionServlet | /app/supervision | Files et charge | Sans objet |
| AdminUtilisateurServlet | /app/admin/utilisateurs | Liste et formulaire | Crée, modifie, active, désactive |
| AdminReferentielServlet | /app/admin/equipes, /app/admin/categories, /app/admin/politiques-sla | Listes et formulaires | Enregistre |
| RapportServlet (complémentaire) | /app/rapports | Indicateurs lus dans l'application B | Sans objet |
| ProfilServlet (complémentaire) | /app/profil | Formulaire | Change le mot de passe |

Quatre filtres s'exécutent dans l'ordre suivant.

| Ordre | Filtre | Portée | Rôle |
|---|---|---|---|
| 1 | EncodageFilter | Toutes les adresses | Fixe l'encodage UTF-8 des requêtes et des réponses |
| 2 | AuthentificationFilter | /app/* | Exige une session, contrôle le rôle selon l'adresse, interdit la mise en cache, redirige vers la connexion ou renvoie la page d'accès refusé |
| 3 | CsrfFilter (complémentaire) | /app/* en POST | Vérifie le jeton du formulaire |
| 4 | ApiAuthentificationFilter | /api/* | Authentifie par HTTP Basic ou par session, contrôle le rôle, répond 401 ou 403 en JSON |

| Préfixe d'adresse | Rôles admis |
|---|---|
| /connexion, /ressources/* | Public |
| /app/admin/* | Administrateur |
| /app/supervision, /app/rapports | Responsable |
| Autres adresses sous /app/ | Tout rôle authentifié ; le service contrôle ensuite le lien avec le ticket |
| /api/* | Selon la ressource et la méthode (8.2) |

L'écouteur `DemarrageListener` crée la fabrique JPA au démarrage de l'application et la ferme à l'arrêt. Il lance et arrête aussi le moteur de surveillance, s'il est réalisé.

Les pages JSP respectent quatre règles (E6).

- Elles sont placées sous `/WEB-INF/vues` et ne sont atteintes que par une servlet.
- Elles ne contiennent aucune scriptlet : uniquement le langage d'expression et les balises JSTL, dont c:forEach, c:choose, c:if et c:out.
- Elles incluent un en-tête et un pied communs.
- Elles affichent des objets de vue déjà formatés : les dates et les durées sont préparées côté Java, car les balises de formatage JSTL ne traitent pas les types java.time.

## 7.4 Cycle d'une requête

1. EncodageFilter fixe l'encodage.
2. AuthentificationFilter vérifie la session et le rôle.
3. La servlet lit les paramètres dans un objet de formulaire et contrôle leur format.
4. La servlet appelle un service en lui passant l'identité de l'utilisateur connecté.
5. Le service ouvre un gestionnaire d'entités et une transaction, vérifie les règles, appelle les DAO, écrit l'historique et valide. En cas d'erreur, il annule la transaction et lève une exception métier.
6. Le service ferme le gestionnaire d'entités et renvoie des objets de vue complets.
7. En lecture, la servlet place ces objets dans la requête et transmet à la page JSP (forward).
8. Après un POST réussi, la servlet redirige vers une page en GET (redirect) ; le message de confirmation transite par la session et ne s'affiche qu'une fois.
9. Après un POST refusé, la servlet réaffiche le formulaire avec la saisie et les messages.

## 7.5 Persistance et transactions

| Sujet | Décision |
|---|---|
| Unité de persistance | Une seule, déclarée dans persistence.xml, en transactions locales, avec Hibernate |
| Fabrique | Une seule EntityManagerFactory pour l'application, créée par l'écouteur de démarrage (E7) |
| Gestionnaire d'entités | Un EntityManager par opération métier, ouvert et fermé par le service (E7) |
| Transactions | Délimitées dans la couche métier : début, validation, annulation sur toute exception (E8) |
| Connexions | Source de données JNDI de Tomcat et son pool intégré ; aucune bibliothèque de pool ajoutée |
| Schéma | Mode validation : Hibernate vérifie le schéma sans le modifier (D-08) |
| Chargement | Associations chargées à la demande. Les requêtes d'affichage utilisent JOIN FETCH ou des projections, car aucun gestionnaire d'entités ne reste ouvert pendant le rendu de la page |
| Concurrence | Attribut de version sur Ticket ; un conflit annule la transaction et produit le message de RG-TIC-08 |
| Requêtes | JPQL à paramètres nommés, déclarées en requêtes nommées sur les entités |

## 7.6 Catalogue des requêtes JPQL

L'application A prévoit dix-sept requêtes, dont seize paramétrées et quatorze avec jointure ; l'énoncé en exige trois, dont une jointure (E8).

| Réf. | Objet | Paramètres | Jointure | Utilisée par |
|---|---|---|---|---|
| Q01 | Compte par adresse électronique | :email | Non | Connexion |
| Q02 | Ticket par référence, avec demandeur, catégorie, équipe et technicien | :reference | JOIN FETCH | Fiche du ticket |
| Q03 | Tickets d'un demandeur, filtrés par statut et priorité | :demandeur, :statuts, :priorites | JOIN FETCH catégorie | Mes demandes |
| Q04 | File d'une équipe : tickets Nouveau triés par échéance de prise en charge | :equipe | JOIN FETCH demandeur | File d'équipe |
| Q05 | Tickets affectés à un technicien, triés par échéance de résolution | :technicien, :statuts | JOIN FETCH demandeur | Mes tickets |
| Q06 | Tickets à risque | :maintenant, :statuts | LEFT JOIN FETCH technicien | Supervision |
| Q07 | Tickets dépassés | :maintenant, :statuts | LEFT JOIN FETCH technicien | Supervision |
| Q08 | Tickets en retard de prise en charge | :maintenant | JOIN FETCH équipe | Supervision |
| Q09 | Tickets escaladés, du plus ancien au plus récent | Aucun | JOIN FETCH équipe | Supervision |
| Q10 | Nombre de tickets actifs par statut et par priorité | :statuts | Non, regroupement | Supervision, accueil |
| Q11 | Charge par technicien | :statuts | JOIN technicien, regroupement | Supervision, affectation |
| Q12 | Commentaires d'un ticket avec leur auteur, selon la visibilité | :ticket, :avecInternes | JOIN FETCH auteur | Fiche du ticket |
| Q13 | Interventions d'un ticket avec leur technicien | :ticket | JOIN FETCH technicien | Fiche du ticket |
| Q14 | Historique d'un ticket avec son auteur | :ticket | LEFT JOIN FETCH auteur | Fiche du ticket |
| Q15 | Nombre de tickets d'une catégorie | :categorie | Non | Suppression d'une catégorie |
| Q16 | Recherche par référence ou mot du titre | :motif | JOIN FETCH catégorie | Liste des tickets |
| Q17 | Tickets résolus dont le délai de validation est échu | :limite | JOIN FETCH demandeur | Supervision, moteur de surveillance |
