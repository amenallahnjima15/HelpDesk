// palette.js — palette de commandes (décision DF-37, B3), modèle ARIA
// « combobox » avec une liste de choix, dans un dialogue modal.
// <dialog class="dialogue palette" id="palette" aria-labelledby="palette-titre" data-palette>
//   <input role="combobox" aria-controls="palette-resultats" aria-expanded="false" data-palette-champ>
//   <p aria-live="polite" data-palette-etat></p>
//   <ul role="listbox" id="palette-resultats" data-palette-resultats></ul>
// </dialog>
// Le focus reste dans le champ ; l'option active est désignée par
// aria-activedescendant et marquée (fond de surface et trait). Flèches haut
// et bas (en boucle) pour se déplacer, Entrée pour ouvrir, Échap pour fermer ;
// le focus revient au déclencheur. Tab et Maj+Tab tournent dans le dialogue.
// Le module ne sait rien des tickets : la page lui donne `chercher`, qui rend
// des groupes d'options { libelle, detail, executer }. Aucun accès au DOM à
// l'import.

import { ouvrirDialogue, initialiserDialogue } from './dialogue.js';

/** Délai d'attente après la dernière frappe avant de chercher (ms). */
export const DELAI_SAISIE = 120;

const FOCALISABLES = 'input:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** Texte sans casse ni accents, pour comparer un libellé à la saisie. */
export function replier(texte) {
  return String(texte ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('fr').trim();
}

/**
 * Pages dont le libellé contient la saisie (toutes si la saisie est vide).
 * @param {{ libelle: string, href: string }[]} pages
 * @param {string} texte
 */
export function filtrerPages(pages, texte) {
  const motif = replier(texte);
  return pages.filter((p) => motif === '' || replier(p.libelle).includes(motif));
}

/**
 * Indice de l'option suivante au clavier, en boucle.
 * @param {number} actif indice courant (-1 : aucun)
 * @param {number} nombre nombre d'options
 * @param {'ArrowDown'|'ArrowUp'|'Home'|'End'} touche
 */
export function indiceSuivant(actif, nombre, touche) {
  if (nombre === 0) return -1;
  if (touche === 'Home') return 0;
  if (touche === 'End') return nombre - 1;
  if (touche === 'ArrowDown') return actif < 0 ? 0 : (actif + 1) % nombre;
  if (touche === 'ArrowUp') return actif < 0 ? nombre - 1 : (actif - 1 + nombre) % nombre;
  return actif;
}

/**
 * Branche la palette.
 * @param {HTMLDialogElement} dialogue
 * @param {{ chercher: (texte: string) => Promise<{ groupes: { titre: string, options: { libelle: string,
 *   detail?: string, executer: () => void }[] }[], etat: string }> }} options
 * @returns {{ ouvrir: (declencheur?: Element|null) => void, fermer: () => void }}
 */
export function initialiserPalette(dialogue, { chercher }) {
  const champ = dialogue.querySelector('[data-palette-champ]');
  const liste = dialogue.querySelector('[data-palette-resultats]');
  const etat = dialogue.querySelector('[data-palette-etat]');
  let options = [];
  let actif = -1;
  let sequence = 0;
  let attente = null;

  initialiserDialogue(dialogue);

  function marquer(indice) {
    actif = indice;
    options.forEach(({ element }, i) => {
      const est = i === actif;
      element.setAttribute('aria-selected', String(est));
      element.classList.toggle('palette-option-active', est);
    });
    if (actif >= 0) {
      champ.setAttribute('aria-activedescendant', options[actif].element.id);
      options[actif].element.scrollIntoView?.({ block: 'nearest' });
    } else {
      champ.removeAttribute('aria-activedescendant');
    }
  }

  function afficher({ groupes, etat: texteEtat }) {
    const elements = [];
    options = [];
    for (const groupe of groupes) {
      if (groupe.options.length === 0) continue;
      const titre = document.createElement('li');
      titre.setAttribute('role', 'presentation');
      titre.className = 'palette-groupe';
      titre.textContent = groupe.titre;
      elements.push(titre);
      for (const option of groupe.options) {
        const li = document.createElement('li');
        li.id = `${liste.id}-option-${options.length}`;
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');
        li.className = 'palette-option';
        const libelle = document.createElement('span');
        libelle.className = 'palette-option-libelle';
        libelle.textContent = option.libelle;
        li.append(libelle);
        if (option.detail) {
          const detail = document.createElement('span');
          detail.className = 'palette-option-detail';
          detail.textContent = option.detail;
          li.append(detail);
        }
        const indice = options.length;
        li.addEventListener('click', () => executer(indice));
        options.push({ element: li, executer: option.executer });
        elements.push(li);
      }
    }
    liste.replaceChildren(...elements);
    champ.setAttribute('aria-expanded', String(options.length > 0));
    etat.textContent = texteEtat;
    marquer(options.length > 0 ? 0 : -1);
  }

  async function rafraichir() {
    const numero = ++sequence;
    const resultat = await chercher(champ.value);
    if (numero === sequence && dialogue.open) afficher(resultat); // réponse périmée ignorée
  }

  function executer(indice) {
    const option = options[indice];
    if (!option) return;
    dialogue.close();
    option.executer();
  }

  champ.addEventListener('input', () => {
    clearTimeout(attente);
    attente = setTimeout(() => rafraichir().catch((e) => dialogue.dispatchEvent(new CustomEvent('palette:erreur', { detail: e }))), DELAI_SAISIE);
  });

  champ.addEventListener('keydown', (evenement) => {
    if (['ArrowDown', 'ArrowUp'].includes(evenement.key)) {
      evenement.preventDefault();
      marquer(indiceSuivant(actif, options.length, evenement.key));
    } else if (evenement.key === 'Enter') {
      evenement.preventDefault();
      executer(actif);
    }
  });

  // Focus gardé : Tab et Maj+Tab tournent entre les éléments du dialogue.
  dialogue.addEventListener('keydown', (evenement) => {
    if (evenement.key !== 'Tab') return;
    const elements = [...dialogue.querySelectorAll(FOCALISABLES)].filter((e) => e.getClientRects().length > 0);
    if (elements.length === 0) return;
    const premier = elements[0];
    const dernier = elements.at(-1);
    if (evenement.shiftKey && document.activeElement === premier) {
      evenement.preventDefault();
      dernier.focus();
    } else if (!evenement.shiftKey && document.activeElement === dernier) {
      evenement.preventDefault();
      premier.focus();
    }
  });

  // Clic sur le voile (hors de la boîte) : fermeture.
  dialogue.addEventListener('click', (evenement) => {
    if (evenement.target === dialogue) dialogue.close();
  });

  for (const bouton of dialogue.querySelectorAll('[data-ferme-palette]')) {
    bouton.addEventListener('click', () => dialogue.close());
  }

  function ouvrir(declencheur = document.activeElement) {
    if (dialogue.open) {
      champ.focus();
      return;
    }
    champ.value = '';
    liste.replaceChildren();
    options = [];
    marquer(-1);
    ouvrirDialogue(dialogue, declencheur);
    champ.focus();
    rafraichir().catch((e) => dialogue.dispatchEvent(new CustomEvent('palette:erreur', { detail: e })));
  }

  return { ouvrir, fermer: () => dialogue.close() };
}
