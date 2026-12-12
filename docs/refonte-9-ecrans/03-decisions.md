# Refonte 9 écrans — 03. Décisions

Chaque décision applique le défaut de la section 6.10 du cahier de la refonte, sauf mention contraire
justifiée par le code (section 4 : aucune règle, permission, adresse ou calcul changé ; section 7 :
aucune donnée inventée). Les conflits avec une décision validée antérieure sont notés avec leur choix.

## D-01 — Cartes de chiffres du technicien (4 dans la référence, 7 aujourd'hui)

- Défaut appliqué : les sept compteurs sont gardés (Affectés, En cours, En attente, Rouverts ; À risque,
  Dépassés ; File de l'équipe), dans le style teinté de la référence (cercle d'icône et chiffre sur une
  ligne, libellé dessous, R10 décision 2.1). Le salut et l'illustration restent en tête, l'illustration à
  droite comme dans la référence.
- Disposition : à 1 440 px, sept cartes sur une rangée donneraient environ 125 px par carte : le libellé
  « File de l'équipe Assistance de proximité » demande plus de deux lignes. Donc **deux rangées de
  cartes de même largeur** (grille de quatre colonnes : Mes tickets sur la première rangée ; Échéances
  et Équipe sur la seconde, trois cartes de la même largeur que celles du dessus, jamais une carte
  étirée seule). Les titres de groupe (Mes tickets, Échéances, Équipe) restent : ce sont des titres de
  section (h2) qui structurent la page pour les lecteurs d'écran (ENF-ACC).
- Même règle pour les autres rôles : demandeur 2 cartes, responsable 4 cartes, administrateur 6 cartes
  (4 + 2 de même largeur).
- Impact : aucun clic de plus ; mêmes compteurs, mêmes liens (DF-26), mêmes valeurs.

## D-02 — Ordre de l'accueil du technicien comme la référence

- Défaut appliqué : rangée de chiffres, puis rangée de trois cartes « Performance SLA », « Évolution
  des tickets », « Tickets prioritaires », puis la liste « À traiter en premier » en pleine largeur, dans
  le style « Tickets récents » (une ligne par ticket : référence, sujet, priorité, statut, temps SLA et
  son état ; « Voir tout → »).
- Conflit : **annule la décision R10 2.2** (liste avant les graphiques ; colonnes groupées). Choix :
  la demande d'une reproduction exacte de la référence prime (section 3, exception au point 3).
  « Évolution des tickets » redevient une courbe, avec interpolation **monotone** (cubique de
  Fritsch-Carlson : aucun dépassement sous 0 ni au-dessus du maximum), aire douce, info-bulle au
  survol et au focus clavier ; même fonction du domaine (`evolutionTickets`), même tableau de valeurs
  pour les lecteurs d'écran.
- Les trois cartes du milieu ont la même hauteur sans grand vide : l'anneau et la liste par priorité
  sont centrés verticalement, la courbe s'étend.
- Ordre du code = ordre visuel (WCAG 2.4.3) : les blocs sont réordonnés dans la vue, aucun ordre
  imposé par la grille seule.
- Impact : la liste passe sous le premier écran à 1 280 × 800 ; elle reste à un clic par « Mes
  tickets » (menu) et par chaque compteur.

## D-03 — Tendances (« +2 % », « +12 % »)

- Défaut appliqué : une tendance n'est montrée que si une fonction pure et testée du domaine la calcule
  contre la **période précédente de même longueur**, et que le libellé nomme cette période
  (« vs 7 jours précédents »). Si la période précédente n'a aucune donnée (taux null, zéro ticket),
  aucune tendance.
- Fonction : `tendance(actuel, precedent)` dans `domaine/sla.js` (écart en points pour un taux, en
  nombre pour un volume ; null si l'une des deux valeurs manque), tests dans domaine-sla.
- Où : « Performance SLA » de l'accueil, si le taux y est calculé sur une période. Constat de l'audit
  (00-audit.md, 5h et 5k) : le taux de l'accueil porte sur **tous** les tickets résolus visibles, sans
  borne de date, et la supervision n'a **aucune période** (état en temps réel). Il n'existe donc pas de
  « période précédente de même longueur » pour ces chiffres : **aucune tendance** n'est montrée sur la
  supervision ; sur l'accueil, la tendance n'apparaît qu'avec le taux sur 7 jours défini en phase 2
  (`tauxRespectPeriode`, fonction pure testée) comparé aux 7 jours précédents, et disparaît si l'une
  des deux périodes n'a aucun ticket résolu. Jamais de tendance inventée ; marquée `data-complementaire`.

## D-04 — Filtres des listes de tickets

- Défaut appliqué : listes déroulantes « Statut », « Priorité », « Catégorie » en ligne, comme la
  référence, avec les compteurs dans les options là où ils existent aujourd'hui. Chaque autre filtre
  existant (état SLA, escaladés, équipe, technicien, période, texte…) va dans un panneau « Plus de
  filtres », avec le nombre de filtres actifs et « Effacer les filtres ». Aucun filtre ne disparaît ;
  les adresses restent produites par `filtresDeListe` / `adresseDeListe` (DF-26, DF-28).
- Si la liste a aujourd'hui des onglets de statut à compteurs, ils deviennent la liste déroulante
  « Statut » (mêmes valeurs, mêmes compteurs dans les options).

## D-05 — « Performance SLA » par jour (supervision)

- Défaut appliqué : taux de respect quotidien calculé sur les tickets réellement résolus, par une
  fonction pure et testée `tauxRespectParJour(tickets, maintenant, jours)` (domaine/sla.js), marquée
  `data-complementaire`. Un jour sans ticket résolu est un **trou** dans la courbe (valeur null), jamais
  un zéro.

## D-06 — Libellés

- Défaut appliqué : libellés du menu et tout libellé fixé par le cahier ou vérifié par un test restent
  tels quels (« Créer un compte », « Déclarer un ticket », « Se déconnecter », titres de page).
- Textes nouveaux (sous-titres, états vides, sous-titre de la barre « IT Service Management ») : formulation
  de la référence quand elle est vraie pour l'application.

## D-07 — Recherche texte dans les listes d'administration

- Défaut appliqué : un champ de recherche n'apparaît que si la recherche texte existe aujourd'hui pour
  cette liste ; sinon aucun champ (pas de fonction nouvelle).
- Constat (00-audit.md, 5f) : aucune liste d'administration n'a de recherche texte. Donc **aucun champ
  « Rechercher un utilisateur… »** ; les filtres existants (Utilisateurs : rôle, état ; Équipes et
  Catégories : état) deviennent des listes déroulantes « Tous rôles », « Tous états ». Pagination :
  Utilisateurs seulement (existante, 20 par page) ; aucune ajoutée ailleurs.

## D-08 — Activité du profil

- Défaut appliqué : « Activité » devient un onglet, comme la référence (Informations, Préférences,
  Sécurité, Activité) : un clic, dans la limite des trois clics (ENF-ERG-01).

## D-09 — Onglets des rapports

- Défaut appliqué : Vue d'ensemble (cartes de synthèse, anneau du respect, tickets par période,
  répartition par priorité) ; SLA (respect par priorité, prise en charge et résolution) ; Tickets
  (à risque et dépassés, volumes par catégorie) ; Équipes (charge par technicien, tickets par équipe).
  Rien n'est retiré ; le contrôle de période s'applique à tous les onglets.

## Conflits et choix supplémentaires

| N° | Conflit | Choix |
|---|---|---|
| C-01 | Référence : « Déconnexion » en bas de la barre latérale ; DF-43 : « Se déconnecter » visible dans la rangée du haut, avant le menu dans le code | Les deux : le bouton de la rangée du haut reste (DF-43, même nom accessible) ; « Déconnexion » s'ajoute en bas de la barre latérale, après le menu dans le code comme à l'écran (même formulaire POST /deconnexion). Le bouton « Réduire le menu » reste au-dessus |
| C-02 | Référence : menu technicien « Mes tickets, Nouveau ticket, Mon équipe, Rapports, Mon profil » ; cahier 9.1 : menu par rôle fixé | Menus du 9.1 inchangés (section 4) ; seule l'apparence suit la référence |
| C-03 | Référence : photo de profil | Initiales (section 4, aucune photo de personne) |
| C-04 | Référence : couleurs multiples dans « Tickets par équipe » et carte violette « Temps moyen » | Nuances de bleu avec légende (DF-55, décision R8) ; carte bleue |
| C-05 | Référence : « Rechercher un ticket… » dans un champ | Le champ dessiné ouvre la palette existante (Q16) ; son texte devient « Rechercher un ticket… » (nom accessible) |
| C-06 | Référence : flèches de tri sur les colonnes | Aucun tri par colonne n'existe (00-audit.md, 5e) : Exclu, aucune flèche (pas de bouton décoratif, règle 8) |
| C-07 | Référence : « Fichiers », « Pièces jointes », « capture_ecran.png » | Aucune pièce jointe dans le cahier ni les données (5d) : Exclu |
| C-08 | Référence : rafraîchissement du « Temps restant » | Existe déjà (30 s, en pause onglet caché, 5a) : rien d'ajouté, aucune seconde minuterie |
| C-09 | Rapports : « Tickets par mois » | Le contrat du 8.5 (DF-35) n'a pas de série temporelle de volumes ; l'application A ne lit que ce contrat. Voir la phase 4 : si aucun champ du contrat ne la porte, la carte est exclue (pas de champ inventé, pas d'endpoint ajouté) et notée comme blocage |
| C-10 | Supervision : sélecteur « 7 derniers jours » | La supervision n'a aucune période (5k) : seul le filtre d'équipe existant est dessiné à la place du sélecteur ; la courbe « Performance SLA » (D-05) annonce ses 7 jours dans son titre |
