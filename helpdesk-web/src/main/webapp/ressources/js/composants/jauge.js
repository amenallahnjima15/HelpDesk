// jauge.js — jauge d'échéance SLA, élément signature de l'interface.
//
// Elle reçoit des valeurs déjà calculées (le calcul SLA viendra à l'étape 4) :
// { consomme, seuil, etat, segmentsSuspendus, texte, taille, libelle }
// - consomme : part du délai consommée, nette des suspensions
//   (0 = début, 1 = échéance, au-delà de 1 = dépassement) ;
// - seuil : seuil d'alerte (0,8 par défaut) ;
// - etat : delais, risque, depasse, suspendu, respecte, non-respecte, sans-objet ;
// - segmentsSuspendus : liste de [début, fin] en parts du délai ;
// - texte : phrase affichée à côté (« 3 h 20 restantes ») ;
// - taille : « compacte » (ligne de liste) ou « standard » (fiche).
//
// geometrieJauge() est pure (testée sans DOM) ; aucun accès au DOM à l'import.

export const SEUIL_DEFAUT = 0.8;

/** La zone de dépassement mesure 20 % de la piste et représente 100 à 150 % du délai. */
export const PART_ZONE_DEPASSEMENT = 0.2;
export const CONSOMMATION_MAXIMALE = 1.5;

export const ETATS_JAUGE = ['delais', 'risque', 'depasse', 'suspendu', 'respecte', 'non-respecte', 'sans-objet'];

/** Libellés en minuscules, pour l'aria-label (« …, dans les délais »). */
export const LIBELLES_ETATS = {
  delais: 'dans les délais',
  risque: 'à risque',
  depasse: 'dépassé',
  suspendu: 'suspendu',
  respecte: 'respecté',
  'non-respecte': 'non respecté',
  'sans-objet': 'sans objet',
};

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
export function geometrieJauge({ consomme = 0, seuil = SEUIL_DEFAUT, etat = 'delais', segmentsSuspendus = [] } = {}) {
  const etatConnu = ETATS_JAUGE.includes(etat) ? etat : 'delais';
  const brut = Number.isFinite(consomme) ? consomme : 0;
  const borne = borner(brut, 0, CONSOMMATION_MAXIMALE);

  if (etatConnu === 'sans-objet') {
    return {
      etat: etatConnu,
      consomme: 0,
      pourcentage: 0,
      depassement: false,
      largeurPiste: 100,
      largeurZone: 0,
      remplissage: 0,
      remplissageZone: 0,
      seuil: null,
      segments: [],
    };
  }

  // La zone de dépassement n'apparaît qu'au-delà de l'échéance ; la piste
  // laisse alors 20 % de sa propre largeur à cette zone.
  const depassement = borne > 1;
  const largeurPiste = depassement ? 100 / (1 + PART_ZONE_DEPASSEMENT) : 100;
  const largeurZone = depassement ? 100 - largeurPiste : 0;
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
    seuil: arrondir(borner(Number(seuil), 0, 1) * largeurPiste),
    segments,
  };
}

/** Texte complet de l'aria-label (pur). */
export function libelleJauge({ libelle = 'Résolution', etat = 'delais', texte = '', consomme = 0 } = {}) {
  const g = geometrieJauge({ consomme, etat });
  if (g.etat === 'sans-objet') return `${libelle} : sans objet`;
  const morceaux = [`${libelle} : ${g.pourcentage} % du délai consommé`];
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
  jauge.className = `jauge jauge-${taille === 'standard' ? 'standard' : 'compacte'} jauge-etat-${g.etat}`;

  const graphique = document.createElement('span');
  graphique.className = 'jauge-graphique';
  graphique.setAttribute('role', 'img');
  graphique.setAttribute('aria-label', libelleJauge(options));

  const piste = bloc('jauge-piste', 0, g.largeurPiste);
  if (g.etat !== 'sans-objet') {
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
  libelleTexte.textContent = g.etat === 'sans-objet' ? texte || 'Sans objet' : texte;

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
