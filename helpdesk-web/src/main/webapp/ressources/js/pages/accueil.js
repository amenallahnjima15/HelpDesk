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
import { creerPastilleStatut, creerPriorite, creerTempsSla } from '../composants/pastille.js';
import { creerGraphiqueBarres } from '../composants/graphique-barres.js';
import { creerGraphiqueCourbe } from '../composants/graphique-courbe.js';
import { creerGraphiqueAnneau } from '../composants/graphique-anneau.js';
import { EtatSla } from '../domaine/enumerations.js';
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
  champ('titre').title = ligne.titre; // titre sur une ligne dans les lignes de ticket (refonte R8)

  if (cle === 'aTraiter') {
    // Refonte R8 (référence « Tickets prioritaires ») : ticket et temps de
    // résolution (horloge, temps restant ou retard, état écrit), puis priorité et statut.
    emplacement('priorite').replaceWith(creerPriorite(ligne.priorite));
    emplacement('statut').replaceWith(creerPastilleStatut(ligne.statut));
    emplacement('temps').append(creerTempsSla(ligne.resolution.etat, ligne.resolution.tempsRestantTexte ?? ''));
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
    emplacement('sla').append(creerTempsSla(ligne.resolution.etat, ligne.resolution.tempsRestantTexte ?? ''));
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

/**
 * Parts de l'anneau « Taux de respect SLA » (pur) : respectés (ton du temps
 * dans les délais) et non respectés (ton dépassé), libellés de EtatSla.
 */
export function partsRespect(respect) {
  return [
    { cle: 'RESPECTE', libelle: EtatSla.RESPECTE, nombre: respect.respectes, ton: 'delais' },
    { cle: 'NON_RESPECTE', libelle: EtatSla.NON_RESPECTE, nombre: respect.nonRespectes, ton: 'depasse' },
  ];
}

/** Valeur du centre de l'anneau : « 79 % » (espace fine insécable). */
export const texteTaux = (taux) => `${taux}${String.fromCodePoint(0x202f)}%`;

/**
 * Taux des 7 derniers jours (D-03, pur) : « 7 derniers jours : 80 % », ou la
 * phrase qui dit qu'aucun ticket n'y a été résolu.
 */
export function textePeriode(periode) {
  return periode.taux === null
    ? '7 derniers jours : aucun ticket résolu'
    : `7 derniers jours : ${texteTaux(periode.taux)}`;
}

/**
 * Écart aux 7 jours précédents (D-03, pur) : signe et valeur en points (la
 * pastille), puis la période comparée, toujours écrite ; null quand il n'y a
 * pas de tendance.
 * @returns {{ ecart: string, comparaison: string, sens: 'hausse'|'baisse'|'stable' } | null}
 */
export function texteTendance(ecart) {
  if (ecart === null || !Number.isFinite(ecart)) return null;
  const comparaison = 'par rapport aux 7 jours précédents';
  if (ecart === 0) return { ecart: 'stable', comparaison, sens: 'stable' };
  const points = Math.abs(ecart) === 1 ? 'point' : 'points';
  return ecart > 0
    ? { ecart: `+${ecart} ${points}`, comparaison, sens: 'hausse' }
    : { ecart: `−${-ecart} ${points}`, comparaison, sens: 'baisse' };
}

/** « Performance SLA » : taux des 7 derniers jours et tendance (D-03). */
function afficherPeriode(periode) {
  const ligne = document.querySelector('[data-periode]');
  if (!ligne || !periode) return;
  ligne.hidden = false;
  ligne.querySelector('[data-periode-texte]').textContent = textePeriode(periode.actuel);
  const t = texteTendance(periode.tendance);
  const bloc = ligne.querySelector('[data-tendance]');
  bloc.hidden = t === null;
  if (t) {
    bloc.dataset.sens = t.sens;
    bloc.querySelector('[data-tendance-ecart]').textContent = t.ecart;
    bloc.querySelector('[data-tendance-comparaison]').textContent = ` ${t.comparaison}`;
  }
}

/** « Tickets prioritaires » du technicien : libellé de l'énumération et nombre (DF-26). */
function afficherPrioritaires(prioritaires) {
  if (!prioritaires) return;
  for (const lien of document.querySelectorAll('[data-prioritaire]')) {
    const code = lien.dataset.prioritaire;
    const emplacement = lien.querySelector('[data-emplacement="priorite"]');
    if (!emplacement.firstChild) emplacement.append(creerPriorite(code));
    lien.querySelector('[data-valeur]').textContent = String(prioritaires[code] ?? 0);
  }
}

/**
 * Graphiques de l'accueil (refonte R8, complémentaires) : dessinés à chaque
 * calcul ; état vide quand il n'y a rien à montrer. La courbe a une zone de
 * lecture focalisable : si elle avait le focus, la nouvelle le reprend, sans
 * défilement (rafraîchissement sans perte du focus).
 */
function afficherGraphiques(graphiques) {
  const evolution = document.querySelector('[data-graphique-evolution]');
  if (!graphiques || !evolution) return;
  const e = graphiques.evolution;
  document.querySelector('[data-evolution-du]').textContent = e.du;
  document.querySelector('[data-evolution-au]').textContent = e.au;
  const videE = e.totalCrees + e.totalResolus === 0;
  document.querySelector('[data-vide-evolution]').hidden = !videE;
  evolution.hidden = videE;
  // Refonte 9 écrans (D-02) : deux courbes monotones (Créés, Résolus), lecture
  // par jour au clavier et au survol ; mêmes séries, même tableau accessible.
  const focusCourbe = evolution.contains(document.activeElement);
  evolution.replaceChildren(...(videE ? [] : [creerGraphiqueCourbe({
    abscisses: e.jours.map((j) => j.libelle),
    series: [
      { cle: 'crees', libelle: 'Créés', valeurs: e.jours.map((j) => j.crees) },
      { cle: 'resolus', libelle: 'Résolus', valeurs: e.jours.map((j) => j.resolus) },
    ],
    titre: `Tickets créés et résolus par jour, du ${e.du} au ${e.au}`,
  })]));
  if (focusCourbe) evolution.querySelector('.graphique-courbe-lecture')?.focus({ preventScroll: true });

  const respect = document.querySelector('[data-graphique-respect]');
  const r = graphiques.respect;
  const videR = r.taux === null;
  document.querySelector('[data-vide-respect]').hidden = !videR;
  respect.hidden = videR;
  respect.replaceChildren(...(videR ? [] : [creerGraphiqueAnneau({
    parts: partsRespect(r),
    centre: { valeur: texteTaux(r.taux), libelle: `${r.respectes} sur ${r.resolus}` },
    etiquette: 'Tickets résolus ou clos selon le respect de l’échéance de résolution',
  })]));
  afficherPeriode(graphiques.periode);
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
  afficherGraphiques(resultat.graphiques);
  afficherPrioritaires(resultat.prioritaires);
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
