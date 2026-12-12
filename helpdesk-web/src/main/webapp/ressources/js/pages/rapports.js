// rapports.js — contrôleur de PG-08, rapports SLA (EF-RPT-07, décision DF-35).
//
// Lit la période dans l'adresse (GET du, au), demande les rapports au
// service (services/rapports.js : accès, période, un appel à l'application B
// par bloc, délai de 3 secondes) et les écrit dans les blocs de la vue par
// textContent (ENF-SEC-05). Période refusée : messages près des champs, aucun
// appel au reporting. Reporting en panne ou trop lent : « Service de
// reporting indisponible » et « Réessayer » (PG-08, TF-31). Réglage
// « complementaires » décoché : phrase de DF-41 seulement.

import { lireRapports, periodeDemandee, periodesRapides, surveillerChangements, MESSAGE_REPORTING_INDISPONIBLE, SANS_VALEUR } from '../maquette/services/rapports.js';
import { session } from '../maquette/session.js';
import { creerGraphiqueBarres, axeGradue } from '../composants/graphique-barres.js';
import { creerGraphiqueAnneau } from '../composants/graphique-anneau.js';
import { creerPastilleSla, creerPastilleStatut, creerPriorite, creerMarqueEscalade } from '../composants/pastille.js';
import { adresseFiche } from './tickets-liste.js';
import { initialiserOnglets } from '../composants/onglets.js';

export const MESSAGE_SERVEUR_INDISPONIBLE = 'Le service est momentanément indisponible. Réessayez dans un instant.';

/** Paramètres GET de la page (PG-08), tels que les lirait la servlet ; absent = null. */
export function lireFiltres(recherche) {
  const p = new URLSearchParams(recherche ?? '');
  return { du: p.get('du'), au: p.get('au') };
}

/** « du 08/11/2026 au 08/12/2026 » : période lisible, depuis AAAA-MM-JJ. */
export function textePeriode({ du, au }) {
  const jour = (j) => j.split('-').reverse().join('/');
  return `du ${jour(du)} au ${jour(au)}`;
}

/**
 * Retour de la fiche ouverte depuis les rapports (DF-32 B9) ; onglet : celui
 * qui porte le lien (D-09), rouvert au retour.
 */
export const retourDepuisRapports = (recherche, onglet) => `/app/rapports${recherche ?? ''}${fragmentOnglet(onglet)}`;

/** Fragment d'un onglet des rapports : rien pour la vue d'ensemble (onglet par défaut). */
export function fragmentOnglet(onglet) {
  return onglet && onglet !== 'vue-ensemble' ? `#${onglet}` : '';
}

/** Onglets des rapports (D-09), dans l'ordre de la page. */
export const ONGLETS_RAPPORTS = Object.freeze(['vue-ensemble', 'sla', 'tickets', 'equipes']);

/** Onglet demandé par le fragment de l'adresse (#sla…) ; inconnu ou absent : la vue d'ensemble. */
export function ongletRapports(fragment) {
  const nom = String(fragment ?? '').replace(/^#/, '');
  return ONGLETS_RAPPORTS.includes(nom) ? nom : ONGLETS_RAPPORTS[0];
}

function preparerOnglets() {
  const liste = document.querySelector('[data-onglets]');
  if (!liste) return;
  const choisi = ongletRapports(location.hash);
  for (const o of liste.querySelectorAll('[role="tab"]')) o.setAttribute('aria-selected', String(o.dataset.onglet === choisi));
  initialiserOnglets(liste);
  // L'onglet choisi reste dans l'adresse (sans nouvelle entrée d'historique) :
  // changer de période ou revenir d'une fiche le rouvre.
  liste.addEventListener('click', garderOnglet);
  liste.addEventListener('keyup', garderOnglet);
  garderOnglet();
}

function garderOnglet() {
  const actif = document.querySelector('[data-onglets] [role="tab"][aria-selected="true"]');
  const fragment = fragmentOnglet(actif?.dataset.onglet);
  if (location.hash !== fragment && !(fragment === '' && location.hash === '')) {
    history.replaceState(history.state, '', `${location.pathname}${location.search}${fragment}`);
  }
  const formulaire = document.querySelector('form[data-periode]');
  if (formulaire) formulaire.setAttribute('action', `/app/rapports${fragment}`);
  for (const lien of document.querySelectorAll('[data-periodes-rapides] a[href]')) {
    lien.href = `${lien.getAttribute('href').split('#')[0]}${fragment}`;
  }
}

/**
 * Barres d'un groupe de taux (B5, B7) : largeur sur l'échelle 0-100 %, valeur
 * écrite ; sans valeur, barre vide et « — ». Données pures, sans DOM.
 * @param {{ cle: string, libelle: string, taux: number|null, texte: string }[]} lignes
 */
export function barresTaux(lignes) {
  return lignes.map((l) => ({ cle: l.cle, libelle: l.libelle, largeur: l.taux === null ? 0 : Math.max(0, Math.min(100, l.taux)), texte: l.taux === null ? SANS_VALEUR : l.texte }));
}

const $ = (selecteur, racine = document) => racine.querySelector(selecteur);

function cloner(cle) {
  return $(`template[data-modele="${cle}"]`).content.firstElementChild.cloneNode(true);
}

function texte(racine, nom, valeur) {
  $(`[data-champ="${nom}"]`, racine).textContent = valeur ?? '';
}

function remplacer(racine, nom, element) {
  const emplacement = $(`[data-emplacement="${nom}"]`, racine);
  const nouveau = element ?? document.createElement('span');
  nouveau.dataset.emplacement = nom;
  emplacement.replaceWith(nouveau);
}

function remplirCorps(table, lignes, videTexte) {
  const corps = $('[data-lignes]', table);
  if (lignes.length === 0) {
    const vide = cloner('ligne-vide');
    const cellule = $('[data-champ="cellule"]', vide);
    cellule.colSpan = table.querySelectorAll('thead th').length;
    cellule.textContent = videTexte;
    corps.replaceChildren(vide);
  } else {
    corps.replaceChildren(...lignes);
  }
}

/**
 * Place un graphique dans sa figure (refonte R4). axe, s'il est donné, vient
 * de axeGradue (refonte R5) : borne arrondie au palier lisible et graduations
 * régulières, chacune placée à sa part de la piste (style left, aucune donnée
 * saisie). Les valeurs écrites des barres ne changent pas.
 */
function placerGraphique(cle, graphique, axe) {
  $(`[data-graphique="${cle}"]`).replaceChildren(graphique);
  const ligne = $(`[data-axe="${cle}"]`);
  if (!ligne || !axe) return;
  ligne.replaceChildren(...axe.graduations.map((g) => {
    const graduation = document.createElement('span');
    graduation.className = 'rapports-graduation chiffres';
    graduation.style.left = `${(g / axe.borne) * 100}%`;
    graduation.textContent = String(g);
    return graduation;
  }));
}

/** Groupe de décomptes avec son axe gradué : barres sur la borne, axe dessous. */
function graphiqueGradue(cle, barres, etiquette) {
  const axe = axeGradue(Math.max(0, ...barres.map((b) => b.nombre)));
  placerGraphique(cle, creerGraphiqueBarres(barres, { etiquette, borne: axe.borne }), axe);
}

/* ---------- Rendu ---------- */

/** Icône décorative de chaque compteur de la synthèse (refonte R9), par clé du 8.5. */
export const ICONES_COMPTEURS = Object.freeze({
  ticketsCrees: 'plus',
  ticketsResolus: 'coche',
  ticketsClos: 'cadenas',
  ticketsAnnules: 'barre-oblique',
  ticketsRouverts: 'fleche-montante',
  stockOuvert: 'menu',
});

/**
 * Raccourcis de période (refonte R9) : adresse GET de chacun et période
 * affichée (aria-current) ; données pures, sans DOM.
 * @param {{ jours: number, du: string, au: string }[]} periodes du service
 * @param {{ du: string, au: string }} courante période affichée
 */
export function liensPeriodes(periodes, courante) {
  return periodes.map((p) => ({
    ...p,
    adresse: `/app/rapports?${new URLSearchParams({ du: p.du, au: p.au })}`,
    libelle: `${p.jours} j`,
    detail: ` : ${p.jours} derniers jours, ${textePeriode(p)}`,
    actif: p.du === courante.du && p.au === courante.au,
  }));
}

function rendrePeriodesRapides(courante) {
  $('[data-periodes-rapides]').replaceChildren(...liensPeriodes(periodesRapides(), courante).map((p) => {
    const li = cloner('periode-rapide');
    const lien = $('[data-champ="lien"]', li);
    lien.href = p.adresse;
    if (p.actif) lien.setAttribute('aria-current', 'true');
    texte(li, 'jours', p.libelle);
    texte(li, 'detail', p.detail);
    return li;
  }));
  garderOnglet();
}

/** Anneau du respect de la résolution (refonte R9) : parts du reporting, centre écrit. */
function rendreRespect(respect) {
  placerGraphique('respect', creerGraphiqueAnneau({
    parts: [
      { cle: 'dansDelai', libelle: 'Dans le délai', nombre: respect.dansDelai, ton: 'delais' },
      { cle: 'horsDelai', libelle: 'Hors délai', nombre: respect.horsDelai, ton: 'depasse' },
    ],
    centre: { valeur: respect.texte, libelle: 'Dans le délai' },
    etiquette: 'Tickets résolus sur la période',
  }));
}

/**
 * Parts de l'anneau « Répartition par priorité » (pur) : tickets résolus sur la
 * période par priorité (slaParPriorite), couleur de la priorité.
 */
export function partsRepartition(priorites) {
  return priorites.map((p) => ({ cle: p.priorite, libelle: p.libelle, nombre: p.ticketsResolus, ton: `priorite-${p.priorite.toLowerCase()}` }));
}

function rendreRepartition(priorites) {
  const total = priorites.reduce((s, p) => s + p.ticketsResolus, 0);
  placerGraphique('repartition', creerGraphiqueAnneau({
    parts: partsRepartition(priorites),
    centre: { valeur: String(total), libelle: total === 1 ? 'résolu' : 'résolus' },
    etiquette: 'Tickets résolus sur la période, par priorité',
  }));
}

function rendreSynthese(vue) {
  texte(document, 'periodeTexte', textePeriode(vue.periode));
  $('[data-compteurs]').replaceChildren(...vue.synthese.compteurs.map((c) => {
    const li = cloner('compteur');
    li.dataset.compteur = c.cle;
    $('[data-champ="icone"]', li).setAttribute('href', `/ressources/icones/sprite.svg#${ICONES_COMPTEURS[c.cle] ?? 'menu'}`);
    texte(li, 'valeur', String(c.nombre));
    texte(li, 'libelle', c.libelle);
    return li;
  }));
  $('[data-mesures]').replaceChildren(...vue.synthese.mesures.map((m) => {
    const bloc = cloner('mesure');
    bloc.dataset.mesure = m.cle;
    texte(bloc, 'libelle', m.libelle);
    texte(bloc, 'valeur', m.texte);
    return bloc;
  }));
}

function rendrePriorites(priorites) {
  remplirCorps($('[data-priorites]'), priorites.map((p) => {
    const tr = cloner('ligne-priorite');
    remplacer(tr, 'priorite', creerPriorite(p.priorite));
    texte(tr, 'delaiCible', p.delaiCibleTexte);
    texte(tr, 'resolus', String(p.ticketsResolus));
    texte(tr, 'dansDelai', String(p.resolusDansDelai));
    texte(tr, 'horsDelai', String(p.resolusHorsDelai));
    texte(tr, 'taux', p.tauxTexte);
    texte(tr, 'delaiMoyen', p.delaiMoyenTexte);
    return tr;
  }), 'Aucune priorité.');
  // Composant de l'étape 7, puis échelle 0-100 % et valeur écrite (« — » sans valeur).
  const barres = barresTaux(priorites.map((p) => ({ cle: p.priorite, libelle: p.libelle, taux: p.tauxRespectResolution, texte: p.tauxTexte })));
  const graphique = creerGraphiqueBarres(barres.map((b) => ({ cle: b.cle, libelle: b.libelle, nombre: b.largeur })), { etiquette: 'Taux de respect de la résolution par priorité' });
  barres.forEach((b, i) => {
    const element = graphique.children[i];
    $('.graphique-barres-remplissage', element).style.width = `${b.largeur}%`;
    $('.graphique-barres-valeur', element).textContent = b.texte;
  });
  placerGraphique('priorites', graphique);
}

function rendreCharge(charge) {
  remplirCorps($('[data-charge]'), charge.map((c) => {
    const tr = cloner('ligne-charge');
    texte(tr, 'technicien', c.technicien);
    texte(tr, 'equipe', c.equipe);
    for (const champ of ['affectes', 'enCours', 'enAttente', 'rouverts', 'chargeTotale', 'aRisque', 'depasses']) texte(tr, champ, String(c[champ]));
    return tr;
  }), 'Aucun technicien actif.');
  graphiqueGradue('charge', charge.map((c) => ({ cle: String(c.technicienId), libelle: c.technicien, nombre: c.chargeTotale })), 'Charge totale par technicien');
}

function rendreARisque(lignes) {
  texte(document, 'nombreARisque', `(${lignes.length})`);
  const retour = retourDepuisRapports(location.search, 'tickets');
  remplirCorps($('[data-a-risque]'), lignes.map((l) => {
    const tr = cloner('ligne-risque');
    $('[data-champ="lien"]', tr).href = adresseFiche(l.reference, retour);
    texte(tr, 'reference', l.reference);
    texte(tr, 'titre', l.titre);
    remplacer(tr, 'escalade', l.escalade ? creerMarqueEscalade() : null);
    remplacer(tr, 'priorite', creerPriorite(l.priorite));
    remplacer(tr, 'statut', creerPastilleStatut(l.statut));
    texte(tr, 'equipe', l.equipe);
    texte(tr, 'technicien', l.technicienTexte);
    remplacer(tr, 'etat', creerPastilleSla(l.etatResolution));
    texte(tr, 'temps', l.tempsTexte);
    texte(tr, 'echeance', `Résolution : ${l.echeanceTexte}`);
    return tr;
  }), 'Aucun ticket.');
}

function rendreVolumes(volumes) {
  remplirCorps($('[data-volumes]'), volumes.map((v) => {
    const tr = cloner('ligne-volume');
    texte(tr, 'categorie', v.categorie);
    texte(tr, 'type', v.typeLibelle);
    texte(tr, 'tickets', String(v.tickets));
    texte(tr, 'part', v.partTexte);
    return tr;
  }), 'Aucun ticket créé sur la période.');
  // Aucun ticket créé : la ligne « Aucun ticket créé sur la période. » suffit, pas de cadre vide.
  $('[data-graphique-cadre="volumes"]').hidden = volumes.length === 0;
  graphiqueGradue('volumes', volumes.map((v) => ({ cle: `${v.categorie}-${v.type}`, libelle: `${v.categorie} (${v.typeLibelle})`, nombre: v.tickets })), 'Tickets créés par catégorie');
}

/* ---------- États de la page ---------- */

function etat(nom) {
  $('[data-attente]').hidden = nom !== 'attente';
  $('[data-indisponible]').hidden = nom !== 'indisponible';
  const corps = $('[data-corps]');
  corps.hidden = nom !== 'rapports';
  corps.setAttribute('aria-busy', String(nom === 'attente'));
}

function remplirPeriode(valeurs) {
  for (const nom of ['du', 'au']) {
    const champ = $(`[data-periode] [name="${nom}"]`);
    if (valeurs[nom] !== null && valeurs[nom] !== undefined) champ.value = valeurs[nom];
  }
}

function afficherErreursPeriode(erreurs = {}) {
  for (const nom of ['du', 'au']) {
    const champ = $(`[data-periode] [name="${nom}"]`);
    const message = $(`[data-erreur-champ="${nom}"]`);
    message.textContent = erreurs[nom] ?? '';
    message.hidden = !erreurs[nom];
    if (erreurs[nom]) champ.setAttribute('aria-invalid', 'true');
    else champ.removeAttribute('aria-invalid');
  }
}

function afficherIndisponible(texteMessage) {
  etat('indisponible');
  const message = $('[data-indisponible-message]');
  message.textContent = '';
  // Texte écrit après l'affichage : la zone role="alert" l'annonce.
  requestAnimationFrame(() => {
    message.textContent = texteMessage;
  });
}

function afficherMasquee(masquee) {
  $('[data-masquee]').hidden = !masquee;
  if (masquee) $('[data-contenu]').hidden = true;
}

/* ---------- Cycle ---------- */

export async function demarrer() {
  const courante = session.lire();
  if (!courante) return; // la garde a déjà redirigé
  const utilisateur = { id: courante.compte.id };
  preparerOnglets();
  const filtres = lireFiltres(location.search);
  // Période écrite dès l'affichage (défaut : trente derniers jours), même si B ne répond pas.
  const demandee = periodeDemandee(filtres);
  remplirPeriode(demandee);
  // Raccourcis écrits dès l'affichage, eux aussi (ils ne demandent rien à B).
  rendrePeriodesRapides(demandee);
  let enCours = null;

  async function calculer() {
    if (enCours) return enCours;
    enCours = (async () => {
      etat('attente');
      try {
        const vue = await lireRapports(utilisateur, filtres);
        afficherMasquee(vue.masquee);
        if (vue.masquee) return;
        afficherErreursPeriode({});
        remplirPeriode(vue.periode);
        rendrePeriodesRapides(vue.periode);
        rendreSynthese(vue);
        rendreRespect(vue.respect);
        rendreRepartition(vue.priorites);
        rendrePriorites(vue.priorites);
        rendreCharge(vue.charge);
        rendreARisque(vue.aRisque);
        rendreVolumes(vue.volumes);
        $('[data-calcul]').textContent = `Calculé le ${vue.calculeLeTexte}`;
        etat('rapports');
      } catch (erreur) {
        if (erreur?.code === 'PERIODE_INVALIDE') {
          // Période refusée (PG-08) : messages près des champs, reporting non interrogé.
          etat('aucun');
          afficherErreursPeriode(erreur.champs);
          $(`[data-periode] [name="${erreur.champs.du ? 'du' : 'au'}"]`).focus();
        } else if (erreur?.code === 'REPORTING_INDISPONIBLE') {
          afficherIndisponible(MESSAGE_REPORTING_INDISPONIBLE);
        } else if (erreur?.code === 'SERVEUR_INDISPONIBLE') {
          afficherIndisponible(MESSAGE_SERVEUR_INDISPONIBLE);
        } else {
          throw erreur; // page 403 ou 500 (app.js)
        }
      } finally {
        enCours = null;
      }
    })();
    return enCours;
  }

  $('[data-reessayer]').addEventListener('click', () => calculer());
  // Réglage des fonctions complémentaires changé (DF-06) : la page se relit.
  surveillerChangements((origine) => {
    if (origine === 'complementaires') calculer();
  });
  await calculer();
}
