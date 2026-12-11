// palette-commandes.js — palette Ctrl K, aide et raccourcis clavier de
// l'en-tête (décision DF-37, B3 et B5 ; améliorations intégrées).
//
// Palette : une référence complète propose d'ouvrir la fiche (adresseFiche) ;
// des mots listent au plus 8 tickets visibles, par le service (Q16, même
// cloisonnement que la liste), puis les pages du menu du rôle, lues dans le
// menu déjà rendu (entrées des autres rôles retirées, entrées complémentaires
// masquées exclues), et la commande « Raccourcis clavier ».
// Raccourcis : « ? » aide, Ctrl+K (Cmd+K) palette ; listes de tickets :
// « / » recherche (ou premier filtre si la recherche est masquée), « n »
// nouveau ticket ; fiche : « c » commentaire, « 1 » à « 3 » onglets. Ceux
// d'une touche se désactivent dans l'aide (WCAG 2.1.4), choix mémorisé.

import { session } from '../maquette/session.js';
import { rechercherPalette } from '../maquette/services/activite.js';
import { preferences as preferencesParDefaut } from '../noyau/preferences.js';
import { initialiserPalette, filtrerPages, replier } from '../composants/palette.js';
import { installerRaccourcis } from '../composants/raccourcis.js';
import { ouvrirDialogue, initialiserDialogue } from '../composants/dialogue.js';
import { adresseFiche, MESSAGE_INDISPONIBLE } from './tickets-liste.js';

/** Référence complète d'un ticket (RG-TIC-02 : TK-AAAA-NNNNNN). */
export const MOTIF_REFERENCE = /^TK-[0-9]{4}-[0-9]{6}$/i;

/** Adresse du formulaire de déclaration (raccourci « n »). */
export const ADRESSE_NOUVEAU = '/app/tickets/nouveau';

/** Commandes de la palette, hors pages et tickets. */
export const COMMANDES = Object.freeze([{ cle: 'aide', libelle: 'Raccourcis clavier' }]);

const cheminCourant = () => `${location.pathname}${location.search}`;
const visible = (element) => Boolean(element) && element.getClientRects().length > 0 && !element.closest('[hidden]');

/**
 * Pages du menu du rôle, telles que le gabarit les a rendues : entrées des
 * autres rôles retirées, entrées complémentaires masquées (hidden) exclues.
 * @param {ParentNode} [racine]
 * @returns {{ libelle: string, href: string }[]}
 */
export function pagesDuMenu(racine = document) {
  return [...racine.querySelectorAll('.menu-principal a[href]')]
    .filter((a) => !a.closest('[hidden]'))
    .map((a) => ({ libelle: a.textContent.trim(), href: a.getAttribute('href') }));
}

/** Résumé des résultats, annoncé par la zone aria-live. */
export function texteResultats(tickets, pages) {
  if (tickets + pages === 0) return 'Aucun résultat.';
  const morceaux = [];
  if (tickets > 0) morceaux.push(`${tickets} ${tickets > 1 ? 'tickets' : 'ticket'}`);
  if (pages > 0) morceaux.push(`${pages} ${pages > 1 ? 'pages' : 'page'}`);
  return `${morceaux.join(', ')}.`;
}

/**
 * Touches d'une page : « ? » partout ; « / » et « n » sur la liste des
 * tickets ; « c », « 1 », « 2 », « 3 » sur la fiche.
 * @param {string} page body[data-page]
 * @param {{ aide: () => void, naviguer: (adresse: string) => void }} actions
 * @returns {Record<string, () => void>}
 */
export function touchesDeLaPage(page, { aide, naviguer }) {
  const touches = { '?': aide };
  if (page === 'tickets-liste') {
    touches['/'] = () => {
      const recherche = document.querySelector('[data-filtres] [name="texte"]');
      // Filtres repliés derrière « Filtres avancés » (DF-50, refonte R8) : « / » les ouvre.
      const repli = document.querySelector('[data-filtres-repli]');
      if (repli && !repli.open) repli.open = true;
      const cible = visible(recherche)
        ? recherche
        : [...document.querySelectorAll('[data-filtres] summary, [data-filtres] select, [data-filtres] input:not([type="hidden"])')].find(visible);
      cible?.focus();
    };
    touches.n = () => naviguer(ADRESSE_NOUVEAU);
  }
  if (page === 'tickets-detail') {
    touches.c = () => {
      const commentaire = document.getElementById('commentaire-contenu');
      if (visible(commentaire)) commentaire.focus();
    };
    ['1', '2', '3'].forEach((touche, i) => {
      touches[touche] = () => {
        const onglet = [...document.querySelectorAll('[role="tab"]')].filter(visible)[i];
        if (!onglet) return;
        onglet.click();
        onglet.focus();
      };
    });
  }
  return touches;
}

/**
 * Démarre la palette, l'aide et les raccourcis (compte connecté seulement).
 * @param {{ preferences?: object, naviguer?: (adresse: string) => void }} [options]
 */
export function demarrerCommandes({ preferences = preferencesParDefaut, naviguer = (a) => location.assign(a) } = {}) {
  const dialoguePalette = document.querySelector('[data-palette]');
  const dialogueAide = document.querySelector('[data-aide-raccourcis]');
  const courante = session.lire();
  if (!dialoguePalette || !dialogueAide || !courante) return;
  const utilisateur = { id: courante.compte.id };

  /* ----- Aide des raccourcis ----- */
  initialiserDialogue(dialogueAide);
  const caseDesactiver = dialogueAide.querySelector('[data-desactiver-raccourcis]');
  const majCase = () => {
    caseDesactiver.checked = !preferences.raccourcisActifs();
  };
  majCase();
  caseDesactiver.addEventListener('change', () => preferences.definirRaccourcis(!caseDesactiver.checked));
  preferences.ecouter((cle) => {
    if (cle.endsWith(':raccourcis')) majCase();
  });
  const ouvrirAide = (declencheur = document.activeElement) => {
    majCase();
    ouvrirDialogue(dialogueAide, declencheur);
  };
  for (const bouton of document.querySelectorAll('[data-ouvre-aide-raccourcis]')) {
    bouton.addEventListener('click', () => ouvrirAide(bouton));
  }

  /* ----- Palette ----- */
  let declencheurPalette = null;
  async function chercher(texte) {
    const motif = String(texte ?? '').trim();
    let tickets = [];
    let indisponible = false;
    if (motif !== '') {
      try {
        tickets = (await rechercherPalette(utilisateur, motif)).tickets;
      } catch (erreur) {
        if (erreur?.code !== 'SERVEUR_INDISPONIBLE') throw erreur;
        indisponible = true;
      }
    }
    const optionsTickets = tickets.map((t) => ({
      libelle: t.reference,
      detail: `${t.titre} · ${t.statutLibelle}`,
      executer: () => naviguer(adresseFiche(t.reference, cheminCourant())),
    }));
    // Référence complète absente des résultats (hors périmètre ou inconnue) :
    // la fiche répond elle-même 404 (RG-TIC-07), comme un lien saisi.
    if (MOTIF_REFERENCE.test(motif) && !tickets.some((t) => t.reference === motif.toUpperCase())) {
      const reference = motif.toUpperCase();
      optionsTickets.unshift({ libelle: reference, detail: 'Ouvrir la fiche', executer: () => naviguer(adresseFiche(reference, cheminCourant())) });
    }
    const pages = filtrerPages(pagesDuMenu(), motif).map((p) => ({ libelle: p.libelle, executer: () => naviguer(p.href) }));
    const commandes = COMMANDES
      .filter((c) => motif === '' || replier(c.libelle).includes(replier(motif)))
      .map((c) => ({ libelle: c.libelle, executer: () => ouvrirAide(declencheurPalette) }));
    const etat = indisponible ? `${MESSAGE_INDISPONIBLE} Pages seulement.` : texteResultats(optionsTickets.length, pages.length);
    return {
      groupes: [
        { titre: 'Tickets', options: optionsTickets },
        { titre: 'Pages', options: pages },
        { titre: 'Commandes', options: commandes },
      ],
      etat,
    };
  }
  const palette = initialiserPalette(dialoguePalette, { chercher });
  dialoguePalette.addEventListener('palette:erreur', (e) => {
    throw e.detail;
  });
  const ouvrirPalette = (declencheur = document.activeElement) => {
    declencheurPalette = declencheur;
    palette.ouvrir(declencheur);
  };
  for (const bouton of document.querySelectorAll('[data-ouvre-palette]')) {
    bouton.addEventListener('click', () => {
      document.querySelector('[data-ferme-tiroir]')?.click(); // tiroir fermé d'abord (360 px)
      const tiroirBouton = document.querySelector('[data-ouvre-tiroir]');
      ouvrirPalette(visible(bouton) ? bouton : tiroirBouton);
    });
  }

  /* ----- Raccourcis ----- */
  installerRaccourcis({
    palette: () => {
      if (dialogueAide.open) dialogueAide.close();
      ouvrirPalette(document.activeElement);
    },
    touches: touchesDeLaPage(document.body.dataset.page ?? '', { aide: () => ouvrirAide(), naviguer }),
    actifs: () => preferences.raccourcisActifs(),
    bloque: () => Boolean(document.querySelector('dialog[open]')) || 'tiroirOuvert' in document.body.dataset,
  });
}
