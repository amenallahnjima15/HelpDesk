// supervision.js — contrôleur de PG-07, supervision (CU-09, décision DF-34).
//
// Un seul appel au service (tableauSupervision) rend compteurs, files,
// charge et politiques ; la page les écrit dans les blocs de la vue par
// textContent (ENF-SEC-05). Filtre par équipe et file entière lus dans
// l'adresse (GET, B3, B7). Actualisation toutes les 30 secondes, au retour
// sur l'onglet et sur signal de changement (horloge, données, réglages),
// comme l'accueil (B9). Liens vers la fiche par adresseFiche, avec retour
// vers la supervision (DF-32 B9) ; actions par adresseAction (PG-06).

import { tableauSupervision, surveillerChangements, adresseSupervision } from '../maquette/services/supervision.js';
import { session } from '../maquette/session.js';
import { verifierSessionSansActivite } from '../maquette/gabarit.js';
import { creerJauge } from '../composants/jauge.js';
import { creerPastilleSla, creerPastilleStatut, creerPriorite, creerMarqueEscalade } from '../composants/pastille.js';
import { adresseFiche } from './tickets-liste.js';
import { adresseAction } from './tickets-detail.js';
import { poserGraphiqueCourbe } from '../composants/graphique-courbe.js';
import { creerGraphiqueAnneau } from '../composants/graphique-anneau.js';

/* ---------- Graphiques (refonte 9 écrans, référence « Supervision ») ---------- */

/** Files reprises dans les alertes, dans l'ordre de la carte. */
export const FILES_ALERTES = Object.freeze(['depasses', 'a-risque', 'retard-prise-en-charge']);

const ALERTES = Object.freeze({
  depasses: { aucun: 'Aucun ticket dépassé', un: '1 ticket dépassé', plusieurs: (n) => `${n} tickets dépassés` },
  'a-risque': { aucun: 'Aucun ticket à risque', un: '1 ticket à risque', plusieurs: (n) => `${n} tickets à risque` },
  'retard-prise-en-charge': {
    aucun: 'Aucun retard de prise en charge',
    un: '1 ticket en retard de prise en charge',
    plusieurs: (n) => `${n} tickets en retard de prise en charge`,
  },
});

/** Texte d'une alerte (pur) : nombre réel de la file, accordé. */
export function texteAlerte(cle, nombre) {
  const a = ALERTES[cle];
  if (nombre === 0) return a.aucun;
  return nombre === 1 ? a.un : a.plusieurs(nombre);
}

/** Parts de l'anneau « Tickets par équipe » : nuances de bleu (C-04), légende écrite. */
export function partsEquipes(parEquipe) {
  return parEquipe.map((p, i) => ({ cle: String(p.equipeId), libelle: p.nom, nombre: p.nombre, ton: `nuance-${(i % 4) + 1}` }));
}

function rendreGraphiques(g, files) {
  const performance = $('[data-graphique-performance]');
  const vide = g.respect.resolus === 0;
  $('[data-vide-performance]').hidden = !vide;
  $('[data-performance-du]').textContent = g.respect.du;
  $('[data-performance-au]').textContent = g.respect.au;
  // Actualisation (B10) : redessinée seulement si les données changent.
  poserGraphiqueCourbe(performance, vide ? null : {
    abscisses: g.respect.jours.map((j) => j.libelle),
    series: [{ cle: 'respect', libelle: 'Taux de respect', valeurs: g.respect.jours.map((j) => j.taux) }],
    titre: `Taux de respect de l’échéance de résolution par jour, du ${g.respect.du} au ${g.respect.au}`,
    borne: 100,
    unite: `${String.fromCodePoint(0x202f)}%`,
  });

  const equipes = $('[data-graphique-equipes]');
  $('[data-vide-equipes]').hidden = g.actifs > 0;
  equipes.replaceChildren(...(g.actifs === 0 ? [] : [creerGraphiqueAnneau({
    parts: partsEquipes(g.parEquipe),
    centre: { valeur: String(g.actifs), libelle: g.actifs === 1 ? 'ticket actif' : 'tickets actifs' },
    etiquette: 'Tickets actifs par équipe',
  })]));

  for (const cle of FILES_ALERTES) {
    const lien = $(`[data-alerte="${cle}"]`);
    const nombre = files.find((f) => f.cle === cle)?.nombre ?? 0;
    $('[data-alerte-texte]', lien).textContent = texteAlerte(cle, nombre);
    // Nombre tombé à 0 pendant que le lien a le focus : il reste focalisable
    // (tabindex -1) pour que le focus ne retombe pas sur la page (B10).
    if (nombre > 0) {
      lien.href = `#${cle}`;
      lien.removeAttribute('tabindex');
    } else {
      if (lien === document.activeElement) lien.tabIndex = -1;
      lien.removeAttribute('href');
    }
    lien.toggleAttribute('data-positif', nombre > 0);
  }
}

/** Période d'actualisation (B9), comme l'accueil. */
export const PERIODE_RAFRAICHISSEMENT_MS = 30000;

export const MESSAGE_INDISPONIBLE = 'Le service est momentanément indisponible. Réessayez dans un instant.';

/** Ligne « calculé à » sous le titre. */
export const texteCalcul = (heure) => `Chiffres calculés le ${heure}.`;

/** Échec d'une actualisation : l'affichage précédent reste, daté. */
export const texteEchecMiseAJour = (heure) => `Mise à jour impossible ; chiffres calculés le ${heure}.`;

/** Libellés des boutons d'action des files (B4). */
export const LIBELLES_ACTIONS = Object.freeze({ affecter: 'Affecter', cloturerOffice: 'Clôturer d’office' });

/**
 * Retour de la fiche ouverte depuis une file (DF-32 B9) : la supervision,
 * avec son filtre et l'ancre de la file.
 * @param {string} recherche partie « ?… » de l'adresse courante
 * @param {string} ancre ancre de la file
 */
export function retourDepuisFile(recherche, ancre) {
  return `/app/supervision${recherche ?? ''}#${ancre}`;
}

/**
 * Paramètres GET de la page (B3, B7), tels que les lirait la servlet.
 * @param {string} recherche
 * @returns {{ equipe: string|null, file: string|null }}
 */
export function lireFiltres(recherche) {
  const p = new URLSearchParams(recherche ?? '');
  return { equipe: p.get('equipe'), file: p.get('file') };
}

const $ = (selecteur, racine = document) => racine.querySelector(selecteur);
const $$ = (selecteur, racine = document) => [...racine.querySelectorAll(selecteur)];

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

/** Nombre : lien vers la liste qui le contient, ou texte simple s'il est nul (B2). */
function nombreOuLien(cellule, nombre, adresse) {
  if (adresse) {
    const lien = document.createElement('a');
    lien.href = adresse;
    lien.textContent = String(nombre);
    cellule.replaceChildren(lien);
  } else {
    cellule.textContent = String(nombre);
  }
}

/* ---------- Rendu ---------- */

function rendreFiltre(vue) {
  const select = $('[data-equipes]');
  for (const option of [...select.options].slice(1)) option.remove();
  for (const e of vue.equipes) {
    const option = document.createElement('option');
    option.value = String(e.id);
    option.textContent = e.nom;
    select.append(option);
  }
  select.value = vue.filtre.equipe === null ? '' : String(vue.filtre.equipe);
  const avertissement = $('[data-equipe-inconnue]');
  texte(avertissement, 'equipeInconnue', vue.filtre.message);
  avertissement.hidden = !vue.filtre.message;
}

function ligneDeFile(l, file, avecAction) {
  const tr = cloner('ligne-file');
  const lien = $('[data-champ="lien"]', tr);
  const retour = retourDepuisFile(location.search, file.ancre);
  lien.href = adresseFiche(l.reference, retour);
  texte(tr, 'reference', l.reference);
  texte(tr, 'titre', l.titre);
  remplacer(tr, 'escalade', l.escalade ? creerMarqueEscalade() : null);
  remplacer(tr, 'priorite', creerPriorite(l.priorite));
  remplacer(tr, 'statut', creerPastilleStatut(l.statut));
  texte(tr, 'equipe', l.equipe.nom);
  texte(tr, 'technicien', l.technicien ?? 'Non affecté');
  const e = l.engagement;
  $('[data-emplacement="jauge"]', tr).replaceChildren(creerJauge({
    consomme: e.jauge.consomme,
    seuil: e.jauge.seuil,
    etat: e.etat,
    segmentsSuspendus: e.jauge.segmentsSuspendus,
    texte: e.tempsTexte,
    taille: 'compacte',
    libelle: e.libelle,
  }));
  remplacer(tr, 'etat', creerPastilleSla(e.etat));
  texte(tr, 'echeance', `${e.libelle} : ${e.echeanceTexte}`);
  if (avecAction) {
    const cellule = cloner('action');
    const bouton = $('[data-champ="action"]', cellule);
    if (l.action) {
      bouton.href = adresseAction(l.reference, l.action, retour);
      bouton.textContent = LIBELLES_ACTIONS[l.action];
      const precision = document.createElement('span');
      precision.className = 'visuellement-masque';
      precision.textContent = ` le ticket ${l.reference}`;
      bouton.append(precision);
    } else {
      bouton.remove();
    }
    tr.append(cellule);
  }
  return tr;
}

function rendreFile(file) {
  const section = $(`[data-file="${file.cle}"]`);
  $('[data-nombre]', section).textContent = `(${file.nombre})`;
  const lien = $('[data-lien]', section);
  lien.hidden = file.lien === null;
  if (file.lien) {
    lien.href = file.lien.adresse;
    lien.textContent = file.lien.texte;
  }
  const colonnes = $$('thead th', section).length;
  const avecAction = $$('thead th', section).some((th) => th.textContent === 'Action');
  const corps = $('[data-lignes]', section);
  if (file.lignes.length === 0) {
    const vide = cloner('ligne-vide');
    $('[data-champ="cellule"]', vide).colSpan = colonnes; // « Aucun ticket. » (CU-09 A1)
    corps.replaceChildren(vide);
  } else {
    corps.replaceChildren(...file.lignes.map((l) => ligneDeFile(l, file, avecAction)));
  }
}

/**
 * Adresse d'un nombre de la synthèse (DF-53) : la liste filtrée rendue par le
 * service pour la file, sinon l'adresse de la file entière (DF-34) ; null pour
 * une file vide (le nombre n'est alors pas un lien). « Escaladés » mène à sa
 * file sur cette même page (#escalades), comme le compteur de l'accueil
 * (réponse R4 : un même chiffre mène au même endroit partout), filtre d'équipe
 * gardé.
 * @param {{ cle: string, nombre: number, lien: { adresse: string }|null }} file
 * @param {number|null} equipe identifiant de l'équipe filtrée
 * @param {boolean} avecListe vrai si la file a une liste filtrée (lien.adresse vers /app/tickets)
 */
export function adresseSynthese(file, equipe, avecListe) {
  if (file.nombre === 0) return null;
  if (FILES_DE_LA_PAGE.includes(file.cle)) return `${adresseSupervision({ equipe })}#${file.cle}`;
  if (avecListe && file.lien) return file.lien.adresse;
  return adresseSupervision({ equipe, file: file.cle }); // ancre de la file comprise
}

/** Files sans liste filtrée (DF-34) : leur nombre mène à la file entière. */
export const FILES_SANS_LISTE = Object.freeze(['retard-prise-en-charge', 'validations-echues']);

/** Files dont le nombre mène à leur ancre sur cette page, comme à l'accueil (ADRESSE_ESCALADES). */
export const FILES_DE_LA_PAGE = Object.freeze(['escalades']);

function rendreSynthese(vue) {
  for (const file of vue.files) {
    const lien = $(`[data-synthese="${file.cle}"]`);
    if (!lien) continue;
    $('[data-valeur]', lien).textContent = String(file.nombre);
    const adresse = adresseSynthese(file, vue.filtre.equipe, !FILES_SANS_LISTE.includes(file.cle));
    if (adresse) lien.href = adresse;
    else lien.removeAttribute('href');
    // Couleur du temps au-dessus de zéro seulement (« À risque », « Dépassés »).
    lien.toggleAttribute('data-positif', file.nombre > 0);
  }
}

function rendreCompteurs(c) {
  const table = $('[data-compteurs]');
  $('[data-lignes]', table).replaceChildren(...c.lignes.map((ligne) => {
    const tr = cloner('ligne-compteurs');
    texte(tr, 'statut', ligne.libelle);
    for (const cellule of ligne.cellules) nombreOuLien($(`[data-cellule="${cellule.priorite}"]`, tr), cellule.nombre, cellule.adresse);
    nombreOuLien($('[data-cellule="total"]', tr), ligne.total, ligne.adresse);
    return tr;
  }));
  const pied = cloner('ligne-compteurs');
  pied.classList.add('compteurs-pied');
  texte(pied, 'statut', 'Total');
  for (const t of c.totaux) nombreOuLien($(`[data-cellule="${t.priorite}"]`, pied), t.nombre, t.adresse);
  nombreOuLien($('[data-cellule="total"]', pied), c.total, c.adresseTotal);
  $('[data-totaux]', table).replaceChildren(pied);
}

function rendreCharge(charge) {
  $('[data-charge] [data-lignes]').replaceChildren(...charge.map((c) => {
    const tr = cloner('ligne-charge');
    texte(tr, 'technicien', c.technicien.nomComplet);
    texte(tr, 'equipe', c.equipe.nom);
    for (const champ of ['affectes', 'enCours', 'enAttente', 'rouverts', 'total', 'aRisque', 'depasses']) texte(tr, champ, String(c[champ]));
    // Couleur SLA réservée aux nombres « À risque » et « Dépassés » non nuls.
    if (c.aRisque > 0) $('[data-champ="aRisque"]', tr).dataset.positif = '';
    if (c.depasses > 0) $('[data-champ="depasses"]', tr).dataset.positif = '';
    return tr;
  }));
}

function rendrePolitiques(politiques) {
  $('[data-politiques] [data-lignes]').replaceChildren(...politiques.map((p) => {
    const tr = cloner('ligne-politique');
    remplacer(tr, 'priorite', creerPriorite(p.priorite));
    texte(tr, 'priseEnCharge', p.priseEnChargeTexte);
    texte(tr, 'resolution', p.resolutionTexte);
    texte(tr, 'seuil', p.seuilTexte);
    return tr;
  }));
}

function afficher(vue) {
  rendreFiltre(vue);
  $('[data-calcul]').textContent = texteCalcul(vue.calculeLeTexte);
  rendreSynthese(vue);
  rendreGraphiques(vue.graphiques, vue.files);
  rendreCompteurs(vue.compteurs);
  for (const file of vue.files) rendreFile(file);
  rendreCharge(vue.charge);
  rendrePolitiques(vue.politiques);
  $('[data-indisponible]').hidden = true;
  const corps = $('[data-corps]');
  corps.hidden = false;
  corps.removeAttribute('aria-busy');
}

function afficherIndisponible() {
  $('[data-corps]').hidden = true;
  const bloc = $('[data-indisponible]');
  bloc.hidden = false;
  const message = $('[data-indisponible-message]', bloc);
  message.textContent = '';
  requestAnimationFrame(() => {
    message.textContent = MESSAGE_INDISPONIBLE;
  });
}

/**
 * File complémentaire ouverte en entier par son adresse, réglage C décoché
 * (DF-41) : le titre de la file, la phrase et le lien de retour à la
 * supervision ; tout le reste est retiré de la page.
 */
function rendreMasquee(vue) {
  const titre = $('.supervision-titres h1');
  titre.textContent = vue.file.titre;
  document.title = `${vue.file.titre} — HelpDesk SLA`;
  for (const selecteur of ['[data-calcul]', '[data-filtre]', '[data-equipe-inconnue]', '[data-indisponible]', '[data-corps]']) $(selecteur)?.remove();
  const bloc = $('[data-masquee]');
  $('[data-lien-masquee]', bloc).href = vue.adresseRetour;
  bloc.hidden = false;
}

/** Contenu écrit après le chargement : l'ancre de l'adresse est rejointe une fois rendu. */
function rejoindreAncre() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!id) return;
  const cible = document.getElementById(id);
  if (cible && cible.getClientRects().length > 0) cible.scrollIntoView();
}

/* ---------- Cycle ---------- */

export async function demarrer() {
  const courante = session.lire();
  if (!courante) return; // la garde a déjà redirigé
  const utilisateur = { id: courante.compte.id };
  const filtres = lireFiltres(location.search);
  let dernier = null;
  let masquee = false;
  let enCours = null;
  let aRefaire = false;

  async function calculer({ automatique }) {
    if (enCours) {
      aRefaire = true;
      return enCours;
    }
    enCours = (async () => {
      try {
        if (automatique && !verifierSessionSansActivite()) return; // redirection vers /connexion
        const vue = await tableauSupervision(utilisateur, filtres);
        if (vue.masquee) {
          masquee = true;
          rendreMasquee(vue);
          return;
        }
        $('[data-masquee]')?.remove();
        dernier = vue;
        afficher(vue);
      } catch (erreur) {
        if (erreur?.code !== 'SERVEUR_INDISPONIBLE') throw erreur; // page 500 (app.js)
        if (dernier) $('[data-calcul]').textContent = texteEchecMiseAJour(dernier.calculeLeTexte);
        else afficherIndisponible();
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
    calculer({ automatique: true });
  };

  $('[data-reessayer]').addEventListener('click', async () => {
    await calculer({ automatique: false });
    rejoindreAncre();
  });

  await calculer({ automatique: false });
  // DF-41 : page réduite, rien à recalculer ; la page normale revient au rechargement.
  if (masquee) return;
  rejoindreAncre();

  setInterval(rafraichir, PERIODE_RAFRAICHISSEMENT_MS);
  document.addEventListener('visibilitychange', rafraichir);
  surveillerChangements(rafraichir);
}
