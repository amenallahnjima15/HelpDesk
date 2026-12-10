// outils.mjs — outils communs des parcours de recette (DF-39) : connexion,
// lecture des données du magasin, actions par la page PG-06, captures,
// résultats. Les parcours passent par les pages comme un utilisateur ; ils ne
// lisent le magasin que pour vérifier le résultat (jamais pour agir).

import path from 'node:path';
import { Onglet } from '../audit/navigateur.mjs';
import { PAGE_DEMARREE, prete } from '../audit/parcours.mjs';

export { prete };

export const MOT_DE_PASSE = 'Demo2026';
export const COMPTES = Object.freeze({
  admin: 'admin@helpdesk.example',
  responsable: 'responsable@helpdesk.example',
  prox1: 'tech.proximite1@helpdesk.example',
  prox2: 'tech.proximite2@helpdesk.example',
  reseau: 'tech.reseau@helpdesk.example',
  applications: 'tech.applications@helpdesk.example',
  dem1: 'demandeur1@helpdesk.example',
  dem2: 'demandeur2@helpdesk.example',
  dem3: 'demandeur3@helpdesk.example',
  dem4: 'demandeur4@helpdesk.example',
});
export const IDS = Object.freeze({ admin: 1, responsable: 2, prox1: 3, prox2: 4, reseau: 5, applications: 6, dem1: 7, dem2: 8, dem3: 9, dem4: 10 });

/** Contexte d'exécution : adresse du serveur, dossier des captures, résultats. */
export function creerContexte({ base, captures, navigateur }) {
  const resultats = [];
  const tableaux = [];
  const durees = [];
  return {
    base,
    captures,
    navigateur,
    resultats,
    tableaux,
    durees,
    /** Tableau à reprendre tel quel dans le rapport (table d'accès, clics…). */
    tableau(titre, entetes, lignes) {
      tableaux.push({ titre, entetes, lignes });
    },
    /** Enregistre un test : statut OK ou KO, avec l'écart. */
    noter(id, objet, ok, detail = '', preuve = '') {
      resultats.push({ id, objet, statut: ok ? 'OK' : 'KO', detail: String(detail), preuve, navigateur });
      return ok;
    },
  };
}

/** Un « utilisateur » : un onglet, donc une session (sessionStorage par onglet). */
export class Utilisateur {
  constructor(ctx, onglet) {
    this.ctx = ctx;
    this.o = onglet;
  }

  static async ouvrir(ctx, port, { nouveau = true } = {}) {
    const o = await Onglet.ouvrir(port, { nouveau });
    await o.medias([{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await o.taille(1280);
    return new Utilisateur(ctx, o);
  }

  url(adresse) {
    return this.ctx.base + adresse;
  }

  /** Onglet au premier plan : un onglet d'arrière-plan ralentit ses minuteries et ne se capture pas. */
  async devant() {
    await this.o.cdp('Page.bringToFront');
  }

  async aller(adresse) {
    await this.devant();
    await this.o.aller(this.url(adresse));
    await prete(this.o);
  }

  evaluer(expression) {
    return this.o.evaluer(expression);
  }

  attendre(expression, delai) {
    return this.o.attendre(expression, delai);
  }

  /** Ouvre un onglet de la fiche et attend son panneau affiché. */
  async ouvrirOnglet(nom) {
    await this.o.evaluer(`document.querySelector('[data-onglet=${nom}]').click()`);
    await this.o.attendre(`(() => { const t = document.querySelector('[data-onglet=${nom}]'); const p = document.getElementById(t?.getAttribute('aria-controls')); return t?.getAttribute('aria-selected') === 'true' && Boolean(p) && !p.hidden; })()`, 5000);
    await this.o.rendu();
  }

  /** Fin du rendu en cours (polices, deux images). */
  rendu() {
    return this.o.rendu();
  }

  chemin() {
    return this.o.evaluer('location.pathname + location.search');
  }

  /** Se connecte par la page de connexion ; vrai si l'accueil s'affiche. */
  async connecter(compte, motDePasse = MOT_DE_PASSE) {
    await this.devant();
    // /deconnexion ferme la session puis renvoie vers /connexion (location.replace).
    await this.o.aller(this.url('/deconnexion'));
    await this.o.attendre("location.pathname === '/connexion'", 10000);
    await this.o.aller(this.url('/connexion'));
    // Contrôleur de la connexion démarré : son envoi est intercepté.
    await this.o.attendre(`(${PAGE_DEMARREE}) && Boolean(document.querySelector("form [name=email]"))`, 10000);
    await this.remplir('form', { email: COMPTES[compte] ?? compte, motDePasse });
    await this.o.evaluer("document.querySelector('form').requestSubmit()");
    // Issue de la connexion : l'accueil, ou un refus affiché sur la page.
    await this.o.attendre(`location.pathname === '/app/accueil' || [...document.querySelectorAll('.zone-messages [role=alert], [data-erreur-connexion], .message-erreur, .champ-erreur:not([hidden])')].some((e) => e.textContent.trim())`, 15000);
    const ok = await this.o.evaluer("location.pathname === '/app/accueil'");
    if (ok) await prete(this.o);
    return ok;
  }

  /** Remplit les champs d'un formulaire par leur nom (texte, liste, case, bouton radio). */
  async remplir(selecteurFormulaire, champs) {
    await this.o.evaluer(`(() => {
      const f = document.querySelector(${JSON.stringify(selecteurFormulaire)});
      if (!f) throw new Error('formulaire absent : ' + ${JSON.stringify(selecteurFormulaire)});
      for (const [cle, valeur] of Object.entries(${JSON.stringify(champs)})) {
        // « ?nom » : champ facultatif, ignoré s'il n'est pas dans la page.
        const nom = cle.replace(/^[?]/, '');
        const elements = [...f.querySelectorAll('[name="' + nom + '"]')];
        if (!elements.length && cle.startsWith('?')) continue;
        if (!elements.length) throw new Error('champ absent : ' + nom);
        const e = elements[0];
        if (e.type === 'radio') {
          const r = elements.find((x) => x.value === String(valeur));
          if (!r) throw new Error('option absente : ' + nom + '=' + valeur);
          r.checked = true;
          r.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (e.type === 'checkbox') {
          e.checked = Boolean(valeur);
          e.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (e.tagName === 'SELECT' && ![...e.options].some((o) => o.value === String(valeur))) {
          const o = [...e.options].find((x) => x.textContent.trim().toLowerCase() === String(valeur).toLowerCase());
          if (!o) throw new Error('option absente : ' + nom + '=' + valeur);
          e.value = o.value;
          e.dispatchEvent(new Event('change', { bubbles: true }));
        } else {
          e.value = String(valeur);
          e.dispatchEvent(new Event('input', { bubbles: true }));
          e.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    })()`);
  }

  /** Données du magasin (lecture seule, pour vérifier un résultat). */
  donnees() {
    return this.o.evaluer("JSON.parse(localStorage.getItem('helpdesk-maquette:v1'))");
  }

  async ticket(reference) {
    const d = await this.donnees();
    return d.tickets.find((t) => t.reference === reference) ?? null;
  }

  async historique(reference) {
    const d = await this.donnees();
    const t = d.tickets.find((x) => x.reference === reference);
    return d.historique.filter((h) => h.ticketId === t.id);
  }

  /** Service de démonstration (panneau) : horloge, pannes, réglages, jeu. */
  demonstration(appel) {
    return this.o.evaluer(`import('/ressources/js/maquette/services/demonstration.js').then((m) => m.${appel})`);
  }

  /**
   * Ouvre la page PG-06 de l'action, remplit ses champs et la confirme.
   * @returns {Promise<{ chemin: string, erreurs: string[], message: string|null }>}
   */
  async agir(reference, action, champs = {}) {
    await this.aller(`/app/tickets/action?ref=${encodeURIComponent(reference)}&action=${action}`);
    const formulaire = `form[data-formulaire="${action}"]`;
    if (!(await this.o.attendre(`Boolean(document.querySelector('${formulaire}:not([hidden])'))`, 15000))) {
      return { chemin: await this.chemin(), erreurs: ['formulaire non affiché'], message: null };
    }
    if (action === 'affecter' && champs.technicienId) {
      await this.o.attendre(`Boolean(document.querySelector('${formulaire} [name=technicienId][value="${champs.technicienId}"]'))`, 15000);
    }
    if (Object.keys(champs).length) await this.remplir(formulaire, champs);
    return this.envoyer(formulaire);
  }

  /** Envoie un formulaire et attend la redirection ou les messages d'erreur. */
  async envoyer(formulaire, { versFiche = true } = {}) {
    await this.devant();
    const avant = await this.chemin();
    await this.o.evaluer(`document.querySelector('${formulaire}').requestSubmit()`);
    await this.o.attendre(`(location.pathname + location.search) !== ${JSON.stringify(avant)} || [...document.querySelectorAll('.champ-erreur:not([hidden]), [data-resume-erreurs]:not([hidden]), .zone-messages [role=alert]')].some((e) => e.textContent.trim())`, 15000);
    if (versFiche) await prete(this.o);
    else await this.o.rendu();
    return this.etatPage();
  }

  /** Chemin, messages d'erreur visibles et message de la zone de messages. */
  etatPage() {
    return this.o.evaluer(`({
      chemin: location.pathname + location.search,
      erreurs: [...document.querySelectorAll('.champ-erreur:not([hidden])')].map((e) => e.textContent.trim()).filter(Boolean),
      message: [...document.querySelectorAll('.zone-messages > *')].map((e) => e.textContent.trim()).filter(Boolean).join(' ') || null,
    })`);
  }

  /**
   * Codes des actions PG-06 offertes par la fiche ouverte : liens, boutons
   * d'action directe et éléments du menu « Autres actions » (replié, mais
   * offert : un clic l'ouvre). Un élément masqué (hidden) n'est pas offert.
   */
  actionsDeLaFiche() {
    return this.o.evaluer(`(() => {
      const zone = document.querySelector('[data-actions]');
      if (!zone) return null;
      const offert = (e) => { for (let x = e; x && x !== zone; x = x.parentElement) if (x.hidden && !x.matches('[data-autres-actions]')) return false; return !zone.hidden && zone.getClientRects().length > 0; };
      const codes = new Set();
      for (const a of zone.querySelectorAll('a[href]')) {
        if (!offert(a)) continue;
        const action = new URL(a.href).searchParams.get('action');
        if (action) codes.add(action);
      }
      for (const i of zone.querySelectorAll('input[name=action]')) if (offert(i.closest('form'))) codes.add(i.value);
      return [...codes].sort();
    })()`);
  }

  /**
   * Ouvre une page d'action PG-06 et attend son issue : redirection (403, 404,
   * connexion), formulaire ou raison affichés. La page appelle le service avant
   * de rediriger (latence de 150 à 400 ms) : lire l'adresse plus tôt est une course.
   * Attente d'un état observable, sans durée fixe : sous charge, la page peut
   * mettre plusieurs secondes (ERG-06, étape 18).
   * @returns {Promise<string>} chemin final
   */
  async ouvrirAction(adresse) {
    await this.aller(adresse);
    await this.o.attendre("location.pathname !== '/app/tickets/action' || Boolean(document.querySelector('form[data-formulaire]:not([hidden]), [data-raison]:not([hidden]), [data-indisponible]:not([hidden]), [data-masquee]:not([hidden])'))", 20000);
    return this.chemin();
  }

  /**
   * Texte du premier élément visible qui répond au sélecteur. Attend la fin du
   * chargement du document : avant sa feuille de style, les trois variantes de
   * la page d'erreur (403, 404, 500) sont toutes « visibles » ; pour le titre
   * h1, attend qu'un seul soit affiché.
   */
  async texte(selecteur = 'main') {
    await this.o.attendre("document.readyState === 'complete'", 6000);
    if (selecteur === 'h1') await this.o.attendre("[...document.querySelectorAll('h1')].filter((e) => e.getClientRects().length).length === 1", 3000);
    return this.o.evaluer(`[...document.querySelectorAll(${JSON.stringify(selecteur)})].find((e) => e.getClientRects().length)?.innerText.replace(/[\u00a0\u202f]/g, ' ').trim() ?? ''`);
  }

  async capture(nom, { pleinePage = true } = {}) {
    await this.devant();
    await this.o.rendu();
    await this.o.capture(path.join(this.ctx.captures, `${nom}.png`), { pleinePage });
  }

  /** Console : lignes d'erreur hors réponses 403, 404 et 500 attendues. */
  consoleInattendue() {
    return this.o.console.splice(0).filter((l) => !/status of (403|404|500)/.test(l));
  }

  fermer() {
    return this.o.fermer();
  }
}

/** Réinitialise données, horloge, pannes, réglages et préférences (DF-15, recette rejouable). */
export async function reinitialiser(u) {
  await u.o.aller(u.url('/connexion'));
  await u.o.attendre('document.body.dataset.etatSession !== undefined');
  await u.o.evaluer(`import('/ressources/js/maquette/services/demonstration.js').then(async (m) => {
    await m.reinitialiser(); m.remettreHorloge(); m.definirComplementaires(true);
    m.definirPanne('serveur', false); m.definirPanne('rapports', false); m.definirRapportsLents(false); })`);
  await u.o.evaluer("Object.keys(localStorage).filter((k) => k.startsWith('helpdesk-preferences:')).forEach((k) => localStorage.removeItem(k))");
}

/** Instant ISO décalé de `minutes`. */
export const plus = (iso, minutes) => new Date(Date.parse(iso) + minutes * 60000).toISOString();
export const memeInstant = (a, b) => Date.parse(a) === Date.parse(b);
