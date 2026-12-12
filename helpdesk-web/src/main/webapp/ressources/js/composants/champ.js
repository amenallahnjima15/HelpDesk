// champ.js — compteur de caractères des zones de texte ; bouton « Afficher
// le mot de passe » des champs à icône (refonte R7).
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

/**
 * Type du champ de mot de passe selon l'état du bouton (pur) : affiché
 * (aria-pressed vrai) -> text, sinon password.
 */
export function typeMotDePasse(affiche) {
  return affiche ? 'text' : 'password';
}

/**
 * Boutons « Afficher le mot de passe » (refonte R7, PG-01) :
 * <button type="button" class="champ-saisie-bouton" aria-pressed="false"
 *   aria-controls="id-du-champ" aria-label="Afficher le mot de passe" data-affiche-mot-de-passe>
 * Libellé fixe, état dans aria-pressed (bouton bascule) ; le bouton n'agit que
 * sur le type du champ (password ou text), sans autre effet. Le champ est
 * remasqué à chaque envoi du formulaire.
 */
export function initialiserAffichageMotDePasse(racine = document) {
  for (const bouton of racine.querySelectorAll('[data-affiche-mot-de-passe]')) {
    const champ = racine.querySelector(`#${CSS.escape(bouton.getAttribute('aria-controls') ?? '')}`);
    if (!champ) continue;
    const appliquer = (affiche) => {
      bouton.setAttribute('aria-pressed', String(affiche));
      champ.type = typeMotDePasse(affiche);
    };
    bouton.addEventListener('click', () => appliquer(bouton.getAttribute('aria-pressed') !== 'true'));
    champ.form?.addEventListener('submit', () => appliquer(false));
  }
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
