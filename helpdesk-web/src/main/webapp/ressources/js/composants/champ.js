// champ.js — compteur de caractères des zones de texte.
// <textarea data-compteur-max="4000" aria-describedby="… id-du-compteur">
// <p class="champ-compteur" id="id-du-compteur">120 / 4 000 caractères</p>
// Pas d'attribut maxlength : le dépassement doit rester visible et signalé.
// Aucun accès au DOM à l'import.

const nombre = new Intl.NumberFormat('fr-FR');

/** Texte du compteur (pur). */
export function texteCompteur(longueur, maximum) {
  const base = `${nombre.format(longueur)} / ${nombre.format(maximum)} caractères`;
  return longueur > maximum ? `${base}, ${nombre.format(longueur - maximum)} de trop` : base;
}

/** Branche les compteurs des zones de texte [data-compteur-max] d'un conteneur. */
export function initialiserCompteurs(racine = document) {
  for (const zone of racine.querySelectorAll('textarea[data-compteur-max]')) {
    const maximum = Number(zone.dataset.compteurMax);
    const compteur = racine.querySelector(`#${CSS.escape(zone.dataset.compteur ?? '')}`);
    if (!compteur || !Number.isFinite(maximum)) continue;
    const maj = () => {
      const longueur = zone.value.length;
      compteur.textContent = texteCompteur(longueur, maximum);
      compteur.classList.toggle('champ-compteur-depasse', longueur > maximum);
    };
    zone.addEventListener('input', maj);
    maj();
  }
}
