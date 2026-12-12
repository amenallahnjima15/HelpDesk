# Refonte 9 écrans — 00. Audit de l'existant

Inventaire factuel de la maquette au commit `5d227fd` (branche `refonte-9-ecrans`). Aucune proposition de design. Chemins relatifs à `helpdesk-web/src/main/webapp/` ; scripts relatifs à `ressources/js/` ; `fichier:ligne` renvoie au code. Les relevés de docs/transposition-jsp.md ont été recoupés avec le code ; seuls les points vérifiés sont repris.

## 1. Pages

Table d'accès : `maquette/garde.js:25-32` (`ACCES`) : `/app/admin` administrateur ; `/app/supervision` et `/app/rapports` responsable ; reste de `/app` tout rôle authentifié ; hors `/app` public. Routes : `helpdesk-web/outils-maquette/routes.mjs:22-55`. Contrôleur choisi par `body[data-page]` dans `app.js:25-45`.

| Adresse | Vue (WEB-INF/vues/) | Contrôleur | Rôles | Cahier | h1 affiché |
|---|---|---|---|---|---|
| /connexion | connexion.html | pages/connexion.js | public | PG-01 | « Connexion » (connexion.html:94) |
| /deconnexion | deconnexion.html | pages/deconnexion.js | public (page technique, tient lieu du POST) | PG-01 | « Déconnexion », masqué (deconnexion.html:19) |
| /app/accueil | accueil.html | pages/accueil.js | tous | PG-02 | « Accueil » (accueil.html:31) |
| /app/tickets?vue=… | tickets/liste.html | pages/tickets-liste.js | mes-demandes : tous ; mes-tickets, file-equipe : technicien ; tous : responsable (`maquette/services/tickets.js:388-394`, `VUES.roles`) | PG-03 | libellé de la vue : « Mes demandes », « Mes tickets », « File de mon équipe », « Tous les tickets » (`noyau/adresse.js:87`, LIBELLES_VUES ; valeur statique liste.html:32) |
| /app/tickets/nouveau | tickets/nouveau.html | pages/tickets-nouveau.js | tous | PG-04 | « Nouveau ticket » (nouveau.html:33) |
| /app/tickets/detail?ref=…&retour=… | tickets/detail.html | pages/tickets-detail.js | tous, selon le périmètre (RG-TIC-07) | PG-05 | titre du ticket (`data-champ="titre"`, detail.html:67) |
| /app/tickets/action?ref=…&action=…&retour=… | tickets/action.html | pages/tickets-action.js | selon l'action | PG-06 | libellé de l'action (`data-champ="libelle"`, action.html:41) |
| /app/supervision[?equipe=&file=][#ancre] | supervision.html | pages/supervision.js | responsable | PG-07 | « Supervision » (supervision.html:34) |
| /app/rapports?du=&au= | rapports.html | pages/rapports.js | responsable | PG-08 (C) | « Rapports SLA » (rapports.html:35) |
| /app/profil | profil.html | pages/profil.js | tous | PG-13 (C) | « Mon profil » (profil.html:38) |
| /app/admin/utilisateurs | admin/utilisateurs.html | pages/admin-utilisateurs.js + pages/administration.js | administrateur | PG-09 | « Utilisateurs » puis titre du formulaire (`data-titre`, utilisateurs.html:38) |
| /app/admin/equipes | admin/equipes.html | pages/admin-equipes.js + administration.js | administrateur | PG-10 (C) | « Équipes » (equipes.html:34) |
| /app/admin/categories | admin/categories.html | pages/admin-categories.js + administration.js | administrateur | PG-11 (C) | « Catégories » (categories.html:34) |
| /app/admin/politiques-sla | admin/politiques-sla.html | pages/admin-politiques-sla.js + administration.js | administrateur | PG-12 | « Politiques SLA » (politiques-sla.html:33) |
| /erreur/403, /erreur/404, /erreur/500 (et toute adresse inconnue en 404) | erreur.html | pages/erreur.js | public | PG-14 | « Accès refusé » / « Page ou ticket introuvable » / « Une erreur inattendue s'est produite » (erreur.html:32, 38, 44) |
| /styleguide | outils/styleguide.html | maquette/styleguide.js | public, maquette seulement | styleguide | « Référence de design » (styleguide.html:18) |
| / | — (redirection vers /app/accueil) | — | — | — | — |

DF-41 n'est pas une page : c'est l'état « fonction complémentaire masquée » de rapports, admin équipes/catégories, action complémentaire, réinitialisation de mot de passe et file `?file=validations-echues` (phrase « Cette fonction complémentaire est masquée dans cette démonstration. »). Le profil ne l'applique pas (section seulement masquée, docs/transposition-jsp.md, PG-13 Remarques).

Menu par rôle (commun/entete.html:88-100) : tous : Accueil, Mes demandes, Nouveau ticket, Mon profil ; technicien : + Mes tickets, File de mon équipe ; responsable : + Supervision, Tous les tickets, Rapports (C) ; administrateur : + Utilisateurs, Équipes (C), Catégories (C), Politiques SLA. Outils de l'en-tête : « Rechercher » (tous, entete.html:56), « Activité, N nouvelle(s) » (demandeur, technicien, responsable, entete.html:61), « Thème sombre » (entete.html:69).

## 2. Actions et indicateurs par rôle

### 2.1 Accueil (PG-02)

Service unique `maquette/services/accueil.js:218` `tableauDeBord(utilisateur)`. Chaque compteur = nombre de lignes de la sélection de la liste qu'il ouvre (`accueil.js:126` `selectionner`, `:226`). Liens écrits dans la vue (accueil.html), égaux à `ADRESSES_COMPTEURS` (`accueil.js:53-100`).

| Rôle | Groupe (h2) | Carte (libellé) | Lien | Calcul |
|---|---|---|---|---|
| Demandeur | Mes demandes | Demandes en cours | /app/tickets?vue=mes-demandes&statut=NOUVEAU…REOUVERT | `tickets.js:selectionnerTickets` (Q03) |
| Demandeur | Mes demandes | À valider | /app/tickets?vue=mes-demandes&statut=RESOLU | idem |
| Technicien | Mes tickets | Affectés, En cours, En attente, Rouverts | /app/tickets?vue=mes-tickets&statut=<code> | idem (Q05) |
| Technicien | Échéances | À risque, Dépassés | /app/tickets?vue=mes-tickets&etatSla=A_RISQUE / DEPASSE | idem, état de résolution `domaine/sla.js:273 etatResolution` |
| Technicien | Équipe | File de l'équipe <nom> | /app/tickets?vue=file-equipe | idem (Q04) |
| Responsable | Affectation | Non affectés | /app/tickets?vue=tous&statut=NOUVEAU | idem (Q16 sans texte) |
| Responsable | Échéances | À risque, Dépassés | /app/tickets?vue=tous&etatSla=… | idem (Q06, Q07) |
| Responsable | Escalades | Escaladés | /app/supervision#escalades | `supervision.js:53 selectionnerEscalades` (Q09) |
| Administrateur | Comptes actifs | Administrateurs, Responsables, Techniciens, Demandeurs | /app/admin/utilisateurs?role=<ROLE>&etat=actif | `referentiels.js:selectionnerUtilisateurs` |
| Administrateur | Référentiels | Équipes actives, Catégories actives | /app/admin/equipes?etat=actif, /app/admin/categories?etat=actif | `selectionnerEquipes`, `selectionnerCategories` |

Listes (5 lignes, `LIGNES_PAR_LISTE`, accueil.js:33 ; « Voir tout » = `ADRESSES_LISTES`, accueil.js:103-119) :

| Rôle | Liste (h2) | Contenu | Calcul |
|---|---|---|---|
| Demandeur | À valider | tickets Résolus, limite de contestation | `accueil.js:159 ligneAValider` (`cycle-de-vie.js:217 limiteValidation`, `:230 delaiValidationEchu`) |
| Demandeur | Mes dernières demandes | plus récentes d'abord | selectionnerTickets, vue mes-demandes |
| Technicien | À traiter en premier | statuts AFFECTE, EN_COURS, EN_ATTENTE, REOUVERT, par échéance de résolution, avec jauge | `accueil.js:148 jaugeResolution` |
| Responsable | Escaladés | les plus anciens d'abord | selectionnerEscalades (Q09) |
| Administrateur | aucune | — | — |

Graphiques :

| Rôle | Bloc | Calcul |
|---|---|---|
| Demandeur, technicien, responsable (`ROLES_GRAPHIQUES`, accueil.js:195 ; bloc `data-complementaire`, accueil.html:230) | « Évolution des tickets » : colonnes groupées Créés / Résolus par jour, note « Du jj/mm/aaaa au jj/mm/aaaa » | `accueil.js:180 graphiquesAccueil` → `domaine/sla.js:429 evolutionTickets` (7 jours, `JOURS_EVOLUTION`, sla.js:367), sur les tickets visibles (`voitTicket`) ; dessin `composants/graphique-colonnes.js:creerGraphiqueColonnes` (pages/accueil.js:207) |
| idem | « Taux de respect SLA » : anneau, note « Résolution dans le délai, tickets résolus ou clos » | `domaine/sla.js:460 tauxRespectResolution` (tickets RESOLU ou CLOS visibles, sans borne de date, taux entier ou null) ; dessin `composants/graphique-anneau.js:creerGraphiqueAnneau` (pages/accueil.js:221) |
| Responsable | « Répartition des tickets actifs » (barres par statut et par priorité, `data-complementaire`, accueil.html:181) | `supervision.js:101 compterActifs` (Q10), accueil.js:248-253 |

Ligne « Calculé à hh:mm » (`calculeLeTexte`, accueil.js:239). Aucune période paramétrable (voir 5h).

### 2.2 Fiche du ticket (PG-05)

Service `tickets.js:887 detail`. Bandeau : référence, titre, type, priorité, statut, marque d'escalade, actions. Rangée `dl.fiche-infos` : Demandeur, Équipe, Technicien assigné, Échéance (detail.html:84-96). Frise « Cycle de vie » (`cycle-de-vie.js:188 etapesDuCycle`, `tickets-detail.js:215 rendreFrise`). Carte « Engagements » : Prise en charge et Résolution (temps restant ou constat, jauge, Échéance, État), « Suspensions cumulées », « Motif d'attente » (detail.html:117-143) ; calcul `tickets.js:engagement` sur `sla.js:etatPriseEnCharge`, `etatResolution`, `tempsRestant`, `constatPriseEnCharge`, `constatResolution`. Carte « Qualification » : Catégorie, Qui est touché ?, Blocage du travail (detail.html:148-152). Sections Description, Solution.

Actions : `cycle-de-vie.js:107 ACTIONS` (13 codes `pg06`), permissions `permissions.js:40 MATRICE`, évaluation `cycle-de-vie.js:362 evaluerActions`. Au plus 3 boutons (`ACTIONS_PRINCIPALES_MAX`, tickets-detail.js:43), les autres dans « Autres actions » (`repartirActions`, :131) ; seul le premier est principal ; ordre : celles qui font avancer (`ACTIONS_QUI_FONT_AVANCER`, :116 : sAttribuer, prendreEnCharge, resoudre, confirmer, cloturerOffice, affecter en T2), puis sans champ, puis à champs, puis complémentaires.

| Code | Libellé affiché | Rôle (portée) | Statuts de départ (T) | C |
|---|---|---|---|---|
| affecter | Affecter (T2) / Réaffecter (T5) | Responsable | NOUVEAU (T2) ; AFFECTE, EN_COURS, REOUVERT (T5) | |
| sAttribuer | M'attribuer | Technicien de l'équipe | NOUVEAU (T3) ; refusé s'il est le demandeur | |
| prendreEnCharge | Prendre en charge (T4) / Reprendre (T7, T12) | Technicien affecté | AFFECTE ; EN_ATTENTE ; REOUVERT | |
| mettreEnAttente | Mettre en attente | Technicien affecté | EN_COURS (T6) | |
| resoudre | Résoudre | Technicien affecté | EN_COURS (T8), au moins une intervention | |
| confirmer | Confirmer | Demandeur du ticket | RESOLU (T9) | |
| contester | Contester | Demandeur du ticket | RESOLU (T11), délai de validation non échu | |
| annuler | Retirer (T14) / Annuler (T15) | Demandeur (NOUVEAU) ; responsable (actifs) | NOUVEAU ; NOUVEAU à REOUVERT sauf RESOLU | oui |
| requalifier | Requalifier | Technicien affecté ; responsable | statuts actifs ; technicien refusé si échéance de résolution dépassée | oui |
| transferer | Transférer | Technicien affecté ; responsable (seul si NOUVEAU) | NOUVEAU, AFFECTE, EN_COURS, REOUVERT (T13) | oui |
| escalader | Escalader | Technicien affecté | AFFECTE, EN_COURS, EN_ATTENTE, REOUVERT ; pas déjà escaladé | oui |
| leverEscalade | Lever l'escalade | Responsable | non finals ; ticket escaladé | oui |
| cloturerOffice | Clôturer d'office | Responsable | RESOLU (T10), délai de validation échu | |

Sur la fiche s'ajoutent : commentaire public (tous, `COMMENTER_PUBLIC`), note interne (technicien de l'équipe, responsable), intervention (technicien affecté, EN_COURS). Actions sans champ (sAttribuer, prendreEnCharge) postées depuis la fiche ; les autres ouvrent /app/tickets/action.

### 2.3 Supervision (PG-07)

Service `supervision.js:350 tableauSupervision(utilisateur, { equipe, file })`. Indicateurs du haut : six cartes `a[data-synthese]` (supervision.html:86-91), une par file, valeur = `file.nombre` ; lien : escaladés → /app/supervision[?equipe]#escalades ; retard et validations échues → file entière sur la page ; autres → liste filtrée (`pages/supervision.js:174 adresseSynthese`, `:187 rendreSynthese`).

| Bloc (ordre de la vue) | Calcul |
|---|---|
| Synthèse des files (6 cartes) | longueur des sélections ci-dessous |
| Escaladés (#escalades, C) | `supervision.js:53 selectionnerEscalades` (Q09) |
| Tickets actifs (tableau statut × priorité, totaux) | `supervision.js:119 croiserActifs` (Q10) |
| En retard de prise en charge (#retard-prise-en-charge) | `:58 selectionnerRetardPriseEnCharge` ; action Affecter |
| À risque (#a-risque) | `:65 selectionnerARisque` (Q06) |
| Dépassés (#depasses) | `:70 selectionnerDepasses` (Q07) |
| Non affectés (#non-affectes) | `:79 selectionnerNonAffectes` ; action Affecter |
| Résolus dont la validation est échue (#validations-echues, C) | `:89 selectionnerValidationsEchues` ; action Clôturer d'office |
| Charge par technicien | `maquette/services/selections.js:37 chargesTechniciens` (Q11) |
| Politiques SLA en vigueur | politiques du magasin (lecture) |

Définition des files : `supervision.js:147-153` (FILES). Au plus 20 lignes par file (`LIGNES_PAR_FILE`).

### 2.4 Rapports (PG-08)

Client `maquette/services/rapports.js:201 lireRapports` ; appels parallèles à l'application B simulée (`maquette/services/reporting.js`) : `synthese(du, au)` :259, `slaParPriorite(du, au)` :271, `chargeTechniciens()` :283, `ticketsARisque()` :308, `volumesParCategorie(du, au)` :350 ; `sante()` :337 existe mais n'est pas lu par la page.

| Bloc (h2) | Contenu affiché | Calcul |
|---|---|---|
| Synthèse <période> | 6 cartes : Créés, Résolus, Clos, Annulés, Rouverts, Stock ouvert ; 4 mesures : Respect de la prise en charge, Respect de la résolution (« 82,9 % »), Délai moyen de prise en charge, Délai moyen de résolution ; anneau dans le délai / hors délai | `reporting.js:163 calculerSynthese` ; vues `rapports.js:60 vueSynthese`, `:98 vueRespect` ; anneau `pages/rapports.js:140 rendreRespect` |
| Respect de la résolution par priorité | tableau Priorité, Délai cible, Résolus, Dans le délai, Hors délai, Taux de respect, Délai moyen ; barres de taux | `reporting.js:190 calculerSlaParPriorite` ; `rapports.js:80 vuePriorites` ; `pages/rapports.js:40 barresTaux` |
| Charge par technicien | tableau Technicien, Équipe, Affectés, En cours, En attente, Rouverts, Charge totale, À risque, Dépassés ; barres de charge totale | `reporting.js:283 chargeTechniciens` |
| Tickets à risque et dépassés (n) | tableau Ticket, Priorité, Statut, Équipe, Technicien, Échéance de résolution | `reporting.js:308 ticketsARisque` ; `rapports.js:106 vueARisque` |
| Volumes par catégorie (C) | tableau Catégorie, Type, Tickets, Part ; barres | `reporting.js:212 calculerVolumes` ; `rapports.js:119 vueVolumes` |

Ligne « Calculé le jj/mm/aaaa hh:mm » (pages/rapports.js:312).

### 2.5 Indicateurs par rôle (résumé)

| Rôle | Accueil | Fiche | Supervision | Rapports |
|---|---|---|---|---|
| Demandeur | 2 cartes, 2 listes, 2 graphiques | Échanges seuls ; actions annuler (Retirer), confirmer, contester | 403 | 403 |
| Technicien | 7 cartes, 1 liste, 2 graphiques | Échanges, Interventions, Historique ; actions sAttribuer, prendreEnCharge, mettreEnAttente, resoudre, requalifier, transferer, escalader (+ ses propres demandes comme demandeur) | 403 | 403 |
| Responsable | 4 cartes, 1 liste, 2 graphiques, répartition | 3 onglets ; affecter, annuler, requalifier, transferer, leverEscalade, cloturerOffice | oui | oui |
| Administrateur | 6 cartes, aucune liste ni graphique | Échanges seuls (portée SIENS) ; annuler (Retirer), confirmer, contester sur ses demandes | 403 | 403 |

## 3. Formulaires

| Formulaire | Champs (name : libellé) | Validation (fonction) | Messages principaux |
|---|---|---|---|
| Connexion (POST /connexion) | email : Adresse électronique ; motDePasse : Mot de passe (connexion.html:102-116) | `pages/connexion.js:27 CHAMPS_OBLIGATOIRES` ; `maquette/services/comptes.js:85 authentifier` | « Saisissez votre adresse électronique. » ; « Saisissez votre mot de passe. » ; « Adresse électronique ou mot de passe incorrect. » |
| Nouveau ticket (POST) | titre : Titre ; description : Description ; categorieId : Catégorie (optgroup Incidents / Demandes) ; impact : Qui est touché ? (3 cartes) ; urgence : À quel point le travail est-il bloqué ? (3 cartes) ; demandeurId : Collaborateur concerné (C, technicien et responsable) (nouveau.html:58-121) | `domaine/validation.js:72 validerTicket` ; `tickets.js:741 controlerDeclaration`, messages `tickets.js:679 MESSAGES_DECLARATION` | « Le titre compte 5 à 120 caractères. » ; « La description compte 20 à 4 000 caractères. » ; « Choisissez une catégorie. » ; « Catégorie indisponible. » ; « Choisissez une réponse. » ; « Choisissez un collaborateur actif. » ; résumé « Le ticket n'est pas enregistré. Corrigez les champs signalés : » |
| Commentaire (POST /app/tickets/commentaires) | contenu : Votre commentaire ; interne : Note interne, invisible du demandeur (support) ; ref, versionAttendue cachés (detail.html:182-197) | `validation.js:191 validerCommentaire` | « Le commentaire est obligatoire. » ; « … de 1 à 4 000 caractères (N actuellement). » |
| Intervention (POST /app/tickets/interventions) | type : Type ; dateDebut : Début (datetime-local) ; dureeMin : Durée en minutes ; compteRendu : Compte rendu (detail.html:211-246) | `validation.js:204 validerIntervention` | « Choisissez le type d'intervention. » ; « Indiquez la date et l'heure de début. » ; « Le début doit se situer entre la création du ticket et maintenant. » ; « La durée est un nombre entier de minutes, de 1 à 1 440. » ; compte rendu 10 à 2 000 |
| Action sans champ (fiche) | ref, action, versionAttendue (detail.html:309-313) | `cycle-de-vie.js:724 appliquerAction` | conflit : « Ce ticket a été modifié, rechargez la fiche. » |
| affecter | technicienId : Technicien (radios avec charge) | domaine (RG-AFF-02, RG-AFF-09) | « Choisissez un technicien actif. » ; « Ce technicien traite déjà le ticket. » |
| mettreEnAttente | motifAttente : Motif de l'attente ; message : Message au demandeur | `validation.js:90 validerMiseEnAttente` | motif obligatoire ; message 10 à 1 000 |
| resoudre | solution : Solution ; motifDepassement : Motif de dépassement (hors délai) | `validation.js:103 validerResolution` | solution 20 à 4 000 ; motif 10 à 500 ; « Enregistrez au moins une intervention avant de résoudre le ticket. » |
| confirmer | noteSatisfaction : Note de satisfaction (Sans note, 1 à 5 ; C) | `validation.js:111 validerConfirmation` | « La note est un nombre entier de 1 à 5. » |
| contester | motif : Motif de la contestation | `validation.js:122 validerContestation` | 10 à 1 000 ; délai échu → 403 |
| annuler (C) | T15 : motifAnnulation : Motif de l'annulation ; precision : Précision ; T14 : motif imposé affiché | `validation.js:133 validerAnnulation` | « Choisissez le motif de l'annulation. » |
| requalifier (C) | categorieId : Catégorie ; impact, urgence ; motif : Motif de la requalification ; aperçu de priorité | `validation.js:146 validerRequalification` | « Modifiez au moins la catégorie, l'impact ou l'urgence. » ; motif 10 à 500 |
| transferer (C) | equipeId : Équipe cible ; motif : Motif du transfert | `validation.js:169 validerTransfert` | « Choisissez l'équipe cible. » ; motif 10 à 500 |
| escalader (C) | motif : Motif de l'escalade | `validation.js:177 validerEscalade` | 10 à 500 |
| leverEscalade (C) | decision : Décision | `validation.js:184 validerLeveeEscalade` | 10 à 500 |
| cloturerOffice | aucun (confirmation) | domaine (RG-CLO-07) | délai non échu → 403 |
| Profil, mot de passe (POST /app/profil, C) | motDePasseActuel : Mot de passe actuel ; nouveauMotDePasse : Nouveau mot de passe ; confirmation : Confirmation du nouveau mot de passe (profil.html:119-130) | `comptes.js:40 controlerChangementMotDePasse`, `validation.js:227 validerMotDePasse` | « Mot de passe actuel incorrect. » ; « Au moins 8 caractères, dont une lettre et un chiffre. » ; « Le nouveau mot de passe doit différer de l'actuel. » ; « La confirmation ne correspond pas. » |
| Admin compte (nouveau, modifier) | nom, prenom, email (Adresse électronique), role, equipeId (si technicien), service, telephone, motDePasse (Mot de passe initial, création) (utilisateurs.html:121-172) | `referentiels.js:304 controlerCompte`, messages `referentiels.js:46-` | nom/prénom 1 à 60 ; adresse valide ≤ 120, « Cette adresse est déjà utilisée. » ; « Choisissez un rôle. » ; « Choisissez l'équipe du technicien. » ; service ≤ 80 ; téléphone ≤ 20 ; RG-REF-02 |
| Admin compte, réinitialisation (C) | motDePasse : Nouveau mot de passe ; confirmation : Confirmation (utilisateurs.html:221-228) | `validerMotDePasse` | « La confirmation ne correspond pas au mot de passe. » |
| Admin équipe | nom ; description (compteur 255) ; niveau (1 : première ligne, 2 : expertise) (equipes.html:95-111) | `referentiels.js:342 controlerEquipe` | nom 2 à 80, « Une équipe porte déjà ce nom. » ; « Choisissez le niveau 1 ou 2. » |
| Admin catégorie | nom ; description ; type (incident/demande) ; equipeDefautId : Équipe par défaut ; actif (case) (categories.html:96-127) | `referentiels.js:362 controlerCategorie` | nom 2 à 80, « Une catégorie porte déjà ce nom. » ; « Choisissez le type : incident ou demande. » ; « Choisissez une équipe par défaut active. » |
| Admin politique SLA | delaiPriseEnChargeMin ; delaiResolutionMin ; seuilAlertePct (politiques-sla.html:73-87) | `validation.js:242 validerPolitiqueSla` → `sla.js:97 validerPolitiques` | « <Nom> : … nombre entier de minutes strictement positif » ; résolution > prise en charge ; seuil 50 à 95 % ; pas de décroissance Critique → Basse |
| Confirmations admin (désactiver, activer) | aucun champ | `referentiels.js:573, 584, 689, 776` | refus RG-AFF-07, RG-REF-08, RG-REF-06 en encart |

Résumé d'erreurs commun admin et profil : « L'enregistrement a échoué : corrigez les champs signalés. » (`pages/administration.js`, `TITRE_RESUME`). Action : « L'action n'a pas été enregistrée : corrigez les champs signalés. ».

## 4. Listes

### 4.1 Liste des tickets (PG-03)

Service `tickets.js:830 rechercher` → `selectionnerTickets` ; paramètres lus par `noyau/adresse.js:121 filtresDeListe`, écrits par `:155 adresseDeListe` (ordre : vue, statut, priorite, etatSla, escalade, texte, categorie, equipe, technicien, page).

Colonnes (liste.html:183-190), identiques pour toutes les vues sauf la colonne personne et la colonne d'action : Ticket (référence + titre), Priorité, Statut, SLA (temps + pastille d'état), Échéance, Technicien (mes-demandes, tous) ou Demandeur (mes-tickets, file-equipe) (`VUES.personne`, tickets.js:388-393), Catégorie (type dessous), Action (file-equipe : bouton « M'attribuer ») ou Actions (autres vues : menu « … » des actions permises).

| Vue | Rôle | Requête | Tri imposé (tickets.js:400-407) | Filtres disponibles |
|---|---|---|---|---|
| mes-demandes | tous | Q03 | plus récents d'abord | onglets de statut, filtres rapides, statut, priorité, texte (C), catégorie (C), état SLA (C) |
| mes-tickets | technicien | Q05 (sans statut : tous sauf CLOS, ANNULE) | échéance de résolution croissante | idem |
| file-equipe | technicien | Q04 (NOUVEAU de l'équipe) | échéance de prise en charge croissante | priorité, texte (C), catégorie (C) ; ni statut, ni état SLA, ni filtres rapides, ni onglets |
| tous | responsable | Q16 | plus récents d'abord | idem mes-demandes + équipe (C), technicien (C) |

Paramètres GET : `vue`, `statut` (répétable), `priorite` (répétable), `etatSla`, `escalade=oui`, `texte` (≤ 100 caractères, `LONGUEUR_RECHERCHE`, tickets.js:38), `categorie`, `equipe`, `technicien`, `page`.

- Onglets de statut avec compteurs (liste.html:48-50, `tickets.js:584 STATUTS_ONGLETS`, `:586 ongletsStatut`, `pages/tickets-liste.js:343 remplirOngletsStatut`) : Tous, Nouveau, Affecté, En cours, En attente, Résolu, Clos ; nombre de chaque onglet par `selectionnerTickets` ; absents en file-equipe.
- Filtres rapides (liste.html:60-64, `tickets.js:651 FILTRES_RAPIDES`) : « À risque » (etatSla=A_RISQUE), « Dépassés » (etatSla=DEPASSE), « Escaladés » (escalade=oui, C) ; absents en file-equipe.
- Filtres avancés repliés (`details`) : Statut (cases), Priorité (cases), Recherche « Référence ou mot du titre » (liste.html:108), Catégorie, Équipe, Technicien, État SLA ; boutons « Filtrer », « Effacer les filtres ».
- Tri par colonne : non (voir 5e).
- Pagination : 20 lignes (`LIGNES_PAR_PAGE`, tickets.js:36), `composants/pagination.js:53 creerPagination` (pages/tickets-liste.js:402) : texte « 21 à 40 sur 57 tickets » (`resumePagination`, pagination.js:26), liens « Précédent », numéros avec ellipses (7 positions au plus), « Suivant » ; liens absents s'il n'y a qu'une page. Résumé sous le titre : « 12 tickets ; statut : … ».

### 4.2 Files de supervision (PG-07)

Colonnes communes (supervision.html:104-212) : Ticket, Priorité, Statut, Équipe, Technicien, Échéance (de résolution pour escaladés, à risque, dépassés ; de prise en charge pour retard et non affectés ; limite de validation pour validations échues) ; colonne Action (Affecter / Clôturer d'office) pour retard, non affectés, validations échues. Filtre : `equipe` (GET, « Toutes les équipes ») seul ; paramètre `file` (file entière pour retard-prise-en-charge, validations-echues). Pas de période. Pas de tri par colonne ; ordre fixé par la sélection. Pas de pagination : 20 lignes par file, puis lien « Voir les N tickets » (liste filtrée) ou « Afficher les N tickets » (file entière). Tableaux « Tickets actifs » (Statut × Critique, Haute, Moyenne, Basse, Total), « Charge par technicien » (Technicien, Équipe, Affectés, En cours, En attente, Rouverts, Total, À risque, Dépassés), « Politiques SLA en vigueur » (Priorité, Délai de prise en charge, Délai de résolution, Seuil d'alerte).

### 4.3 Listes d'administration

| Liste | Colonnes | Filtres GET | Tri (fixe) | Pagination |
|---|---|---|---|---|
| Utilisateurs (utilisateurs.html:91-98) | Nom, Prénom, Adresse, Rôle, Équipe, État, Dernière connexion, Actions (Modifier ; Désactiver/Activer ; Réinitialiser le mot de passe C) | `role`, `etat` (actif/inactif), `page` | rôle puis nom, prénom | oui, 20 (`COMPTES_PAR_PAGE`, referentiels.js:36 ; admin-utilisateurs.js:74), « 1 à 20 sur N comptes » |
| Équipes (equipes.html:74-78) | Nom, Niveau, Techniciens actifs, État, Actions | `etat` | par nom | non |
| Catégories (categories.html:74-79) | Nom, Type, Équipe par défaut, État, Tickets, Actions | `etat` | type puis nom | non |
| Politiques SLA (politiques-sla.html:48-53) | Priorité, Prise en charge, Résolution, Seuil d'alerte, Modifiée le, Actions | aucun | Critique → Basse (4 lignes) | non |

Résumé sous le titre : « n comptes », « n équipes », « n catégories ».

### 4.4 Rapports (PG-08)

Tableaux de la section 2.4. Filtre : `du`, `au` (GET, type date) et liens 7 j / 30 j / 90 j. Aucun filtre d'équipe (equipeId non envoyé). Pas de tri, pas de pagination ; à risque dans l'ordre de B (minutes restantes croissantes).

## 5. Réponses précises

### a. Rafraîchissement des valeurs SLA

Oui, minuterie de 30 s, sans décompte à la seconde :
- Fiche : `pages/tickets-detail.js:33` `PERIODE_RAFRAICHISSEMENT_MS = 30000` ; `:638-653` : `setInterval(rafraichir, 30000)`, `visibilitychange`, `surveillerChangements` ; `rafraichir` relit `detail()` et ne recalcule que `rendreEngagements` (temps, jauge, état ; saisies, actions et version inchangées). En pause onglet caché : `if (enCours || document.hidden || !verifierSessionSansActivite()) return;` (:639), refait au retour (`visibilitychange`).
- Accueil : `pages/accueil.js:29`, `:282-298` (tableau complet, `document.hidden` → pause, :283).
- Liste : `pages/tickets-liste.js:53`, `:520-535` (même schéma, :521).
- Supervision : `pages/supervision.js:20`, `:334-350` (même schéma, :335).
- Rapports : aucune minuterie ; recalcul seulement si le réglage « complementaires » change (`pages/rapports.js:335-337`).
- Le rafraîchissement ne prolonge pas la session (`verifierSessionSansActivite`). Propre à la maquette : en JSP, recalcul à chaque GET (transposition-jsp.md, C6).

### b. Recherche globale

- Bouton « Rechercher » (entete.html:56, `data-ouvre-palette`, Ctrl+K / Cmd+K) : ouvre la palette `dialog#palette` (commun/dialogues.html ; `pages/palette-commandes.js`, `composants/palette.js`, saisie temporisée palette.js:138).
- Résultats en trois groupes : Tickets, Pages (entrées du menu du rôle), Commandes (« Raccourcis clavier »). Une référence complète `TK-AAAA-NNNNNN` propose d'ouvrir la fiche (`MOTIF_REFERENCE`, palette-commandes.js:23).
- Service : `maquette/services/activite.js:187 rechercherPalette` → `:128 selectionnerPalette` : Q16 par `selectionnerTickets` sur chaque vue permise au rôle (mes-demandes, mes-tickets, file-equipe, tous), tous statuts, référence ou mot du titre sans casse ni accents ; plus récents d'abord ; 8 tickets au plus (`TICKETS_PALETTE`, :29) + total ; texte vide ou > 100 caractères : aucun.
- Champ texte dans la liste : oui, paramètre GET `texte` (liste.html:108, `data-complementaire`, placeholder « Référence ou mot du titre »), même recherche Q16 (`tickets.js:410 replier`), ≤ 100 caractères sinon « Le texte recherché compte 100 caractères au plus. ». Raccourci « / » sur les listes.

### c. Activité

- Bouton « Activité, N nouvelle(s) » (entete.html:61) et panneau `section#panneau-activite` « Activité récente » (entete.html:109-122), note « Les 20 événements les plus récents de vos tickets, hors vos propres actions. » ; bouton « Tout marquer comme lu » ; contrôleur `pages/fil-activite.js` (chargé au démarrage, rechargé sur signal de changement, :163-169 ; pas de minuterie).
- Qui le voit : demandeur, technicien, responsable (`data-roles`) ; jamais l'administrateur (`activite.js:57`, `actif: false`).
- Contenu (`activite.js:95 selectionnerActivite`, 20 au plus, `EVENEMENTS_FIL`) calculé sur l'historique, hors actions du compte : demandeur → historique de ses tickets ; technicien → ses tickets (affectés ou demandés) + créations/transferts de tickets Nouveau de son équipe ; responsable → affectations, réaffectations, escalades + dépassements en cours (« Échéance de résolution dépassée », « … de prise en charge dépassée », datés de l'échéance, `:72 depassements`). Ligne : référence (lien fiche), marque « Nouveau », action, titre, auteur (« Système » si aucun), ancienneté (« il y a 5 min »).
- État « lu » : `noyau/preferences.js` (stockage local, par compte).
- Le profil reprend les 5 premiers événements (`pages/profil.js:30 EVENEMENTS_PROFIL`, profil.html:103).

### d. Pièces jointes

Non. Aucune donnée (jeu-demonstration.js, magasin), aucun champ ni aucune vue fonctionnelle ; le cahier extrait n'en parle pas (aucune occurrence de « pièce jointe » dans docs/). Seule trace : libellé d'exemple d'un bouton dans le styleguide (« Supprimer la pièce jointe », styleguide.html:456).

### e. Tri par colonne

Non, dans aucune page de l'application. Le composant existe (`composants/tableau.js:21-49` : `sensSuivant`, `afficherTri`, `initialiserTri`, `th[data-tri]`, `aria-sort`) mais n'est utilisé que par le styleguide (styleguide.html:799-806, maquette/styleguide.js). Aucun `data-tri` dans les vues de l'application ; ordres fixés par les services (tickets.js:400-407 ; files de supervision ; référentiels).

### f. Recherche texte dans les listes d'administration

Non. Filtres existants : Utilisateurs : Rôle (`role`), État (`etat`) (utilisateurs.html:63-74) ; Équipes : État (equipes.html:56) ; Catégories : État (categories.html:56) ; Politiques SLA : aucun.

### g. Pagination des listes d'administration

Utilisateurs seulement : 20 comptes par page (referentiels.js:36, admin-utilisateurs.js:71-78, `page` GET). Équipes, catégories et politiques : non (aucun `data-pagination` dans ces vues).

### h. Accueil

Cartes, listes et graphiques : section 2.1 (tableaux exhaustifs). Période : aucun paramètre d'adresse lu (accueil.js ne lit pas `location.search`) ; « Évolution des tickets » couvre toujours les 7 derniers jours civils de Tunis jusqu'à aujourd'hui (`JOURS_EVOLUTION = 7`, sla.js:367 ; `derniersJours`, :393) ; « Taux de respect SLA » porte sur tous les tickets RESOLU ou CLOS visibles, sans borne de date (sla.js:460-469). Aucune comparaison de période ni tendance (accueil.js:175-179). Graphiques absents pour l'administrateur ; répartition (Q10) pour le responsable seul.

### i. Profil

- Carte d'identité : initiales, nom complet, rôle, adresse électronique, équipe, état « Actif » (profil.html:63-75).
- Onglets (profil.html:81-83) : « Informations », « Sécurité » (C), « Préférences ». Pas d'onglet « Activité » : l'« Activité récente » (5 événements, D/T/R) est une section de l'onglet Informations (profil.html:103).
- Informations / Mon compte : Nom, Prénom, Adresse électronique, Rôle, Équipe (« Aucune »), Service (« Non renseigné ») (profil.html:90-95). Téléphone, dates de création et de dernière connexion rendues par le service mais non affichées.
- Sécurité : « Changer mon mot de passe » (3 champs, section 3).
- Préférences : interrupteurs « Thème sombre » et « Réduire le menu » (profil.html:146-150), reflets de ceux de l'en-tête (`noyau/preferences.js`).

### j. Rapports

- Sections : Synthèse (6 cartes, 4 mesures, anneau), Respect de la résolution par priorité, Charge par technicien, Tickets à risque et dépassés, Volumes par catégorie (C) (rapports.html:86-204).
- Période : formulaire GET « Du » / « Au » (type date, rapports.html:50-56) ; défaut 30 jours avant aujourd'hui → aujourd'hui (`reporting.js:42 JOURS_PAR_DEFAUT`, `:107 periodeParDefaut`) ; contrôles `:120 controlerPeriode` (« Date invalide. », ordre, 366 jours au plus) ; préréglages 7 j, 30 j, 90 j (`domaine/sla.js:400 PERIODES_RAPIDES`, `:411 periodeGlissante`, `rapports.js:159 periodesRapides`, `pages/rapports.js:117 liensPeriodes`, `aria-current` sur la période affichée).
- Fonctions de reporting appelées : `synthese`, `slaParPriorite`, `chargeTechniciens`, `ticketsARisque`, `volumesParCategorie` (en parallèle, délai global 3 s, `DELAI_REPORTING_MS`, rapports.js:31 ; sinon « Service de reporting indisponible »). Charge et tickets à risque ignorent la période ; pas de filtre d'équipe.

### k. Supervision

- Indicateurs du haut : 6 cartes de synthèse (Escaladés C, En retard de prise en charge, À risque, Dépassés, Non affectés, Résolus dont la validation est échue C) ; sous-titre « Chiffres calculés le … ».
- Sections et ancres dans l'ordre de la vue : #escalades ; tableau « Tickets actifs » ; #retard-prise-en-charge ; #a-risque ; #depasses ; #non-affectes ; #validations-echues ; « Charge par technicien » ; « Politiques SLA en vigueur » (supervision.html:82-256).
- Filtres : équipe seulement (`equipe`, supervision.html:38-48, « Toutes les équipes » ; inconnue : « Équipe inconnue : toutes les équipes sont affichées. ») ; `file` pour une file entière. Aucune période.

### l. Nouveau ticket

Champs : Titre, Description, Catégorie, « Qui est touché ? » (Moi seulement / Plusieurs personnes / Tout un service, un site ou une application partagée), « À quel point le travail est-il bloqué ? » (Je peux continuer à travailler / Je travaille difficilement ou par un autre moyen / Le travail est arrêté), Collaborateur concerné (C, technicien et responsable). Priorité jamais saisie (RG-PRI-04) : calculée par la matrice impact × urgence (`domaine/priorite.js:10 MATRICE_PRIORITE`, `:23 calculerPriorite`) ; aperçu dans la page avec les délais de la politique (nouveau.html:108-110, « La priorité s'affichera quand vous aurez répondu aux deux questions. », `tickets-nouveau.js:apercuPriorite`) ; recalcul par le service à l'enregistrement (`tickets.js:1119 declarer`).

### m. Fiche

- Onglets (detail.html:171-174) : « Échanges » (tous, compteur), « Interventions » et « Historique » (technicien, responsable, `data-roles`), ancres #echanges, #interventions, #historique, raccourcis 1 à 3.
- Frise « Cycle de vie » (detail.html:109-110) : `etapesDuCycle` (cycle-de-vie.js:188) : parcours Nouveau → Affecté → En cours → Résolu → Clos, détours En attente et Rouvert, Annulé ; états franchie / courante / à venir / non atteinte.
- Carte « Engagements » (detail.html:117-143) : Prise en charge et Résolution (temps restant ou constat, jauge avec seuil, Échéance, État), Suspensions cumulées, Motif d'attente.
- Menu « Autres actions » (detail.html:322-330) : bouton `aria-haspopup="menu"` ; reçoit les actions au-delà des 3 boutons et toutes les actions complémentaires (`repartirActions`, tickets-detail.js:131).

### n. Données de démonstration et horloge

- Jeu : `maquette/donnees/jeu-demonstration.js` : 10 comptes, 3 équipes, 8 catégories, 4 politiques, 40 tickets, construits en rejouant le domaine à des instants relatifs (minutes) à l'instant de chargement (:1-11, :558 `rejouer`, :597 `creerJeu`).
- Tickets résolus : 14 au statut Résolu ou Clos (8 « Clos, engagement respecté », 2 « Clos, engagement non respecté », 3 « Résolu, validation en cours », 1 « Résolu, validation échue »), plus 2 rouverts. Résolutions étalées d'environ 7 h à 19 jours avant le chargement (étapes `resoudre` à -400, -1 000, -1 900, -3 000, -3 900, -4 900, -5 000, -6 700, -7 800, -8 400, -10 000, -11 700, -12 600, -14 000, -16 500, -19 500, -21 450, -27 000 min, :275-456 ; certaines concernent les tickets ensuite rouverts). Soit au plus une ou deux résolutions par jour : une courbe quotidienne du taux serait faite de jours à 0 ou 1 ticket, plusieurs jours sans résolution.
- Horloge : `maquette/horloge.js` : `maintenant()` = heure réelle du navigateur + décalage en minutes (clé locale `helpdesk-maquette:horloge:v1`, :14) ; avancée par le panneau de démonstration. Aucune date de démonstration fixe : « aujourd'hui » est la date réelle (plus le décalage), et le jeu est recréé à l'instant de l'horloge (`donnees/magasin.js:112`, `:144 reinitialiser`).

## 6. Résultats de référence

- `npm test` : 689 tests, 689 réussis.
- `npm run verifier` : 294 OK, 0 KO.

(Mesures fournies par l'architecte, recopiées telles quelles ; aucune commande n'a été relancée pour cet audit.)
