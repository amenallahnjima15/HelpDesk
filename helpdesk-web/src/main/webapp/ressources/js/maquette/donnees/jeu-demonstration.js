// jeu-demonstration.js — jeu de données de démonstration (chapitre 10.2, décision DF-20).
//
// Équivalent du script 04_demonstration.sql : 10 comptes, 3 équipes,
// 8 catégories, 4 politiques SLA et 40 tickets, avec des dates relatives à
// l'instant du chargement pour que les états SLA restent significatifs (E12).
//
// Aucun champ de ticket n'est écrit à la main : chaque ticket est construit en
// rejouant les actions du domaine (appliquerAction) à des instants passés.
// Statut, échéances, constats, commentaires, interventions et historique sont
// donc cohérents par construction ; une étape refusée par le domaine fait
// échouer la création du jeu. Déterministe : même instant, même jeu.
//
// DONNÉES DE DÉMONSTRATION. Les prénoms, noms, services et téléphones sont
// fictifs (le cahier ne donne que les adresses). Le mot de passe commun
// « Demo2026 » respecte RG-REF-02 ; il est stocké en clair dans motDePasse
// parce que la maquette ne protège rien : l'application A ne conservera que
// l'empreinte BCrypt, dans mot_de_passe_hash (5.2, ENF-SEC-01).

import { appliquerAction } from '../../domaine/cycle-de-vie.js';
import { POLITIQUES_DEPART, ajouterMinutes } from '../../domaine/sla.js';

/** Version du format des données ; la changer fait recréer le jeu (magasin.js). */
export const VERSION_DONNEES = 1;

/** Mot de passe commun des comptes de démonstration (RG-REF-02 ; en clair : maquette seulement). */
export const MOT_DE_PASSE_DEMO = 'Demo2026';

/** Délai de validation en jours (RG-CLO-02), paramètre de l'application. */
export const PARAMETRES = Object.freeze({ delaiValidationJours: 7 });

const JOUR = 1440;

/* ---------- Référentiels (10.2) ---------- */

const EQUIPES = [
  { id: 1, nom: 'Assistance de proximité', description: 'Postes de travail, impression, comptes et matériel', niveau: 1 },
  { id: 2, nom: 'Réseau et systèmes', description: 'Réseau local, Wi-Fi, serveurs et sauvegardes', niveau: 2 },
  { id: 3, nom: 'Applications métier', description: 'Messagerie et applications de gestion', niveau: 2 },
];

const CATEGORIES = [
  { id: 1, nom: 'Poste de travail', description: 'Ordinateur qui ne démarre pas, lent ou en panne', type: 'INCIDENT', equipeDefautId: 1 },
  { id: 2, nom: 'Impression', description: 'Imprimante ou copieur qui n’imprime plus', type: 'INCIDENT', equipeDefautId: 1 },
  { id: 3, nom: 'Réseau et Wi-Fi', description: 'Pas de connexion au réseau ou à Internet', type: 'INCIDENT', equipeDefautId: 2 },
  { id: 4, nom: 'Messagerie', description: 'Courriel qui ne part pas ou n’arrive pas', type: 'INCIDENT', equipeDefautId: 3 },
  { id: 5, nom: 'Application métier', description: 'Erreur dans une application de gestion', type: 'INCIDENT', equipeDefautId: 3 },
  { id: 6, nom: 'Compte et accès', description: 'Création de compte, droits d’accès, mot de passe', type: 'DEMANDE', equipeDefautId: 1 },
  { id: 7, nom: 'Installation de logiciel', description: 'Installer ou mettre à jour un logiciel', type: 'DEMANDE', equipeDefautId: 1 },
  { id: 8, nom: 'Matériel', description: 'Demande d’écran, de clavier, de casque ou de poste', type: 'DEMANDE', equipeDefautId: 1 },
];

// Adresses, rôles et équipes du 10.2 ; le reste est fictif (voir l'en-tête).
const COMPTES = [
  { email: 'admin@helpdesk.example', prenom: 'Sami', nom: 'Bouaziz', role: 'ADMINISTRATEUR', equipeId: null, service: 'Direction des systèmes d’information' },
  { email: 'responsable@helpdesk.example', prenom: 'Leila', nom: 'Hamdi', role: 'RESPONSABLE', equipeId: null, service: 'Support informatique' },
  { email: 'tech.proximite1@helpdesk.example', prenom: 'Walid', nom: 'Chaabane', role: 'TECHNICIEN', equipeId: 1, service: 'Support informatique' },
  { email: 'tech.proximite2@helpdesk.example', prenom: 'Rim', nom: 'Jebali', role: 'TECHNICIEN', equipeId: 1, service: 'Support informatique' },
  { email: 'tech.reseau@helpdesk.example', prenom: 'Anis', nom: 'Mejri', role: 'TECHNICIEN', equipeId: 2, service: 'Support informatique' },
  { email: 'tech.applications@helpdesk.example', prenom: 'Salma', nom: 'Dridi', role: 'TECHNICIEN', equipeId: 3, service: 'Support informatique' },
  { email: 'demandeur1@helpdesk.example', prenom: 'Ines', nom: 'Mabrouk', role: 'DEMANDEUR', equipeId: null, service: 'Comptabilité' },
  { email: 'demandeur2@helpdesk.example', prenom: 'Karim', nom: 'Jaziri', role: 'DEMANDEUR', equipeId: null, service: 'Ressources humaines' },
  { email: 'demandeur3@helpdesk.example', prenom: 'Amira', nom: 'Toumi', role: 'DEMANDEUR', equipeId: null, service: 'Service commercial' },
  { email: 'demandeur4@helpdesk.example', prenom: 'Hatem', nom: 'Gharbi', role: 'DEMANDEUR', equipeId: null, service: 'Logistique' },
];

/** Identifiants des comptes, dans l'ordre de COMPTES. */
const U = { admin: 1, resp: 2, prox1: 3, prox2: 4, reseau: 5, applis: 6, dem1: 7, dem2: 8, dem3: 9, dem4: 10 };
const C = { POSTE: 1, IMPRESSION: 2, RESEAU: 3, MESSAGERIE: 4, APPLICATION: 5, COMPTE: 6, INSTALLATION: 7, MATERIEL: 8 };
const EQ = { PROXIMITE: 1, RESEAU: 2, APPLICATIONS: 3 };

/* ---------- Textes réutilisés ---------- */

const ATTENTE_INFO = 'Pouvez-vous nous indiquer le message d’erreur exact et l’heure du problème ?';
const ATTENTE_TIERS = 'Nous attendons la pièce du fournisseur ; nous reprenons dès sa livraison.';
const NOTE = 'Vérifier la garantie avant toute commande de pièce.';

/* ---------- Scénarios des 40 tickets ---------- */
//
// Chaque scénario : demandeur, catégorie, impact, urgence, création (minutes
// avant le chargement, négatives) et étapes [minutes, acteur, action, saisie].
// « intervention » : début = instant de saisie − durée. La situation visée
// (10.2) est indiquée pour la relecture ; elle est vérifiée par les tests,
// calculée par le domaine à l'instant du chargement.
//
// Délais (4.8) : Critique 30 min / 4 h ; Haute 1 h / 8 h ; Moyenne 4 h / 24 h ;
// Basse 8 h / 72 h ; alerte à 80 % du délai de résolution.

const SCENARIOS = [
  // Nouveau, dans les délais (4)
  {
    situation: 'Nouveau, dans les délais', demandeur: 'dem1', categorie: C.IMPRESSION, impact: 'FAIBLE', urgence: 'MOYENNE', creation: -120,
    titre: 'Imprimante du deuxième étage hors ligne', description: 'L’imprimante partagée du deuxième étage apparaît hors ligne ; j’imprime au premier en attendant.',
    etapes: [],
  },
  {
    situation: 'Nouveau, dans les délais', demandeur: 'dem2', categorie: C.INSTALLATION, impact: 'FAIBLE', urgence: 'ELEVEE', creation: -60,
    titre: 'Installer le lecteur de documents signés', description: 'Je dois ouvrir aujourd’hui des contrats signés électroniquement et le lecteur n’est pas installé.',
    etapes: [],
  },
  {
    situation: 'Nouveau, dans les délais', demandeur: 'dem3', categorie: C.RESEAU, impact: 'MOYEN', urgence: 'ELEVEE', creation: -25,
    titre: 'Wi-Fi indisponible en salle de réunion', description: 'Aucun appareil ne se connecte au Wi-Fi de la salle de réunion B, la réunion client est bloquée.',
    etapes: [],
  },
  {
    situation: 'Nouveau, dans les délais', demandeur: 'dem4', categorie: C.POSTE, impact: 'MOYEN', urgence: 'FAIBLE', creation: -200,
    titre: 'Réseau perdu sur les postes de l’accueil', description: 'Les deux postes de l’accueil perdent la connexion au réseau plusieurs fois par heure.',
    etapes: [
      [-190, 'resp', 'affecter', { technicienId: U.prox1 }],
      [-170, 'prox1', 'transferer', { equipeId: EQ.RESEAU, motif: 'Le poste fonctionne ; la prise réseau du bureau est en cause.' }],
    ],
  },
  // Nouveau, prise en charge en retard (2)
  {
    situation: 'Nouveau, prise en charge en retard', demandeur: 'dem1', categorie: C.MESSAGERIE, impact: 'ELEVE', urgence: 'MOYENNE', creation: -150,
    titre: 'Courriels externes non reçus', description: 'Depuis ce matin, le service ne reçoit plus les courriels venant de l’extérieur ; les envois partent.',
    etapes: [],
  },
  {
    situation: 'Nouveau, prise en charge en retard', demandeur: 'dem2', categorie: C.APPLICATION, impact: 'MOYEN', urgence: 'MOYENNE', creation: -300,
    titre: 'Erreur à l’export de la paie', description: 'L’export mensuel de la paie s’arrête sur une erreur de format ; nous le refaisons à la main.',
    etapes: [],
  },
  // Affecté (3)
  {
    situation: 'Affecté', demandeur: 'dem3', categorie: C.COMPTE, impact: 'FAIBLE', urgence: 'FAIBLE', creation: -240,
    titre: 'Accès au dossier partagé commercial', description: 'Merci de me donner l’accès en lecture au dossier partagé de l’équipe commerciale.',
    etapes: [
      [-225, 'resp', 'affecter', { technicienId: U.prox1 }],
      [-200, 'resp', 'affecter', { technicienId: U.prox2 }],
    ],
  },
  {
    situation: 'Affecté', demandeur: 'dem4', categorie: C.POSTE, impact: 'ELEVE', urgence: 'FAIBLE', creation: -90,
    titre: 'Postes de l’entrepôt très lents', description: 'Tous les postes de l’entrepôt mettent plusieurs minutes à ouvrir une session depuis hier.',
    etapes: [[-80, 'resp', 'affecter', { technicienId: U.prox1 }]],
  },
  {
    situation: 'Affecté', demandeur: 'dem1', categorie: C.APPLICATION, impact: 'MOYEN', urgence: 'ELEVEE', creation: -40,
    titre: 'Facturation bloquée à la validation', description: 'La validation des factures échoue pour toute l’équipe comptable ; aucune facture ne part.',
    etapes: [[-30, 'resp', 'affecter', { technicienId: U.applis }]],
  },
  // En cours, dans les délais (5)
  {
    situation: 'En cours, dans les délais', demandeur: 'dem2', categorie: C.RESEAU, impact: 'ELEVE', urgence: 'ELEVEE', creation: -65,
    titre: 'Serveur de fichiers inaccessible', description: 'Le serveur de fichiers de la comptabilité est inaccessible depuis tous les postes du site.',
    etapes: [
      [-50, 'reseau', 'sAttribuer', {}],
      [-20, 'reseau', 'intervention', { type: 'A_DISTANCE', dureeMin: 25, compteRendu: 'Service de partage redémarré ; analyse des journaux en cours.' }],
    ],
  },
  {
    situation: 'En cours, dans les délais', demandeur: 'dem3', categorie: C.POSTE, impact: 'MOYEN', urgence: 'ELEVEE', creation: -600,
    titre: 'Écran noir sur deux postes du service', description: 'Deux postes du service commercial affichent un écran noir au démarrage depuis ce matin.',
    etapes: [
      [-590, 'resp', 'affecter', { technicienId: U.prox1 }],
      [-570, 'prox1', 'prendreEnCharge', {}],
      [-520, 'prox1', 'requalifier', { urgence: 'MOYENNE', motif: 'Les postes de secours permettent de continuer à travailler.' }],
      [-480, 'prox1', 'intervention', { type: 'SUR_SITE', dureeMin: 30, compteRendu: 'Câbles vidéo contrôlés ; carte graphique suspectée sur un poste.' }],
    ],
  },
  {
    situation: 'En cours, dans les délais', demandeur: 'dem4', categorie: C.INSTALLATION, impact: 'MOYEN', urgence: 'FAIBLE', creation: -1500,
    titre: 'Installer le logiciel de gestion des stocks', description: 'Trois nouveaux postes de la logistique doivent recevoir le logiciel de gestion des stocks.',
    etapes: [
      [-1440, 'resp', 'affecter', { technicienId: U.prox2 }],
      [-1300, 'prox2', 'prendreEnCharge', {}],
      [-1250, 'prox2', 'noterEnInterne', { contenu: 'Licences disponibles : vérifier le nombre restant avant installation.' }],
      [-1200, 'prox2', 'intervention', { type: 'A_DISTANCE', dureeMin: 45, compteRendu: 'Installation faite sur le premier poste ; deux postes restants.' }],
    ],
  },
  {
    situation: 'En cours, dans les délais', demandeur: 'dem1', categorie: C.MESSAGERIE, impact: 'ELEVE', urgence: 'MOYENNE', creation: -180,
    titre: 'Boîte partagée de la comptabilité pleine', description: 'La boîte partagée de la comptabilité refuse les nouveaux messages : quota atteint.',
    etapes: [
      [-150, 'applis', 'sAttribuer', {}],
      [-100, 'applis', 'intervention', { type: 'TELEPHONE', dureeMin: 40, compteRendu: 'Archivage des messages anciens organisé avec la comptable.' }],
    ],
  },
  {
    situation: 'En cours, dans les délais', demandeur: 'dem2', categorie: C.COMPTE, impact: 'MOYEN', urgence: 'MOYENNE', creation: -900,
    titre: 'Comptes pour trois stagiaires', description: 'Trois stagiaires arrivent lundi aux ressources humaines ; il leur faut un compte et une adresse.',
    etapes: [
      [-880, 'resp', 'affecter', { technicienId: U.prox1 }],
      [-860, 'prox1', 'prendreEnCharge', {}],
      [-800, 'prox1', 'mettreEnAttente', { motifAttente: 'INFORMATION_DEMANDEUR', message: 'Pouvez-vous nous envoyer les noms et prénoms des trois stagiaires ?' }],
      [-700, 'dem2', 'commenter', { contenu: 'Voici les noms : Y. Ayari, M. Sfar et N. Khemiri.' }],
      [-600, 'prox1', 'intervention', { type: 'A_DISTANCE', dureeMin: 20, compteRendu: 'Deux comptes créés ; le troisième attend la validation du service.' }],
    ],
  },
  // En cours, à risque (3)
  {
    situation: 'En cours, à risque', demandeur: 'dem3', categorie: C.MESSAGERIE, impact: 'ELEVE', urgence: 'ELEVEE', creation: -210,
    titre: 'Messagerie indisponible pour tout le site', description: 'Plus personne ne peut ouvrir la messagerie sur le site commercial ; le travail est arrêté.',
    etapes: [
      [-200, 'applis', 'sAttribuer', {}],
      [-150, 'applis', 'intervention', { type: 'A_DISTANCE', dureeMin: 30, compteRendu: 'Certificat du serveur expiré ; renouvellement demandé.' }],
    ],
  },
  {
    situation: 'En cours, à risque', demandeur: 'dem4', categorie: C.RESEAU, impact: 'ELEVE', urgence: 'MOYENNE', creation: -420,
    titre: 'Connexion Internet très lente à l’entrepôt', description: 'La connexion Internet de l’entrepôt est très lente ; les bons de livraison s’éditent mal.',
    etapes: [
      [-410, 'resp', 'affecter', { technicienId: U.reseau }],
      [-400, 'reseau', 'prendreEnCharge', {}],
      [-300, 'reseau', 'intervention', { type: 'SUR_SITE', dureeMin: 60, compteRendu: 'Commutateur de l’entrepôt redémarré ; débit toujours faible.' }],
    ],
  },
  {
    situation: 'En cours, à risque', demandeur: 'dem1', categorie: C.IMPRESSION, impact: 'MOYEN', urgence: 'MOYENNE', creation: -1300,
    titre: 'Copieur de la comptabilité bourre le papier', description: 'Le copieur de la comptabilité bourre à chaque impression recto verso depuis deux jours.',
    etapes: [
      [-1280, 'resp', 'affecter', { technicienId: U.prox2 }],
      [-1250, 'prox2', 'prendreEnCharge', {}],
      [-1000, 'prox2', 'intervention', { type: 'SUR_SITE', dureeMin: 30, compteRendu: 'Rouleaux nettoyés ; le défaut réapparaît au troisième essai.' }],
    ],
  },
  // En cours, dépassé (2)
  {
    situation: 'En cours, dépassé', demandeur: 'dem2', categorie: C.APPLICATION, impact: 'MOYEN', urgence: 'ELEVEE', creation: -610,
    titre: 'Congés non enregistrés dans l’application RH', description: 'Les demandes de congés validées disparaissent de l’application RH après enregistrement.',
    etapes: [
      [-600, 'resp', 'affecter', { technicienId: U.applis }],
      [-580, 'applis', 'prendreEnCharge', {}],
      [-400, 'applis', 'intervention', { type: 'A_DISTANCE', dureeMin: 90, compteRendu: 'Erreur reproduite ; un correctif de l’éditeur est attendu.' }],
      [-300, 'applis', 'noterEnInterne', { contenu: 'Éditeur relancé par téléphone, pas de date de livraison.' }],
    ],
  },
  {
    situation: 'En cours, dépassé', demandeur: 'dem3', categorie: C.POSTE, impact: 'ELEVE', urgence: 'ELEVEE', creation: -400,
    titre: 'Postes de caisse bloqués au démarrage', description: 'Les postes de caisse du magasin restent bloqués au démarrage ; aucune vente possible.',
    etapes: [
      [-390, 'resp', 'affecter', { technicienId: U.prox1 }],
      [-350, 'prox1', 'prendreEnCharge', {}],
      [-300, 'prox1', 'intervention', { type: 'SUR_SITE', dureeMin: 40, compteRendu: 'Mise à jour défectueuse identifiée ; retour arrière en préparation.' }],
    ],
  },
  // En attente (3)
  {
    situation: 'En attente', demandeur: 'dem4', categorie: C.COMPTE, impact: 'MOYEN', urgence: 'MOYENNE', creation: -510,
    titre: 'Droits sur le logiciel de transport', description: 'Deux préparateurs doivent pouvoir saisir les tournées dans le logiciel de transport.',
    etapes: [
      [-490, 'resp', 'affecter', { technicienId: U.prox2 }],
      [-480, 'prox2', 'prendreEnCharge', {}],
      [-300, 'prox2', 'mettreEnAttente', { motifAttente: 'INFORMATION_DEMANDEUR', message: ATTENTE_INFO }],
    ],
  },
  {
    situation: 'En attente', demandeur: 'dem1', categorie: C.MATERIEL, impact: 'FAIBLE', urgence: 'MOYENNE', creation: -2000,
    titre: 'Remplacer un écran qui scintille', description: 'Mon écran scintille de plus en plus ; je travaille sur l’écran d’un collègue absent.',
    etapes: [
      [-1990, 'resp', 'affecter', { technicienId: U.prox1 }],
      [-1900, 'prox1', 'prendreEnCharge', {}],
      [-1850, 'prox1', 'intervention', { type: 'SUR_SITE', dureeMin: 30, compteRendu: 'Câble changé sans effet ; écran à remplacer sous garantie.' }],
      [-1800, 'prox1', 'mettreEnAttente', { motifAttente: 'INTERVENTION_TIERS', message: ATTENTE_TIERS }],
    ],
  },
  {
    situation: 'En attente', demandeur: 'dem2', categorie: C.RESEAU, impact: 'MOYEN', urgence: 'ELEVEE', creation: -310,
    titre: 'Liaison avec l’agence de Sousse coupée', description: 'Les postes de l’agence de Sousse n’accèdent plus aux applications du siège.',
    etapes: [
      [-280, 'reseau', 'sAttribuer', {}],
      [-240, 'reseau', 'intervention', { type: 'TELEPHONE', dureeMin: 20, compteRendu: 'Panne de l’opérateur confirmée ; ticket ouvert chez lui.' }],
      [-200, 'reseau', 'mettreEnAttente', { motifAttente: 'INTERVENTION_TIERS', message: 'L’opérateur intervient sur la ligne ; nous reprenons dès son retour.' }],
    ],
  },
  // Rouvert (2), dont un escaladé
  {
    situation: 'Rouvert', demandeur: 'dem3', categorie: C.APPLICATION, impact: 'MOYEN', urgence: 'MOYENNE', creation: -2010,
    titre: 'Devis mal calculés dans l’application commerciale', description: 'Les devis comportant une remise affichent un total faux dans l’application commerciale.',
    etapes: [
      [-1990, 'resp', 'affecter', { technicienId: U.applis }],
      [-1980, 'applis', 'prendreEnCharge', {}],
      [-1950, 'applis', 'intervention', { type: 'A_DISTANCE', dureeMin: 40, compteRendu: 'Règle d’arrondi corrigée dans le paramétrage des remises.' }],
      [-1900, 'applis', 'resoudre', { solution: 'Paramétrage des remises corrigé ; les nouveaux devis sont justes.' }],
      [-300, 'dem3', 'contester', { motif: 'Les devis avec deux remises successives restent faux.' }],
    ],
  },
  {
    situation: 'Rouvert', demandeur: 'dem4', categorie: C.MESSAGERIE, impact: 'ELEVE', urgence: 'MOYENNE', creation: -5000,
    titre: 'Messages de la logistique classés en indésirables', description: 'Les messages envoyés par la logistique aux transporteurs arrivent dans leurs indésirables.',
    etapes: [
      [-4990, 'applis', 'sAttribuer', {}],
      [-4950, 'applis', 'intervention', { type: 'A_DISTANCE', dureeMin: 30, compteRendu: 'Enregistrement d’authentification du domaine ajouté.' }],
      [-4900, 'applis', 'resoudre', { solution: 'Domaine authentifié auprès des messageries des destinataires.' }],
      [-4000, 'dem4', 'contester', { motif: 'Un transporteur reçoit toujours nos messages en indésirables.' }],
      [-3990, 'applis', 'prendreEnCharge', {}],
      [-3950, 'applis', 'intervention', { type: 'TELEPHONE', dureeMin: 30, compteRendu: 'Échange avec le transporteur ; liste blanche demandée.' }],
      [-3900, 'applis', 'resoudre', { solution: 'Le transporteur a ajouté notre domaine à sa liste blanche.' }],
      [-100, 'dem4', 'contester', { motif: 'Le problème est revenu chez deux autres transporteurs.' }],
    ],
  },
  // Résolu, validation en cours (3)
  {
    situation: 'Résolu, validation en cours', demandeur: 'dem1', categorie: C.RESEAU, impact: 'ELEVE', urgence: 'ELEVEE', creation: -500,
    titre: 'Sauvegarde de nuit en échec', description: 'Le rapport du matin indique que la sauvegarde de nuit des serveurs a échoué.',
    etapes: [
      [-490, 'reseau', 'sAttribuer', {}],
      [-460, 'reseau', 'intervention', { type: 'A_DISTANCE', dureeMin: 25, compteRendu: 'Disque de sauvegarde plein ; anciennes copies purgées.' }],
      [-400, 'reseau', 'resoudre', { solution: 'Espace libéré et sauvegarde relancée avec succès.' }],
    ],
  },
  {
    situation: 'Résolu, validation en cours', demandeur: 'dem2', categorie: C.IMPRESSION, impact: 'FAIBLE', urgence: 'FAIBLE', creation: -6000,
    titre: 'Scanner du copieur RH sans envoi', description: 'Le copieur des ressources humaines numérise mais n’envoie plus le document par courriel.',
    etapes: [
      [-5900, 'resp', 'affecter', { technicienId: U.prox1 }],
      [-5800, 'prox1', 'prendreEnCharge', {}],
      [-5000, 'prox1', 'intervention', { type: 'SUR_SITE', dureeMin: 60, compteRendu: 'Mot de passe du compte d’envoi du copieur mis à jour.' }],
      [-3000, 'prox1', 'resoudre', { solution: 'Compte d’envoi du copieur reconfiguré ; envoi testé.' }],
    ],
  },
  {
    situation: 'Résolu, validation en cours', demandeur: 'dem3', categorie: C.INSTALLATION, impact: 'MOYEN', urgence: 'MOYENNE', creation: -3000,
    titre: 'Installer le module de signature électronique', description: 'L’équipe commerciale a besoin du module de signature électronique sur cinq postes.',
    etapes: [
      [-2900, 'resp', 'affecter', { technicienId: U.prox2 }],
      [-2800, 'prox2', 'prendreEnCharge', {}],
      [-1200, 'prox2', 'intervention', { type: 'A_DISTANCE', dureeMin: 50, compteRendu: 'Module installé et testé sur les cinq postes.' }],
      [-1000, 'prox2', 'resoudre', {
        solution: 'Module de signature installé sur les cinq postes du service.',
        motifDepassement: 'Licences reçues de l’éditeur avec deux jours de retard.',
      }],
    ],
  },
  // Résolu, validation échue (1)
  {
    situation: 'Résolu, validation échue', demandeur: 'dem4', categorie: C.POSTE, impact: 'MOYEN', urgence: 'ELEVEE', creation: -12000,
    titre: 'Poste du quai de chargement en panne', description: 'Le poste du quai de chargement ne s’allume plus ; les expéditions sont saisies à la main.',
    etapes: [
      [-11990, 'resp', 'affecter', { technicienId: U.prox1 }],
      [-11980, 'prox1', 'prendreEnCharge', {}],
      [-11800, 'prox1', 'intervention', { type: 'ATELIER', dureeMin: 60, compteRendu: 'Alimentation remplacée en atelier ; poste réinstallé sur le quai.' }],
      [-11700, 'prox1', 'resoudre', { solution: 'Alimentation du poste remplacée ; démarrage vérifié.' }],
    ],
  },
  // Clos, engagement respecté (8)
  {
    situation: 'Clos, engagement respecté', demandeur: 'dem1', categorie: C.POSTE, impact: 'FAIBLE', urgence: 'MOYENNE', creation: -20 * JOUR,
    titre: 'Clavier qui double les lettres', description: 'Mon clavier tape certaines lettres deux fois ; je corrige chaque ligne à la main.',
    etapes: [
      [-28700, 'resp', 'affecter', { technicienId: U.prox1 }],
      [-28600, 'prox1', 'prendreEnCharge', {}],
      [-28000, 'prox1', 'intervention', { type: 'SUR_SITE', dureeMin: 15, compteRendu: 'Clavier remplacé par un modèle du stock.' }],
      [-27000, 'prox1', 'resoudre', { solution: 'Clavier défectueux remplacé par un neuf.' }],
      [-26000, 'dem1', 'confirmer', { noteSatisfaction: 5 }],
    ],
  },
  {
    situation: 'Clos, engagement respecté', demandeur: 'dem2', categorie: C.MESSAGERIE, impact: 'ELEVE', urgence: 'ELEVEE', creation: -15 * JOUR,
    titre: 'Envoi de courriels impossible pour le siège', description: 'Aucun courriel ne part depuis le siège ; le message reste dans la boîte d’envoi.',
    etapes: [
      [-21590, 'applis', 'sAttribuer', {}],
      [-21500, 'applis', 'intervention', { type: 'A_DISTANCE', dureeMin: 45, compteRendu: 'File d’envoi bloquée par un message volumineux ; file purgée.' }],
      [-21450, 'applis', 'resoudre', { solution: 'File d’envoi débloquée ; tous les messages sont partis.' }],
      [-21000, 'dem2', 'confirmer', { noteSatisfaction: 4 }],
    ],
  },
  {
    situation: 'Clos, engagement respecté', demandeur: 'dem3', categorie: C.COMPTE, impact: 'FAIBLE', urgence: 'ELEVEE', creation: -12 * JOUR,
    titre: 'Mot de passe expiré et compte bloqué', description: 'Mon mot de passe a expiré pendant mes congés et mon compte est maintenant bloqué.',
    etapes: [
      [-17270, 'resp', 'affecter', { technicienId: U.prox2 }],
      [-17200, 'prox2', 'prendreEnCharge', {}],
      [-17100, 'prox2', 'mettreEnAttente', { motifAttente: 'INFORMATION_DEMANDEUR', message: 'Merci de passer au support avec votre badge pour vérifier votre identité.' }],
      [-16800, 'prox2', 'prendreEnCharge', {}],
      [-16700, 'prox2', 'intervention', { type: 'SUR_SITE', dureeMin: 20, compteRendu: 'Identité vérifiée ; compte débloqué et mot de passe réinitialisé.' }],
      [-16500, 'prox2', 'resoudre', { solution: 'Compte débloqué ; un mot de passe provisoire a été remis.' }],
      [-16000, 'dem3', 'confirmer', {}],
    ],
  },
  {
    situation: 'Clos, engagement respecté', demandeur: 'dem4', categorie: C.RESEAU, impact: 'MOYEN', urgence: 'MOYENNE', creation: -10 * JOUR,
    titre: 'Prise réseau morte au bureau 12', description: 'La prise réseau du bureau 12 ne fonctionne plus ; le poste passe par le Wi-Fi.',
    etapes: [
      [-14390, 'resp', 'affecter', { technicienId: U.reseau }],
      [-14380, 'reseau', 'prendreEnCharge', {}],
      [-14300, 'reseau', 'intervention', { type: 'SUR_SITE', dureeMin: 30, compteRendu: 'Port du commutateur réactivé et prise testée.' }],
      [-14000, 'reseau', 'resoudre', { solution: 'Port du commutateur réactivé ; la prise fonctionne.' }],
      [-3900, 'resp', 'cloturerOffice', {}],
    ],
  },
  {
    situation: 'Clos, engagement respecté', demandeur: 'dem1', categorie: C.APPLICATION, impact: 'MOYEN', urgence: 'ELEVEE', creation: -9 * JOUR,
    titre: 'Rapprochement bancaire impossible', description: 'Le module de rapprochement bancaire refuse d’importer le relevé du mois.',
    etapes: [
      [-12950, 'applis', 'sAttribuer', {}],
      [-12900, 'applis', 'intervention', { type: 'A_DISTANCE', dureeMin: 30, compteRendu: 'Format du relevé changé par la banque ; analyse du fichier.' }],
      [-12850, 'applis', 'escalader', { motif: 'Décision attendue : modifier l’import ou demander l’ancien format.' }],
      [-12800, 'resp', 'leverEscalade', { decision: 'Adapter l’import au nouveau format de la banque.' }],
      [-12700, 'applis', 'intervention', { type: 'A_DISTANCE', dureeMin: 40, compteRendu: 'Modèle d’import adapté au nouveau format du relevé.' }],
      [-12600, 'applis', 'resoudre', { solution: 'Import adapté au nouveau format ; relevé du mois importé.' }],
      [-12000, 'dem1', 'confirmer', { noteSatisfaction: 5 }],
    ],
  },
  {
    situation: 'Clos, engagement respecté', demandeur: 'dem2', categorie: C.MATERIEL, impact: 'FAIBLE', urgence: 'FAIBLE', creation: -8 * JOUR,
    titre: 'Casque pour les entretiens en visio', description: 'Je souhaite un casque avec micro pour les entretiens de recrutement en visioconférence.',
    etapes: [
      [-11500, 'resp', 'affecter', { technicienId: U.prox2 }],
      [-11400, 'prox2', 'prendreEnCharge', {}],
      [-11000, 'prox2', 'intervention', { type: 'ATELIER', dureeMin: 90, compteRendu: 'Casque préparé et testé avec le logiciel de visioconférence.' }],
      [-10000, 'prox2', 'resoudre', { solution: 'Casque remis et testé lors d’un appel d’essai.' }],
      [-9000, 'dem2', 'confirmer', { noteSatisfaction: 3 }],
    ],
  },
  {
    situation: 'Clos, engagement respecté', demandeur: 'dem3', categorie: C.IMPRESSION, impact: 'MOYEN', urgence: 'FAIBLE', creation: -6 * JOUR,
    titre: 'Impressions couleur délavées', description: 'Les impressions couleur du service commercial sortent délavées sur l’imprimante du couloir.',
    etapes: [
      [-8630, 'resp', 'affecter', { technicienId: U.prox1 }],
      [-8600, 'prox1', 'prendreEnCharge', {}],
      [-8500, 'prox1', 'intervention', { type: 'SUR_SITE', dureeMin: 30, compteRendu: 'Cartouche cyan remplacée et tête nettoyée.' }],
      [-8400, 'prox1', 'resoudre', { solution: 'Cartouche cyan remplacée ; page de test correcte.' }],
      [-8000, 'dem3', 'contester', { motif: 'Le magenta reste pâle sur les impressions.' }],
      [-7990, 'prox1', 'prendreEnCharge', {}],
      [-7900, 'prox1', 'intervention', { type: 'SUR_SITE', dureeMin: 20, compteRendu: 'Calibrage des couleurs relancé ; cartouche magenta changée.' }],
      [-7800, 'prox1', 'resoudre', { solution: 'Couleurs recalibrées et cartouche magenta remplacée.' }],
      [-7000, 'dem3', 'confirmer', { noteSatisfaction: 4 }],
    ],
  },
  {
    situation: 'Clos, engagement respecté', demandeur: 'dem4', categorie: C.INSTALLATION, impact: 'FAIBLE', urgence: 'MOYENNE', creation: -4 * JOUR,
    titre: 'Mise à jour du logiciel de transport', description: 'Le logiciel de transport demande une mise à jour avant la prochaine tournée.',
    etapes: [
      [-5700, 'resp', 'transferer', { equipeId: EQ.APPLICATIONS, motif: 'Logiciel métier : mise à jour par l’équipe des applications.' }],
      [-5650, 'applis', 'sAttribuer', {}],
      [-5600, 'applis', 'intervention', { type: 'A_DISTANCE', dureeMin: 60, compteRendu: 'Mise à jour installée sur les postes de la logistique.' }],
      [-5000, 'applis', 'resoudre', { solution: 'Logiciel de transport mis à jour sur tous les postes.' }],
      [-4000, 'dem4', 'confirmer', { noteSatisfaction: 5 }],
    ],
  },
  // Clos, engagement non respecté (2)
  {
    situation: 'Clos, engagement non respecté', demandeur: 'dem1', categorie: C.MESSAGERIE, impact: 'ELEVE', urgence: 'ELEVEE', creation: -5 * JOUR,
    titre: 'Agenda partagé de la direction vide', description: 'L’agenda partagé de la direction n’affiche plus aucun rendez-vous pour personne.',
    etapes: [
      [-7190, 'applis', 'sAttribuer', {}],
      [-7100, 'applis', 'intervention', { type: 'A_DISTANCE', dureeMin: 60, compteRendu: 'Index de l’agenda corrompu ; restauration lancée.' }],
      [-6900, 'applis', 'escalader', { motif: 'Restauration longue : la direction demande un arbitrage.' }],
      [-6800, 'applis', 'intervention', { type: 'A_DISTANCE', dureeMin: 60, compteRendu: 'Restauration terminée et contrôlée avec l’assistante de direction.' }],
      [-6700, 'applis', 'resoudre', {
        solution: 'Agenda restauré depuis la sauvegarde de la veille.',
        motifDepassement: 'Restauration de la sauvegarde plus longue que prévu.',
      }],
      [-6000, 'dem1', 'confirmer', { noteSatisfaction: 2 }],
    ],
  },
  {
    situation: 'Clos, engagement non respecté', demandeur: 'dem2', categorie: C.POSTE, impact: 'ELEVE', urgence: 'MOYENNE', creation: -14 * JOUR,
    titre: 'Postes RH redémarrent en boucle', description: 'Les postes des ressources humaines redémarrent en boucle après la mise à jour de la nuit.',
    etapes: [
      [-20150, 'resp', 'affecter', { technicienId: U.prox2 }],
      [-20000, 'prox2', 'prendreEnCharge', {}],
      [-19800, 'prox2', 'intervention', { type: 'SUR_SITE', dureeMin: 120, compteRendu: 'Mise à jour retirée poste par poste en mode sans échec.' }],
      [-19500, 'prox2', 'resoudre', {
        solution: 'Mise à jour fautive retirée ; les postes démarrent normalement.',
        motifDepassement: 'Intervention poste par poste plus longue que prévu.',
      }],
      [-9000, 'resp', 'cloturerOffice', {}],
    ],
  },
  // Annulé (2)
  {
    situation: 'Annulé', demandeur: 'dem3', categorie: C.MATERIEL, impact: 'FAIBLE', urgence: 'FAIBLE', creation: -3100,
    titre: 'Souris sans fil pour le portable', description: 'Je voudrais une souris sans fil pour mon ordinateur portable de déplacement.',
    etapes: [[-2950, 'dem3', 'annuler', {}]],
  },
  {
    situation: 'Annulé', demandeur: 'dem4', categorie: C.APPLICATION, impact: 'MOYEN', urgence: 'MOYENNE', creation: -2500,
    titre: 'Erreur d’export des tournées', description: 'L’export des tournées vers le transporteur échoue avec un message d’erreur.',
    etapes: [
      [-2490, 'resp', 'affecter', { technicienId: U.applis }],
      [-2400, 'resp', 'annuler', { motifAnnulation: 'DOUBLON', precision: 'Même problème déjà déclaré par un collègue.' }],
    ],
  },
];

/* ---------- Écriture d'un résultat du domaine ---------- */

/**
 * Contexte du domaine (cycle-de-vie.js) tiré des données : instant courant,
 * référentiels, politiques indexées par priorité, interventions, séquences.
 * Partagé avec les services, pour que le jeu et les services appliquent le
 * domaine de la même façon.
 * @param {object} donnees données du magasin
 * @param {string} maintenant instant ISO 8601 UTC
 * @returns {object}
 */
export function contexteDomaine(donnees, maintenant) {
  return {
    maintenant,
    utilisateurs: donnees.utilisateurs,
    equipes: donnees.equipes,
    categories: donnees.categories,
    politiques: Object.fromEntries(donnees.politiquesSla.map((p) => [p.priorite, p])),
    interventions: donnees.interventions,
    parametres: donnees.parametres,
    prochainNumero: donnees.prochainNumero,
    prochainId: donnees.prochainId.ticket,
  };
}

/**
 * Enregistre dans les données le résultat d'appliquerAction, comme les
 * insertions et la mise à jour d'une transaction (RG-TIC-04, RG-TRA-01) :
 * ticket créé ou remplacé, puis commentaires, interventions et lignes
 * d'historique ajoutés avec leur identifiant. Modifie `donnees` : à n'appeler
 * que sur la copie de travail de magasin.modifier.
 * @param {object} donnees copie de travail
 * @param {{ ticket: object, historique: object[], commentaires: object[], interventions: object[] }} resultat
 */
export function enregistrerResultat(donnees, resultat) {
  const { ticket } = resultat;
  const rang = donnees.tickets.findIndex((t) => t.id === ticket.id);
  if (rang === -1) {
    // Déclaration : les séquences avancent (identité et seq_reference_ticket, 5.2).
    donnees.tickets.push(ticket);
    donnees.prochainId.ticket += 1;
    donnees.prochainNumero += 1;
  } else {
    donnees.tickets[rang] = ticket;
  }
  for (const c of resultat.commentaires) donnees.commentaires.push({ id: donnees.prochainId.commentaire++, ...c });
  for (const i of resultat.interventions) donnees.interventions.push({ id: donnees.prochainId.intervention++, ...i });
  for (const h of resultat.historique) donnees.historique.push({ id: donnees.prochainId.historiqueTicket++, ...h });
}

/* ---------- Construction ---------- */

function referentiels(instantChargement) {
  const ilYA = (jours) => ajouterMinutes(instantChargement, -jours * JOUR);
  return {
    equipes: EQUIPES.map((e) => ({ ...e, actif: true })),
    utilisateurs: COMPTES.map((c, i) => ({
      id: i + 1,
      nom: c.nom,
      prenom: c.prenom,
      email: c.email,
      // Décision DF-22 : champ nommé motDePasse et non motDePasseHash (5.2), car
      // la valeur n'est pas une empreinte ; maquette seulement (l'application A
      // garde mot_de_passe_hash).
      motDePasse: MOT_DE_PASSE_DEMO,
      role: c.role,
      equipeId: c.equipeId,
      service: c.service,
      telephone: `70 100 ${String(200 + i + 1)}`,
      actif: true,
      dateCreation: ilYA(60),
      derniereConnexion: null,
    })),
    categories: CATEGORIES.map((c) => ({ ...c, actif: true })),
    politiquesSla: Object.values(POLITIQUES_DEPART).map((p, i) => ({ id: i + 1, ...p, dateModification: ilYA(60) })),
  };
}

/** Rejoue un scénario : déclaration puis étapes, chacune par appliquerAction. */
function rejouer(donnees, scenario, instantChargement) {
  const a = (minutes) => ajouterMinutes(instantChargement, minutes);
  const utilisateur = (cle) => donnees.utilisateurs.find((u) => u.id === U[cle]);
  const appliquer = (ticket, code, saisie, cle, minutes) => {
    const maintenant = a(minutes);
    const r = appliquerAction(ticket, code, { versionAttendue: ticket?.version, ...saisie }, utilisateur(cle), contexteDomaine(donnees, maintenant));
    if (r.erreur) {
      throw new Error(`Jeu de démonstration, « ${scenario.titre} », ${code} à ${maintenant} : ${r.erreur.code} (${r.erreur.regle}) ${r.erreur.message}`);
    }
    enregistrerResultat(donnees, r);
    return r.ticket;
  };

  let ticket = appliquer(null, 'declarer', {
    titre: scenario.titre,
    description: scenario.description,
    categorieId: scenario.categorie,
    impact: scenario.impact,
    urgence: scenario.urgence,
  }, scenario.demandeur, scenario.creation);

  for (const [minutes, cle, code, saisie] of scenario.etapes) {
    if (code === 'intervention') {
      ticket = appliquer(ticket, 'enregistrerIntervention', { ...saisie, dateDebut: a(minutes - saisie.dureeMin) }, cle, minutes);
    } else {
      ticket = appliquer(ticket, code, saisie, cle, minutes);
    }
  }
}

/**
 * Crée le jeu de démonstration du 10.2 à l'instant du chargement (décision DF-20).
 * Les tickets sont déclarés dans l'ordre chronologique : leurs identifiants et
 * leurs références TK-AAAA-000001 à TK-AAAA-000040 suivent cet ordre (RG-TIC-03).
 * @param {string} instantChargement instant ISO 8601 UTC
 * @returns {object} données du magasin : référentiels, tickets, commentaires,
 *   interventions, historique, séquences (prochainId, prochainNumero)
 * @throws {Error} si une étape d'un scénario est refusée par le domaine
 */
export function creerJeu(instantChargement) {
  const donnees = {
    version: VERSION_DONNEES,
    instantChargement,
    parametres: { ...PARAMETRES },
    ...referentiels(instantChargement),
    tickets: [],
    commentaires: [],
    interventions: [],
    historique: [],
    prochainId: {
      equipe: EQUIPES.length + 1,
      utilisateur: COMPTES.length + 1,
      categorie: CATEGORIES.length + 1,
      politiqueSla: 5,
      ticket: 1,
      commentaire: 1,
      intervention: 1,
      historiqueTicket: 1,
    },
    prochainNumero: 1, // seq_reference_ticket (5.2)
  };
  const ordre = SCENARIOS.map((s, rang) => ({ s, rang })).sort((x, y) => x.s.creation - y.s.creation || x.rang - y.rang);
  for (const { s } of ordre) rejouer(donnees, s, instantChargement);
  return donnees;
}
