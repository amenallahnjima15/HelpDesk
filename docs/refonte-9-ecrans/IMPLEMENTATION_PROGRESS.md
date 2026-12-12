# Refonte 9 écrans — suivi de mise en œuvre

Fichier de reprise (section 0, contrôle 6) : à lire en premier après une interruption.

## Démarrage (12/12/2026)

| Contrôle | Résultat |
|---|---|
| 1. Documents lus | CLAUDE.md, README.md, GUIDE_LANCEMENT_ET_TEST.md, docs/transposition-jsp.md (par l'audit), R9-rapport-final.md, R10-compte-rendu.md |
| 2. Tag maquette-frontend-1.0 | 38d8434 (38d84341fbea…), inchangé |
| 3. Point de départ | tag maquette-frontend-2.0 absent : pointe de refonte-visuelle, 5d227fd « Recette : attendre la fin de la déconnexion avant chaque adresse » |
| 4. Port | 5188 libre (5173, 5188 à 5190, 9390 à 9392 libres) ; ports de mes outils : serveur 5188, Chrome 9390 (image), 9391 (captures) |
| 4. Arbre de travail | non propre au départ (travail R11 non validé : 5 fichiers modifiés, refonte-r11.test.mjs nouveau) : mis de côté par `git stash push -u -m "avant-refonte-9-ecrans"` = stash@{0}, **à ne jamais supprimer** |
| 5. Image de référence | C:\Users\Ameen\Downloads\final.png (1 805 532 octets) copiée dans docs/refonte-9-ecrans/reference/reference-9-ecrans.png |
| 6. Branche | refonte-9-ecrans créée depuis 5d227fd |

## Feuille de route

| Phase | Titre du commit | État |
|---|---|---|
| 0 | Refonte 9 écrans — Phase 0 : audit et correspondance | fait (9ec0130) |
| 1 | Refonte 9 écrans — Phase 1 : système de design et coque | fait |
| 2 | Refonte 9 écrans — Phase 2 : connexion et technicien | fait |
| 3 | Refonte 9 écrans — Phase 3 : demandeur | fait |
| 4 | Refonte 9 écrans — Phase 4 : responsable | fait |
| 5 | Refonte 9 écrans — Phase 5 : administrateur | fait |
| 6 | Refonte 9 écrans — Phase 6 : transversal et contrôle final | fait |
| 7 | Refonte 9 écrans — Phase 7 : retouches de fidélité | fait |

## Phase 0 — tâches

- [x] Copie de l'image, découpes ecran-1 à ecran-9 (outil target/refonte/9e/outils/image-reference.mjs)
- [x] Mesures de couleurs et bornes (target/refonte/9e/mesures)
- [x] 02-tokens.md
- [x] 00-audit.md (inventaire, rédigé par un agent, relu)
- [x] 01-correspondance.md
- [x] 03-decisions.md
- [x] Base : npm test 689/689 ; npm run verifier 294 OK, 0 KO
- [x] Captures « avant » sur une copie extraite de 5d227fd (target/refonte/9e/avant-src → target/refonte/9e/avant, 360 et 1 440 px, deux thèmes)
- [x] Commit Phase 0 (documents seuls), compte rendu target/refonte/9e/phase-0-compte-rendu.md

## Phase 1 — tâches

- [x] Jetons clairs et sombres (02-tokens.md), contraste.test.mjs vert
- [x] Coque : nom sur deux lignes, dégradé de la barre, entrée active pleine, « Déconnexion » en bas, recherche « Rechercher un ticket… »
- [x] Composants : cartes teintées (fond 6 %, bord 14 %), bouton principal en pastille dans la tête des
      pages, courbe monotone (trous pour les valeurs absentes, lecture au clavier et au survol, bulle)
- [x] Domaine : tauxRespectParJour, tauxRespectPeriode, tendance, actifsParPriorite, actifsParEquipe
      (fonctions pures testées, refonte-9e.test.mjs)
- [x] Styleguide : seconde courbe « Respect » avec un jour sans donnée
- [x] Passe visuelle 360/768/1024/1280/1440, deux thèmes (target/refonte/9e/phase-1/controle, 706 captures) ;
      corrigé : nom débordant du menu réduit, double espace de « Rechercher un ticket… », contraste du
      sous-titre sur le panneau de connexion. Chevauchements de la liste à 768/1 024 px : présents avant
      la refonte (captures avant-768), traités en phase 2
- [x] Planches target/refonte/9e/phase-1
- [x] Protocole section 9 (test, verifier, audit, recette), commit

## Phase 2 — tâches

- [x] Accueil technicien (D-01, D-02) : compteurs en grille de quatre colonnes (sous-grille), rangée
      « Performance SLA » (période de 7 jours et tendance, tauxRespectPeriode et tendance), évolution
      en courbe, « Tickets prioritaires » (ADRESSES_PRIORITAIRES, même sélection que la liste), puis
      « À traiter en premier » en pleine largeur ; ordre du code = ordre visuel (test R10 2.2 remplacé)
- [x] Liste (D-04) : Statut, Priorité, Catégorie en ligne ; « Plus de filtres » avec son nombre ;
      temps SLA sur une ligne ; titres sur deux lignes à 768 px ; icônes seules disparues
- [x] Fiche : frise avant la rangée d'informations ; boîte du temps de l'engagement en cours
      (engagementCourant), état écrit, recalculée avec les engagements
- [x] Nouveau ticket : deux colonnes sur la largeur du contenu ; cartes de réponse côte à côte à partir
      de 40 rem de section, lignes équilibrées (plus de mot seul)
- [x] Profil : onglet « Activité » (D-08), absent pour l'administrateur
- [x] Connexion : formulaire en carte sur fond givré, panneau de nuit dégradé vers le bleu
- [x] transposition-jsp.md mis à jour (PG-02, PG-03, PG-05, PG-13)
- [x] Passe visuelle (target/refonte/9e/phase-2/controle, 336 captures), planches, protocole, commit

## Phase 3 — tâches

- [x] Pages du demandeur passées en revue (accueil, Mes demandes, nouveau ticket, fiche, Retirer,
      profil) : composants des phases 1 et 2 déjà en place
- [x] Fiche : constat d'un engagement fini à la taille du texte ; boîte du temps sur toute la rangée
      en deçà de 1 440 px
- [x] Liste : titres sans mot seul sur la dernière ligne (text-wrap: pretty)
- [x] Passe visuelle (target/refonte/9e/phase-3/controle, 160 captures), planches, protocole, commit

## Phase 4 — tâches

- [x] Supervision : synthèse en deux rangées de trois ; « Performance SLA » (tauxRespectParJour,
      trous), « Tickets par équipe » (actifsParEquipe, nuances de bleu), « Alertes » (nombres réels,
      liens vers les files) ; service graphiquesSupervision
- [x] Rapports (D-09) : quatre onglets, rien retiré ; anneau « Répartition par priorité » ; onglets à la
      ligne à 360 px ; « Tickets par mois » exclu (C-09)
- [x] Accueil du responsable, Tous les tickets, affectation : revus ; en-têtes de tableau équilibrés
- [x] Passe visuelle (target/refonte/9e/phase-4/controle, 154 captures), planches, protocole, commit
- [x] Phase 6 : audit de chaque onglet des rapports ouvert par son adresse (#sla, #tickets, #equipes)

## Phase 5 — tâches

- [x] Utilisateurs (écran 6) : filtres sur une ligne (libellés visibles depuis la revue de la phase 6), rôle en
      pastille neutre ; Équipes et Catégories : même ligne de filtre
- [x] Formulaires et accueil de l'administrateur revus : aucun défaut
- [x] Passe visuelle (target/refonte/9e/phase-5/controle, 220 captures), planches, protocole, commit

## Phase 6 — tâches

- [x] Passe complète : chaque page × rôle, 360/768/1024/1280/1440/1920, clair et sombre
      (target/refonte/9e/phase-6/controle, 848 captures) ; seuls des faux positifs connus relevés
- [x] Clavier, contraste, moins d'animations, couleurs forcées : contrôlés par l'audit sur chaque page,
      onglets des rapports et onglet Activité du profil désormais audités par leur adresse
- [x] Revue indépendante : sept constats, six corrigés, un gardé (rapport-final.md, section 5)
- [x] README (section Interface) et transposition-jsp.md mis à jour
- [x] Deux recettes complètes à 0 KO ; rapport final ; commit

## Phase 7 — tâches

- [x] 2.1 Cartes de chiffres : fond teinté à 10 %, rond plein du ton, pictogramme contrasté (panneau.css)
- [x] 2.2 Liste : D-04 (nombres dans le menu Statut, rangée d'onglets retirée) ; ticket sur deux lignes
      au plus et temps SLA sur une ligne à 1 440 px ; barre des filtres rapides visible en clair
- [x] 2.3 Accueil : une ligne par ticket dans toutes les listes, 👋 (aria-hidden), cartes du milieu remplies
- [x] 2.4 Fiche : boîte du temps sur sa rangée, « Autres actions » sur la ligne des boutons
- [x] 2.5 Profil : dernière connexion, avatar de 88 px, rôle en pastille
- [x] 2.6 Nouveau ticket : fil d'Ariane vers la liste du rôle, deux colonnes à partir de 1 024 px
- [x] 2.7 Connexion : sans carte, courbe décorative, formulaire de 400 px
- [x] 2.8 Utilisateurs : adresse sur une ligne (l'équipe passe à la ligne)
- [x] Écarts gardés et leur source : rapport-final.md, section 3 ; compte rendu
      helpdesk-web/target/refonte/9e/phase-7-compte-rendu.md
- [x] Passe visuelle, neuf planches refaites, test, vérificateur, audit, recette ; commit

## Décisions appliquées

Voir 03-decisions.md.

## Blocages

- C-09 (03-decisions.md) : « Tickets par mois » exclu des rapports : aucune série par mois dans le
  contrat du § 8.5, pas de donnée inventée ni d'endpoint ajouté. Pour l'afficher, l'architecte doit
  ajouter au contrat du § 8.5 un endpoint qui rende cette série.

## Outils de reprise

- Passe visuelle : `LOT=n node target/refonte/9e/outils/captures-9e.mjs <dossier> <largeurs> [filtre] [thèmes]`
  (lots en parallèle : serveur 5188+10n, Chrome 9391+10n) ; `CIBLE_WEBAPP=<copie>` pour capturer un
  instantané pendant qu'on continue à modifier la webapp.
- Planches : `node target/refonte/9e/outils/planches-9e.mjs <spec.json> <dossier>` (depuis helpdesk-web) ;
  jamais pendant un audit ou une recette (Chrome).

## Prochaine étape

Aucune : refonte terminée. Rapport final : rapport-final.md.
