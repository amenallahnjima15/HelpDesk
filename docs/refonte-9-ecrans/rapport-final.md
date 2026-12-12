# Refonte 9 écrans — rapport final

Branche `refonte-9-ecrans`, huit commits (phases 0 à 7), à partir de `5d227fd`. Aucun merge, aucun
rebase, aucune poussée, aucune étiquette : `maquette-frontend-1.0` reste sur `38d8434` ; le stash
« avant-refonte-9-ecrans » est conservé.

## 1. Ce qui a été livré

| Phase | Commit | Contenu |
|---|---|---|
| 0 | 9ec0130 | Audit, correspondance écran par écran, jetons mesurés, décisions D-01 à D-09 et C-01 à C-10 |
| 1 | 829c58a | Jetons (deux thèmes), coque (nom sur deux lignes, barre en dégradé, « Déconnexion » en bas), cartes teintées, courbe monotone à trous et lisible au clavier, fonctions pures du domaine (taux par jour, taux d'une période, tendance, actifs par priorité et par équipe) |
| 2 | 5edd8c9 | Connexion ; accueil du technicien (D-01, D-02 : grille de quatre colonnes, Performance SLA avec période et tendance, évolution en courbe, Tickets prioritaires) ; liste (D-04) ; fiche (frise, boîte du temps) ; nouveau ticket en deux colonnes ; profil, onglet Activité (D-08) |
| 3 | 07642d7 | Demandeur : constat d'un engagement fini, titres de liste sans mot seul |
| 4 | ea1b3b4 | Responsable : supervision (Performance SLA par jour, Tickets par équipe, Alertes) ; rapports en quatre onglets (D-09) avec la répartition par priorité |
| 5 | 1b65a5a | Administrateur : filtres sur une ligne, rôle en pastille neutre |
| 6 | (ce commit) | Passe transversale, revue indépendante et corrections, audit des onglets par leur adresse, README, rapport final |

Comptes rendus de phase : `helpdesk-web/target/refonte/9e/phase-N-compte-rendu.md` (hors dépôt) ;
suivi : `IMPLEMENTATION_PROGRESS.md`.

## 2. Ce qui n'a pas changé (section 4 du cahier de la refonte)

Adresses et routes, connexion, session et garde de la maquette, matrice des permissions, menus par rôle,
clés et formats du stockage local, calculs SLA et de priorité (aucune fonction existante du domaine
modifiée ; cinq fonctions pures ajoutées et testées), étapes de confirmation et libellés du cahier.
Aucune fonction, action, indicateur, filtre, validation ni test retiré ou affaibli. Aucune dépendance.

## 3. Écarts avec la référence

Voir `03-decisions.md` (D-01 à D-09, C-01 à C-10). En plus :

- Fiche (écran 4) : l'onglet « Détails » n'est pas ajouté. Description, informations et engagements
  restent affichés en permanence au-dessus des onglets (rien n'est caché derrière un clic), et les
  raccourcis « 1 », « 2 », « 3 » (DF-37) gardent leurs trois onglets. Le menu « Actions ▾ » de la
  référence correspond à « Autres actions » (mêmes libellés, permissions et confirmations).
- Supervision : six cartes de synthèse en deux rangées de trois (et non 4 + 2) : rangées complètes,
  même largeur, aucune carte seule ; quatre colonnes quand les deux files complémentaires sont masquées.
- Valeurs : aucune valeur de la référence n'est reprise ; tendances seulement sur l'accueil (D-03), pas de
  « Tickets par mois » (C-09), pas de photo (initiales, C-03), pas de pièce jointe (C-07).

Phase 7 (retouches de fidélité, compte rendu `helpdesk-web/target/refonte/9e/phase-7-compte-rendu.md`) a
rapproché : les cartes de chiffres (fond teinté, rond plein), le menu Statut avec ses nombres (D-04, plus
de rangée d'onglets), les lignes d'une ligne à 1 440 px (liste, accueil), le 👋, la fiche (métadonnées sur
deux lignes au plus, « Autres actions » sur la ligne des boutons), le profil (dernière connexion, grand
avatar, rôle en pastille), le nouveau ticket (fil d'Ariane, deux colonnes), la connexion (sans carte,
courbe bleue) et l'adresse électronique d'une ligne dans les utilisateurs. Écarts gardés, avec leur source :

- Liste : les filtres rapides À risque, Dépassés et Escaladés restent au-dessus de la barre de filtres
  (DF-30 et le test « trois filtres rapides au-dessus de la barre ») au lieu de passer dans « Plus de
  filtres » ; ils restent les seuls contrôles de ces filtres rapides.
- Liste : une ligne de ticket pas encore pris en charge garde trois lignes dans la colonne Échéance
  (« Prise en charge avant jj/mm/aaaa hh:mm », texte fixé par DF-28 B3 et son test) : sur une ligne,
  le tableau défilerait à 1 440 et 1 920 px.
- Nouveau ticket : « Enregistrer » reste avant « Abandonner » (à gauche) : l'ordre du code est celui
  de la rubrique 3 D (test « champs dans l'ordre ») et l'ordre du focus doit suivre l'ordre visuel.
- Connexion : le sous-titre reste « Gestion des incidents informatiques et suivi des engagements de
  service. » (décision DF-25, texte retenu tel quel).
- Utilisateurs : « Actif » reste en pastille neutre, sans vert : le vert est réservé aux états du temps
  SLA (règle 8, DF-55) et l'état d'un référentiel n'a pas de couleur (DF-05) ; le texte et la forme du
  point distinguent les deux états.
- Cartes : le pictogramme est blanc en thème clair mais prend `--sur-principal` (marine) en thème
  sombre, où le blanc sur les tons clairs du sombre tombe sous 3:1.

## 4. Vérifications finales

Deux recettes complètes, après toutes les corrections de la phase 6 :

| Contrôle | Recette 1 | Recette 2 | Départ (phase 0) |
|---|---|---|---|
| npm test | 714 / 714 | 714 / 714 | 689 |
| npm run verifier | 292 OK, 0 KO | 292 OK, 0 KO | 294 (deux ressources de moins : l'accueil n'importe plus le graphique en colonnes) |
| npm run audit | 140 744 contrôles, 0 KO | 140 379 contrôles, 0 KO | — |
| npm run recette | 7 phases, 185 tests du navigateur (Chrome puis Edge), 0 KO | idem, 0 KO | 185 |

L'écart du nombre de contrôles d'audit entre les deux recettes vient des données : temps SLA calculés
sur l'heure réelle, donc quelques lignes et états différents d'une minute à l'autre. L'audit couvre
désormais aussi `/app/rapports#sla`, `#tickets`, `#equipes` et `/app/profil#activite` : un panneau
d'onglet masqué n'était pas contrôlé.

Passes transversales :

- Visuelle : 848 captures (chaque page et état × rôle, 360/768/1 024/1 280/1 440/1 920 px, clair et
  sombre), `helpdesk-web/target/refonte/9e/phase-6/controle`. Relevés restants, tous des faux positifs
  connus ou des dispositions voulues : titres de liste limités à deux lignes (le détecteur mesure les
  lignes masquées), titres d'activité en points de suspension, icône au-dessus du message des états vides,
  en-têtes de tableau d'un mot par ligne à 360 px dans leur cadre défilant, nom et service du demandeur
  qui passent à la ligne dans la fiche à 768 px. Planches : `phase-6/planche-p6-1920-a.png` et `-b.png`.
- Clavier (ordre du focus = ordre visuel sur chaque page connectée, dialogues, tiroir, nouveau ticket au
  clavier, focus visible), contraste (deux thèmes), moins d'animations et couleurs forcées : contrôlés
  par l'audit à chaque recette, 0 KO.
- Tag `maquette-frontend-1.0` sur `38d8434`, stash conservé, aucun serveur laissé en marche.

## 5. Revue indépendante

Un agent distinct a relu le diff complet (`9ec0130..HEAD`, code et transposition-jsp.md) sans
connaître mes conclusions. Sept constats ; six corrigés en phase 6, un gardé avec sa raison.

| # | Constat | Suite |
|---|---|---|
| 1 | Graphiques de la supervision sans `data-complementaire` (DF-06), alors que ceux de l'accueil l'ont | Corrigé : bloc `.supervision-graphiques` marqué ; il disparaît avec le réglage « complementaires » |
| 2 | Actualisation de 30 s : la courbe redessinée remettait le curseur de lecture au dernier jour et redonnait le focus (annonce répétée, contraire à B10) | Corrigé : `poserGraphiqueCourbe` (composants/graphique-courbe.js) ne redessine que si les données changent, et garde alors l'abscisse lue et le focus ; une alerte tombée à 0 pendant qu'elle a le focus reste focalisable |
| 3 | L'alerte « n tickets dépassés » mène à la file de la page, la carte de synthèse au même nombre mène à la liste | Gardé : la correspondance de la phase 0 (écran 5) fixe le lien de l'alerte vers sa file sur la page ; la carte de synthèse garde son lien DF-53. Même nombre, même sélection (DF-26) |
| 4 | Libellés de filtre masqués à l'écran (Catégorie de la liste, Rôle et État de l'administration) : WCAG 3.3.2 | Corrigé : libellés visibles, à gauche de leur champ, sur la même ligne |
| 5 | L'onglet des rapports perdu en changeant de période ou en revenant d'une fiche | Corrigé : l'onglet reste dans l'adresse (`history.replaceState`, sans entrée d'historique), dans l'action du formulaire de période, dans les raccourcis 7/30/90 j et dans le retour des fiches (onglet Tickets) |
| 6 | transposition-jsp.md : `graphiques`, `periode`, `prioritaires` absents du tableau des objets de vue de l'accueil, `vue.graphiques` de la supervision non décrit ; commentaire de `actifsParPriorite` trompeur | Corrigé : lignes ajoutées ; commentaire rectifié (définition pure, l'accueil compte par la sélection de la liste ouverte, DF-26) |
| 7 | Règle `.filtre-en-ligne { width: auto }` sans effet (écrasée plus loin) | Corrigé : règle déplacée après `.filtre-champ`, plus spécifique |

Tests ajoutés pour chaque correction (refonte-9e.test.mjs) ; un test de la phase 5 (libellés masqués)
et un de la phase 2 (nom de la fonction appelée pour la courbe) suivent ces changements voulus, sans
rien assouplir.

## 6. Procédure Lighthouse (à jouer par vous)

Lighthouse n'est pas lancé par les outils du projet (aucune dépendance). Procédure, dans Chrome :

1. Depuis `helpdesk-web` : `npm.cmd run dev`, puis ouvrir `http://localhost:5173/connexion`.
2. Se connecter avec le compte du rôle à mesurer (mot de passe commun `Demo2026`, README) :
   `tech.proximite1@helpdesk.example` (technicien), `demandeur1@helpdesk.example` (demandeur),
   `responsable@helpdesk.example` (responsable), `admin@helpdesk.example` (administrateur).
3. Ouvrir la page à mesurer (par exemple `/app/accueil`, `/app/tickets?vue=mes-tickets`,
   `/app/supervision`, `/app/rapports`, `/app/admin/utilisateurs`).
4. Outils de développement (F12) > onglet Lighthouse. Dans les options, **décocher « Effacer le
   stockage »** (Clear storage) : sinon la session de la maquette (sessionStorage) est effacée et la
   page mesurée devient la page de connexion.
5. Mode « Navigation », appareil **Ordinateur** ; cocher les quatre catégories : Performances,
   Accessibilité, Bonnes pratiques, SEO. Lancer l'analyse.
6. Recommencer avec l'appareil **Mobile**.
7. Cible : **95 ou plus** dans chaque catégorie. Arrêter ensuite le serveur (Ctrl+C dans son terminal).

Remarques : la maquette sert des modules ES non regroupés et sans compression (serveur de
développement) ; un score de performance inférieur sur mobile vient d'abord de là et non des pages.
La catégorie SEO peut relever l'absence de `robots.txt` : sans objet pour une application interne
derrière une connexion.

## 7. Incidents de méthode

- Phase 2 : des planches (Chrome) ont été produites pendant un `npm run audit`, contre la consigne. L'audit
  a fini à 0 KO, puis la recette a rejoué l'audit seule, à 0 KO.
- Phase 3 : des modifications de la phase 4 ont été faites pendant l'audit de la phase 3. Elles ont été
  mises de côté, la recette rejouée seule sur l'état de la phase 3 (0 KO) avant son commit, puis rétablies.
- Phase 5 : les libellés de filtre masqués à l'écran ont été rendus visibles en phase 6 (revue, constat 4).

Détails : comptes rendus de phase (`helpdesk-web/target/refonte/9e/`).

## 8. Ce que je n'ai pas pu vérifier

- Lighthouse (procédure ci-dessus) : non lancé.
- Lecteurs d'écran réels (NVDA, VoiceOver) : non utilisés ; l'audit contrôle noms accessibles, rôles,
  références ARIA, ordre du focus et messages.
- Navigateurs autres que Chrome et Edge (Firefox, Safari) : non testés.
- Onglet des rapports gardé dans l'adresse (correction 5 de la revue) : vérifié par tests unitaires
  (fragments, retour de fiche accepté par `nettoyerRetour`) et par l'audit de chaque onglet ouvert par
  son adresse ; le clic sur un onglet puis le changement de période n'a pas été rejoué dans le navigateur.
- Courbe non redessinée à l'actualisation quand les données ne changent pas (correction 2) : vérifié par
  lecture et par test de structure ; l'attente de 30 secondes avec le focus sur la courbe n'a pas été
  rejouée dans le navigateur.
