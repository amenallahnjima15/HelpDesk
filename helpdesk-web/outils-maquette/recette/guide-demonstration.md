# Guide de démonstration de la maquette

Déroulé de la soutenance sur la maquette frontend : SD-1 à SD-4 et la partie maquette de SD-6, dans les durées du 10.6 (13 minutes). SD-5 (API REST de l'application A, 2 minutes) est hors maquette. Les mêmes parcours sont automatisés par `npm run recette` (scenarios.mjs) ; leurs captures de référence sont dans `target/captures/etape-17` et `target/captures/etape-18`.

Installation et lancement : section « Maquette frontend » du [README](../../../README.md).

## Liste de contrôle avant la démonstration

Points de la liste 10.7 du cahier complet utiles à la maquette, adaptés.

| Point | Comment | Fait |
|---|---|---|
| Serveur lancé | `npm run dev` dans `helpdesk-web`, puis http://localhost:5173/connexion | ☐ |
| Données réinitialisées le jour même | Panneau « Démonstration » > Données > « Réinitialiser les données ». Les dates du jeu partent de l'instant du chargement : sans cela, les files « à risque » et « dépassés » ne sont plus celles prévues | ☐ |
| Deux fenêtres côte à côte pour deux rôles | Deux fenêtres **du même navigateur** (Chrome ou Edge), une par rôle. Chaque onglet a sa propre session ; les données sont partagées par le navigateur. Deux navigateurs différents auraient chacun leurs propres données (écart connu, guide de transposition C6) | ☐ |
| Comptes prêts | Fenêtre 1 : demandeur1@helpdesk.example ; fenêtre 2 : responsable@helpdesk.example ; mot de passe `Demo2026`. Le panneau « Changer de compte » connecte sans saisie | ☐ |
| Pannes désactivées | Panneau > Pannes : « Serveur », « Rapports » et « Rapports lents » décochées | ☐ |
| Fonctions complémentaires montrées | Panneau > Affichage : « Montrer les fonctions complémentaires (C) » cochée | ☐ |
| Horloge à l'heure réelle | Panneau > Horloge : « Revenir à l'heure réelle » | ☐ |
| Aucune dépendance à Internet | La maquette ne charge aucune ressource externe (contrôlé par `npm run verifier`) : la démonstration fonctionne hors connexion | ☐ |
| Enregistrement vidéo de secours | Conseillé : enregistrer la veille un passage complet, à montrer si le poste fait défaut | ☐ |
| Zoom et thème | Zoom du navigateur à 100 % ; thème clair, sauf si la salle est sombre | ☐ |

## Déroulé minute par minute

Fenêtre 1 à gauche, fenêtre 2 à droite. Les références des tickets sont celles du jeu du 10.2 ; le ticket déclaré en SD-1 reçoit la référence suivante (TK-2026-000041 sur des données réinitialisées).

### SD-1 — Parcours d'un incident critique (0:00 à 5:00)

| Temps | Compte | Page | Action | Ce qui doit être vu | Phrase d'explication |
|---|---|---|---|---|---|
| 0:00 | demandeur1 (F1) | /app/tickets/nouveau | Titre « Application de facturation inaccessible pour tous », une description, catégorie Application métier, « Tout un service… », « Le travail est arrêté » | Aperçu : priorité Critique | « La priorité n'est pas saisie : elle découle de l'impact et de l'urgence ; le serveur la recalcule. » |
| 0:45 | demandeur1 (F1) | Fiche du nouveau ticket | Enregistrer | Message avec la référence ; statut Nouveau ; échéances à +30 min et +4 h ; équipe Applications métier | « La politique SLA de la priorité fixe les deux échéances dès la création. » |
| 1:30 | responsable (F2) | /app/supervision, puis PG-06 « Affecter » | Ouvrir le ticket dans « Non affectés », Affecter, choisir Salma Dridi (charge affichée) | Statut Affecté ; message « Ticket affecté à Salma Dridi. » | « L'affectation passe par une page de confirmation ; la charge vient de la requête Q11. » |
| 2:15 | tech.applications (F2, panneau « Changer de compte ») | Fiche du ticket | « Prendre en charge » | Statut En cours ; engagement de prise en charge « Respecté » | « Le constat de prise en charge est figé à cet instant. » |
| 3:00 | tech.applications (F2) | Fiche, onglet Interventions | Ajouter une intervention : À distance, 45 min, compte rendu | Temps total 45 min dans l'onglet | « Sans intervention, la résolution est refusée (RG-INT-05). » |
| 3:45 | tech.applications (F2) | PG-06 « Résoudre » | Saisir la solution, confirmer | Statut Résolu ; constat de résolution | « Chaque action écrit une ligne d'historique, dans une seule transaction. » |
| 4:30 | demandeur1 (F1) | Fiche du ticket (rafraîchie) | PG-06 « Confirmer », note 5 | Statut Clos ; plus aucune action proposée | « Le demandeur valide ; le cycle de vie est terminé. » |

### SD-2 — Tenue des engagements (5:00 à 8:00)

| Temps | Compte | Page | Action | Ce qui doit être vu | Phrase d'explication |
|---|---|---|---|---|---|
| 5:00 | tech.proximite1 (F1) | Accueil, compteur « À risque », puis /app/tickets?vue=mes-tickets&etatSla=A_RISQUE | Ouvrir la liste depuis le compteur | Ses tickets à risque, jauge et état « À risque » | « Un compteur ouvre exactement la liste qu'il compte. » |
| 5:30 | responsable (F2) | /app/supervision | Parcourir les files | Escaladés en tête, retard de prise en charge, à risque, dépassés, non affectés, validations échues ; charge par technicien | « Tout est calculé à l'affichage, à partir des échéances. » |
| 6:15 | tech.proximite1 (F1) | Fiche TK-2026-000021, puis PG-06 « Mettre en attente » | Motif « Information du demandeur », message au demandeur | Statut En attente ; état SLA Suspendu | « Pendant l'attente, le délai de résolution est suspendu. » |
| 6:45 | tech.proximite1 (F1) | Panneau > Horloge, puis la fiche | « +15 min », puis « Reprendre » | Échéance de résolution reculée de 15 min ; suspensions cumulées augmentées de 15 min | « L'horloge de démonstration remplace l'attente réelle. » |
| 7:15 | admin (F2, panneau) | /app/admin/politiques-sla, ligne Basse, « Modifier » | Délai de résolution 4 320 min, enregistrer | Message de confirmation ; rappel que les tickets existants gardent leurs délais | « Les engagements sont paramétrables ; les tickets en cours ne changent pas (RG-SLA-02). » |

### SD-3 — Contestation (8:00 à 9:00)

| Temps | Compte | Page | Action | Ce qui doit être vu | Phrase d'explication |
|---|---|---|---|---|---|
| 8:00 | demandeur1 (F1) | Fiche TK-2026-000025 (Résolu) | Ouvrir la fiche | Solution visible, actions Confirmer et Contester | « Le demandeur a sept jours pour valider. » |
| 8:20 | demandeur1 (F1) | PG-06 « Contester » | Motif « L'erreur de sauvegarde est revenue la nuit suivante. » | Statut Rouvert ; même technicien ; une réouverture ; motif dans le fil | « La machine à états n'autorise que les transitions du 4.5. » |

### SD-4 — Sécurité (9:00 à 11:00)

| Temps | Compte | Page | Action | Ce qui doit être vu | Phrase d'explication |
|---|---|---|---|---|---|
| 9:00 | demandeur1 (F1) | /app/admin/utilisateurs, tapée dans la barre d'adresse | Ouvrir | Page « Accès refusé » (403) | « Le filtre d'authentification contrôle le rôle sur chaque adresse. » |
| 9:30 | demandeur1 (F1) | /app/tickets/detail?ref=TK-2026-000021 | Ouvrir le ticket d'un autre demandeur | Page introuvable (404) | « Un ticket hors périmètre n'existe pas pour l'utilisateur. » |
| 10:00 | demandeur1 (F1) | /app/tickets/nouveau | Titre `<script>window.x = 1</script> Imprimante`, catégorie Impression, enregistrer | Le titre s'affiche tel quel ; aucun script exécuté | « Toute donnée est affichée comme du texte : c:out dans les JSP. » |
| 10:40 | — | — | Expliquer | — | « L'empreinte BCrypt en base sera montrée dans l'application A (TF-26) : la maquette garde les mots de passe en clair. » |

### SD-6 — Application B, partie maquette (11:00 à 13:00)

| Temps | Compte | Page | Action | Ce qui doit être vu | Phrase d'explication |
|---|---|---|---|---|---|
| 11:00 | responsable (F2) | /app/rapports | Lire la période par défaut | Synthèse, respect par priorité, charge par technicien, date du calcul | « Ces indicateurs sont lus dans l'application B, en lecture seule. » |
| 11:40 | tech.proximite1 (F1) | PG-06 « Résoudre » sur TK-2026-000023 | Solution « Câble réseau du poste remplacé ; connexion vérifiée. » | Statut Résolu | « La résolution est écrite dans la base partagée. » |
| 12:20 | responsable (F2) | /app/rapports, rechargée | Comparer | Tickets résolus +1 ; stock ouvert −1 ; charge du technicien −1 | « Au nouvel appel, B relit la base : les indicateurs suivent. Les appels REST REQ-12 à REQ-15 seront montrés avec l'application B réelle. » |

## Si quelque chose échoue pendant la démonstration

| Symptôme | Que faire |
|---|---|
| Message « Le service est momentanément indisponible. Réessayez dans un instant. » | Panneau > Pannes : décocher « Serveur », puis renvoyer le formulaire (la saisie est gardée) |
| « Service de reporting indisponible » sur les rapports | Panneau > Pannes : décocher « Rapports » et « Rapports lents », puis recharger |
| Files ou états SLA inattendus, ticket déjà traité | Panneau > Données > « Réinitialiser les données », puis Horloge > « Revenir à l'heure réelle » ; reprendre au début du scénario |
| Action, menu ou page complémentaire absents (Rapports, Équipes, Catégories, Requalifier…) | Panneau > Affichage : cocher « Montrer les fonctions complémentaires (C) » |
| Retour à la page de connexion | Session expirée après 30 minutes d'inactivité : se reconnecter (panneau « Changer de compte ») |
| Page blanche ou navigateur bloqué | Changer de navigateur (Chrome ou Edge), réinitialiser les données, reconnecter les deux fenêtres |
| Poste inutilisable | Passer l'enregistrement vidéo de secours |
