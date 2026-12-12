# Refonte 9 écrans — 01. Correspondance référence / existant

Clés : **Reproduire**, **Adapter**, **Exclure**, **Défaut D-xx** (03-decisions.md). Les faits sur
l'existant viennent de 00-audit.md (renvois 5a à 5n). Les vues sont dans
`helpdesk-web/src/main/webapp/WEB-INF/vues`, les contrôleurs dans `ressources/js/pages`.

## Écran 1 — Page de connexion (PG-01, connexion.html, pages/connexion.js)

| Élément de la référence | Existant | Clé | Raison |
|---|---|---|---|
| Deux colonnes : panneau marine ≈ 52 %, formulaire blanc, courbe bleue en haut à droite | `.connexion-vitrine`, `.connexion-marque` (gabarit.css), dès 1 024 px | Reproduire | courbe décorative `aria-hidden` |
| Signe + « HelpDesk SLA » + « IT Service Management » | `.entete-nom` | Reproduire | sous-titre ajouté (D-06) |
| Accroche, phrase, trois points à icône | `.connexion-accroche`, `.connexion-points` | Reproduire la disposition | libellés actuels gardés là où la référence n'est pas vraie (liste en phase 2) |
| Illustration ordinateur et bouclier | SVG plat `.connexion-illustration` | Adapter | plat, sans 3D (section 4) |
| « Connexion », « Accédez à votre espace HelpDesk » | h1 et intro | Reproduire | |
| Champs à icône, œil | champs avec libellés visibles, bouton œil existant | Adapter | libellés visibles (ENF-ACC) |
| « Se connecter → » pleine largeur | `.connexion-bouton` | Reproduire | |
| « Se souvenir de moi », « Mot de passe oublié ? » | — | Exclure | hors cahier ; H-04 (aucun serveur de messagerie) |
| « ou » + « Se connecter avec GitHub » | — | Exclure | aucune fonction |
| Pied « HelpDesk SLA • ESEN Manouba 2026-2027 » | pied.html | Reproduire | sans numéro de version (l'application n'en affiche pas) |

## Écran 2 — Dashboard technicien (PG-02, accueil.html, pages/accueil.js, services/accueil.js)

| Élément | Existant | Clé | Raison |
|---|---|---|---|
| « Bonjour {prénom} 👋 » + phrase | « Bonjour, {prénom}. » (`data-session-champ="prenom"`) | Reproduire | emoji `aria-hidden` |
| 4 cartes teintées + illustration | 7 compteurs en 3 groupes (5h) | Défaut D-01 | tous gardés, deux rangées égales |
| « Performance SLA » anneau, taux | « Taux de respect SLA » `tauxRespectResolution` (sla.js:460), tous résolus | Adapter | période nommée ; tendance seulement selon D-03 |
| « Évolution des tickets » courbe Créés/Résolus | colonnes groupées `evolutionTickets` (sla.js:429), 7 jours | Défaut D-02 | courbe monotone, annule R10 2.2 |
| « Tickets prioritaires » par priorité | absent ; données dans la sélection du technicien | Reproduire | nouvel agrégat pur testé, `data-complementaire`, chaque ligne lien vers la liste filtrée |
| « Tickets récents » pleine largeur | « À traiter en premier » | Adapter / D-02 | même liste (ordre d'urgence), style ligne de la référence |
| Avatar photo, nom dans l'en-tête | initiales | Adapter | aucune photo (section 4) |
| Menu « Mon équipe », « Rapports » | menu du 9.1 | Exclure | menus par rôle inchangés (C-02) |

## Écran 3 — Liste des tickets (PG-03, tickets/liste.html, pages/tickets-liste.js)

| Élément | Existant | Clé | Raison |
|---|---|---|---|
| Titre, sous-titre, « Nouveau ticket + » | h1 de la vue, résumé, « Déclarer un ticket » | Reproduire | libellé « Déclarer un ticket » gardé (D-06) |
| Filtres déroulants Statut / Priorités / Catégories + loupe | onglets de statut à compteurs, filtres rapides, « Filtres avancés » | Défaut D-04 | menus en ligne ; autres filtres dans « Plus de filtres » |
| Colonnes Réf., Sujet, Priorité, Statut, SLA, Échéance, Actions | colonnes par vue (R8 n° 6) | Adapter | toutes gardées ; SLA icône + temps + état sur une ligne |
| Flèches de tri | aucun tri (5e) | Exclure | C-06 |
| « Aujourd'hui 19:45 » | `jj/mm/aaaa hh:mm` | Adapter | ENF-ERG-07 |
| Pagination + « Affichage 1 – 5 sur 24 » | pagination existante | Reproduire | |

## Écran 4 — Détail d'un ticket (PG-05, tickets/detail.html, pages/tickets-detail.js)

| Élément | Existant | Clé | Raison |
|---|---|---|---|
| Fil d'Ariane, référence, titre | « Retour à la liste / TK-… », titre | Reproduire | |
| « Actions ▾ » + bouton bleu | bouton principal (R10 2.4) + « Autres actions » | Adapter | mêmes libellés, permissions, confirmations |
| Frise Nouveau → Clos | `etapesDuCycle` (cycle-de-vie.js:188) | Reproduire | R10 2.3 gardée ; Rouvert, Annulé inchangés |
| Demandeur, Équipe, Assigné à, Échéance, boîte « Temps restant » | méta-données + carte Engagements | Adapter | boîte de l'engagement en cours (prise en charge puis résolution), état en texte |
| Rafraîchissement | 30 s existant (5a) | Garder | C-08 |
| Onglets Détails, Échanges (n), Historique, Fichiers | Échanges, Interventions, Historique (5m) | Adapter | Détails ajouté (description, informations, engagements) ; Interventions gardé ; Fichiers exclu (C-07) |

## Écran 5 — Supervision (PG-07, supervision.html, pages/supervision.js)

| Élément | Existant | Clé | Raison |
|---|---|---|---|
| Titre, sous-titre, « 7 derniers jours ▾ » | filtre d'équipe, aucune période (5k) | Adapter | C-10 |
| 4 cartes teintées | 6 cartes, une par file | Adapter | valeurs réelles, aucune tendance (D-03), pas de violet |
| « Performance SLA » courbe | — | Défaut D-05 | `tauxRespectParJour`, trous pour les jours sans résolution |
| « Tickets par équipe » anneau | données d'équipe des tickets actifs | Adapter | agrégat pur testé, nuances de bleu + légende (C-04) |
| « Alertes récentes » | files « en retard », « à risque », dépassés | Adapter | comptes réels, chacun lien vers sa section |
| Sections opérationnelles | escaladés, matrice, cinq files, charge, politiques | Garder | sous le bloc de la référence, gabarit R10 2.7 |

## Écran 6 — Gestion des utilisateurs (PG-09, admin/utilisateurs.html, pages/admin-utilisateurs.js)

| Élément | Existant | Clé | Raison |
|---|---|---|---|
| Titre, sous-titre, « Ajouter un utilisateur + » | « Créer un compte » | Défaut D-06 | libellé du cahier gardé |
| Recherche + « Tous rôles » + « Tous statuts » | filtres rôle, état ; pas de recherche texte (5f) | D-07 | aucun champ de recherche |
| Tableau Nom, E-mail, Rôle, Équipe, Statut, Actions | toutes colonnes actuelles, « Modifier » + menu « … » | Adapter | colonnes gardées |
| Pagination « Affichage 1 – 5 sur n » | Utilisateurs : 20 par page (5g) | Reproduire | Équipes, Catégories, Politiques : sans pagination (aucune ajoutée) |

## Écran 7 — Profil (PG-13, profil.html, pages/profil.js)

| Élément | Existant | Clé | Raison |
|---|---|---|---|
| Carte d'identité : avatar, nom, rôle | initiales, nom, rôle | Adapter | |
| « Modifier la photo » | — | Exclure | aucune fonction |
| Onglets Informations, Préférences, Sécurité, Activité | Informations, Sécurité, Préférences ; activité dans Informations (5i) | Défaut D-08 | Activité devient un onglet |
| Grille en lecture seule | Nom, Prénom, Adresse, Rôle, Équipe, Service | Reproduire | valeurs réelles ; « Dernière connexion » seulement si la donnée existe |
| « Annuler » | — | Exclure | champs non modifiables |
| Mot de passe et résumé d'erreurs | onglet Sécurité | Garder | ENF-ERG-03 |

## Écran 8 — Nouveau ticket (PG-04, tickets/nouveau.html, pages/tickets-nouveau.js)

| Élément | Existant | Clé | Raison |
|---|---|---|---|
| Fil d'Ariane, titre, sous-titre | h1 « Déclarer un ticket » | Reproduire | |
| Deux colonnes Sujet, Description / Catégorie, Priorité, Pièces jointes | Titre, Description, Catégorie, deux questions, Collaborateur (C) ; priorité calculée (5l) | Adapter | questions gardées, priorité calculée affichée, aucune liste de priorité libre ; pièces jointes exclues (C-07) |
| « Annuler » + « Créer le ticket → » | boutons existants | Reproduire | libellés existants si fixés par test |

## Écran 9 — Rapports (PG-08, rapports.html, pages/rapports.js, services/rapports.js)

| Élément | Existant | Clé | Raison |
|---|---|---|---|
| Sélecteur de période | Du / Au + 7, 30, 90 j (5j) | Adapter | une commande, « Personnalisée » montre les dates |
| Onglets Vue d'ensemble, SLA, Tickets, Équipes | cinq sections | Défaut D-09 | rien retiré |
| « Taux de respect SLA » anneau | synthèse (`synthese`) | Adapter | valeur réelle |
| « Tickets par mois » colonnes | aucune série temporelle dans le contrat | C-09 | exclu si le contrat ne la porte pas |
| « Répartition par priorité » anneau | `slaParPriorite` | Reproduire | couleurs des priorités + libellés + pourcentages |

## Pages hors référence

| Page | Modèle | Fichier |
|---|---|---|
| Accueil demandeur, responsable, administrateur | écran 2 | accueil.html |
| File de mon équipe, Mes demandes, Tous les tickets | écran 3 | tickets/liste.html |
| Équipes, Catégories, Politiques SLA (listes) | écran 6 | admin/*.html |
| Formulaires d'administration (créer, modifier, confirmer) | écran 8 | admin/*.html (`data-vue-action`) |
| Page d'action d'un ticket (PG-06) | écran 8 (formulaire) | tickets/action.html |
| 403, 404, 500, panne « serveur » (DF-42), page complémentaire masquée (DF-41) | coque + état vide | erreur.html, `[data-masquee]` |
| Déconnexion | coque | deconnexion.html |
| Styleguide | tous les composants | outils/styleguide.html |
| Dialogues, messages, états vides | composants 5.4 | commun/dialogues.html, messages.html |
| Panneau « Démonstration » | reste distinct du produit | maquette/panneau-demonstration.js |

## Les 27 interfaces du propriétaire

| N° | Interface | Équivalent |
|---|---|---|
| 1 | Connexion | PG-01 |
| 2 | Tableau de bord demandeur | Accueil demandeur (PG-02) |
| 3 | Tableau de bord technicien | Accueil technicien (PG-02) |
| 4 | Tableau de bord responsable | Accueil responsable (PG-02) |
| 5 | Tableau de bord administrateur | Accueil administrateur (PG-02) |
| 6 | Mes demandes | PG-03 vue mes-demandes |
| 7 | Mes tickets | PG-03 vue mes-tickets |
| 8 | File de l'équipe | PG-03 vue file-equipe |
| 9 | Tous les tickets | PG-03 vue tous |
| 10 | Tickets à risque | filtre état SLA de PG-03 + file #a-risque de la supervision |
| 11 | Tickets dépassés | filtre état SLA de PG-03 + file #depasses |
| 12 | Tickets escaladés | filtre « Escaladés » de PG-03 + #escalades |
| 13 | Nouveau ticket | PG-04 |
| 14 | Détail d'un ticket | PG-05 |
| 15 | Actions sur un ticket (affecter, résoudre…) | PG-06 |
| 16 | Supervision | PG-07 |
| 17 | SLA monitoring | PG-07 + onglet SLA des rapports |
| 18 | Rapports et statistiques | PG-08 |
| 19 | Charge par technicien | section de PG-08 (onglet Équipes) et de PG-07 |
| 20 | Performance des équipes | onglet Équipes de PG-08, données réelles seulement |
| 21 | Gestion des utilisateurs | PG-09 |
| 22 | Équipes | PG-10 |
| 23 | Catégories | PG-11 |
| 24 | Politiques SLA | PG-12 |
| 25 | Profil | PG-13 |
| 26 | Paramètres | Préférences du profil (DF-37) |
| 27 | Pages d'erreur | PG-14 |

Non prévus par le cahier des charges, donc non créés : notifications par courriel, mot de passe
oublié, connexion par un tiers (GitHub), pièces jointes, photos de profil, exports.
