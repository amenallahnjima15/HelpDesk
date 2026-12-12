# Guide de lancement et de test — maquette HelpDesk SLA

Ce guide permet de lancer la maquette, de se connecter avec chaque rôle, de parcourir toutes les pages et de tester chaque fonction, sans lire le code.

- Version décrite : tag `maquette-frontend-1.0` (étape 18), branche `main`.
- Commandes, comptes et pages vérifiés le 10/12/2026 sur le poste de développement (Windows 11, Node.js 26.14.0, Chrome 158).
- Toute information non vérifiée porte la mention « non vérifié ».

Sommaire :

1. [Informations générales](#1-informations-générales)
2. [Installation et lancement](#2-installation-et-lancement)
3. [Comptes de connexion](#3-comptes-de-connexion)
4. [Navigation par rôle](#4-navigation-par-rôle)
5. [Scénarios de test](#5-scénarios-de-test)
6. [Données de test](#6-données-de-test)
7. [Problèmes fréquents et solutions](#7-problèmes-fréquents-et-solutions)
8. [Checklist finale de recette](#8-checklist-finale-de-recette)
9. [Annexes](#9-annexes)

---

## 1. Informations générales

### 1.1 Le projet

| Élément | Valeur |
|---|---|
| Nom | HelpDesk SLA : gestion des incidents informatiques et suivi des engagements de service (SLA) |
| Cadre | Projet de fin de semestre JEE, ESEN Manouba, 2026-2027 |
| Phase actuelle | Maquette du frontend, terminée (18 étapes, tag `maquette-frontend-1.0`) |
| Phase suivante | Application Java/JEE (Servlets, JSP, JSTL, JPA, PostgreSQL), selon [docs/transposition-jsp.md](docs/transposition-jsp.md) |

### 1.2 Technologies réellement utilisées

| Technologie | Rôle dans la maquette |
|---|---|
| HTML | Une page par future JSP, sous `helpdesk-web/src/main/webapp/WEB-INF/vues/` |
| CSS | Feuilles de style du projet, jetons de design dans `jetons.css` |
| JavaScript (modules ES) | Contrôleurs de pages, services simulés, règles métier, données |
| Node.js | Serveur de développement local et tests (`node:test`) seulement |
| Dépendances | Aucune : aucun paquet npm, aucune bibliothèque, aucun CDN. Pas de `npm install` |

### 1.3 Il n'y a pas de backend dans cette phase

- Ni serveur Java, ni base de données, ni API réelle.
- Le serveur Node (`npm run dev`) sert seulement les pages, les styles et les scripts. Il ne calcule rien et ne stocke rien.
- Les « services » sont simulés **dans le navigateur** : `ressources/js/maquette/services/` (tickets, comptes, supervision, référentiels…), `maquette/serveur.js` (pannes simulées) et `maquette/services/reporting.js` (application B de reporting).
- Les données sont gardées dans le **stockage local du navigateur** (`localStorage`, module `maquette/donnees/magasin.js`). La session est gardée dans le stockage de l'onglet (`sessionStorage`, module `maquette/session.js`).
- La garde d'accès (`maquette/garde.js`) imite le futur filtre Java. Elle ne protège rien réellement : la sécurité viendra du serveur Java.

Pour la phase Java (servlets, services, base PostgreSQL, ordre des lots) : [docs/transposition-jsp.md](docs/transposition-jsp.md).

### 1.4 Architecture en couches

```
Vues HTML (WEB-INF/vues)          futures JSP
   │
Contrôleurs de pages (js/pages)   futures servlets
   │
Services simulés (js/maquette/services)   futurs services Java
   │
Domaine (js/domaine) et magasin (js/maquette/donnees)   futures règles métier et base
```

Une page ne lit jamais le magasin. Le domaine est fait de fonctions pures. Tout ce qui n'existe que dans la maquette est sous `ressources/js/maquette`.

### 1.5 Pages et rôles

Les 14 pages du cahier (9.2). « (C) » = fonction complémentaire, masquable par le panneau de démonstration.

| N° | Page | Adresse | Rôles |
|---|---|---|---|
| PG-01 | Connexion | /connexion | Public |
| PG-02 | Accueil | /app/accueil | Tous |
| PG-03 | Liste des tickets | /app/tickets?vue=… | Tous, vue selon le rôle |
| PG-04 | Nouveau ticket | /app/tickets/nouveau | Tous |
| PG-05 | Fiche du ticket | /app/tickets/detail?ref=… | Tous, selon le périmètre |
| PG-06 | Action sur un ticket | /app/tickets/action?ref=…&action=… | Selon l'action |
| PG-07 | Supervision | /app/supervision | Responsable |
| PG-08 | Rapports SLA (C) | /app/rapports | Responsable |
| PG-09 | Utilisateurs | /app/admin/utilisateurs | Administrateur |
| PG-10 | Équipes (C) | /app/admin/equipes | Administrateur |
| PG-11 | Catégories (C) | /app/admin/categories | Administrateur |
| PG-12 | Politiques SLA | /app/admin/politiques-sla | Administrateur |
| PG-13 | Mon profil (C) | /app/profil | Tous |
| PG-14 | Pages d'erreur | /erreur/403, /erreur/404, /erreur/500 | Tous |

Page propre à la maquette : `/styleguide` (catalogue des composants, absent de l'application réelle).

### 1.6 Ce qui existe et ce qui viendra avec Java/JEE

| Existe dans la maquette | Viendra avec l'application Java/JEE |
|---|---|
| Les 14 pages, avec leurs adresses définitives | Les mêmes pages en JSP, servies par des servlets |
| Règles métier (priorité, SLA, cycle de vie, permissions) en JavaScript | Les mêmes règles en Java |
| Données fictives dans le navigateur, propres à chaque navigateur | Base PostgreSQL partagée |
| Mots de passe en clair (décisions DF-21, DF-22) | Empreinte BCrypt (TF-26) |
| Session et garde simulées | Session HTTP et filtre `AuthentificationFilter` |
| Application B (reporting) simulée | Application B réelle (Spring Boot, lecture seule) |
| Horloge de démonstration décalable | Heure du serveur |
| — | API REST de l'application A (SD-5), heures ouvrées (EF-SLA-06), moteur de surveillance (EF-ESC-05, EF-CLO-04) |

---

## 2. Installation et lancement

### 2.1 Prérequis

| Outil | Version | Vérifié |
|---|---|---|
| Node.js | 26.14.0 (version utilisée). `package.json` déclare 22 ou plus | 26.14.0 vérifié ; versions 22 à 25 non vérifiées |
| npm | 11.21.3 (fourni avec Node.js) | vérifié |
| Navigateur | Chrome ou Edge récents | Chrome 158 vérifié ; Edge 158 joué par la recette (scénarios) |
| Git | toute version récente, pour récupérer le dépôt | — |

Aucun accès à Internet n'est nécessaire.

### 2.2 Vérifications avant lancement

**PowerShell** :

```powershell
node -v
npm -v
cd C:\JavaJEE\helpdesk-sla\helpdesk-web
git -C C:\JavaJEE\helpdesk-sla status --short --branch
```

**Invite de commandes (CMD)** :

```bat
node -v
npm -v
cd /d C:\JavaJEE\helpdesk-sla\helpdesk-web
git -C C:\JavaJEE\helpdesk-sla status --short --branch
```

Sorties obtenues le 10/12/2026 :

```
v26.14.0
11.21.3
## main
```

`## main` sans autre ligne : branche main, aucun fichier modifié.

Si PowerShell refuse `npm` (message sur l'exécution de scripts désactivée), tapez `npm.cmd` à la place de `npm`. Ne modifiez pas la stratégie d'exécution.

### 2.3 Lancement

Backend : **aucun dans cette phase**. La maquette n'a ni serveur Java, ni base de données, ni API : les services sont simulés dans le navigateur (voir 1.3). Il n'y a donc rien d'autre à lancer que le serveur de pages ci-dessous.

Dans le dossier `C:\JavaJEE\helpdesk-sla\helpdesk-web` :

| Terminal | Commande |
|---|---|
| PowerShell | `npm run dev` (ou `npm.cmd run dev`) |
| CMD | `npm run dev` |

Sortie obtenue :

```
> helpdesk-web-maquette@0.1.0 dev
> node outils-maquette/serveur.mjs

Maquette HelpDesk SLA : http://localhost:5173/connexion
Arrêt : Ctrl+C
```

- Port : **5173**.
- Adresse à ouvrir dans le navigateur : **http://localhost:5173/connexion**
- Le serveur n'écoute que sur la machine locale (127.0.0.1) : il n'est pas joignable depuis un autre poste.
- Laissez ce terminal ouvert pendant les tests : chaque requête y affiche une ligne.

Contrôle facultatif depuis un autre terminal (vérifié) :

```powershell
(Invoke-WebRequest -UseBasicParsing http://localhost:5173/connexion).StatusCode
```

Réponse attendue : `200`. Équivalent : `curl.exe -s -o NUL -w "%{http_code}" http://localhost:5173/connexion` → `200`.

### 2.4 Arrêt propre

1. Dans le terminal du serveur : **Ctrl+C**. Le serveur affiche « Arrêt du serveur de maquette. » (texte du code ; Ctrl+C non vérifié par moi, faute de terminal interactif).
2. Vérifiez que le port est libéré :

```powershell
Get-NetTCPConnection -State Listen -LocalPort 5173 -ErrorAction SilentlyContinue
```

Aucune ligne affichée : le port est libre. En CMD : `netstat -ano | findstr ":5173"` ne doit afficher aucune ligne `LISTENING`.

Si le port reste occupé, voir 7.2. Vérifié : après arrêt du processus, `Get-NetTCPConnection` ne renvoie plus rien.

### 2.5 Avant chaque séance de test

1. Connectez-vous avec n'importe quel compte (ou restez sur /connexion).
2. Cliquez sur **« Démonstration »** (bouton à droite de la bande en tirets fixée en bas de chaque page, « Maquette : absent de l'application réelle »).
3. Section **Données** : **« Réinitialiser les données »**, puis **« Réinitialiser »** dans la boîte de confirmation. L'horloge revient aussi à l'heure réelle.
4. Section **Pannes** : décochez « Serveur », « Rapports » et « Rapports lents » (la réinitialisation ne les décoche pas).
5. Section **Affichage** : cochez « Montrer les fonctions complémentaires (C) ».

Pourquoi : les dates du jeu sont calculées à l'instant du chargement. Des données de la veille n'ont plus les états SLA prévus (à risque, dépassés…), et les tickets déjà traités par un test précédent ont changé de statut.

---

## 3. Comptes de connexion

Mot de passe commun aux dix comptes : **`Demo2026`** (sensible à la casse).

Ce ne sont pas des secrets de production. La maquette garde ces mots de passe en clair par choix (décisions DF-21, DF-22) ; l'application A gardera seulement une empreinte BCrypt. Le formulaire attend l'**adresse électronique complète** ; la casse de l'adresse est ignorée (vérifié : `DEMANDEUR1@HELPDESK.EXAMPLE` est accepté).

Le cahier ne connaît pas de rôle « Employé » : la personne qui déclare un incident est le **Demandeur**.

| Rôle | Identifiant (adresse électronique) | Mot de passe | Nom | Équipe | Type d'accès |
|---|---|---|---|---|---|
| Administrateur | admin@helpdesk.example | Demo2026 | Sami Bouaziz | aucune | Comptes, équipes, catégories, politiques SLA ; ses propres demandes |
| Responsable | responsable@helpdesk.example | Demo2026 | Leila Hamdi | aucune | Tous les tickets, supervision, rapports, affectation |
| Technicien | tech.proximite1@helpdesk.example | Demo2026 | Walid Chaabane | Assistance de proximité | Ses tickets, file et tickets de son équipe, ses demandes |
| Technicien | tech.proximite2@helpdesk.example | Demo2026 | Rim Jebali | Assistance de proximité | Idem |
| Technicien | tech.reseau@helpdesk.example | Demo2026 | Anis Mejri | Réseau et systèmes | Idem |
| Technicien | tech.applications@helpdesk.example | Demo2026 | Salma Dridi | Applications métier | Idem |
| Demandeur | demandeur1@helpdesk.example | Demo2026 | Ines Mabrouk | aucune | Ses propres demandes seulement |
| Demandeur | demandeur2@helpdesk.example | Demo2026 | Karim Jaziri | aucune | Idem |
| Demandeur | demandeur3@helpdesk.example | Demo2026 | Amira Toumi | aucune | Idem |
| Demandeur | demandeur4@helpdesk.example | Demo2026 | Hatem Gharbi | aucune | Idem |

Les dix connexions ont été vérifiées le 10/12/2026 dans Chrome sans tête, sur des données réinitialisées.

**Page d'arrivée** : pour les quatre rôles, **/app/accueil** (titre « Accueil »). Si la connexion suit une page demandée sans session, l'arrivée est cette page (paramètre `retour`).

**Connexion sans saisie** : le panneau « Démonstration » > « Changer de compte » connecte directement l'un des dix comptes dans l'onglet courant.

**Créer un compte supplémentaire** : connecté en administrateur, page **Utilisateurs** (/app/admin/utilisateurs), bouton « Créer un compte » (scénario S-25). Ne modifiez jamais les fichiers du jeu de données. Le compte créé disparaît à la réinitialisation suivante.

---

## 4. Navigation par rôle

Menus relevés dans le navigateur pour chacun des dix comptes ; identiques au tableau 9.1 du cahier. Les entrées (C) disparaissent si le réglage des fonctions complémentaires est décoché.

À partir de 768 px de large, le menu est dans la barre latérale sombre, à gauche ; « Réduire le menu », en bas de la barre, la réduit aux icônes (à partir de 1 024 px ; de 768 à 1 023 px, elle est réduite d'office, et le libellé de chaque entrée apparaît au survol et au focus). En haut, la rangée d'outils : « Rechercher » (palette, Ctrl+K), « Activité » (sauf l'administrateur), l'interrupteur « Thème sombre », le nom et le rôle de l'utilisateur, « Se déconnecter ». Sous 768 px de large, tout cela est dans le tiroir « Menu ».

Comportement commun des refus (vérifié) :

| Situation | Ce qui se passe |
|---|---|
| Adresse réservée à un autre rôle | Page « Accès refusé » (/erreur/403) |
| Ticket hors de son périmètre, ou référence inconnue | Page « Page ou ticket introuvable » (/erreur/404) |
| Action non permise sur un ticket visible (statut, rôle, lien) | Bouton absent sur la fiche ; par l'adresse : page 403 |
| Adresse /app/… sans session | Page de connexion, avec retour à l'adresse demandée après connexion |

### 4.1 Demandeur (demandeur1 à demandeur4)

| Rubrique | Contenu |
|---|---|
| Connexion | demandeur1@helpdesk.example / Demo2026 |
| Arrivée | /app/accueil : compteurs « Demandes en cours » et « À valider », listes « À valider » et « Mes dernières demandes » |
| Menu | Accueil, Mes demandes, Nouveau ticket, Mon profil |
| Pages accessibles | /app/accueil, /app/tickets?vue=mes-demandes, /app/tickets/nouveau, fiche de ses tickets, pages d'action permises, /app/profil |
| Actions permises | Déclarer ; commenter ses tickets ; confirmer ou contester une résolution ; retirer un ticket au statut Nouveau (C) ; changer son mot de passe (C) |
| Actions interdites | Supervision, rapports, administration : 403. Vue « File de mon équipe » ou « Tous les tickets » : 403. Ticket d'un autre demandeur (ex. TK-2026-000021 pour demandeur1) : 404. Notes internes, interventions et historique : non affichés |
| Déconnexion | « Se déconnecter » → /connexion, message « Vous êtes déconnecté. » |

### 4.2 Technicien (tech.proximite1, tech.proximite2, tech.reseau, tech.applications)

| Rubrique | Contenu |
|---|---|
| Connexion | tech.proximite1@helpdesk.example / Demo2026 |
| Arrivée | /app/accueil : compteurs « Affectés », « En cours », « En attente », « Rouverts », « À risque », « Dépassés », « File de l'équipe … » ; liste « À traiter en premier » |
| Menu | Accueil, Mes tickets, File de mon équipe, Mes demandes, Nouveau ticket, Mon profil |
| Pages accessibles | Vues mes-tickets, file-equipe, mes-demandes ; fiche des tickets de son équipe et de ses demandes ; pages d'action permises ; profil |
| Actions permises | M'attribuer (file d'équipe) ; prendre en charge, mettre en attente, reprendre, résoudre ses tickets ; enregistrer une intervention ; note interne et commentaire ; requalifier (C), transférer (C), escalader (C) ses tickets |
| Actions interdites | Supervision, rapports, administration, vue « Tous les tickets » : 403. Ticket d'une autre équipe : 404. Action sur le ticket d'un collègue (même équipe) : bouton absent, 403 par l'adresse (TF-20). Affecter, clôturer d'office, lever une escalade : boutons absents |
| Déconnexion | « Se déconnecter » |

### 4.3 Responsable (responsable)

| Rubrique | Contenu |
|---|---|
| Connexion | responsable@helpdesk.example / Demo2026 |
| Arrivée | /app/accueil : compteurs « Non affectés », « À risque », « Dépassés », « Escaladés » ; liste « Escaladés » ; « Répartition des tickets actifs » (C) |
| Menu | Accueil, Supervision, Tous les tickets, Rapports (C), Mes demandes, Nouveau ticket, Mon profil |
| Pages accessibles | Tous les tickets (fiche de chacun), supervision, rapports (C), profil |
| Actions permises | Affecter, réaffecter ; clôturer d'office un ticket résolu dont le délai de validation est échu ; annuler un ticket actif (C) ; requalifier (C) ; transférer (C) ; lever une escalade (C) ; note interne ; commenter ; déclarer pour un collaborateur (C) |
| Actions interdites | Administration (y compris /app/admin/politiques-sla, lecture des politiques sur la supervision) : 403. Prendre en charge, résoudre, intervention : boutons absents. Clôture d'office d'un ticket non échu : 403 |
| Déconnexion | « Se déconnecter » |

### 4.4 Administrateur (admin)

| Rubrique | Contenu |
|---|---|
| Connexion | admin@helpdesk.example / Demo2026 |
| Arrivée | /app/accueil : compteurs « Administrateurs », « Responsables », « Techniciens », « Demandeurs », « Équipes actives », « Catégories actives » |
| Menu | Accueil, Utilisateurs, Équipes (C), Catégories (C), Politiques SLA, Mes demandes, Nouveau ticket, Mon profil |
| Pages accessibles | /app/admin/utilisateurs, /equipes (C), /categories (C), /politiques-sla ; ses propres demandes ; profil |
| Actions permises | Créer, modifier, désactiver, activer un compte ; réinitialiser un mot de passe (C) ; gérer équipes et catégories (C) ; modifier les politiques SLA ; déclarer un ticket |
| Actions interdites | Supervision, rapports, vue « Tous les tickets » : 403. Fiche d'un ticket qui n'est pas le sien : 404. Pas de bouton « Activité » |
| Déconnexion | « Se déconnecter » |

---

## 5. Scénarios de test

### Mode d'emploi

- Réinitialisez les données avant de commencer (2.5). Sauf mention, chaque scénario part de données réinitialisées.
- Références : valables sur des données réinitialisées en 2026 (l'année de la référence est celle de la création du ticket, heure de Tunis). Le premier ticket créé par un scénario reçoit TK-2026-000041.
- Les dates affichées sont au format jj/mm/aaaa hh:mm, heure de Tunis.
- « Preuve » : test automatique qui joue déjà ce parcours et qui passe (dernière recette : 0 KO). TF = tests fonctionnels, SD = scénarios de démonstration, ACC/ERG/ROB/DF = contrôles transverses de la recette.
- Les textes entre guillemets sont relevés dans le code.
- Remplissez « Résultat obtenu » vous-même.

Pour deux rôles côte à côte : deux fenêtres **du même navigateur et du même profil**, en navigation normale. Chaque onglet a sa propre session ; les données sont partagées. N'utilisez **pas** une fenêtre privée ni un autre navigateur pour le second rôle : ils ont leurs propres données (vérifié, voir 7.10).

### S-01 — Connexion de chaque rôle

- Rôle et compte : chacun des dix comptes du 3, mot de passe `Demo2026`.
- Page : /connexion.
- Actions : saisir l'adresse et le mot de passe, « Se connecter ».
- Résultat attendu : /app/accueil, titre « Accueil », nom et rôle dans l'en-tête, menu du 4.
- Variante refus : mot de passe `demo2026` → message « Adresse électronique ou mot de passe incorrect. », mot de passe vidé, adresse gardée. Même message pour un compte inconnu ou inactif.
- Variante champs vides : « Saisissez votre adresse électronique. » et « Saisissez votre mot de passe. » près des champs.
- Vérifier : adresse de la page, menu, nom affiché.
- Preuve : TF-01, TF-02 ; vérification des dix comptes du 10/12/2026.
- Résultat obtenu : ____

### S-02 — Accueil et compteurs

- Rôle et compte : un compte de chaque rôle.
- Page : /app/accueil.
- Résultat attendu (données réinitialisées, valeurs relevées le 10/12/2026) :

| Compte | Compteurs |
|---|---|
| demandeur1 à demandeur4 | Demandes en cours 6 ; À valider 1 |
| tech.proximite1 | Affectés 1 ; En cours 3 ; En attente 1 ; Rouverts 0 ; À risque 0 ; Dépassés 1 ; File de l'équipe Assistance de proximité 2 |
| tech.proximite2 | 1 ; 2 ; 1 ; 0 ; À risque 1 ; Dépassés 0 ; File 2 |
| tech.reseau | 0 ; 2 ; 1 ; 0 ; À risque 1 ; Dépassés 0 ; File 2 |
| tech.applications | 1 ; 3 ; 0 ; Rouverts 2 ; À risque 1 ; Dépassés 1 ; File 2 |
| responsable | Non affectés 6 ; À risque 3 ; Dépassés 2 ; Escaladés 1 |
| admin | Administrateurs 1 ; Responsables 1 ; Techniciens 4 ; Demandeurs 4 ; Équipes actives 3 ; Catégories actives 8 |

- Actions : cliquer sur un compteur.
- Résultat attendu : la liste ouverte compte exactement le nombre affiché (ex. « Non affectés » du responsable → /app/tickets?vue=tous&statut=NOUVEAU, 6 lignes). « Escaladés » mène à /app/supervision#escalades.
- Preuve : tests node « compteurs » (DF-26) ; ERG-01 SD-2.
- Résultat obtenu : ____

### S-03 — Liste des tickets, vues et filtres

- Rôle et compte : demandeur1 (mes-demandes), tech.proximite1 (mes-tickets, file-equipe), responsable (tous).
- Pages : /app/tickets?vue=mes-demandes, ?vue=mes-tickets, ?vue=file-equipe, ?vue=tous.
- Actions et données :
  1. Responsable, « Tous les tickets » : 40 tickets, 20 par page ; changer de page.
  2. Filtre Statut : cocher « Nouveau », « Filtrer » → 6 tickets.
  3. Filtre rapide « À risque » → 3 tickets (TK-2026-000020, -000026, -000031) ; « Dépassés » → 2 (TK-2026-000022, -000027) ; « Escaladés » (C) → 1 (TK-2026-000013).
  4. Filtres (C) : Rechercher `Sauvegarde` → TK-2026-000025 ; Catégorie, Équipe, Technicien, État SLA.
  5. Rechercher `l'imprimante; DROP TABLE ticket;-- ` → « Aucun ticket. », le texte reste dans le champ, aucune erreur.
  6. « Effacer les filtres ».
  7. tech.proximite1, « File de mon équipe » → TK-2026-000038 et TK-2026-000035, dans l'ordre des échéances de prise en charge.
- Résultat attendu : les filtres restent dans l'adresse (GET) et d'une page à l'autre ; texte de plus de 100 caractères refusé avec « Le texte recherché compte 100 caractères au plus. »
- Preuve : TF-07, TF-28 ; tests node de la liste (Q04, Q16).
- Résultat obtenu : ____

### S-04 — Nouveau ticket et priorité calculée

- Rôle et compte : demandeur1.
- Page : /app/tickets/nouveau (menu « Nouveau ticket »).
- Données (cas valide) : Titre `Application de facturation inaccessible pour tous` ; Description `Depuis 9 h, aucune personne du service ne peut ouvrir la facturation.` ; Catégorie `Application métier` ; Qui est touché ? `Tout un service, un site ou une application partagée` ; À quel point le travail est-il bloqué ? `Le travail est arrêté`.
- Résultat attendu :
  - Pendant la saisie, l'aperçu indique la priorité **Critique** (impact Élevé × urgence Élevée, matrice du 6.4).
  - « Enregistrer » → fiche du ticket, message « Ticket TK-2026-000041 enregistré. Priorité Critique ; prise en charge avant jj/mm/aaaa hh:mm, résolution avant jj/mm/aaaa hh:mm. », échéances à création + 30 min et + 4 h ; statut Nouveau ; équipe Applications métier.
- Cas invalide : Titre `Abc`, aucune catégorie → page gardée, saisie gardée, résumé « Le ticket n’est pas enregistré. Corrigez les champs signalés : », messages « Le titre compte 5 à 120 caractères. » et « Choisissez une catégorie. » ; aucun ticket créé.
- Cas XSS : Titre `<script>window.x = 1</script> Imprimante`, catégorie Impression → le titre s'affiche tel quel, aucun script exécuté.
- Responsable ou technicien : champ « Collaborateur concerné » (C) pour déclarer au nom d'un demandeur.
- Preuve : TF-04, TF-05, TF-27, SD-1, SD-4.
- Résultat obtenu : ____

### S-05 — Fiche, commentaire, note interne, intervention

- Rôle et compte : tech.proximite1, puis demandeur3.
- Page : /app/tickets/detail?ref=TK-2026-000023 (En cours, affecté à tech.proximite1, demandeur3).
- Actions et données :
  1. Onglet « Échanges » : « Votre commentaire » `Je passe sur place à 14 h.`, « Publier » → « Commentaire publié. »
  2. Même champ, case « Note interne, invisible du demandeur » cochée : `Carte graphique à commander.` → « Note interne ajoutée. »
  3. Onglet « Interventions » : Type `À distance` ; Début : une heure de ce jour, après la création du ticket et avant maintenant ; Durée en minutes `30` ; Compte rendu `Pilote graphique réinstallé à distance.` ; « Enregistrer l'intervention » → « Intervention enregistrée. », temps passé augmenté de 30 min.
  4. Se connecter en demandeur3, ouvrir la même fiche.
- Résultat attendu : le demandeur voit le commentaire public, pas la note interne, ni les onglets Interventions et Historique.
- Erreurs de saisie de l'intervention : début hors bornes → « Le début doit se situer entre la création du ticket et maintenant. » ; durée hors 1 à 1 440 → « La durée est un nombre entier de minutes, de 1 à 1 440. »
- Raccourcis de la fiche : « c » va au commentaire ; « 1 », « 2 », « 3 » ouvrent les onglets.
- Preuve : TF-14 (début), TF-15, ERG-01 SD-1 « Commenter son ticket ».
- Résultat obtenu : ____

### S-06 — Affectation et réaffectation

- Rôle et compte : responsable.
- Page : fiche TK-2026-000034 (Nouveau, Haute, Applications métier), bouton « Affecter » → /app/tickets/action?ref=TK-2026-000034&action=affecter.
- Données : Technicien `Salma Dridi` (la charge de chaque technicien est affichée).
- Résultat attendu : retour à la fiche, message « Ticket affecté à Salma Dridi. », statut Affecté ; ligne « Affectation » dans l'historique.
- Réaffectation : fiche TK-2026-000030 (Affecté à Rim Jebali), « Réaffecter », choisir `Walid Chaabane` → « Ticket affecté à Walid Chaabane. »
- Preuve : TF-08, SD-1.
- Résultat obtenu : ____

### S-07 — M'attribuer depuis la file d'équipe

- Rôle et compte : tech.proximite1.
- Page : /app/tickets?vue=file-equipe.
- Actions : « M'attribuer » sur TK-2026-000038.
- Résultat attendu : « Ticket TK-2026-000038 attribué : il passe En cours. » Si un collègue l'a pris entre-temps : « Ce ticket vient d'être pris par un autre technicien. La liste a été rechargée. »
- Vérifier le conflit : deux fenêtres du même navigateur, tech.proximite1 et tech.proximite2, même file, clics presque simultanés.
- Preuve : TF-10, ERG-01 SD-2 « S'attribuer un ticket de la file ».
- Résultat obtenu : ____

### S-08 — Prise en charge, résolution refusée puis acceptée

- Rôle et compte : tech.proximite1.
- Page : fiche TK-2026-000036 (Affecté à Walid Chaabane, aucune intervention).
- Actions et données :
  1. « Prendre en charge » → « Ticket pris en charge. », statut En cours, engagement de prise en charge « Respecté ».
  2. « Résoudre » → la page d'action affiche « Ce ticket ne peut pas être résolu : aucune intervention n’est enregistrée. Ajoutez d’abord une intervention depuis la fiche. » ; ticket inchangé.
  3. Ajouter une intervention (S-05, étape 3) de 30 min.
  4. « Résoudre », Solution `Profil itinérant réparé ; ouverture de session vérifiée.` → « Ticket résolu. », statut Résolu, solution visible du demandeur.
- Solution trop courte (moins de 20 caractères) → « La solution doit compter de 20 à 4 000 caractères (n actuellement). » Ticket dépassé (ex. TK-2026-000027) : champ « Motif de dépassement » obligatoire.
- Preuve : TF-09, TF-13, TF-14.
- Résultat obtenu : ____

### S-09 — Mise en attente puis reprise

- Rôle et compte : tech.proximite1.
- Page : fiche TK-2026-000021, action « Mettre en attente ».
- Données : Motif de l'attente `Information du demandeur` ; Message au demandeur `Merci de confirmer le nom du troisième stagiaire.`
- Résultat attendu : « Ticket mis en attente. », statut En attente, état SLA Suspendu.
- Sans message : « Le message au demandeur est obligatoire. », ticket inchangé.
- Puis : panneau « Démonstration » > Horloge > « +15 min », revenir à la fiche, « Reprendre » → « Ticket repris. », échéance de résolution reculée de 15 min, suspensions cumulées augmentées de 15 min.
- Variante : si le demandeur (demandeur2) commente pendant l'attente → « Commentaire publié. Le ticket a repris : il passe En cours. »
- Preuve : TF-11, TF-12, SD-2.
- Résultat obtenu : ____

### S-10 — Confirmation

- Rôle et compte : demandeur1.
- Page : fiche TK-2026-000025 (Résolu), action « Confirmer ».
- Données : Note de satisfaction `5` (C, facultative).
- Résultat attendu : « Résolution confirmée : le ticket est clos. », statut Clos, aucune action proposée, plus de formulaire de commentaire.
- Preuve : TF-16, SD-1.
- Résultat obtenu : ____

### S-11 — Contestation

- Rôle et compte : demandeur1 (données réinitialisées après S-10).
- Page : fiche TK-2026-000025, action « Contester ».
- Données : Motif de la contestation `L'erreur de sauvegarde est revenue la nuit suivante.`
- Résultat attendu : « Résolution contestée : le ticket est rouvert. », statut Rouvert, même technicien (Anis Mejri), une réouverture, motif dans le fil.
- Deuxième contestation d'un même ticket : « Résolution contestée : le ticket est rouvert. Il est escaladé au responsable. »
- Sans motif : « Le motif de la contestation est obligatoire. »
- Preuve : TF-17, TF-36, SD-3.
- Résultat obtenu : ____

### S-12 — Clôture d'office

- Rôle et compte : responsable.
- Page : /app/supervision, file « Résolus dont la validation est échue » : TK-2026-000007 ; ou fiche TK-2026-000007, action « Clôturer d'office ».
- Résultat attendu : page de confirmation, puis « Ticket clôturé d’office. », statut Clos.
- Ticket résolu non échu : /app/tickets/action?ref=TK-2026-000011&action=cloturerOffice → page 403, ticket inchangé.
- Preuve : TF-18.
- Résultat obtenu : ____

### S-13 — Retrait et annulation (C)

- Retrait : demandeur1, fiche TK-2026-000035 (Nouveau), action « Retirer » → « Ticket retiré. », statut Annulé.
- Annulation : responsable, fiche TK-2026-000032, action « Annuler », Motif de l'annulation `Doublon`, Précision `Déjà signalé sur un autre ticket.` → « Ticket annulé. »
- Preuve : tests node de la page d'action (annuler) ; ERG-06 (actions du responsable).
- Résultat obtenu : ____

### S-14 — Requalification et transfert (C)

- Requalification : tech.proximite1 (ou responsable), fiche TK-2026-000036 (impact Élevé, urgence Faible, priorité Moyenne), action « Requalifier » ; « À quel point le travail est-il bloqué ? » `Le travail est arrêté` ; Motif de la requalification `Toute l'équipe est bloquée depuis ce matin.` → « Ticket requalifié : priorité Critique. », échéances recalculées depuis la création (+ 30 min, + 4 h).
- Transfert : responsable, fiche TK-2026-000030, action « Transférer » ; Équipe cible `Réseau et systèmes` ; Motif du transfert `La prise réseau du bureau est en cause.` → « Ticket transféré à Réseau et systèmes. », statut Nouveau, aucun technicien, échéances inchangées.
- Preuve : TF-33, TF-34.
- Résultat obtenu : ____

### S-15 — Escalade (C)

- Rôle et compte : tech.applications, puis responsable.
- Page : fiche TK-2026-000033 (En cours, Salma Dridi), action « Escalader ».
- Données : Motif de l'escalade `Le fournisseur de messagerie ne répond pas.`
- Résultat attendu : « Ticket escaladé. », marque d'escalade sur la fiche et dans la liste ; ticket visible dans la file « Escaladés » de la supervision.
- Responsable : même fiche, « Lever l'escalade », Décision `Relancer le fournisseur par téléphone chaque jour.` → « Escalade levée. » ; deux lignes d'historique (Escalade, Levée d'escalade).
- Preuve : TF-35, TF-36.
- Résultat obtenu : ____

### S-16 — Supervision

- Rôle et compte : responsable.
- Page : /app/supervision (menu « Supervision »).
- Résultat attendu (données réinitialisées) : files dans cet ordre, avec leur nombre :

| Titre de la file | Ancre | Nombre | Tickets |
|---|---|---|---|
| Escaladés (C) | #escalades | 1 | TK-2026-000013 |
| En retard de prise en charge | #retard-prise-en-charge | 2 | TK-2026-000029, TK-2026-000034 |
| À risque | #a-risque | 3 | TK-2026-000020, -000026, -000031 |
| Dépassés | #depasses | 2 | TK-2026-000022, -000027 |
| Non affectés | #non-affectes | 6 | TK-2026-000029, -000032, -000034, -000035, -000038, -000040 |
| Résolus dont la validation est échue (C) | #validations-echues | 1 | TK-2026-000007 |

- Aussi : filtre « Équipe », « Charge par technicien » (Affectés, En cours, En attente, Rouverts, Total), « Politiques SLA en vigueur » (lecture seule).
- Actions : « Affecter » depuis « Non affectés » ; « Clôturer d’office » depuis « Résolus dont la validation est échue ».
- Preuve : TF-21, TF-22, SD-2.
- Résultat obtenu : ____

### S-17 — Rapports SLA (C)

- Rôle et compte : responsable.
- Page : /app/rapports (menu « Rapports »).
- Résultat attendu : période par défaut des trente derniers jours (champs « Du », « Au ») ; blocs « Respect de la résolution par priorité », « Charge par technicien », « Volumes par catégorie » (C), synthèse et date du calcul.
- Raccourcis (refonte R9) : « 7 j », « 30 j », « 90 j » remplissent « Du » et « Au » (de 7, 30 ou 90 jours avant aujourd'hui à aujourd'hui) et relisent les rapports ; « 30 j » est marqué tant que la période par défaut est affichée. L'anneau « Respect de la résolution » montre les résolus dans le délai et hors délai ; son centre vaut le taux « Respect de la résolution » de la synthèse.
- Puis : tech.proximite1 résout TK-2026-000023 (il a déjà une intervention ; solution `Câble réseau du poste remplacé ; connexion vérifiée.`) ; recharger /app/rapports → tickets résolus + 1, charge de Walid Chaabane − 1.
- Panne : voir S-24.
- Preuve : SD-6 (partiel), TF-31.
- Résultat obtenu : ____

### S-18 — Utilisateurs (administration)

- Rôle et compte : admin.
- Page : /app/admin/utilisateurs.
- Actions et données :
  1. Filtres Rôle et État, « Filtrer », « Effacer les filtres ».
  2. « Créer un compte » : Nom `Ben Salah` ; Prénom `Youssef` ; Adresse électronique `tech.test@helpdesk.example` ; Rôle `Technicien` ; Équipe `Assistance de proximité` ; Mot de passe initial `Essai2026` ; Confirmation `Essai2026` → « Compte créé. »
  3. Se connecter avec `tech.test@helpdesk.example` / `Essai2026` : accueil technicien. Le compte est proposé à l'affectation.
  4. Créer à nouveau la même adresse → « Cette adresse est déjà utilisée. »
  5. « Modifier » un compte → « Compte modifié. »
  6. Désactiver tech.proximite1 → la page de confirmation affiche « Ce technicien a 5 tickets actifs : réaffectez-les avant de le désactiver. » et aucun bouton de confirmation.
  7. Désactiver un demandeur → « Compte désactivé. » ; il ne peut plus se connecter (« Adresse électronique ou mot de passe incorrect. ») ; « Activer » → « Compte activé. »
  8. « Réinitialiser le mot de passe » (C) → « Mot de passe réinitialisé. »
- Preuve : TF-25, TF-02.
- Résultat obtenu : ____

### S-19 — Équipes et catégories (C)

- Rôle et compte : admin.
- Pages : /app/admin/equipes, /app/admin/categories.
- Équipes : « Créer une équipe », Nom `Téléphonie`, Niveau `1 : première ligne`, Description `Postes fixes et mobiles` → « Équipe créée. » ; même nom → « Une équipe porte déjà ce nom. » ; désactiver une équipe qui a des tickets actifs → refus avec ce qui bloque.
- Catégories : « Créer une catégorie », Nom `Téléphone fixe`, Type `Incident`, Équipe par défaut `Téléphonie` → « Catégorie créée. » ; elle apparaît dans le formulaire de déclaration.
- Preuve : tests node de l'administration (maquette-administration.test.mjs).
- Résultat obtenu : ____

### S-20 — Politiques SLA

- Rôle et compte : admin.
- Page : /app/admin/politiques-sla, ligne « Haute », « Modifier ».
- Données : Délai de résolution, en minutes `600`.
- Résultat attendu : « Politique Haute modifiée. Les tickets existants conservent leurs délais. » ; un nouveau ticket Haute a une échéance de résolution à création + 10 h ; les tickets Haute existants ne changent pas.
- Cas incohérent : délai de résolution `30` (inférieur à la prise en charge de 60) → « Haute : le délai de résolution doit être un nombre entier de minutes supérieur au délai de prise en charge. », politique inchangée.
- Responsable sur cette adresse : 403 (décision DF-44).
- Preuve : TF-23, TF-24, SD-2.
- Résultat obtenu : ____

### S-21 — Profil et mot de passe (C)

- Rôle et compte : demandeur2.
- Page : /app/profil (menu « Mon profil »), onglet « Sécurité » (refonte R9 ; l'onglet « Informations » montre la fiche et l'activité récente, « Préférences » le thème sombre et le menu réduit, mêmes réglages que l'en-tête). /app/profil#securite ouvre directement l'onglet.
- Données : Mot de passe actuel `Demo2026` ; Nouveau mot de passe `Nouveau2027` ; Confirmation du nouveau mot de passe `Nouveau2027` ; « Changer le mot de passe ».
- Résultat attendu : « Mot de passe modifié. » ; reconnexion avec `Nouveau2027`.
- Erreurs : actuel faux → « Mot de passe actuel incorrect. » ; `court1` → « Au moins 8 caractères, dont une lettre et un chiffre. » ; nouveau = actuel → « Le nouveau mot de passe doit différer de l’actuel. » ; confirmation différente → « La confirmation ne correspond pas. »
- Réinitialisez ensuite les données pour retrouver `Demo2026`.
- Preuve : tests node des comptes (maquette-comptes.test.mjs).
- Résultat obtenu : ____

### S-22 — Fil d'activité, palette Ctrl+K, thème, raccourcis

- Rôle et compte : demandeur1 (fil, palette), puis admin (absence du fil).
- Fil d'activité : bouton « Activité, n nouvelles » → panneau « Activité récente » (« Les 20 événements les plus récents de vos tickets, hors vos propres actions. ») ; « Tout marquer comme lu » → compteur à 0. L'administrateur n'a pas ce bouton (vérifié).
- Palette : **Ctrl+K** (Cmd+K sur Mac) ou « Rechercher » ; taper `Sauvegarde` → TK-2026-000025, Entrée ouvre la fiche ; texte sans résultat → « Aucun résultat. » ; Échap ferme. Une référence complète hors périmètre (`TK-2026-000021`) propose « Ouvrir la fiche », qui mène à la page 404.
- Thème : l'interrupteur « Thème sombre » (curseur à droite = thème sombre ; annoncé « activé » ou « désactivé » par un lecteur d'écran, à la souris comme avec Entrée ou Espace) bascule le thème ; le choix est gardé après rechargement.
- Raccourcis : « ? » ouvre l'aide ; dans une liste, « / » va à la recherche, « n » ouvre un nouveau ticket ; dans un champ de saisie, les raccourcis d'une touche n'agissent pas.
- Preuve : tests node (preferences, palette, raccourcis) ; audit (dialogues, focus).
- Résultat obtenu : ____

### S-23 — Notifications

- Il n'y a **aucun courriel** : le cahier exclut tout serveur de messagerie (hypothèse H-04).
- Ce qui existe : messages de confirmation après chaque action (exemples ci-dessus), messages d'erreur près des champs, fil d'activité de l'en-tête (S-22), annonces du panneau de démonstration.
- Vérifier : aucune action ne propose d'envoyer un courriel.
- Résultat obtenu : ____

### S-24 — Pannes simulées et pages d'erreur

- Rôle et compte : demandeur1, puis responsable.
- Panne « Serveur » : panneau > Pannes > cocher « Serveur » (annonce « Panne du serveur activée. »), puis enregistrer un nouveau ticket → « Le service est momentanément indisponible. Réessayez dans un instant. », page et saisie gardées, aucun ticket créé. Décocher, renvoyer → le ticket est créé.
- Panne « Rapports » : responsable, cocher « Rapports », ouvrir /app/rapports → « Service de reporting indisponible ». Accueil, liste, fiche, supervision et affectation fonctionnent toujours.
- « Rapports lents » : réponse au-delà de 3 secondes → même message « Service de reporting indisponible ».
- Pages d'erreur : /erreur/403 « Accès refusé » ; /erreur/404 « Page ou ticket introuvable » ; /erreur/500 « Une erreur inattendue s'est produite » ; adresse inconnue (ex. /app/inconnue, connecté) → 404.
- Preuve : TF-29, TF-31, ROB-4, ACC-complet.
- Résultat obtenu : ____

### S-25 — Fonctions complémentaires masquées

- Rôle et compte : responsable, puis admin.
- Actions : panneau > Affichage > décocher « Montrer les fonctions complémentaires (C) » (annonce « Fonctions complémentaires masquées. »).
- Résultat attendu : disparaissent « Rapports », « Équipes », « Catégories » du menu, les filtres (C) de la liste, les actions (C) de la fiche, le changement de mot de passe du profil. Ouvrir /app/rapports par son adresse → titre, phrase « Cette fonction complémentaire est masquée dans cette démonstration. » et un lien de retour ; jamais une page 403. Recocher : tout revient (au rechargement pour une page ouverte par son adresse).
- Preuve : DF-06 (quatre contrôles), DF-41 /app/rapports.
- Résultat obtenu : ____

### S-26 — Accès refusés et cloisonnement

- demandeur1 : /app/admin/utilisateurs → 403 ; /app/supervision → 403 ; /app/tickets?vue=file-equipe → 403 ; /app/tickets/detail?ref=TK-2026-000021 → 404.
- tech.proximite1 : /app/rapports → 403.
- responsable : /app/admin/politiques-sla → 403.
- admin : /app/supervision → 403 ; /app/tickets?vue=tous → 403.
- tech.proximite2 : /app/tickets/action?ref=TK-2026-000021&action=mettreEnAttente (ticket de tech.proximite1) → 403.
- Preuve : TF-03, TF-06, TF-19, TF-20, table d'accès ACC ; vérification du 10/12/2026.
- Résultat obtenu : ____

### S-27 — Déconnexion et session expirée

- Déconnexion : n'importe quel compte, « Se déconnecter » → /connexion, message « Vous êtes déconnecté. » ; bouton Précédent du navigateur → retour à la connexion, aucune session.
- Sans session : ouvrir /app/tickets → /connexion?retour=%2Fapp%2Ftickets ; après connexion, arrivée sur /app/tickets.
- Session expirée : rester **30 minutes réelles** sans activité dans l'onglet, puis cliquer → page de connexion avec « Votre session a expiré après 30 minutes d'inactivité. Reconnectez-vous. » ; après connexion, retour à la page d'origine. L'horloge du panneau ne compte pas : seule l'heure réelle compte.
- Preuve : TF-30, ROB-3.
- Résultat obtenu : ____

---

## 6. Données de test

### 6.1 Données existantes (recréées à chaque réinitialisation)

Jeu de démonstration du 10.2 (`maquette/donnees/jeu-demonstration.js`) : 10 comptes, 3 équipes, 8 catégories, 4 politiques SLA, 40 tickets.

**Utilisateurs** : voir le tableau du 3.

**Équipes**

| N° | Nom | Niveau | Description |
|---|---|---|---|
| 1 | Assistance de proximité | 1 | Postes de travail, impression, comptes et matériel |
| 2 | Réseau et systèmes | 2 | Réseau local, Wi-Fi, serveurs et sauvegardes |
| 3 | Applications métier | 2 | Messagerie et applications de gestion |

**Catégories**

| Catégorie | Type | Équipe par défaut |
|---|---|---|
| Poste de travail | Incident | Assistance de proximité |
| Impression | Incident | Assistance de proximité |
| Réseau et Wi-Fi | Incident | Réseau et systèmes |
| Messagerie | Incident | Applications métier |
| Application métier | Incident | Applications métier |
| Compte et accès | Demande | Assistance de proximité |
| Installation de logiciel | Demande | Assistance de proximité |
| Matériel | Demande | Assistance de proximité |

**Matrice des priorités** (impact en ligne, urgence en colonne)

| Impact \ Urgence | Faible | Moyenne | Élevée |
|---|---|---|---|
| Élevé (« Tout un service… ») | Moyenne | Haute | Critique |
| Moyen (« Plusieurs personnes ») | Basse | Moyenne | Haute |
| Faible (« Moi seulement ») | Basse | Basse | Moyenne |

Urgence : Faible = « Je peux continuer à travailler » ; Moyenne = « Je travaille difficilement ou par un autre moyen » ; Élevée = « Le travail est arrêté ».

**Politiques SLA**

| Priorité | Prise en charge | Résolution | Seuil d'alerte |
|---|---|---|---|
| Critique | 30 min | 240 min (4 h) | 80 % |
| Haute | 60 min (1 h) | 480 min (8 h) | 80 % |
| Moyenne | 240 min (4 h) | 1 440 min (24 h) | 80 % |
| Basse | 480 min (8 h) | 4 320 min (72 h) | 80 % |

Délai de validation d'une résolution : 7 jours.

**Statuts** : Nouveau, Affecté, En cours, En attente, Résolu, Rouvert, Clos, Annulé. **États SLA** : Dans les délais, À risque, Dépassé, Suspendu, Respecté, Non respecté, Sans objet.

**Répartition des 40 tickets** (par statut) : Nouveau 6, Affecté 3, En cours 10, En attente 3, Rouvert 2, Résolu 4, Clos 10, Annulé 2. Chaque demandeur a 10 tickets.

**Tickets utiles par scénario** (relevés sur le jeu recréé ; états SLA à l'instant de la réinitialisation)

| Référence | Titre | Statut | Priorité | Équipe | Technicien | Demandeur | Particularité | Scénarios |
|---|---|---|---|---|---|---|---|---|
| TK-2026-000007 | Poste du quai de chargement en panne | Résolu | Haute | Proximité | tech.proximite1 | demandeur4 | Validation échue | S-12, S-16 |
| TK-2026-000011 | Scanner du copieur RH sans envoi | Résolu | Basse | Proximité | tech.proximite1 | demandeur2 | Validation non échue | S-12 |
| TK-2026-000013 | Messages de la logistique classés en indésirables | Rouvert | Haute | Applications | tech.applications | demandeur4 | Escaladé, 2 réouvertures | S-03, S-15, S-16 |
| TK-2026-000020 | Copieur de la comptabilité bourre le papier | En cours | Moyenne | Proximité | tech.proximite2 | demandeur1 | À risque | S-03, S-16 |
| TK-2026-000021 | Comptes pour trois stagiaires | En cours | Moyenne | Proximité | tech.proximite1 | demandeur2 | Hors périmètre de demandeur1 | S-09, S-26 |
| TK-2026-000022 | Congés non enregistrés dans l'application RH | En cours | Haute | Applications | tech.applications | demandeur2 | Dépassé | S-16 |
| TK-2026-000023 | Écran noir sur deux postes du service | En cours | Moyenne | Proximité | tech.proximite1 | demandeur3 | A déjà une intervention | S-05, S-17 |
| TK-2026-000025 | Sauvegarde de nuit en échec | Résolu | Critique | Réseau | tech.reseau | demandeur1 | À valider | S-10, S-11 |
| TK-2026-000027 | Postes de caisse bloqués au démarrage | En cours | Critique | Proximité | tech.proximite1 | demandeur3 | Dépassé (motif exigé) | S-08 |
| TK-2026-000029 | Erreur à l'export de la paie | Nouveau | Moyenne | Applications | — | demandeur2 | Retard de prise en charge | S-16 |
| TK-2026-000030 | Accès au dossier partagé commercial | Affecté | Basse | Proximité | tech.proximite2 | demandeur3 | — | S-06, S-14 |
| TK-2026-000032 | Réseau perdu sur les postes de l'accueil | Nouveau | Basse | Réseau | — | demandeur4 | Transféré | S-13 |
| TK-2026-000033 | Boîte partagée de la comptabilité pleine | En cours | Haute | Applications | tech.applications | demandeur1 | — | S-15 |
| TK-2026-000034 | Courriels externes non reçus | Nouveau | Haute | Applications | — | demandeur1 | Retard de prise en charge | S-06 |
| TK-2026-000035 | Imprimante du deuxième étage hors ligne | Nouveau | Basse | Proximité | — | demandeur1 | File d'équipe | S-03, S-13 |
| TK-2026-000036 | Postes de l'entrepôt très lents | Affecté | Moyenne | Proximité | tech.proximite1 | demandeur4 | Sans intervention ; impact Élevé, urgence Faible | S-08, S-14 |
| TK-2026-000038 | Installer le lecteur de documents signés | Nouveau | Moyenne | Proximité | — | demandeur2 | File d'équipe | S-03, S-07 |

### 6.2 Données créées par les scénarios

| Scénario | Donnée créée ou modifiée |
|---|---|
| S-04, S-24 | Ticket TK-2026-000041 (puis -000042…) |
| S-05 | Commentaire, note interne, intervention sur TK-2026-000023 |
| S-06 à S-15 | Changements de statut, d'équipe, de priorité, d'escalade des tickets cités |
| S-18 | Compte tech.test@helpdesk.example ; comptes modifiés, désactivés, réactivés |
| S-19 | Équipe « Téléphonie », catégorie « Téléphone fixe » |
| S-20 | Politique Haute à 600 min |
| S-21 | Mot de passe de demandeur2 changé |
| S-22 | Préférences : thème, état « lu » du fil (clés `helpdesk-preferences:`, non effacées par la réinitialisation) |

### 6.3 Réinitialiser

- Panneau « Démonstration » > Données > « Réinitialiser les données » > « Réinitialiser » (boîte « Réinitialiser les données de démonstration ? »). Annonce : « Données de démonstration recréées. »
- Effet : jeu recréé à l'instant présent, horloge remise à l'heure réelle. Les tickets créés ou modifiés sont perdus.
- Non remis à zéro : pannes, réglage des fonctions complémentaires, thème et état « lu » du fil.
- La réinitialisation n'efface que les données **de ce navigateur et de ce profil**. Elle est conseillée avant chaque séance.

---

## 7. Problèmes fréquents et solutions

### 7.1 Node ou npm introuvable

Symptôme : `node` ou `npm` « n'est pas reconnu ».

1. Installez Node.js (version 26.14.0 vérifiée) depuis le site officiel de Node.js.
2. Fermez et rouvrez le terminal.
3. Vérifiez : `node -v` puis `npm -v`.
4. PowerShell refuse `npm` (stratégie d'exécution) : tapez `npm.cmd run dev`. Ne modifiez pas la stratégie d'exécution.

### 7.2 Port 5173 déjà utilisé

Symptôme (vérifié) :

```
Le port 5173 est déjà utilisé. Arrêtez l'autre serveur ou définissez la variable PORT.
```

Trouver le processus (vérifié) :

```powershell
Get-NetTCPConnection -State Listen -LocalPort 5173 | Select-Object OwningProcess
```

En CMD : `netstat -ano | findstr ":5173"` (dernière colonne = numéro du processus), puis `tasklist /FI "PID eq <numéro>"` pour voir son nom.

Arrêter ce processus, s'il s'agit bien de votre serveur de maquette (`node.exe`) : `taskkill /PID <numéro> /F` (vérifié).

Ou lancer sur un autre port (vérifié ; le serveur lit la variable `PORT`) :

| Terminal | Commande | Adresse |
|---|---|---|
| PowerShell | `$env:PORT = "5174"; npm.cmd run dev` | http://localhost:5174/connexion |
| CMD | `set PORT=5174&& npm run dev` | http://localhost:5174/connexion |

En CMD, n'ajoutez pas d'espace avant `&&`. Attention : les données d'un autre port sont distinctes (le stockage du navigateur dépend de l'adresse, port compris ; non vérifié).

### 7.3 Page blanche ou ouverture en file://

- N'ouvrez pas les fichiers HTML par double-clic (`file://…`) : les modules JavaScript et les inclusions de fragments exigent le serveur. Ouvrez http://localhost:5173/connexion.
- Vérifiez que le serveur tourne (2.3) et que son terminal ne montre pas d'erreur.
- Rechargez la page (Ctrl+F5). Si la page reste blanche : réinitialisez les données (2.5) ou essayez l'autre navigateur (Chrome ou Edge).

### 7.4 Identifiants refusés

Message : « Adresse électronique ou mot de passe incorrect. »

- Saisissez l'adresse complète (`demandeur1@helpdesk.example`, pas `demandeur1`).
- Mot de passe : `Demo2026`, D majuscule. La casse de l'adresse ne compte pas ; celle du mot de passe compte.
- Le compte a peut-être été désactivé ou son mot de passe changé par un test (S-18, S-21) : réinitialisez les données.

### 7.5 Session expirée après 30 minutes

Message : « Votre session a expiré après 30 minutes d'inactivité. Reconnectez-vous. » Reconnectez-vous (ou panneau « Changer de compte ») : vous revenez à la page demandée. Normal (EF-AUT-04).

### 7.6 Page 403 ou 404

- 403 « Accès refusé » : l'adresse est réservée à un autre rôle, ou l'action n'est pas permise sur ce ticket. Voir 4.
- 404 « Page ou ticket introuvable » : ticket hors de votre périmètre, référence inconnue, ou adresse inexistante. Un ticket d'un autre demandeur répond 404 exprès (cloisonnement).

### 7.7 Compteurs ou échéances décalés

Les données datent d'une séance précédente, ou l'horloge du panneau a été avancée. Panneau > Données > « Réinitialiser les données » (l'horloge revient à l'heure réelle).

### 7.8 « Le service est momentanément indisponible » ou « Service de reporting indisponible »

- « Le service est momentanément indisponible. Réessayez dans un instant. » : la panne « Serveur » du panneau est cochée. Décochez-la et renvoyez (la saisie est gardée).
- « Service de reporting indisponible » : panne « Rapports » ou « Rapports lents » cochée. Décochez et rechargez /app/rapports.

### 7.9 Fonctions complémentaires absentes

Rapports, Équipes, Catégories, actions Requalifier, Transférer, Escalader… absents : panneau > Affichage > cochez « Montrer les fonctions complémentaires (C) ».

### 7.10 Deux navigateurs aux données différentes

Les données vivent dans le stockage local de chaque navigateur, et de chaque profil. Vérifié dans Chrome :

- deuxième onglet du même profil : mêmes données, session propre à l'onglet ;
- contexte isolé (comme une fenêtre de navigation privée) : stockage vide à l'ouverture, donc un autre jeu de données.

Pour deux rôles côte à côte : deux fenêtres du même navigateur et du même profil, en navigation normale. Pas de navigation privée, pas de second profil, pas de second navigateur.

### 7.11 Lighthouse mesure la page de connexion

Par défaut, Lighthouse efface le stockage avant la mesure : la session disparaît et la page mesurée devient /connexion. Dans les options de Lighthouse (DevTools), décochez « Effacer le stockage » (« Clear storage »), connectez-vous, puis mesurez. Non vérifié : Lighthouse n'a pas été lancé sur ce projet (compte rendu de l'étape 18, A0.3).

### 7.12 Variable TZ sous Git Bash

Dans Git Bash, `TZ=America/New_York node …` n'arrive pas jusqu'à Node (vérifié : Node garde Africa/Tunis). Utilisez PowerShell ou CMD (vérifié) :

```powershell
$env:TZ = 'America/New_York'; npm.cmd test; Remove-Item Env:TZ
```

```bat
set TZ=America/New_York&& npm test
```

Les dates de la maquette s'affichent toujours en heure de Tunis, quel que soit le fuseau du poste (ERG-07).

### 7.13 « Backend inaccessible », « base indisponible », « erreur API »

Ces erreurs n'existent pas dans cette phase : il n'y a ni backend, ni base, ni API.

| Erreur de l'application réelle | Ce qui en tient lieu dans la maquette |
|---|---|
| Backend inaccessible | Serveur Node arrêté : la page ne se charge pas. Relancez `npm run dev` |
| Base indisponible | Panne « Serveur » du panneau (message d'indisponibilité) ; données illisibles : la maquette recrée le jeu (ROB-1) |
| Erreur API ou erreur inattendue | Page /erreur/500 « Une erreur inattendue s'est produite » |
| Application B arrêtée | Panne « Rapports » : « Service de reporting indisponible » |

---

## 8. Checklist finale de recette

Cochez chaque ligne réussie. Notez tout écart sur la ligne « à corriger ».

### Avant de commencer

- [ ] `node -v` affiche v26.14.0 (ou une version 22 ou plus) — à corriger : ____
- [ ] `npm run dev` affiche l'adresse http://localhost:5173/connexion — à corriger : ____
- [ ] Données réinitialisées, pannes décochées, fonctions (C) montrées — à corriger : ____

### Tous les rôles

- [ ] Connexion : les dix comptes arrivent sur /app/accueil (S-01) — à corriger : ____
- [ ] Connexion refusée : message unique (S-01) — à corriger : ____
- [ ] Profil : mot de passe changé (C) (S-21) — à corriger : ____
- [ ] Palette Ctrl+K, thème, raccourcis (S-22) — à corriger : ____
- [ ] Aucun courriel ; messages et fil d'activité présents (S-23) — à corriger : ____
- [ ] Pannes simulées et pages 403, 404, 500 (S-24) — à corriger : ____
- [ ] Fonctions (C) masquées puis rétablies (S-25) — à corriger : ____
- [ ] Déconnexion, retour arrière, accès sans session, session expirée (S-27) — à corriger : ____

### Demandeur

- [ ] Accueil : compteurs 6 et 1 (S-02) — à corriger : ____
- [ ] Mes demandes : liste et filtres (S-03) — à corriger : ____
- [ ] Nouveau ticket : priorité Critique, message avec référence (S-04) — à corriger : ____
- [ ] Nouveau ticket invalide : deux messages, rien créé (S-04) — à corriger : ____
- [ ] Titre avec balise script affiché tel quel (S-04) — à corriger : ____
- [ ] Fiche : commentaire visible, note interne invisible (S-05) — à corriger : ____
- [ ] Confirmation : Clos (S-10) — à corriger : ____
- [ ] Contestation : Rouvert (S-11) — à corriger : ____
- [ ] Retrait d'un ticket Nouveau (C) (S-13) — à corriger : ____
- [ ] 403 sur admin et supervision ; 404 sur TK-2026-000021 (S-26) — à corriger : ____

### Technicien

- [ ] Accueil : compteurs du tableau S-02 — à corriger : ____
- [ ] Mes tickets, File de mon équipe (S-03) — à corriger : ____
- [ ] Commentaire, note interne, intervention (S-05) — à corriger : ____
- [ ] M'attribuer ; conflit entre deux techniciens (S-07) — à corriger : ____
- [ ] Prise en charge ; résolution refusée sans intervention puis acceptée (S-08) — à corriger : ____
- [ ] Mise en attente, horloge +15 min, reprise (S-09) — à corriger : ____
- [ ] Requalification (C) (S-14) — à corriger : ____
- [ ] Escalade (C) (S-15) — à corriger : ____
- [ ] 403 sur rapports ; 403 sur l'action d'un collègue (S-26) — à corriger : ____

### Responsable

- [ ] Accueil : compteurs 6, 3, 2, 1 (S-02) — à corriger : ____
- [ ] Tous les tickets : pagination, filtres, recherche (S-03) — à corriger : ____
- [ ] Affectation et réaffectation (S-06) — à corriger : ____
- [ ] Clôture d'office ; 403 si non échu (S-12) — à corriger : ____
- [ ] Annulation (C) (S-13) — à corriger : ____
- [ ] Transfert (C) (S-14) — à corriger : ____
- [ ] Levée d'escalade (C) (S-15) — à corriger : ____
- [ ] Supervision : six files, charge, politiques (S-16) — à corriger : ____
- [ ] Rapports SLA (C), avant et après une résolution (S-17) — à corriger : ____
- [ ] Panne « Rapports » : message, reste de l'application utilisable (S-24) — à corriger : ____
- [ ] 403 sur /app/admin/politiques-sla (S-26) — à corriger : ____

### Administrateur

- [ ] Accueil : compteurs 1, 1, 4, 4, 3, 8 (S-02) — à corriger : ____
- [ ] Utilisateurs : créer, se connecter avec le compte créé, doublon refusé (S-18) — à corriger : ____
- [ ] Utilisateurs : modifier, désactiver refusé (tickets actifs), activer, réinitialiser (C) (S-18) — à corriger : ____
- [ ] Équipes et catégories (C) (S-19) — à corriger : ____
- [ ] Politiques SLA : Haute à 600 min ; incohérence refusée (S-20) — à corriger : ____
- [ ] Pas de bouton « Activité » (S-22) — à corriger : ____
- [ ] 403 sur supervision et « Tous les tickets » (S-26) — à corriger : ____

---

## 9. Annexes

### 9.1 Commandes de contrôle

Depuis `C:\JavaJEE\helpdesk-sla\helpdesk-web`. Derniers résultats du compte rendu de l'étape 18 (complément final, 10/12/2026), et mesures du 10/12/2026 pour ce guide.

| Commande | Contrôle | Dernier résultat (étape 18) | Durée (étape 18) | Mesure pour ce guide |
|---|---|---|---|---|
| `npm test` | Tests unitaires node:test | 628 sur 628 | ≈ 4 s | 628 sur 628, 4,4 s |
| `npm run verifier` | Routes, ressources, inclusions, cycles d'import, restes de travail, adresses externes | 252 OK, 0 KO | ≈ 1 s | 252 OK, 0 KO, 1,2 s |
| `npm run audit` | Responsive et accessibilité, Chrome sans tête | 0 KO, 120 161 contrôles | 228 s | non relancé (consigne) |
| `npm run recette` | Tests + vérificateur + audit + TF + transverses + scénarios, Chrome et Edge | 0 KO, 7 phases, 185 tests | 647 s et 639 s (deux passes) | non relancé (consigne) |

Rapports : `helpdesk-web/target/audit/rapport.md`, `helpdesk-web/target/recette/rapport.md`. L'audit et la recette démarrent le serveur s'il ne tourne pas et utilisent des profils de navigateur jetables sous `helpdesk-web/target`.

### 9.2 Autres documents

| Document | Contenu |
|---|---|
| [README.md](README.md), section « Maquette frontend » | Installation, commandes, comptes, panneau, limites |
| [CLAUDE.md](CLAUDE.md) | Règles du projet |
| [docs/transposition-jsp.md](docs/transposition-jsp.md) | Passage à Servlets, JSP, JSTL, JPA et PostgreSQL |
| [guide-demonstration.md](helpdesk-web/outils-maquette/recette/guide-demonstration.md) | Déroulé minute par minute de la soutenance |
| [scenarios.md](helpdesk-web/outils-maquette/recette/scenarios.md) | Scénarios SD-1 à SD-6 |
| [matrice-tests.md](helpdesk-web/outils-maquette/recette/matrice-tests.md) | Tests TF-01 à TF-36, statut et preuves |
| [tracabilite.md](helpdesk-web/outils-maquette/recette/tracabilite.md) | Traçabilité des exigences, décisions DF-44 |

### 9.3 Hors maquette

Repris de la matrice de recette et du compte rendu de l'étape 18 ; à vérifier dans l'application Java/JEE.

| Élément | Raison |
|---|---|
| TF-26 Mot de passe haché | Aucune base : vérifier que `mot_de_passe_hash` commence par `$2a$12$` |
| TF-32 Lecture seule de B | Aucune base : vérifier le refus d'INSERT, UPDATE, DELETE pour `helpdesk_lecture` |
| TF-28, partie JPQL | Requêtes paramétrées côté serveur |
| TF-29, rollback réel | Transaction de base de données (simulée par la panne « Serveur ») |
| TF-31, B réellement arrêtée | Simulée par la panne « Rapports » |
| SD-4, empreinte BCrypt | Base de l'application A |
| SD-5 | API REST de l'application A |
| SD-6, appels REST REQ-12 à REQ-15 | Application B réelle |
| Heures ouvrées (EF-SLA-06), moteur de surveillance (EF-ESC-05, EF-CLO-04) | Décisions DF-44, phase Java |
| Lighthouse | Non mesuré |
