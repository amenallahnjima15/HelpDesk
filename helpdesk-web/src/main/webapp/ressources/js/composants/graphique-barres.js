// graphique-barres.js — barres horizontales d'un groupe de décomptes
// (répartition de l'accueil, EF-SUP-04 ; supervision à l'étape 12).
//
// - Échelle commune au groupe : la plus grande valeur occupe toute la piste.
// - Libellé à gauche, valeur en chiffres tabulaires à droite ; une barre à
//   zéro garde sa piste vide. Barres à l'encre : la couleur reste aux états SLA.
// - Chaque barre est un élément de liste dont le nom accessible est
//   « Libellé : N » ; le dessin est aria-hidden. Avec une adresse, la barre
//   est un lien vers la liste qu'elle compte.
//
// echelleBarres() est pure (testée sans DOM) ; aucun accès au DOM à l'import.

/**
 * Largeur de chaque barre, en pourcentage de la piste, sur l'échelle commune
 * du groupe (maximum du groupe = 100 %). Groupe entièrement à zéro : 0 %.
 * Avec une borne (axe gradué, refonte R5), la piste vaut la borne : une barre
 * occupe nombre / borne de la piste, et l'axe dit vrai.
 * @param {{ nombre: number }[]} barres
 * @param {number} [borne] borne droite de l'axe (au moins le maximum du groupe)
 * @returns {number[]}
 */
export function echelleBarres(barres, borne) {
  const nombres = barres.map((b) => (Number.isFinite(b.nombre) && b.nombre > 0 ? b.nombre : 0));
  const maximum = Math.max(0, ...nombres, Number.isFinite(borne) && borne > 0 ? borne : 0);
  return nombres.map((n) => (maximum === 0 ? 0 : Math.round((n / maximum) * 1000) / 10));
}

/**
 * Axe d'un groupe de décomptes (refonte R5, pur) : borne droite arrondie au
 * palier lisible supérieur ou égal au maximum (5, 10, 20, 50, 100, 200…) et
 * graduations régulières entières : cinq intervalles pour 5, 10, 50, 100…,
 * quatre pour 20, 200… Les valeurs des barres ne changent pas.
 * @param {number} maximum plus grande valeur du groupe
 * @returns {{ borne: number, graduations: number[] }}
 */
export function axeGradue(maximum) {
  const m = Number.isFinite(maximum) && maximum > 0 ? maximum : 0;
  let borne = 5;
  let chiffre = 5; // premier chiffre du palier : 1, 2 ou 5
  for (let puissance = 1; borne < m; ) {
    if (chiffre === 5) { chiffre = 1; puissance *= 10; } else chiffre = chiffre === 1 ? 2 : 5;
    borne = chiffre * puissance;
  }
  const intervalles = chiffre === 2 ? 4 : 5;
  const pas = borne / intervalles;
  return { borne, graduations: Array.from({ length: intervalles + 1 }, (_, i) => i * pas) };
}

/** Nom accessible d'une barre (pur). */
export function nomBarre({ libelle, nombre }) {
  return `${libelle} : ${nombre}`;
}

function span(classe, texte) {
  const element = document.createElement('span');
  element.className = classe;
  if (texte !== undefined) element.textContent = texte;
  return element;
}

/**
 * Crée un groupe de barres.
 * @param {{ cle?: string, libelle: string, nombre: number, adresse?: string }[]} barres
 * @param {{ etiquette?: string, borne?: number }} [options] etiquette : nom de la liste
 *   (aria-label) ; borne : borne droite de l'axe gradué (axeGradue), sinon le maximum
 * @returns {HTMLUListElement} <ul class="graphique-barres">
 */
export function creerGraphiqueBarres(barres, { etiquette, borne } = {}) {
  const largeurs = echelleBarres(barres, borne);
  const liste = document.createElement('ul');
  liste.className = 'graphique-barres';
  liste.setAttribute('role', 'list');
  if (etiquette) liste.setAttribute('aria-label', etiquette);

  barres.forEach((barre, i) => {
    const ligne = document.createElement('li');
    ligne.className = 'graphique-barres-element';
    if (barre.cle) ligne.dataset.barre = barre.cle;

    const corps = barre.adresse ? document.createElement('a') : document.createElement('span');
    corps.className = 'graphique-barres-corps';
    if (barre.adresse) corps.href = barre.adresse;

    const libelle = span('graphique-barres-libelle', barre.libelle);
    // Séparateur lu par les lecteurs d'écran seulement : « Libellé : N ».
    const separateur = span('visuellement-masque', ' : ');
    const piste = span('graphique-barres-piste');
    piste.setAttribute('aria-hidden', 'true');
    const remplissage = span('graphique-barres-remplissage');
    remplissage.style.width = `${largeurs[i]}%`;
    piste.append(remplissage);
    const valeur = span('graphique-barres-valeur chiffres', String(barre.nombre));

    corps.append(libelle, separateur, piste, valeur);
    ligne.append(corps);
    liste.append(ligne);
  });
  return liste;
}
