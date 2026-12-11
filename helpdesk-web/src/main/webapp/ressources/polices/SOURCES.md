# Sources des polices

Polices hébergées dans le projet : aucune page ne charge de police depuis
Internet (soutenance sans connexion, cahier des charges 7.10 et 10.7).

- Distribution : Fontsource (paquets générés à partir de google/fonts)
- Licence : SIL Open Font License 1.1 (OFL-1.1), texte complet dans le
  fichier `OFL.txt` de chaque dossier

## Plus Jakarta Sans (Tokotype) — police en service (refonte R7, DF-56)

Sans empattement géométrique, proche de la maquette de référence de la
refonte. Version variable, axe de graisse 200 à 800, romain et italique.
Zéro sans barre ; chiffres tabulaires (`font-variant-numeric:
tabular-nums`) mesurés dans Chrome le 11/12/2026 : à 40 px de corps,
« 1111 » et « 0000 » font tous deux 96 px avec tnum (59 et 117 px sans).
Le sous-ensemble latin contient tous les caractères du français (lettres
accentuées, Œ et œ, « », ’, espace fine insécable U+202F) : deux fichiers
suffisent, aucun sous-ensemble latin-ext.

- Date du téléchargement : 11 décembre 2026
- Fontsource : version de paquet 5.3.1, version de police v12, modifiée
  le 2025-09-10

| Fichier | Taille | URL |
|---|---|---|
| `plus-jakarta-sans-latin-wght-normal.woff2` | 27 348 o | https://cdn.jsdelivr.net/fontsource/fonts/plus-jakarta-sans:vf@latest/latin-wght-normal.woff2 |
| `plus-jakarta-sans-latin-wght-italic.woff2` | 29 600 o | https://cdn.jsdelivr.net/fontsource/fonts/plus-jakarta-sans:vf@latest/latin-wght-italic.woff2 |
| `OFL.txt` | 4 402 o | https://raw.githubusercontent.com/tokotype/PlusJakartaSans/master/OFL.txt |

## Atkinson Hyperlegible Next (Braille Institute) — plus en service

Police des étapes 2 à 18 et des lots R1 à R6 (DF-49), remplacée par
Plus Jakarta Sans en R7 (DF-56) : aucune feuille de style ne la charge
plus. Le dossier `atkinson-hyperlegible-next/` est laissé en place, car
aucun fichier n'est supprimé sans accord explicite (règle 4 de
CLAUDE.md) ; sa suppression est une décision à valider.

- Date du téléchargement : 7 décembre 2026 (21 h 50 UTC)
- Fontsource : version de paquet 5.3.1, version de police v7, modifiée
  le 2025-09-05.

| Fichier | Taille | URL |
|---|---|---|
| `atkinson-hyperlegible-next-latin-wght-normal.woff2` | 33 996 o | https://cdn.jsdelivr.net/fontsource/fonts/atkinson-hyperlegible-next:vf@5.3.1/latin-wght-normal.woff2 |
| `atkinson-hyperlegible-next-latin-ext-wght-normal.woff2` | 19 092 o | https://cdn.jsdelivr.net/fontsource/fonts/atkinson-hyperlegible-next:vf@5.3.1/latin-ext-wght-normal.woff2 |
| `atkinson-hyperlegible-next-latin-wght-italic.woff2` | 37 644 o | https://cdn.jsdelivr.net/fontsource/fonts/atkinson-hyperlegible-next:vf@5.3.1/latin-wght-italic.woff2 |
| `atkinson-hyperlegible-next-latin-ext-wght-italic.woff2` | 20 132 o | https://cdn.jsdelivr.net/fontsource/fonts/atkinson-hyperlegible-next:vf@5.3.1/latin-ext-wght-italic.woff2 |
| `OFL.txt` | 4 431 o | https://raw.githubusercontent.com/googlefonts/atkinson-hyperlegible-next/main/OFL.txt |

## Variante Mono retirée (décision DF-12)

Atkinson Hyperlegible Mono avait été téléchargée à l'étape 2 en secours
pour les décomptes. La mesure ayant montré que les chiffres tabulaires
d'Atkinson Hyperlegible Next sont disponibles, le dossier
`atkinson-hyperlegible-mono/` et ses `@font-face` ont été supprimés à
l'étape 3. Les noms de jetons affichés sur /styleguide utilisent les
polices à chasse fixe du système (jeton `--police-code`), sans fichier.

## Sous-ensemble (unicode-range, repris de l'API Fontsource)

- latin : U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA,
  U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191,
  U+2193, U+2212, U+2215, U+FEFF, U+FFFD

Ces URL sont la provenance des fichiers ; elles ne sont référencées par
aucune feuille de style (voir `../css/polices.css`).
