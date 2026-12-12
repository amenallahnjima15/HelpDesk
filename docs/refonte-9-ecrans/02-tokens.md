# Refonte 9 écrans — 02. Jetons mesurés sur la référence

Image : `docs/refonte-9-ecrans/reference/reference-9-ecrans.png` (1 536 × 1 024 px, copie de
`C:\Users\Ameen\Downloads\final.png`, 1 805 532 octets). Découpes : `reference/ecran-1-connexion.png` à
`reference/ecran-9-rapports.png`.

## 1. Méthode

- Outil hors dépôt `helpdesk-web/target/refonte/9e/outils/image-reference.mjs` : l'image est chargée
  comme URL de données dans un canevas de Chrome sans tête (profil jetable, supprimé à la fin) ; les
  mesures se font par `getImageData`. Aucune dépendance nouvelle.
- Bornes des panneaux : écart de couleur au fond (> 40) le long de lignes et colonnes de balayage
  (`target/refonte/9e/mesures/bornes.js`).

  | Écran | x | y | largeur | hauteur |
  |---|---|---|---|---|
  | 1 Connexion | 5 | 7 | 494 | 343 |
  | 2 Dashboard technicien | 502 | 7 | 536 | 343 |
  | 3 Liste des tickets | 1 044 | 7 | 486 | 343 |
  | 4 Détail d'un ticket | 6 | 382 | 492 | 295 |
  | 5 Supervision | 503 | 382 | 535 | 295 |
  | 6 Utilisateurs | 1 044 | 382 | 486 | 295 |
  | 7 Profil | 6 | 708 | 492 | 259 |
  | 8 Nouveau ticket | 503 | 708 | 535 | 259 |
  | 9 Rapports | 1 044 | 708 | 486 | 259 |

- Couleurs (`mesures/couleurs.js`, résultat `mesures/couleurs.json`) : moyenne d'un carré de 3 à 9 px
  pour les aplats ; pixel le plus foncé d'une zone pour l'encre d'un texte ; pixel le plus saturé pour
  un point de couleur ou une courbe. L'image est une illustration lissée : l'encre la plus foncée
  d'un petit texte tombe presque au noir (#00000F) par l'anticrénelage ; on retient la teinte
  (bleu marine) et non la valeur extrême.
- Proportions : l'écran 2 (536 px de large) vaut 1 440 px, facteur 2,687 ; l'écran 3 (486 px),
  facteur 2,963. Les écrans de l'image n'ont pas tous la même échelle (illustration générée) : on
  retient la médiane.

## 2. Couleurs relevées (thème clair)

| Rôle | Relevé sur l'image | Jeton actuel (R10) | Valeur retenue |
|---|---|---|---|
| Barre latérale | #031C45 (haut), #011D48 (milieu), #001B45 (bas) ; écrans 3 et 5 : #011C48, #011D48 | `--nuit` #0F1E3D | `--nuit` **#031C47**, dégradé vertical léger jusqu'à `--nuit-bas` #021638 |
| Entrée active (pastille pleine) | #10337B à #11357E (aplat lissé sur la nuit) | mélange 75 % principal / nuit | `--nuit-selection` = principal 85 % sur nuit = **#0A3FBB** (texte blanc 8,60:1) |
| Bleu principal | bouton « Se connecter » #033EAD (haut #054AC7, bas #04297A), pagination active #0A38A2, lien « Voir tout » #0039F5, courbe #0C53FC, frise #1E82FE | `--principal` #1D4ED8 | `--principal` **#0B45CF**, survol #0937A8 |
| Fond de page | #E3ECFD (haut), #F0F4FE (bas), #E5EDFD, #F4F7FE | `--givre` #F3F6FB | `--givre` **#EEF3FC** (bleu froid, presque plat) |
| Surfaces | cartes #F2F6FE à #F6F8FE (blanc voilé par l'effet de verre de l'illustration) | `--surface` #FFFFFF | `--surface` #FFFFFF (pas d'effet de verre : 5.3) |
| Trait de carte | gris bleuté très clair | `--trait` #E3E8F0 | `--trait` **#DFE6F2** |
| Encre (titres) | bleu marine très foncé (#000447 à #05093C) | `--encre` #0F1B33 | `--encre` **#0B1838** |
| Texte secondaire | sous-titres #1D3384, en-têtes de colonne #182F74 (ardoise bleutée) | `--ardoise` #546179 | `--ardoise` **#4B5A78** |
| Champ de recherche | #CFDEF9 (voilé) | — | fond `--givre` dans la rangée blanche |
| Bulle d'info-bulle des graphiques | #26365B | — | `--encre` (bleu marine) |
| Aire sous la courbe | #DFEAFD | — | principal à 12 % vers transparent |

Couleurs de sens (gardées : déjà AA et conformes à DF-55, seules leurs teintes de fond changent de forme) :

| Sens | Relevé | Valeur |
|---|---|---|
| Critique / dépassé | point #DA020A à #F00405, texte « 12 min » #C6000C | `--rouge` #B42318 (inchangé, AA) |
| Haute / à risque | point #FD8C09, texte #F4480D | `--orange` #A04A00 (inchangé, AA) |
| Moyenne / en cours | point #065CF7, pastille #0236FB | `--bleu` #1D4ED8 (inchangé) |
| Basse / respecté / résolu | #2A8F82, #059154, texte #094E53 | `--vert` #16794C (inchangé) |
| Suspendu | — | `--gris` #546179 (inchangé) |

Cartes de chiffres teintées : fonds relevés #EAF1FE (bleu), #E9F4FB (vert), #F7EFFA (orange), #EDEFFD
(rouge) ; cercles #CCDFFC, #8AD2CD, #F7B794, #E98795. Retenu : fond = ton de la carte à **6 %** sur
la surface, bord = ton à 14 %, cercle = ton à **14 %** (pictogramme dans le ton). La carte violette de
la supervision (« Temps moyen », #E8DEFD) devient bleue (règle 8, DF-55).

## 3. Proportions à 1 440 px

| Élément | Mesure sur l'image | À 1 440 px | Retenu |
|---|---|---|---|
| Barre latérale | 0,15 à 0,20 de la largeur (écrans 2 à 6) | 218 à 293 px, médiane 257 | `--largeur-barre` **16 rem** (256 px) |
| Rangée du haut | champ centré à 21 px du haut (écran 2) | ≈ 56 px de centre | `--hauteur-entete` **4,5 rem** (72 px) |
| Champ de recherche | 195 px de large (écran 2) | ≈ 520 px | largeur max **30 rem**, hauteur 2,75 rem |
| Titre de page | hauteur « Bonjour » ≈ 13 px | 26 à 30 px | **28 px** (`--taille-page`), graisse 700 |
| Sous-titre | ≈ 5 px de x | 14 à 15 px | **15 px** (`--taille-corps`), ardoise |
| Titre de carte | — | 15 à 16 px | **16 px**, graisse 600 |
| Carte de chiffres | 74 × 59 px (écran 2) | ≈ 200 × 157 px | largeur égale dans la grille, hauteur selon le contenu |
| Chiffre de carte | hauteur des chiffres ≈ 9,7 px | ≈ 26 px de hauteur de chiffre | **32 px** (`--taille-indicateur`, R10), sur la ligne du cercle |
| Cercle d'icône | 17 px | ≈ 45 px | **2,75 rem** (44 px, R10) |
| Rayon de carte | ≈ 6,7 px | ≈ 18 px | `--rayon-panneau` **16 px** |
| Rayon de bouton et champ | 4 à 5 px (champs, filtres, bouton de connexion) ; boutons d'en-tête de page en pilule | 10 à 14 px | `--rayon-controle` **10 px** ; bouton principal d'en-tête de page **pilule** |
| Marge intérieure de carte | ≈ 8 px | ≈ 22 px | **1,5 rem** (24 px) |
| Écart entre cartes | ≈ 8 px | ≈ 22 px | **1,25 rem** (20 px) |
| Ligne de tableau | 31 px (écran 3) | ≈ 92 px | **3,75 rem** au moins (60 px) : la référence est une vue aérée de 5 lignes ; la liste garde la densité utile (écart noté) |
| Onglets | soulignés, trait ≈ 1 px | 3 px | trait `--epaisseur-repere` (3 px) |

Ombres (référence : douces, bleutées, basses) :
`--ombre-panneau: 0 1px 2px rgb(16 42 96 / 0.05), 0 6px 18px rgb(16 42 96 / 0.06)`.

## 4. Échelle typographique (Plus Jakarta Sans, DF-56)

| Jeton | Valeur | Emploi |
|---|---|---|
| `--taille-micro` | 12 px | en-têtes de tableau, mentions |
| `--taille-note` | 13 px | aides, libellés secondaires, libellés de carte de chiffres |
| `--taille-corps` | 15 px | texte courant, cellules, sous-titre de page |
| `--taille-fort` | 16 px | titres de carte |
| `--taille-sous-titre` | 18 px | titres de section |
| `--taille-section` | 20 px | |
| `--taille-page` | 28 px | titre de page |
| `--taille-mesure` | 30 px | valeur au centre d'un anneau |
| `--taille-indicateur` | 32 px | chiffre d'une carte de chiffres |

## 5. Thème sombre (dérivé du clair)

| Jeton | Clair | Sombre |
|---|---|---|
| `--nuit` | #031C47 | #061229 |
| `--givre` | #EEF3FC | #0A1222 |
| `--surface` | #FFFFFF | #111C31 |
| `--surface-relevee` | #F6F8FD | #152138 |
| `--surface-survol` | #EDF2FC | #1A2944 |
| `--trait` | #DFE6F2 | #243251 |
| `--encre` | #0B1838 | #E6EBF4 |
| `--ardoise` | #4B5A78 | #9DAAC2 |
| `--principal` | #0B45CF | #7FA4FF (texte sombre #0B1426 sur le bouton) |
| `--nuit-selection` | #0A3FBB | principal 35 % sur nuit = #304574 |
| couleurs de sens | inchangées | inchangées (#F47A70, #EFA44A, #4FCB90, #9AA7BD) |

## 6. Contrastes (calculés avec `noyau/contraste.js`, mêmes formules que contraste.test.mjs)

Thème clair :

| Paire | Rapport | Seuil |
|---|---|---|
| encre / surface | 17,47 | 4,5 |
| encre / givre | 15,69 | 4,5 |
| ardoise / surface | 6,92 | 4,5 |
| ardoise / givre | 6,22 | 4,5 |
| ardoise / surface relevée | 6,52 | 4,5 |
| ardoise / surface survol | 6,17 | 4,5 |
| brume / surface | 4,16 | 3 (composant) |
| brume / surface relevée | 3,91 | 3 |
| trait fort / surface | 3,14 | 3 |
| texte de la barre / nuit | 9,39 | 4,5 |
| texte de la barre / survol de la nuit | 7,85 | 4,5 |
| blanc / entrée active | 8,60 | 4,5 |
| blanc / principal (bouton) | 7,59 | 4,5 |
| principal / surface (lien) | 7,59 | 4,5 |
| principal / givre | 6,82 | 4,5 |
| rouge / givre | 5,90 | 4,5 |
| orange / givre | 5,43 | 4,5 |
| vert / givre | 4,87 | 4,5 |
| gris / givre | 5,61 | 4,5 |
| vert / fond teinté 10 % (#E8F2ED) | 4,74 | 4,5 |
| orange / fond teinté 10 % | 5,23 | 4,5 |
| rouge / fond teinté 10 % | 5,58 | 4,5 |
| principal / fond teinté 10 % | 6,43 | 4,5 |
| encre / carte teintée 6 % (pire cas, rouge) | 15,87 | 4,5 |
| ardoise / carte teintée 6 % (pire cas) | 6,28 | 4,5 |

Thème sombre :

| Paire | Rapport |
|---|---|
| encre / surface | 14,22 |
| encre / givre | 15,64 |
| ardoise / surface | 7,26 |
| ardoise / surface survol | 6,20 |
| brume / surface relevée | 4,42 |
| trait fort / surface | 3,82 |
| texte de la barre / nuit | 9,62 |
| encre / entrée active | 7,87 |
| texte du bouton / principal | 7,58 |
| principal / surface | 7,01 |
| rouge / surface | 6,37 |
| orange, vert, gris / surface | 8,17 ; 8,33 ; 7,00 |
| rouge / fond teinté 10 % | 5,58 |
| gris / fond teinté 10 % | 5,91 |

Le contrôle permanent reste `src/test/js/contraste.test.mjs` (paires des deux thèmes) et l'audit
(`npm run audit`, contraste réel de chaque texte rendu).
