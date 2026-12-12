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
| 0 | Refonte 9 écrans — Phase 0 : audit et correspondance | en cours |
| 1 | Refonte 9 écrans — Phase 1 : système de design et coque | à faire |
| 2 | Refonte 9 écrans — Phase 2 : connexion et technicien | à faire |
| 3 | Refonte 9 écrans — Phase 3 : demandeur | à faire |
| 4 | Refonte 9 écrans — Phase 4 : responsable | à faire |
| 5 | Refonte 9 écrans — Phase 5 : administrateur | à faire |
| 6 | Refonte 9 écrans — Phase 6 : transversal et contrôle final | à faire |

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
- [ ] Composants : cartes teintées, boutons, champs, onglets, pastilles, tableau, courbe (info-bulle, trous)
- [ ] Styleguide
- [ ] Protocole section 9, commit

## Décisions appliquées

Voir 03-decisions.md.

## Blocages

Aucun pour l'instant.

## Prochaine étape

Terminer les documents de la phase 0, puis commit.
