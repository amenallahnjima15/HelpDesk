// jauge.js — jauge d'échéance SLA, élément signature de l'interface.
//
// Elle reçoit des valeurs déjà calculées par domaine/sla.js :
// { consomme, seuil, etat, segmentsSuspendus, texte, taille, libelle }
// - consomme : part du délai consommée, nette des suspensions
//   (0 = début, 1 = échéance, au-delà de 1 = dépassement) ;
// - seuil : seuil d'alerte (0,8 par défaut) ; null = sans repère d'alerte
//   (engagement de prise en charge : RG-SLA-05 ne fixe d'alerte que pour la
//   résolution) ;
// - etat : code de EtatSla (DANS_LES_DELAIS, A_RISQUE, DEPASSE, SUSPENDU,
//   RESPECTE, NON_RESPECTE, SANS_OBJET) ;
// - segmentsSuspendus : liste de [début, fin] en parts du délai ;
// - texte : phrase affichée à côté (« 3 h 20 restantes ») ;
// - taille : « compacte » (ligne de liste) ou « standard » (fiche).
//
// - texte : déjà mis en forme (noyau/format.js) ; libelleJauge n'écrit
//   lui-même aucune durée.
//
// Repère constant (DF-14) : la zone de dépassement est toujours réservée, si
// bien que l'échéance (fin de la piste) est au même endroit sur toutes les
// lignes d'une liste, quel que soit le pourcentage consommé.
//
// geometrieJauge() est pure (testée sans DOM) ; aucun accès au DOM à l'import.

import { EtatSla } from '../domaine/enumerations.js';

export const SEUIL_DEFAUT = 0.8;

/** La zone de dépassement mesure 20 % de la piste et représente 100 à 150 % du délai. */
export const PART_ZONE_DEPASSEMENT = 0.2;
export const CONSOMMATION_MAXIMALE = 1.5;

/** Codes des états acceptés : ceux de EtatSla. */
export const ETATS_JAUGE = Object.freeze(Object.keys(EtatSla));

/** Libellés de EtatSla en minuscules, pour l'aria-label (« …, dans les délais »). */
export const LIBELLES_ETATS = Object.freeze(
  Object.fromEntries(Object.entries(EtatSla).map(([code, texte]) => [code, texte.toLocaleLowerCase('fr-FR')])),
);

/** Largeur de la piste : la zone de dépassement (20 % de la piste) est toujours réservée. */
export const LARGEUR_PISTE = 100 / (1 + PART_ZONE_DEPASSEMENT);

const modificateur = (code) => code.toLowerCase().replaceAll('_', '-');

const borner = (valeur, min, max) => Math.min(max, Math.max(min, valeur));
const arrondir = (valeur) => Math.round(valeur * 1000) / 1000;

/**
 * Calcule la géométrie de la jauge, en pourcentages de la largeur totale
 * du composant.
 *
 * @returns {{
 *   etat: string, consomme: number, pourcentage: number, depassement: boolean,
 *   largeurPiste: number, largeurZone: number, remplissage: number,
 *   remplissageZone: number, seuil: number|null,
 *   segments: {debut: number, largeur: number}[]
 * }}
 */
export function geometrieJauge({ consomme = 0, seuil = SEUIL_DEFAUT, etat = 'DANS_LES_DELAIS', segmentsSuspendus = [] } = {}) {
  const etatConnu = ETATS_JAUGE.includes(etat) ? etat : 'DANS_LES_DELAIS';
  const brut = Number.isFinite(consomme) ? consomme : 0;
  const borne = borner(brut, 0, CONSOMMATION_MAXIMALE);

  const largeurPiste = LARGEUR_PISTE;
  const largeurZone = 100 - LARGEUR_PISTE;

  if (etatConnu === 'SANS_OBJET') {
    return {
      etat: etatConnu,
      consomme: 0,
      pourcentage: 0,
      depassement: false,
      largeurPiste: arrondir(largeurPiste),
      largeurZone: arrondir(largeurZone),
      remplissage: 0,
      remplissageZone: 0,
      seuil: null,
      segments: [],
    };
  }

  // La zone est réservée en permanence ; elle n'est dessinée qu'au-delà de
  // l'échéance, et se remplit de 100 à 150 % du délai.
  const depassement = borne > 1;
  const partZone = depassement ? (borne - 1) / (CONSOMMATION_MAXIMALE - 1) : 0;

  const segments = (Array.isArray(segmentsSuspendus) ? segmentsSuspendus : [])
    .map(([debut, fin]) => [borner(Number(debut) || 0, 0, 1), borner(Number(fin) || 0, 0, 1)])
    .filter(([debut, fin]) => fin > debut)
    .map(([debut, fin]) => ({ debut: arrondir(debut * largeurPiste), largeur: arrondir((fin - debut) * largeurPiste) }));

  return {
    etat: etatConnu,
    consomme: borne,
    pourcentage: Math.round(Math.max(0, brut) * 100),
    depassement,
    largeurPiste: arrondir(largeurPiste),
    largeurZone: arrondir(largeurZone),
    remplissage: arrondir(Math.min(borne, 1) * largeurPiste),
    remplissageZone: arrondir(partZone * largeurZone),
    seuil: seuil === null ? null : arrondir(borner(Number(seuil), 0, 1) * largeurPiste),
    segments,
  };
}

/**
 * Texte complet de l'aria-label (pur).
 * Refonte R1 (correction 6) : le repère vertical de la jauge est expliqué par
 * « seuil d'alerte à N % du délai », N venant du seuil reçu (politique SLA) ;
 * aucune valeur nouvelle. Sans seuil (undefined ou null), rien n'est ajouté.
 */
export function libelleJauge({ libelle = 'Résolution', etat = 'DANS_LES_DELAIS', texte = '', consomme = 0, seuil } = {}) {
  const g = geometrieJauge({ consomme, etat });
  if (g.etat === 'SANS_OBJET') return `${libelle} : sans objet`;
  const morceaux = [`${libelle} : ${g.pourcentage} % du délai consommé`];
  if (Number.isFinite(seuil)) morceaux.push(`seuil d’alerte à ${Math.round(borner(seuil, 0, 1) * 100)} % du délai`);
  if (texte) morceaux.push(texte);
  morceaux.push(LIBELLES_ETATS[g.etat]);
  return morceaux.join(', ');
}

/* ---------- Rendu (DOM, appelé seulement à la demande) ---------- */

function bloc(classe, gauche, largeur) {
  const span = document.createElement('span');
  span.className = classe;
  if (gauche !== undefined) span.style.left = `${gauche}%`;
  if (largeur !== undefined) span.style.width = `${largeur}%`;
  return span;
}

/**
 * Crée une jauge.
 * @returns {HTMLSpanElement} <span class="jauge …"> contenant la piste (role="img") et le texte
 */
export function creerJauge(options = {}) {
  const { texte = '', taille = 'compacte' } = options;
  const g = geometrieJauge(options);

  const jauge = document.createElement('span');
  jauge.className = `jauge jauge-${taille === 'standard' ? 'standard' : 'compacte'} jauge-etat-${modificateur(g.etat)}`;

  const graphique = document.createElement('span');
  graphique.className = 'jauge-graphique';
  graphique.setAttribute('role', 'img');
  // Le seuil cité est celui que la jauge dessine (SEUIL_DEFAUT si absent, rien si null).
  const seuilDessine = g.seuil === null ? null : (options.seuil ?? SEUIL_DEFAUT);
  graphique.setAttribute('aria-label', libelleJauge({ ...options, seuil: seuilDessine }));

  const piste = bloc('jauge-piste', 0, g.largeurPiste);
  if (g.etat !== 'SANS_OBJET') {
    piste.append(bloc('jauge-remplissage', 0, (g.remplissage / g.largeurPiste) * 100));
    for (const segment of g.segments) {
      piste.append(bloc('jauge-suspension', (segment.debut / g.largeurPiste) * 100, (segment.largeur / g.largeurPiste) * 100));
    }
  }
  graphique.append(piste);

  if (g.depassement) {
    const zone = bloc('jauge-zone', g.largeurPiste, g.largeurZone);
    zone.append(bloc('jauge-remplissage jauge-remplissage-zone', 0, (g.remplissageZone / g.largeurZone) * 100));
    graphique.append(zone);
  }

  if (g.seuil !== null) graphique.append(bloc('jauge-seuil', g.seuil));

  const libelleTexte = document.createElement('span');
  libelleTexte.className = 'jauge-texte chiffres';
  // Le texte est déjà dans l'aria-label : masqué pour ne pas être lu deux fois.
  libelleTexte.setAttribute('aria-hidden', 'true');
  libelleTexte.textContent = g.etat === 'SANS_OBJET' ? texte || EtatSla.SANS_OBJET : texte;

  jauge.append(graphique, libelleTexte);
  return jauge;
}

/**
 * Remplace chaque élément [data-jauge] par une jauge, d'après ses attributs :
 * data-consomme, data-seuil, data-etat, data-texte, data-taille, data-libelle,
 * data-segments (JSON, ex. « [[0.3,0.45]] »). Prépare le rendu par une JSP.
 */
export function initialiserJauges(racine = document) {
  for (const element of racine.querySelectorAll('[data-jauge]')) {
    const d = element.dataset;
    let segmentsSuspendus = [];
    try {
      segmentsSuspendus = d.segments ? JSON.parse(d.segments) : [];
    } catch {
      console.warn('data-segments illisible :', d.segments);
    }
    element.replaceWith(
      creerJauge({
        consomme: Number(d.consomme),
        seuil: d.seuil !== undefined ? Number(d.seuil) : SEUIL_DEFAUT,
        etat: d.etat,
        texte: d.texte ?? '',
        taille: d.taille,
        libelle: d.libelle,
        segmentsSuspendus,
      }),
    );
  }
}
