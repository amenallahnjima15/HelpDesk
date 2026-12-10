// menu.js — menu déroulant d'actions (modèle ARIA « menu button »).
// <div class="menu">
//   <button type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="m1">Autres actions</button>
//   <ul role="menu" id="m1" hidden>
//     <li role="none"><button type="button" role="menuitem" tabindex="-1" data-valeur="requalifier">Requalifier</button></li>
//   </ul>
// </div>
// Flèches haut et bas (en boucle), Origine et Fin, Échap et Tab ferment ;
// clic à l'extérieur ferme ; le focus revient au bouton. Un choix émet
// « menu:choix » ({ valeur, libelle }) sur le conteneur .menu.
// Aucun accès au DOM à l'import.

export function initialiserMenu(conteneur) {
  const bouton = conteneur.querySelector('[aria-haspopup="menu"]');
  const liste = document.getElementById(bouton?.getAttribute('aria-controls') ?? '');
  if (!bouton || !liste) return;
  const elements = () => [...liste.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])')];

  const estOuvert = () => bouton.getAttribute('aria-expanded') === 'true';

  function fermer({ rendreFocus = true } = {}) {
    if (!estOuvert()) return;
    bouton.setAttribute('aria-expanded', 'false');
    liste.hidden = true;
    document.removeEventListener('pointerdown', clicExterieur, true);
    if (rendreFocus) bouton.focus();
  }

  function ouvrir(position = 'premier') {
    bouton.setAttribute('aria-expanded', 'true');
    liste.hidden = false;
    const choix = elements();
    (position === 'dernier' ? choix[choix.length - 1] : choix[0])?.focus();
    document.addEventListener('pointerdown', clicExterieur, true);
  }

  function clicExterieur(evenement) {
    if (!conteneur.contains(evenement.target)) fermer({ rendreFocus: false });
  }

  bouton.addEventListener('click', () => (estOuvert() ? fermer() : ouvrir()));
  bouton.addEventListener('keydown', (evenement) => {
    if (evenement.key === 'ArrowDown') {
      evenement.preventDefault();
      ouvrir('premier');
    } else if (evenement.key === 'ArrowUp') {
      evenement.preventDefault();
      ouvrir('dernier');
    }
  });

  liste.addEventListener('keydown', (evenement) => {
    const choix = elements();
    const i = choix.indexOf(document.activeElement);
    const cibles = {
      ArrowDown: choix[(i + 1) % choix.length],
      ArrowUp: choix[(i - 1 + choix.length) % choix.length],
      Home: choix[0],
      End: choix[choix.length - 1],
    };
    if (cibles[evenement.key]) {
      evenement.preventDefault();
      cibles[evenement.key].focus();
    } else if (evenement.key === 'Escape') {
      evenement.preventDefault();
      fermer();
    } else if (evenement.key === 'Tab') {
      fermer({ rendreFocus: false });
    }
  });

  liste.addEventListener('click', (evenement) => {
    const choix = evenement.target.closest('[role="menuitem"]');
    if (!choix || choix.getAttribute('aria-disabled') === 'true') return;
    fermer();
    conteneur.dispatchEvent(
      new CustomEvent('menu:choix', { bubbles: true, detail: { valeur: choix.dataset.valeur, libelle: choix.textContent.trim() } }),
    );
  });
}
