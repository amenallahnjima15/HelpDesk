// pagination.js — pagination en liens GET (?page=n).
// pagesAffichees() est pure ; aucun accès au DOM à l'import.

import { creerIcone } from './icone.js';

export const ELLIPSE = '…';

/**
 * Numéros de pages à afficher, avec des ellipses.
 * Au plus 7 positions : 1, …, voisines de la page courante, …, dernière.
 * Exemple : pagesAffichees(5, 12) -> [1, '…', 4, 5, 6, '…', 12].
 * Une page courante hors limites est ramenée dans [1, total].
 */
export function pagesAffichees(courante, total) {
  const nbPages = Math.max(0, Math.floor(Number(total) || 0));
  if (nbPages === 0) return [];
  const page = Math.min(nbPages, Math.max(1, Math.floor(Number(courante) || 1)));

  if (nbPages <= 7) return Array.from({ length: nbPages }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, ELLIPSE, nbPages];
  if (page >= nbPages - 3) return [1, ELLIPSE, nbPages - 4, nbPages - 3, nbPages - 2, nbPages - 1, nbPages];
  return [1, ELLIPSE, page - 1, page, page + 1, ELLIPSE, nbPages];
}

/** Résumé « 21 à 40 sur 57 tickets » (pur). */
export function resumePagination(courante, parPage, totalElements, nom = 'tickets') {
  if (totalElements <= 0) return `0 ${nom}`;
  const nbPages = Math.ceil(totalElements / parPage);
  const page = Math.min(nbPages, Math.max(1, courante));
  const debut = (page - 1) * parPage + 1;
  const fin = Math.min(totalElements, page * parPage);
  const nombre = new Intl.NumberFormat('fr-FR');
  return `${nombre.format(debut)} à ${nombre.format(fin)} sur ${nombre.format(totalElements)} ${nom}`;
}

/** Adresse par défaut : la page courante avec ?page=n. */
function lienParDefaut(n) {
  return `?page=${n}`;
}

function lien(texte, href, classe) {
  const a = document.createElement('a');
  a.className = classe;
  a.href = href;
  a.textContent = texte;
  return a;
}

/**
 * Crée la navigation de pagination. Aux extrémités, « Précédent » ou
 * « Suivant » sont absents (et non simplement grisés).
 */
export function creerPagination({ courante, parPage = 20, totalElements, nom = 'tickets', lien: faireLien = lienParDefaut }) {
  const nbPages = Math.ceil(totalElements / parPage);
  const page = Math.min(Math.max(1, nbPages), Math.max(1, courante));

  const nav = document.createElement('nav');
  nav.className = 'pagination';
  nav.setAttribute('aria-label', 'Pagination');

  const resume = document.createElement('p');
  resume.className = 'pagination-resume chiffres';
  resume.textContent = resumePagination(page, parPage, totalElements, nom);
  nav.append(resume);

  if (nbPages <= 1) return nav;

  const liste = document.createElement('ul');
  liste.className = 'pagination-liste';
  liste.setAttribute('role', 'list');

  const element = (contenu) => {
    const li = document.createElement('li');
    li.append(contenu);
    liste.append(li);
  };

  if (page > 1) {
    const precedent = lien('Précédent', faireLien(page - 1), 'pagination-lien pagination-precedent');
    precedent.prepend(creerIcone('chevron-gauche'));
    precedent.rel = 'prev';
    element(precedent);
  }

  for (const numero of pagesAffichees(page, nbPages)) {
    if (numero === ELLIPSE) {
      const ellipse = document.createElement('span');
      ellipse.className = 'pagination-ellipse';
      ellipse.setAttribute('aria-hidden', 'true');
      ellipse.textContent = ELLIPSE;
      element(ellipse);
      continue;
    }
    const a = lien(String(numero), faireLien(numero), 'pagination-lien pagination-numero chiffres');
    a.setAttribute('aria-label', `Page ${numero}`);
    if (numero === page) a.setAttribute('aria-current', 'page');
    element(a);
  }

  if (page < nbPages) {
    const suivant = lien('Suivant', faireLien(page + 1), 'pagination-lien pagination-suivant');
    suivant.append(creerIcone('chevron-droite'));
    suivant.rel = 'next';
    element(suivant);
  }

  nav.append(liste);
  return nav;
}
