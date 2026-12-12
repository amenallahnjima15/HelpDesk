# HelpDesk SLA

Système de gestion des incidents informatiques et de suivi des engagements
de service (SLA), projet JEE de l'ESEN Manouba, 2026-2027.

## Phase en cours : maquette du frontend

Maquette fonctionnelle en HTML, CSS et JavaScript (modules ES), sans
aucune bibliothèque. Les pages sont rangées à l'emplacement exact de leurs
futures JSP : elles deviendront la couche de vues de l'application A
(helpdesk-web, Servlets, JSP et JPA sur Tomcat 10.1).

## Structure résumée

```
helpdesk-web/
  package.json            scripts de la maquette, aucune dépendance
  outils-maquette/        serveur local, routes, vérificateur (hors WAR)
  src/main/webapp/
    WEB-INF/vues/         une page HTML par future JSP
    ressources/           CSS et JavaScript
  src/test/js/            tests node:test
```

## Lancement (invite de commandes Windows)

```
cd /d C:\JavaJEE\helpdesk-sla\helpdesk-web
npm run dev
```

Puis ouvrir http://localhost:5173/styleguide dans le navigateur.
Arrêt du serveur : Ctrl+C.

## Commandes

| Commande           | Rôle                                            |
|--------------------|-------------------------------------------------|
| `npm run dev`      | serveur local sur http://localhost:5173         |
| `npm test`         | tests unitaires (node:test)                     |
| `npm run verifier` | vérifie les routes, les ressources, les inclusions |

Aucun `npm install` n'est nécessaire : le projet n'a aucune dépendance.
package.json déclare Node.js 22 ou plus ; seule la version 26.14.0 a été testée (voir « Maquette frontend »).

## Règles du projet

Les règles permanentes (architecture, vocabulaire, encodage, qualité)
sont dans [CLAUDE.md](CLAUDE.md).

## Maquette frontend

Guide d'installation et de lancement de la maquette (ENF-MNT-06), vérifié
sur un clone propre du dépôt. Le guide de transposition vers Servlets et
JSP est [docs/transposition-jsp.md](docs/transposition-jsp.md) ; le guide
de démonstration est
[helpdesk-web/outils-maquette/recette/guide-demonstration.md](helpdesk-web/outils-maquette/recette/guide-demonstration.md).
Pour lancer la maquette et tester chaque rôle pas à pas : [GUIDE_LANCEMENT_ET_TEST.md](GUIDE_LANCEMENT_ET_TEST.md).

### Prérequis

| Outil | Version | Sert à |
|---|---|---|
| Node.js | 26.14.0, version utilisée et seule testée ; package.json déclare 22 ou plus, non vérifié sur ce poste | serveur local, tests, outils |
| Git | toute version récente | récupérer le dépôt |
| Google Chrome | version stable récente | `npm run audit` et `npm run recette` seulement |
| Microsoft Edge | version stable récente | scénarios de `npm run recette` seulement |

Aucun `npm install` : le projet n'a aucune dépendance. Aucun accès à
Internet n'est nécessaire, ni pour lancer la maquette ni pour la montrer.
Si Chrome ou Edge ne sont pas à leur emplacement habituel, indiquer leur
chemin dans les variables d'environnement `CHROME` et `EDGE`.

### Récupération et lancement

Dans une invite de commandes Windows :

```
git clone C:\JavaJEE\helpdesk-sla helpdesk-sla
cd helpdesk-sla\helpdesk-web
npm run dev
```

Puis ouvrir http://localhost:5173/connexion. Arrêt : Ctrl+C. Dans
PowerShell, si la stratégie d'exécution refuse `npm`, taper `npm.cmd` à la
place (`npm.cmd run dev`) ; ne pas modifier la stratégie d'exécution.

### Commandes de contrôle

Toutes se lancent depuis `helpdesk-web`. Les durées sont celles du poste de
développement.

| Commande | Contrôle | Durée indicative |
|---|---|---|
| `npm test` | tests unitaires node:test : domaine, services simulés, composants, vues, documents de recette | 5 s |
| `npm run verifier` | chaque route et chaque ressource citée, protection de WEB-INF, aucune ressource ni adresse externe, aucun cycle d'import, aucun reste de travail | 2 s |
| `npm run audit` | responsive et accessibilité dans Chrome sans tête, de 360 à 1 920 px, thèmes clair et sombre ; rapport `target/audit/rapport.md` | 4 min |
| `npm run recette` | enchaîne les trois commandes ci-dessus, puis TF-01 à TF-36, contrôles transverses et scénarios dans Chrome et Edge ; rapport `target/recette/rapport.md` | 11 min |

Chaque commande sort avec un code non nul au premier KO. L'audit et la
recette démarrent le serveur s'il ne tourne pas, utilisent des profils de
navigateur jetables sous `helpdesk-web/target` et les suppriment à la fin.

### Comptes de démonstration

Mot de passe commun aux dix comptes : `Demo2026`. C'est le seul mot de
passe du dépôt ; il n'existe que pour la démonstration.

| Compte | Nom | Rôle | Équipe |
|---|---|---|---|
| admin@helpdesk.example | Sami Bouaziz | Administrateur | aucune |
| responsable@helpdesk.example | Leila Hamdi | Responsable | aucune |
| tech.proximite1@helpdesk.example | Walid Chaabane | Technicien | Assistance de proximité |
| tech.proximite2@helpdesk.example | Rim Jebali | Technicien | Assistance de proximité |
| tech.reseau@helpdesk.example | Anis Mejri | Technicien | Réseau et systèmes |
| tech.applications@helpdesk.example | Salma Dridi | Technicien | Applications métier |
| demandeur1@helpdesk.example | Ines Mabrouk | Demandeur | aucune |
| demandeur2@helpdesk.example | Karim Jaziri | Demandeur | aucune |
| demandeur3@helpdesk.example | Amira Toumi | Demandeur | aucune |
| demandeur4@helpdesk.example | Hatem Gharbi | Demandeur | aucune |

### Interface

Refonte visuelle (branche `refonte-visuelle`, lots R1 à R9) : même
fonctionnement, mêmes adresses, mêmes textes métier. Depuis R7, une maquette
de référence en six écrans (connexion, accueil, liste, fiche, supervision,
profil) fixe le langage visuel de toute l'application : barre latérale bleu
marine, bleu principal pour l'interaction et l'identité, cartes blanches,
police Plus Jakarta Sans hébergée dans le dépôt (DF-56). Chaque couleur porte
un sens et accompagne toujours un texte : bleu pour l'interaction et
l'identité ; vert, orange et rouge pour les états du temps SLA ; points de
couleur pour les priorités et les statuts (DF-55). Aucun chiffre, graphique
ou bouton n'est inventé : tout vient des services et du domaine existants.

Refonte « 9 écrans » (branche `refonte-9-ecrans`, docs/refonte-9-ecrans) : une
seconde référence en neuf écrans (connexion, tableau de bord du technicien,
liste, fiche, supervision, utilisateurs, profil, nouveau ticket, rapports)
est reproduite, avec les mêmes règles : aucune valeur inventée, aucune
tendance sans période précédente réelle, mêmes adresses et mêmes permissions.

- **Accueil** : cartes d'indicateurs à icône (compteurs du rôle) en grille de
  quatre colonnes de même largeur, « À traiter en premier », et pour le
  demandeur, le technicien et le responsable, des graphiques calculés sur
  leurs tickets visibles (fonction C) : « Performance SLA » (avec le taux des
  7 derniers jours et son écart aux 7 jours précédents), évolution en courbe ;
  chez le technicien, « Tickets prioritaires » par priorité.
- **Liste** : onglets de statut avec leur nombre, filtres Statut, Priorité et
  Catégorie en ligne, « Plus de filtres » (avec le nombre de filtres appliqués
  du panneau), menu « … » par ligne avec les seules actions permises.
- **Fiche** : frise du cycle de vie, puis demandeur, équipe, technicien,
  échéance et la boîte du temps de l'engagement en cours (état écrit).
- **Supervision** : synthèse en cartes à icône ; « Performance SLA » par jour
  (un jour sans résolution est un trou, jamais 0 %), « Tickets par équipe »,
  « Alertes » (liens vers les files) ; chaque file dans une carte.
- **Rapports** (C) : raccourcis de période 7 j, 30 j, 90 j (30 j = période par
  défaut) ; onglets Vue d'ensemble (synthèse en cartes, anneaux du respect de
  la résolution et de la répartition par priorité), SLA, Tickets et Équipes,
  ouverts aussi par l'adresse (#sla, #tickets, #equipes).
- **Profil** : carte d'identité, onglets Informations, Sécurité (mot de passe,
  C), Préférences (thème sombre, menu réduit : les mêmes réglages que
  l'en-tête) et Activité (activité récente ; pas pour l'administrateur).

- **Barre latérale** (768 px et plus, une fois connecté) : nom du produit et
  menu du rôle (entrées et ordre du 9.1). « Réduire le menu », en bas de la
  barre, la réduit aux icônes à partir de 1 024 px (choix gardé dans le
  navigateur) ; de 768 à 1 023 px, elle est réduite d'office.
- **Rangée d'outils**, en haut : « Rechercher » (Ctrl+K), « Activité »
  (sauf l'administrateur), l'interrupteur « Thème sombre », le nom et le rôle,
  « Se déconnecter ».
- **Sous 768 px** : barre du haut avec le bouton « Menu », qui ouvre le
  tiroir (outils et identité, puis menu).
- **Thème** : clair ou sombre selon le système, jusqu'au premier choix fait
  avec « Thème sombre ».
- **Référence de design** : http://localhost:5173/styleguide (jetons,
  typographie, composants dans leurs états, deux thèmes).

### Panneau de démonstration

Le bouton « Démonstration », dans la bande en tirets fixée en bas de
l'écran (« Maquette : absent de l'application réelle »), ouvre un panneau
propre à la maquette ; sa place est réservée, il ne cache aucun contenu :

- Changer de compte : connexion directe à l'un des dix comptes, dans l'onglet courant ;
- Horloge : avancer de 15 min, 1 h ou 1 jour, ou revenir à l'heure réelle ; les états SLA sont recalculés ;
- Pannes : « Serveur » (toute opération échoue avec le message d'indisponibilité, la saisie est gardée), « Rapports » (application B arrêtée), « Rapports lents » (réponse au-delà de 3 s) ;
- Affichage : « Montrer les fonctions complémentaires (C) » ; décochée, seules les fonctions obligatoires restent ;
- Données : « Réinitialiser les données » recrée le jeu de démonstration du 10.2.

**Réinitialiser les données le jour de la démonstration** : les dates du jeu
sont calculées à partir de l'instant du chargement ; des données de la veille
n'ont plus les états SLA prévus (files « à risque », « dépassés »…).

Les données vivent dans le stockage local du navigateur : chaque navigateur
a les siennes, et chaque onglet a sa propre session.

### Structure et règles de couches

```
helpdesk-web/
  outils-maquette/          serveur local, routes, vérificateur, audit, recette (jamais livrés)
  src/main/webapp/
    WEB-INF/vues/           une page HTML par future JSP, même chemin
    ressources/css/         feuilles de style ; jetons.css porte les jetons de design
    ressources/js/          app.js, composants, noyau, domaine, pages
    ressources/js/maquette/ données, services simulés, session, garde, panneau
  src/test/js/              tests node:test
```

Pages, puis contrôleurs de page, puis services, puis domaine et magasin.
Une page ne lit jamais le magasin ; le domaine est fait de fonctions pures ;
tout ce qui n'existe que dans la maquette est sous `ressources/js/maquette`.
Les règles complètes sont dans [CLAUDE.md](CLAUDE.md).

### Limites de la maquette

Détail et exigences concernées : section C6 de
[docs/transposition-jsp.md](docs/transposition-jsp.md).

- Mots de passe en clair dans le jeu de données ; BCrypt dans l'application A (ENF-SEC-01, TF-26).
- Données locales à chaque navigateur ; base PostgreSQL partagée dans l'application A.
- Session, garde d'accès et serveur simulés dans le navigateur ; aucune sécurité réelle.
- Actualisation entre onglets simulée ; heure du navigateur décalable par le panneau.
- Application B (reporting) simulée dans le navigateur ; API REST de l'application A absente (SD-5).
- Heures ouvrées et moteur de surveillance non réalisés (DF-44).
