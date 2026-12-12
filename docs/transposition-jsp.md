# Guide de transposition de la maquette vers Servlets, JSP, JSTL, JPA et PostgreSQL

Ce guide sert à construire l'application A (helpdesk-web) à partir de la maquette frontend validée (tag `maquette-frontend-1.0`), sans rien redécouvrir. Tout y est relevé dans le code de la maquette ; les références font foi dans cet ordre : docs/cahier-extrait-services.md (7.2 à 7.6), docs/cahier-extrait-frontend.md (2.4, 4, 5, 8.5, 8.6, 9.1 à 9.3, 10), CLAUDE.md.

Chemins : les vues et les ressources sont relatives à `helpdesk-web/src/main/webapp/` ; les noms de fichiers JavaScript, à `ressources/js/`.

## Règles de la transposition

| Règle | Application | Référence |
|---|---|---|
| Couches | Servlets, filtres et objets de formulaire et de vue dans `tn.esen.helpdesk.web.*` ; services et règles dans `service`, `service.regle` ; DAO et entités dans `dao`, `domaine` ; aucune règle de gestion hors de la couche métier | 7.2, ENF-MNT-02 |
| Vues | Chaque page HTML de `WEB-INF/vues/` devient une JSP au même chemin, extension `.jsp` ; atteinte seulement par sa servlet (forward) | 7.3 règle 1 |
| Aucune scriptlet | Seulement le langage d'expression et JSTL (c:forEach, c:if, c:choose, c:out) | 7.3 règle 2 |
| En-tête et pied communs | `<!--#include file="/WEB-INF/vues/commun/x.html" -->` devient `<%@ include file="/WEB-INF/vues/commun/x.jspf" %>` pour entete, pied, messages et dialogues | 7.3 règle 3 |
| Objets de vue formatés | Les services rendent des objets de vue complets ; dates « jj/mm/aaaa hh:mm » en Africa/Tunis et durées en heures et minutes (« 3 h 20 restantes », « retard de 1 h 05 ») sont des chaînes préparées côté Java : les balises de formatage JSTL ne traitent pas java.time | 7.3 règle 4, 9.1, ENF-ERG-07 |
| Échappement | Toute donnée affichée passe par `<c:out>` ou par un attribut écrit avec `<c:out>` ; jamais `${…}` brut dans le corps de la page | ENF-SEC-05 |
| Cycle d'une requête | Filtre d'encodage, filtre d'authentification, objet de formulaire, service avec l'identité, objets de vue dans la requête, forward en lecture | 7.4 |
| Après un POST | Réussi : redirect vers une page en GET, message de confirmation rangé en session et affiché une fois (messages.jspf). Refusé : forward vers le même formulaire avec la saisie et les messages près des champs | 7.4 étapes 8 et 9, 9.1 |
| Adresses | Inchangées (9.2) ; les adresses de liste, de fiche et d'action sont construites par le service ou un utilitaire de `web.vue` (équivalents de `adresseDeListe`, `adresseFiche`, `adresseAction`, `adresseAdmin`), jamais assemblées dans la JSP | DF-26, DF-28, DF-32, DF-33, DF-36 |
| Fonctions complémentaires | Les blocs `data-complementaire` sont des fonctions C : réalisés ou retirés dans A selon le périmètre retenu ; le réglage d'affichage de la maquette disparaît | DF-06, DF-41 |

Bibliothèques : uniquement celles du tableau 7.10 du cahier complet pour l'application A : JDK 17, Maven, Tomcat 10.1 (Servlet 6.0, JSP 3.1, EL 5.0, paquets `jakarta.*`), PostgreSQL 16 et son pilote JDBC, Hibernate ORM 6.6 (JPA 3.1), Jakarta Standard Tag Library 3.0, Jersey 3.1 avec Jackson, jBCrypt 0.4, JUnit 5. Écartés : Spring Security dans A, Bean Validation, tout outil de migration de schéma, tout pool de connexions externe (pool JNDI de Tomcat, 7.5), toute bibliothèque CSS ou JavaScript (ENF-MNT-05, D-09). Les feuilles de style et les scripts gardés (C4) sont servis tels quels sous `/ressources`.

### Exemples de JSP

Gabarit commun d'une page (accueil.jsp) :

```jsp
<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><title>Accueil · HelpDesk SLA</title>
<link rel="stylesheet" href="${pageContext.request.contextPath}/ressources/css/principal.css"></head>
<body data-page="accueil">
<%@ include file="/WEB-INF/vues/commun/entete.jspf" %>
<main id="contenu">
<%@ include file="/WEB-INF/vues/commun/messages.jspf" %>
  <h1>Accueil</h1>
</main>
<%@ include file="/WEB-INF/vues/commun/pied.jspf" %>
</body>
</html>
```

Zone de messages (messages.jspf), message lu puis retiré de la session par la servlet :

```jsp
<div class="zone-messages" data-zone-messages>
  <c:if test="${not empty message}">
    <p class="message message-${message.type}" role="${message.type == 'erreur' ? 'alert' : 'status'}"><c:out value="${message.texte}"/></p>
  </c:if>
</div>
```

Ligne d'une liste de tickets, objet de vue déjà formaté :

```jsp
<c:forEach var="t" items="${liste.tickets}">
  <tr>
    <td><a href="<c:out value='${t.adresseFiche}'/>"><c:out value="${t.reference}"/></a></td>
    <td><c:out value="${t.titre}"/></td>
    <td><span class="pastille pastille-sla pastille-sla-${t.resolution.etatClasse}"><c:out value="${t.resolution.etatLibelle}"/></span></td>
    <td><c:out value="${t.resolution.echeanceTexte}"/> <c:out value="${t.resolution.tempsRestantTexte}"/></td>
  </tr>
</c:forEach>
<c:if test="${empty liste.tickets}"><tr><td colspan="4">Aucun ticket</td></tr></c:if>
```

Champs de `vueTicket` (maquette/services/tickets.js) : `reference`, `titre`, `resolution.etatLibelle`, `resolution.echeanceTexte`, `resolution.tempsRestantTexte`. Deux champs sont calculés dans le navigateur par la maquette et sont à ajouter à l'objet de vue Java : `adresseFiche` (`adresseFiche(référence, retour)`, pages/tickets-liste.js) et `etatClasse` (code en minuscules avec tirets, `modificateur` de composants/pastille.js).

Les noms d'attributs de requête des sections suivantes (`fiche`, `liste`, `formulaire`…) sont des propositions : la maquette n'a pas d'attributs de requête ; les champs, eux, sont ceux des objets que rendent ses services.

## C1 et C2. Pages du 9.2

Une section par page : adresse, servlet et méthodes, vue cible, objets de vue, paramètres, messages et suites (C1), puis correspondance des blocs dynamiques avec JSTL (C2). Les fragments communs suivent les quatorze pages.

### Conventions des relevés

Relevé fait dans le code de la maquette (helpdesk-web). Chemins relatifs à `helpdesk-web/src/main/webapp/` sauf mention contraire. Toutes les dates « jj/mm/aaaa hh:mm » sont produites par `noyau/format.js:formaterDateHeure` (heure Africa/Tunis) ; les durées par `formaterDuree` (« 45 min », « 1 h 05 », « 72 h », jamais de jours) et `libelleTempsRestant` (« 3 h 20 restantes », « retard de 1 h 05 »).

Attribut de session commun (équivalent de `sessionScope.utilisateur`) : `maquette/session.js:compteDeSession` ne garde que `id`, `prenom`, `nom`, `nomComplet`, `email`, `role` (code), `roleLibelle`, `equipe` ({ `id`, `nom` } ou null). Jamais de mot de passe. Expiration après 30 min d'inactivité (`INACTIVITE_MAXIMALE_MIN`), à confier au conteneur (`session-timeout` = 30).

### PG-01 — Connexion (et déconnexion)

| Rubrique | Contenu |
|---|---|
| Adresse | `/connexion` ; paramètre d'adresse lu : `retour` (page demandée avant la connexion, `noyau/adresse.js:lireRetour` -> `nettoyerRetour` : chemin local commençant par `/app/`, sans `\`, `//`, caractère de contrôle, `%2e %2f %5c %00`, ni segment `.` / `..` ; sinon `/app/accueil`). `/deconnexion` (sans paramètre). |
| Servlet et méthodes | ConnexionServlet (7.3). GET `/connexion` : formulaire ; utilisateur déjà connecté -> redirect `/app/accueil` (`maquette/gabarit.js:garder`, test `body[data-page]==='connexion'`). POST `/connexion` : authentifie. POST `/deconnexion` : ferme la session puis redirect `/connexion` avec message. |
| Vue cible | `/WEB-INF/vues/connexion.jsp` ; la vue `deconnexion.html` est une page technique de la maquette (tient lieu du POST), sans équivalent JSP : la servlet redirige sans rien afficher. |
| Maquette | contrôleurs `pages/connexion.js` (`demarrer`) et `pages/deconnexion.js` ; service `maquette/services/comptes.js:authentifier(email, motDePasse)` (Q01 interne) ; `maquette/session.js:session.ouvrir(compte)`, `session.fermer()`, `session.deposerMessage(type, texte)`. Garde : `maquette/garde.js:decider`. |

Objets de vue (attributs de requête)

| Attribut | Champ | Contenu et format préparé côté Java |
|---|---|---|
| (GET) | — | Aucun objet de vue métier : la page n'affiche que le nom de l'application et un éventuel message. |
| `email` (réaffichage après refus) | valeur saisie | texte, adresse conservée (PG-01) ; mot de passe jamais renvoyé (`motDePasse.value = ''`). |
| `retour` | paramètre d'adresse | texte, à reporter dans le formulaire (champ caché ou `action`) — non présent dans la maquette : elle relit `location.search` au moment du POST. |
| Session `utilisateur` (après succès) | `id`, `prenom`, `nom`, `nomComplet`, `email`, `role`, `roleLibelle`, `equipe{id,nom}` | posé par `session.ouvrir` à partir de `vueCompte` (`maquette/services/referentiels.js:vueCompte`) ; nouvelle session à chaque connexion (renouvellement d'identifiant, ENF-SEC-06). |

Résultat de `authentifier` (vue du compte, `vueCompte`) : `id`, `nom`, `prenom`, `nomComplet`, `email`, `role`, `roleLibelle`, `equipe` ({`id`,`nom`} ou null), `service`, `telephone`, `actif`, `dateCreation`, `dateCreationTexte` (jj/mm/aaaa hh:mm), `derniereConnexion`, `derniereConnexionTexte`. Effet de bord : `derniereConnexion` mis à l'instant courant.

Paramètres de formulaire

| Paramètre | Méthode | Contrôles (règle RG/PG, message exact) |
|---|---|---|
| `email` | POST `/connexion` | Obligatoire (après `trim`) : « Saisissez votre adresse électronique. » (près du champ, `CHAMPS_OBLIGATOIRES`, décision DF-25). Recherche sans distinction de casse, `trim().toLowerCase()` (RG-REF-01). |
| `motDePasse` | POST `/connexion` | Obligatoire : « Saisissez votre mot de passe. ». Comparaison en clair dans la maquette ; BCrypt dans l'application A (RG-REF-02, ENF-SEC-01). |
| (aucun) | POST `/deconnexion` | Formulaire `[data-formulaire-deconnexion]` de l'en-tête, sans champ (jeton CSRF à ajouter si CsrfFilter est réalisé : non présent dans la maquette). |

Messages et suites

| Cas | Message (texte exact du code) | Suite |
|---|---|---|
| Champ vide | « Saisissez votre adresse électronique. » / « Saisissez votre mot de passe. » | forward vers `connexion.jsp`, message près du champ (`aria-invalid`), focus sur le premier champ fautif ; zone de messages vidée. |
| Compte inconnu, inactif (RG-REF-04) ou mot de passe faux | « Adresse électronique ou mot de passe incorrect. » (`comptes.js:ECHEC_CONNEXION`, code `IDENTIFIANTS_INVALIDES`, ENF-SEC-07) | forward vers `connexion.jsp` : message d'erreur (role="alert") dans la zone de messages, adresse conservée, mot de passe vidé. |
| Serveur indisponible | « Le service est momentanément indisponible. Réessayez dans un instant. » (`connexion.js:MESSAGE_INDISPONIBLE`) | forward, même réaffichage. |
| Succès | (aucun) | redirect vers `retour` nettoyé, sinon `/app/accueil`. |
| Erreur inattendue | (aucun) | `/erreur/500` (`allerVersErreurInterne`). |
| Déjà connecté (GET) | (aucun) | redirect `/app/accueil`. |
| Déconnexion (POST `/deconnexion`) | « Vous êtes déconnecté. » (`deconnexion.js:MESSAGE_DECONNEXION`, type confirmation, role="status") | `session.invalidate()` puis redirect `/connexion` ; message rangé dans la nouvelle session (ou paramètre) et affiché une fois. Maquette : clé de message séparée pour survivre à la fermeture. |
| Session expirée (filtre) | « Votre session a expiré après 30 minutes d'inactivité. Reconnectez-vous. » (`garde.js:MESSAGE_EXPIRATION`, type information) | AuthentificationFilter : redirect `/connexion?retour=<chemin+requête encodés>` (`adresseConnexion`), message affiché une fois. |

Blocs dynamiques (C2)

| Bloc de la vue | Code de la maquette qui le remplit | Balise JSP |
|---|---|---|
| `[data-zone-messages]` (fragment `commun/messages.html`) | `maquette/gabarit.js:rendre` (message de session) ; `connexion.js` (`afficherMessage`) | inclusion de `messages.jspf` ; `c:if` + `c:out` |
| `p[data-erreur-champ="email"]`, `p[data-erreur-champ="motDePasse"]` (`hidden`) | `connexion.js:afficherErreurChamp` | `c:if test="${not empty erreurs.email}"` + `c:out` ; `aria-invalid` posé sous la même condition |
| `input[name="email"]` value | réaffichage de la saisie (non effacée) | `value="<c:out value='${email}'/>"` |
| En-tête : parties `[data-session="connecte"]` retirées (page publique) | `maquette/gabarit.js:rendre` | `c:if test="${not empty sessionScope.utilisateur}"` |

Remarques
- Le message unique d'échec est volontaire (ENF-SEC-07) ; le cahier ne fixe pas les textes « Saisissez… » (DF-25).
- `deconnexion.html` disparaît : le bouton « Se déconnecter » envoie déjà un vrai `POST /deconnexion` (intercepté par `maquette/gabarit.js:brancherDeconnexion`).
- Le paramètre `retour` n'est pas transporté dans le formulaire de la maquette (`action="/connexion"` fixe) : à ajouter en champ caché côté JSP.
- Courbe décorative `svg.connexion-courbe` (phase 7) : SVG en ligne, statique, `aria-hidden`, montré à partir de 1 024 px seulement ; à reprendre tel quel dans la JSP.

### PG-02 — Accueil

| Rubrique | Contenu |
|---|---|
| Adresse | `/app/accueil` ; aucun paramètre lu. |
| Servlet et méthodes | AccueilServlet (7.3) ; GET : tableau de bord du rôle ; POST : sans objet. |
| Vue cible | `/WEB-INF/vues/accueil.jsp` |
| Maquette | contrôleur `pages/accueil.js` (`demarrer`, `afficher`, `remplirLigne`, `afficherCompteurs`, `afficherListes`, `afficherRepartition`) ; service `maquette/services/accueil.js:tableauDeBord(utilisateur)` (et `surveillerChangements`, propre à la maquette). Constantes : `ADRESSES_COMPTEURS`, `ADRESSES_LISTES`, `LIGNES_PAR_LISTE = 5`. Refonte R8 : `afficherGraphiques` (bloc `[data-complementaire]` `.accueil-graphiques`, demandeur, technicien et responsable) dessine `tableauDeBord.graphiques` = `{ evolution, respect }`, calculé par `graphiquesAccueil` sur les seuls tickets visibles du compte avec les fonctions pures `evolutionTickets` et `tauxRespectResolution` de domaine/sla.js ; en JSP, attributs préparés par AccueilService et `<c:forEach>` sur les jours et les parts ; états vides `[data-vide-evolution]`, `[data-vide-respect]` par `<c:if>`. Refonte R10 : l'évolution est dessinée en colonnes groupées par jour (Créés, Résolus) par `composants/graphique-colonnes.js:creerGraphiqueColonnes` au lieu de la courbe ; mêmes séries, même tableau des valeurs pour les lecteurs d'écran ; en JSP, `<c:forEach>` sur les jours, hauteur de chaque colonne en style. Refonte R10, décision 2.2 (CSS seul, même balisage) : chez le technicien, « À traiter en premier » suit les compteurs et précède les graphiques, à l'écran comme dans la vue (ordre de lecture et de tabulation), en pleine largeur (la rangée de trois cartes de R8 est abandonnée), puis les deux graphiques de même hauteur ; à partir de 1 024 px, chaque ticket de cette liste tient sur deux lignes (référence et sujet ; priorité, statut, temps SLA et état), même modèle de ligne. Demandeur et responsable inchangés. Refonte 9 écrans (D-02, remplace 2.2) : chez le technicien, compteurs, puis une rangée de trois cartes (« Performance SLA » avec la période `graphiques.periode` et sa tendance, calculées par `tauxRespectPeriode` et `tendance` de domaine/sla.js ; évolution en courbe, `composants/graphique-courbe.js:creerGraphiqueCourbe` ; « Tickets prioritaires » `[data-prioritaire]`, valeurs `tableauDeBord.prioritaires`, liens écrits dans la vue et vérifiés contre `ADRESSES_PRIORITAIRES`), puis « À traiter en premier » en pleine largeur ; ordre du code = ordre visuel. D-01 : compteurs sur une grille de quatre colonnes. |

Objets de vue (attributs de requête) — un seul objet `tableauDeBord` rendu par le service

| Attribut | Champ | Contenu et format préparé côté Java |
|---|---|---|
| `tableauDeBord` | `role` | texte, code du rôle (choisit le bloc à rendre) |
| | `calculeLe` | instant ISO UTC (non affiché) |
| | `calculeLeTexte` | texte « hh:mm » heure de Tunis (`formaterHeure`), affiché « Calculé à hh:mm » (`accueil.js:texteCalcul`) |
| | `equipe` | technicien seulement : { `id` entier, `nom` texte } |
| | `compteurs` | table clé -> entier ; clés selon le rôle (voir tableau ADRESSES_COMPTEURS) |
| | `listes` | table clé -> { `lignes` : liste de lignes ticket (5 au plus), `total` : entier } ; clés : DEMANDEUR `aValider`, `dernieresDemandes` ; TECHNICIEN `aTraiter` ; RESPONSABLE `escalades` ; ADMINISTRATEUR aucune |
| | `repartition` | responsable seulement (Q10, fonction C) : { `total` entier, `parStatut` liste de barres, `parPriorite` liste de barres } |
| | `graphiques` | demandeur, technicien et responsable (fonction C, refonte R8) : { `evolution` : { `jours` [{ `jour`, `libelle` jj/mm, `crees`, `resolus` }], `du`, `au` (jj/mm/aaaa), `totalCrees`, `totalResolus` }, `respect` : { `taux` (entier ou null), `respectes`, `nonRespectes`, `resolus` }, `periode` (refonte 9 écrans, D-03) : { `actuel` et `precedent` : { `du`, `au` (AAAA-MM-JJ), `resolus`, `respectes`, `taux` (entier ou null) } sur 7 jours, `tendance` : entier signé (points) ou null si l'une des deux périodes n'a aucun résolu } } |
| | `prioritaires` | technicien seulement (refonte 9 écrans, D-02) : table code de priorité -> entier, nombre de lignes de la liste ouverte par chaque lien (`ADRESSES_PRIORITAIRES`, DF-26) |
| barre (`repartition.parStatut[]`, `.parPriorite[]`) | `code`, `libelle`, `nombre`, `cle`, `adresse` | code, libellé texte, entier, clé (= code), adresse de liste déjà construite (`adresseDeListe` vue « tous », statut ; ou statuts actifs + priorité) |
| ligne ticket (`listes.*.lignes[]`, `maquette/services/tickets.js:vueTicket`) | `id`, `reference`, `titre`, `version` | entier, texte, texte, entier |
| | `type`, `typeLibelle` | code, texte |
| | `categorie` | { `id`, `nom` } |
| | `impact`, `impactLibelle`, `urgence`, `urgenceLibelle`, `priorite`, `prioriteLibelle`, `statut`, `statutLibelle` | codes et libellés (enumerations.js) |
| | `demandeur`, `technicien` | { `id`, `nomComplet`, `role`, `roleLibelle`, `service` } ou null (`selections.js:vuePersonne`) |
| | `equipe` | { `id`, `nom` } |
| | `dateCreation`, `dateCreationTexte` | ISO ; texte jj/mm/aaaa hh:mm |
| | `priseEnCharge` | { `echeance`, `echeanceTexte`, `etat`, `etatLibelle`, `tempsRestantMin` (entier signé ou null), `tempsRestantTexte` (« 3 h 20 restantes » / « retard de 1 h 05 » ou null), `date`, `dateTexte` } (`tickets.js:engagement`) |
| | `resolution` | mêmes champs + `dateAlerte`, `dateAlerteTexte` |
| | `escalade`, `dateEscalade`, `dateEscaladeTexte`, `motifEscalade`, `nbReouvertures` | booléen, ISO, texte jj/mm/aaaa hh:mm, texte, entier |
| ligne `aTraiter` (en plus) | `jauge` | { `consomme` : réel 0..1 (part du délai de résolution consommée, nette des suspensions), `seuil` : réel (seuil d'alerte RG-SLA-05, 0,8 par défaut) } (`accueil.js:jaugeResolution`) |
| ligne `aValider` (en plus) | `limiteValidation`, `limiteValidationTexte`, `delaiValidationEchu` | ISO ; jj/mm/aaaa hh:mm ; booléen (RG-CLO-02) |
| adresse de fiche de chaque ligne | — | `/app/tickets/detail?ref=<réf>&retour=%2Fapp%2Faccueil` (`accueil.js:adresseFiche` -> `tickets-liste.js:adresseFiche`) — calculée dans le contrôleur, à fournir déjà construite. |

Compteurs et liens (ADRESSES_COMPTEURS, liens écrits dans la vue, valeur = nombre de lignes de la liste ouverte, DF-26)

| Rôle | Clé | Libellé | Lien écrit dans la vue | Requête |
|---|---|---|---|---|
| DEMANDEUR | `enCours` | Demandes en cours | `/app/tickets?vue=mes-demandes&statut=NOUVEAU&statut=AFFECTE&statut=EN_COURS&statut=EN_ATTENTE&statut=REOUVERT` | Q03 |
| DEMANDEUR | `aValider` | À valider | `/app/tickets?vue=mes-demandes&statut=RESOLU` | Q03 |
| TECHNICIEN | `affectes` / `enCours` / `enAttente` / `rouverts` | Affectés / En cours / En attente / Rouverts | `/app/tickets?vue=mes-tickets&statut=AFFECTE` (resp. `EN_COURS`, `EN_ATTENTE`, `REOUVERT`) | Q05 |
| TECHNICIEN | `aRisque` / `depasses` | À risque / Dépassés | `/app/tickets?vue=mes-tickets&etatSla=A_RISQUE` (resp. `DEPASSE`) | Q05 |
| TECHNICIEN | `fileEquipe` | File de l'équipe <nom> | `/app/tickets?vue=file-equipe` | Q04 |
| RESPONSABLE | `nonAffectes` | Non affectés | `/app/tickets?vue=tous&statut=NOUVEAU` | Q16 sans texte |
| RESPONSABLE | `aRisque` / `depasses` | À risque / Dépassés | `/app/tickets?vue=tous&etatSla=A_RISQUE` (resp. `DEPASSE`) | Q06 / Q07 |
| RESPONSABLE | `escalades` | Escaladés | `/app/supervision#escalades` | Q09 |
| ADMINISTRATEUR | `administrateurs` / `responsables` / `techniciens` / `demandeurs` | Administrateurs / Responsables / Techniciens / Demandeurs | `/app/admin/utilisateurs?role=<ROLE>&etat=actif` | sélection des comptes |
| ADMINISTRATEUR | `equipes` / `categories` | Équipes actives / Catégories actives | `/app/admin/equipes?etat=actif`, `/app/admin/categories?etat=actif` | sélection des référentiels |

Liens « Voir tout » (ADRESSES_LISTES) : `aValider` = lien du compteur ; `dernieresDemandes` = `/app/tickets?vue=mes-demandes` ; `aTraiter` = `/app/tickets?vue=mes-tickets&statut=AFFECTE&statut=EN_COURS&statut=EN_ATTENTE&statut=REOUVERT` ; `escalades` = `/app/supervision#escalades`. Bouton « Déclarer un ticket » -> `/app/tickets/nouveau`.

Paramètres de formulaire

| Paramètre | Méthode | Contrôles (règle RG/PG, message exact) |
|---|---|---|
| — | — | Aucun formulaire (fiche 9.3 : « Aucun »). |

Messages et suites

| Cas | Message (texte exact du code) | Suite |
|---|---|---|
| Service indisponible au premier chargement | « Le service est momentanément indisponible. Réessayez dans un instant. » (`accueil.js:MESSAGE_INDISPONIBLE`, `[data-indisponible-message]` role="alert") + bouton « Réessayer » | forward vers la vue avec le bloc d'indisponibilité ; dans l'application A, « Réessayer » = recharger la page (GET). |
| Échec d'un rafraîchissement automatique | « Mise à jour impossible ; chiffres calculés à hh:mm. » (`texteEchecMiseAJour`) | propre à la maquette (rafraîchissement 30 s) : non transposé en JSP. |
| Session expirée au rafraîchissement | « Votre session a expiré après 30 minutes d'inactivité. Reconnectez-vous. » | redirect `/connexion?retour=…` (filtre). |
| Liste vide | `aValider` : « Aucune demande à valider. » ; `dernieresDemandes` : « Vous n'avez encore déclaré aucun ticket. » + lien « Déclarer un ticket » ; `aTraiter` : « Aucun ticket à traiter. Les tickets qui vous sont affectés apparaîtront ici. » ; `escalades` : « Aucun ticket escaladé. » | textes écrits dans la vue (`[data-vide]`). |
| Contestation (ligne à valider) | « Délai de contestation échu » ou « Contestation possible jusqu'au jj/mm/aaaa hh:mm » (`accueil.js:texteContestation`) | à préparer côté Java ou `c:choose` sur `delaiValidationEchu`. |
| Erreur inattendue | — | `/erreur/500`. |

Blocs dynamiques (C2)

| Bloc de la vue | Code de la maquette qui le remplit | Balise JSP |
|---|---|---|
| `span[data-session-champ="prenom"]` (« Bonjour, … ») | `maquette/gabarit.js:rendre` | `c:out value="${sessionScope.utilisateur.prenom}"` |
| `p[data-calcul]` | `accueil.js:afficher` (`texteCalcul`) | `c:out` sur `tableauDeBord.calculeLeTexte` |
| Blocs `.bande-compteurs[data-roles=…]` et `.accueil-listes[data-roles=…]` (un par rôle) | `maquette/gabarit.js:rendre` (retire les autres rôles) | `c:choose`/`c:when test="${tableauDeBord.role == 'DEMANDEUR'}"` (ou `c:if` sur le rôle de session) |
| `a[data-compteur=<clé>] [data-valeur]` ; attribut `data-positif` si valeur > 0 | `accueil.js:afficherCompteurs` | `c:out value="${tableauDeBord.compteurs.enCours}"` ; `c:if` pour `data-positif` (couleur SLA seulement au-dessus de zéro, DF-05) |
| `span[data-equipe-nom]` | `accueil.js:afficher` | `c:out` sur `tableauDeBord.equipe.nom` |
| `ul[data-liste=<clé>]` + `template[data-modele=<clé>]` | `accueil.js:afficherListes` / `remplirLigne` | `c:forEach items="${tableauDeBord.listes.aValider.lignes}"` ; modèle inline |
| `[data-vide=<clé>]` | `accueil.js:afficherListes` | `c:if test="${empty …lignes}"` |
| emplacements `priorite`, `statut`, `sla`, `jauge` des lignes | `composants/pastille.js` (`creerPriorite`, `creerPastilleStatut`, `creerPastilleSla`), `composants/jauge.js:creerJauge` | fragment ou balise de pastille ; `c:out` des libellés ; jauge : style calculé (largeur) à préparer côté Java |
| `technicien` (escaladés) | `remplirLigne` : `technicien.nomComplet` ou « Non affecté » | `c:choose` |
| `section.repartition[data-complementaire]`, `[data-repartition-total]`, `[data-graphique="parStatut"]`, `[data-graphique="parPriorite"]` | `accueil.js:afficherRepartition`, `composants/graphique-barres.js:creerGraphiqueBarres` | `c:if` sur le réglage des fonctions complémentaires et le rôle ; `c:forEach` sur les barres (lien `adresse`, `libelle`, `nombre`) |
| `[data-indisponible]` (hidden) / `[data-tableau]` `aria-busy` | `accueil.js:afficherIndisponible`, `afficherChargement` | `c:if` sur une erreur de service ; squelettes et `aria-busy` : propres à la maquette |

Remarques
- Rafraîchissement toutes les 30 s, au retour sur l'onglet et au signal des services (`setInterval`, `surveillerChangements`) : comportement de la maquette ; en JSP l'accueil est calculé à chaque GET. Le rafraîchissement ne prolonge pas la session (`verifierSessionSansActivite`).
- Le service ne rend que les valeurs : les liens des compteurs restent écrits dans la JSP et doivent rester égaux à `ADRESSES_COMPTEURS` (test existant).
- Les adresses de fiche des lignes sont construites dans le contrôleur de page (avec `retour=/app/accueil`), pas dans le service : à ajouter à l'objet de vue Java.
- Refonte R4 (présentation seulement, aucun champ nouveau) : les compteurs portent aussi les classes du composant `indicateur` (`ul.indicateurs`, `a.indicateur`, `.indicateur-valeur`, `.indicateur-libelle`, css/composants/panneau.css), la bande est un seul panneau découpé par des traits ; les listes sont des `section.panneau`. Les quatre listes vides sont des blocs `div.etat-vide[data-vide]` (visuel `span.etat-vide-visuel`, masque local icones/etat-vide.svg, et phrase `p.etat-vide-texte` inchangée) : même `c:if` qu'avant.

### PG-03 — Liste des tickets

| Rubrique | Contenu |
|---|---|
| Adresse | /app/tickets. Paramètres GET lus par `filtresDeListe` (noyau/adresse.js) : `vue` (mes-demandes, mes-tickets, file-equipe, tous ; absente ou inconnue -> mes-demandes), `statut` (répétable, codes de StatutTicket), `priorite` (répétable, codes de Priorite), `etatSla` (code de EtatSla), `escalade` (seule valeur lue : `oui`), `texte` (sans blancs aux extrémités), `categorie`, `equipe`, `technicien` (entiers > 0), `page` (entier). Valeur inconnue ou illisible ignorée. Ordre canonique écrit par `adresseDeListe` : vue, statut, priorite, etatSla, escalade, texte, categorie, equipe, technicien, page |
| Servlet et méthodes | TicketListeServlet (7.3) ; GET : liste filtrée et paginée ; POST : sans objet. Le bouton « M'attribuer » poste vers /app/tickets/action (TicketActionServlet, POST) |
| Vue cible | /WEB-INF/vues/tickets/liste.jsp |
| Maquette | contrôleur pages/tickets-liste.js (`demarrer`, `remplirFiltres`, `afficher`, `remplirLigne`, `ligneVide`, `brancherAttribution`) ; services/tickets.js : `rechercher` (qui appelle `selectionnerTickets`), `agir` (M'attribuer), `surveillerChangements` ; noyau/adresse.js : `filtresDeListe`, `adresseDeListe`, `LIBELLES_VUES`, `VUE_PAR_DEFAUT`. Refonte R3 : résumé sous le titre ; filtres dans `details.filtres-repli` replié sous 768 px seulement, même avec un filtre appliqué, ouvert d'office si la recherche est refusée, actions « Filtrer » et « Effacer les filtres » hors de la bascule (DF-50), nombre de filtres par `nombreFiltresAppliques` (calcul de vue, futur attribut ou `fn:length`) ; Type en ligne secondaire de Catégorie (colonne `liste-colonne-type` masquée, cellule `typeSecondaire`) ; titre complet dans `title` (troncature de 768 à 1 279 px ; refonte R5 : à partir de 1 280 px, titre entier en trois lignes au plus) ; refonte R5 : cadre `[data-entete-collant]`, en-tête collant quand le tableau tient sans défiler (`composants/tableau.js:suivreEntetesCollants`, attribut `data-sans-defilement` ; JS conservé) ; état vide avec visuel SVG local. Refonte R8 : onglets de statut `[data-onglets-statut]` (modèle `onglet`, `remplirOngletsStatut`) depuis `rechercher(...).ongletsStatut` (nombre par `selectionnerTickets`, DF-26 ; lien `adresseDeListe(filtres)`) ; colonnes Ticket, Priorité, Statut, SLA (`creerTempsSla` sans état + `creerPastilleSla`), Échéance, Technicien, Catégorie (type dessous), Actions ; menu « … » `[data-menu-ligne]` (modèle `action-ligne`, `remplirMenuLigne`) avec `ligne.actionsLigne` = `presenterActions`, liens `adresseAction(ref, code, retour)` ; filtres repliés derrière « Filtres avancés » à toutes les largeurs (DF-50 étendu) ; en JSP, `<c:forEach>` sur les onglets et sur `ligne.actionsLigne`, `<c:if>` sur `action.complementaire`. Refonte 9 écrans (D-04) : Statut, Priorité et Catégorie en ligne (`div.filtres-ligne`), les autres filtres dans le panneau « Plus de filtres » (`details[data-filtres-repli]`), dont le nombre ne compte que les filtres du panneau ; mêmes noms de champs, même requête GET |

Objets de vue (attributs de requête)

Un seul objet rendu par `rechercher` (services/tickets.js), à placer par exemple sous l'attribut `liste` (nom d'attribut non fixé dans la maquette).

| Attribut | Champ | Contenu et format préparé côté Java |
|---|---|---|
| liste | vue | texte : code de la vue retenue (après repli sur mes-demandes) |
| liste | libelleVue | texte : « Mes demandes », « Mes tickets », « File de mon équipe », « Tous les tickets » (LIBELLES_VUES) ; h1 et `<title>` |
| liste | requete | texte : Q03, Q05, Q04 ou Q16 (informatif) |
| liste | lignes | liste de lignes (voir « ligne » ci-dessous), 20 au plus |
| liste | page | entier : page affichée, ramenée entre 1 et `pages` |
| liste | pages | entier : nombre de pages (au moins 1) |
| liste | total | entier : nombre de tickets sélectionnés |
| liste | parPage | entier : 20 (LIGNES_PAR_PAGE) |
| liste | filtresAppliques | objet : `vue`, `statuts` (liste de codes), `priorites` (liste de codes), `etatSla` (code ou null), `texte` (texte ou null), `categorie`, `equipe`, `technicien` (entier ou null), `escalade` (booléen). Filtres réellement appliqués après normalisation (équipe et technicien seulement en vue tous ; ni statut, ni état SLA, ni escalade en file-equipe ; texte trop long non appliqué) |
| liste | texteSaisi | texte : texte recherché tel que saisi (réaffiché dans le champ, même s'il est refusé) |
| liste | erreurs | table champ -> message ; seule clé possible : `texte` |
| liste | filtresTexte | liste de textes : « statut : … », « priorité : … », « état SLA : … », « texte : « … » », « catégorie : … », « équipe : … », « technicien : … », « escaladés seulement » |
| liste | avecFiltres | booléen : au moins un filtre appliqué |
| liste | resume | texte : « 12 tickets ; statut : … » (nombre formaté fr-FR, singulier/pluriel) |
| liste | legende | texte : libellé de la vue suivi des filtres, séparés par « ; » (caption du tableau) |
| liste | entetePersonne | texte : « Technicien » (mes-demandes, tous) ou « Demandeur » (mes-tickets, file-equipe) |
| liste | choix | objet : `statuts`, `priorites`, `etatsSla` (listes {code, libelle}, vides en file-equipe pour statuts et états SLA) ; `categories`, `equipes`, `techniciens` (listes {id, nom} triées par nom ; équipes et techniciens vides hors vue tous) |
| liste | filtresRapides | liste de {cle (a-risque, depasses, escalades), actif (booléen), filtres (objet de filtres, page null)} ; vide en file-equipe. Côté Java : rendre en plus l'adresse construite (la maquette l'écrit par `adresseDeListe(filtres)`) |
| liste | calculeLe | instant ISO UTC du calcul |
| liste | calculeLeTexte | texte « hh:mm » heure de Tunis (`formaterHeure`) ; sert à la note « Mise à jour impossible ; liste calculée à … » |
| ligne (élément de `lignes`) | id, reference, titre, version | entier, texte « TK-AAAA-NNNNNN », texte, entier (version JPA, renvoyée par M'attribuer) |
| ligne | type, typeLibelle | code et libellé du type (de la catégorie) |
| ligne | categorie | objet {id, nom} |
| ligne | impact, impactLibelle, urgence, urgenceLibelle, priorite, prioriteLibelle, statut, statutLibelle | codes et libellés (enumerations.js) |
| ligne | demandeur, technicien | objet personne {id, nomComplet, role, roleLibelle, service} ; technicien null si non affecté |
| ligne | equipe | objet {id, nom} |
| ligne | dateCreation, dateCreationTexte | instant ISO ; date « jj/mm/aaaa hh:mm » Africa/Tunis |
| ligne | priseEnCharge, resolution | objet engagement : `echeance` (ISO), `echeanceTexte` (« jj/mm/aaaa hh:mm »), `etat`, `etatLibelle`, `tempsRestantMin` (entier signé ou null), `tempsRestantTexte` (« 3 h 20 restantes » / « retard de 1 h 05 », ou null), `date`, `dateTexte` (constat). `resolution` ajoute `dateAlerte`, `dateAlerteTexte` |
| ligne | escalade, dateEscalade, dateEscaladeTexte, motifEscalade, nbReouvertures | booléen, ISO, date texte, texte, entier |
| ligne | jauge | objet {consomme (décimal), seuil (décimal), segmentsSuspendus (liste de paires [début, fin] en parts du délai)} |
| ligne | priseEnChargeAttendue | null, ou {texte « Prise en charge avant jj/mm/aaaa hh:mm », etat, etatLibelle} pour un ticket Nouveau ou Affecté non pris en charge |
| ligne | personne | {role (technicien ou demandeur), nom} ; « Non affecté » si aucun technicien |
| ligne | actions | {sAttribuer: booléen} en file-equipe seulement ; objet vide ailleurs |
| ligne (Java) | adresse de la fiche | non présent dans l'objet de service : la maquette la calcule par `adresseFiche(reference, chemin courant)` (pages/tickets-liste.js). À préparer côté Java : /app/tickets/detail?ref=…&retour=<chemin et requête de la liste encodés> |

Paramètres de formulaire

| Paramètre | Méthode | Contrôles (règle RG/PG, message exact) |
|---|---|---|
| vue | GET (champ caché) | Valeur hors des quatre -> mes-demandes (DF-28 B1). Vue d'un autre rôle : refus ACCES_REFUSE « Cette liste n’est pas accessible à votre rôle. » (2.4) |
| statut (cases, répétable) | GET | Codes inconnus ignorés (PG-03) ; ignoré en file-equipe. Sans statut en mes-tickets : tous sauf CLOS et ANNULE (DF-28 B2) |
| priorite (cases, répétable) | GET | Codes inconnus ignorés |
| texte | GET | Plus de 100 caractères : non appliqué, message « Le texte recherché compte 100 caractères au plus. » (MESSAGE_TEXTE_TROP_LONG) près du champ. Recherche sans casse ni accents sur référence ou titre (Q16) |
| categorie | GET | Identifiant inexistant ignoré |
| equipe, technicien | GET | Vue tous seulement ; identifiant inexistant ignoré |
| etatSla | GET | Code inconnu ignoré ; ignoré en file-equipe ; porte sur l'engagement de résolution |
| escalade | GET (champ caché, actif si le filtre rapide l'est) | Seule valeur `oui` ; ignoré en file-equipe |
| page | GET (liens de pagination) | Absente, illisible ou < 1 -> 1 ; au-delà de la dernière -> dernière (PG-03). Le formulaire de filtres n'envoie pas de page (retour page 1) |
| ref, action=sAttribuer, versionAttendue | POST vers /app/tickets/action | Contrôles du domaine (RG-AFF-04, RG-AFF-09, version RG-TIC-08) refaits par le service |

Messages et suites

| Cas | Message (texte exact du code) | Suite |
|---|---|---|
| Vue d'un autre rôle | (aucun message) | Page d'accès refusé /erreur/403 |
| Texte trop long | « Le texte recherché compte 100 caractères au plus. » | Forward vers liste.jsp, filtre non appliqué, saisie réaffichée |
| Liste vide sans filtre | « Aucun ticket. » + consigne de la vue : « Vous n'avez encore déclaré aucun ticket. » (lien Déclarer un ticket) / « Les tickets qui vous sont affectés apparaîtront ici. » / « Les nouveaux tickets de l'équipe arriveront ici. » (vue tous : aucune consigne) | Forward |
| Liste vide avec filtres | « Aucun ticket. Aucun ticket ne correspond à ces filtres. » + lien « Effacer les filtres » | Forward |
| M'attribuer réussi | « Ticket TK-… attribué : il passe <statutLibelle>. » (`texteAttribution`) | Redirect vers /app/tickets/detail?ref=…&retour=<liste> (message en session, affiché une fois) |
| M'attribuer : conflit de version | « Ce ticket vient d'être pris par un autre technicien. La liste a été rechargée. » (MESSAGE_CONFLIT) | Redirect vers la même liste, filtres compris (message en session) |
| M'attribuer : autre refus | message du refus du domaine (`erreur.message`) | Redirect vers la même liste (message en session) |
| Panne serveur | « Le service est momentanément indisponible. Réessayez dans un instant. » | Reste sur la page (premier chargement : bloc `[data-indisponible]` et bouton Réessayer ; actualisation : lignes gardées et note « Mise à jour impossible ; liste calculée à hh:mm. ») |
| Erreur inattendue | (aucun) | /erreur/500 |

Blocs dynamiques (C2)

| Bloc de la vue | Code de la maquette qui le remplit | Balise JSP |
|---|---|---|
| `.liste-tete h1`, `<title>`, `caption[data-legende]` | tickets-liste.js:preparerVue, afficher | c:out (libelleVue, legende) |
| Éléments `[data-vues]` (filtres rapides, menu Statut, Équipe, Technicien, État SLA, colonne et cellule Action) | tickets-liste.js:retirerAutresVues | c:if sur `liste.vue` |
| Éléments `[data-complementaire]` (recherche, catégorie, équipe, technicien, état SLA, filtre rapide Escaladés) | maquette/gabarit.js (réglage complementaires) | c:if (fonction complémentaire) |
| `nav.filtres-rapides a[data-filtre-rapide]` (href, aria-current) | tickets-liste.js:remplirFiltresRapides | c:forEach sur filtresRapides, c:if actif |
| `[data-options="statuts"]`, `[data-options="priorites"]` (template `case`) | tickets-liste.js:remplirFiltres | c:forEach sur choix.statuts / choix.priorites, c:if coché, c:out libelle |
| `[data-options="statuts"] [data-champ="nombre"]` (« (3) » après le libellé, phase 7, D-04 : remplace la rangée d'onglets de statut) | tickets-liste.js:remplirNombresStatut, texteNombreStatut (d'après `ongletsStatut`) | c:out du nombre de `ongletsStatut` du même code, entre parenthèses ; rien sans nombre |
| `select[data-options=categories/equipes/techniciens/etatsSla]` (template `option`) | tickets-liste.js:remplirFiltres | c:forEach, c:if selected, c:out |
| `[data-nombre-coches]` (« (2) ») | tickets-liste.js:compterCoches | c:if + fn:length (ou entier préparé) |
| `input[name=texte]`, `[data-erreur-champ="texte"]` | tickets-liste.js:remplirFiltres, afficherErreurTexte | c:out texteSaisi ; c:if erreurs.texte |
| `[data-champ-escalade]` (disabled) | tickets-liste.js:remplirFiltres | c:if filtresAppliques.escalade |
| `[data-effacer]` href | tickets-liste.js:preparerVue (`adresseDeListe({ vue })`) | c:out d'une adresse préparée |
| `[data-resume]` | tickets-liste.js:afficher | c:out resume |
| `th[data-entete-personne]` | tickets-liste.js:afficher | c:out entetePersonne |
| `[data-entete-personne-secondaire]`, `[data-champ="personneSecondaire"]`, `[data-emplacement="statutSecondaire"]` (refonte R4) | tickets-liste.js:afficher, remplirLigne | mêmes valeurs que la colonne personne et la pastille de statut : c:out entetePersonne, c:out ligne.personne.nom, pastille de statut ; visibles de 768 à 1 023 px seulement (CSS), où les colonnes Statut, personne et Catégorie sont masquées. Refonte R6 : statut et personne en ligne secondaire tant que le cadre du tableau (`.liste-cadre`, conteneur CSS `cadre-liste`) mesure moins de 66 rem, quelle que soit la largeur d'écran (barre latérale entière ou réduite) ; Catégorie masquée de 768 à 1 023 px seulement ; CSS seul, mêmes crochets |
| `tbody[data-lignes]` (template `ligne`) | tickets-liste.js:remplirLigne | c:forEach sur lignes ; c:out ; c:if escalade, priseEnChargeAttendue, actions.sAttribuer |
| Ligne vide (template `vide`, `[data-vide]`) | tickets-liste.js:ligneVide | c:if lignes vides + c:choose (avecFiltres / vue) |
| `[data-pagination]` | tickets-liste.js:afficher + composants/pagination.js:creerPagination | c:if pages > 1, c:forEach sur les pages (liens préparés) |
| `[data-indisponible]`, `[data-note]` | tickets-liste.js:afficherIndisponible, calculer | sans objet en JSP (panne gérée par la servlet) |

Remarques
- Actualisation automatique toutes les 30 s, au retour sur l'onglet et sur signal de changement (PERIODE_RAFRAICHISSEMENT_MS, `surveillerChangements`, tickets-liste.js) : comportement de la maquette, non présent dans le 7.3 ; en JSP, simple rechargement de page ou abandon à décider.
- Tous les liens de liste (filtres rapides, pagination, Effacer les filtres) doivent être construits côté Java par l'équivalent de `adresseDeListe` (règle 10 de CLAUDE.md) ; le service ne rend que les objets de filtres.
- « M'attribuer » : le formulaire de la ligne ne porte pas le paramètre `retour` ; la maquette redirige vers la fiche avec `retour` = chemin courant (tickets-liste.js:brancherAttribution). TicketActionServlet devra le reconstruire (champ caché à ajouter ou en-tête Referer).

### PG-04 — Nouveau ticket

| Rubrique | Contenu |
|---|---|
| Adresse | /app/tickets/nouveau ; aucun paramètre d'adresse lu |
| Servlet et méthodes | TicketCreationServlet (7.3 et routes.mjs) ; GET : formulaire de déclaration ; POST : crée le ticket (T1) |
| Vue cible | /WEB-INF/vues/tickets/nouveau.jsp |
| Maquette | contrôleur pages/tickets-nouveau.js (`demarrer`, `apercuPriorite`, `remplirCategories`, `remplirReponses`, `remplirCollaborateurs`, `afficherErreurs`) ; services/tickets.js : `formulaireDeclaration`, `declarer`, `controlerDeclaration` (aide dans la page) ; domaine/priorite.js : `calculerPriorite` (aperçu). Refonte R6 : les trois cartes de réponse d'une question sont côte à côte quand la section (`div.nouveau-section`, conteneur CSS) mesure au moins 34 rem, sinon l'une sous l'autre (CSS seul) |

Objets de vue (attributs de requête)

Objet rendu par `formulaireDeclaration` (nom d'attribut non fixé dans la maquette, par exemple `formulaire`). En réaffichage après refus, ajouter la saisie et les erreurs.

| Attribut | Champ | Contenu et format préparé côté Java |
|---|---|---|
| formulaire | groupes | liste de {type (INCIDENT, DEMANDE), libelle (« Incidents », « Demandes »), categories: liste de {id, nom, description}} ; catégories actives triées par nom ; groupe vide non affiché |
| formulaire | categories | liste plate de {id, nom, description, type} (catégories actives) ; sert à l'aide « description de la catégorie » |
| formulaire | reponses | REPONSES_QUALIFICATION : {impact: [{code FAIBLE, texte « Moi seulement »}, {MOYEN, « Plusieurs personnes »}, {ELEVE, « Tout un service, un site ou une application partagée »}], urgence: [{FAIBLE, « Je peux continuer à travailler »}, {MOYENNE, « Je travaille difficilement ou par un autre moyen »}, {ELEVEE, « Le travail est arrêté »}]} |
| formulaire | politiques | table code de priorité -> {delaiPriseEnChargeMin (entier), delaiResolutionMin (entier), priseEnChargeTexte (durée « h min »), resolutionTexte (durée « h min »)} ; pour l'aperçu |
| formulaire | collaborateurs | liste de {id, nomComplet, roleLibelle} (comptes actifs sauf soi, triés par nom puis prénom) pour technicien et responsable ; null pour les autres rôles. Option affichée : « nomComplet (roleLibelle) » ; première option « Moi-même » (valeur vide) |
| saisie (réaffichage) | titre, description, categorieId, impact, urgence, demandeurId | texte saisi, conservé (PG-04 « saisie conservée ») ; non présent comme objet de service dans la maquette (la page n'est pas rechargée) |
| erreurs (réaffichage) | table champ -> message | clés `titre`, `description`, `categorieId`, `impact`, `urgence`, `demandeurId` ; titre du résumé MESSAGE_DECLARATION_REFUSEE |

Paramètres de formulaire

| Paramètre | Méthode | Contrôles (règle RG/PG, message exact) |
|---|---|---|
| titre | POST | RG-TIC-02, 5 à 120 caractères : « Le titre compte 5 à 120 caractères. » |
| description | POST | RG-TIC-02, 20 à 4 000 caractères : « La description compte 20 à 4 000 caractères. » (espace fine insécable dans « 4 000 ») |
| categorieId | POST | Obligatoire : « Choisissez une catégorie. » ; catégorie choisie mais désactivée entre affichage et envoi (CU-02 A2, RG-REF-05) : « Catégorie indisponible. » |
| impact | POST (radio) | Une réponse obligatoire : « Choisissez une réponse. » |
| urgence | POST (radio) | Une réponse obligatoire : « Choisissez une réponse. » |
| demandeurId | POST (complémentaire, technicien et responsable) | Vide = soi-même ; sinon collaborateur actif : « Choisissez un collaborateur actif. » (EF-TIC-07) |
| (priorité) | — | Jamais saisie (RG-PRI-04) : calculée par le service |

Messages et suites

| Cas | Message (texte exact du code) | Suite |
|---|---|---|
| Succès | « Ticket TK-… enregistré. Priorité <prioriteLibelle> ; prise en charge avant <jj/mm/aaaa hh:mm>, résolution avant <jj/mm/aaaa hh:mm>. » (`texteDeclaration`, rendu dans `fiche.messageConfirmation`) | Redirect vers /app/tickets/detail?ref=<référence> (sans retour ; message en session, affiché une fois) |
| Saisie refusée | résumé titré « Le ticket n’est pas enregistré. Corrigez les champs signalés : » ; lignes « <Libellé> : <message> » (libellés : Titre, Description, Catégorie, Qui est touché ?, À quel point le travail est-il bloqué ?, Collaborateur concerné) ; message près de chaque champ | Forward vers nouveau.jsp avec saisie et erreurs |
| Autre refus du service | `erreur.message` | Forward, message dans la zone commune |
| Panne serveur | « Le service est momentanément indisponible. Réessayez dans un instant. » | Saisie conservée (au chargement : bloc `[data-indisponible]` + Réessayer) |
| Abandon d'une saisie commencée | dialogue « Abandonner la saisie ? » / « Les informations saisies seront perdues. » | Lien vers /app/tickets?vue=mes-demandes |
| Erreur inattendue | (aucun) | /erreur/500 |

Blocs dynamiques (C2)

| Bloc de la vue | Code de la maquette qui le remplit | Balise JSP |
|---|---|---|
| `select[data-categories]` (templates `groupe`, `option`) | tickets-nouveau.js:remplirCategories | c:forEach sur groupes puis categories ; c:if groupe non vide ; c:if selected (saisie) ; c:out |
| `[data-description-categorie]` | tickets-nouveau.js:majDescriptionCategorie | c:out (catégorie de la saisie) ; sinon aide dynamique en JS |
| `[data-reponses="impact"]`, `[data-reponses="urgence"]` (template `reponse`) | tickets-nouveau.js:remplirReponses | c:forEach sur reponses.impact / reponses.urgence ; c:if checked ; c:out texte |
| `[data-apercu]` (attente / résultat, priorité, délais) | tickets-nouveau.js:majApercu, apercuPriorite | c:choose (réponses présentes ou non) ; mise à jour pendant la saisie : script de la page |
| Bloc `[data-bloc="demandeurId"]` (`data-complementaire`, `data-roles`) | maquette/gabarit.js ; tickets-nouveau.js:remplirCollaborateurs | c:if rôle et fonction complémentaire ; c:forEach collaborateurs |
| `[data-resume-erreurs]` (template `erreur`) et `[data-erreur-champ]` | tickets-nouveau.js:afficherErreurs, afficherErreurChamp | c:if erreurs non vides ; c:forEach ; c:out |
| `input`, `textarea` (valeur) | — (non rechargé dans la maquette) | c:out de la saisie (attribut value / contenu) |
| `[data-dialogue-abandon]` | tickets-nouveau.js (composants/dialogue.js) | statique |
| `nav.fil-ariane a[data-fil-liste]` (phase 7) : liste du rôle (« Mes tickets », « Tous les tickets » ou « Mes demandes »), puis « Nouveau ticket » | tickets-nouveau.js:listeDuRole (adresse par `adresseDeListe`) | c:choose sur le rôle ; adresse préparée côté Java comme `adresseDeListe` |
| `.nouveau-qualification` (phase 7) : colonne de droite à partir de 1 024 px (catégorie, questions, aperçu, collaborateur) | CSS seulement | statique ; l'ordre du code reste celui de la rubrique 3 D |

Remarques
- Aperçu de priorité indicatif : calculé dans la page par `calculerPriorite` (domaine/priorite.js) et `politiques` (tickets-nouveau.js:apercuPriorite) ; le service recalcule tout à l'enregistrement (RG-PRI-04, règle 11 de CLAUDE.md).
- Le commentaire de nouveau.html nomme « TicketNouveauServlet », mais le 7.3 et routes.mjs disent TicketCreationServlet : retenir TicketCreationServlet.
- Collaborateur masqué (réglage complémentaires décoché) : la page envoie `demandeurId` vide (lireSaisie) ; le service retombe sur le compte connecté (saisieDeclaration).

### PG-05 — Fiche du ticket

| Rubrique | Contenu |
|---|---|
| Adresse | /app/tickets/detail?ref=<TK-AAAA-NNNNNN>&retour=<chemin local> ; `ref` relu sans blancs et en majuscules par le service ; `retour` lu par `lireRetourFiche` (pages/tickets-detail.js, nettoyé par `nettoyerRetour` : chemin sous /app/ seulement, jamais la fiche ; absent ou refusé -> /app/tickets?vue=mes-demandes). Ancre d'onglet #echanges, #interventions, #historique (côté navigateur) |
| Servlet et méthodes | TicketDetailServlet (7.3) ; GET : fiche du ticket ; POST : sans objet. Commentaire : POST /app/tickets/commentaires et intervention : POST /app/tickets/interventions -> EchangeServlet. Actions sans champ (M'attribuer, Prendre en charge, Reprendre) : POST /app/tickets/action -> TicketActionServlet. Actions à champs : liens GET vers /app/tickets/action?ref=…&action=…&retour=… (PG-06) |
| Vue cible | /WEB-INF/vues/tickets/detail.jsp |
| Maquette | contrôleur pages/tickets-detail.js (`demarrer`, `rendre`, `rendreBandeau`, `rendreEngagements`, `rendreQualification`, `rendreContenu`, `rendreFil`, `rendreInterventions`, `rendreHistorique`, `rendreActions`, `preparerFormulaires`, `preparerOnglets`, `brancherCommentaire`, `brancherIntervention`, `brancherActionSansChamp`, `traiterRefus`, `rendreFrise` : frise du cycle de vie DF-52, refonte R3, calculée par `etapesDuCycle` de domaine/cycle-de-vie.js sur le statut et l'historique ; en JSP, liste d'étapes préparée côté Java et `<c:forEach>` ; la première action du bandeau est seule en `bouton-principal` ; refonte R6 : actions à droite du titre à partir de 1 280 px, dessous en deçà, CSS seul) ; services/tickets.js : `detail`, `commenter`, `enregistrerIntervention`, `agir`, `surveillerChangements`. Refonte R8 : fil d'Ariane `nav.fil-ariane` (lien `[data-retour]`, référence `[data-champ=referenceAriane]`) ; rangée `dl.fiche-infos` (demandeur et service, équipe, technicien assigné, échéance de résolution, remplie par `rendreQualification`) ; vignette de la résolution, CSS seul. Refonte 9 écrans : frise avant la rangée d'informations ; boîte `[data-temps-courant]` de l'engagement en cours (`engagementCourant` : prise en charge tant qu'elle court, puis résolution ; grand texte `texteEngagement`, pastille d'état, teinte `data-ton`), recalculée avec les engagements ; en JSP, `<c:choose>` sur l'objet de vue |

Objets de vue (attributs de requête)

Objet rendu par `detail` (Q02, Q12, Q13, Q14 en un appel), par exemple sous l'attribut `fiche`, plus l'adresse de retour.

| Attribut | Champ | Contenu et format préparé côté Java |
|---|---|---|
| fiche | ticket | objet ticket (détail ci-dessous) |
| fiche | commentaires | liste de {id, auteur (personne {id, nomComplet, role, roleLibelle, service}), contenu (texte), interne (booléen), dateCreation (ISO), dateCreationTexte (« jj/mm/aaaa hh:mm »)} ; du plus ancien au plus récent ; notes internes seulement si le rôle y a droit (paramètre :avecInternes de Q12) |
| fiche | interventions | null pour le demandeur ; sinon liste de {id, technicien (personne), type, typeLibelle, dateDebut, dateDebutTexte, dureeMin (entier), dureeTexte (« h min »), compteRendu, dateSaisie, dateSaisieTexte}, par début croissant |
| fiche | tempsPasseMin, tempsPasseTexte | entier et durée « h min » (somme des interventions, RG-INT-06) ; null pour le demandeur |
| fiche | historique | null pour le demandeur ; sinon liste de {id, action, actionLibelle, auteur (personne ou null), auteurTexte (« Système » si auteur vide), dateAction, dateActionTexte, statutAvant, statutAvantLibelle, statutApres, statutApresLibelle, detail}, du plus récent au plus ancien |
| fiche | actions | liste complète évaluée par le domaine (evaluerActions : action, permise, libelle, transition, raison) ; informative |
| fiche | actionsFiche | liste de {action (code), libelle (« Reprendre », « Retirer »…), transition (T1…T15 ou null), sansChamp (booléen : sAttribuer, prendreEnCharge), complementaire (booléen)} : actions permises de PG-06 seulement (RG-STA-06) |
| fiche | formulaireCommentaire | {ouvert (booléen), interneAutorise (booléen), clos (booléen : CLOS ou ANNULE)} |
| fiche | formulaireIntervention | null si non permis ; sinon {debutMin, debutMax, debutDefaut (valeurs « AAAA-MM-JJThh:mm » heure de Tunis pour datetime-local), types (liste {code, libelle})} |
| ticket | tous les champs de la ligne de PG-03 issus de `vueTicket` | id, reference, titre, version, type, typeLibelle, categorie, impact, impactLibelle, urgence, urgenceLibelle, priorite, prioriteLibelle, statut, statutLibelle, demandeur, equipe, technicien, dateCreation, dateCreationTexte, escalade, dateEscalade, dateEscaladeTexte, motifEscalade, nbReouvertures (mêmes formats que PG-03) |
| ticket | priseEnCharge, resolution | engagement de PG-03 (echeance, echeanceTexte, etat, etatLibelle, tempsRestantMin, tempsRestantTexte, date, dateTexte ; resolution + dateAlerte, dateAlerteTexte) plus `constatTexte` (refonte R10 : « Respecté, pris en charge le jj/mm/aaaa hh:mm » / « Non respecté, résolu le jj/mm/aaaa hh:mm » : instant du constat, ou null) et `jauge` {consomme, seuil (null pour la prise en charge), segmentsSuspendus} |
| ticket | impactTexte, urgenceTexte | réponse de PG-04 en mots courants (« Moi seulement »…) |
| ticket | description | texte |
| ticket | suspensionCumuleeMin, suspensionCumuleeTexte | entier ; durée « h min » |
| ticket | debutSuspension, debutSuspensionTexte | ISO ; date texte (ou null) |
| ticket | motifAttente, motifAttenteLibelle | code et libellé ou null |
| ticket | dureePriseEnChargeMin, dureeResolutionMin | entiers ou null |
| ticket | solution, motifDepassement | texte ou null |
| ticket | limiteValidation, limiteValidationTexte | ISO et date texte, si RESOLU ; sinon null |
| ticket | dateCloture, dateClotureTexte | ISO et date texte ou null |
| ticket | motifAnnulation, motifAnnulationLibelle | code et libellé ou null |
| ticket | noteSatisfaction | entier 1 à 5 ou null |
| retour (Java) | adresse de retour | texte, adresse déjà nettoyée (`lireRetourFiche`) ; non présent dans l'objet de service : calculée par la page |
| (Java) | adresses des actions à champs | `adresseAction(reference, action, retour)` : /app/tickets/action?ref=…&action=…&retour=… ; calculées par la page dans la maquette |

Paramètres de formulaire

| Paramètre | Méthode | Contrôles (règle RG/PG, message exact) |
|---|---|---|
| ref (GET de la fiche) | GET | Absente, mal formée, inexistante ou hors périmètre : refus INTROUVABLE « Ce ticket est introuvable. » (RG-TIC-07) -> /erreur/404 |
| retour | GET | `nettoyerRetour` ; refusé -> /app/tickets?vue=mes-demandes |
| ref, versionAttendue, contenu | POST /app/tickets/commentaires | RG-COM-01, 1 à 4 000 caractères : « Le commentaire est obligatoire. » ou « Le commentaire doit compter de 1 à 4 000 caractères (N actuellement). » ; ticket clos ou annulé (RG-COM-03) et rôle (RG-COM-02) contrôlés par le domaine. `versionAttendue` envoyé mais non lu par `commenter` (commentaires non versionnés, DF-18) |
| interne | POST /app/tickets/commentaires (case, valeur `oui`, support seulement) | Coché -> action noterEnInterne (RG-COM-02) ; même contrôle de contenu |
| ref, versionAttendue | POST /app/tickets/interventions | `versionAttendue` envoyé mais non lu (interventions non versionnées) ; technicien affecté et ticket En cours (RG-INT-02) |
| type | POST /app/tickets/interventions | « Choisissez le type d'intervention. » (RG-INT-01) |
| dateDebut | POST /app/tickets/interventions | Valeur « AAAA-MM-JJThh:mm » heure de Tunis convertie en UTC (`depuisSaisieLocale`) ; illisible : « Indiquez la date et l’heure de début. » ; hors bornes : « Le début doit se situer entre la création du ticket et maintenant. » (RG-INT-03) |
| dureeMin | POST /app/tickets/interventions | « La durée est un nombre entier de minutes, de 1 à 1 440. » (RG-INT-01) |
| compteRendu | POST /app/tickets/interventions | 10 à 2 000 caractères : « Le compte rendu est obligatoire. » ou « Le compte rendu doit compter de 10 à 2 000 caractères (N actuellement). » |
| ref, action (sAttribuer, prendreEnCharge), versionAttendue | POST /app/tickets/action | Statut, rôle, lien (RG-AFF-04, RG-AFF-09) ; version : « Ce ticket a été modifié depuis son affichage. Rechargez la fiche, puis recommencez. » (RG-TIC-08, message du domaine, remplacé à l'affichage par MESSAGE_CONFLIT_FICHE) |

Messages et suites

| Cas | Message (texte exact du code) | Suite |
|---|---|---|
| Ticket introuvable ou hors périmètre | (aucun) | /erreur/404 |
| Commentaire publié | « Commentaire publié. » | Redirect vers /app/tickets/detail?ref=…&retour=… (#echanges), message en session, affiché une fois |
| Commentaire du demandeur qui reprend un ticket en attente (RG-COM-04, T7) | « Commentaire publié. Le ticket a repris : il passe <statutLibelle>. » | Idem |
| Note interne | « Note interne ajoutée. » | Idem |
| Intervention enregistrée | « Intervention enregistrée. » (MESSAGE_INTERVENTION) | Redirect vers la fiche (#interventions), message en session |
| M'attribuer réussi | « Ticket TK-… attribué : il passe <statutLibelle>. » | Redirect vers la fiche (message en session) |
| Prendre en charge (T4) | « Ticket pris en charge. » | Redirect vers la fiche |
| Reprendre (T7, T12) | « Ticket repris. » | Redirect vers la fiche |
| Commentaire ou intervention refusé (champs) | messages par champ ci-dessus, près de chaque champ | Forward vers detail.jsp avec la saisie et les erreurs (dans la maquette : affichage sur place, sans rechargement) |
| Conflit de version (action sans champ) | « Ce ticket a été modifié, rechargez la fiche. » (MESSAGE_CONFLIT_FICHE) | Redirect vers la fiche (message d'erreur en session) |
| Autre refus du domaine | `erreur.message` | Redirect vers la fiche (message d'erreur en session) |
| Ticket devenu invisible lors d'un POST | (aucun) | /erreur/404 |
| Panne serveur | « Le service est momentanément indisponible. Réessayez dans un instant. » | Reste sur la page, rien n'est écrit, saisie gardée |
| Ticket clos ou annulé | « Ce ticket est clos : il n'accepte plus de commentaire. » | Forward (bloc à la place du formulaire) |
| Erreur inattendue | (aucun) | /erreur/500 |

Blocs dynamiques (C2)

| Bloc de la vue | Code de la maquette qui le remplit | Balise JSP |
|---|---|---|
| `[data-retour]` href | tickets-detail.js:demarrer (`lireRetourFiche`) | c:out de l'adresse préparée |
| Bandeau : `[data-champ=reference/titre]`, emplacements type, priorité, statut, escalade ; `<title>` | tickets-detail.js:rendreBandeau | c:out ; c:if ticket.escalade |
| `[data-actions]` (templates `action-formulaire`, `action-lien`, `autres-actions`, `menu-lien`) | tickets-detail.js:rendreActions, repartirActions | c:forEach sur actionsFiche ; c:choose sansChamp (formulaire POST) / lien ; c:if complementaire ; au plus 3 boutons, reste dans « Autres actions » ; refonte R10 : en premier (seul bouton principal) l'action qui fait avancer le ticket (`ACTIONS_QUI_FONT_AVANCER`, `faitAvancer` : M'attribuer, Prendre en charge ou reprendre, Résoudre, Confirmer, Clôturer d'office, Affecter un ticket Nouveau), ordre préparé par l'objet de vue |
| `[data-engagement="priseEnCharge"]`, `[data-engagement="resolution"]` (temps, jauge, échéance, état) | tickets-detail.js:rendreEngagement, texteEngagement | c:out ; c:choose tempsRestantTexte / constatTexte / etatLibelle |
| `[data-champ="suspension"]`, `[data-bloc-attente]` | tickets-detail.js:rendreEngagements | c:out ; c:if motifAttenteLibelle (« <motif>, depuis <date> ») |
| `.qualification` (catégorie, impact, urgence, demandeur, service, équipe, technicien) | tickets-detail.js:rendreQualification | c:out ; c:choose technicien / « Non affecté » ; c:if service |
| `[data-champ="description"]` | tickets-detail.js:rendreContenu | c:out |
| `[data-bloc-solution]` | tickets-detail.js:rendreContenu | c:if solution et statut RESOLU ou CLOS |
| Onglets `[data-roles]` Interventions et Historique, panneaux | maquette/gabarit.js ; tickets-detail.js:preparerOnglets | c:if interventions non null (rôle support) |
| `[data-compteur=echanges/interventions/historique]` | tickets-detail.js:compteurOnglet | c:out fn:length |
| `ol[data-fil]` (template `commentaire`), `[data-fil-vide]` | tickets-detail.js:rendreFil | c:forEach commentaires ; c:if interne ; c:if liste vide |
| `ol[data-interventions]` (template `intervention`), `[data-interventions-vide]`, `[data-champ="tempsPasse"]` | tickets-detail.js:rendreInterventions | c:forEach ; c:if vide ; c:out tempsPasseTexte |
| `ol[data-historique]` (template `historique`), `[data-bloc-statuts]` | tickets-detail.js:rendreHistorique | c:forEach ; c:if statutApresLibelle ; c:out (statutAvantLibelle ou « — ») |
| `[data-formulaire-commentaire]`, `[data-commentaire-clos]`, `[data-bloc-interne]` | tickets-detail.js:preparerFormulaires | c:if formulaireCommentaire.ouvert ; c:if clos et non ouvert ; c:if interneAutorise |
| `[data-formulaire-intervention]` (types, min, max, valeur du début) | tickets-detail.js:preparerFormulaires | c:if formulaireIntervention ; c:forEach types ; attributs min/max/value préparés |
| `[data-champ-ref]`, `[data-champ-version]` | tickets-detail.js:preparerFormulaires | c:out reference, version |
| `[data-erreur-champ]` des deux formulaires | tickets-detail.js:afficherErreursChamps | c:if erreurs ; c:out |

Remarques
- Les formulaires de commentaire, d'intervention et d'action sans champ ne portent pas `retour` ; la maquette recharge la même adresse (tickets-detail.js:recharger). EchangeServlet et TicketActionServlet devront le transmettre (champ caché à ajouter) pour rediriger vers /app/tickets/detail?ref=…&retour=…#onglet ; point non tranché dans la maquette.
- Recalcul des engagements seuls toutes les 30 s et sur signal de changement (tickets-detail.js:brancher, `rafraichir`), sans toucher aux saisies ni à la version : propre à la maquette, non prévu au 7.3.
- Refus d'un commentaire ou d'une intervention : affiché sur place sans rechargement dans la maquette ; en JSP, forward vers detail.jsp avec la saisie (7.4 point 9), donc EchangeServlet doit recharger l'objet `fiche` avant le forward.

### PG-06 — Action sur un ticket

| Rubrique | Contenu |
|---|---|
| Adresse | `/app/tickets/action?ref=<référence>&action=<code>[&retour=<adresse d'origine de la fiche>]` ; paramètres lus : `ref`, `action`, `retour` (pages/tickets-action.js `demarrer`) |
| Servlet et méthodes | TicketActionServlet (7.3, routes.mjs ligne 32) ; GET : formulaire de l'action demandée (`formulaireAction`) ; POST : exécute la transition (`agir`), puis redirect (succès) ou formulaire réaffiché (refus) |
| Vue cible | /WEB-INF/vues/tickets/action.jsp |
| Maquette | contrôleur pages/tickets-action.js ; services maquette/services/tickets.js `formulaireAction(utilisateur, reference, code)` (GET) et `agir(utilisateur, reference, action, saisie)` (POST) ; `texteTransfertAffectation(equipe)` (complément de conséquence) ; domaine/cycle-de-vie.js `ACTIONS`, `evaluerActions`, `appliquerAction` ; `ACTIONS_DEFINITIVES` (annuler, cloturerOffice : bouton `bouton-danger`, DF-51, refonte R3 ; en JSP, classe posée par un `<c:if>` sur le code) ; domaine/validation.js (messages des champs) ; aperçu de requalification par domaine/priorite.js `calculerPriorite` (DF-31) |

Objets de vue (attributs de requête)

| Attribut | Champ | Contenu et format préparé côté Java |
|---|---|---|
| vue (rendu de `formulaireAction`) | action | code de l'action (clé de `ACTIONS`) |
| | libelle | libellé selon la transition : « Affecter » (T2) / « Réaffecter » (T5), « Prendre en charge » (T4) / « Reprendre » (T7, T12), « Retirer » (T14) / « Annuler » (T15), sinon libellé de `ACTIONS` ; sert au `<h1>`, au `<title>` et au bouton d'envoi |
| | transition | numéro T évalué à l'affichage (`T2`… ; null pour requalifier, escalader, lever l'escalade) |
| | sansChamp | vrai pour sAttribuer, prendreEnCharge, cloturerOffice |
| | complementaire | vrai pour requalifier, transferer, escalader, leverEscalade, annuler (`ACTIONS_COMPLEMENTAIRES`) |
| | masquee | vrai si action complémentaire et réglage « complementaires » décoché (DF-41) ; l'objet ne contient alors que action, libelle, transition, complementaire, masquee |
| | rappel | fiche du ticket (`vueFiche` + `engagementsDeFiche`) : reference, titre, statut/statutLibelle, priorite/prioriteLibelle, escalade (booléen), technicien { nomComplet } ou null, nbReouvertures, resolution { echeanceTexte « jj/mm/aaaa hh:mm » heure de Tunis, etat, etatLibelle, tempsRestantTexte, constatTexte « Respecté, résolu le jj/mm/aaaa hh:mm » (refonte R10), jauge { consomme, seuil, segmentsSuspendus } } |
| | version | entier, version lue du ticket (RG-TIC-08) → champ caché `versionAttendue` |
| | consequence | phrase de `texteConsequence(code, transition, rappel, { delaiValidationJours })` (tickets.js) |
| | horsDelai | booléen, résoudre seulement : échéance de résolution dépassée (RG-VIO-03) → affiche le bloc motif de dépassement |
| | raison | { regle: 'RG-INT-05', message } si « Résoudre » sans intervention, sinon null |
| | choix.techniciens | affecter : liste Q11 { id, nomComplet, equipe { id, nom }, charge (entier), memeEquipe } ; sans le demandeur ni le technicien actuel ; équipe du ticket en tête |
| | choix.motifsAttente | mettreEnAttente : [{ code, libelle }] de `MotifAttente` (INFORMATION_DEMANDEUR « Information du demandeur », INTERVENTION_TIERS « Intervention d'un tiers ») |
| | choix.motifsAnnulation, choix.motifRetrait | annuler : [{ code, libelle }] de `MotifAnnulation` (Doublon, Hors périmètre, Erreur de saisie, Retrait par le demandeur) ; motifRetrait = « Retrait par le demandeur » (T14, affiché en lecture) |
| | choix.equipes | transferer : équipes actives sauf l'actuelle, par nom : [{ id, nom }] |
| | choix.groupes, reponses, actuel, apercu | requalifier : groupes [{ type, libelle « Incidents »/« Demandes », categories [{ id, nom }] }] (actives + actuelle) ; reponses { impact: [{ code, texte }], urgence: [...] } ; actuel { categorieId, impact, urgence, priorite } ; apercu { <PRIORITE>: { echeancePriseEnChargeTexte, echeanceResolutionTexte } } |
| saisie (POST refusé) | paramètres reçus | valeurs renvoyées dans les champs (7.4 étape 9) ; la maquette garde la saisie dans le formulaire (pas de rechargement) |
| erreurs (POST refusé) | Map champ → message | `erreur.champs` du domaine ; clé `action` pour un refus sans champ |
| titreResume (POST refusé) | texte | `TITRE_RESUME` ou `TITRE_REFUS` (voir Messages) |
| conflit (POST refusé) | booléen | affiche le bloc `[data-conflit]` |
| adresseRetour | texte | `adresseFiche(ref, retourFiche)` = `/app/tickets/detail?ref=<réf>&retour=<retour nettoyé>` ; liens « Renoncer », « Ouvrir la fiche », « Ajouter une intervention » (+ `#interventions`) |

Paramètres de formulaire (tous en POST vers `/app/tickets/action`, communs : `ref`, `action`, `versionAttendue` cachés)

| Paramètre | Méthode | Contrôles (règle RG/PG, message exact) |
|---|---|---|
| ref | GET et POST | ticket inexistant ou hors périmètre → INTROUVABLE « Ce ticket est introuvable. » (RG-TIC-07) → /erreur/404 |
| action | GET et POST | code hors `ACTIONS` ou non pg06 → ACTION_INCONNUE (RG-STA-01) → /erreur/404 |
| retour | GET | nettoyé par `lireRetourFiche` / `nettoyerRetour` (chemin local sous /app/, jamais la fiche) ; absent ou refusé : `/app/tickets?vue=mes-demandes` |
| versionAttendue | POST (caché) | absent → VERSION_ABSENTE (DF-18, erreur de programmation → page 500) ; différent → CONFLIT_VERSION (RG-TIC-08) ; converti en entier par `saisieAction` |
| technicienId, motifAttente, message, solution, motifDepassement, noteSatisfaction, motif, motifAnnulation, precision, categorieId, impact, urgence, equipeId, decision | POST | selon l'action : voir tableau « Actions » ; seuls les champs des blocs non masqués sont envoyés (`lireSaisie`) |

Actions (liste exacte de `ACTIONS` avec `pg06` vrai, domaine/cycle-de-vie.js ; 13 codes)

| Code | Libellé | T | Acteur (permissions.js / 4.5) | Champs (name) | Contrôles et messages d'erreur exacts | Message de confirmation | Redirection |
|---|---|---|---|---|---|---|---|
| affecter | Affecter / Réaffecter | T2 (Nouveau), T5 (Affecté, En cours, Rouvert) | Responsable | technicienId (radio, liste Q11) | absent, inactif ou non technicien : champ « Choisissez un technicien actif. » (RG-AFF-02) ; T5 même technicien : « Ce technicien traite déjà le ticket. » ; demandeur : « Ce technicien est le demandeur du ticket. » (RG-AFF-09). Autre équipe : conséquence complétée par « Ce technicien appartient à l’équipe <nom> : le ticket sera transféré à cette équipe. » | « Ticket affecté à <nomComplet>. » | fiche |
| sAttribuer | M'attribuer | T3 | Technicien de l'équipe | aucun | demandeur du ticket : « Un technicien ne traite pas un ticket dont il est le demandeur. » (RG-AFF-09, au GET → 403) | « Ticket <réf> attribué : il passe <statutLibelle>. » | fiche |
| prendreEnCharge | Prendre en charge / Reprendre | T4, T7, T12 | Technicien affecté | aucun | statut attendu (sinon 403) | T4 : « Ticket pris en charge. » ; sinon « Ticket repris. » | fiche |
| mettreEnAttente | Mettre en attente | T6 | Technicien affecté | motifAttente (radio), message (textarea, max 1000) | « Choisissez le motif de l'attente. » ; « Le message au demandeur est obligatoire. » / « Le message au demandeur doit compter de 10 à 1 000 caractères (N actuellement). » (RG-STA-05) | « Ticket mis en attente. » | fiche |
| resoudre | Résoudre | T8 | Technicien affecté | solution (max 4000), motifDepassement (max 500, seulement si horsDelai) | « La solution est obligatoire. » / « La solution doit compter de 20 à 4 000 caractères (N actuellement). » (PG-06) ; sans intervention : au GET bloc raison « Ce ticket ne peut pas être résolu : aucune intervention n’est enregistrée. Ajoutez d’abord une intervention depuis la fiche. », au POST « Enregistrez au moins une intervention avant de résoudre le ticket. » (RG-INT-05) ; « Le motif de dépassement est obligatoire. » / « … doit compter de 10 à 500 caractères (N actuellement). » (RG-VIO-03) | « Ticket résolu. » | fiche |
| confirmer | Confirmer | T9 | Demandeur du ticket | noteSatisfaction (radio "" ou 1 à 5 ; bloc data-complementaire) | « La note est un nombre entier de 1 à 5. » (RG-CLO-03) | « Résolution confirmée : le ticket est clos. » | fiche |
| contester | Contester | T11 | Demandeur du ticket | motif (max 1000) | délai échu : « Le délai de validation est échu : la contestation n’est plus possible. » (RG-CLO-04, au GET → 403) ; « Le motif de la contestation est obligatoire. » / « … doit compter de 10 à 1 000 caractères (N actuellement). » | « Résolution contestée : le ticket est rouvert. » ; si escalade automatique (2e réouverture, RG-CLO-06) : « Résolution contestée : le ticket est rouvert. Il est escaladé au responsable. » | fiche |
| annuler | Retirer / Annuler | T14 (demandeur, Nouveau), T15 (responsable) | Demandeur ; responsable | T14 : aucun choix (motif imposé affiché) ; T15 : motifAnnulation (select) ; precision (facultatif, non borné) | T15 : « Choisissez le motif de l'annulation. » (RG-CLO-09) ; demandeur hors Nouveau : « « Retirer » : le demandeur ne retire son ticket qu'au statut Nouveau. » (→ 403) | T14 : « Ticket retiré. » ; T15 : « Ticket annulé. » | fiche |
| requalifier | Requalifier | aucune | Technicien affecté ; responsable | categorieId (select optgroup), impact, urgence (radios), motif (max 500) | « Cette catégorie n'existe pas ou n'est plus proposée. » ; « Impact inconnu. » ; « Urgence inconnue. » ; rien modifié : clé requalification « Modifiez au moins la catégorie, l’impact ou l’urgence. » ; « Le motif de la requalification est obligatoire. » / « … de 10 à 500 caractères (N actuellement). » (RG-PRI-05) ; technicien hors délai : « L’échéance de résolution est dépassée : seul le responsable requalifie ce ticket. » (→ 403 au GET) | « Ticket requalifié : priorité <prioriteLibelle>. » | fiche |
| transferer | Transférer | T13 | Technicien affecté ; responsable (seul si Nouveau) | equipeId (select), motif (max 500) | « Choisissez l'équipe cible. » ; « Choisissez une autre équipe active. » (T13) ; « Le motif du transfert est obligatoire. » / « … de 10 à 500 caractères (N actuellement). » (RG-ESC-01) ; technicien sur ticket Nouveau : « Seul le responsable transfère un ticket Nouveau. » (→ 403) | « Ticket transféré à <equipe.nom>. » | fiche, ou liste `retourFiche` si le ticket sort du périmètre (`resteVisible` faux) |
| escalader | Escalader | aucune | Technicien affecté | motif (max 500) | déjà escaladé : « Ce ticket est déjà escaladé. » (RG-ESC-04, → 403 au GET) ; « Le motif de l'escalade est obligatoire. » / « … de 10 à 500 caractères (N actuellement). » (RG-ESC-02) | « Ticket escaladé. » | fiche |
| leverEscalade | Lever l'escalade | aucune | Responsable | decision (max 500) | non escaladé : « Ce ticket n'est pas escaladé. » (RG-ESC-05, → 403 au GET) ; « La décision est obligatoire. » / « La décision doit compter de 10 à 500 caractères (N actuellement). » | « Escalade levée. » | fiche |
| cloturerOffice | Clôturer d'office | T10 | Responsable | aucun (page de confirmation) | délai non échu : « Le délai de validation n’est pas encore échu. » (RG-CLO-07, → 403 au GET) | « Ticket clôturé d’office. » | fiche |

Messages et suites

| Cas | Message (texte exact du code) | Suite |
|---|---|---|
| Succès | message de la colonne « Confirmation » (`messageSucces`, tickets-action.js) | redirect vers `/app/tickets/detail?ref=<réf>&retour=<retour>` (message en session, type confirmation, affiché une fois par gabarit.js) ; ticket sorti du périmètre : redirect vers `retour` (liste) |
| Refus de saisie (champs) | près du champ : message du domaine ; résumé titré « L’action n’a pas été enregistrée : corrigez les champs signalés. » ; lignes « <libellé du bloc> : <message> » | forward vers action.jsp avec saisie et erreurs |
| Refus sans champ (CONDITION_NON_REMPLIE, ex. RG-INT-05 au POST) | résumé titré « L’action n’a pas été enregistrée. » + message du domaine | forward vers action.jsp |
| Conflit de version (RG-TIC-08) | « Ce ticket a été modifié, rechargez la fiche. » + lien « Ouvrir la fiche » (MESSAGE_CONFLIT_FICHE, tickets-detail.js ; le domaine rend « Ce ticket a été modifié depuis son affichage. Rechargez la fiche, puis recommencez. », non affiché) | forward vers action.jsp, saisie gardée |
| Action non permise (statut, rôle, lien, condition) | aucun | GET : ACTION_NON_PERMISE → /erreur/403 ; POST : ACTION_NON_PERMISE, STATUT_INCOMPATIBLE, ROLE_NON_AUTORISE, LIEN_ABSENT → /erreur/403 |
| Code inconnu, ticket inexistant ou hors périmètre | « Cette action est introuvable. » / « Ce ticket est introuvable. » (non affichés) | /erreur/404 |
| Action complémentaire masquée (DF-41) | titre (libellé) + « Cette fonction complémentaire est masquée dans cette démonstration. » + lien « Retour à la fiche » (avec `retour` seulement s'il est dans l'adresse) | forward, rien d'autre sur la page ; permissions contrôlées avant (403 possible) |
| Panne serveur au GET | « Le service est momentanément indisponible. Réessayez dans un instant. » + bouton « Réessayer » | page affichée sans formulaire (bloc `[data-indisponible]`) |
| Panne serveur au POST | même texte, dans la zone des messages (commun/messages.html), focus dessus | formulaire et saisie gardés, rien écrit |
| Erreur inattendue (dont VERSION_ABSENTE) | — | page 500 (`allerVersErreurInterne`) |

Blocs dynamiques (C2)

| Bloc de la vue | Code de la maquette qui le remplit | Balise JSP |
|---|---|---|
| `h1[data-champ="libelle"]`, `<title>` | tickets-action.js `rendre` / `rendreMasquee` | c:out |
| `[data-masquee]` | `rendreMasquee` | c:if test vue.masquee (et c:choose avec le reste) |
| `[data-indisponible]` | `afficherIndisponible` | sans objet en JSP (panne simulée) ; message 7.4 si exception technique |
| `[data-conflit]` + `[data-lien-fiche]` | `afficherConflit` | c:if conflit ; c:out du message |
| `[data-resume-erreurs]`, template `erreur` | `afficherErreurs` | c:if not empty erreurs ; c:forEach sur erreurs ; c:out |
| `.action-rappel` (`data-champ` reference, titre, echeance ; emplacements statut, priorite, escalade, etat, jauge) | `rendreRappel` (composants pastille.js, jauge.js) | c:out ; c:if rappel.escalade ; jauge par fragment ou attributs |
| `[data-champ="consequence"]`, `[data-consequence-transfert]` | `rendre`, `preparerAffecter` (au choix du radio) | c:out ; transfert : calcul côté client, ou texte rendu par la servlet après refus |
| `[data-raison]` | `rendre` (vue.raison) | c:if not empty vue.raison |
| `form[data-formulaire="<code>"]` (13 formulaires) | `rendre` : garde le seul formulaire de vue.action, retire les autres | c:if / c:choose sur vue.action |
| `[data-champ-ref]`, `[data-champ-version]`, `[data-envoi]`, `[data-renoncer]` | `preparerFormulaire` | attributs value/href avec c:out ; bouton : c:out vue.libelle |
| `[data-transition="T14"]` / `[data-transition="T15"]`, `[data-champ="motifRetrait"]` | `preparerFormulaire` (retire le bloc sans objet) | c:if vue.transition |
| `[data-bloc-depassement]` | `preparerFormulaire` (vue.horsDelai) | c:if vue.horsDelai |
| `[data-options-radio="motifsAttente"]`, template `radio` | `remplirRadios` | c:forEach choix.motifsAttente |
| `select[data-options="motifsAnnulation"]`, `select[data-options="equipes"]` | `remplirSelect` | c:forEach + selected selon saisie |
| `[data-techniciens]`, template `technicien` | `preparerAffecter` | c:forEach choix.techniciens ; classe `technicien-autre-equipe` si !memeEquipe |
| `select[data-categories]` (optgroup), `[data-reponses="impact"|"urgence"]`, template `reponse` | `preparerRequalifier` | c:forEach groupes / categories ; c:forEach reponses ; checked = actuel |
| `[data-apercu]` (apercu-priorite, apercuPriseEnCharge, apercuResolution) | `preparerRequalifier` + `apercuRequalification` | valeur initiale par c:out ; mise à jour en JS (DF-31) |
| `[data-complementaire]` (note de confirmer, formulaires C, conséquence) | gabarit.js `appliquerComplementaires` | c:if sur le réglage |

Remarques
- Le champ caché s'appelle `versionAttendue` (pas `version`) ; le domaine vérifie la version avant les permissions (cycle-de-vie.js `appliquerAction`).
- `agir` ne refait pas le contrôle DF-41 : un POST d'une action complémentaire réglage décoché est exécuté (non présent dans la maquette côté service).
- `sAttribuer` et `prendreEnCharge` partent aussi en POST direct depuis la fiche (`ACTIONS_SANS_CHAMP`, DF-32 B8).

### PG-07 — Supervision

| Rubrique | Contenu |
|---|---|
| Adresse | `/app/supervision[?equipe=<id>][&file=<clé>][#<ancre>]` ; paramètres lus : `equipe`, `file` (`lireFiltres`) ; l'ancre est rejointe côté client (`rejoindreAncre`) |
| Servlet et méthodes | SupervisionServlet (7.3, routes.mjs ligne 33) ; GET : files et charge (`tableauSupervision`) ; POST : sans objet. Accès responsable seulement (AuthentificationFilter ; maquette : garde.js ligne 27) |
| Vue cible | /WEB-INF/vues/supervision.jsp |
| Maquette | contrôleur pages/supervision.js ; service maquette/services/supervision.js `tableauSupervision(utilisateur, { equipe, file })` (Q06 à Q11, Q17 en un appel) ; `surveillerChangements` (actualisation) ; sélection Q11 `chargesTechniciens` (maquette/services/selections.js) ; liens par `adresseFiche` (pages/tickets-liste.js) et `adresseAction` (pages/tickets-detail.js). Refonte R9 (référence « Supervision ») : en-tête `div.entete-page` (titre, « Chiffres calculés le… » en sous-titre, filtre d'équipe) ; synthèse en cartes `a.indicateur.carte-indicateur[data-synthese]` à icône (décorative, écrite dans la JSP), mêmes nombres et mêmes liens (DF-53) ; chaque file et chaque bloc dans une carte (`section.file`, `section.supervision-bloc`), titre et lien « Voir les n tickets » dans sa tête. Aucune donnée nouvelle. Refonte R10 : gabarit commun des six files (disposition fixe, mêmes largeurs de colonnes, l'échéance prend la place de la colonne Action absente ; à partir de 68,5 rem de contenu, en cartes en deçà) ; équipe, technicien, pastilles et temps insécables ; CSS seul. Refonte 9 écrans (référence « Supervision ») : synthèse en deux rangées de trois cartes (quatre colonnes si les files complémentaires sont masquées) ; sous la synthèse, `div.supervision-graphiques` : « Performance SLA » (courbe de `vue.graphiques.respect`, `graphiquesSupervision`, trous pour les jours sans résolution, D-05), « Tickets par équipe » (anneau de `vue.graphiques.parEquipe`, `partsEquipes`, nuances de bleu) et « Alertes » (`[data-alerte]`, `texteAlerte` sur le nombre des files Dépassés, À risque, En retard de prise en charge ; lien vers l'ancre de la file, aucun lien à zéro) ; en JSP, `<c:forEach>` et `<c:if>` sur l'objet de vue. Aucune tendance (D-03). |

Objets de vue (attributs de requête)

| Attribut | Champ | Contenu et format préparé côté Java |
|---|---|---|
| vue.filtre | equipe, equipeNom, message | id de l'équipe appliquée ou null ; nom ; message si équipe inconnue, sinon null |
| vue.equipes | [{ id, nom }] | toutes les équipes, triées par nom (options du filtre) |
| vue.fileEntiere | texte ou null | clé de la file affichée en entier (`retard-prise-en-charge` ou `validations-echues` seulement, `FILES_ENTIERES`) |
| vue.compteurs (Q10) | lignes [{ statut, libelle, cellules [{ priorite, nombre, adresse }], total, adresse }], totaux [{ priorite, libelle, nombre, adresse }], total, adresseTotal | statuts actifs × priorités (CRITIQUE, HAUTE, MOYENNE, BASSE), même à zéro ; adresse = `adresseDeListe({ vue: 'tous', statuts, priorites, equipe })`, null si nombre 0 |
| vue.files | [{ cle, ancre, titre, complementaire, nombre, entiere, lignes, lien }] | six files dans l'ordre : escalades, retard-prise-en-charge, a-risque, depasses, non-affectes, validations-echues ; au plus 20 lignes (`LIGNES_PAR_FILE`) sauf file entière |
| vue.files[].lignes | reference, titre, priorite, prioriteLibelle, statut, statutLibelle, equipe { id, nom }, technicien (nom complet ou null), escalade, action (`affecter`, `cloturerOffice` ou null) | action renseignée seulement si le domaine la permet (`evaluerActions`) |
| vue.files[].lignes[].engagement | libelle (« Prise en charge », « Résolution », « Limite de validation »), echeanceTexte (jj/mm/aaaa hh:mm), etat, etatLibelle, tempsTexte, jauge { consomme, seuil, segmentsSuspendus } | engagement selon la file (`engagementDeLigne`) |
| vue.files[].lien | { texte, adresse } ou null | files avec liste : « Voir le ticket » / « Voir les N tickets » vers `/app/tickets?vue=tous&…` (escalade=…, etatSla=A_RISQUE / DEPASSE, statut=NOUVEAU, equipe) dès 1 ticket ; files entières : « Afficher les N tickets » vers `/app/supervision?equipe=…&file=<clé>#<clé>` si plus de 20 |
| vue.charge (Q11) | [{ technicien { nomComplet… }, equipe { id, nom }, affectes, enCours, enAttente, rouverts, total, aRisque, depasses }] | techniciens actifs (de l'équipe filtrée), par équipe puis nom |
| vue.politiques | [{ priorite, libelle, delaiPriseEnChargeMin, delaiResolutionMin, seuilAlertePct, priseEnChargeTexte, resolutionTexte, seuilTexte }] | textes « 30 min » ou « 4 h (240 min) », seuil « 80 % » |
| vue.graphiques (refonte 9 écrans, fonction C) | respect { jours [{ jour, libelle jj/mm, resolus, respectes, taux }], du, au, resolus }, parEquipe [{ equipeId, nom, nombre }], actifs | `graphiquesSupervision` sur le périmètre filtré : taux de respect de la résolution par jour des 7 derniers jours (taux null pour un jour sans résolution : trou de la courbe, D-05), tickets actifs par équipe, total des actifs. Les « Alertes » reprennent `vue.files[].nombre` (Dépassés, À risque, En retard de prise en charge) |
| vue.calculeLe, calculeLeTexte | instant ISO ; jj/mm/aaaa hh:mm | ligne « Chiffres calculés le … » |

Paramètres de formulaire

| Paramètre | Méthode | Contrôles (règle RG/PG, message exact) |
|---|---|---|
| equipe | GET (select `name="equipe"`, option « Toutes les équipes » = vide) | équipe existante (PG-07) ; inconnue : filtre non appliqué, « Équipe inconnue : toutes les équipes sont affichées. » (DF-34 B7) |
| file | GET (liens « Afficher les N tickets ») | valeur hors `FILES_ENTIERES` ignorée, sans message |

Messages et suites

| Cas | Message (texte exact du code) | Suite |
|---|---|---|
| Affichage normal | « Chiffres calculés le <jj/mm/aaaa hh:mm>. » | forward vers supervision.jsp |
| Équipe inconnue | « Équipe inconnue : toutes les équipes sont affichées. » (role status) | forward, toutes les équipes |
| File vide | « Aucun ticket. » (template `ligne-vide`) | forward |
| Rôle autre que responsable | (service : « La supervision est réservée au responsable. », non affiché) | /erreur/403 (filtre) |
| Panne au premier chargement | « Le service est momentanément indisponible. Réessayez dans un instant. » + « Réessayer » | page affichée sans le corps |
| Panne à une actualisation | « Mise à jour impossible ; chiffres calculés le <heure>. » | l'affichage précédent reste |
| Bouton Affecter / Clôturer d'office | libellés « Affecter », « Clôturer d’office » + texte masqué « le ticket <réf> » | lien GET vers PG-06 : `/app/tickets/action?ref=<réf>&action=affecter|cloturerOffice&retour=/app/supervision?<requête>#<ancre>` |
| Lien ticket | — | `/app/tickets/detail?ref=<réf>&retour=/app/supervision?<requête>#<ancre>` (`retourDepuisFile`) |

Blocs dynamiques (C2)

| Bloc de la vue | Code de la maquette qui le remplit | Balise JSP |
|---|---|---|
| `select[data-equipes]` | supervision.js `rendreFiltre` | c:forEach vue.equipes ; selected si = vue.filtre.equipe |
| `[data-equipe-inconnue]` / `[data-champ="equipeInconnue"]` | `rendreFiltre` | c:if not empty vue.filtre.message ; c:out |
| `[data-calcul]` | `afficher` (`texteCalcul`) | c:out vue.calculeLeTexte |
| `[data-indisponible]` | `afficherIndisponible` | sans objet en JSP (panne simulée) |
| `table[data-compteurs]` tbody `[data-lignes]`, tfoot `[data-totaux]`, template `ligne-compteurs` (`data-cellule="<PRIORITE>|total"`) | `rendreCompteurs`, `nombreOuLien` | c:forEach lignes / cellules ; c:choose : lien si adresse, sinon nombre |
| `section[data-file="<clé>"]` (id = ancre) : `[data-nombre]` « (N) », `[data-lien]`, `[data-lignes]` | `rendreFile` | c:forEach vue.files (ou une section par clé) ; c:if file.lien ; c:choose lignes vides |
| template `ligne-file` (lien, reference, titre, escalade, priorite, statut, equipe, technicien « Non affecté » si null, jauge, etat, echeance « <libellé> : <échéance> ») | `ligneDeFile` | c:forEach file.lignes ; c:out ; c:if ligne.escalade |
| template `action` (`a[data-champ="action"]`) | `ligneDeFile` (colonne présente si un `th` « Action » existe : retard, non-affectes, validations-echues) | c:if ligne.action ; c:out du libellé |
| `table[data-charge]`, template `ligne-charge` (`data-positif` si aRisque/depasses > 0) | `rendreCharge` | c:forEach vue.charge ; c:if pour data-positif |
| `table[data-politiques]`, template `ligne-politique` | `rendrePolitiques` | c:forEach vue.politiques ; c:out |
| `[data-complementaire]` sur les files escalades et validations-echues | gabarit.js (réglage « complementaires ») | c:if sur le réglage |
| `section.supervision-synthese` (DF-53, refonte R4) : `a[data-synthese="<clé>"] [data-valeur]`, une par file dans l'ordre de la page, `data-complementaire` sur escalades et validations-echues ; `data-positif` si nombre > 0 (couleur du temps sur À risque et Dépassés) | supervision.js `rendreSynthese`, `adresseSynthese` | c:forEach vue.files ; c:out file.nombre ; c:choose : href = `/app/supervision[?equipe=<id>]#escalades` pour escalades (même destination que le compteur de l'accueil, réponse R4), sinon file.lien.adresse (liste filtrée), ou adresse de la file entière `/app/supervision?[equipe=<id>&]file=<clé>#<ancre>` pour retard-prise-en-charge et validations-echues (DF-34) ; nombre nul sans href |
| template `ligne-vide` (`tr.etat-vide-ligne`, refonte R4) | `rendreFile` | même texte « Aucun ticket. » ; le visuel est posé par la CSS (etats.css) |

Remarques
- Actualisation toutes les 30 s, au retour sur l'onglet et sur signal de changement (`PERIODE_RAFRAICHISSEMENT_MS`, `surveillerChangements`) : rien d'équivalent prévu en JSP dans la maquette.
- Dans la vue, la file des escaladés précède le tableau des compteurs, puis viennent les cinq autres files ; le service rend les six files dans l'ordre de `FILES`.
- File complémentaire ouverte par `?file=validations-echues` réglage décoché (DF-41) : le service rend `{ masquee: true, file: { cle, titre }, adresseRetour }` ; la page montre le titre de la file, la phrase « Cette fonction complémentaire est masquée dans cette démonstration. » et « Retour à la supervision » (bloc `[data-masquee]`), rien d'autre. Dans la JSP : c:if sur `vue.masquee`, la servlet ayant contrôlé le rôle avant.

### PG-08 — Rapports SLA

| Rubrique | Contenu |
|---|---|
| Adresse | `/app/rapports?du=AAAA-MM-JJ&au=AAAA-MM-JJ` (formulaire GET `data-periode`). Paramètre absent : défaut 8.5 (trente jours avant aujourd'hui → aujourd'hui, fuseau Africa/Tunis, `reporting.js:periodeParDefaut`) ; présent mais vide ou mal formé : « Date invalide. » |
| Servlet et méthodes | RapportServlet (7.3, complémentaire, responsable seulement) ; GET : contrôle de la période, puis lecture de l'application B en HTTP (délai 3 s, `DELAI_REPORTING_MS = 3000`) ; POST : sans objet |
| Vue cible | /WEB-INF/vues/rapports.jsp |
| Maquette | contrôleur `pages/rapports.js` (`demarrer`, `lireFiltres`, `textePeriode`, `barresTaux` ; refonte R9 : `liensPeriodes`, `ICONES_COMPTEURS`) ; client `maquette/services/rapports.js` : `periodeDemandee`, `periodesRapides` (refonte R9), `lireRapports`, `surveillerChangements` ; application B simulée `maquette/services/reporting.js` : `synthese(du, au)`, `slaParPriorite(du, au)`, `chargeTechniciens()`, `ticketsARisque()`, `volumesParCategorie(du, au)` (appelés en parallèle, un appel par bloc) ; `controlerPeriode`. Refonte 9 écrans (D-09) : quatre onglets (`[data-onglets]`, composants/onglets.js ; `ongletRapports` lit `#sla`, `#tickets`, `#equipes`) : Vue d'ensemble (synthèse, anneau du respect, anneau « Répartition par priorité » des tickets résolus, `partsRepartition` sur `slaParPriorite`), SLA (respect par priorité), Tickets (à risque et dépassés, volumes par catégorie), Équipes (charge par technicien) ; rien retiré ; la période vaut pour tous ; en JSP, panneaux tous rendus côté serveur. « Tickets par mois » exclu (C-09 : aucune série dans le contrat 8.5). |

Endpoints du 8.5 lus par la page (fichier `maquette/services/rapports.js:lireRapports`)

| Endpoint 8.5 | Fonction simulée | Paramètres envoyés | Bloc de la vue |
|---|---|---|---|
| GET /indicateurs/synthese | `synthese(du, au)` | du, au | Synthèse |
| GET /indicateurs/sla-par-priorite | `slaParPriorite(du, au)` | du, au | Respect de la résolution par priorité |
| GET /indicateurs/charge-techniciens | `chargeTechniciens()` | aucun (equipeId non envoyé) | Charge par technicien |
| GET /tickets/a-risque | `ticketsARisque()` | aucun (equipeId non envoyé) | Tickets à risque et dépassés |
| GET /indicateurs/volumes-par-categorie (C) | `volumesParCategorie(du, au)` | du, au | Volumes par catégorie (bloc `data-complementaire`) |
| GET /sante | `sante()` existe dans reporting.js | — | non lu par la page |

Objets de vue (attributs de requête)

| Attribut | Champ | Contenu et format préparé côté Java |
|---|---|---|
| periode | du, au | AAAA-MM-JJ, valeurs réécrites dans les champs `du`, `au` (`remplirPeriode`) |
| periode | periodeTexte | « du 08/11/2026 au 08/12/2026 » (`pages/rapports.js:textePeriode`) — calcul fait dans la page, à déplacer côté Java |
| erreursPeriode | du, au | messages près des champs (voir Paramètres) |
| synthese.compteurs[] | cle, libelle, nombre | JSON synthese → six entrées : ticketsCrees « Créés », ticketsResolus « Résolus », ticketsClos « Clos », ticketsAnnules « Annulés », ticketsRouverts « Rouverts », stockOuvert « Stock ouvert » ; nombre entier (`vueSynthese`) |
| synthese.mesures[] | cle, libelle, valeur, texte | tauxRespectPriseEnCharge « Respect de la prise en charge », tauxRespectResolution « Respect de la résolution » : texte « 82,9 % » (une décimale, espace insécable, `texteTaux`) ; delaiMoyenPriseEnChargeMin « Délai moyen de prise en charge », delaiMoyenResolutionMin « Délai moyen de résolution » : texte « 10 h 12 » / « 47 min » (`texteDelai` → `formaterDuree`) ; null → « — » (`SANS_VALEUR`). Le champ JSON `periode` de la synthèse n'est pas affiché |
| priorites[] | priorite, libelle, delaiCibleTexte, ticketsResolus, resolusDansDelai, resolusHorsDelai, tauxRespectResolution, tauxTexte, delaiMoyenTexte | JSON sla-par-priorite, une ligne par priorité CRITIQUE→BASSE ; libelle = libellé de Priorite (« Critique »…) ; delaiCibleResolutionMin → delaiCibleTexte (durée) ; tauxRespectResolution → tauxTexte (« 75,0 % » ou « — ») ; delaiMoyenResolutionMin → delaiMoyenTexte (durée ou « — ») (`vuePriorites`) ; graphique : largeur 0-100 = taux, 0 si null (`barresTaux`) |
| charge[] | technicienId, technicien, equipe, affectes, enCours, enAttente, rouverts, chargeTotale, aRisque, depasses | JSON charge-techniciens repris tel quel (aucune mise en forme, entiers) ; graphique sur chargeTotale |
| aRisque[] | reference, titre, priorite, prioriteLibelle, statut, statutLibelle, equipe, technicienTexte, etatResolution, etatLibelle, tempsTexte, echeanceTexte, escalade | JSON tickets/a-risque, ordre de B (minutes restantes croissantes) ; technicien null → « Non affecté » ; echeanceResolution (ISO UTC) → echeanceTexte jj/mm/aaaa hh:mm heure de Tunis (`formaterDateHeure`), affiché « Résolution : <echeanceTexte> » ; minutesRestantes → tempsTexte « 3 h 20 restantes » / « retard de 1 h 05 » (`libelleTempsRestant`) ; escalade booléen → marque d'escalade (`vueARisque`) |
| nombreARisque | — | « (n) », n = taille de aRisque (calculé dans la page) |
| lienFiche (par ligne) | — | `adresseFiche(reference, retour)` avec retour = `/app/rapports` + requête (`retourDepuisRapports`, DF-32 B9) |
| volumes[] | categorie, type, typeLibelle, tickets, part, partTexte | JSON volumes-par-categorie ; type → typeLibelle (« Incident », « Demande ») ; part → partTexte « 28,6 % » (`vueVolumes`) |
| calculeLeTexte | — | instant de A après les appels, jj/mm/aaaa hh:mm, affiché « Calculé le <calculeLeTexte> » |
| masquee | — | vrai si réglage « complementaires » décoché : aucun appel à B (DF-41) |
| indisponible | — | message d'indisponibilité (voir Messages) |

Paramètres de formulaire

| Paramètre | Méthode | Contrôles (règle RG/PG, message exact) |
|---|---|---|
| du | GET | date valide AAAA-MM-JJ, sinon « Date invalide. » ; du > au : sur du « La date de début doit précéder la date de fin. » (PG-08, 8.5 ; `reporting.js:MESSAGES_PERIODE`) |
| au | GET | date valide, sinon « Date invalide. » ; période > 366 jours : sur au « La période compte 366 jours au plus. » |

Messages et suites

| Cas | Message (texte exact du code) | Suite |
|---|---|---|
| Période refusée | messages près des champs ci-dessus ; erreur interne `{ code: 'PERIODE_INVALIDE', message: 'Période invalide.' }` (message global non affiché) | forward vers rapports.jsp, sans appel à B, aucun bloc de rapport affiché, focus sur le champ fautif |
| B sans réponse en 3 s, ou B arrêtée (503) | « Service de reporting indisponible » (`MESSAGE_REPORTING_INDISPONIBLE`), bouton « Réessayer » | forward vers rapports.jsp, période gardée dans le formulaire |
| Panne de A (simulée) | « Le service est momentanément indisponible. Réessayez dans un instant. » (`pages/rapports.js:MESSAGE_SERVEUR_INDISPONIBLE`) | forward, même encart |
| Rôle non responsable | « Les rapports SLA sont réservés au responsable. » (ACCES_REFUSE, 2.4 ; non affiché) | /erreur/403 (filtre) |
| Réglage C décoché | « Cette fonction complémentaire est masquée dans cette démonstration. » + lien « Retour à l'accueil » (/app/accueil) | forward |
| Succès | « Calculé le … » | forward |

Blocs dynamiques (C2)

| Bloc de la vue | Code de la maquette | Balise JSP |
|---|---|---|
| `[data-masquee]` / `[data-contenu][data-complementaire]` | rapports.js:afficherMasquee | c:choose |
| `[data-periode] [name=du\|au]` (value), `[data-erreur-champ="du\|au"]` | rapports.js:remplirPeriode, afficherErreursPeriode | c:out (value), c:if |
| `[data-indisponible]`, `[data-indisponible-message]` | rapports.js:afficherIndisponible, etat | c:if + c:out |
| `[data-attente]` « Lecture des indicateurs… » | rapports.js:etat | sans objet en JSP (rendu serveur synchrone) |
| `[data-corps]` | rapports.js:etat | c:if (rapports présents) |
| `[data-champ="periodeTexte"]` | rapports.js:rendreSynthese | c:out |
| `[data-compteurs]` + template `compteur` (refonte R9 : carte d'indicateur, icône `use[data-champ="icone"]` choisie par `rapports.js:ICONES_COMPTEURS` selon la clé) | rapports.js:rendreSynthese | c:forEach + c:out ; icône par c:choose sur la clé |
| `[data-periodes-rapides]` + template `periode-rapide` (refonte R9 : 7 j, 30 j, 90 j ; `aria-current` sur la période affichée) | rapports.js:rendrePeriodesRapides, liensPeriodes ; service `periodesRapides` (domaine/sla.js:periodeGlissante) | c:forEach + c:url (du, au) ; c:if pour aria-current |
| `[data-graphique="respect"]` (refonte R9 : anneau dans le délai / hors délai, centre = `tauxRespectResolution` de la synthèse du reporting) | rapports.js:rendreRespect ; service `vueRespect` ; composants/graphique-anneau.js | SVG écrit dans la JSP (arcs calculés côté Java par la même formule que arcsAnneau) ; légende c:out |
| `[data-mesures]` + template `mesure` | rapports.js:rendreSynthese | c:forEach + c:out |
| `table[data-priorites] [data-lignes]` + template `ligne-priorite`, ligne vide « Aucune priorité. » | rapports.js:rendrePriorites, remplirCorps | c:forEach, c:if (vide), c:out |
| `[data-graphique="priorites"]` | rapports.js:rendrePriorites (composants/graphique-barres.js) | c:forEach (largeur en style, texte c:out) |
| `figure.rapports-graphique[data-graphique-cadre]` (refonte R4) : `figcaption.rapports-legende` (unité), axe `p.rapports-axe` (0 %, 50 %, 100 % pour les taux ; pour la charge et les volumes, `p[data-axe]` gradué, refonte R5 : borne au palier lisible supérieur 5, 10, 20, 50, 100…, graduations régulières `span.rapports-graduation`, barres dessinées sur cette borne) | rapports.js:placerGraphique, graphiqueGradue ; graphique-barres.js:axeGradue | légende et axe écrits dans la JSP ; borne et graduations calculées par la vue (fonction utilitaire ou objet de vue), c:forEach des graduations ; la figure des volumes est masquée si vide |
| `table[data-charge]` + template `ligne-charge`, vide « Aucun technicien actif. » ; `[data-graphique="charge"]` | rapports.js:rendreCharge | c:forEach, c:if, c:out |
| `[data-champ="nombreARisque"]`, `table[data-a-risque]` + template `ligne-risque`, vide « Aucun ticket. » | rapports.js:rendreARisque | c:forEach, c:if (escalade, vide), c:out ; pastilles priorité/statut/SLA |
| `table[data-volumes]` + template `ligne-volume`, vide « Aucun ticket créé sur la période. » (`tr.etat-vide-ligne`, visuel posé par la CSS) ; `[data-graphique-cadre="volumes"]` masqué si vide | rapports.js:rendreVolumes | c:forEach, c:if, c:out |
| `[data-calcul]` | rapports.js:demarrer | c:out |

Remarques
- `periodeTexte`, `nombreARisque` et les barres sont calculés dans la page (rapports.js) : à préparer dans l'objet de vue Java. Le client garde aussi `brut` (réponses JSON) non affiché.
- Le délai de 3 s couvre l'ensemble des cinq appels (`avecDelai` autour de `lireRapports`), pas chaque appel.
- Le bouton « Réessayer » relance le calcul en JavaScript ; en JSP ce sera un lien GET vers la même adresse (non présent dans la maquette).

### PG-09 — Utilisateurs

| Rubrique | Contenu |
|---|---|
| Adresse | `/app/admin/utilisateurs` (liste, filtres GET `role`, `etat`=actif\|inactif, `page`) ; `?action=nouveau` ; `?id=<id>&action=modifier` ; `?id=<id>&action=desactiver` ; `?id=<id>&action=activer` ; `?id=<id>&action=mot-de-passe` (C). Action inconnue → liste ; id inconnu → /erreur/404 ; desactiver sur compte inactif ou activer sur compte actif → redirection vers la liste |
| Servlet et méthodes | AdminUtilisateurServlet (7.3) ; GET : liste, formulaire, confirmation ou réinitialisation selon `action` ; POST : crée, modifie, désactive, active, réinitialise le mot de passe |
| Vue cible | /WEB-INF/vues/admin/utilisateurs.jsp |
| Maquette | contrôleur `pages/admin-utilisateurs.js` + commun `pages/administration.js` (`lireParametres`, `adresseAdmin`, `brancherEnvoi`, `afficherErreurs`, `afficherRefus`) ; service `maquette/services/referentiels.js` : `listerUtilisateurs`, `formulaireCompte`, `creerCompte`, `modifierCompte`, `desactiverCompte`, `activerCompte`, `reinitialiserMotDePasse` Refonte R5 (présentation seulement, mêmes champs, textes et crochets) : liste dans `div.admin-panneau` (filtres, tableau, pagination), résumé sous le titre ; cadre `div.tableau-cadre[data-entete-collant]` ; colonnes secondaires `admin-col-adresse`, `admin-col-equipe`, `admin-col-connexion` retirées selon la largeur (CSS seul) ; formulaires `form.admin-formulaire-panneau` (champs `admin-demi` côte à côte), confirmation `form.admin-formulaire-confirmation` ; « Désactiver » en `bouton-danger` (classe posée par le contrôleur selon l'action) ; pastille d'état `pastille-etat-inactif` pour un compte inactif ; ligne vide `tr.etat-vide-ligne` (visuel réduit). Même découpe pour PG-10 à PG-12. Refonte R6 : la colonne des actions n'est jamais retirée ; ce que les colonnes retirées montrent reste lisible dans le formulaire de modification (« Dernière connexion : … » `p[data-bloc-modification]`, futur `c:if` sur l'action, et « Modifiée le … » dans celui des politiques SLA) ; champs par paires (`admin-demi`) à partir de 768 px seulement ; adresse électronique écrite par `administration.js:texteAdresse` (segments de `noyau/format.js:segmentsAdresseElectronique` séparés par `<wbr>`, coupure seulement après « @ » ou un point ; dans la JSP, un `<c:out>` par segment). Refonte R9 (pages PG-09 à PG-12, alignées sur la liste des tickets) : « Modifier » en lien d'action `a.admin-modifier[data-modifier]` (lien direct gardé : trois clics, SD-2), bouton « … » `button.menu-points` comme la liste ; état en pastille neutre (`creerPastilleEtat`, fond gris, point plein ou creux, DF-05) ; bouton « Créer » aligné sur le bas du résumé ; hauteurs de boutons et de champs communes (44 px sur écran tactile seulement). Mêmes actions, mêmes libellés, mêmes adresses. |

Objets de vue (attributs de requête)

| Attribut | Champ | Contenu et format préparé côté Java |
|---|---|---|
| liste (listerUtilisateurs) | lignes[], page, pages, total, parPage (20), filtres {role, etat}, roles [{code, libelle}] | lignes triées par rôle (ordre DEMANDEUR→ADMINISTRATEUR) puis nom, prénom ; filtre inconnu ignoré ; page bornée à [1, pages] |
| ligne (vueCompte) | id, nom, prenom, nomComplet (« Prénom Nom »), email, role, roleLibelle, equipe {id, nom} ou null, service, telephone, actif, dateCreationTexte, derniereConnexionTexte | dates jj/mm/aaaa hh:mm (Tunis) ou null ; affichage : équipe absente « — », dernière connexion absente « Jamais », état « Actif »/« Inactif » ; aucun mot de passe |
| resume | — | « n comptes » / « 1 compte » (calculé dans la page) |
| formulaire (formulaireCompte) | compte (vueCompte + ticketsActifs, dernierAdministrateur, refusDesactivation {code, regle, message, blocages[]} ou null) ou null en création ; roles[] ; roleAvecEquipe = 'TECHNICIEN' ; equipes [{id, nom}] actives (+ « <nom> (inactive) » si l'équipe actuelle du compte est inactive) ; reinitialisationMasquee | — |
| titre | — | « Nouveau compte », « Modifier le compte de <nomComplet> », « Désactiver le compte », « Activer le compte », « Réinitialiser le mot de passe » |
| confirmation | nomComplet, email, role | role affiché « <roleLibelle>, <équipe> » si équipe, sinon roleLibelle |
| saisie, erreurs | par champ | saisie réaffichée après refus ; mot de passe jamais réaffiché |

Paramètres de formulaire

| Paramètre | Méthode | Contrôles (règle RG/PG, message exact) |
|---|---|---|
| nom | POST (nouveau, modifier) | 1 à 60 caractères après trim : « Le nom compte de 1 à 60 caractères. » |
| prenom | POST | « Le prénom compte de 1 à 60 caractères. » |
| email | POST | 3 à 120 caractères et forme a@b.c : « Saisissez une adresse électronique valide, de 120 caractères au plus. » ; déjà prise (sans casse, RG-REF-01) : « Cette adresse est déjà utilisée. » ; enregistrée en minuscules |
| role | POST | code de Role : « Choisissez un rôle. » ; modification d'un technicien avec tickets actifs vers un autre rôle (RG-AFF-07) : « Ce technicien a N ticket(s) actif(s) : réaffectez-les avant de changer son rôle. » ; dernier administrateur actif qui change de rôle (RG-REF-08) : « Il doit rester au moins un administrateur actif. » |
| equipeId | POST (bloc visible si role = TECHNICIEN) | technicien sans équipe : « Choisissez l’équipe du technicien. » ; équipe inexistante ou inactive (sauf son équipe actuelle) : « Choisissez une équipe active. » ; autre rôle avec équipe : « Seul un technicien appartient à une équipe. » (RG-REF-03) ; technicien chargé qui change d'équipe : « Ce technicien a N ticket(s) actif(s) : réaffectez-les avant de changer son équipe. » |
| service | POST | 80 max : « Le service compte 80 caractères au plus. » |
| telephone | POST | 20 max : « Le téléphone compte 20 caractères au plus. » |
| motDePasse | POST (nouveau ; mot-de-passe) | RG-REF-02 : « Le mot de passe compte au moins 8 caractères, dont une lettre et un chiffre. » (`domaine/validation.js:validerMotDePasse`) |
| confirmation | POST (mot-de-passe) | différente du mot de passe : « La confirmation ne correspond pas au mot de passe. » |
| id, action | POST | non présents dans le formulaire de la maquette (formulaires `action="/app/admin/utilisateurs"` sans champ caché ; id et action pris dans l'adresse courante par le contrôleur JS) |

Messages et suites

| Cas | Message (texte exact du code) | Suite |
|---|---|---|
| Création réussie | « Compte créé. » | redirect /app/admin/utilisateurs (message en session, affiché une fois) |
| Modification réussie | « Compte modifié. » | redirect /app/admin/utilisateurs |
| Désactivation réussie | « Compte désactivé. » | redirect /app/admin/utilisateurs |
| Activation réussie | « Compte activé. » | redirect /app/admin/utilisateurs |
| Réinitialisation réussie | « Mot de passe réinitialisé. » | redirect /app/admin/utilisateurs |
| VALIDATION (champs) | résumé « L’enregistrement a échoué : corrigez les champs signalés. » (`TITRE_RESUME`) + « <Libellé> : <message> » par champ, message près du champ ; message du service « Le formulaire contient des erreurs : corrigez les champs signalés. » non affiché | forward vers le formulaire, saisie gardée |
| DOUBLON (adresse seule fautive) | « Cette adresse est déjà utilisée. » sur email, même résumé | forward, saisie gardée |
| CONDITION_NON_REMPLIE, désactivation d'un technicien chargé (RG-AFF-07) | « Ce technicien a N ticket actif : réaffectez-les avant de le désactiver. » (« N tickets actifs » au pluriel) | connu dès le GET : encart `data-refus`, bouton « Désactiver » retiré, « Renoncer » devient « Retour à la liste » ; si refusé au POST : forward avec encart |
| CONDITION_NON_REMPLIE, dernier administrateur (RG-REF-08) | « Il doit rester au moins un administrateur actif. » + ligne « Créez ou activez d’abord un autre compte administrateur. » | idem |
| CONDITION_NON_REMPLIE, activation d'un technicien d'équipe inactive (RG-REF-03) | « L’équipe de ce technicien est inactive : modifiez d’abord son équipe. » | forward vers la confirmation avec encart (refus au POST seulement) |
| Confirmation désactiver (texte) | « Ce compte ne pourra plus se connecter ni être affecté à un ticket. » / « Ses tickets, ses échanges et son historique sont conservés ; il pourra être réactivé. » ; bouton « Désactiver » | — |
| Confirmation activer (texte) | « Ce compte pourra de nouveau se connecter avec son mot de passe actuel. » ; bouton « Activer » | — |
| Id inconnu | « Ce compte est introuvable. » (INTROUVABLE, non affiché) | /erreur/404 |
| Non administrateur | « Cette page n’est pas accessible à votre rôle. » (non affiché) | /erreur/403 |
| Panne simulée | « Le service est momentanément indisponible. Réessayez dans un instant. » | GET : encart + « Réessayer » ; POST : message d'erreur dans la zone de messages, saisie gardée |
| Réinitialisation, réglage C décoché | « Cette fonction complémentaire est masquée dans cette démonstration. » + « Retour à la liste des comptes » | forward |

Blocs dynamiques (C2)

| Bloc de la vue | Code de la maquette | Balise JSP |
|---|---|---|
| `[data-vue-action="liste\|formulaire\|confirmation\|mot-de-passe"]` | administration.js:montrerVue | c:choose sur action |
| `[data-titre]` | administration.js:definirTitre | c:out |
| `[data-masquee]`, `[data-lien-masquee]` | administration.js:afficherMasquee | c:if |
| `[data-indisponible]` | administration.js:afficherIndisponible | c:if |
| `[data-filtre-role]` options, `[data-filtre-etat]`, `[data-effacer]` | admin-utilisateurs.js:afficherListe, remplirSelect | c:forEach + c:if (selected), c:if |
| `[data-resume]` | afficherListe | c:out |
| `[data-lignes]` + template `ligne`, `ligne-vide` « Aucun compte ne correspond à ces filtres. » | admin-utilisateurs.js:ligneCompte | c:forEach, c:if, c:out |
| template `actions` + `menu-element` (Modifier ; Désactiver ou Activer ; « Réinitialiser le mot de passe » data-complementaire) | administration.js:creerActionsLigne | c:choose (actif), c:if (complémentaires) |
| `[data-pagination]` (si pages > 1, liens adresseAdmin avec role, etat, page) | composants/pagination.js:creerPagination | c:if + c:forEach |
| `[data-choix-roles]`, `[data-choix-equipes]`, `[data-bloc-equipe]`, `[data-bloc-creation]` | admin-utilisateurs.js:afficherFormulaire | c:forEach (options), c:if (action=nouveau ; rôle technicien) |
| `[data-resume-erreurs]` + template `erreur`, `[data-erreur-champ]` | administration.js:afficherErreurs | c:if + c:forEach, c:out |
| `[data-refus]`, `[data-refus-liste]` | administration.js:afficherRefus | c:if + c:forEach |
| `[data-consequence="desactiver\|activer"]`, `[data-envoi]`, `[data-renoncer]` | admin-utilisateurs.js:afficherConfirmation | c:choose |

Remarques
- DOUBLON et VALIDATION portent tous deux `champs` : la page les affiche de la même façon (`brancherEnvoi` teste `erreur.champs` avant le code).
- RG-AFF-07 en modification est un message de champ (VALIDATION sur role ou equipeId), pas un CONDITION_NON_REMPLIE.
- Le formulaire POST n'a pas de champs cachés `id` / `action` : la servlet devra les recevoir (champ caché ou paramètre d'adresse) — non présent dans la maquette.

### PG-10 — Équipes

| Rubrique | Contenu |
|---|---|
| Adresse | `/app/admin/equipes` (filtre GET `etat`=actif\|inactif) ; `?action=nouveau` ; `?id=<id>&action=modifier` ; `?id=<id>&action=desactiver`. Pas d'action activer (« aucune réactivation n'est prévue ») ; autre action → liste ; id inconnu → /erreur/404 ; desactiver une équipe inactive → redirection liste |
| Servlet et méthodes | AdminReferentielServlet (7.3) ; GET : liste, formulaire, confirmation ; POST : crée, modifie, désactive |
| Vue cible | /WEB-INF/vues/admin/equipes.jsp |
| Maquette | contrôleur `pages/admin-equipes.js` + `pages/administration.js` ; service `referentiels.js` : `pageEquipes`, `formulaireEquipe`, `creerEquipe`, `modifierEquipe`, `desactiverEquipe` Refonte R5 : découpe de PG-09 (panneau, formulaire, confirmation, « Désactiver » en `bouton-danger`). |

Objets de vue (attributs de requête)

| Attribut | Champ | Contenu et format préparé côté Java |
|---|---|---|
| page (pageEquipes) | masquee, filtres {etat}, equipes[] | masquee vrai si réglage C décoché (DF-41) |
| equipe (vueEquipe) | id, nom, description ('' si absente), niveau (1\|2), actif, nbTechniciensActifs | niveau affiché « 1 : première ligne » / « 2 : expertise » (`texteNiveau`, calculé dans la page) |
| formulaire (formulaireEquipe) | masquee, equipe (+ blocages[] lignes texte, refusDesactivation) ou null | — |
| resume | — | « n équipes » / « 1 équipe » |
| titre | — | « Nouvelle équipe », « Modifier l’équipe <nom> », « Désactiver l’équipe » |
| confirmation | nom, detail | detail = « Niveau <texteNiveau> » |

Paramètres de formulaire

| Paramètre | Méthode | Contrôles (règle RG/PG, message exact) |
|---|---|---|
| nom | POST | 2 à 80 caractères : « Le nom compte de 2 à 80 caractères. » ; nom déjà pris (sans casse) : « Une équipe porte déjà ce nom. » (DOUBLON) |
| description | POST | 255 max : « La description compte 255 caractères au plus. » |
| niveau | POST (radio 1\|2) | « Choisissez le niveau 1 ou 2. » |

Messages et suites

| Cas | Message (texte exact du code) | Suite |
|---|---|---|
| Création réussie | « Équipe créée. » | redirect /app/admin/equipes (message en session, une fois) |
| Modification réussie | « Équipe modifiée. » | redirect /app/admin/equipes |
| Désactivation réussie | « Équipe désactivée. » | redirect /app/admin/equipes |
| VALIDATION (règle PG-10) | résumé « L’enregistrement a échoué : corrigez les champs signalés. » + messages près des champs | forward formulaire, saisie gardée |
| DOUBLON (nom seul fautif) | « Une équipe porte déjà ce nom. » | forward formulaire, saisie gardée |
| CONDITION_NON_REMPLIE (RG-REF-06) | « Cette équipe ne peut pas être désactivée. » + une ligne par motif : « N technicien(s) actif(s) : changez-les d’équipe ou désactivez leur compte. » ; « N ticket(s) actif(s) : transférez-les à une autre équipe ou menez-les à leur résolution. » ; « N catégorie(s) active(s) rattachée(s) : rattachez-les à une autre équipe ou désactivez-les. » | connu dès le GET : encart, bouton « Désactiver » retiré, « Retour à la liste » ; au POST : forward avec encart |
| Confirmation (texte) | « Cette équipe ne sera plus proposée pour les techniciens, les catégories ni les transferts. » / « Les tickets qu'elle a traités et leur historique sont conservés. » ; bouton « Désactiver » | — |
| Id inconnu | « Cette équipe est introuvable. » (non affiché) | /erreur/404 |
| Réglage C décoché (toutes actions) | « Cette fonction complémentaire est masquée dans cette démonstration. » + « Retour à l’accueil » (/app/accueil) | forward |
| Panne simulée | « Le service est momentanément indisponible. Réessayez dans un instant. » | comme PG-09 |

Blocs dynamiques (C2)

| Bloc de la vue | Code de la maquette | Balise JSP |
|---|---|---|
| `[data-vue-action="liste\|formulaire\|confirmation"]` | administration.js:montrerVue | c:choose sur action |
| `[data-masquee]` / `.admin-contenu[data-complementaire]` | administration.js:afficherMasquee | c:choose |
| `[data-filtre-etat]`, `[data-effacer]` « Effacer le filtre », `[data-resume]` | admin-equipes.js:afficherListe | c:if (selected), c:out |
| `[data-lignes]` + template `ligne`, `ligne-vide` « Aucune équipe ne correspond à ce filtre. » | admin-equipes.js:ligneEquipe | c:forEach, c:if, c:out |
| template `actions` (Modifier ; menu Désactiver si actif, sinon place vide) | administration.js:creerActionsLigne | c:if (actif) |
| champs nom, description (compteur 255), radios niveau | admin-equipes.js:afficherFormulaire | c:out (value), c:if (checked) |
| `[data-resume-erreurs]`, `[data-erreur-champ]` | administration.js:afficherErreurs | c:if + c:forEach |
| `[data-refus]`, `[data-refus-liste]`, `[data-consequence="desactiver"]`, `[data-envoi]`, `[data-renoncer]` | admin-equipes.js:afficherConfirmation, administration.js:afficherRefus | c:choose (refus ou non), c:forEach |

Remarques
- Toute la page est complémentaire (DF-06) ; les écritures restent permises réglage décoché (« DF-06 masque, n'interdit pas », en-tête de referentiels.js).
- Formulaires POST sans champs cachés id/action, comme PG-09.

### PG-11 — Catégories

| Rubrique | Contenu |
|---|---|
| Adresse | `/app/admin/categories` (filtre GET `etat`) ; `?action=nouveau` ; `?id=<id>&action=modifier` ; `?id=<id>&action=desactiver`. Réactivation par le formulaire (case `actif`) ; autre action → liste ; id inconnu → /erreur/404 ; desactiver une catégorie inactive → redirection liste |
| Servlet et méthodes | AdminReferentielServlet (7.3) ; GET : liste, formulaire, confirmation ; POST : crée, modifie, désactive (même service que l'API 8.3) |
| Vue cible | /WEB-INF/vues/admin/categories.jsp |
| Maquette | contrôleur `pages/admin-categories.js` + `pages/administration.js` ; service `referentiels.js` : `pageCategories`, `formulaireCategorie`, `creerCategorie`, `modifierCategorie`, `desactiverCategorie` (Q15 via `nombreDeTickets`) Refonte R5 : découpe de PG-09. |

Objets de vue (attributs de requête)

| Attribut | Champ | Contenu et format préparé côté Java |
|---|---|---|
| page (pageCategories) | masquee, filtres {etat}, categories[] | triées par type (INCIDENT, DEMANDE) puis nom |
| categorie (vueCategorie) | id, nom, description, type, typeLibelle, equipeDefaut {id, nom, actif}, actif, nbTickets (Q15), typeFige, typeFigeTexte | typeFigeTexte : « Le type ne change plus : N ticket(s) utilise(nt) cette catégorie. » ou null |
| formulaire (formulaireCategorie) | masquee, categorie ou null, types [{code, libelle}], equipes [{id, nom}] actives | équipe par défaut inactive : aucune option choisie |
| resume | — | « n catégories » / « 1 catégorie » |
| titre | — | « Nouvelle catégorie », « Modifier la catégorie <nom> », « Désactiver la catégorie » |
| confirmation | nom, detail, tickets | detail « <typeLibelle>, équipe <nom> » ; tickets : « Les N ticket(s) qui l’utilisent la gardent ; elle pourra être réactivée par son formulaire. » ou « Aucun ticket ne l’utilise ; elle pourra être réactivée par son formulaire. » (texte construit dans la page) |

Paramètres de formulaire

| Paramètre | Méthode | Contrôles (règle RG/PG, message exact) |
|---|---|---|
| nom | POST | 2 à 80 : « Le nom compte de 2 à 80 caractères. » ; déjà pris (sans casse) : « Une catégorie porte déjà ce nom. » (DOUBLON) |
| description | POST | « La description compte 255 caractères au plus. » |
| type | POST (radio INCIDENT\|DEMANDE) | « Choisissez le type : incident ou demande. » ; changement alors qu'un ticket l'utilise (RG-REF-05) : typeFigeTexte. Radio désactivé si typeFige : la page renvoie le type actuel |
| equipeDefautId | POST | équipe inexistante ou inactive : « Choisissez une équipe par défaut active. » |
| actif | POST (case à cocher) | aucun contrôle ; absente = valeur existante (true en création) |

Messages et suites

| Cas | Message (texte exact du code) | Suite |
|---|---|---|
| Création réussie | « Catégorie créée. » | redirect /app/admin/categories (message en session, une fois) |
| Modification réussie | « Catégorie modifiée. » | redirect /app/admin/categories |
| Désactivation réussie | « Catégorie désactivée. » | redirect /app/admin/categories |
| VALIDATION (règle 8.3) | résumé « L’enregistrement a échoué : corrigez les champs signalés. » + messages près des champs | forward formulaire, saisie gardée |
| DOUBLON | « Une catégorie porte déjà ce nom. » | forward formulaire, saisie gardée |
| CONDITION_NON_REMPLIE | aucun refus de désactivation dans `desactiverCategorie` (non présent dans la maquette) ; l'encart `data-refus` existe dans la vue | — |
| Confirmation (texte) | « Cette catégorie ne sera plus proposée à la déclaration. » + phrase des tickets ; bouton « Désactiver » | — |
| Id inconnu | « Cette catégorie est introuvable. » (non affiché) | /erreur/404 |
| Réglage C décoché | phrase DF-41 + « Retour à l’accueil » | forward |
| Panne simulée | « Le service est momentanément indisponible. Réessayez dans un instant. » | comme PG-09 |

Blocs dynamiques (C2)

| Bloc de la vue | Code de la maquette | Balise JSP |
|---|---|---|
| `[data-vue-action=…]`, `[data-masquee]` | administration.js:montrerVue, afficherMasquee | c:choose |
| `[data-filtre-etat]`, `[data-effacer]`, `[data-resume]` | admin-categories.js:afficherListe | c:if, c:out |
| `[data-lignes]` + template `ligne` (étiquette de type, état, nbTickets), `ligne-vide` « Aucune catégorie ne correspond à ce filtre. » | admin-categories.js:ligneCategorie | c:forEach, c:if, c:out |
| template `actions` (menu Désactiver si active) | administration.js:creerActionsLigne | c:if |
| `[data-choix-types]` + template `type` (radio disabled si typeFige), `[data-aide-type]` | admin-categories.js:afficherFormulaire | c:forEach, c:if (checked, disabled), c:out |
| `[data-choix-equipes]`, case `actif` | afficherFormulaire, remplirSelect | c:forEach, c:if (selected/checked) |
| `[data-resume-erreurs]`, `[data-erreur-champ]` | administration.js:afficherErreurs | c:if + c:forEach |
| confirmation `[data-champ="nom\|detail\|tickets"]` | admin-categories.js:afficherConfirmation | c:out |

Remarques
- `creerCategorie`, `modifierCategorie`, `desactiverCategorie` contrôlent la permission `MODIFIER_CATEGORIES_API` (même service que l'API, PG-11) ; les lectures, `GERER_REFERENTIELS`.
- Formulaires POST sans champs cachés id/action, comme PG-09.

### PG-12 — Politiques SLA

| Rubrique | Contenu |
|---|---|
| Adresse | `/app/admin/politiques-sla` (liste, quatre lignes) ; `?priorite=<CODE>&action=modifier` (CRITIQUE, HAUTE, MOYENNE, BASSE). Toute autre action → liste ; priorité inconnue → /erreur/404 |
| Servlet et méthodes | AdminReferentielServlet (7.3) ; GET : liste ou formulaire ; POST : enregistre la politique. Ni création ni suppression (RG-REF-07) |
| Vue cible | /WEB-INF/vues/admin/politiques-sla.jsp |
| Maquette | contrôleur `pages/admin-politiques-sla.js` + `pages/administration.js` ; service `referentiels.js` : `listerPolitiques`, `formulairePolitique`, `modifierPolitique` ; contrôle `domaine/validation.js:validerPolitiqueSla` → `domaine/sla.js:validerPolitiques` Refonte R5 : tableau dans le panneau (`admin-panneau`), formulaire `admin-formulaire-panneau`. |

Objets de vue (attributs de requête)

| Attribut | Champ | Contenu et format préparé côté Java |
|---|---|---|
| politiques[] (vuePolitique) | priorite, prioriteLibelle, delaiPriseEnChargeMin, delaiResolutionMin, seuilAlertePct, delaiPriseEnChargeMinTexte, delaiPriseEnChargeTexte, delaiResolutionMinTexte, delaiResolutionTexte, seuilAlerteTexte, dateModificationTexte | ordre CRITIQUE→BASSE ; « 600 min » + « 10 h » (`formaterDuree`) ; « 80 % » ; date jj/mm/aaaa hh:mm (Tunis) ou null |
| politique (formulairePolitique) | même vue | valeurs en minutes et % préremplies ; aides « Actuellement 600 min (10 h). » et « Actuellement 80 %. » |
| lienModifier (par ligne) | — | `adresseAdmin('/app/admin/politiques-sla', { priorite, action: 'modifier' })` |
| titre | — | « Modifier la politique <prioriteLibelle> » |

Paramètres de formulaire

| Paramètre | Méthode | Contrôles (RG-SLA-09, message exact ; <Nom> = libellé de la priorité) |
|---|---|---|
| delaiPriseEnChargeMin | POST | entier > 0 : « <Nom> : le délai de prise en charge doit être un nombre entier de minutes strictement positif. » ; décroissance : « <Nom> : le délai de prise en charge ne peut pas être inférieur à celui de la priorité <Précédente>. » |
| delaiResolutionMin | POST | entier > prise en charge : « <Nom> : le délai de résolution doit être un nombre entier de minutes supérieur au délai de prise en charge. » ; décroissance : « <Nom> : le délai de résolution ne peut pas être inférieur à celui de la priorité <Précédente>. » |
| seuilAlertePct | POST | entier de 50 à 95 : « <Nom> : le seuil d'alerte doit être un entier compris entre 50 et 95 %. » |
| priorite | POST | non présent dans le formulaire de la maquette (pris dans l'adresse) |

Messages et suites

| Cas | Message (texte exact du code) | Suite |
|---|---|---|
| Modification réussie | « Politique <prioriteLibelle> modifiée. Les tickets existants conservent leurs délais. » (`messagePolitique`) ; dateModification mise à l'instant | redirect /app/admin/politiques-sla (message en session, une fois) |
| VALIDATION (RG-SLA-09) | résumé « L’enregistrement a échoué : corrigez les champs signalés. » + premier message par champ ; une erreur de décroissance peut viser une autre priorité que celle modifiée | forward formulaire, saisie gardée |
| DOUBLON, CONDITION_NON_REMPLIE | non présents dans la maquette pour PG-12 | — |
| Priorité inconnue | « Cette politique est introuvable. » (non affiché) | /erreur/404 |
| Rappel permanent (RG-SLA-02) | « Une politique modifiée ne s'applique qu'aux tickets créés ou requalifiés ensuite : les tickets existants conservent leurs délais. » | texte fixe de la vue |
| Contraintes (texte fixe du formulaire) | « Prise en charge strictement positive ; résolution supérieure à la prise en charge ; seuil d'alerte de 50 à 95 % ; les délais ne décroissent pas de Critique à Basse. » | — |
| Panne simulée | « Le service est momentanément indisponible. Réessayez dans un instant. » | comme PG-09 |

Blocs dynamiques (C2)

| Bloc de la vue | Code de la maquette | Balise JSP |
|---|---|---|
| `[data-vue-action="liste\|formulaire"]` | administration.js:montrerVue | c:choose sur action |
| `[data-lignes]` + template `ligne` (pastille priorité, pecMin/pecHeures, resolutionMin/resolutionHeures, seuil, modification, lien `data-modifier`) | admin-politiques-sla.js:lignePolitique | c:forEach, c:out, c:url |
| champs `delaiPriseEnChargeMin`, `delaiResolutionMin`, `seuilAlertePct` ; `[data-champ="pecActuel\|resolutionActuel\|seuilActuel"]` | admin-politiques-sla.js:afficherFormulaire | c:out (value) |
| `[data-titre]` | administration.js:definirTitre | c:out |
| `[data-resume-erreurs]`, `[data-erreur-champ]` | administration.js:afficherErreurs | c:if + c:forEach |

Remarques
- `listerPolitiques` admet aussi le responsable (LIRE_POLITIQUES), mais /app/admin/* reste réservé à l'administrateur par le filtre (7.3).
- Une valeur non entière devient NaN (`entier`) et tombe sous le message RG-SLA-09 du champ ; le service contrôle les quatre politiques ensemble (`validerPolitiqueSla`).
- Le message global de VALIDATION « Le formulaire contient des erreurs : corrigez les champs signalés. » (referentiels.js) n'est pas affiché par les pages : elles montrent `TITRE_RESUME`.

### PG-13 — Mon profil

| Rubrique | Contenu |
|---|---|
| Adresse | `/app/profil` ; aucun paramètre d'adresse lu. |
| Servlet et méthodes | ProfilServlet (7.3, complémentaire) ; GET : fiche du compte + formulaire ; POST : change le mot de passe. |
| Vue cible | `/WEB-INF/vues/profil.jsp` |
| Maquette | contrôleur `pages/profil.js` (`demarrer`, `texteEquipe`, `texteService`) ; aides partagées `pages/administration.js` (`brancherEnvoi`, `afficherErreurs`, `lireSaisie`, `utilisateurConnecte`, `traiterErreurChargement`) ; services `maquette/services/comptes.js:profil(utilisateur)` et `changerMotDePasse(utilisateur, motDePasseActuel, nouveauMotDePasse, confirmation)` (contrôles dans `controlerChangementMotDePasse`). Refonte R5 : en-tête d'identité `div.profil-identite` (avatar `span[data-avatar]` aux initiales, `nomComplet`, `roleLibelle`, futurs `<c:out>`) ; titres `h2.profil-titre` ; actions `div.profil-actions` ; deux colonnes à partir de 1 024 px quand le bloc du mot de passe est affiché. Refonte R6 : adresse électronique par `administration.js:texteAdresse` (coupure seulement après « @ » ou un point). Refonte R9 (référence « Profil utilisateur ») : carte d'identité `div.profil-carte` (initiales, nom, rôle, adresse, équipe, état du compte par `administration.js:creerPastilleEtat(compte.actif)`) ; onglets ARIA Informations, Sécurité (`data-complementaire` sur l'onglet et la section, futur `<c:if>`) et Préférences (`composants/onglets.js`, onglet choisi par le fragment `#informations`, `#securite`, `#preferences` : `profil.js:ongletDemande` ; côté JSP, l'onglet Sécurité est rendu ouvert après un refus) ; activité récente `section[data-activite-profil]` : cinq premiers événements de `maquette/services/activite.js:activite` (même service que le fil de l'en-tête, absent pour l'administrateur ; côté Java, le même objet de vue que le fil, limité à 5, `c:forEach`) ; préférences `button[data-preference]` (role="switch") qui actionnent les interrupteurs de l'en-tête (préférences du navigateur, DF-37, sans équivalent serveur). Refonte R10 : adresse écrite par `texteAdresse(…, segmentsApresArobase)` (coupure après « @ » seulement) ; sur une ligne à partir de 1 024 px (première colonne de 18,75 rem au plus, adresse sur toute la largeur de « Mon compte ») ; à partir de 1 280 px, carte d'identité, fiche et activité côte à côte et de même hauteur (sous-grille, CSS seul). Refonte 9 écrans (D-08) : l'activité récente devient l'onglet « Activité » (`#onglet-activite`, panneau `#panneau-activite-profil`, `data-roles` du fil d'activité : absent pour l'administrateur, futur `<c:if>`), ouvert aussi par `/app/profil#activite`. |

Objets de vue (attributs de requête)

| Attribut | Champ | Contenu et format préparé côté Java |
|---|---|---|
| `compte` (résultat de `profil`, `vueCompte`) | `id` | entier |
| | `nom`, `prenom`, `nomComplet`, `email` | texte |
| | `role`, `roleLibelle` | code ; texte (« Demandeur »…) |
| | `equipe` | { `id`, `nom` } ou null ; affiché par `texteEquipe` : nom ou « Aucune » |
| | `service` | texte ou vide ; affiché par `texteService` : valeur ou « Non renseigné » |
| | `actif` | booléen ; affiché dans la carte d'identité (« Actif », refonte R9) |
| | `telephone`, `dateCreation`, `dateCreationTexte`, `derniereConnexion`, `derniereConnexionTexte` | rendus mais non affichés par PG-13 |
| `erreurs` (après refus) | `motDePasseActuel`, `nouveauMotDePasse`, `confirmation` | texte, un message par champ (refus `VALIDATION`, champ `champs`) |

Paramètres de formulaire

| Paramètre | Méthode | Contrôles (règle RG/PG, message exact) |
|---|---|---|
| `motDePasseActuel` | POST `/app/profil` | Égal au mot de passe enregistré : « Mot de passe actuel incorrect. » |
| `nouveauMotDePasse` | POST | RG-REF-02 (`domaine/validation.js:validerMotDePasse`) : « Au moins 8 caractères, dont une lettre et un chiffre. » ; si l'actuel est exact et le nouveau identique : « Le nouveau mot de passe doit différer de l'actuel. » (apostrophe typographique ’ dans le code) |
| `confirmation` | POST | Identique au nouveau : « La confirmation ne correspond pas. » |

Aucun contrôle « champ vide » distinct : un champ vide tombe dans les messages ci-dessus. Les trois champs sont `required` côté HTML, mais le formulaire est `novalidate`.

Messages et suites

| Cas | Message (texte exact du code) | Suite |
|---|---|---|
| Refus de validation | Résumé : « L'enregistrement a échoué : corrigez les champs signalés. » (`administration.js:TITRE_RESUME`, ’ typographique) + une ligne « <libellé> : <message> » par champ, en lien vers le champ ; message du refus côté service : « Le mot de passe n'est pas modifié : corrigez les champs signalés. » (non affiché par la page) | forward vers `profil.jsp` : messages près des champs, résumé role="alert" focalisé ; les trois champs vidés (jamais de mot de passe réaffiché). |
| Succès | « Mot de passe modifié. » (`MESSAGES_MOT_DE_PASSE.succes`) | redirect `/app/profil` (`ADRESSE_PROFIL`), message de confirmation en session affiché une fois ; session conservée. |
| Serveur indisponible (envoi) | « Le service est momentanément indisponible. Réessayez dans un instant. » | forward, message d'erreur dans la zone de messages. |
| Serveur indisponible (chargement) | même texte dans `[data-indisponible-message]` + « Réessayer » (`administration.js:afficherIndisponible`) | forward avec le bloc d'indisponibilité. |
| `ACCES_REFUSE` / `INTROUVABLE` | — | `/erreur/403` / `/erreur/404`. |
| Erreur inattendue | — | `/erreur/500`. |

Blocs dynamiques (C2)

| Bloc de la vue | Code de la maquette qui le remplit | Balise JSP |
|---|---|---|
| `dd[data-champ="nom"]`, `prenom`, `email`, `roleLibelle`, `equipe`, `service` | `profil.js:demarrer` via `administration.js:texte` | `c:out` ; `c:choose` (ou texte préparé) pour « Aucune » / « Non renseigné » |
| `dd[data-champ="derniereConnexion"]` (phase 7) | `profil.js:demarrer` (`derniereConnexionTexte` de `vueCompte`, comme PG-09) | `c:out` de la date « jj/mm/aaaa hh:mm » préparée ; « Jamais » si absente |
| `[data-profil]` `hidden` + `aria-busy` jusqu'au chargement | `profil.js:demarrer` | propre à la maquette (contenu rendu directement en JSP) |
| `section[data-complementaire][data-vue-mot-de-passe]` | `maquette/gabarit.js:appliquerComplementaires` | `c:if` sur le réglage des fonctions complémentaires |
| `[data-resume-erreurs]` + `template[data-modele="erreur"]` | `administration.js:afficherErreurs` | `c:if test="${not empty erreurs}"` + `c:forEach` sur les erreurs |
| `p[data-erreur-champ=…]` près de chaque champ | `administration.js:afficherErreurs` (`afficherErreurChamp`) | `c:if` + `c:out` ; `aria-invalid` |
| `[data-indisponible]` | `administration.js:afficherIndisponible` | `c:if` sur l'erreur de service |

Remarques
- La page n'applique pas la règle DF-41 : réglage « complementaires » décoché, la section mot de passe est seulement masquée (`hidden`), sans phrase « Cette fonction complémentaire est masquée… » (contrairement à rapports, admin équipes/catégories, action).
- Mot de passe en clair dans la maquette (DF-21) ; l'application A compare et enregistre l'empreinte BCrypt.
- Une seule écriture tout ou rien (`magasin.modifier`) : transaction unique côté service Java.

### PG-14 — Pages d'erreur

| Rubrique | Contenu |
|---|---|
| Adresse | `/erreur/403`, `/erreur/404`, `/erreur/500` (routes.mjs : `statut` 403/404/500, sans servlet) ; toute adresse inconnue est servie avec la même vue en 404 (`VUE_ERREUR`). |
| Servlet et méthodes | Aucune servlet : déclarations `<error-page>` de web.xml (`<error-code>403</error-code>`, `404`, `500`, plus `<exception-type>java.lang.Throwable</exception-type>` -> 500) vers la JSP ; GET seulement. |
| Vue cible | `/WEB-INF/vues/erreur.jsp` (une vue, trois variantes) |
| Maquette | contrôleur `pages/erreur.js` (reprend le titre de la variante dans `document.title`) ; le code HTTP est posé par `outils-maquette/serveur.mjs` (`<body data-code-http="…">`), les variantes sont montrées par `ressources/css/gabarit.css` (règles `[data-variante-erreur]` selon `body[data-code-http]` ; sans code : 404), dans le panneau `div.erreur-panneau` (refonte R2, statique). Redirections vers ces pages : `noyau/adresse.js:ADRESSES.erreur403/404/500`, `allerVersErreurInterne`. |

Objets de vue (attributs de requête)

| Attribut | Champ | Contenu et format préparé côté Java |
|---|---|---|
| `requestScope['javax.servlet.error.status_code']` (ou `pageContext.errorData.statusCode`) | code | entier 403, 404 ou 500 : choisit la variante |
| Session `utilisateur` | présence | choisit le lien de retour |

Aucun autre objet ; aucun détail technique (ENF-SEC-09). La journalisation est faite côté serveur (maquette : `console.error('Erreur inattendue :', erreur)`).

Paramètres de formulaire

| Paramètre | Méthode | Contrôles |
|---|---|---|
| — | — | Aucun. |

Messages et suites (textes de la vue, décision DF-25)

| Cas | Message (texte exact du code) | Suite |
|---|---|---|
| 403 | « Erreur 403 » / titre « Accès refusé » / « Votre rôle ne permet pas d'ouvrir cette page. » | lien de retour |
| 404 | « Erreur 404 » / « Page ou ticket introuvable » / « L'adresse demandée ne correspond à aucune page ni à aucun ticket que vous pouvez consulter. » | lien de retour |
| 500 | « Erreur 500 » / « Une erreur inattendue s'est produite » / « L'erreur a été enregistrée. Réessayez dans un instant. » | lien de retour |
| Avec session | « Revenir à l'accueil » -> `/app/accueil` | — |
| Sans session | « Aller à la connexion » -> `/connexion` | — |
| Titre de l'onglet | « <titre de la variante> — HelpDesk SLA » | `erreur.js` ; en JSP : `<title>` dans le même `c:choose` |

Blocs dynamiques (C2)

| Bloc de la vue | Code de la maquette qui le remplit | Balise JSP |
|---|---|---|
| `section[data-variante-erreur="403"|"404"|"500"]` | CSS `gabarit.css` selon `body[data-code-http]` ; `erreur.js` pour le titre | `c:choose` / `c:when` sur le code d'erreur (`c:otherwise` = 404) |
| `a[data-session="connecte"]` / `a[data-session="anonyme"]` | `maquette/gabarit.js:rendre` | `c:choose` sur `not empty sessionScope.utilisateur` |
| En-tête (menu, identité) | inclus, rendu selon la session | `<%@ include file="/WEB-INF/vues/commun/entete.jspf" %>` |

Remarques
- La page 403 est aussi atteinte par redirection depuis le filtre (rôle non admis) et les services (`ACCES_REFUSE`) ; le cahier 7.3 dit « renvoie la page d'accès refusé » : en Java, `response.sendError(403)` déclenche l'`error-page`.
- Panne « serveur » simulée : jamais la page 500 (règle 20 du CLAUDE.md) ; la 500 est réservée aux exceptions non prévues.
- Sur la page d'erreur elle-même, une erreur est seulement journalisée (`app.js:surErreur`) : pas de boucle de redirection.

### Fragments communs

Inclusion maquette `<!--#include file="/WEB-INF/vues/commun/x.html" -->` -> `<%@ include file="/WEB-INF/vues/commun/x.jspf" %>`. `entete.html` inclut lui-même `dialogues.html`. `messages.html` est inclus au début de `<main>` ; `pied.html` après `</main>`.

| Fragment | Contenu dynamique | Code de la maquette qui le remplit | Forme JSP |
|---|---|---|---|
| `commun/entete.html` | Lien d'évitement « Aller au contenu » (statique) ; nom « HelpDesk SLA » (statique) | — | statique |
| | Bouton « Menu » `[data-ouvre-tiroir]` et tiroir `#entete-tiroir` `[data-session="connecte"]` | `maquette/gabarit.js:rendre` (retire selon la session) ; `pages/gabarit.js:brancherTiroir` (ouverture sous 768 px, piège du focus, Échap, `inert`) | `c:if test="${not empty sessionScope.utilisateur}"` ; JS du tiroir conservé |
| | Identité : `span[data-session-champ="nomComplet"]`, `span[data-session-champ="roleLibelle"]` | `maquette/gabarit.js:rendre` (textContent) | `<c:out value="${sessionScope.utilisateur.nomComplet}"/>`, `<c:out value="${sessionScope.utilisateur.roleLibelle}"/>` |
| | Disposition (refonte R2, DF-46) : avec une session, dès 768 px, barre latérale (nom, menu, « Réduire le menu ») et rangée d'outils `div.entete-rangee` (outils, identité, « Se déconnecter ») ; sous 768 px, barre du haut et tiroir. Icônes du menu (`ressources/icones/menu/*.svg`) et groupes posés par `gabarit.css` d'après l'adresse des liens ; signe du produit `ressources/icones/marque.svg` (masque CSS) | `gabarit.css` seulement (aucun script) | statique : balisage et feuille repris tels quels |
| | « Réduire le menu » `button.entete-reduire[data-bascule-menu]` `aria-pressed` (DF-47, 1 024 px et plus), après le menu ; de 768 à 1 023 px, barre réduite par défaut, sans bouton (refonte R3) | `pages/gabarit.js:appliquerMenuReduit` (préférence ou largeur 768 à 1 023 px) et `brancherReductionMenu` (préférence `noyau/preferences.js` : clé `helpdesk-preferences:menu-reduit`, localStorage) ; `app.js` pose `html[data-menu-reduit]` avant l'affichage | `c:if` sur la session ; JS conservé (préférence du navigateur, DF-37) |
| | Formulaire `POST /deconnexion` `[data-formulaire-deconnexion]` « Se déconnecter » | `maquette/gabarit.js:brancherDeconnexion` (interception maquette, à supprimer) | formulaire tel quel (+ jeton CSRF si réalisé) |
| | Menu `nav.menu-principal` : 13 `li[data-roles="…"]`, ordre du 9.1 ; `aria-current="page"` sur l'entrée active | `maquette/gabarit.js:rendre` (retire les entrées d'autres rôles ; `noyau/adresse.js:estEntreeActive` : même chemin, et même `vue` pour `/app/tickets`) | un `c:if` par entrée sur `sessionScope.utilisateur.role` ; `aria-current` : `c:if` sur l'adresse courante (attribut de requête à fournir par la servlet, non présent dans la maquette) |
| | Entrées du menu par rôle | Demandeur : Accueil, Mes demandes, Nouveau ticket, Mon profil. Technicien : + Mes tickets (`/app/tickets?vue=mes-tickets`), File de mon équipe (`?vue=file-equipe`). Responsable : + Supervision, Tous les tickets (`?vue=tous`), Rapports. Administrateur : + Utilisateurs, Équipes, Catégories, Politiques SLA. | — |
| | Outils : « Rechercher » `[data-ouvre-palette]` (tous) ; « Activité, N nouvelle(s) » `[data-ouvre-activite]` `data-roles="DEMANDEUR TECHNICIEN RESPONSABLE"` (`[data-nombre-activite]`, `[data-mot-nouveautes]`) ; « Thème sombre » `button[data-bascule-theme][role="switch"]` `aria-checked` (refonte R5 : libellé constant, état montré par l'interrupteur `span.interrupteur`, décoratif, `aria-hidden` ; refonte R6 : interrupteur WAI-ARIA, `aria-checked="true"` quand le thème sombre est affiché, Entrée et Espace comme la souris) | `pages/palette-commandes.js:demarrerCommandes` ; `pages/fil-activite.js:demarrerFil` (`majNombre`, `texteNouveautes`) ; `composants/theme.js:initialiserBasculeTheme` (préférence `noyau/preferences.js`, localStorage) | `c:if` sur le rôle pour « Activité » ; nombre de nouveautés calculé en JS (état « lu » en localStorage, DF-37) ; thème : JS conservé |
| | Panneau du fil `section#panneau-activite` (`data-session="connecte"`, `data-roles` sans administrateur, `hidden`) : `ol[data-activite-liste]`, `[data-activite-vide]` « Aucune activité récente. », `[data-activite-etat]` « L'activité est momentanément indisponible. », bouton « Tout marquer comme lu » | `pages/fil-activite.js` (`charger`, `rendre`, `ligne` : lien `adresseFiche(reference, page courante)`, marque « Nouveau » juste après la référence, `action`, `titre` (texte complet aussi en `title`), `auteur`, `<time>` avec `formaterAnciennete` « à l'instant », « il y a 5 min », « il y a 3 h », « il y a 2 j ») ; service `maquette/services/activite.js:activite(utilisateur)` -> { `actif` booléen, `maintenant` ISO, `evenements` : [{ `cle`, `reference`, `titre`, `action`, `auteur`, `date` ISO, `dateTexte` jj/mm/aaaa hh:mm }] } (20 au plus, hors propres actions, calculé sur l'historique, H-04). Refonte R6 : une seule colonne à toutes les largeurs (ordre chronologique de haut en bas, à l'écran comme dans le DOM) ; à partir de 1 024 px, un événement par rangée (référence et action, titre, auteur et ancienneté) ; sous 480 px, l'action sur sa ligne | `c:if` sur le rôle ; contenu : soit `c:forEach` sur un attribut `activite` posé par chaque servlet (ou un filtre), soit appel JS à un point d'accès — choix non tranché dans la maquette |
| `commun/dialogues.html` | Palette `dialog#palette` `[data-session="connecte"]` : champ combobox `[data-palette-champ]`, `[data-palette-etat]` (aria-live, « Aucun résultat. », « 3 tickets, 2 pages. »), `ul[data-palette-resultats]` (groupes Tickets, Pages, Commandes) | `pages/palette-commandes.js` (`chercher`, `texteResultats`, `pagesDuMenu` lu dans le menu rendu, hors entrées masquées) ; `composants/palette.js` ; service `activite.js:rechercherPalette(utilisateur, texte)` -> { `tickets` : [{ `reference`, `titre`, `statut`, `statutLibelle` }] (8 au plus, Q16), `total` } ; référence complète `TK-AAAA-NNNNNN` -> « Ouvrir la fiche » | `c:if` sur la session ; résultats remplis en JS -> nécessite un point d'accès de recherche dans l'application A (non présent dans la maquette) |
| | Aide des raccourcis `dialog#aide-raccourcis` `[data-session="connecte"]` (statique) + case « Désactiver les raccourcis d'une touche » `[data-desactiver-raccourcis]` | `pages/palette-commandes.js` ; `composants/raccourcis.js:installerRaccourcis` ; `composants/dialogue.js` ; réglage dans `noyau/preferences.js` | `c:if` sur la session ; contenu statique ; JS conservé |
| `commun/messages.html` | `div.zone-messages[data-zone-messages]` vide : message unique (confirmation / information role="status", erreur role="alert", `noyau/messages.js:roleMessage`), focus sur le message si erreur | `maquette/gabarit.js:rendre` (`session.retirerMessage()` puis `noyau/messages.js:afficherMessage`) ; les contrôleurs y écrivent aussi les erreurs de forward | `<c:if test="${not empty sessionScope.message}">` + `<div class="message message-${type}" role="${type == 'erreur' ? 'alert' : 'status'}"><c:out value="${sessionScope.message.texte}"/></div>` puis `<c:remove var="message" scope="session"/>` ; plus un message de requête (`requestScope`) pour les refus en forward |
| `commun/pied.html` | Aucun : « HelpDesk SLA » et « ESEN Manouba, projet JEE, année universitaire 2026-2027 » (DF-25) ; « année universitaire 2026-2027 » dans `span.pied-annee`, jamais coupé (refonte R6) | — | statique |

Blocs `data-complementaire` des fragments (réglage DF-06, `maquette/gabarit.js:appliquerComplementaires` pose `hidden`) : entrées de menu « Rapports » (responsable), « Équipes » et « Catégories » (administrateur). Dans les pages de cette section : `section.repartition` de l'accueil (responsable) et section « Changer mon mot de passe » du profil. En JSP : `c:if` sur l'activation de la fonction complémentaire (ou suppression si non réalisée) ; le réglage du panneau de démonstration est propre à la maquette.

Remarques
- Pages publiques (connexion, erreur sans session) : `maquette/gabarit.js:rendre` retire tous les `[data-session="connecte"]` (bouton Menu, tiroir, panneau d'activité, palette, aide) : en JSP, un seul `c:if` englobant suffit pour chaque bloc. `deconnexion.html` n'inclut aucun fragment (DF-25).
- Ordre du code de l'en-tête (DF-43) : outils puis bloc utilisateur (dans `div.entete-rangee`) avant le menu, puis « Réduire le menu » ; à conserver tel quel dans `entete.jspf`.
- PG-01 (refonte R2) : panneau de marque `div.connexion-marque` (nom, phrase, illustration SVG en ligne, décorative) à côté du formulaire dès 1 024 px ; statique, à reprendre tel quel dans `connexion.jsp`. Le formulaire et ses messages ne changent pas.
- Le panneau de démonstration (`maquette/panneau-demonstration.js`, installé par `app.js` sauf sur `deconnexion` ; depuis la refonte R3, bande fixe en bas avec place réservée `body.avec-panneau-demo`, styles `css/maquette/panneau.css`) et l'interception des formulaires disparaissent avec le dossier `maquette`.

## C3. Correspondance des services

Décompte vérifié dans le code (helpdesk-web/src/main/webapp/ressources/js/maquette/services) :

- **67 méthodes** d'objets service, d'après les lignes `export const { … } = service` : accueil 2, activite 2, comptes 4, demonstration 9, rapports 3, referentiels 23, reporting 6, supervision 9, tickets 9 ; selections.js n'a pas d'objet service.
- **66 fonctions exportées** (`export function` et `export const` fléchées) : accueil 1, activite 3, comptes 2, demonstration 1, rapports 7, referentiels 10, reporting 14, selections 3, supervision 10, tickets 15.
- Pas de ligne pour les réexportations sans définition : `export { vuePersonne }` (tickets.js) et `export { chargesTechniciens }` (supervision.js) figurent dans selections.js, leur fichier d'origine. `export { MESSAGES_PERIODE }` (rapports.js) et `export { MOT_DE_PASSE_DEMO }` (demonstration.js) sont des constantes.
- Chaque méthode et chaque fonction figure une fois et une seule (contrôle fait par fichier contre les décomptes ci-dessus).

Codes communs, pas répétés dans chaque ligne :

- **SERVEUR_INDISPONIBLE** et **ERREUR_INTERNE** viennent de `serveur.appeler`. Ils touchent toute méthode qui passe par le serveur simulé, c'est-à-dire toutes sauf celles de demonstration.js, `rapports.periodeDemandee` et les `surveillerChangements`. En Java, ce sont des pannes techniques, pas des exceptions métier : PersistenceException ou panne de la base, qui donnent le message de DF-42, et la page 500 pour l'erreur inattendue (PG-14).
- **NON_AUTHENTIFIE** (RG-REF-04) vient de `compteConnecte` : il touche toute méthode qui reçoit `utilisateur`. Nom proposé : SessionInvalideException.

Exceptions métier proposées (paquet `tn.esen.helpdesk.service`), toutes filles d'une classe MetierException qui porte code, règle, message, champs et blocages :

| Codes du code | Exception Java proposée |
|---|---|
| NON_AUTHENTIFIE | SessionInvalideException |
| IDENTIFIANTS_INVALIDES | AuthentificationException |
| ACCES_REFUSE, ROLE_NON_AUTORISE, LIEN_ABSENT, ACTION_NON_PERMISE | AccesRefuseException (403) |
| INTROUVABLE, ACTION_INCONNUE | IntrouvableException (404) |
| STATUT_INCOMPATIBLE | TransitionInterditeException |
| VALIDATION, VERSION_ABSENTE, PERIODE_INVALIDE | ValidationException (champs) |
| DOUBLON | DoublonException |
| CONDITION_NON_REMPLIE | ConditionNonRemplieException (blocages) |
| CONFLIT_VERSION | ConflitVersionException (traduit OptimisticLockException, RG-TIC-08) |
| REPORTING_INDISPONIBLE | ReportingIndisponibleException |

### 1) Méthodes des services

| Fichier | Méthode | Service Java prévu (paquet service) et méthode | Requêtes du 7.6 simulées | Règles appliquées (RG-*, T-n, PG) | Exceptions métier produites (codes du code, et nom d'exception Java proposé) |
|---|---|---|---|---|---|
| accueil.js | tableauDeBord | AccueilService.tableauDeBord | Q03 (demandeur), Q04 et Q05 (technicien), Q06, Q07, Q09 et Q10 (responsable). Aucune requête du catalogue pour « Non affectés » ni pour les compteurs de l'administrateur | PG-02, EF-SUP-01, EF-SUP-04, RG-ECH-01, RG-ECH-05, RG-TIC-09, RG-CLO-02, RG-AFF-06, RG-AFF-08, RG-ESC-07, RG-SLA-05, RG-SLA-07, DF-26, matrice 2.4 | ACCES_REFUSE (escaladés ou administration hors rôle) → AccesRefuseException |
| accueil.js | surveillerChangements | Aucun : actualisation simulée entre onglets, sans équivalent serveur (la page se recharge) | aucune | DF-28 B10 | aucune |
| activite.js | activite | ActiviteService.filActivite | aucune : lecture de historique_ticket pour tous les tickets du compte, requête hors catalogue (Q14 ne porte que sur un ticket) | DF-37 B2, RG-TRA-01, RG-TRA-02, RG-TIC-07, RG-ECH-02, RG-ECH-03, H-04 | aucune |
| activite.js | rechercherPalette | ActiviteService.rechercherPalette | Q16, dans le périmètre de chaque vue permise | DF-37 B3, PG-03, RG-TIC-07, DF-28 B1 | aucune (une vue refusée au rôle est ignorée) |
| comptes.js | trouverParEmail | CompteService.trouverParEmail | Q01 | RG-REF-01 | aucune |
| comptes.js | authentifier | CompteService.authentifier (ConnexionServlet) | Q01 | EF-AUT-01, PG-01, RG-REF-01, RG-REF-04, RG-REF-02 (empreinte BCrypt dans A), ENF-SEC-07 | IDENTIFIANTS_INVALIDES → AuthentificationException |
| comptes.js | profil | CompteService.profil (ProfilServlet) | aucune (compte lu par identifiant) | PG-13 | aucune |
| comptes.js | changerMotDePasse | CompteService.changerMotDePasse | aucune | EF-AUT-05, PG-13, RG-REF-02 | VALIDATION (un message par champ) → ValidationException |
| demonstration.js | etat | Supprimé : propre à la maquette | aucune | aucune | aucune |
| demonstration.js | reinitialiser | Supprimé : propre à la maquette | aucune | 10.2 | aucune |
| demonstration.js | avancerHorloge | Supprimé : propre à la maquette | aucune | aucune | aucune |
| demonstration.js | remettreHorloge | Supprimé : propre à la maquette | aucune | aucune | aucune |
| demonstration.js | definirPanne | Supprimé : propre à la maquette | aucune | DF-42 (panne simulée) | aucune (RangeError si le nom de panne est inconnu) |
| demonstration.js | definirRapportsLents | Supprimé : propre à la maquette | aucune | DF-35 B3, PG-08 | aucune |
| demonstration.js | definirComplementaires | Supprimé : propre à la maquette | aucune | DF-06 | aucune |
| demonstration.js | surveillerChangements | Supprimé : propre à la maquette (actualisation simulée entre onglets) | aucune | aucune | aucune |
| demonstration.js | listerComptes | Supprimé : propre à la maquette | aucune | aucune | aucune |
| rapports.js | periodeDemandee | RapportService.periodeDemandee (ou objet de formulaire de RapportServlet) | aucune | PG-08, 8.5 (période par défaut, 366 jours au plus) | aucune (les erreurs sont rendues près des champs) |
| rapports.js | periodesRapides | RapportServlet (objet de vue) : liens 7 j, 30 j, 90 j calculés par periodeGlissante (refonte R9) | aucune | PG-08, 8.5 (30 j = période par défaut) | aucune |
| rapports.js | lireRapports | RapportService.lireRapports : client HTTP de l'application B, 5 appels GET, délai de 3 s | aucune dans A (appelle synthese, slaParPriorite, chargeTechniciens, ticketsARisque et volumesParCategorie de B) | PG-08, CU-12, EF-RPT-07, matrice 2.4, E8, DF-06, DF-41, TF-31 | ACCES_REFUSE → AccesRefuseException ; PERIODE_INVALIDE → ValidationException ; REPORTING_INDISPONIBLE → ReportingIndisponibleException |
| rapports.js | surveillerChangements | Aucun : actualisation simulée entre onglets, sans équivalent serveur | aucune | aucune | aucune |
| referentiels.js | listerUtilisateurs | ReferentielService.listerUtilisateurs (AdminUtilisateurServlet) | aucune | PG-09, RG-REF-01 à 04, DF-26, matrice 2.4 | ACCES_REFUSE → AccesRefuseException |
| referentiels.js | formulaireCompte | ReferentielService.formulaireCompte | Q11, limitée au technicien affiché (ticketsActifsTechnicien) | PG-09, RG-REF-03, RG-AFF-07, RG-REF-08, DF-41 | ACCES_REFUSE → AccesRefuseException ; INTROUVABLE → IntrouvableException |
| referentiels.js | creerCompte | ReferentielService.creerCompte | aucune | EF-ADM-01, RG-REF-01, RG-REF-02, RG-REF-03, 5.2, TF-25 | VALIDATION → ValidationException ; DOUBLON → DoublonException ; ACCES_REFUSE |
| referentiels.js | modifierCompte | ReferentielService.modifierCompte | Q11, limitée au technicien modifié | EF-ADM-01, RG-REF-01, RG-REF-03, RG-AFF-07, RG-REF-08 | VALIDATION (les refus RG-AFF-07 et RG-REF-08 arrivent ici comme messages de champ) → ValidationException ; DOUBLON → DoublonException ; INTROUVABLE ; ACCES_REFUSE |
| referentiels.js | desactiverCompte | ReferentielService.desactiverCompte | Q11, limitée au technicien désactivé | RG-REF-04, RG-AFF-07, RG-REF-08, RG-AFF-02, TF-25 | CONDITION_NON_REMPLIE (blocages) → ConditionNonRemplieException ; INTROUVABLE ; ACCES_REFUSE |
| referentiels.js | activerCompte | ReferentielService.activerCompte | aucune | EF-ADM-01, RG-REF-03 | CONDITION_NON_REMPLIE → ConditionNonRemplieException ; INTROUVABLE ; ACCES_REFUSE |
| referentiels.js | reinitialiserMotDePasse | ReferentielService.reinitialiserMotDePasse | aucune | EF-ADM-02 (C), RG-REF-02 | VALIDATION → ValidationException ; INTROUVABLE ; ACCES_REFUSE |
| referentiels.js | listerEquipes | ReferentielService.listerEquipes | aucune | PG-10, RG-REF-06, T13, DF-26 (lecture par tout compte connecté) | aucune |
| referentiels.js | pageEquipes | ReferentielService.pageEquipes (AdminReferentielServlet) | aucune | PG-10, DF-26, DF-41 | ACCES_REFUSE → AccesRefuseException |
| referentiels.js | formulaireEquipe | ReferentielService.formulaireEquipe | aucune | PG-10, RG-REF-06, DF-41 | ACCES_REFUSE ; INTROUVABLE → IntrouvableException |
| referentiels.js | creerEquipe | ReferentielService.creerEquipe | aucune | EF-ADM-03, PG-10, 5.2 | VALIDATION → ValidationException ; DOUBLON → DoublonException ; ACCES_REFUSE |
| referentiels.js | modifierEquipe | ReferentielService.modifierEquipe | aucune | PG-10, 5.2 | VALIDATION ; DOUBLON ; INTROUVABLE ; ACCES_REFUSE |
| referentiels.js | desactiverEquipe | ReferentielService.desactiverEquipe | aucune (trois comptages hors catalogue) | RG-REF-06, RG-TIC-09 | CONDITION_NON_REMPLIE (une ligne de blocage par motif) → ConditionNonRemplieException ; INTROUVABLE ; ACCES_REFUSE |
| referentiels.js | listerCategories | ReferentielService.listerCategories | Q15 (nombre de tickets, administrateur seulement) | PG-04, PG-11, RG-TYP-02, RG-REF-05, matrice 2.4 | ACCES_REFUSE → AccesRefuseException |
| referentiels.js | pageCategories | ReferentielService.pageCategories | Q15 (une fois par catégorie) | PG-11, RG-REF-05, DF-26, DF-41 | ACCES_REFUSE |
| referentiels.js | formulaireCategorie | ReferentielService.formulaireCategorie | Q15 (type figé) | PG-11, RG-REF-05, DF-41 | ACCES_REFUSE ; INTROUVABLE → IntrouvableException |
| referentiels.js | creerCategorie | ReferentielService.creerCategorie (page et ressource REST du 8.3) | aucune (le nombre rendu dans l'objet de vue vaut 0) | EF-ADM-04, 8.3, PG-11 | VALIDATION → ValidationException ; DOUBLON → DoublonException ; ACCES_REFUSE |
| referentiels.js | modifierCategorie | ReferentielService.modifierCategorie | Q15 (type figé dès qu'un ticket l'utilise) | 8.3, RG-REF-05, RG-TYP-02 | VALIDATION ; DOUBLON ; INTROUVABLE ; ACCES_REFUSE |
| referentiels.js | desactiverCategorie | ReferentielService.desactiverCategorie | Q15 (pour l'objet de vue seulement) | RG-REF-05 | INTROUVABLE → IntrouvableException ; ACCES_REFUSE |
| referentiels.js | compterTicketsCategorie | ReferentielService.compterTicketsCategorie | Q15 | RG-REF-05 | INTROUVABLE ; ACCES_REFUSE |
| referentiels.js | listerPolitiques | ReferentielService.listerPolitiques | aucune | PG-12, RG-SLA-01, RG-REF-07, matrice 2.4 | ACCES_REFUSE |
| referentiels.js | formulairePolitique | ReferentielService.formulairePolitique | aucune | PG-12, RG-REF-07 | INTROUVABLE → IntrouvableException ; ACCES_REFUSE |
| referentiels.js | modifierPolitique | ReferentielService.modifierPolitique | aucune | EF-ADM-05, RG-SLA-09, RG-SLA-02, RG-REF-07 | VALIDATION → ValidationException ; INTROUVABLE ; ACCES_REFUSE |
| reporting.js | synthese | Application B (Spring Boot), endpoint du 8.5 : GET /indicateurs/synthese | aucune du 7.6 (B a ses propres requêtes) | EF-RPT-01, 8.5, 8.6, RG-VIO-05 | Côté B : PERIODE_INVALIDE (400), REPORTING_INDISPONIBLE (503). A les reçoit par RapportService |
| reporting.js | slaParPriorite | Application B (Spring Boot), endpoint du 8.5 : GET /indicateurs/sla-par-priorite | aucune du 7.6 | EF-RPT-02, 8.6, RG-VIO-05 | PERIODE_INVALIDE (400), REPORTING_INDISPONIBLE (503) |
| reporting.js | chargeTechniciens | Application B (Spring Boot), endpoint du 8.5 : GET /indicateurs/charge-techniciens | aucune du 7.6 (même sélection que Q11, faite dans B) | EF-RPT-03, RG-AFF-06 | EQUIPE_INCONNUE (400), REPORTING_INDISPONIBLE (503) |
| reporting.js | ticketsARisque | Application B (Spring Boot), endpoint du 8.5 : GET /tickets/a-risque | aucune du 7.6 (mêmes critères que Q06 et Q07, appliqués dans B) | EF-RPT-04, RG-ECH-02 | EQUIPE_INCONNUE (400), REPORTING_INDISPONIBLE (503) |
| reporting.js | sante | Application B (Spring Boot), endpoint du 8.5 : GET /sante | aucune | EF-RPT-05 | REPORTING_INDISPONIBLE (503) |
| reporting.js | volumesParCategorie | Application B (Spring Boot), endpoint du 8.5 : GET /indicateurs/volumes-par-categorie (C) | aucune du 7.6 | EF-RPT-06, RG-TYP-02 | PERIODE_INVALIDE (400), REPORTING_INDISPONIBLE (503) |
| supervision.js | ticketsARisque | SupervisionService.ticketsARisque | Q06 | PG-07, matrice 2.4, RG-ECH-01, RG-ECH-05, RG-ECH-06 | ACCES_REFUSE → AccesRefuseException ; CONDITION_NON_REMPLIE (équipe inexistante, PG-07) → ConditionNonRemplieException |
| supervision.js | ticketsDepasses | SupervisionService.ticketsDepasses | Q07 | PG-07, RG-ECH-05, RG-ECH-06 | ACCES_REFUSE ; CONDITION_NON_REMPLIE (équipe inexistante) |
| supervision.js | ticketsEnRetardDePriseEnCharge | SupervisionService.ticketsEnRetardDePriseEnCharge | Q08 | PG-07, RG-ECH-05, RG-ECH-06 | ACCES_REFUSE ; CONDITION_NON_REMPLIE (équipe inexistante) |
| supervision.js | ticketsEscalades | SupervisionService.ticketsEscalades | Q09 | PG-07, RG-ESC-07, EF-ESC-03 | ACCES_REFUSE ; CONDITION_NON_REMPLIE (équipe inexistante) |
| supervision.js | compterTicketsActifs | SupervisionService.compterTicketsActifs | Q10 | EF-SUP-04, RG-TIC-09 | ACCES_REFUSE ; CONDITION_NON_REMPLIE (équipe inexistante) |
| supervision.js | chargeParTechnicien | SupervisionService.chargeParTechnicien | Q11 | EF-SUP-03, EF-AFF-04, RG-AFF-06 | ACCES_REFUSE ; CONDITION_NON_REMPLIE (équipe inexistante) |
| supervision.js | ticketsValidationEchue | SupervisionService.ticketsValidationEchue | Q17 | EF-CLO-03, RG-CLO-07, T10 | ACCES_REFUSE ; CONDITION_NON_REMPLIE (équipe inexistante) |
| supervision.js | tableauSupervision | SupervisionService.tableauSupervision (SupervisionServlet) | Q06, Q07, Q08, Q09, Q10, Q11, Q17. Aucune requête du catalogue pour la file « Non affectés » | PG-07, EF-SUP-02 à 04, RG-ECH-01, RG-STA-06, RG-SLA-05, RG-CLO-07, DF-34, E8 | ACCES_REFUSE → AccesRefuseException (une équipe inconnue n'est pas refusée : elle produit un message, DF-34 B7) |
| supervision.js | surveillerChangements | Aucun : actualisation simulée entre onglets, sans équivalent serveur | aucune | DF-34 B9 | aucune |
| tickets.js | rechercher | TicketService.rechercher (TicketListeServlet) | Q03 (mes-demandes), Q05 (mes-tickets), Q04 (file-equipe) ou Q16 (tous), selon la vue | PG-03, EF-TIC-03 à 05, EF-AFF-02, RG-TIC-07, RG-AFF-08, RG-ECH-01, RG-ECH-05, RG-SLA-05 à 07, RG-STA-06, ENF-PER-02, DF-22, DF-28, DF-30 | ACCES_REFUSE (vue refusée au rôle) → AccesRefuseException |
| tickets.js | detail | TicketService.detail (TicketDetailServlet) | Q02, Q12, Q13, Q14 | PG-05, EF-TIC-06, RG-TIC-07, RG-COM-02, RG-COM-03, RG-INT-02, RG-INT-03, RG-INT-06, RG-INT-07, RG-TRA-02, RG-TRA-06, RG-STA-06, EF-SLA-02, EF-SLA-04, RG-SLA-05 à 07 | INTROUVABLE (inexistant ou hors périmètre) → IntrouvableException |
| tickets.js | formulaireDeclaration | TicketService.formulaireDeclaration (TicketCreationServlet, GET) | aucune | PG-04, RG-TYP-02, RG-REF-05, EF-QUA-03, RG-SLA-01, EF-TIC-07 | aucune |
| tickets.js | declarer | TicketService.declarer (TicketCreationServlet, POST) | aucune | T1, EF-TIC-01, EF-TIC-02, RG-TIC-01 à 04, RG-TRA-01, CU-02 | CONDITION_NON_REMPLIE avec un message par champ (RG-TIC-02, catégorie indisponible) → ValidationException proposé ; ROLE_NON_AUTORISE et CONDITION_NON_REMPLIE (RG-TIC-01, déclaration au nom d'un collaborateur) → AccesRefuseException, ConditionNonRemplieException |
| tickets.js | formulaireAction | TicketService.formulaireAction (TicketActionServlet, GET) | Q02 ; Q11 pour l'action affecter | PG-06, RG-TIC-07, RG-STA-01, RG-STA-06, RG-AFF-02, RG-AFF-09, T5, T14, CU-03, RG-INT-05, RG-VIO-03, RG-PRI-06, DF-33, DF-41 | INTROUVABLE et ACTION_INCONNUE → IntrouvableException (404) ; ACTION_NON_PERMISE → AccesRefuseException (403) |
| tickets.js | agir | TicketService.agir (TicketActionServlet, POST), qui délègue à la machine à états de service.regle | Q02 | T2 à T15, RG-TIC-07, RG-TIC-08, RG-STA-01, RG-STA-02, RG-TRA-01, et les conditions du domaine : RG-AFF-02, RG-AFF-09, RG-CLO-04, RG-CLO-07, RG-ESC-04, RG-ESC-05, RG-INT-05, RG-PRI-05, T5, T13 | ACTION_INCONNUE, INTROUVABLE → IntrouvableException ; VERSION_ABSENTE → ValidationException ; CONFLIT_VERSION → ConflitVersionException ; STATUT_INCOMPATIBLE → TransitionInterditeException ; ROLE_NON_AUTORISE, LIEN_ABSENT → AccesRefuseException ; CONDITION_NON_REMPLIE → ConditionNonRemplieException |
| tickets.js | commenter | TicketService.commenter (EchangeServlet) | Q02 | RG-COM-01 à 04, T7, RG-TRA-01, RG-TIC-07 | INTROUVABLE ; codes du domaine (STATUT_INCOMPATIBLE, ROLE_NON_AUTORISE, LIEN_ABSENT, CONDITION_NON_REMPLIE) → mêmes exceptions que agir |
| tickets.js | enregistrerIntervention | TicketService.enregistrerIntervention (EchangeServlet) | Q02 | RG-INT-01 à 03, RG-TRA-05, RG-TRA-01, RG-TIC-07 | INTROUVABLE ; codes du domaine (STATUT_INCOMPATIBLE, ROLE_NON_AUTORISE, LIEN_ABSENT, CONDITION_NON_REMPLIE) → mêmes exceptions que agir |
| tickets.js | surveillerChangements | Aucun : actualisation simulée entre onglets, sans équivalent serveur | aucune | DF-28 B10 | aucune |

### 2) Fonctions exportées

| Fichier | Fonction | Rôle (une phrase) | Destination Java (service.regle, dao requête nommée Qnn, web.vue objet de vue, util, ou Supprimée) |
|---|---|---|---|
| accueil.js | creerServiceAccueil | Fabrique de l'objet service, avec ses dépendances simulées injectées (magasin, serveur, horloge, changements). | Supprimée : remplacée par la classe AccueilService |
| activite.js | selectionnerActivite | Choisit les 20 derniers événements d'historique qui concernent le compte, plus les dépassements pour le responsable. | dao : requête de lecture sur historique_ticket, hors catalogue (à ajouter) ; tri et limite dans ActiviteService |
| activite.js | selectionnerPalette | Réunit les tickets des vues permises au rôle qui répondent au texte (8 au plus). | dao Q16, dans le périmètre de chaque vue ; cloisonnement dans ActiviteService |
| activite.js | creerServiceActivite | Fabrique de l'objet service. | Supprimée : remplacée par la classe ActiviteService |
| comptes.js | controlerChangementMotDePasse | Contrôle les champs de PG-13 (mot de passe actuel, RG-REF-02, différence avec l'actuel, confirmation) et rend un message par champ. | service.regle (contrôle du mot de passe) ; la comparaison passera par l'empreinte BCrypt (util) |
| comptes.js | creerServiceComptes | Fabrique de l'objet service. | Supprimée : remplacée par la classe CompteService |
| demonstration.js | creerServiceDemonstration | Fabrique du service du panneau de démonstration. | Supprimée |
| rapports.js | texteTaux | Met un taux en forme (« 82,9 % ») ou rend « — ». | web.vue (mise en forme des objets de vue de RapportServlet) |
| rapports.js | texteDelai | Met un délai en minutes en forme (« 10 h 12 ») ou rend « — ». | web.vue |
| rapports.js | vueSynthese | Transforme la réponse de /indicateurs/synthese en compteurs et mesures affichables. | web.vue : objet de vue de la synthèse |
| rapports.js | vuePriorites | Ajoute libellés et textes aux lignes de /indicateurs/sla-par-priorite. | web.vue |
| rapports.js | vueRespect | Somme des résolus dans le délai et hors délai de /indicateurs/sla-par-priorite ; centre = `tauxRespectResolution` de /indicateurs/synthese, repris tel quel (aucun taux recalculé), pour l'anneau de la synthèse (refonte R9). | web.vue |
| rapports.js | vueARisque | Ajoute libellés, échéance et temps restant en texte aux lignes de /tickets/a-risque. | web.vue |
| rapports.js | vueVolumes | Ajoute le libellé du type et la part en texte aux lignes des volumes par catégorie. | web.vue |
| rapports.js | creerServiceRapports | Fabrique du client du reporting (délai et minuterie injectables). | Supprimée : remplacée par la classe RapportService (client HTTP) |
| referentiels.js | selectionnerUtilisateurs | Filtre les comptes par rôle et par état, puis les trie par rôle et par nom. | dao : requête UtilisateurDao par rôle et état, hors catalogue |
| referentiels.js | selectionnerEquipes | Filtre les équipes par état. | dao : requête EquipeDao par état, hors catalogue |
| referentiels.js | selectionnerCategories | Filtre les catégories par état, puis les trie par type et par nom. | dao : requête CategorieDao par état, hors catalogue |
| referentiels.js | filtresComptes | Nettoie les paramètres GET de PG-09 (rôle, état, page) : une valeur inconnue devient absente. | web.vue : objet de formulaire des filtres |
| referentiels.js | ticketsActifsTechnicien | Compte les tickets Affecté, En cours, En attente et Rouvert d'un technicien (RG-AFF-06, RG-AFF-07). | dao Q11, limitée à un technicien (ou comptage dédié) |
| referentiels.js | blocagesEquipe | Compte les techniciens actifs, les tickets actifs et les catégories actives d'une équipe (RG-REF-06). | dao : trois comptages hors catalogue ; décision dans service.regle |
| referentiels.js | messageChargeTechnicien | Rédige le refus RG-AFF-07 avec le nombre de tickets actifs. | service : message de ConditionNonRemplieException ou de ValidationException |
| referentiels.js | lignesBlocagesEquipe | Rédige une ligne par motif de blocage d'une équipe, avec la façon de le lever. | service : blocages portés par ConditionNonRemplieException |
| referentiels.js | vueCompte | Construit l'objet de vue d'un compte, sans mot de passe. | web.vue : CompteVue |
| referentiels.js | creerServiceReferentiels | Fabrique de l'objet service. | Supprimée : remplacée par la classe ReferentielService |
| reporting.js | estJourValide | Dit si une chaîne « AAAA-MM-JJ » est une date qui existe. | util, dans A (contrôle de la période avant l'appel) et dans B |
| reporting.js | jourTunis | Donne le jour civil d'un instant à Tunis. | util (java.time, ZoneId Africa/Tunis), dans A et dans B |
| reporting.js | decalerJour | Décale un jour de n jours. | util (LocalDate.plusDays), dans A et dans B |
| reporting.js | joursPeriode | Compte les jours d'une période, bornes comprises. | util (ChronoUnit.DAYS), dans A et dans B |
| reporting.js | debutJourTunis | Donne l'instant UTC de minuit, heure de Tunis, pour un jour donné. | Application B : util (LocalDate.atStartOfDay(zone)) |
| reporting.js | bornesPeriode | Donne les bornes de la période : début inclus, lendemain de la fin exclu. | Application B : util |
| reporting.js | periodeParDefaut | Donne la période par défaut, des trente derniers jours jusqu'à aujourd'hui. | util, dans A et dans B |
| reporting.js | controlerPeriode | Contrôle la période (dates valides, ordre, 366 jours au plus) et rend valeurs et erreurs. | A : web.vue, objet de formulaire de RapportServlet ; B : validation des paramètres du contrôleur (400) |
| reporting.js | taux | Calcule un taux arrondi à une décimale, ou null sans dénominateur (8.6). | Application B : service |
| reporting.js | moyenne | Calcule une moyenne arrondie à la minute, ou null sans valeur (8.6). | Application B : service |
| reporting.js | calculerSynthese | Calcule l'objet de /indicateurs/synthese pour une période. | Application B : service et requêtes de B |
| reporting.js | calculerSlaParPriorite | Calcule le respect de la résolution par priorité pour une période. | Application B : service et requêtes de B |
| reporting.js | calculerVolumes | Calcule les volumes de tickets créés par catégorie et par type, avec leur part. | Application B : service et requêtes de B |
| reporting.js | creerServiceReporting | Fabrique de l'application B simulée. | Supprimée : l'application B est un projet Spring Boot séparé |
| selections.js | nomComplet | Rend le nom affiché d'un compte : prénom puis nom. | web.vue (ou méthode getNomComplet de l'entité Utilisateur, paquet domaine) |
| selections.js | vuePersonne | Construit l'objet de vue d'une personne (identifiant, nom complet, rôle, service), ou null. | web.vue : PersonneVue |
| selections.js | chargesTechniciens | Calcule la charge de chaque technicien actif : comptes par statut, total, et parmi eux à risque et dépassés. | dao Q11. À trancher : les colonnes « à risque » et « dépassés » demandent :maintenant, que Q11 ne prévoit pas (:statuts seulement) |
| supervision.js | selectionnerEscalades | Choisit les tickets escaladés, du plus ancien au plus récent. | dao Q09 |
| supervision.js | selectionnerRetardPriseEnCharge | Choisit les tickets Nouveau ou Affecté dont l'échéance de prise en charge est dépassée. | dao Q08 |
| supervision.js | selectionnerARisque | Choisit les tickets actifs à risque, par échéance croissante. | dao Q06 |
| supervision.js | selectionnerDepasses | Choisit les tickets actifs dont l'échéance de résolution est dépassée. | dao Q07 |
| supervision.js | selectionnerNonAffectes | Choisit les tickets Nouveau, par échéance de prise en charge. | dao : requête hors catalogue (même sélection que la liste « tous » limitée au statut Nouveau) |
| supervision.js | selectionnerValidationsEchues | Choisit les tickets résolus dont le délai de validation est échu. | dao Q17 (:limite calculée par le service) |
| supervision.js | compterActifs | Compte les tickets actifs par statut et par priorité, zéros compris. | dao Q10 |
| supervision.js | croiserActifs | Construit le tableau croisé statut × priorité, avec ses totaux et le lien de chaque case vers la liste. | dao Q10 pour les nombres ; web.vue pour le tableau et ses adresses |
| supervision.js | graphiquesSupervision | Graphiques de la supervision (refonte 9 écrans) sur le périmètre filtré : taux de respect de la résolution par jour des 7 derniers jours (tauxRespectParJour, null pour un jour sans résolution) et tickets actifs par équipe (actifsParEquipe), avec les noms d'équipe. | metier.service.SupervisionService (fonctions pures du domaine) ; dao pour les tickets du périmètre |
| supervision.js | adresseSupervision | Assemble l'adresse de la supervision avec l'équipe, la file entière et l'ancre. | web.vue (ou c:url dans la JSP) |
| supervision.js | creerServiceSupervision | Fabrique de l'objet service. | Supprimée : remplacée par la classe SupervisionService |
| tickets.js | refus | Construit un refus { code, regle, message, champs }. | service : constructeur de MetierException et de ses sous-classes |
| tickets.js | compteConnecte | Relit le compte connecté et refuse un compte absent ou désactivé (RG-REF-04). | service : contrôle commun en tête de chaque méthode (lecture par identifiant), SessionInvalideException |
| tickets.js | versSaisieLocale | Convertit un instant UTC en valeur de champ datetime-local, heure de Tunis. | util (java.time, Africa/Tunis), utilisé par web.vue |
| tickets.js | depuisSaisieLocale | Convertit une valeur datetime-local, heure de Tunis, en instant UTC, ou null si la valeur est illisible. | util, appelé par l'objet de formulaire (web.vue) de EchangeServlet |
| tickets.js | vueTicket | Construit la ligne d'un ticket : libellés, états SLA et temps restants calculés à l'instant donné. | web.vue : TicketLigneVue, remplie par le service à partir de service.regle (états SLA) |
| tickets.js | presenterActions | Garde les actions permises de PG-06 et ajoute à chacune son libellé et ses indicateurs (sans champ, complémentaire). | web.vue : ActionVue, à partir de la machine à états (service.regle) |
| tickets.js | texteConsequence | Rédige la conséquence d'une action en une phrase, selon la transition et le ticket. | web.vue (texte de la page d'action) |
| tickets.js | texteTransfertAffectation | Rédige le complément affiché quand le technicien choisi est d'une autre équipe (RG-AFF-02). | web.vue (texte de la JSP) |
| tickets.js | saisieAction | Convertit la saisie de PG-06 en types du domaine (identifiants, note, champs vides de la requalification). | web.vue : objet de formulaire de TicketActionServlet |
| tickets.js | texteConstat | Rédige le constat d'un engagement (refonte R10 : « Respecté, pris en charge le 11/12/2026 09:12 », instant du constat en date-heure, ENF-ERG-07). | web.vue |
| tickets.js | selectionnerTickets | Applique la sélection d'une vue de PG-03 (périmètre, filtres, recherche, tri), sans pagination. | dao Q03, Q04, Q05 ou Q16 selon la vue, avec les filtres facultatifs ; normalisation des filtres dans web.vue |
| tickets.js | messagesDeclaration | Traduit les erreurs du domaine en messages de PG-04, un par champ. | web.vue (messages près des champs) ou service (champs de ValidationException) |
| tickets.js | controlerDeclaration | Contrôle la saisie dans la page, avec les mêmes règles et les mêmes textes que le service. | Script de la page, côté navigateur, facultatif ; le contrôle qui fait foi est dans service.regle |
| tickets.js | texteDeclaration | Rédige le message de confirmation d'une déclaration : référence, priorité, échéances. | web.vue : message flash de TicketCreationServlet |
| tickets.js | creerServiceTickets | Fabrique de l'objet service. | Supprimée : remplacée par la classe TicketService |

## C4. Sort de chaque fichier JavaScript et CSS

Sorts : **Garder** (servi tel quel par l'application A sous /ressources) ; **Adapter** (gardé, mais ses données viennent de la page rendue par la JSP ou de l'API) ; **Remplacer** (une servlet, un filtre, un service Java ou une JSP fait son travail) ; **Supprimer** (propre à la maquette). Chemins relatifs à `src/main/webapp/ressources/`.

Dossiers entiers : `js/maquette/` et `css/maquette/` → Supprimer (chaque fichier est détaillé ci-dessous) ; `helpdesk-web/outils-maquette/` → Supprimer (jamais dans le WAR ; la recette et l'audit restent utiles pour rejouer les TF sur l'application A en changeant l'adresse de base) ; `helpdesk-web/package.json` → Supprimer au passage à Maven (pom.xml) ; `src/test/js/` → Remplacer par les tests JUnit 5 des calculs (10.3), sauf les tests des modules gardés.

### Feuilles de style

| Fichier | Sort | Justification |
|---|---|---|
| css/principal.css | Garder | Feuille d'entrée unique incluse par l'en-tête commun ; importe les autres |
| css/jetons.css | Garder | Jetons de design (couleurs, espacements, focus ; épaisseurs de trait `--epaisseur-contour`, `--epaisseur-repere`, `--epaisseur-filet`, refonte R6) ; aucune donnée |
| css/polices.css | Garder | Polices locales sous /ressources/polices ; aucune ressource externe |
| css/base.css | Garder | Typographie et éléments de base ; coupure des lignes équilibrée (`text-wrap: balance` pour titres et libellés courts, `pretty` pour les textes, refonte R6 : jamais un mot seul en dernière ligne) |
| css/gabarit.css | Garder | En-tête, menu, tiroir, zone de messages, pied : mêmes classes dans entete.jspf et pied.jspf |
| css/composants/activite.css | Garder | Fil d'activité de l'en-tête |
| css/composants/avatar.css | Garder | Initiales de l'utilisateur |
| css/composants/bouton.css | Garder | Boutons |
| css/composants/champ.css | Garder | Champs, libellés, erreurs près des champs |
| css/composants/choix.css | Garder | Cases et boutons radio |
| css/composants/chronologie.css | Garder | Ligne de temps (rail, point, date, texte) de l'historique de la fiche (refonte R7) |
| css/composants/dialogue.css | Garder | Dialogues natifs |
| css/composants/entete-outils.css | Garder | Outils de l'en-tête (recherche, activité, thème) |
| css/composants/etats.css | Garder | États vides, chargement, indisponibilité |
| css/composants/frise.css | Garder | Frise du cycle de vie de la fiche (DF-52), sortie de pages/fiche-ticket.css à la refonte R7 ; mêmes classes et attributs data-etat écrits par la JSP |
| css/composants/graphique-barres.css | Garder | Barres de répartition |
| css/composants/graphique.css | Garder | Cartes de graphique, courbe, colonnes groupées (refonte R10) et anneau (refonte R7) ; tons porteurs de sens seulement |
| css/composants/icone.css | Garder | Icônes du sprite |
| css/composants/jauge.css | Garder | Jauge d'échéance SLA |
| css/composants/menu.css | Garder | Menu « Autres actions » ; menu « … » d’une ligne (refonte R7) |
| css/composants/notification.css | Garder | Notifications passagères |
| css/composants/onglets.css | Garder | Onglets de la fiche ; onglets en pastilles avec compteur (refonte R7) |
| css/composants/pagination.css | Garder | Pagination en liens GET |
| css/composants/palette.css | Garder | Palette Ctrl+K |
| css/composants/panneau.css | Garder | Panneaux et indicateurs (refonte R1) ; surface de panneau et encart à filet déclarés une seule fois pour les blocs des pages qui en ont le rôle (refonte R6) |
| css/composants/pastille.css | Garder | Pastilles statut, priorité, état SLA, temps SLA (refonte R7 : points de couleur porteurs de sens) ; classes `pastille-sla-<code>` écrites par la JSP |
| css/composants/tableau.css | Garder | Tableaux de listes |
| css/pages/accueil.css | Garder | PG-02 |
| css/pages/action-ticket.css | Garder | PG-06 |
| css/pages/administration.css | Garder | PG-09 à PG-12 |
| css/pages/fiche-ticket.css | Garder | PG-05 |
| css/pages/liste-tickets.css | Garder | PG-03 |
| css/pages/nouveau-ticket.css | Garder | PG-04 |
| css/pages/profil.css | Garder | PG-13 |
| css/pages/rapports.css | Garder | PG-08 |
| css/pages/supervision.css | Garder | PG-07 |
| css/maquette/panneau.css | Supprimer | Panneau de démonstration |
| css/maquette/styleguide.css | Supprimer | Page /styleguide, outil de la maquette |

### Scripts

| Fichier | Sort | Justification |
|---|---|---|
| js/app.js | Adapter | Point d'entrée gardé ; retirer le chargement de maquette/gabarit.js et du panneau ; les contrôleurs de page ne gardent que les comportements (voir pages/) |
| js/composants/bouton.js | Garder | Bascule aria-pressed, état « en cours » d'un bouton d'envoi |
| js/composants/champ.js | Garder | Compteur de caractères des zones de texte ; bouton « Afficher le mot de passe » (aria-pressed, refonte R7) |
| js/composants/dialogue.js | Garder | Dialogue modal : focus gardé, Échap, retour au déclencheur (DF-38) |
| js/composants/graphique-anneau.js | Adapter | Anneau de parts (refonte R7) : la JSP écrit la légende (c:forEach, c:out) et la valeur du centre ; le script ne garde que le calcul des arcs et des pourcentages entiers (fonctions pures) |
| js/composants/graphique-barres.js | Adapter | Les barres sont écrites par la JSP (c:forEach) ; le script ne garde que la mise à l'échelle |
| js/composants/graphique-colonnes.js | Supprimer | Colonnes groupées de l'accueil (refonte R10) : la JSP écrit la légende, les colonnes (c:forEach, hauteur en style calculée par l'objet de vue, comme `hauteursColonnes`) et le tableau des valeurs |
| js/composants/graphique-courbe.js | Adapter | Courbe d'une ou deux séries (refonte R7) : la JSP écrit la légende et le tableau des valeurs (c:forEach) ; le script ne garde que le tracé (interpolation monotone, fonctions pures). Refonte R10 : plus utilisée par l'accueil (colonnes groupées), seulement par le styleguide |
| js/composants/icone.js | Garder | Icônes créées par les scripts gardés ; la JSP écrit les `<svg><use>` directement |
| js/composants/jauge.js | Garder | Lit les attributs data-* posés par la JSP (valeurs déjà calculées par le service) ; aucune règle |
| js/composants/menu.js | Garder | Menu déroulant ARIA « menu button » |
| js/composants/notification.js | Garder | Notifications passagères ; seule lecture de l'heure réelle admise hors maquette (minuterie d'affichage) |
| js/composants/onglets.js | Garder | Onglets ARIA de la fiche et du profil (refonte R9 : les flèches sautent un onglet masqué) |
| js/composants/pagination.js | Adapter | Les liens de page sont écrits par la JSP à partir de l'objet de vue ; `pagesAffichees` peut être reprise côté Java (web.vue) |
| js/composants/palette.js | Garder | Comportement de la palette (combobox, clavier) |
| js/composants/pastille.js | Adapter | La JSP écrit les pastilles (libellé du service, classe `pastille-<famille>-<code>`) ; le script ne sert plus qu'aux blocs construits côté client (fil, palette) |
| js/composants/raccourcis.js | Garder | Raccourcis clavier (DF-37, WCAG 2.1.4) ; aucune donnée |
| js/composants/tableau.js | Adapter | Le tri est fait par le serveur (lien GET) ; le script garde aria-sort et la ligne vide |
| js/composants/theme.js | Garder | Thème clair ou sombre, préférence du navigateur |
| js/domaine/cycle-de-vie.js | Remplacer | Machine à états, `service.regle` (MachineEtats, transitions T1 à T15, RG-STA-*) ; `etapesDuCycle` (frise DF-52) devient une méthode de l'objet de vue de la fiche |
| js/domaine/enumerations.js | Adapter | Énumérations Java du paquet `domaine` (5.4) ; le fichier reste servi pour l'aperçu de priorité (libellés) et les pastilles construites côté client |
| js/domaine/permissions.js | Remplacer | Contrôles d'accès au ticket dans les services (`service.regle`), table d'accès dans AuthentificationFilter |
| js/domaine/priorite.js | Garder | Aperçu indicatif de la priorité pendant la saisie (PG-04, PG-06 requalifier, DF-31) ; la priorité affichée reste indicative : le service Java la recalcule (CalculateurPriorite, RG-PRI-03) et seule sa valeur est enregistrée |
| js/domaine/reference.js | Remplacer | Format TK-AAAA-NNNNNN généré par le service de création (RG-TIC-03) |
| js/domaine/sla.js | Remplacer | Calculateur d'échéances et d'états SLA (`service.regle`, RG-SLA-*, RG-ECH-*), seul endroit où ajouter les heures ouvrées (EF-SLA-06, DF-44) |
| js/domaine/validation.js | Remplacer | Contrôles de format dans les objets de formulaire (`web.vue`), règles dans les services ; mêmes messages |
| js/maquette/changements.js | Supprimer | Signal d'actualisation entre onglets, sans équivalent serveur |
| js/maquette/donnees/jeu-demonstration.js | Remplacer | Script SQL 04_demonstration.sql (10.2) |
| js/maquette/donnees/magasin.js | Remplacer | JPA (Hibernate) et PostgreSQL : DAO du paquet `dao`, requêtes nommées Q01 à Q17 |
| js/maquette/gabarit.js | Remplacer | Rendu selon la session par la JSP (c:if sur le rôle, c:out) et filtre de session par AuthentificationFilter |
| js/maquette/garde.js | Remplacer | AuthentificationFilter (table d'accès du 7.3) |
| js/maquette/horloge.js | Remplacer | Heure du serveur (`Instant.now()` dans les services, RG-TRA-05) |
| js/maquette/panneau-demonstration.js | Supprimer | Panneau de démonstration |
| js/maquette/serveur.js | Remplacer | Appels réels : requêtes HTTP vers les servlets ; latence et pannes simulées disparaissent |
| js/maquette/services/accueil.js | Remplacer | AccueilService (voir C3) |
| js/maquette/services/activite.js | Remplacer | ActiviteService (fil sur l'historique, palette par Q16) |
| js/maquette/services/comptes.js | Remplacer | CompteService (Q01, BCrypt) |
| js/maquette/services/demonstration.js | Supprimer | Service du panneau de démonstration |
| js/maquette/services/rapports.js | Remplacer | Client HTTP de l'application B dans RapportServlet ou RapportService (délai de 3 s) |
| js/maquette/services/referentiels.js | Remplacer | ReferentielService et UtilisateurService |
| js/maquette/services/reporting.js | Remplacer | Application B (Spring Boot, lecture seule), contrat du 8.5 et définitions du 8.6 |
| js/maquette/services/selections.js | Remplacer | Requête Q11 et objets de vue d'une personne |
| js/maquette/services/supervision.js | Remplacer | SupervisionService (Q06 à Q11, Q17) |
| js/maquette/services/tickets.js | Remplacer | TicketService (Q02 à Q05, Q12 à Q14, Q16) |
| js/maquette/session.js | Remplacer | HttpSession : utilisateur connecté, message à afficher une fois, expiration de 30 minutes |
| js/maquette/styleguide.js | Supprimer | Contrôleur de /styleguide |
| js/noyau/adresse.js | Adapter | `filtresDeListe`, `adresseDeListe`, `nettoyerRetour` deviennent du code Java (`web.vue`) qui construit les adresses des objets de vue ; le fichier n'est plus utile qu'aux scripts gardés qui naviguent (palette) |
| js/noyau/contraste.js | Supprimer | Calcul du contraste pour le styleguide et les tests |
| js/noyau/format.js | Remplacer | Formatage Java côté serveur (jj/mm/aaaa hh:mm, Africa/Tunis, durées en heures et minutes), règle 4 des JSP ; coupure des adresses électroniques (segmentsAdresseElectronique ; segmentsApresArobase pour le profil, refonte R10 : coupure après « @ » seulement) : segments préparés par l'objet de vue, un `<c:out>` par segment |
| js/noyau/messages.js | Remplacer | Message en session affiché une fois par messages.jspf ; le script ne garde que la mise au point du focus |
| js/noyau/preferences.js | Garder | Préférences du navigateur (thème, fil lu, raccourcis), clés « helpdesk-preferences: » ; elles survivent telles quelles dans l'application A (DF-37) |
| js/pages/accueil.js | Remplacer | AccueilServlet et accueil.jsp ; plus de rendu côté client |
| js/pages/admin-categories.js | Remplacer | AdminReferentielServlet et admin/categories.jsp |
| js/pages/admin-equipes.js | Remplacer | AdminReferentielServlet et admin/equipes.jsp |
| js/pages/admin-politiques-sla.js | Remplacer | AdminReferentielServlet et admin/politiques-sla.jsp |
| js/pages/admin-utilisateurs.js | Remplacer | AdminUtilisateurServlet et admin/utilisateurs.jsp ; garder l'affichage du champ équipe selon le rôle choisi (comportement, sans règle) |
| js/pages/administration.js | Remplacer | Vue choisie par le paramètre action dans la servlet (c:if sur data-vue-action) |
| js/pages/connexion.js | Remplacer | ConnexionServlet (POST /connexion) et connexion.jsp |
| js/pages/deconnexion.js | Remplacer | ConnexionServlet (POST /deconnexion) : invalidation de la session puis redirect |
| js/pages/erreur.js | Garder | Reprend le titre de la variante dans l'onglet ; la variante est choisie par le code HTTP (error-page) |
| js/pages/fil-activite.js | Adapter | Comportement gardé (ouverture, « lu » par preferences.js) ; les événements viennent de la page (attribut `activite` placé par chaque servlet, fragment entete.jspf) au lieu du service simulé |
| js/pages/gabarit.js | Garder | Tiroir du menu sous 768 px, comportements communs du gabarit |
| js/pages/palette-commandes.js | Adapter | Commandes de navigation gardées ; la recherche de tickets passe par la liste (GET /app/tickets?q=…, Q16) au lieu du service simulé |
| js/pages/profil.js | Remplacer | ProfilServlet et profil.jsp |
| js/pages/rapports.js | Remplacer | RapportServlet et rapports.jsp ; plus de rendu côté client |
| js/pages/supervision.js | Remplacer | SupervisionServlet et supervision.jsp ; garder seulement l'ouverture d'une file à son ancre |
| js/pages/tickets-action.js | Adapter | TicketActionServlet et tickets/action.jsp font le travail ; le script garde l'aperçu indicatif de la priorité de « Requalifier » et l'affichage conditionnel des champs |
| js/pages/tickets-detail.js | Remplacer | TicketDetailServlet et EchangeServlet ; tickets/detail.jsp ; onglets par composants/onglets.js |
| js/pages/tickets-liste.js | Remplacer | TicketListeServlet et tickets/liste.jsp ; filtres en GET |
| js/pages/tickets-nouveau.js | Adapter | TicketCreationServlet et tickets/nouveau.jsp ; le script garde l'aperçu indicatif de la priorité (domaine/priorite.js) ; le serveur recalcule |

## C5. Ordre d'intégration conseillé

Chaque lot est livrable seul : ses pages fonctionnent de bout en bout (servlet, service, DAO, JSP) avant de passer au suivant. Les tests de recette (outils-maquette/recette/matrice-tests.md, scenarios.md) se rejouent sur l'application A ; les tests unitaires des calculs (10.3) passent en JUnit 5 dès le lot 1, car le domaine est commun à tous les lots.

| Lot | Contenu | Pages | Servlets, filtres, services | Validé dans l'application A par |
|---|---|---|---|---|
| 1. Gabarit et connexion | entete.jspf, pied.jspf, messages.jspf ; connexion, déconnexion, accueil minimal, pages d'erreur ; persistence.xml, DemarrageListener, EncodageFilter, AuthentificationFilter | PG-01, PG-14, PG-02 (squelette) | ConnexionServlet, CompteService (Q01, BCrypt) | TF-01, TF-02, TF-03, TF-26, TF-30 ; SD-4 (accès refusé, empreinte BCrypt) ; table d'accès des contrôles transverses |
| 2. Liste et fiche | Liste et ses quatre vues, déclaration, fiche, commentaires et interventions ; accueil complet | PG-03, PG-04, PG-05, PG-02 | TicketListeServlet, TicketCreationServlet, TicketDetailServlet, EchangeServlet, AccueilServlet ; TicketService (Q02 à Q05, Q12 à Q14, Q16), AccueilService (Q10) | TF-04, TF-05, TF-06, TF-07, TF-15, TF-27, TF-28, TF-29 ; SD-4 (ticket d'autrui, balise de script) |
| 3. Actions | Page d'action et les transitions T2 à T15, versions (RG-TIC-08) | PG-06 | TicketActionServlet ; TicketService.agir, machine à états, Q11 pour l'affectation | TF-08 à TF-14, TF-16 à TF-20, TF-33 à TF-36 ; SD-1, SD-3 |
| 4. Supervision | Files, compteurs, charge, politiques en lecture | PG-07 | SupervisionServlet ; SupervisionService (Q06 à Q11, Q17) | TF-21, TF-22 ; SD-2 (files à risque et dépassés) |
| 5. Administration | Comptes, équipes, catégories, politiques SLA | PG-09 à PG-12 | AdminUtilisateurServlet, AdminReferentielServlet ; UtilisateurService, ReferentielService (Q15) | TF-23, TF-24, TF-25 ; SD-2 (modification d'une politique) |
| 6. Rapports | Client HTTP de l'application B, délai de 3 s | PG-08 | RapportServlet ; application B (8.5, 8.6) | TF-31, TF-32 ; SD-6 |
| 7. Profil | Fiche en lecture, changement de mot de passe | PG-13 | ProfilServlet ; CompteService.changerMotDePasse | cas node:test « changerMotDePasse : succès, une écriture, signal, session conservée, reconnexion avec le nouveau » (maquette-profil-activite.test.mjs), à reprendre en test manuel ou JUnit |

Les améliorations de l'étape 15 (fil d'activité, palette, raccourcis, thème) arrivent avec le lot 2 pour le thème et les raccourcis (scripts gardés), et après le lot 7 pour le fil et la palette (scripts à adapter, C4).

## C6. Écarts connus entre la maquette et l'application A

| Écart | Maquette | Application A | Exigence |
|---|---|---|---|
| Mots de passe | En clair dans le jeu de données (`utilisateurs[].motDePasse`, mot de passe commun `Demo2026`) | Empreinte BCrypt (jBCrypt, coût 12) dans `mot_de_passe_hash` ; jamais réaffichée | ENF-SEC-01, TF-26, E10 |
| Données | Document JSON dans le stockage local de chaque navigateur ; deux navigateurs ont deux jeux de données | Base PostgreSQL 16 partagée par A et B, JPA (Hibernate) en mode validation | 7.5, D-08 |
| Jeu de démonstration | Recréé par le panneau, dates relatives au chargement | Script 04_demonstration.sql, mêmes dates relatives | 10.2 |
| Actualisation entre onglets | Signal BroadcastChannel (maquette/changements.js) et rafraîchissement automatique toutes les 30 s | Aucun rafraîchissement automatique : la page est recalculée à chaque requête (« calculé à l'affichage ») | RG-ECH-01, PG-07 |
| Session | sessionStorage, une session par onglet, expiration de 30 min sur l'heure réelle | HttpSession, cookie de session partagé par les onglets d'un navigateur, expiration de 30 min | EF-AUT-04, ENF-SEC-06 |
| Contrôle d'accès | Garde et filtre de session simulés dans le navigateur ; aucune protection réelle | AuthentificationFilter sur /app/*, contrôle de lien dans les services | EF-AUT-03, ENF-SEC-03, 7.3 |
| Jeton CSRF | Absent | CsrfFilter (complémentaire) sur les POST de /app/* | 7.3 |
| Transactions | Une écriture unique du document (tout ou rien) | Transaction JPA par opération métier, annulation sur toute exception | E8, ENF-FIA-01, TF-29 |
| Concurrence | Champ version comparé par le service simulé | Attribut @Version sur Ticket, conflit -> message de RG-TIC-08 | RG-TIC-08, TF-10 |
| Instant courant | Heure du navigateur décalable par le panneau (horloge de démonstration) | Heure du serveur | RG-TRA-05 |
| Fuseau | Formatage Africa/Tunis dans le navigateur (noyau/format.js) | Objets de vue formatés côté Java en Africa/Tunis | ENF-ERG-07, règle 4 des JSP |
| Pannes | Pannes « Serveur », « Rapports », « Rapports lents » simulées | Indisponibilité réelle de la base ou de B ; page 500 réservée à l'erreur inattendue | ENF-ERG-03, ENF-FIA-04, PG-14 |
| Application B | Simulée dans le navigateur (maquette/services/reporting.js), mêmes champs JSON | Spring Boot, Spring Data JPA, compte helpdesk_lecture en lecture seule | 8.5, 8.6, ENF-SEC-11, TF-32, E11 |
| API REST de A | Absente | Jersey 3.1 avec Jackson, ApiAuthentificationFilter | EF-API-*, SD-5, E9 |
| Requêtes | Sélections en JavaScript qui reproduisent Q01 à Q17 | JPQL à paramètres nommés, requêtes nommées | 7.6, ENF-SEC-04, TF-28 |
| Moteur de surveillance | Absent ; la clôture d'office par le responsable existe | Tâche de fond lancée par DemarrageListener, s'il est réalisé | EF-ESC-05, EF-CLO-04, DF-08, DF-44 |
| Heures ouvrées | Non réalisées ; temps calendaire continu | À ajouter dans le calculateur d'échéances, seul endroit concerné | EF-SLA-06, RG-SLA-08, H-06, DF-44 |
| Politiques SLA et responsable | Page 403 pour le responsable ; lecture des politiques sur la supervision | Identique | PG-12, PG-07, 2.4, DF-44 |
| Journal des erreurs | Écriture dans la console du navigateur avant la page 500 | Journalisation côté serveur, aucune trace affichée | PG-14, ENF-SEC-09 |
| Préférences | Stockage local du navigateur (thème, fil lu, raccourcis) | Identique : le script est gardé | DF-37 |
| Pages propres à la maquette | /styleguide, panneau de démonstration | Absents | — |

## Points à reprendre à l'intégration

Constats du relevé : ce que la maquette fait dans le navigateur et que l'application A doit porter autrement. Aucun ne change une règle.

| Point | Constat dans la maquette | À faire dans l'application A |
|---|---|---|
| Paramètre `retour` | Les formulaires de connexion, de « M'attribuer », du commentaire, de l'intervention et des actions sans champ ne l'envoient pas : le script le relit dans l'adresse affichée | Champ caché `retour` dans chaque formulaire, nettoyé côté serveur comme `nettoyerRetour` (chemin local sous /app/, jamais la fiche) |
| Formulaires d'administration | Les POST de PG-09 à PG-12 n'ont pas de champ `id`, `action` ni `priorite` : le script les lit dans l'adresse | Champs cachés, ou `action` du formulaire avec la requête (`?id=…&action=…`) |
| Version du ticket | Champ caché `versionAttendue` ; un conflit affiche « Ce ticket a été modifié, rechargez la fiche. » ; commentaires et interventions ne sont pas versionnés (DF-18) | Même nom de paramètre ; `@Version` sur Ticket ; ConflitVersionException traduite en ce message |
| Valeurs calculées dans la page | Entrée active du menu (`aria-current`), adresse de fiche des lignes, classe CSS des pastilles, texte de la période et barres des rapports, nombre de tickets à risque de PG-08 | Champs à ajouter aux objets de vue Java (règle 4 des JSP) |
| Rafraîchissement | Liste, fiche et supervision se recalculent toutes les 30 s et au signal d'un autre onglet | Aucun : la page est recalculée à chaque requête |
| Requêtes hors catalogue | La charge par technicien (Q11) compte aussi les tickets à risque et dépassés, qui demandent l'instant courant ; le fil d'activité et la file « Non affectés » n'ont pas de requête au 7.6 | Paramètre `:maintenant` ajouté à Q11 ou calcul dans le service ; requêtes nommées supplémentaires à déclarer et documenter |
| Délai de l'application B | Le délai de 3 s couvre l'ensemble des appels de PG-08 | Délai de connexion et de lecture du client HTTP ; message « Service de reporting indisponible » dès qu'un appel échoue |
| Fonctions complémentaires masquées | `agir` exécute une action complémentaire envoyée à la main même réglage décoché (DF-06 masque, n'interdit pas) | Sans objet si les fonctions C sont réalisées ; sinon, refuser l'action dans le service |
