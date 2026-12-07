// Résolution des directives d'inclusion de la maquette.
//
// <!--#include file="/WEB-INF/vues/commun/entete.html" -->
// deviendra dans l'application A :
// <%@ include file="/WEB-INF/vues/commun/entete.jspf" %>
//
// Comme un include JSP absolu, le chemin part de la racine webapp.

import { readFile } from 'node:fs/promises';
import path from 'node:path';

/** Profondeur maximale d'imbrication ; au-delà, on suppose une boucle. */
export const PROFONDEUR_MAXIMALE = 5;

const DIRECTIVE = /<!--\s*#include\s+file\s*=\s*"([^"]*)"\s*-->/g;

/** Erreur levée lorsqu'une inclusion ne peut pas être résolue. */
export class ErreurInclusion extends Error {
  constructor(message, { fragment, fichierParent } = {}) {
    super(message);
    this.name = 'ErreurInclusion';
    this.fragment = fragment;
    this.fichierParent = fichierParent;
  }
}

/**
 * Convertit un chemin d'inclusion (« /WEB-INF/... ») en chemin disque,
 * en refusant tout chemin qui sortirait de la racine webapp.
 */
function cheminSurDisque(racine, chemin, fichierParent) {
  if (!chemin.startsWith('/') || chemin.includes('\\')) {
    throw new ErreurInclusion(
      `Inclusion refusée : « ${chemin} » doit être un chemin absolu depuis la racine webapp (inclus par ${fichierParent}).`,
      { fragment: chemin, fichierParent },
    );
  }
  const racineAbsolue = path.resolve(racine);
  const cible = path.resolve(racineAbsolue, '.' + chemin);
  const relatif = path.relative(racineAbsolue, cible);
  if (relatif === '' || relatif.startsWith('..') || path.isAbsolute(relatif)) {
    throw new ErreurInclusion(
      `Inclusion refusée : « ${chemin} » sort de la racine webapp (inclus par ${fichierParent}).`,
      { fragment: chemin, fichierParent },
    );
  }
  return cible;
}

/**
 * Remplace chaque directive d'inclusion par le contenu du fragment visé,
 * récursivement.
 *
 * @param {string} html     contenu à traiter
 * @param {object} options
 * @param {string} options.racine      dossier racine webapp sur le disque
 * @param {string} [options.fichier]   chemin (depuis la racine) du contenu traité, pour les messages
 * @param {number} [options.profondeur] profondeur courante (usage interne)
 * @returns {Promise<string>} le HTML sans directive d'inclusion
 */
export async function resoudreInclusions(html, options) {
  const { racine, fichier = '(page)', profondeur = 0 } = options ?? {};
  if (!racine) {
    throw new TypeError('resoudreInclusions : options.racine est obligatoire.');
  }

  const directives = [...html.matchAll(DIRECTIVE)];
  if (directives.length === 0) return html;

  if (profondeur >= PROFONDEUR_MAXIMALE) {
    throw new ErreurInclusion(
      `Inclusions trop imbriquées (plus de ${PROFONDEUR_MAXIMALE} niveaux) dans ${fichier} : boucle d'inclusion probable.`,
      { fragment: directives[0][1], fichierParent: fichier },
    );
  }

  let resultat = '';
  let position = 0;
  for (const directive of directives) {
    const chemin = directive[1].trim();
    const cible = cheminSurDisque(racine, chemin, fichier);

    let contenu;
    try {
      contenu = await readFile(cible, 'utf8');
    } catch (erreur) {
      if (erreur.code === 'ENOENT' || erreur.code === 'EISDIR') {
        throw new ErreurInclusion(
          `Fragment introuvable : « ${chemin} » (inclus par ${fichier}).`,
          { fragment: chemin, fichierParent: fichier },
        );
      }
      throw erreur;
    }

    const contenuResolu = await resoudreInclusions(contenu, {
      racine,
      fichier: chemin,
      profondeur: profondeur + 1,
    });

    resultat += html.slice(position, directive.index) + contenuResolu;
    position = directive.index + directive[0].length;
  }
  return resultat + html.slice(position);
}
