# Scénarios de démonstration SD-1 à SD-6 (étape 17, DF-39)

Les six scénarios du 10.6, joués par `npm run recette` (phase « Scénarios SD-1 à SD-4 et SD-6 », fichier `recette/scenarios.mjs`). Chaque scénario part de données réinitialisées. Chaque profil a son propre onglet, donc sa propre session (sessionStorage par onglet). Une capture est prise à chaque moment : `target/captures/etape-17/sd-N-NN-<moment>.png` pour Chrome, et le même nom dans `target/captures/etape-17/edge/` pour Edge. Le même script est joué dans Chrome puis dans Edge (profils jetables `target/profil-recette-chrome` et `target/profil-recette-edge`, supprimés à la fin).

La durée indicative de chaque parcours automatisé est écrite dans `target/recette/rapport.md`. Elle mesure le parcours du script, pas une démonstration commentée ; le 10.6 prévoit 5, 3, 1, 2, 2 et 2 minutes.

Abréviation : `recette/` = helpdesk-web/outils-maquette/recette/.

| N° | Statut | Profils (un onglet chacun) | Moments vérifiés et capturés |
|---|---|---|---|
| SD-1 | Maquette | Demandeur 1, Responsable, tech.applications | 01 saisie de la déclaration (Application métier, Élevé, Élevée) ; 02 ticket déclaré : Nouveau, Critique, équipe 3, échéances à + 30 et + 240 min, message avec la référence ; 03 affectation à tech.applications ; 04 prise en charge par le bouton de la fiche : En cours, engagement respecté ; 05 intervention de 45 min (l'horloge de démonstration avance de 50 min : l'intervention doit commencer après la création, RG-INT-03) ; 06 résolution : Résolu, engagement respecté ; 07 confirmation avec note 5 : Clos, historique NOUVEAU, AFFECTE, EN_COURS, RESOLU, CLOS |
| SD-2 | Maquette | tech.proximite1, Responsable, Administrateur | 01 « Mes tickets » à risque (au moins un) ; 02 supervision, files à risque et dépassés non vides ; 03 mise en attente de TK-2026-000021 ; 04 horloge avancée de 15 min, reprise : échéance de résolution reculée de 15 min ; 05 et 06 politique Basse portée à 4 320 min |
| SD-3 | Maquette | Demandeur 1 | 01 TK-2026-000025 Résolu ; 02 contestation avec motif : Rouvert chez le même technicien, une réouverture |
| SD-4 | Maquette partiel | Demandeur 1 | 01 /app/admin/utilisateurs : page « Accès refusé » ; 02 fiche d'un ticket du demandeur 2 : page « introuvable » ; 03 titre avec balise script affiché tel quel, aucun script exécuté. L'empreinte BCrypt en base est hors maquette (application A, colonne mot_de_passe_hash, préfixe $2a$12$) |
| SD-5 | Hors maquette | Client REST | API REST de l'application A (REQ-01, REQ-06, REQ-07, REQ-09, REQ-11, REQ-10) : aucun serveur dans la maquette. À jouer avec la collection Postman de l'application A |
| SD-6 | Maquette partiel | Responsable, tech.proximite1 | 01 PG-08 avant ; 02 résolution de TK-2026-000023 par le technicien ; 03 PG-08 rafraîchie : ticketsResolus + 1 et ticketsCrees inchangé (8.6), charge du technicien − 1 et En cours − 1 (RG-AFF-06), valeurs de la page égales à celles de l'application B simulée (maquette/services/reporting.js, contrat 8.5). Les appels REST REQ-12 à REQ-15 sont hors maquette |

## Ce que le script contrôle

- Chaque moment est vérifié sur le magasin (lecture seule) et sur la page ; au premier écart, le scénario est KO et le rapport donne le moment et le constat.
- La console de chaque onglet reste sans erreur pendant les scénarios (test « SD-console »).
- Les actions passent par les pages, comme un utilisateur : formulaire de connexion, page de déclaration, page d'action PG-06, bouton d'action directe de la fiche, onglet Interventions, formulaire de politique.

## Navigateurs

- Chrome et Edge : le même script, dans `npm run recette` ; versions dans le rapport.
- Firefox : non installé sur le poste de recette (vérifié dans Program Files, LOCALAPPDATA, le registre et le PATH) ; il n'a pas été installé. La fiche de contrôle manuel prévue pour Firefox n'a donc pas été produite.
