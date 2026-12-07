# HelpDesk SLA — extrait du cahier des charges pour la maquette frontend

Extrait fidèle du cahier des charges HelpDesk SLA v1.0 du 7 décembre 2026 (référence du projet), limité à ce dont la maquette frontend a besoin : rôles et permissions, exigences fonctionnelles, règles de gestion, modèle de données, exigences d'ergonomie, d'accessibilité et de responsive, contrat du service de reporting, pages, jeu de démonstration et tests.

Règle d'usage : ce fichier fait foi pour les identifiants (EF, RG, PG, T1 à T15), les valeurs et le vocabulaire. Ne pas le modifier. En cas de doute ou de contradiction, s'arrêter et poser la question à l'architecte du projet.

Les renvois à des chapitres absents de cet extrait (parties I, VII, VIII hors 8.5 et 8.6, XI, XII) concernent la phase serveur ou la gestion de projet.

## 2.2 Acteurs du système

| Acteur | Nature | Rôle applicatif | Interaction |
|---|---|---|---|
| Demandeur | Humain, principal | DEMANDEUR | Déclare, suit, valide ou conteste ses tickets |
| Technicien | Humain, principal | TECHNICIEN | Prend en charge, intervient, résout, escalade |
| Responsable du support | Humain, principal | RESPONSABLE | Affecte, supervise, arbitre, clôture d'office |
| Administrateur | Humain, secondaire | ADMINISTRATEUR | Gère comptes, équipes, catégories et politiques SLA |
| Client REST | Système externe | Compte authentifié | Appelle l'API de l'application A (Postman, curl, outil tiers) |
| Application B | Système | Compte de base en lecture seule | Lit la base et expose les indicateurs |
| Moteur de surveillance | Système interne, complémentaire | Aucun compte | Déclenche les escalades et les clôtures automatiques |

Tout compte, quel que soit son rôle, peut déclarer un ticket pour lui-même : chaque utilisateur est d'abord un collaborateur.

## 2.4 Responsabilités et permissions

Chaque rôle n'accède qu'à ce que sa responsabilité exige. Le responsable supervise sans traiter ; l'administrateur paramètre sans intervenir sur les tickets.

| Fonction | Demandeur | Technicien | Responsable | Administrateur |
|---|---|---|---|---|
| Se connecter, se déconnecter, changer son mot de passe | Oui | Oui | Oui | Oui |
| Déclarer un ticket | Oui | Oui | Oui | Oui |
| Consulter des tickets | Les siens | Les siens et ceux de son équipe | Tous | Les siens |
| Publier un commentaire public | Sur ses tickets | Sur les tickets de son équipe | Sur tous | Sur ses tickets |
| Lire et rédiger une note interne | Non | Sur les tickets de son équipe | Sur tous | Non |
| Lire les interventions et l'historique | Non | Sur les tickets de son équipe | Sur tous | Non |
| S'attribuer un ticket de la file | Non | File de son équipe | Non | Non |
| Affecter, réaffecter | Non | Non | Oui | Non |
| Prendre en charge, mettre en attente, reprendre, résoudre | Non | Tickets qui lui sont affectés | Non | Non |
| Enregistrer une intervention | Non | Tickets qui lui sont affectés | Non | Non |
| Requalifier catégorie, impact ou urgence | Non | Tickets qui lui sont affectés | Oui | Non |
| Transférer à une autre équipe | Non | Tickets qui lui sont affectés | Oui | Non |
| Escalader au responsable | Non | Tickets qui lui sont affectés | Sans objet | Non |
| Lever une escalade | Non | Non | Oui | Non |
| Confirmer ou contester une résolution | Sur ses tickets | Sur ses propres demandes | Sur ses propres demandes | Sur ses propres demandes |
| Annuler un ticket | Le sien, au statut Nouveau | Le sien, au statut Nouveau | Tout ticket actif, avec motif | Le sien, au statut Nouveau |
| Clôturer d'office un ticket résolu | Non | Non | Oui, délai de validation échu | Non |
| Consulter la supervision et les rapports SLA | Non | Non | Oui | Non |
| Gérer comptes, équipes et catégories | Non | Non | Non | Oui |
| Modifier les politiques SLA | Non | Non | Lecture seule | Oui |
| Lire les catégories par l'API REST | Oui | Oui | Oui | Oui |
| Modifier les catégories par l'API REST | Non | Non | Non | Oui |

Trois principes encadrent cette matrice.

- **Moindre privilège.** Ce qui n'est pas accordé est refusé.
- **Contrôle à deux niveaux.** Le filtre vérifie le rôle pour l'adresse demandée ; le service vérifie le lien entre l'utilisateur et le ticket.
- **Séparation des tâches.** Celui qui traite un ticket n'en valide pas la résolution : un technicien n'est jamais affecté à sa propre demande (RG-AFF-09).

## 3.2 Exigences fonctionnelles

Le système porte 71 exigences fonctionnelles : 46 obligatoires, 21 complémentaires et 4 facultatives. La dernière colonne renvoie aux règles de gestion (partie IV) ou aux chapitres qui précisent l'exigence.

### AUT — Authentification et accès

| N° | Exigence | Acteur | Priorité | Règles et renvois |
|---|---|---|---|---|
| EF-AUT-01 | Le système doit authentifier l'utilisateur par adresse électronique et mot de passe, et refuser un compte inactif avec le même message qu'un mot de passe erroné. | Tous | O | RG-REF-01, ENF-SEC-01, ENF-SEC-07 |
| EF-AUT-02 | Le système doit permettre la déconnexion et détruire la session. | Tous | O | ENF-SEC-06 |
| EF-AUT-03 | Le système doit refuser toute page ou action non autorisée pour le rôle connecté et afficher la page d'accès refusé. | Tous | O | Matrice 2.4, ENF-SEC-02 |
| EF-AUT-04 | Le système doit fermer la session après 30 minutes d'inactivité et renvoyer vers la connexion. | Tous | O | ENF-SEC-06 |
| EF-AUT-05 | L'utilisateur doit pouvoir changer son mot de passe en fournissant l'actuel. | Tous | C | RG-REF-02 |
| EF-AUT-06 | Le système doit bloquer un compte 15 minutes après cinq échecs de connexion consécutifs. | Tous | F | — |

### TIC — Déclaration et consultation

| N° | Exigence | Acteur | Priorité | Règles et renvois |
|---|---|---|---|---|
| EF-TIC-01 | L'utilisateur doit pouvoir déclarer un ticket en saisissant un titre, une description, une catégorie, le périmètre touché et le niveau de blocage. | Tout compte | O | RG-TIC-01, RG-TIC-02 |
| EF-TIC-02 | À l'enregistrement, le système doit attribuer la référence, la priorité, l'équipe et les deux échéances, puis afficher la référence au demandeur. | Système | O | RG-TIC-03, RG-TIC-04 |
| EF-TIC-03 | Le système doit lister les tickets visibles par l'utilisateur, par pages de 20, avec référence, titre, priorité, statut, état SLA et échéance. | Tous | O | RG-TIC-07, RG-AFF-08 |
| EF-TIC-04 | L'utilisateur doit pouvoir filtrer la liste par statut et par priorité. | Tous | O | — |
| EF-TIC-05 | L'utilisateur doit pouvoir rechercher par référence ou mot du titre, et filtrer par catégorie, équipe, technicien et état SLA. | Tous | C | — |
| EF-TIC-06 | Le système doit afficher la fiche d'un ticket : données, engagements et état SLA, échanges, interventions, historique, et les seules actions permises à l'utilisateur. | Tous | O | RG-TIC-07, RG-COM-02, RG-INT-07 |
| EF-TIC-07 | Un technicien ou un responsable doit pouvoir déclarer un ticket au nom d'un collaborateur. | Technicien, responsable | C | RG-TIC-01 |
| EF-TIC-08 | L'utilisateur doit pouvoir joindre un fichier à un ticket. | Tous | F | — |

### QUA — Qualification et priorisation

| N° | Exigence | Acteur | Priorité | Règles et renvois |
|---|---|---|---|---|
| EF-QUA-01 | Le système doit calculer la priorité à partir de l'impact et de l'urgence selon la matrice. | Système | O | RG-PRI-03, RG-PRI-04 |
| EF-QUA-02 | Le système doit déduire le type du ticket, incident ou demande, de sa catégorie. | Système | O | RG-TYP-02 |
| EF-QUA-03 | Le formulaire doit proposer l'impact et l'urgence sous forme de phrases courantes, sans vocabulaire technique. | Demandeur | O | RG-PRI-01, RG-PRI-02 |
| EF-QUA-04 | Le technicien affecté ou le responsable doit pouvoir requalifier la catégorie, l'impact ou l'urgence en motivant ; le système recalcule priorité et échéances. | Technicien, responsable | C | RG-PRI-05 à RG-PRI-07 |

### AFF — Affectation et files

| N° | Exigence | Acteur | Priorité | Règles et renvois |
|---|---|---|---|---|
| EF-AFF-01 | Le système doit placer tout nouveau ticket dans la file de l'équipe par défaut de sa catégorie. | Système | O | RG-AFF-01 |
| EF-AFF-02 | Le technicien doit voir la file de son équipe, triée par échéance de prise en charge. | Technicien | O | RG-AFF-08 |
| EF-AFF-03 | Le technicien doit pouvoir s'attribuer un ticket de la file ; le ticket passe En cours. | Technicien | O | RG-AFF-04, RG-AFF-09 |
| EF-AFF-04 | Le responsable doit pouvoir affecter ou réaffecter un ticket à un technicien, en voyant la charge de chacun. | Responsable | O | RG-AFF-02, RG-AFF-03, RG-AFF-06 |

### TRT — Traitement

| N° | Exigence | Acteur | Priorité | Règles et renvois |
|---|---|---|---|---|
| EF-TRT-01 | Le technicien affecté doit pouvoir prendre en charge le ticket. | Technicien | O | Transition T4, RG-VIO-01 |
| EF-TRT-02 | Le technicien affecté doit pouvoir mettre le ticket en attente, avec motif et message au demandeur, puis le reprendre. | Technicien | O | RG-STA-05, RG-SLA-06 |
| EF-TRT-03 | Le système doit reprendre automatiquement un ticket en attente du demandeur dès que celui-ci répond. | Système | C | RG-COM-04 |
| EF-TRT-04 | Le technicien affecté doit pouvoir enregistrer une intervention : type, début, durée, compte rendu. | Technicien | O | RG-INT-01 à RG-INT-04 |
| EF-TRT-05 | Le technicien affecté doit pouvoir résoudre le ticket en rédigeant la solution. | Technicien | O | Transition T8, RG-INT-05, RG-VIO-02 |
| EF-TRT-06 | Le demandeur et le support doivent pouvoir échanger par commentaires publics sur le ticket. | Demandeur, technicien, responsable | O | RG-COM-01 à RG-COM-03 |
| EF-TRT-07 | Le support doit pouvoir rédiger des notes internes invisibles du demandeur. | Technicien, responsable | O | RG-COM-02 |
| EF-TRT-08 | Le demandeur doit pouvoir retirer son ticket non commencé ; le responsable doit pouvoir annuler un ticket actif avec motif. | Demandeur, responsable | C | RG-CLO-09 |

### SLA — Engagements de service

| N° | Exigence | Acteur | Priorité | Règles et renvois |
|---|---|---|---|---|
| EF-SLA-01 | Le système doit calculer l'échéance de prise en charge et l'échéance de résolution à partir de la politique de la priorité. | Système | O | RG-SLA-01 à RG-SLA-05 |
| EF-SLA-02 | Le système doit afficher, dans les listes et sur la fiche, l'état de chaque engagement, l'échéance et le temps restant ou le retard. | Tous | O | RG-ECH-01 à RG-ECH-04 |
| EF-SLA-03 | Le système doit suspendre l'horloge de résolution pendant l'attente et reculer l'échéance de la durée de la suspension. | Système | O | RG-SLA-06, RG-SLA-07 |
| EF-SLA-04 | Le système doit constater, à la prise en charge et à la résolution, si l'engagement est respecté, et conserver la durée nette. | Système | O | RG-VIO-01, RG-VIO-02 |
| EF-SLA-05 | Le système doit exiger un motif de dépassement lorsqu'un ticket est résolu hors délai. | Technicien | C | RG-VIO-03 |
| EF-SLA-06 | Le système doit pouvoir calculer les délais en heures ouvrées, du lundi au vendredi de 8 h à 17 h. | Système | C | RG-SLA-08 |
| EF-SLA-07 | Le système doit pouvoir exclure les jours fériés du calcul. | Système | F | RG-SLA-08 |

### ESC — Escalades

| N° | Exigence | Acteur | Priorité | Règles et renvois |
|---|---|---|---|---|
| EF-ESC-01 | Le technicien affecté ou le responsable doit pouvoir transférer un ticket à une autre équipe, avec motif. | Technicien, responsable | C | Transition T13, RG-ESC-01 |
| EF-ESC-02 | Le technicien affecté doit pouvoir escalader un ticket au responsable, avec motif. | Technicien | C | RG-ESC-02 |
| EF-ESC-03 | Le responsable doit voir les tickets escaladés et lever chaque escalade en consignant sa décision. | Responsable | C | RG-ESC-05, RG-ESC-07 |
| EF-ESC-04 | Le système doit escalader automatiquement un ticket à sa deuxième réouverture. | Système | C | RG-ESC-03 |
| EF-ESC-05 | Le moteur de surveillance doit escalader automatiquement les tickets dont une échéance est dépassée. | Système | C | RG-ESC-03, RG-ESC-04 |

### CLO — Clôture et réouverture

| N° | Exigence | Acteur | Priorité | Règles et renvois |
|---|---|---|---|---|
| EF-CLO-01 | Le demandeur doit pouvoir confirmer la résolution ; le ticket est clos. | Demandeur | O | Transition T9, RG-CLO-01 |
| EF-CLO-02 | Le demandeur doit pouvoir contester la résolution dans le délai de validation, avec motif ; le ticket est rouvert. | Demandeur | O | Transition T11, RG-CLO-04, RG-CLO-05 |
| EF-CLO-03 | Le responsable doit pouvoir clôturer d'office un ticket résolu dont le délai de validation est échu. | Responsable | O | Transition T10, RG-CLO-07 |
| EF-CLO-04 | Le moteur de surveillance doit clôturer automatiquement les tickets résolus dont le délai de validation est échu. | Système | C | RG-CLO-07 |
| EF-CLO-05 | Le demandeur doit pouvoir noter sa satisfaction de 1 à 5 en confirmant. | Demandeur | C | RG-CLO-03 |

### HIS — Traçabilité

| N° | Exigence | Acteur | Priorité | Règles et renvois |
|---|---|---|---|---|
| EF-HIS-01 | Le système doit enregistrer chaque action sur un ticket avec son auteur, sa date et les statuts avant et après. | Système | O | RG-TRA-01 à RG-TRA-05 |
| EF-HIS-02 | Le support doit pouvoir consulter l'historique d'un ticket, du plus récent au plus ancien. | Technicien, responsable | O | RG-TRA-06 |

### SUP — Supervision

| N° | Exigence | Acteur | Priorité | Règles et renvois |
|---|---|---|---|---|
| EF-SUP-01 | L'accueil doit présenter à chaque rôle ses compteurs et ses listes prioritaires. | Tous | O | PG-02 |
| EF-SUP-02 | Le responsable doit voir les tickets non affectés, à risque, dépassés et escaladés. | Responsable | O | RG-ECH-05 |
| EF-SUP-03 | Le responsable doit voir, par technicien, le nombre de tickets actifs, à risque et dépassés. | Responsable | O | RG-AFF-06 |
| EF-SUP-04 | Le responsable doit voir la répartition des tickets actifs par statut et par priorité. | Responsable | O | PG-07 |

### ADM — Administration

| N° | Exigence | Acteur | Priorité | Règles et renvois |
|---|---|---|---|---|
| EF-ADM-01 | L'administrateur doit pouvoir créer un compte, le modifier, l'activer et le désactiver, et lui attribuer un rôle et une équipe. | Administrateur | O | RG-REF-01 à RG-REF-04, RG-REF-08 |
| EF-ADM-02 | L'administrateur doit pouvoir réinitialiser le mot de passe d'un compte. | Administrateur | C | RG-REF-02 |
| EF-ADM-03 | L'administrateur doit pouvoir créer, modifier et désactiver une équipe. | Administrateur | C | RG-REF-06 |
| EF-ADM-04 | L'administrateur doit pouvoir gérer les catégories depuis l'interface web. | Administrateur | C | RG-REF-05 |
| EF-ADM-05 | L'administrateur doit pouvoir modifier les délais et le seuil d'alerte de chaque politique SLA. | Administrateur | O | RG-SLA-02, RG-SLA-09, RG-REF-07 |

### API — API REST de l'application A

| N° | Exigence | Acteur | Priorité | Règles et renvois |
|---|---|---|---|---|
| EF-API-01 | L'application A doit exposer la ressource Catégories avec les opérations de lecture, création, modification et suppression, en JSON. | Client REST | O | 8.3 |
| EF-API-02 | Chaque réponse doit porter un code HTTP adapté ; chaque erreur, un corps JSON uniforme. | Client REST | O | 8.1 |
| EF-API-03 | L'API doit authentifier l'appelant et réserver les écritures à l'administrateur. | Client REST | O | 8.2 |
| EF-API-04 | Le projet doit fournir une collection Postman et un fichier de requêtes curl couvrant chaque opération. | Étudiant | O | 8.7 |
| EF-API-05 | L'application A doit exposer la lecture et la création de tickets. | Client REST | C | 8.4 |
| EF-API-06 | L'application A doit exposer la lecture et la modification des politiques SLA. | Client REST | F | 8.4 |

### RPT — Reporting SLA (application B)

| N° | Exigence | Acteur | Priorité | Règles et renvois |
|---|---|---|---|---|
| EF-RPT-01 | L'application B doit restituer la synthèse d'une période : volumes, stock ouvert, taux de respect, délais moyens. | Responsable, direction | O | 8.5, 8.6 |
| EF-RPT-02 | L'application B doit restituer le respect des engagements par priorité. | Responsable, direction | O | 8.5, 8.6 |
| EF-RPT-03 | L'application B doit restituer la charge par technicien. | Responsable | O | 8.5 |
| EF-RPT-04 | L'application B doit lister les tickets à risque et dépassés. | Responsable | O | 8.5 |
| EF-RPT-05 | L'application B doit exposer son état de santé et celui de sa connexion à la base. | Exploitant | O | 8.5 |
| EF-RPT-06 | L'application B doit restituer les volumes par catégorie et par type. | Responsable, direction | C | 8.5 |
| EF-RPT-07 | L'application A doit présenter au responsable une page Rapports alimentée par l'application B. | Responsable | C | PG-08 |

## 4.1 Création et traitement des tickets

| N° | Règle |
|---|---|
| RG-TIC-01 | Tout compte actif authentifié peut déclarer un ticket. Le demandeur est le compte connecté, ou le collaborateur désigné par un agent de support (EF-TIC-07). |
| RG-TIC-02 | Sont obligatoires : le titre (5 à 120 caractères), la description (20 à 4 000 caractères), une catégorie active, l'impact et l'urgence. |
| RG-TIC-03 | La référence a la forme TK-AAAA-NNNNNN : année de création et numéro tiré d'une séquence de la base. Elle est unique et immuable. |
| RG-TIC-04 | La création s'effectue dans une seule transaction : statut Nouveau, priorité calculée, équipe par défaut de la catégorie, délais figés, échéances calculées, ligne d'historique. Si une étape échoue, rien n'est enregistré. |
| RG-TIC-05 | Le titre, la description et le demandeur ne sont plus modifiables après la création. Les précisions passent par des commentaires. |
| RG-TIC-06 | Un ticket n'est jamais supprimé. Un ticket déclaré à tort est annulé. |
| RG-TIC-07 | Un utilisateur ne voit que les tickets de son périmètre (matrice 2.4). Un ticket hors périmètre est traité comme inexistant. |
| RG-TIC-08 | Chaque modification vérifie la version du ticket. Si le ticket a changé depuis son affichage, l'action est refusée, rien n'est modifié et l'utilisateur est invité à recharger la fiche. |
| RG-TIC-09 | Un ticket est dit « actif » tant qu'il n'est ni Résolu, ni Clos, ni Annulé. |

Les échanges autour d'un ticket obéissent à cinq règles.

| N° | Règle |
|---|---|
| RG-COM-01 | Un commentaire est public ou interne. Son contenu compte 1 à 4 000 caractères. Il n'est ni modifié ni supprimé. |
| RG-COM-02 | Le demandeur ne lit et ne rédige que des commentaires publics, sur ses propres tickets. Les notes internes sont réservées aux techniciens de l'équipe et au responsable. |
| RG-COM-03 | Un commentaire peut être ajouté tant que le ticket n'est ni Clos ni Annulé. |
| RG-COM-04 | Un commentaire du demandeur sur un ticket En attente au motif « Information du demandeur » déclenche la reprise automatique (EF-TRT-03). |
| RG-COM-05 | À chaque résolution, la solution est publiée dans le fil des échanges comme commentaire public du technicien. |

## 4.2 Incidents et demandes

| N° | Règle |
|---|---|
| RG-TYP-01 | Un incident est une interruption ou une dégradation d'un service informatique. Une demande est la sollicitation d'un service prévu : compte, accès, installation, matériel. |
| RG-TYP-02 | Le type est porté par la catégorie. Un ticket a le type de sa catégorie ; il n'est pas saisi séparément. |
| RG-TYP-03 | Incidents et demandes suivent le même cycle de vie et les mêmes engagements. Ils sont distingués dans les listes, les filtres et les indicateurs. |
| RG-TYP-04 | Changer le type d'un ticket revient à changer sa catégorie, par requalification (RG-PRI-05). |

## 4.3 Classification et priorisation

| N° | Règle |
|---|---|
| RG-PRI-01 | L'impact mesure l'étendue. Élevé : un service entier, un site ou une application partagée. Moyen : un groupe de plusieurs personnes. Faible : une seule personne. |
| RG-PRI-02 | L'urgence mesure le blocage. Élevée : activité arrêtée, sans contournement. Moyenne : activité dégradée ou contournement possible. Faible : gêne sans effet sur l'activité. |
| RG-PRI-03 | La priorité résulte de la matrice ci-dessous. |
| RG-PRI-04 | La priorité n'est jamais saisie. Elle ne change que par requalification de l'impact ou de l'urgence. |
| RG-PRI-05 | La requalification porte sur la catégorie, l'impact ou l'urgence. Elle est réservée au technicien affecté et au responsable, exige un motif de 10 à 500 caractères et au moins une valeur modifiée. Elle est interdite sur un ticket Résolu, Clos ou Annulé. Seul le responsable requalifie un ticket dont l'échéance de résolution est dépassée. |
| RG-PRI-06 | Après requalification de l'impact ou de l'urgence, le système recalcule la priorité, fige les délais de la nouvelle politique et recalcule les échéances depuis la date de création, suspensions conservées. L'historique conserve les anciennes et les nouvelles valeurs. |
| RG-PRI-07 | Après changement de catégorie, un ticket Nouveau rejoint la file de l'équipe par défaut de la nouvelle catégorie. Dans tout autre statut, l'équipe ne change pas. |

| Impact ↓ / Urgence → | Élevée | Moyenne | Faible |
|---|---|---|---|
| **Élevé** | Critique | Haute | Moyenne |
| **Moyen** | Haute | Moyenne | Basse |
| **Faible** | Moyenne | Basse | Basse |

Exemples. « Le serveur de fichiers de la comptabilité est inaccessible » : impact élevé, urgence élevée, priorité Critique. « Mon imprimante ne répond plus, j'imprime à l'étage » : impact faible, urgence moyenne, priorité Basse.

## 4.4 Affectation aux techniciens

| N° | Règle |
|---|---|
| RG-AFF-01 | Un ticket appartient à tout moment à une équipe et une seule. À la création, c'est l'équipe par défaut de sa catégorie. |
| RG-AFF-02 | Seul un compte actif de rôle Technicien peut être affecté. L'affectation à un technicien d'une autre équipe transfère le ticket à cette équipe. |
| RG-AFF-03 | Le responsable affecte ou réaffecte un ticket Nouveau, Affecté, En cours ou Rouvert. Le ticket passe ou reste Affecté. Un ticket En attente doit être repris avant d'être réaffecté. |
| RG-AFF-04 | Un technicien peut s'attribuer un ticket Nouveau de la file de son équipe. Le ticket passe directement En cours. |
| RG-AFF-05 | Un ticket Affecté, En cours, En attente, Résolu, Rouvert ou Clos a toujours un technicien. Un ticket Nouveau n'en a jamais. |
| RG-AFF-06 | La charge d'un technicien est le nombre de ses tickets Affecté, En cours, En attente et Rouvert. Elle est affichée lors de l'affectation. |
| RG-AFF-07 | Un technicien ne peut être désactivé ni changer d'équipe tant que sa charge n'est pas nulle. |
| RG-AFF-08 | La file d'une équipe est triée par échéance de prise en charge croissante. La liste des tickets d'un technicien est triée par échéance de résolution croissante. |
| RG-AFF-09 | Un technicien n'est jamais affecté à un ticket dont il est le demandeur. |

## 4.5 Gestion des statuts

Un ticket occupe à tout instant un statut parmi huit, dont deux sont finals.

| Statut | Signification | Technicien | Horloge de résolution |
|---|---|---|---|
| Nouveau | Ticket enregistré ou transféré, en attente d'un technicien dans la file de son équipe | Aucun | Active |
| Affecté | Ticket attribué à un technicien qui n'a pas commencé | Désigné | Active |
| En cours | Ticket pris en charge, traitement en cours | Désigné | Active |
| En attente | Traitement suspendu dans l'attente du demandeur ou d'un tiers | Désigné | Suspendue |
| Résolu | Solution apportée, validation du demandeur attendue | Désigné | Arrêtée |
| Rouvert | Résolution contestée par le demandeur | Désigné | Active |
| Clos | Résolution confirmée ou délai de validation échu ; statut final | Désigné | Arrêtée |
| Annulé | Ticket retiré sans traitement ; statut final | Selon le cas | Arrêtée |

[Schéma du cahier, non reproduit : cycle de vie · 8 statuts, 15 transitions]

Le ticket avance de Nouveau à Clos ; l'attente, la réouverture et l'annulation l'en écartent. T5 et T13 partent aussi d'autres statuts actifs, détaillés dans le tableau qui suit.

Quinze transitions relient ces statuts. Aucune autre n'existe.

| N° | De | Vers | Action | Acteur | Conditions | Effets particuliers |
|---|---|---|---|---|---|---|
| T1 | — | Nouveau | Déclarer | Demandeur | RG-TIC-02 | RG-TIC-04 |
| T2 | Nouveau | Affecté | Affecter | Responsable | RG-AFF-02, RG-AFF-09 | Technicien renseigné |
| T3 | Nouveau | En cours | S'attribuer | Technicien de l'équipe | RG-AFF-09 | Technicien = acteur ; constat de prise en charge |
| T4 | Affecté | En cours | Prendre en charge | Technicien affecté | — | Constat de prise en charge s'il n'a pas eu lieu |
| T5 | Affecté, En cours, Rouvert | Affecté | Réaffecter | Responsable | Nouveau technicien différent de l'actuel | Équipe alignée sur celle du technicien |
| T6 | En cours | En attente | Mettre en attente | Technicien affecté | Motif et message public (RG-STA-05) | Début de suspension |
| T7 | En attente | En cours | Reprendre | Technicien affecté, ou système à la réponse du demandeur | — | Fin de suspension, échéances reculées |
| T8 | En cours | Résolu | Résoudre | Technicien affecté | Solution, au moins une intervention, motif si hors délai | Constat de résolution ; solution publiée |
| T9 | Résolu | Clos | Confirmer | Demandeur | — | Date de clôture, note facultative |
| T10 | Résolu | Clos | Clôturer d'office | Responsable, ou moteur de surveillance | Délai de validation échu | Date de clôture |
| T11 | Résolu | Rouvert | Contester | Demandeur | Délai de validation non échu, motif | RG-CLO-04 à RG-CLO-06 |
| T12 | Rouvert | En cours | Reprendre | Technicien affecté | — | — |
| T13 | Nouveau, Affecté, En cours, Rouvert | Nouveau | Transférer | Technicien affecté ou responsable ; le responsable seul si le ticket est Nouveau | Équipe cible active et différente, motif | Équipe = cible ; technicien retiré |
| T14 | Nouveau | Annulé | Retirer | Demandeur | — | Motif « Retrait par le demandeur » |
| T15 | Nouveau, Affecté, En cours, En attente, Rouvert | Annulé | Annuler | Responsable | Motif (RG-CLO-09) | Suspension soldée, escalade levée |

| N° | Règle |
|---|---|
| RG-STA-01 | Seules les transitions T1 à T15 existent. Toute autre demande de changement de statut est refusée, quel que soit le rôle. |
| RG-STA-02 | Une transition vérifie dans l'ordre le statut courant, le rôle de l'acteur, son lien avec le ticket, puis les conditions. Elle applique ensuite ses effets et écrit l'historique dans la même transaction. |
| RG-STA-03 | Clos et Annulé sont finals : aucune action ni aucun commentaire n'y est possible. |
| RG-STA-04 | Le statut ne se saisit jamais. Il résulte uniquement des actions du tableau. |
| RG-STA-05 | La mise en attente exige un motif, « Information du demandeur » ou « Intervention d'un tiers », et un message public de 10 à 1 000 caractères qui dit ce qui est attendu. |
| RG-STA-06 | Les actions proposées à l'écran sont exactement celles que le statut et le rôle autorisent. Le service refait le contrôle à la réception de la requête. |

## 4.6 Interventions

| N° | Règle |
|---|---|
| RG-INT-01 | Une intervention décrit un travail technique réalisé sur un ticket : type (À distance, Sur site, Téléphone, Atelier), début, durée de 1 à 1 440 minutes, compte rendu de 10 à 2 000 caractères. |
| RG-INT-02 | Seul le technicien affecté enregistre une intervention, sur un ticket En cours. |
| RG-INT-03 | Le début d'une intervention se situe entre la création du ticket et l'instant de la saisie. |
| RG-INT-04 | Une intervention enregistrée n'est ni modifiée ni supprimée. Une erreur se corrige par une note interne. |
| RG-INT-05 | Un ticket ne peut être résolu sans au moins une intervention. |
| RG-INT-06 | Le temps passé sur un ticket est la somme des durées de ses interventions. Il est affiché sur la fiche. |
| RG-INT-07 | Les interventions sont visibles des techniciens de l'équipe et du responsable. Le demandeur lit la solution et les commentaires publics. |

## 4.7 Escalades

| N° | Règle |
|---|---|
| RG-ESC-01 | Le transfert à une autre équipe, ou escalade fonctionnelle (T13), exige un motif de 10 à 500 caractères. Le ticket rejoint la file de l'équipe cible sans technicien. Ses engagements et son horloge sont inchangés : un transfert ne remet pas les délais à zéro. |
| RG-ESC-02 | L'escalade au responsable, ou escalade hiérarchique, est déclenchée par le technicien affecté avec un motif de 10 à 500 caractères. Le ticket reçoit la marque « escaladé », la date et le motif. Son statut ne change pas. |
| RG-ESC-03 | Le système escalade automatiquement un ticket dans trois cas : à sa deuxième réouverture ; au dépassement de son échéance de résolution ; au dépassement de son échéance de prise en charge s'il est encore Nouveau. Les deux derniers cas dépendent du moteur de surveillance (EF-ESC-05). |
| RG-ESC-04 | Un ticket déjà escaladé n'est pas escaladé de nouveau tant que l'escalade n'est pas levée. |
| RG-ESC-05 | Seul le responsable lève une escalade, en consignant une décision de 10 à 500 caractères. Il peut auparavant réaffecter, requalifier, transférer ou annuler le ticket. |
| RG-ESC-06 | La clôture et l'annulation lèvent l'escalade en cours. |
| RG-ESC-07 | Les tickets escaladés figurent en tête de la supervision, du plus ancien au plus récent. |

## 4.8 Calcul des délais SLA

| N° | Règle |
|---|---|
| RG-SLA-01 | Chaque priorité possède une politique SLA : un délai de prise en charge et un délai de résolution, en minutes, et un seuil d'alerte en pourcentage. |
| RG-SLA-02 | Les délais sont figés sur le ticket à sa création et à chaque requalification. Une politique modifiée ne s'applique qu'aux tickets créés ou requalifiés ensuite. |
| RG-SLA-03 | Échéance de prise en charge = date de création + délai de prise en charge. |
| RG-SLA-04 | Échéance de résolution = date de création + délai de résolution + durée cumulée des suspensions. |
| RG-SLA-05 | Date d'alerte = échéance de résolution − (100 − seuil) % du délai de résolution. |
| RG-SLA-06 | L'horloge de résolution est suspendue pendant le statut En attente, et entre une résolution contestée et sa réouverture. L'horloge de prise en charge n'est jamais suspendue. |
| RG-SLA-07 | À la fin d'une suspension de durée d, la durée cumulée des suspensions augmente de d ; l'échéance de résolution et la date d'alerte reculent de d. |
| RG-SLA-08 | Les durées courent en temps calendaire continu (H-06). Le calcul est isolé dans un composant unique, pour que les heures ouvrées (EF-SLA-06) s'ajoutent sans modifier les autres règles. |
| RG-SLA-09 | Une politique respecte trois contraintes : délai de prise en charge strictement positif ; délai de résolution strictement supérieur au délai de prise en charge ; seuil d'alerte entre 50 et 95. Les délais ne décroissent pas de Critique à Basse. |
| RG-SLA-10 | Les durées sont exprimées en minutes entières, arrondies à la minute inférieure. |

Les politiques de départ sont les suivantes. L'administrateur les modifie depuis l'application (PD-04).

| Priorité | Délai de prise en charge | Délai de résolution | Seuil d'alerte |
|---|---|---|---|
| Critique | 30 min | 4 h (240 min) | 80 % |
| Haute | 1 h (60 min) | 8 h (480 min) | 80 % |
| Moyenne | 4 h (240 min) | 24 h (1 440 min) | 80 % |
| Basse | 8 h (480 min) | 72 h (4 320 min) | 80 % |

Exemple. Un ticket de priorité Haute est créé à 9 h 00. Son échéance de prise en charge est 10 h 00, son échéance de résolution 17 h 00 et sa date d'alerte 15 h 24. Il est mis en attente de 11 h 00 à 13 h 30, soit 150 minutes : l'échéance passe à 19 h 30 et l'alerte à 17 h 54. Résolu à 18 h 40, il a consommé 430 minutes nettes sur 480 : l'engagement est respecté.

## 4.9 Suivi des échéances

| N° | Règle |
|---|---|
| RG-ECH-01 | L'état de chaque engagement est calculé à chaque affichage à partir des dates stockées et de l'instant courant. Il n'est pas enregistré. |
| RG-ECH-02 | L'état de l'engagement de résolution est le premier cas vérifié du tableau « Résolution ». |
| RG-ECH-03 | L'état de l'engagement de prise en charge est le premier cas vérifié du tableau « Prise en charge ». |
| RG-ECH-04 | Chaque engagement est affiché avec son échéance, le temps restant ou le retard en heures et minutes, et son état en toutes lettres. |
| RG-ECH-05 | La supervision présente trois files, limitées aux tickets actifs non suspendus. « En retard de prise en charge » : tickets Nouveau ou Affecté dont l'échéance de prise en charge est dépassée. « À risque » : date d'alerte atteinte, échéance de résolution non dépassée. « Dépassés » : échéance de résolution dépassée. |
| RG-ECH-06 | Ces files sont triées par échéance croissante : le ticket le plus en retard apparaît en premier. |

**Résolution**

| Ordre | Condition | État affiché |
|---|---|---|
| 1 | Ticket Annulé | Sans objet |
| 2 | Ticket Résolu ou Clos, résolu au plus tard à l'échéance | Respecté |
| 3 | Ticket Résolu ou Clos, résolu après l'échéance | Non respecté |
| 4 | Ticket En attente | Suspendu |
| 5 | Instant courant postérieur à l'échéance | Dépassé |
| 6 | Instant courant égal ou postérieur à la date d'alerte | À risque |
| 7 | Autres cas | Dans les délais |

**Prise en charge**

| Ordre | Condition | État affiché |
|---|---|---|
| 1 | Ticket Annulé sans avoir été pris en charge | Sans objet |
| 2 | Prise en charge effectuée au plus tard à l'échéance | Respecté |
| 3 | Prise en charge effectuée après l'échéance | Non respecté |
| 4 | Prise en charge non effectuée, échéance dépassée | Dépassé |
| 5 | Prise en charge non effectuée, échéance non atteinte | Dans les délais |

## 4.10 Violations SLA

| N° | Règle |
|---|---|
| RG-VIO-01 | À la première prise en charge (T3 ou T4), le système enregistre la date, la durée écoulée depuis la création et le respect de l'engagement : respecté si la date est antérieure ou égale à l'échéance. Ce constat est unique ; une réaffectation ne le modifie pas. |
| RG-VIO-02 | À chaque résolution (T8), le système enregistre la date, la durée nette, soit la durée depuis la création moins les suspensions, et le respect de l'engagement : respecté si la date est antérieure ou égale à l'échéance de résolution. Après une réouverture, seul le constat de la dernière résolution subsiste. |
| RG-VIO-03 | Une résolution hors délai exige un motif de dépassement de 10 à 500 caractères (EF-SLA-05). |
| RG-VIO-04 | Une violation constatée n'est ni effacée ni corrigée à la main. |
| RG-VIO-05 | Les tickets annulés sont exclus des constats et des indicateurs SLA. |
| RG-VIO-06 | Un ticket actif dont une échéance est dépassée compte comme violation en cours. Elle devient définitive au constat. |

## 4.11 Clôture et réouverture

| N° | Règle |
|---|---|
| RG-CLO-01 | Seul le demandeur du ticket confirme ou conteste la résolution. |
| RG-CLO-02 | Le délai de validation est de 7 jours calendaires à compter de la résolution. Cette durée est un paramètre de l'application. |
| RG-CLO-03 | La confirmation passe le ticket Clos. Le demandeur peut y joindre une note de satisfaction de 1 à 5 (EF-CLO-05). |
| RG-CLO-04 | La contestation n'est possible que pendant le délai de validation. Elle exige un motif de 10 à 1 000 caractères, publié comme commentaire public. Le ticket passe Rouvert chez le même technicien et son compteur de réouvertures augmente de 1. |
| RG-CLO-05 | À la réouverture, la durée écoulée depuis la résolution s'ajoute aux suspensions (RG-SLA-07). La solution, la date et le constat de résolution sont réinitialisés ; la solution précédente reste lisible dans le fil des échanges (RG-COM-05). |
| RG-CLO-06 | La deuxième réouverture d'un ticket déclenche son escalade automatique (RG-ESC-03). |
| RG-CLO-07 | Passé le délai de validation, la contestation n'est plus possible. Le responsable clôture d'office ; le moteur de surveillance le fait automatiquement s'il est actif (EF-CLO-04). |
| RG-CLO-08 | Un ticket Clos ou Annulé ne se rouvre pas. Si le problème réapparaît, un nouveau ticket cite l'ancienne référence. |
| RG-CLO-09 | L'annulation exige un motif : Doublon, Hors périmètre, Erreur de saisie ou Retrait par le demandeur. Un ticket Résolu ne s'annule pas. |

## 4.12 Traçabilité et historique

| N° | Règle |
|---|---|
| RG-TRA-01 | Chaque action suivante crée une ligne d'historique dans la transaction qui l'exécute : création, requalification, affectation, réaffectation, transfert, prise en charge, mise en attente, reprise, résolution, confirmation, clôture d'office, clôture automatique, réouverture, annulation, escalade, levée d'escalade. |
| RG-TRA-02 | Une ligne contient le ticket, l'action, l'auteur, la date, le statut avant, le statut après et un détail. Un auteur vide désigne le système. |
| RG-TRA-03 | L'historique ne reçoit que des ajouts. Aucune fonction de l'application ne le modifie ni ne le supprime, et le compte de base de l'application n'en a pas le droit. |
| RG-TRA-04 | Aucun compte, ticket, commentaire ou intervention n'est supprimé. Comptes, équipes et catégories se désactivent. |
| RG-TRA-05 | Toute date est fixée par le serveur d'application, en UTC. Seul le début d'une intervention est saisi ; il est contrôlé par RG-INT-03. |
| RG-TRA-06 | L'historique est affiché sur la fiche du plus récent au plus ancien, pour les techniciens de l'équipe et le responsable. |

## 4.13 Comptes et référentiels

| N° | Règle |
|---|---|
| RG-REF-01 | L'adresse électronique identifie le compte. Elle est unique, sans distinction de casse. |
| RG-REF-02 | Un mot de passe compte au moins 8 caractères, dont une lettre et un chiffre. Seule son empreinte BCrypt est conservée. |
| RG-REF-03 | Un technicien appartient à une équipe et une seule. Les autres rôles n'en ont pas. |
| RG-REF-04 | Un compte se désactive et ne se supprime pas. Un compte inactif ne peut ni se connecter ni être affecté ; ses traces sont conservées. |
| RG-REF-05 | Une catégorie référencée par au moins un ticket ne se supprime pas ; elle se désactive. Une catégorie inactive n'est plus proposée à la déclaration. Le type d'une catégorie référencée ne change plus (RG-TYP-02). |
| RG-REF-06 | Une équipe ne se désactive que si elle n'a ni technicien actif, ni ticket actif, ni catégorie active rattachée. |
| RG-REF-07 | Il existe exactement une politique SLA par priorité. Aucune ne se crée ni ne se supprime. |
| RG-REF-08 | Au moins un compte Administrateur actif subsiste en permanence. |

## 5.1 Entités retenues

| Entité | Table | Rôle | Justification |
|---|---|---|---|
| Equipe | equipe | Groupe de support qui reçoit et traite des tickets | Achemine les tickets et porte les files (BM-04) ; entité du sujet validé (R2) |
| Utilisateur | utilisateur | Compte d'un collaborateur, avec son rôle | Authentification, droits, demandeur et technicien des tickets ; entité de R2 |
| Categorie | categorie | Nature de la demande, typée incident ou demande | Classification, type et équipe par défaut (BM-02) ; entité de R2 |
| PolitiqueSla | politique_sla | Délais engagés pour une priorité | Rend les engagements paramétrables (BM-06, BM-14) |
| Ticket | ticket | Incident ou demande, suivi de sa déclaration à sa clôture | Cœur du système ; entité de R2 |
| Commentaire | commentaire | Message public ou note interne sur un ticket | Échanges et information du demandeur (BM-11) ; entité de R2 |
| Intervention | intervention | Travail technique réalisé sur un ticket, avec sa durée | Trace du travail et du temps passé (BM-10) |
| HistoriqueTicket | historique_ticket | Journal des actions sur un ticket | Traçabilité (BM-10) |

[Schéma du cahier, non reproduit : modèle de données · 8 entités, 13 associations]

Chaque flèche part de la table qui porte la clé étrangère. Le chapitre 5.3 donne les cardinalités des treize associations, numérotées A1 à A13.

## 5.2 Dictionnaire des données

Quatre conventions s'appliquent à toutes les tables.

- Chaque table possède une clé primaire `id` de type BIGINT, générée par la base (colonne d'identité).
- Les dates sont de type TIMESTAMPTZ, en UTC, et correspondent à `java.time.Instant`.
- Les énumérations sont stockées par leur nom dans une colonne VARCHAR contrôlée par une contrainte CHECK.
- Les colonnes sont nommées en minuscules avec tirets bas ; les attributs Java reprennent le même nom en casse mixte.

**Table equipe**

| Colonne | Type PostgreSQL | Type Java | Contraintes | Description |
|---|---|---|---|---|
| id | BIGINT | Long | Clé primaire | Identifiant |
| nom | VARCHAR(80) | String | NOT NULL, UNIQUE | Nom affiché |
| description | VARCHAR(255) | String |  | Domaine de compétence |
| niveau | SMALLINT | int | NOT NULL, CHECK (1 ou 2) | 1 : première ligne ; 2 : expertise |
| actif | BOOLEAN | boolean | NOT NULL, défaut TRUE | Équipe utilisable |

**Table utilisateur**

| Colonne | Type PostgreSQL | Type Java | Contraintes | Description |
|---|---|---|---|---|
| id | BIGINT | Long | Clé primaire | Identifiant |
| nom | VARCHAR(60) | String | NOT NULL | Nom de famille |
| prenom | VARCHAR(60) | String | NOT NULL | Prénom |
| email | VARCHAR(120) | String | NOT NULL, UNIQUE, stocké en minuscules | Identifiant de connexion |
| mot_de_passe_hash | VARCHAR(72) | String | NOT NULL | Empreinte BCrypt |
| role | VARCHAR(20) | Role | NOT NULL, CHECK | Rôle applicatif |
| equipe_id | BIGINT | Equipe | Clé étrangère ; renseignée si et seulement si le rôle est TECHNICIEN | Équipe du technicien |
| service | VARCHAR(80) | String |  | Service d'appartenance du collaborateur |
| telephone | VARCHAR(20) | String |  | Numéro de contact |
| actif | BOOLEAN | boolean | NOT NULL, défaut TRUE | Compte utilisable |
| date_creation | TIMESTAMPTZ | Instant | NOT NULL | Création du compte |
| derniere_connexion | TIMESTAMPTZ | Instant |  | Dernière authentification réussie |

**Table categorie**

| Colonne | Type PostgreSQL | Type Java | Contraintes | Description |
|---|---|---|---|---|
| id | BIGINT | Long | Clé primaire | Identifiant |
| nom | VARCHAR(80) | String | NOT NULL, UNIQUE | Nom affiché |
| description | VARCHAR(255) | String |  | Aide au choix pour le demandeur |
| type | VARCHAR(10) | TypeTicket | NOT NULL, CHECK | INCIDENT ou DEMANDE |
| equipe_defaut_id | BIGINT | Equipe | NOT NULL, clé étrangère | Équipe qui reçoit les tickets |
| actif | BOOLEAN | boolean | NOT NULL, défaut TRUE | Catégorie proposée à la déclaration |

**Table politique_sla**

| Colonne | Type PostgreSQL | Type Java | Contraintes | Description |
|---|---|---|---|---|
| id | BIGINT | Long | Clé primaire | Identifiant |
| priorite | VARCHAR(10) | Priorite | NOT NULL, UNIQUE, CHECK | Priorité couverte |
| delai_prise_en_charge_min | INTEGER | int | NOT NULL, strictement positif | Délai de prise en charge, en minutes |
| delai_resolution_min | INTEGER | int | NOT NULL, supérieur au délai de prise en charge | Délai de résolution, en minutes |
| seuil_alerte_pct | SMALLINT | int | NOT NULL, entre 50 et 95, défaut 80 | Seuil de l'état « à risque » |
| date_modification | TIMESTAMPTZ | Instant | NOT NULL | Dernière modification |

**Table ticket**

| Colonne | Type PostgreSQL | Type Java | Contraintes | Description |
|---|---|---|---|---|
| id | BIGINT | Long | Clé primaire | Identifiant |
| reference | VARCHAR(16) | String | NOT NULL, UNIQUE | Référence TK-AAAA-NNNNNN |
| titre | VARCHAR(120) | String | NOT NULL | Résumé |
| description | TEXT | String | NOT NULL | Description détaillée |
| categorie_id | BIGINT | Categorie | NOT NULL, clé étrangère | Catégorie |
| impact | VARCHAR(10) | Impact | NOT NULL, CHECK | Étendue |
| urgence | VARCHAR(10) | Urgence | NOT NULL, CHECK | Blocage |
| priorite | VARCHAR(10) | Priorite | NOT NULL, CHECK | Calculée (RG-PRI-03) |
| statut | VARCHAR(12) | StatutTicket | NOT NULL, CHECK | Statut courant |
| demandeur_id | BIGINT | Utilisateur | NOT NULL, clé étrangère | Demandeur |
| equipe_id | BIGINT | Equipe | NOT NULL, clé étrangère | Équipe en charge |
| technicien_id | BIGINT | Utilisateur | Clé étrangère | Technicien affecté |
| politique_sla_id | BIGINT | PolitiqueSla | NOT NULL, clé étrangère | Politique appliquée |
| delai_prise_en_charge_min | INTEGER | int | NOT NULL | Délai figé (RG-SLA-02) |
| delai_resolution_min | INTEGER | int | NOT NULL | Délai figé (RG-SLA-02) |
| date_creation | TIMESTAMPTZ | Instant | NOT NULL | Déclaration |
| echeance_prise_en_charge | TIMESTAMPTZ | Instant | NOT NULL | RG-SLA-03 |
| echeance_resolution | TIMESTAMPTZ | Instant | NOT NULL | RG-SLA-04 |
| date_alerte_resolution | TIMESTAMPTZ | Instant | NOT NULL | RG-SLA-05 |
| date_prise_en_charge | TIMESTAMPTZ | Instant |  | Première prise en charge |
| duree_prise_en_charge_min | INTEGER | Integer |  | Minutes entre création et prise en charge |
| prise_en_charge_dans_delai | BOOLEAN | Boolean |  | Constat RG-VIO-01 |
| debut_suspension | TIMESTAMPTZ | Instant | Renseigné si et seulement si le statut est EN_ATTENTE | Début de la suspension en cours |
| motif_attente | VARCHAR(25) | MotifAttente | CHECK | Motif de la suspension en cours |
| suspension_cumulee_min | INTEGER | int | NOT NULL, défaut 0, positif ou nul | Durée cumulée des suspensions |
| date_resolution | TIMESTAMPTZ | Instant |  | Dernière résolution |
| duree_resolution_min | INTEGER | Integer |  | Durée nette de résolution (RG-VIO-02) |
| resolution_dans_delai | BOOLEAN | Boolean |  | Constat RG-VIO-02 |
| motif_depassement | VARCHAR(500) | String |  | Justification d'une résolution hors délai |
| solution | TEXT | String | Obligatoire si date_resolution est renseignée | Solution apportée |
| nb_reouvertures | SMALLINT | int | NOT NULL, défaut 0 | Nombre de contestations |
| escalade | BOOLEAN | boolean | NOT NULL, défaut FALSE | Escalade en cours |
| date_escalade | TIMESTAMPTZ | Instant |  | Date de l'escalade en cours |
| motif_escalade | VARCHAR(500) | String |  | Motif de l'escalade en cours |
| date_cloture | TIMESTAMPTZ | Instant |  | Clôture ou annulation |
| motif_annulation | VARCHAR(25) | MotifAnnulation | CHECK | Motif de l'annulation |
| note_satisfaction | SMALLINT | Integer | Entre 1 et 5 | Note du demandeur (EF-CLO-05) |
| version | INTEGER | int | NOT NULL, défaut 0 | Verrouillage optimiste (RG-TIC-08) |

**Table commentaire**

| Colonne | Type PostgreSQL | Type Java | Contraintes | Description |
|---|---|---|---|---|
| id | BIGINT | Long | Clé primaire | Identifiant |
| ticket_id | BIGINT | Ticket | NOT NULL, clé étrangère | Ticket commenté |
| auteur_id | BIGINT | Utilisateur | NOT NULL, clé étrangère | Auteur |
| contenu | TEXT | String | NOT NULL, 1 à 4 000 caractères | Texte |
| interne | BOOLEAN | boolean | NOT NULL, défaut FALSE | Vrai pour une note interne |
| date_creation | TIMESTAMPTZ | Instant | NOT NULL | Publication |

**Table intervention**

| Colonne | Type PostgreSQL | Type Java | Contraintes | Description |
|---|---|---|---|---|
| id | BIGINT | Long | Clé primaire | Identifiant |
| ticket_id | BIGINT | Ticket | NOT NULL, clé étrangère | Ticket concerné |
| technicien_id | BIGINT | Utilisateur | NOT NULL, clé étrangère | Technicien intervenu |
| type | VARCHAR(12) | TypeIntervention | NOT NULL, CHECK | Mode d'intervention |
| date_debut | TIMESTAMPTZ | Instant | NOT NULL | Début du travail |
| duree_min | INTEGER | int | NOT NULL, entre 1 et 1 440 | Durée en minutes |
| compte_rendu | TEXT | String | NOT NULL | Travail réalisé |
| date_saisie | TIMESTAMPTZ | Instant | NOT NULL | Enregistrement |

**Table historique_ticket**

| Colonne | Type PostgreSQL | Type Java | Contraintes | Description |
|---|---|---|---|---|
| id | BIGINT | Long | Clé primaire | Identifiant |
| ticket_id | BIGINT | Ticket | NOT NULL, clé étrangère | Ticket concerné |
| auteur_id | BIGINT | Utilisateur | Clé étrangère ; vide pour une action du système | Auteur |
| action | VARCHAR(25) | ActionHistorique | NOT NULL, CHECK | Nature de l'action |
| statut_avant | VARCHAR(12) | StatutTicket |  | Statut avant l'action |
| statut_apres | VARCHAR(12) | StatutTicket |  | Statut après l'action |
| detail | VARCHAR(500) | String |  | Motif, anciennes et nouvelles valeurs |
| date_action | TIMESTAMPTZ | Instant | NOT NULL | Horodatage |

La séquence `seq_reference_ticket` fournit le numéro des références (RG-TIC-03).

## 5.3 Relations et cardinalités

Toutes les associations sont portées par une clé étrangère du côté « plusieurs ». Les suppressions sont restreintes : aucune ligne référencée ne peut disparaître.

| N° | Association | Cardinalité | Clé étrangère |
|---|---|---|---|
| A1 | Une équipe regroupe des techniciens | Equipe 0..1 — 0..N Utilisateur | utilisateur.equipe_id |
| A2 | Une équipe reçoit par défaut les tickets de catégories | Equipe 1 — 0..N Categorie | categorie.equipe_defaut_id |
| A3 | Une équipe a en charge des tickets | Equipe 1 — 0..N Ticket | ticket.equipe_id |
| A4 | Une catégorie classe des tickets | Categorie 1 — 0..N Ticket | ticket.categorie_id |
| A5 | Une politique SLA s'applique à des tickets | PolitiqueSla 1 — 0..N Ticket | ticket.politique_sla_id |
| A6 | Un utilisateur déclare des tickets | Utilisateur 1 — 0..N Ticket | ticket.demandeur_id |
| A7 | Un technicien traite des tickets | Utilisateur 0..1 — 0..N Ticket | ticket.technicien_id |
| A8 | Un ticket porte des commentaires | Ticket 1 — 0..N Commentaire | commentaire.ticket_id |
| A9 | Un utilisateur rédige des commentaires | Utilisateur 1 — 0..N Commentaire | commentaire.auteur_id |
| A10 | Un ticket reçoit des interventions | Ticket 1 — 0..N Intervention | intervention.ticket_id |
| A11 | Un technicien réalise des interventions | Utilisateur 1 — 0..N Intervention | intervention.technicien_id |
| A12 | Un ticket possède un historique | Ticket 1 — 1..N HistoriqueTicket | historique_ticket.ticket_id |
| A13 | Un utilisateur est l'auteur de lignes d'historique | Utilisateur 0..1 — 0..N HistoriqueTicket | historique_ticket.auteur_id |

La correspondance JPA suit trois choix.

- Chaque clé étrangère est une association plusieurs-à-un (`@ManyToOne`) chargée à la demande.
- Les associations A8, A10 et A12 sont bidirectionnelles : le ticket expose ses commentaires, ses interventions et son historique par une association un-à-plusieurs (`@OneToMany` avec `mappedBy`).
- Les autres associations sont unidirectionnelles ; les listes inverses s'obtiennent par requête JPQL.

## 5.4 Énumérations

| Énumération | Valeurs | Utilisation |
|---|---|---|
| Role | DEMANDEUR, TECHNICIEN, RESPONSABLE, ADMINISTRATEUR | utilisateur.role |
| TypeTicket | INCIDENT, DEMANDE | categorie.type |
| Impact | FAIBLE, MOYEN, ELEVE | ticket.impact |
| Urgence | FAIBLE, MOYENNE, ELEVEE | ticket.urgence |
| Priorite | CRITIQUE, HAUTE, MOYENNE, BASSE | ticket.priorite, politique_sla.priorite |
| StatutTicket | NOUVEAU, AFFECTE, EN_COURS, EN_ATTENTE, RESOLU, REOUVERT, CLOS, ANNULE | ticket.statut, historique_ticket |
| MotifAttente | INFORMATION_DEMANDEUR, INTERVENTION_TIERS | ticket.motif_attente |
| MotifAnnulation | DOUBLON, HORS_PERIMETRE, ERREUR_SAISIE, RETRAIT_DEMANDEUR | ticket.motif_annulation |
| TypeIntervention | A_DISTANCE, SUR_SITE, TELEPHONE, ATELIER | intervention.type |
| ActionHistorique | CREATION, REQUALIFICATION, AFFECTATION, REAFFECTATION, TRANSFERT, PRISE_EN_CHARGE, MISE_EN_ATTENTE, REPRISE, RESOLUTION, CONFIRMATION, CLOTURE_OFFICE, CLOTURE_AUTOMATIQUE, REOUVERTURE, ANNULATION, ESCALADE, LEVEE_ESCALADE | historique_ticket.action |
| EtatSla | DANS_LES_DELAIS, A_RISQUE, DEPASSE, SUSPENDU, RESPECTE, NON_RESPECTE, SANS_OBJET | Calculé à l'affichage, jamais stocké (RG-ECH-01) |

## 6.1 Sécurité

| N° | Exigence | Vérification | Priorité |
|---|---|---|---|
| ENF-SEC-01 | Les mots de passe sont conservés sous forme d'empreinte BCrypt de facteur de coût 12 et ne sont jamais journalisés. | La colonne mot_de_passe_hash commence par $2a$12$ ; aucun mot de passe dans les journaux | O |
| ENF-SEC-02 | Toute adresse sous /app/ exige une session authentifiée ; le filtre contrôle le rôle selon la matrice 2.4. | Accès direct à une adresse d'administration avec un compte Demandeur : page d'accès refusé | O |
| ENF-SEC-03 | Le service contrôle le lien entre l'utilisateur et le ticket avant toute lecture ou action. | Ouverture de la fiche d'un ticket d'autrui par sa référence : ticket introuvable | O |
| ENF-SEC-04 | Toutes les requêtes JPQL utilisent des paramètres nommés ; aucune saisie n'est concaténée dans une requête. | Revue du code ; recherche contenant une apostrophe sans erreur | O |
| ENF-SEC-05 | Toute donnée saisie est échappée à l'affichage par la balise c:out ; les pages ne contiennent aucune scriptlet. | Un commentaire contenant une balise de script s'affiche comme du texte | O |
| ENF-SEC-06 | L'identifiant de session est renouvelé à la connexion ; le cookie de session est marqué HttpOnly ; la session expire après 30 minutes d'inactivité et est détruite à la déconnexion. | Inspection du cookie ; retour arrière après déconnexion sans accès | O |
| ENF-SEC-07 | Le message d'échec de connexion est identique pour un compte inconnu, un compte inactif et un mot de passe erroné. | Trois essais, un seul message | O |
| ENF-SEC-08 | Chaque formulaire envoyé en POST porte un jeton anti-CSRF lié à la session et vérifié par un filtre. | Envoi d'un formulaire sans jeton : refus | C |
| ENF-SEC-09 | Les pages d'erreur ne montrent aucun détail technique ; les erreurs sont journalisées côté serveur. | Erreur provoquée : page générique | O |
| ENF-SEC-10 | Les pages authentifiées interdisent la mise en cache par le navigateur ; les réponses portent l'en-tête X-Content-Type-Options. | Inspection des en-têtes | C |
| ENF-SEC-11 | L'application B se connecte avec un compte PostgreSQL limité à la lecture, écoute en local et n'expose aucune donnée d'authentification. | Écriture tentée avec ce compte : refusée par la base | O |
| ENF-SEC-12 | Les identifiants de connexion à la base ne figurent pas dans le code source versionné. | Revue du dépôt | O |

## 6.5 Ergonomie

| N° | Exigence | Vérification | Priorité |
|---|---|---|---|
| ENF-ERG-01 | Toute action courante est accessible en trois clics au plus depuis l'accueil. | Parcours des scénarios SD-1 à SD-3 | O |
| ENF-ERG-02 | Chaque ligne de liste montre la priorité, le statut et l'état SLA. | Inspection | O |
| ENF-ERG-03 | Un formulaire refusé est réaffiché avec la saisie conservée et un message en français près de chaque champ fautif. | Test TF-04 | O |
| ENF-ERG-04 | Chaque action aboutie affiche un message de confirmation après redirection. | Inspection | O |
| ENF-ERG-05 | Toutes les pages partagent un en-tête et un pied communs ; le menu dépend du rôle. | Inspection (E6) | O |
| ENF-ERG-06 | Une action interdite par le statut ou le rôle n'est pas affichée. | Fiche d'un même ticket vue par trois rôles | O |
| ENF-ERG-07 | Les dates sont affichées au format jj/mm/aaaa hh:mm dans le fuseau Africa/Tunis ; les durées en heures et minutes. | Inspection | O |

## 6.6 Accessibilité

| N° | Exigence | Vérification | Priorité |
|---|---|---|---|
| ENF-ACC-01 | Chaque champ de formulaire possède un libellé associé. | Inspection du code HTML | O |
| ENF-ACC-02 | Aucune information n'est portée par la couleur seule : statut, priorité et état SLA sont écrits en toutes lettres. | Affichage en niveaux de gris | O |
| ENF-ACC-03 | Toutes les fonctions sont utilisables au clavier, avec un ordre de tabulation logique et un focus visible. | Parcours sans souris | C |
| ENF-ACC-04 | Le contraste entre texte et fond atteint au moins 4,5 pour 1, niveau AA des WCAG 2.1. | Outil de mesure du contraste | C |
| ENF-ACC-05 | Les pages utilisent les éléments HTML sémantiques, déclarent la langue française et hiérarchisent leurs titres ; les tableaux ont des en-têtes de colonne. | Validation HTML | O |

## 6.8 Responsive design

| N° | Exigence | Vérification | Priorité |
|---|---|---|---|
| ENF-RSP-01 | La mise en page s'adapte de 360 à 1 920 pixels de large sans défilement horizontal de la page. | Outils du navigateur, trois largeurs | O |
| ENF-RSP-02 | Sous 768 pixels, les tableaux de liste masquent leurs colonnes secondaires ou défilent dans leur propre cadre. | Inspection à 360 pixels | O |
| ENF-RSP-03 | Sur écran tactile, les zones cliquables mesurent au moins 44 pixels de côté. | Inspection | C |
| ENF-RSP-04 | La mise en forme repose sur une feuille de style propre au projet, sans bibliothèque externe. | Revue du dépôt | O |

## 8.5 Service de reporting (application B)

L'application B expose cinq endpoints de lecture obligatoires, pour trois exigés (E11), et un sixième complémentaire. Tous répondent à la méthode GET, sans corps de requête.

| Adresse | Objet | Paramètres | Succès | Erreurs | Priorité |
|---|---|---|---|---|---|
| /indicateurs/synthese | Synthèse de la période | du, au | 200 | 400, 503 | O |
| /indicateurs/sla-par-priorite | Respect des engagements par priorité | du, au | 200 | 400, 503 | O |
| /indicateurs/charge-techniciens | Charge courante par technicien | equipeId, facultatif | 200 | 400, 503 | O |
| /tickets/a-risque | Tickets actifs à risque ou dépassés | equipeId, facultatif | 200 | 400, 503 | O |
| /sante | État du service et de sa connexion à la base | Aucun | 200 | 503 | O |
| /indicateurs/volumes-par-categorie | Volumes par catégorie et par type | du, au | 200 | 400, 503 | C |

| Paramètre | Format | Valeur par défaut | Contrôle |
|---|---|---|---|
| du | AAAA-MM-JJ | Trente jours avant aujourd'hui | Date valide |
| au | AAAA-MM-JJ | Aujourd'hui | Date valide, égale ou postérieure à du ; période de 366 jours au plus |
| equipeId | Entier | Toutes les équipes | Équipe existante |

La période va du début du jour `du` à la fin du jour `au`, dans le fuseau Africa/Tunis. Une période invalide renvoie 400 PERIODE_INVALIDE.

Réponse de /indicateurs/synthese :

```json
{
  "periode": { "du": "2026-12-01", "au": "2026-12-31" },
  "ticketsCrees": 42,
  "ticketsResolus": 35,
  "ticketsClos": 30,
  "ticketsAnnules": 2,
  "ticketsRouverts": 3,
  "stockOuvert": 9,
  "tauxRespectPriseEnCharge": 91.4,
  "tauxRespectResolution": 82.9,
  "delaiMoyenPriseEnChargeMin": 47,
  "delaiMoyenResolutionMin": 612
}
```

Réponse de /indicateurs/sla-par-priorite, avec une entrée par priorité, de CRITIQUE à BASSE, même sans ticket :

```json
[
  {
    "priorite": "CRITIQUE",
    "delaiCibleResolutionMin": 240,
    "ticketsResolus": 4,
    "resolusDansDelai": 3,
    "resolusHorsDelai": 1,
    "tauxRespectResolution": 75.0,
    "delaiMoyenResolutionMin": 205
  }
]
```

Réponse de /indicateurs/charge-techniciens :

```json
[
  {
    "technicienId": 5,
    "technicien": "Prénom Nom",
    "equipe": "Assistance de proximité",
    "affectes": 2,
    "enCours": 3,
    "enAttente": 1,
    "rouverts": 0,
    "chargeTotale": 6,
    "aRisque": 1,
    "depasses": 0
  }
]
```

Réponse de /tickets/a-risque, triée par minutes restantes croissantes ; une valeur négative mesure le retard :

```json
[
  {
    "reference": "TK-2026-000131",
    "titre": "Imprimante du deuxième étage hors service",
    "priorite": "MOYENNE",
    "statut": "EN_COURS",
    "equipe": "Assistance de proximité",
    "technicien": "Prénom Nom",
    "echeanceResolution": "2026-12-21T10:00:00Z",
    "minutesRestantes": -35,
    "etatResolution": "DEPASSE",
    "escalade": true
  }
]
```

Réponse de /sante :

```json
{ "statut": "UP", "base": "UP", "horodatage": "2026-12-20T09:15:00Z" }
```

Réponse de /indicateurs/volumes-par-categorie :

```json
[
  { "categorie": "Messagerie", "type": "INCIDENT", "tickets": 12, "part": 28.6 }
]
```

Les valeurs de ces exemples illustrent la structure ; elles ne décrivent aucune activité réelle.

## 8.6 Définition des indicateurs

| Indicateur | Définition |
|---|---|
| ticketsCrees | Tickets dont la date de création tombe dans la période |
| ticketsResolus | Tickets Résolu ou Clos dont la date de résolution tombe dans la période |
| ticketsClos | Tickets Clos dont la date de clôture tombe dans la période |
| ticketsAnnules | Tickets Annulé dont la date de clôture tombe dans la période |
| ticketsRouverts | Tickets créés dans la période et rouverts au moins une fois |
| stockOuvert | Tickets actifs à l'instant de l'appel, quelle que soit leur date de création |
| tauxRespectPriseEnCharge | Parmi les tickets pris en charge dans la période, pourcentage de ceux dont l'engagement est respecté |
| tauxRespectResolution | Parmi les tickets résolus dans la période, pourcentage de ceux dont l'engagement est respecté |
| delaiMoyenPriseEnChargeMin | Moyenne de la durée de prise en charge des tickets pris en charge dans la période |
| delaiMoyenResolutionMin | Moyenne de la durée nette de résolution des tickets résolus dans la période |
| chargeTotale | Tickets Affecté, En cours, En attente et Rouvert d'un technicien (RG-AFF-06) |
| aRisque, depasses | Tickets actifs non suspendus dans l'état correspondant à l'instant de l'appel (RG-ECH-02) |

Trois règles de calcul s'appliquent.

- Les tickets annulés n'entrent dans aucun taux ni aucune moyenne (RG-VIO-05).
- Un taux est arrondi à une décimale ; sans ticket au dénominateur, il vaut `null` et non zéro.
- Une moyenne est arrondie à la minute ; sans ticket, elle vaut `null`.

## 9.1 Principes communs

| Élément | Spécification |
|---|---|
| Gabarit | En-tête : nom de l'application, menu du rôle, nom et rôle de l'utilisateur, déconnexion. Zone de messages. Contenu. Pied de page commun |
| Messages | Confirmation, erreur ou information, toujours rédigés en toutes lettres ; affichés une seule fois après redirection |
| Formulaires | Envoi en POST ; un libellé par champ ; champs obligatoires signalés ; erreurs près des champs ; saisie conservée |
| Étiquettes | Priorité, statut et état SLA sont des libellés colorés : le texte porte l'information, la couleur l'appuie |
| Listes | Tableau paginé par 20, en-têtes de colonne, ligne « Aucun ticket » quand la liste est vide |
| Dates et durées | Dates au format jj/mm/aaaa hh:mm ; durées en heures et minutes, par exemple « 3 h 20 restantes » ou « retard de 1 h 05 » |
| Actions sensibles | L'annulation, la clôture d'office et la désactivation passent par une page de confirmation |

| Rôle | Entrées du menu |
|---|---|
| Demandeur | Accueil, Mes demandes, Nouveau ticket, Mon profil |
| Technicien | Accueil, Mes tickets, File de mon équipe, Mes demandes, Nouveau ticket, Mon profil |
| Responsable | Accueil, Supervision, Tous les tickets, Rapports, Mes demandes, Nouveau ticket, Mon profil |
| Administrateur | Accueil, Utilisateurs, Équipes, Catégories, Politiques SLA, Mes demandes, Nouveau ticket, Mon profil |

## 9.2 Inventaire des pages

| N° | Page | Adresse | Rôles | Priorité |
|---|---|---|---|---|
| PG-01 | Connexion | /connexion | Public | O |
| PG-02 | Accueil | /app/accueil | Tous | O |
| PG-03 | Liste des tickets | /app/tickets | Tous, contenu selon le rôle | O |
| PG-04 | Nouveau ticket | /app/tickets/nouveau | Tous | O |
| PG-05 | Fiche du ticket | /app/tickets/detail | Tous, selon le périmètre | O |
| PG-06 | Action sur un ticket | /app/tickets/action | Selon l'action | O |
| PG-07 | Supervision | /app/supervision | Responsable | O |
| PG-08 | Rapports SLA | /app/rapports | Responsable | C |
| PG-09 | Utilisateurs | /app/admin/utilisateurs | Administrateur | O |
| PG-10 | Équipes | /app/admin/equipes | Administrateur | C |
| PG-11 | Catégories | /app/admin/categories | Administrateur | C |
| PG-12 | Politiques SLA | /app/admin/politiques-sla | Administrateur | O |
| PG-13 | Mon profil | /app/profil | Tous | C |
| PG-14 | Pages d'erreur | Accès refusé, page introuvable, erreur interne | Tous | O |

## 9.3 Fiches des pages

### PG-01 — Connexion

| Rubrique | Spécification |
|---|---|
| Objectif | Authentifier l'utilisateur (CU-01) |
| Acteurs autorisés | Public |
| Informations affichées | Nom de l'application ; message d'échec ou d'expiration de session |
| Actions disponibles | Se connecter |
| Formulaire et champs | Adresse électronique ; mot de passe, masqué |
| Règles de validation | Deux champs obligatoires ; message unique en cas d'échec (ENF-SEC-07) |
| Comportements attendus | Succès : accueil, ou page demandée avant la connexion. Échec : formulaire réaffiché, adresse conservée, mot de passe vidé. Utilisateur déjà connecté : accueil |
| Liens de navigation | Vers PG-02 |

### PG-02 — Accueil

| Rubrique | Spécification |
|---|---|
| Objectif | Montrer à chaque rôle ce qui demande son attention (EF-SUP-01) |
| Acteurs autorisés | Tous |
| Informations affichées | Demandeur : demandes en cours, demandes résolues à valider, cinq dernières demandes. Technicien : tickets affectés, en cours, en attente et rouverts, ses tickets à risque et dépassés, taille de la file de son équipe. Responsable : tickets non affectés, à risque, dépassés et escaladés. Administrateur : comptes actifs par rôle, équipes, catégories |
| Actions disponibles | Ouvrir une liste ou un ticket ; déclarer un ticket |
| Formulaire et champs | Aucun |
| Règles de validation | Sans objet |
| Comportements attendus | Compteurs calculés à l'affichage ; chaque compteur mène à la liste filtrée correspondante |
| Liens de navigation | Vers PG-03, PG-04, PG-05, PG-07 |

### PG-03 — Liste des tickets

| Rubrique | Spécification |
|---|---|
| Objectif | Retrouver et ouvrir un ticket (EF-TIC-03 à EF-TIC-05, EF-AFF-02) |
| Acteurs autorisés | Tous, selon quatre vues : « Mes demandes » pour tous, « Mes tickets » et « File de mon équipe » pour le technicien, « Tous les tickets » pour le responsable |
| Informations affichées | Référence, titre, type, catégorie, priorité, statut, état SLA, échéance et temps restant, demandeur ou technicien selon la vue, marque d'escalade |
| Actions disponibles | Filtrer, rechercher, changer de page, ouvrir un ticket ; « M'attribuer » dans la file d'équipe |
| Formulaire et champs | Filtres envoyés en GET : statut, priorité ; en complément : catégorie, équipe, technicien, état SLA, texte recherché |
| Règles de validation | Valeur de filtre inconnue ignorée ; texte recherché de 100 caractères au plus ; numéro de page hors limites ramené à la dernière page |
| Comportements attendus | Tri selon RG-AFF-08 ; filtres conservés d'une page à l'autre ; 20 lignes par page |
| Liens de navigation | Vers PG-05 et PG-04 |

### PG-04 — Nouveau ticket

| Rubrique | Spécification |
|---|---|
| Objectif | Déclarer un incident ou une demande (CU-02) |
| Acteurs autorisés | Tous |
| Informations affichées | Aide au choix de la catégorie ; explication des deux questions de qualification |
| Actions disponibles | Enregistrer ; abandonner la saisie |
| Formulaire et champs | Titre ; description ; catégorie, dans une liste groupée par type ; « Qui est touché ? » ; « À quel point le travail est-il bloqué ? » ; en complément, collaborateur concerné pour un agent de support |
| Règles de validation | RG-TIC-02 ; catégorie active ; une réponse à chaque question |
| Comportements attendus | La priorité n'est pas saisie. Après enregistrement : fiche du ticket avec la référence, la priorité et les échéances. En cas d'erreur : saisie conservée |
| Liens de navigation | Vers PG-05 après succès ; vers PG-03 après abandon |

Les deux questions traduisent l'impact et l'urgence en termes courants (EF-QUA-03).

| Question | Réponse proposée | Valeur enregistrée |
|---|---|---|
| Qui est touché ? | Moi seulement | Impact FAIBLE |
| Qui est touché ? | Plusieurs personnes | Impact MOYEN |
| Qui est touché ? | Tout un service, un site ou une application partagée | Impact ELEVE |
| À quel point le travail est-il bloqué ? | Je peux continuer à travailler | Urgence FAIBLE |
| À quel point le travail est-il bloqué ? | Je travaille difficilement ou par un autre moyen | Urgence MOYENNE |
| À quel point le travail est-il bloqué ? | Le travail est arrêté | Urgence ELEVEE |

### PG-05 — Fiche du ticket

| Rubrique | Spécification |
|---|---|
| Objectif | Tout savoir d'un ticket et agir sur lui (EF-TIC-06) |
| Acteurs autorisés | Demandeur du ticket, techniciens de l'équipe, responsable |
| Informations affichées | Bandeau : référence, titre, type, priorité, statut, marque d'escalade. Qualification : catégorie, impact, urgence, demandeur et son service, équipe, technicien. Engagements : pour la prise en charge et la résolution, échéance, temps restant ou retard, état ; durée cumulée des suspensions ; motif d'attente en cours. Description. Fil des échanges. Solution, si le ticket est résolu. Pour le support seulement : notes internes, interventions avec temps total, historique |
| Actions disponibles | Actions du tableau PG-06 permises par le statut et le rôle ; ajouter un commentaire ; ajouter une intervention |
| Formulaire et champs | Commentaire : texte, et case « Note interne » pour le support. Intervention : type, début, durée en minutes, compte rendu |
| Règles de validation | RG-COM-01 à RG-COM-03 ; RG-INT-01 à RG-INT-03 |
| Comportements attendus | Seules les actions permises sont affichées (RG-STA-06). La fiche porte la version du ticket, renvoyée avec chaque action (RG-TIC-08). Un ticket hors périmètre affiche la page introuvable |
| Liens de navigation | Vers PG-06 ; retour à la liste d'origine |

### PG-06 — Action sur un ticket

| Rubrique | Spécification |
|---|---|
| Objectif | Saisir les informations exigées par une action du cycle de vie |
| Acteurs autorisés | Selon l'action (tableau ci-dessous) |
| Informations affichées | Rappel du ticket : référence, titre, statut ; conséquence de l'action |
| Actions disponibles | Confirmer ; renoncer |
| Formulaire et champs | Selon l'action (tableau ci-dessous) |
| Règles de validation | Selon l'action (tableau ci-dessous) |
| Comportements attendus | Le service refait tous les contrôles. Succès : fiche du ticket avec un message. Refus : formulaire réaffiché avec la saisie. Conflit de version : message de RG-TIC-08. Action non permise : page d'accès refusé |
| Liens de navigation | Vers PG-05 |

| Action | Acteur | Champs | Validation |
|---|---|---|---|
| Affecter, réaffecter | Responsable | Technicien, dans une liste indiquant équipe et charge | Obligatoire ; RG-AFF-02, RG-AFF-09 |
| M'attribuer | Technicien de l'équipe | Aucun | RG-AFF-04, RG-AFF-09 |
| Prendre en charge, reprendre | Technicien affecté | Aucun | Statut attendu |
| Mettre en attente | Technicien affecté | Motif ; message au demandeur | RG-STA-05 |
| Résoudre | Technicien affecté | Solution ; motif de dépassement si le délai est dépassé | Solution de 20 à 4 000 caractères ; RG-INT-05 ; RG-VIO-03 |
| Confirmer | Demandeur | Note de 1 à 5, facultative | Entier de 1 à 5 |
| Contester | Demandeur | Motif | RG-CLO-04 |
| Retirer, annuler | Demandeur, responsable | Motif ; précision facultative | RG-CLO-09 |
| Requalifier | Technicien affecté, responsable | Catégorie, impact, urgence, motif | RG-PRI-05 |
| Transférer | Technicien affecté, responsable | Équipe cible, motif | RG-ESC-01 |
| Escalader | Technicien affecté | Motif | RG-ESC-02, RG-ESC-04 |
| Lever l'escalade | Responsable | Décision | RG-ESC-05 |
| Clôturer d'office | Responsable | Aucun | RG-CLO-07 |

### PG-07 — Supervision

| Rubrique | Spécification |
|---|---|
| Objectif | Repérer ce qui demande une décision (CU-09) |
| Acteurs autorisés | Responsable |
| Informations affichées | Compteurs des tickets actifs par statut et par priorité. Files : escaladés, en retard de prise en charge, à risque, dépassés, non affectés, résolus dont la validation est échue. Charge par technicien : affectés, en cours, en attente, rouverts, total, à risque, dépassés. Politiques SLA en vigueur, en lecture |
| Actions disponibles | Ouvrir un ticket ; affecter ; clôturer d'office |
| Formulaire et champs | Filtre par équipe, envoyé en GET |
| Règles de validation | Équipe existante |
| Comportements attendus | Tout est calculé à l'affichage. Les escaladés figurent en tête. Chaque file est triée par échéance croissante et limitée à 20 lignes, avec un lien vers la liste complète |
| Liens de navigation | Vers PG-05, PG-06, PG-03, PG-08 |

### PG-08 — Rapports SLA

| Rubrique | Spécification |
|---|---|
| Objectif | Lire les indicateurs d'une période (CU-12) |
| Acteurs autorisés | Responsable |
| Informations affichées | Synthèse de la période ; respect par priorité ; charge par technicien ; date et heure du calcul |
| Actions disponibles | Changer la période |
| Formulaire et champs | Date de début ; date de fin |
| Règles de validation | Dates valides ; début antérieur ou égal à la fin ; 366 jours au plus |
| Comportements attendus | Données lues dans l'application B à chaque affichage. Sans réponse de B en 3 secondes : message « Service de reporting indisponible », sans erreur technique. Un taux sans valeur s'affiche par un tiret |
| Liens de navigation | Vers PG-07 |

### PG-09 — Utilisateurs

| Rubrique | Spécification |
|---|---|
| Objectif | Gérer les comptes (CU-10) |
| Acteurs autorisés | Administrateur |
| Informations affichées | Liste : nom, prénom, adresse, rôle, équipe, état, dernière connexion |
| Actions disponibles | Créer, modifier, activer, désactiver ; en complément, réinitialiser le mot de passe |
| Formulaire et champs | Nom, prénom, adresse électronique, rôle, équipe si le rôle est Technicien, service, téléphone, mot de passe initial à la création |
| Règles de validation | RG-REF-01 à RG-REF-04, RG-REF-08, RG-AFF-07 ; nom et prénom de 1 à 60 caractères |
| Comportements attendus | Le mot de passe n'est jamais réaffiché. La désactivation demande une confirmation ; elle est refusée avec le nombre de tickets actifs si le technicien en a |
| Liens de navigation | Vers PG-02 |

### PG-10 — Équipes

| Rubrique | Spécification |
|---|---|
| Objectif | Gérer les équipes de support (EF-ADM-03) |
| Acteurs autorisés | Administrateur |
| Informations affichées | Liste : nom, niveau, nombre de techniciens actifs, état |
| Actions disponibles | Créer, modifier, désactiver |
| Formulaire et champs | Nom, description, niveau |
| Règles de validation | Nom unique de 2 à 80 caractères ; niveau 1 ou 2 ; RG-REF-06 |
| Comportements attendus | La désactivation refusée indique ce qui la bloque : techniciens, tickets actifs ou catégories |
| Liens de navigation | Vers PG-02 |

### PG-11 — Catégories

| Rubrique | Spécification |
|---|---|
| Objectif | Gérer les catégories depuis l'interface (EF-ADM-04) |
| Acteurs autorisés | Administrateur |
| Informations affichées | Liste : nom, type, équipe par défaut, état, nombre de tickets |
| Actions disponibles | Créer, modifier, désactiver |
| Formulaire et champs | Nom, description, type, équipe par défaut |
| Règles de validation | Celles de l'API (8.3) |
| Comportements attendus | La page et l'API appellent le même service : les règles et les messages sont identiques |
| Liens de navigation | Vers PG-02 |

### PG-12 — Politiques SLA

| Rubrique | Spécification |
|---|---|
| Objectif | Ajuster les engagements de service (EF-ADM-05) |
| Acteurs autorisés | Administrateur |
| Informations affichées | Quatre lignes : priorité, délai de prise en charge, délai de résolution, seuil d'alerte, date de modification |
| Actions disponibles | Modifier une politique |
| Formulaire et champs | Délai de prise en charge en minutes ; délai de résolution en minutes ; seuil d'alerte en pourcentage |
| Règles de validation | RG-SLA-09 |
| Comportements attendus | Ni création ni suppression (RG-REF-07). Un message rappelle que les tickets existants conservent leurs délais (RG-SLA-02) |
| Liens de navigation | Vers PG-02 |

### PG-13 — Mon profil

| Rubrique | Spécification |
|---|---|
| Objectif | Consulter son compte et changer son mot de passe (EF-AUT-05) |
| Acteurs autorisés | Tous |
| Informations affichées | Nom, prénom, adresse, rôle, équipe, service, en lecture |
| Actions disponibles | Changer le mot de passe |
| Formulaire et champs | Mot de passe actuel ; nouveau mot de passe ; confirmation |
| Règles de validation | Mot de passe actuel exact ; RG-REF-02 ; nouveau différent de l'actuel ; confirmation identique |
| Comportements attendus | Après succès, message de confirmation ; la session reste ouverte |
| Liens de navigation | Vers PG-02 |

### PG-14 — Pages d'erreur

| Rubrique | Spécification |
|---|---|
| Objectif | Informer sans exposer de détail technique (ENF-SEC-09) |
| Acteurs autorisés | Tous |
| Informations affichées | Accès refusé (403) ; page ou ticket introuvable (404) ; erreur inattendue (500) |
| Actions disponibles | Revenir à l'accueil |
| Formulaire et champs | Aucun |
| Règles de validation | Sans objet |
| Comportements attendus | Gabarit commun ; aucune trace d'exécution ; l'erreur est journalisée côté serveur |
| Liens de navigation | Vers PG-02, ou PG-01 si la session a expiré |

## 10.2 Jeu de données de démonstration

Le script `04_demonstration.sql` charge dix comptes, trois équipes, huit catégories et quarante tickets. Les dates sont calculées à partir de l'instant du chargement, pour que les états SLA restent significatifs le jour de la soutenance.

| Compte | Rôle | Équipe | Usage en démonstration |
|---|---|---|---|
| admin@helpdesk.example | Administrateur | Aucune | Comptes, politiques SLA, API |
| responsable@helpdesk.example | Responsable | Aucune | Supervision, affectation, arbitrage |
| tech.proximite1@helpdesk.example | Technicien | Assistance de proximité | Traitement nominal |
| tech.proximite2@helpdesk.example | Technicien | Assistance de proximité | Concurrence, réaffectation |
| tech.reseau@helpdesk.example | Technicien | Réseau et systèmes | Transfert |
| tech.applications@helpdesk.example | Technicien | Applications métier | Charge |
| demandeur1@helpdesk.example à demandeur4@helpdesk.example | Demandeur | Aucune | Déclaration, validation, contestation, cloisonnement |

| Catégorie | Type | Équipe par défaut |
|---|---|---|
| Poste de travail | Incident | Assistance de proximité, niveau 1 |
| Impression | Incident | Assistance de proximité, niveau 1 |
| Réseau et Wi-Fi | Incident | Réseau et systèmes, niveau 2 |
| Messagerie | Incident | Applications métier, niveau 2 |
| Application métier | Incident | Applications métier, niveau 2 |
| Compte et accès | Demande | Assistance de proximité, niveau 1 |
| Installation de logiciel | Demande | Assistance de proximité, niveau 1 |
| Matériel | Demande | Assistance de proximité, niveau 1 |

| Situation des tickets | Nombre | Sert à montrer |
|---|---|---|
| Nouveau, dans les délais | 4 | File d'équipe, affectation |
| Nouveau, prise en charge en retard | 2 | File « en retard de prise en charge » |
| Affecté | 3 | Prise en charge |
| En cours, dans les délais | 5 | Traitement, interventions |
| En cours, à risque | 3 | File « à risque » |
| En cours, dépassé | 2 | File « dépassés », escalade |
| En attente | 3 | Suspension, reprise |
| Rouvert | 2 | Réouverture, dont un ticket escaladé |
| Résolu, validation en cours | 3 | Confirmation, contestation |
| Résolu, validation échue | 1 | Clôture d'office |
| Clos, engagement respecté | 8 | Indicateurs |
| Clos, engagement non respecté | 2 | Indicateurs, violations |
| Annulé | 2 | Exclusion des indicateurs |
| **Total** | **40** | Quatre priorités et deux types représentés |

Chaque ticket porte les commentaires, les interventions et l'historique cohérents avec son statut. Un script facultatif `05_volume.sql` ajoute 1 000 tickets pour les mesures de performance du chapitre 6.2.

## 10.3 Tests unitaires des calculs

| Composant | Cas à couvrir | Règles |
|---|---|---|
| Matrice de priorité | Les neuf combinaisons d'impact et d'urgence | RG-PRI-03 |
| Calcul des échéances | Échéances et date d'alerte de chaque priorité ; exemple chiffré du chapitre 4.8 ; arrondi à la minute | RG-SLA-03 à RG-SLA-05, RG-SLA-10 |
| Suspension | Une suspension ; deux suspensions successives ; réouverture après résolution | RG-SLA-06, RG-SLA-07, RG-CLO-05 |
| État SLA | Les sept cas du tableau Résolution et les cinq cas du tableau Prise en charge ; instant égal à l'échéance, instant égal à la date d'alerte | RG-ECH-02, RG-ECH-03 |
| Constats | Prise en charge et résolution avant l'échéance, à l'échéance exacte, après l'échéance | RG-VIO-01, RG-VIO-02 |
| Machine à états | Les quinze transitions acceptées ; pour chaque statut, les transitions refusées ; acteur non autorisé | RG-STA-01, RG-STA-02 |
| Politique SLA | Chaque contrainte de cohérence | RG-SLA-09 |
| Référence | Format TK-AAAA-NNNNNN | RG-TIC-03 |

## 10.4 Tests fonctionnels

Les tests TF-01 à TF-32 couvrent le périmètre obligatoire ; TF-33 à TF-36 couvrent des fonctions complémentaires.

| N° | Objet | Profil | Étapes | Résultat attendu | Couvre |
|---|---|---|---|---|---|
| TF-01 | Connexion réussie | Demandeur | Saisir des identifiants valides | Accueil du rôle | EF-AUT-01 |
| TF-02 | Connexion refusée | Aucun | Essayer un mot de passe faux, un compte inconnu, un compte inactif | Même message, aucun accès | ENF-SEC-07 |
| TF-03 | Accès par rôle | Demandeur | Ouvrir l'adresse des utilisateurs puis celle de la supervision | Page d'accès refusé | EF-AUT-03, E10 |
| TF-04 | Déclaration invalide | Demandeur | Valider avec un titre de 3 caractères et sans catégorie | Formulaire réaffiché, saisie conservée, deux messages | RG-TIC-02, ENF-ERG-03 |
| TF-05 | Déclaration valide | Demandeur | Catégorie Messagerie, service entier touché, travail arrêté | Ticket Nouveau, priorité Critique, équipe Applications métier, échéances à 30 minutes et 4 heures | RG-TIC-04, RG-PRI-03, RG-SLA-03, RG-SLA-04 |
| TF-06 | Cloisonnement | Demandeur 2 | Ouvrir par sa référence la fiche d'un ticket du demandeur 1 | Page introuvable | RG-TIC-07, ENF-SEC-03 |
| TF-07 | File d'équipe | Technicien | Ouvrir « File de mon équipe » | Seuls les tickets Nouveau de son équipe, triés par échéance | RG-AFF-08 |
| TF-08 | Affectation | Responsable | Affecter un ticket Nouveau | Statut Affecté, ligne d'historique AFFECTATION | T2, RG-TRA-01 |
| TF-09 | Prise en charge | Technicien affecté | Prendre en charge avant l'échéance | Statut En cours, engagement de prise en charge respecté | T4, RG-VIO-01 |
| TF-10 | Attribution concurrente | Deux techniciens | S'attribuer le même ticket depuis deux navigateurs | La seconde action est refusée ; un seul technicien | RG-TIC-08, ENF-FIA-02 |
| TF-11 | Suspension et reprise | Technicien | Mettre en attente, attendre 2 minutes, reprendre | Échéance de résolution reculée de 2 minutes ; suspension cumulée de 2 minutes | RG-SLA-07 |
| TF-12 | Mise en attente sans message | Technicien | Valider sans message | Refus | RG-STA-05 |
| TF-13 | Résolution sans intervention | Technicien | Résoudre un ticket sans intervention | Refus avec message | RG-INT-05 |
| TF-14 | Intervention et résolution | Technicien | Ajouter une intervention de 30 minutes, puis résoudre | Statut Résolu, temps passé de 30 minutes, constat de résolution, solution visible du demandeur | T8, RG-VIO-02, RG-COM-05 |
| TF-15 | Note interne | Technicien puis demandeur | Rédiger une note interne ; ouvrir la fiche comme demandeur | Note invisible du demandeur | RG-COM-02 |
| TF-16 | Confirmation | Demandeur | Confirmer la résolution | Statut Clos, plus aucune action proposée | T9, RG-STA-03 |
| TF-17 | Contestation | Demandeur | Contester avec un motif | Statut Rouvert, même technicien, une réouverture, motif dans le fil | T11, RG-CLO-04 |
| TF-18 | Clôture d'office | Responsable | Clôturer le ticket résolu échu ; essayer sur un ticket non échu | Le premier est clos ; le second est refusé | T10, RG-CLO-07 |
| TF-19 | Transition interdite | Technicien | Envoyer à la main la requête de résolution sur un ticket Affecté | Refus, ticket inchangé | RG-STA-01 |
| TF-20 | Action d'un tiers | Technicien non affecté | Envoyer la requête de mise en attente sur le ticket d'un collègue | Refus | RG-STA-02 |
| TF-21 | Files de la supervision | Responsable | Ouvrir la supervision | Les tickets du jeu de données figurent dans les files prévues au chapitre 10.2 | RG-ECH-05 |
| TF-22 | Charge par technicien | Responsable | Comparer la charge affichée au jeu de données | Valeurs identiques | RG-AFF-06 |
| TF-23 | Politique SLA | Administrateur puis demandeur | Porter à 600 minutes le délai de résolution de la priorité Haute ; déclarer un ticket de priorité Haute | Échéance du nouveau ticket à 10 heures ; tickets existants inchangés | RG-SLA-02 |
| TF-24 | Politique incohérente | Administrateur | Saisir un délai de résolution inférieur au délai de prise en charge | Refus | RG-SLA-09 |
| TF-25 | Gestion des comptes | Administrateur | Créer un technicien ; désactiver un technicien qui a des tickets actifs | Création réussie ; désactivation refusée | RG-REF-03, RG-AFF-07 |
| TF-26 | Mot de passe haché | Aucun | Lire la colonne mot_de_passe_hash en SQL | Empreinte BCrypt, aucun mot de passe en clair | E10, ENF-SEC-01 |
| TF-27 | Protection XSS | Demandeur | Déclarer un ticket dont le titre contient une balise de script | Le texte s'affiche tel quel, aucun script ne s'exécute | E10, ENF-SEC-05 |
| TF-28 | Requêtes paramétrées | Tous | Rechercher un texte contenant une apostrophe et un point-virgule | Recherche sans erreur ni effet de bord | E10, ENF-SEC-04 |
| TF-29 | Annulation de transaction | Demandeur | Retirer temporairement au compte de l'application le droit d'ajout sur historique_ticket, puis déclarer un ticket | Message d'erreur ; ni ticket ni historique en base | E8, ENF-FIA-01 |
| TF-30 | Session | Demandeur | Se déconnecter, puis revenir en arrière dans le navigateur | Retour à la connexion | ENF-SEC-06 |
| TF-31 | Indépendance de B | Demandeur | Arrêter l'application B, puis utiliser l'application A | L'application A fonctionne | ENF-FIA-04 |
| TF-32 | Lecture seule de B | Aucun | Tenter une écriture SQL avec le compte helpdesk_lecture | Refus de la base | ENF-SEC-11 |
| TF-33 | Requalification | Technicien | Passer l'urgence de Faible à Élevée | Priorité et échéances recalculées depuis la création | RG-PRI-06 |
| TF-34 | Transfert | Technicien | Transférer vers l'équipe Réseau et systèmes | Statut Nouveau, équipe cible, aucun technicien, échéances inchangées | T13, RG-ESC-01 |
| TF-35 | Escalade | Technicien puis responsable | Escalader ; lever l'escalade avec une décision | Marque posée puis retirée ; deux lignes d'historique | RG-ESC-02, RG-ESC-05 |
| TF-36 | Deuxième réouverture | Demandeur | Contester une seconde fois le même ticket | Ticket escaladé automatiquement | RG-CLO-06 |

## 10.6 Scénarios de démonstration

Les six scénarios tiennent en quinze minutes et montrent quatre profils, pour deux exigés (E12). La durée accordée à la soutenance reste à confirmer.

| N° | Scénario | Profils | Déroulement | Ce qui est démontré | Durée |
|---|---|---|---|---|---|
| SD-1 | Parcours d'un incident critique | Demandeur, Responsable, Technicien | Déclaration ; priorité et échéances calculées ; affectation ; prise en charge ; intervention ; résolution ; confirmation | Processus P1, servlets, JSP, transactions, historique | 5 min |
| SD-2 | Tenue des engagements | Technicien, Responsable, Administrateur | Files à risque et dépassés ; mise en attente puis reprise avec échéance reculée ; modification d'une politique SLA | Règles SLA, requêtes JPQL, paramétrage | 3 min |
| SD-3 | Contestation | Demandeur | Contestation d'une résolution ; ticket rouvert chez le même technicien | Cycle de vie contrôlé | 1 min |
| SD-4 | Sécurité | Demandeur | Accès refusé à l'administration ; ticket d'autrui introuvable ; balise de script neutralisée ; empreinte BCrypt en base | Filtre, rôles, XSS, BCrypt (E10) | 2 min |
| SD-5 | API REST de l'application A | Client REST | REQ-01, REQ-06, REQ-07, REQ-09, REQ-11, REQ-10 | Ressource complète et codes HTTP (E9) | 2 min |
| SD-6 | Application B | Client REST | REQ-12 à REQ-15 ; résolution d'un ticket dans A, puis nouvel appel | Spring Boot, Spring Data JPA, base partagée (E11) | 2 min |
