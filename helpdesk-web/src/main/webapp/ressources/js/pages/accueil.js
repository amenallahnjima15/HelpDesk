// accueil.js — contrôleur de PG-02 : tableau de bord du rôle connecté.
//
// La vue (accueil.html) porte les blocs de chaque rôle, les liens des
// compteurs et les modèles de ligne ; ce contrôleur n'écrit que des valeurs,
// par textContent ou par attribut (ENF-SEC-05).
//
// États :
// - chargement : aria-busy et squelettes ;
// - échec du premier chargement : message (role="alert") et « Réessayer » ;
// - rafraîchissement toutes les 30 s, au retour sur l'onglet et au signal d'un
//   service (action du panneau, écriture dans cet onglet ou un autre) ; en
//   pause quand l'onglet est caché ; ni déplacement du focus, ni annonce ;
// - échec d'un rafraîchissement : les chiffres restent, la ligne de calcul le dit ;
// - session expirée au rafraîchissement : /connexion avec le message
//   d'expiration. Un rafraîchissement ne prolonge pas la session (DF-26, B7).

import { tableauDeBord, surveillerChangements } from '../maquette/services/accueil.js';
import { session } from '../maquette/session.js';
import { verifierSessionSansActivite } from '../maquette/gabarit.js';
import { creerPastilleStatut, creerPastilleSla, creerPriorite } from '../composants/pastille.js';
import { creerJauge } from '../composants/jauge.js';
import { creerGraphiqueBarres } from '../composants/graphique-barres.js';
import { ADRESSES } from '../noyau/adresse.js';
import { adresseFiche as adresseFicheAvecRetour } from './tickets-liste.js';

/** Période du rafraîchissement automatique. */
export const PERIODE_RAFRAICHISSEMENT_MS = 30000;

export const MESSAGE_INDISPONIBLE = 'Le service est momentanément indisponible. Réessayez dans un instant.';

/** Nombre de lignes fantômes d'une liste en chargement. */
const LIGNES_SQUELETTE = 3;

/** Phrases de la ligne de calcul (pures, testées). */
export const texteCalcul = (heure) => `Calculé à ${heure}`;
export const texteEchecMiseAJour = (heure) => `Mise à jour impossible ; chiffres calculés à ${heure}.`;

/** Adresse de la fiche (PG-05), avec retour vers l'accueil (DF-32 B9). */
export const adresseFiche = (reference) => adresseFicheAvecRetour(reference, ADRESSES.accueil);

/** Texte de la contestation d'une ligne à valider (RG-CLO-02). */
export function texteContestation(ligne) {
  return ligne.delaiValidationEchu ? 'Délai de contestation échu' : `Contestation possible jusqu'au ${ligne.limiteValidationTexte}`;
}

const tableau = () => document.querySelector('[data-tableau]');

/* ---------- Chargement et erreurs ---------- */

function squelettes() {
  for (const ul of document.querySelectorAll('[data-liste]')) {
    const lignes = [];
    for (let i = 0; i < LIGNES_SQUELETTE; i += 1) {
      const li = document.createElement('li');
      li.className = 'ligne-accueil ligne-accueil-squelette';
      li.setAttribute('aria-hidden', 'true');
      const a = document.createElement('span');
      a.className = 'squelette squelette-ligne';
      const b = document.createElement('span');
      b.className = 'squelette squelette-ligne';
      li.append(a, b);
      lignes.push(li);
    }
    ul.replaceChildren(...lignes);
  }
}

function afficherChargement() {
  const t = tableau();
  t.hidden = false;
  t.setAttribute('aria-busy', 'true');
  document.querySelector('[data-indisponible]').hidden = true;
  squelettes();
}

function afficherIndisponible() {
  tableau().hidden = true;
  const bloc = document.querySelector('[data-indisponible]');
  bloc.hidden = false;
  // Texte écrit après l'affichage : la zone role="alert" l'annonce.
  const message = bloc.querySelector('[data-indisponible-message]');
  message.textContent = '';
  requestAnimationFrame(() => {
    message.textContent = MESSAGE_INDISPONIBLE;
  });
}

/* ---------- Rendu ---------- */

function cloner(cle) {
  const modele = document.querySelector(`template[data-modele="${cle}"]`);
  return modele.content.firstElementChild.cloneNode(true);
}

function remplirLigne(cle, ligne) {
  const li = cloner(cle);
  const champ = (nom) => li.querySelector(`[data-champ="${nom}"]`);
  const emplacement = (nom) => li.querySelector(`[data-emplacement="${nom}"]`);
  champ('lien').href = adresseFiche(ligne.reference);
  champ('reference').textContent = ligne.reference;
  champ('titre').textContent = ligne.titre;

  if (cle === 'aTraiter') {
    emplacement('priorite').replaceWith(creerPriorite(ligne.priorite));
    emplacement('statut').replaceWith(creerPastilleStatut(ligne.statut));
    emplacement('jauge').append(
      creerJauge({
        consomme: ligne.jauge.consomme,
        seuil: ligne.jauge.seuil,
        etat: ligne.resolution.etat,
        texte: ligne.resolution.tempsRestantTexte ?? '',
        taille: 'compacte',
        libelle: 'Résolution',
      }),
    );
  } else if (cle === 'aValider') {
    champ('dateResolution').textContent = ligne.resolution.dateTexte ?? '';
    champ('contestation').textContent = texteContestation(ligne);
  } else if (cle === 'dernieresDemandes') {
    emplacement('statut').replaceWith(creerPastilleStatut(ligne.statut));
    champ('dateCreation').textContent = ligne.dateCreationTexte;
  } else if (cle === 'escalades') {
    emplacement('priorite').replaceWith(creerPriorite(ligne.priorite));
    champ('technicien').textContent = ligne.technicien ? ligne.technicien.nomComplet : 'Non affecté';
    champ('dateEscalade').textContent = ligne.dateEscaladeTexte ?? '';
    emplacement('sla').replaceWith(creerPastilleSla(ligne.resolution.etat));
  }
  return li;
}

/**
 * Remplace les lignes d'une liste sans perdre le focus : si un lien de la
 * liste l'avait, le lien de même adresse le reprend (pas de défilement).
 */
function remplacerLignes(ul, lignes) {
  const actif = document.activeElement;
  const adresse = actif && ul.contains(actif) ? actif.getAttribute('href') : null;
  ul.replaceChildren(...lignes);
  if (adresse) {
    const meme = [...ul.querySelectorAll('a[href]')].find((a) => a.getAttribute('href') === adresse);
    meme?.focus({ preventScroll: true });
  }
}

function afficherCompteurs(compteurs) {
  for (const lien of document.querySelectorAll('[data-compteur]')) {
    const valeur = compteurs[lien.dataset.compteur];
    if (valeur === undefined) continue;
    lien.querySelector('[data-valeur]').textContent = String(valeur);
    // Couleur SLA seulement au-dessus de zéro (DF-05) : posée par la CSS.
    lien.toggleAttribute('data-positif', valeur > 0);
  }
}

function afficherListes(listes) {
  for (const ul of document.querySelectorAll('[data-liste]')) {
    const cle = ul.dataset.liste;
    const liste = listes[cle];
    if (!liste) continue;
    remplacerLignes(ul, liste.lignes.map((ligne) => remplirLigne(cle, ligne)));
    ul.hidden = liste.lignes.length === 0;
    const vide = document.querySelector(`[data-vide="${cle}"]`);
    if (vide) vide.hidden = liste.lignes.length > 0;
  }
}

function afficherRepartition(repartition) {
  if (!repartition) return;
  const total = document.querySelector('[data-repartition-total]');
  if (total) total.textContent = String(repartition.total);
  const graphes = { parStatut: 'Tickets actifs par statut', parPriorite: 'Tickets actifs par priorité' };
  for (const [cle, etiquette] of Object.entries(graphes)) {
    const conteneur = document.querySelector(`[data-graphique="${cle}"]`);
    if (!conteneur) continue;
    const ancien = conteneur.querySelector('.graphique-barres');
    const nouveau = creerGraphiqueBarres(repartition[cle], { etiquette });
    if (ancien) remplacerLignes(ancien, [...nouveau.children]);
    else conteneur.append(nouveau);
  }
}

function afficher(resultat) {
  document.querySelector('[data-indisponible]').hidden = true;
  const t = tableau();
  t.hidden = false;
  afficherCompteurs(resultat.compteurs);
  const equipe = document.querySelector('[data-equipe-nom]');
  if (equipe && resultat.equipe) equipe.textContent = resultat.equipe.nom;
  afficherListes(resultat.listes);
  afficherRepartition(resultat.repartition);
  document.querySelector('[data-calcul]').textContent = texteCalcul(resultat.calculeLeTexte);
  t.setAttribute('aria-busy', 'false');
}

/* ---------- Cycle ---------- */

export async function demarrer() {
  const courante = session.lire();
  if (!courante) return; // la garde a déjà redirigé
  const utilisateur = { id: courante.compte.id };
  let dernier = null; // dernier tableau affiché
  let enCours = null; // calcul en cours
  let aRefaire = false; // un signal est arrivé pendant le calcul

  async function calculer({ automatique }) {
    if (enCours) {
      aRefaire = true;
      return enCours;
    }
    enCours = (async () => {
      try {
        if (automatique && !verifierSessionSansActivite()) return; // redirection vers /connexion
        const resultat = await tableauDeBord(utilisateur);
        dernier = resultat;
        afficher(resultat);
      } catch (erreur) {
        if (erreur?.code !== 'SERVEUR_INDISPONIBLE') throw erreur; // erreur inattendue : page 500 (app.js)
        if (dernier) {
          document.querySelector('[data-calcul]').textContent = texteEchecMiseAJour(dernier.calculeLeTexte);
        } else {
          afficherIndisponible();
        }
      } finally {
        enCours = null;
      }
    })();
    await enCours;
    if (aRefaire) {
      aRefaire = false;
      await calculer({ automatique: true });
    }
    return undefined;
  }

  const rafraichir = () => {
    if (document.hidden) return; // en pause : refait au retour sur l'onglet
    // Une erreur inattendue devient un rejet non traité : app.js mène à la page 500.
    calculer({ automatique: true });
  };

  document.querySelector('[data-reessayer]').addEventListener('click', () => {
    afficherChargement();
    calculer({ automatique: false });
  });

  afficherChargement();
  await calculer({ automatique: false });

  setInterval(rafraichir, PERIODE_RAFRAICHISSEMENT_MS);
  document.addEventListener('visibilitychange', rafraichir);
  surveillerChangements(rafraichir);
}
