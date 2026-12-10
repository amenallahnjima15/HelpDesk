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
 * @param {{ nombre: number }[]} barres
 * @returns {number[]}
 */
export function echelleBarres(barres) {
  const nombres = barres.map((b) => (Number.isFinite(b.nombre) && b.nombre > 0 ? b.nombre : 0));
  const maximum = Math.max(0, ...nombres);
  return nombres.map((n) => (maximum === 0 ? 0 : Math.round((n / maximum) * 1000) / 10));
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
 * @param {{ etiquette?: string }} [options] etiquette : nom de la liste (aria-label)
 * @returns {HTMLUListElement} <ul class="graphique-barres">
 */
export function creerGraphiqueBarres(barres, { etiquette } = {}) {
  const largeurs = echelleBarres(barres);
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
