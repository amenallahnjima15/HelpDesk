// gabarit.js — comportements communs du gabarit, conservés avec les JSP.
//
// Tiroir du menu sous 768 px (ENF-RSP-01, ENF-RSP-03) : le bouton « Menu »
// porte aria-expanded ; le tiroir ouvert garde le focus (Tab et Maj+Tab
// tournent à l'intérieur) ; Échap, le bouton de fermeture ou un clic hors du
// tiroir le ferment et rendent le focus au bouton. Le reste de la page est
// rendu inerte tant que le tiroir est ouvert. Au-delà de 768 px, le menu est
// remplacé par la barre latérale et le bouton n'est pas affiché.
//
// « Réduire le menu » (refonte R2, DF-47, 1 024 px et plus) : bascule à
// libellé fixe, état dans aria-pressed et sur html[data-menu-reduit] (lu par
// gabarit.css), mémorisé par noyau/preferences.js ; un choix fait dans un
// autre onglet s'applique aussitôt.
//
// Améliorations intégrées de l'étape 15 (DF-37), pour un compte connecté :
// bouton « Thème sombre » (B4), fil d'activité (B2), palette Ctrl K et
// raccourcis clavier (B3, B5). Les modules qui lisent les services sont
// chargés à la demande, après la décision de la garde.

import { preferences } from '../noyau/preferences.js';
import { initialiserBasculeTheme } from '../composants/theme.js';

/** Même seuil que gabarit.css. */
const MEDIA_TIROIR = '(max-width: 767.98px)';

const FOCALISABLES = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export async function demarrer() {
  brancherTiroir();
  if (document.body.dataset.etatSession !== 'connecte') return;
  brancherReductionMenu(document.querySelector('[data-bascule-menu]'));
  initialiserBasculeTheme(document.querySelector('[data-bascule-theme]'), { preferences });
  const [fil, commandes] = await Promise.all([import('./fil-activite.js'), import('./palette-commandes.js')]);
  fil.demarrerFil();
  commandes.demarrerCommandes();
}

/** Pose ou retire l'état « menu réduit » sur la racine (DF-47). */
function appliquerMenuReduit(racine, reduit) {
  if (reduit) racine.dataset.menuReduit = '';
  else delete racine.dataset.menuReduit;
}

function brancherReductionMenu(bouton) {
  if (!bouton) return;
  const racine = document.documentElement;
  const maj = () => {
    const reduit = preferences.menuReduit();
    appliquerMenuReduit(racine, reduit);
    bouton.setAttribute('aria-pressed', String(reduit));
  };
  maj();
  bouton.addEventListener('click', () => {
    preferences.definirMenuReduit(!preferences.menuReduit());
    maj();
  });
  preferences.ecouter((cle) => {
    if (cle.endsWith(':menu-reduit')) maj();
  });
}

function brancherTiroir() {
  const bouton = document.querySelector('[data-ouvre-tiroir]');
  const tiroir = document.querySelector('[data-tiroir]');
  if (!bouton || !tiroir) return; // page sans session : pas de menu
  const media = window.matchMedia(MEDIA_TIROIR);
  const autour = () => [...document.querySelectorAll('body > main, body > footer, body > .lien-evitement, body > .panneau-activite, .panneau-demo')];

  const estOuvert = () => tiroir.hasAttribute('data-ouvert');

  function ouvrir() {
    tiroir.setAttribute('data-ouvert', '');
    bouton.setAttribute('aria-expanded', 'true');
    document.body.dataset.tiroirOuvert = '';
    for (const element of autour()) element.inert = true;
    tiroir.querySelector(FOCALISABLES)?.focus();
  }

  function fermer({ rendreFocus = true } = {}) {
    if (!estOuvert()) return;
    tiroir.removeAttribute('data-ouvert');
    bouton.setAttribute('aria-expanded', 'false');
    delete document.body.dataset.tiroirOuvert;
    for (const element of autour()) element.inert = false;
    if (rendreFocus) bouton.focus();
  }

  bouton.addEventListener('click', () => (estOuvert() ? fermer() : ouvrir()));
  tiroir.querySelector('[data-ferme-tiroir]')?.addEventListener('click', () => fermer());

  document.addEventListener('keydown', (evenement) => {
    if (!estOuvert()) return;
    if (evenement.key === 'Escape') {
      evenement.preventDefault();
      fermer();
      return;
    }
    if (evenement.key !== 'Tab') return;
    const elements = [...tiroir.querySelectorAll(FOCALISABLES)].filter((e) => e.offsetParent !== null);
    if (elements.length === 0) return;
    const premier = elements[0];
    const dernier = elements.at(-1);
    if (evenement.shiftKey && (document.activeElement === premier || !tiroir.contains(document.activeElement))) {
      evenement.preventDefault();
      dernier.focus();
    } else if (!evenement.shiftKey && (document.activeElement === dernier || !tiroir.contains(document.activeElement))) {
      evenement.preventDefault();
      premier.focus();
    }
  });

  // Clic sur le voile, hors du tiroir et du bouton.
  document.addEventListener('click', (evenement) => {
    if (estOuvert() && !tiroir.contains(evenement.target) && !bouton.contains(evenement.target)) {
      fermer({ rendreFocus: false });
    }
  });

  // Passage au-delà de 768 px : le menu redevient horizontal.
  media.addEventListener('change', () => {
    if (!media.matches) fermer({ rendreFocus: false });
  });
}
