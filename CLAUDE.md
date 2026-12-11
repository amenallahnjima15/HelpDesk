# HelpDesk SLA — consignes pour Claude Code

## Projet
HelpDesk SLA : gestion des incidents informatiques et suivi des
engagements de service (SLA). Projet de fin de semestre JEE, ESEN
Manouba, 2026-2027, réalisé par Amen Allah Njima.
Référence : cahier des charges HelpDesk SLA v1.0 du 7 décembre 2026 et
exigences E1 à E12 de l'enseignante. L'architecte du projet fournit un
prompt par étape, avec les règles du cahier utiles à cette étape. Ne
devine jamais une règle métier : demande.

## Phase actuelle : maquette du frontend terminée
Maquette fonctionnelle en HTML, CSS et JavaScript (modules ES), sans
bibliothèque. Elle deviendra la couche de vues JSP de l'application A
(helpdesk-web). Données fictives ; services simulés dans le navigateur.

État final (étape 18, tag maquette-frontend-1.0) : les quatorze pages du
9.2 sont réalisées, la recette (npm run recette) finit à 0 KO, le code est
nettoyé (DF-40). La maquette ne reçoit plus de fonction nouvelle sans
décision de l'architecte ; seules les corrections de défauts sont admises.
L'intégration Java/JEE suit docs/transposition-jsp.md (pages, servlets,
objets de vue, services, sort de chaque fichier, ordre des lots, écarts).

Documents :
- README.md, section « Maquette frontend » : installation, lancement,
  commandes, comptes, panneau de démonstration, limites (ENF-MNT-06) ;
- docs/transposition-jsp.md : guide de transposition vers Servlets, JSP,
  JSTL, JPA et PostgreSQL (cohérence vérifiée par transposition.test.mjs) ;
- helpdesk-web/outils-maquette/recette/guide-demonstration.md : liste de
  contrôle et déroulé minute par minute de la soutenance ;
- outils-maquette/recette/ : matrice-tests.md, tracabilite.md (décisions
  DF-44), scenarios.md.

## Règles permanentes
1. Référence : le cahier des charges et les exigences de l'enseignante
   priment. En cas de doute, arrête-toi et pose la question.
2. Frontend uniquement : aucun backend, aucune API serveur, aucune base
   de données, aucun code Java. Ni pom.xml, ni web.xml, ni classe Java
   pendant cette phase.
3. Zéro dépendance : aucun paquet npm, aucune bibliothèque CSS ou
   JavaScript, aucun CDN. Node.js sert seulement aux outils de
   helpdesk-web/outils-maquette et aux tests (node:test).
4. Protection : ne supprime, ne déplace et ne renomme aucun fichier
   existant sans accord explicite. N'écris jamais hors de
   C:\JavaJEE\helpdesk-sla et ne touche pas au dossier .claude.
5. Architecture : pages -> contrôleurs de page -> services -> domaine et
   magasin. Une page n'accède jamais au magasin ; le domaine est fait de
   fonctions pures ; tout ce qui n'existe que dans la maquette va dans
   ressources/js/maquette.
6. Vocabulaire : fichiers, fonctions et données en français, avec les
   noms du cahier (ticket, statut, echeanceResolution, EN_ATTENTE).
7. Affichage sûr : aucune donnée saisie insérée par innerHTML ; utilise
   textContent ou des nœuds créés un par un.
8. Design : uniquement les jetons de jetons.css (à partir de l'étape 2) ;
   chaque couleur porte un sens et accompagne toujours un texte : bleu pour
   l'interaction et l'identité ; vert, orange et rouge pour les états du
   temps SLA ; points de couleur pour les priorités et les statuts. Aucune
   couleur décorative (DF-55, refonte R7) ; casse de phrase ; aucun bouton
   décoratif présenté comme fonctionnel. Police : Plus Jakarta Sans,
   hébergée dans le dépôt (DF-56, refonte R7).
9. Qualité : HTML sémantique, libellés associés, focus visible, largeurs
   de 360 à 1 920 px, console sans erreur, commentaires là où une règle
   métier n'est pas évidente.
10. Encodage : fichiers en UTF-8 sans BOM, écrits avec ton outil
    d'écriture de fichiers, jamais par redirection PowerShell (>,
    Out-File, Set-Content).
11. Commandes : si PowerShell refuse npm (stratégie d'exécution), utilise
    npm.cmd ; ne modifie jamais la stratégie d'exécution. Ne laisse aucun
    serveur tourner en fin d'étape.
12. Compte rendu obligatoire à la fin de chaque étape. N'affirme jamais
    qu'une chose fonctionne sans l'avoir vérifiée ; dis ce que tu n'as
    pas pu vérifier.

## Organisation
helpdesk-web/                 futur projet Maven de l'application A
  package.json                scripts de la maquette ; aucune dépendance
  outils-maquette/            serveur local, table des routes, vérificateur
                              (jamais livrés dans le WAR)
  src/main/webapp/
    WEB-INF/vues/             une page HTML par future JSP, au même endroit
    WEB-INF/vues/commun/      fragments : en-tête, pied, messages
    WEB-INF/vues/outils/      pages propres à la maquette (styleguide)
    ressources/css/           feuilles de style du projet
    ressources/js/            app.js, noyau, domaine, composants, pages
    ressources/js/maquette/   données fictives, services simulés, panneau
                              de démonstration : supprimé au passage aux JSP
  src/test/js/                tests node:test
Dossiers futurs, à ne pas créer maintenant : helpdesk-reporting, db,
postman.

## Commandes (depuis helpdesk-web)
- npm run dev : serveur local sur http://localhost:5173
- npm test : tests unitaires
- npm run verifier : vérifie routes, ressources et inclusions, l'absence
  de cycle d'import, et dans les sources (outils-maquette/controles-source.mjs,
  DF-40) l'absence de reste de travail (marqueurs de tâche, console log ou
  debug, instruction d'arrêt du débogueur ; seul le journal console.error de
  la page 500 est admis) et de toute adresse http ou https externe dans les
  vues, styles et scripts, avec le fichier et la ligne
- npm run audit : audit du responsive et de l'accessibilité dans Chrome sans
  tête (outils-maquette/audit-navigateur.mjs, DF-38). Démarre le serveur s'il
  ne tourne pas, profil jetable target/profil-navigateur supprimé à la fin,
  données réinitialisées ; chaque adresse du 9.2 pour chaque rôle qui y a
  accès, une fiche et une page d'action par rôle, 403, 404, 500 et connexion ;
  largeurs 360 à 1 920 px, thèmes clair et sombre, 360 px tactile, 1 280 px
  à 200 %. Contrôle : défilement horizontal, colonnes de la liste (ENF-ERG-02),
  cibles de 44 px, ressources externes, lang, titres, repères, libellés,
  tableaux, identifiants et références ARIA, noms accessibles, pastilles en
  texte, contraste (noyau/contraste.js), focus visible, messages role
  status/alert, lien d'évitement et ordre du focus comparé à l'ordre visuel
  sur chaque page connectée, dialogues, tiroir, nouveau ticket au clavier,
  moins d'animations, couleurs forcées, pages d'erreur, panne « serveur ».
  Rapport target/audit/rapport.md ; code de sortie non nul s'il reste un KO.
- npm run recette : recette complète (outils-maquette/recette/recette.mjs,
  DF-39). Enchaîne npm test, npm run verifier, npm run audit, puis dans le
  navigateur sans tête (serveur démarré s'il ne tourne pas, données
  réinitialisées) : TF-01 à TF-36 sauf TF-26 et TF-32 (tf.mjs), contrôles
  transverses (transverses.mjs : table d'accès adresse × profil, trois clics,
  actions selon le rôle, fuseaux, robustesse, fonctions complémentaires) et
  scénarios SD-1 à SD-4 et SD-6 (scenarios.mjs) dans Chrome puis Edge, profils
  jetables target/profil-recette-chrome et -edge supprimés à la fin. Rapport
  target/recette/rapport.md (OK, KO ou hors maquette par test), captures dans
  target/captures/etape-17 ; s'arrête à la première phase en KO, après le
  rapport, avec un code de sortie non nul. Option --phases=tf,transverses...
  Documents : matrice-tests.md, tracabilite.md, scenarios.md (même dossier).

## Correspondances avec la future version JSP
- <!--#include file="/WEB-INF/vues/commun/x.html" --> deviendra
  <%@ include file="/WEB-INF/vues/commun/x.jspf" %>
- outils-maquette/routes.mjs préfigure le mapping des servlets
  (chapitre 7.3 du cahier).
- Les adresses (/connexion, /app/accueil, /app/tickets...) ne changent
  jamais.

## Domaine et vocabulaire
1. docs/cahier-extrait-frontend.md fait foi pour les identifiants (EF,
   RG, PG, T1 à T15), les valeurs et le vocabulaire. Lecture seule : ne le
   modifie jamais.
2. Codes et libellés (statuts, priorités, états SLA, motifs...) viennent
   uniquement de ressources/js/domaine/enumerations.js (DF-13) ; aucune
   page, aucun composant ne les recopie.
3. Domaine pur (DF-16) : dans domaine/, ni Date.now(), ni new Date() sans
   argument, ni Math.random, localStorage, document, window, fetch.
   L'instant courant arrive en paramètre ; aucune entrée n'est modifiée.
   Instants en ISO 8601 UTC. Le domaine n'importe que le domaine.
4. docs/cahier-extrait-services.md (7.2 à 7.6) fait foi pour les couches,
   les servlets, les transactions et les requêtes Q01 à Q17. Lecture seule.
   Seul ressources/js/maquette/services accède au magasin
   (maquette/donnees/magasin.js) ; les pages passent par les services.
5. Navigateur sans tête (DF-15) : seulement avec un profil jetable dans
   helpdesk-web/target/profil-navigateur, supprimé à la fin ; jamais
   %TEMP%, jamais le profil de l'utilisateur ; rien hors du projet.
6. Session et garde simulées (DF-23) : la session vit dans
   maquette/session.js (sessionStorage, seul module qui y accède ;
   expiration sur l'heure réelle, jamais sur l'horloge de démonstration) ;
   la garde maquette/garde.js tient lieu du filtre AuthentificationFilter
   (table d'accès du 7.3) et ne protège rien réellement : la sécurité
   viendra du filtre Java. Le rendu selon la session (data-session,
   data-roles, data-session-champ, futurs <c:if> et <c:out>) est fait par
   maquette/gabarit.js.
7. Échappement (ENF-SEC-05) : toute donnée affichée passe par textContent
   ou par un attribut ; jamais innerHTML, outerHTML, insertAdjacentHTML ni
   document.write avec une donnée (contrôlé par gabarit.test.mjs dans
   js/pages, js/maquette et js/noyau). Dans les JSP : <c:out>.
8. Fonctions complémentaires (DF-06) : tout bloc d'une fonction C porte
   data-complementaire. Le réglage « complementaires » (réglages du
   magasin, vrai par défaut et si absent) se change par
   demonstration.definirComplementaires ; décoché, maquette/gabarit.js
   pose hidden sur chaque [data-complementaire], avec effet immédiat.
9. Compteurs (DF-26) : un compteur passe par la même sélection que la
   liste qu'il ouvre (selectionnerTickets via filtresDeListe pour
   /app/tickets, Q09 pour les escaladés, référentiels pour /app/admin) et
   vaut son nombre de lignes. Son lien est écrit dans la vue ; le service
   ne rend que la valeur (ADRESSES_COMPTEURS, vérifié par test).
10. Liste des tickets (DF-26, DF-28) : la liste /app/tickets et tout lien
   vers elle (menu, compteurs, pagination, filtres, « Effacer les
   filtres ») passent par filtresDeListe et adresseDeListe
   (noyau/adresse.js), réciproques ; aucune adresse de liste n'est
   assemblée à la main dans le code, et les liens écrits dans les vues
   (menu, accueil) sont vérifiés par test contre adresseDeListe.
11. Aperçu dans une page (DF-31) : une page peut importer des fonctions
   pures du domaine (domaine/priorite.js, domaine/enumerations.js...) pour
   un aperçu pendant la saisie, à condition que le service recalcule tout
   à l'enregistrement ; la page n'accède toujours pas au magasin.
12. Retour à la liste (DF-32 B9) : tout lien vers la fiche passe par
   adresseFiche(référence, retour) (pages/tickets-liste.js), avec retour =
   la page d'origine, requête comprise (la liste et l'accueil le
   renseignent). La fiche le relit par lireRetourFiche
   (pages/tickets-detail.js), nettoyé comme celui de la garde
   (nettoyerRetour : chemin local sous /app/ seulement, jamais la fiche) ;
   absent ou refusé : /app/tickets?vue=mes-demandes.
13. Page d'action (DF-33) : /app/tickets/action?ref=<réf>&action=<code du
   domaine> (adresseAction, pages/tickets-detail.js). Action non permise
   (statut, rôle, lien, condition) -> /erreur/403 ; code inconnu ou ticket
   hors périmètre -> /erreur/404. formulaireAction rend rappel, conséquence,
   version et choix ; agir écrit une seule fois (tout ou rien). La charge de
   l'affectation vient de chargesTechniciens (sélection de Q11,
   maquette/services/selections.js).
14. Fonction complémentaire masquée, ouverte par son adresse (DF-41) : toute
   page ou tout bloc complémentaire ouvert par son adresse avec le réglage
   « complementaires » décoché montre son titre, la phrase « Cette fonction
   complémentaire est masquée dans cette démonstration. » et un lien de
   retour (avec le paramètre retour s'il existe), rien d'autre. Jamais de
   page 403 pour cela (DF-06 masque, n'interdit pas) ; les permissions restent
   contrôlées avant. Réglage recoché : la page normale revient au rechargement.
15. Imports : aucun cycle d'import entre les modules de ressources/js
   (contrôle permanent de npm run verifier, outils-maquette/cycles-imports.mjs).
   Une sélection pure partagée par plusieurs services va dans
   maquette/services/selections.js, qui n'importe aucun service.
16. Supervision (DF-34) : ancres des files de /app/supervision, dans cet ordre
   après les escaladés : #escalades, #retard-prise-en-charge, #a-risque,
   #depasses, #non-affectes, #validations-echues. Le compteur « Escaladés » de
   l'accueil mène à /app/supervision#escalades. File entière sur la page :
   /app/supervision?file=<nom>#<ancre> (retard-prise-en-charge,
   validations-echues), les autres files ouvrent la liste par filtresDeListe.
17. Reporting (DF-35) : maquette/services/reporting.js simule l'application B
   (Spring Boot, lecture seule) et suit au champ près le contrat du 8.5 et les
   définitions du 8.6 : une fonction par endpoint (synthese, slaParPriorite,
   chargeTechniciens, ticketsARisque, sante, volumesParCategorie), qui rend
   exactement son objet JSON ; appels par serveur.appeler(…, { rapports: true })
   (panne « Rapports », réglage « Rapports lents »). Les pages ne l'appellent
   jamais directement : elles passent par le client maquette/services/rapports.js
   (accès 2.4, période contrôlée avant tout appel, délai de 3 secondes ->
   « Service de reporting indisponible »), comme le client HTTP de l'application A.
18. Administration (DF-36) : chaque page de /app/admin garde son adresse du 9.2
   et lit un paramètre action, comme une servlet : liste /app/admin/<page>
   (filtres GET) ; ?action=nouveau ; ?id=<id>&action=modifier ;
   ?id=<id>&action=desactiver (ou activer) pour la confirmation ;
   /app/admin/utilisateurs?id=<id>&action=mot-de-passe ;
   /app/admin/politiques-sla?priorite=<CODE>&action=modifier. Identifiant
   inconnu -> /erreur/404 ; action inconnue -> la liste. Liste, formulaire et
   confirmation sont dans la même vue, marqués data-vue-action (futurs <c:if>) ;
   adresses par adresseAdmin (pages/administration.js). Écritures par
   maquette/services/referentiels.js : administrateur seulement, un seul
   magasin.modifier, refus VALIDATION, DOUBLON (8.3) ou CONDITION_NON_REMPLIE
   (avec ce qui bloque). Routes inchangées.
19. Préférences et raccourcis (DF-37) : exception déclarée à la règle du stockage
   local : noyau/preferences.js est, avec maquette/donnees/magasin.js et
   maquette/horloge.js, le seul module qui lit localStorage. Il garde le thème
   choisi, l'état « lu » du fil d'activité par compte et le réglage des
   raccourcis, sous des clés préfixées « helpdesk-preferences: », accès enveloppé
   de try/catch avec repli en mémoire ; ces préférences survivront telles quelles
   dans l'application A (contrôlé par maquette-couches.test.mjs). Le fil
   d'activité est calculé sur l'historique (H-04 : aucune messagerie, aucune
   table) ; la palette passe par le service (Q16, cloisonnement de la liste).
   Raccourcis (commun/dialogues.html) : partout, Ctrl+K (Cmd+K sur Mac) ouvre la
   palette, « ? » l'aide ; listes de tickets, « / » va à la recherche (ou au
   premier filtre si elle est masquée), « n » ouvre un nouveau ticket ; fiche,
   « c » va au commentaire, « 1 », « 2 », « 3 » ouvrent les onglets. Ceux d'une
   touche n'agissent pas dans un champ et se désactivent dans l'aide
   (WCAG 2.1.4) ; Ctrl+K reste actif.

20. Audit (DF-38) : toute étape qui touche une vue, une feuille de style, un
   composant ou un contrôleur de page lance npm run audit avant son commit :
   0 KO exigé. Un seul indicateur de focus (jetons --focus, --focus-contour,
   --focus-decalage) ; un dialogue passe par composants/dialogue.js, qui garde
   le focus (Tab, Maj+Tab), ferme sur Échap et rend le focus au déclencheur ;
   sur écran tactile (pointer: coarse), chaque cible fait au moins 44 × 44 px.
   Panne « serveur » (DF-42, TF-29, ENF-ERG-03) : la page reste affichée avec
   « Le service est momentanément indisponible. Réessayez dans un instant. » et
   la saisie gardée ; jamais la page 500, réservée à l'erreur inattendue (PG-14),
   contrôlée à son adresse et par une exception non prévue. En-tête (DF-43) :
   outils et « Se déconnecter » avant le menu dans le code (ordre du focus =
   ordre visuel), en tête du tiroir sous 768 px ; ordre du menu du 9.1 inchangé.

## Fin de chaque étape
- Lance npm test et npm run verifier : tout doit passer.
- Si l'étape touche une vue, lance aussi npm run audit : 0 KO.
- Ne laisse aucun serveur tourner.
- Rends le compte rendu au format demandé par le prompt.
- Fais le commit seulement si le prompt le demande, avec son message.
