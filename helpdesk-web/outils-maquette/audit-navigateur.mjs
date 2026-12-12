// audit-navigateur.mjs — audit outillé du responsive et de l'accessibilité
// (décision DF-38), lancé par « npm run audit ». Aucune dépendance.
//
// 1. Démarre le serveur de la maquette s'il ne répond pas (port PORT, 5173 par
//    défaut), lance Chrome sans tête avec un profil jetable sous
//    helpdesk-web/target (DF-15), supprimé à la fin même après un échec.
// 2. Réinitialise les données de démonstration et les préférences.
// 3. Parcourt chaque adresse du 9.2 pour chaque rôle qui y a accès, une fiche
//    et une page d'action par rôle concerné, les pages 403, 404, 500 et la
//    connexion ; aux largeurs 360, 768, 1 024, 1 280, 1 440 et 1 920 px, en
//    thème clair et en thème sombre ; puis à 360 px en mode tactile simulé et
//    à 1 280 px zoomé à 200 % (640 px CSS, échelle 2).
// 4. Contrôles dans la page (audit/controles-page.mjs) et parcours (audit/parcours.mjs).
// 5. Rapport dans target/audit/rapport.md, résumé dans le terminal ; code de
//    sortie 1 s'il y a au moins un KO.
//
// Options : --captures=<dossier> (par défaut target/audit/captures) ;
// --rapide (largeurs 360 et 1 280 seulement, pour un essai).

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { creerServeur } from './serveur.mjs';
import { lancerChrome, Onglet } from './audit/navigateur.mjs';
import { auditerPage } from './audit/controles-page.mjs';
import {
  ACTIF, PAGE_DEMARREE, prete, tabJusqua, lienEvitement, ordreTabulation, dialogue, tiroir, nouveauTicketAuClavier, messagesAnnonces,
} from './audit/parcours.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE = path.resolve(ICI, '..');
const CIBLE = path.join(RACINE, 'target');
const DOSSIER_AUDIT = path.join(CIBLE, 'audit');
const PROFIL = path.join(CIBLE, 'profil-navigateur');
const option = (nom) => process.argv.find((a) => a.startsWith(`--${nom}`));
const CAPTURES = option('captures') ? path.resolve(RACINE, option('captures').split('=')[1]) : path.join(DOSSIER_AUDIT, 'captures');
const LARGEURS = option('rapide') ? [360, 1280] : [360, 768, 1024, 1280, 1440, 1920];
const THEMES = ['clair', 'sombre'];
const PORT = Number(process.env.PORT ?? 5173);
const BASE = `http://localhost:${PORT}`;
const MOT_DE_PASSE = 'Demo2026';

const COMPTES = {
  demandeur: 'demandeur1@helpdesk.example',
  technicien: 'tech.proximite1@helpdesk.example',
  responsable: 'responsable@helpdesk.example',
  administrateur: 'admin@helpdesk.example',
};

/* ---------- Résultats ---------- */

let nombreControles = 0;
const kos = [];
const exceptions = new Map();
const parcoursFaits = [];

function enregistrer(contexte, resultat) {
  nombreControles += resultat.controles;
  for (const k of resultat.ko) kos.push({ ...contexte, ...k });
  for (const e of resultat.exceptions) {
    const cle = `${contexte.adresse}|${e.controle}|${e.element}`;
    if (!exceptions.has(cle)) exceptions.set(cle, { ...contexte, ...e });
  }
}

function verificateur(contexte) {
  return (condition, controle, element = '', detail = '') => {
    nombreControles += 1;
    if (!condition) kos.push({ ...contexte, controle, element: String(element), detail: String(detail) });
    return condition;
  };
}

/* ---------- Serveur ---------- */

async function serveurActif() {
  try {
    return (await fetch(`${BASE}/connexion`)).ok;
  } catch {
    return false;
  }
}

async function demarrerServeur() {
  if (await serveurActif()) return null;
  const serveur = creerServeur({ journal: false });
  await new Promise((resolve, reject) => {
    serveur.once('error', reject);
    serveur.listen(PORT, '127.0.0.1', resolve);
  });
  return serveur;
}

/* ---------- Navigation ---------- */

async function connecter(onglet, role) {
  // /deconnexion ferme la session puis renvoie vers /connexion (location.replace).
  await onglet.aller(`${BASE}/deconnexion`);
  await onglet.attendre("location.pathname === '/connexion'", 10000);
  await onglet.aller(`${BASE}/connexion`);
  // Contrôleur de la connexion démarré : son envoi est intercepté.
  await onglet.attendre(PAGE_DEMARREE, 10000);
  if (role === 'anonyme') return;
  await onglet.evaluer(`(() => { const f = document.querySelector('form'); f.email.value = '${COMPTES[role]}'; f.motDePasse.value = '${MOT_DE_PASSE}'; f.requestSubmit(); })()`);
  if (!(await onglet.attendre("location.pathname === '/app/accueil'", 10000))) throw new Error(`Connexion impossible : ${role}`);
  await prete(onglet);
}

async function definirTheme(onglet, theme) {
  await onglet.evaluer(`localStorage.setItem('helpdesk-preferences:theme', '${theme}')`);
}

async function reinitialiser(onglet) {
  await onglet.aller(`${BASE}/connexion`);
  await onglet.attendre('document.body.dataset.etatSession !== undefined');
  await onglet.evaluer(`import('/ressources/js/maquette/services/demonstration.js').then(async (m) => {
    await m.reinitialiser(); m.remettreHorloge(); m.definirComplementaires(true); m.definirPanne('serveur', false); m.definirPanne('rapports', false); m.definirRapportsLents(false); })`);
  await onglet.evaluer("Object.keys(localStorage).filter((k) => k.startsWith('helpdesk-preferences:')).forEach((k) => localStorage.removeItem(k))");
}

/** Références choisies dans les données, après réinitialisation. */
async function choisirTickets(onglet) {
  return onglet.evaluer(`(() => {
    const d = JSON.parse(localStorage.getItem('helpdesk-maquette:v1'));
    const id = (email) => d.utilisateurs.find((u) => u.email === email).id;
    const dem = id('${COMPTES.demandeur}'); const tech = id('${COMPTES.technicien}'); const adm = id('${COMPTES.administrateur}');
    const trouver = (f) => d.tickets.find(f)?.reference ?? null;
    return {
      ficheDemandeur: trouver((t) => t.demandeurId === dem && t.statut !== 'NOUVEAU') ?? trouver((t) => t.demandeurId === dem),
      annulerDemandeur: trouver((t) => t.demandeurId === dem && t.statut === 'NOUVEAU'),
      ficheTechnicien: trouver((t) => t.technicienId === tech && t.statut === 'EN_COURS'),
      ficheResponsable: trouver((t) => t.statut === 'EN_ATTENTE') ?? trouver((t) => t.statut === 'EN_COURS'),
      affecterResponsable: trouver((t) => t.statut === 'NOUVEAU'),
      ficheAdministrateur: trouver((t) => t.demandeurId === adm),
      idCompte: d.utilisateurs.find((u) => u.role === 'DEMANDEUR').id,
    };
  })()`);
}

function plan(refs) {
  const p = [];
  const ajouter = (role, adresse, page) => p.push({ role, adresse, page });
  ajouter('anonyme', '/connexion', 'connexion');
  for (const code of [403, 404, 500]) ajouter('anonyme', `/erreur/${code}`, 'erreur');

  ajouter('demandeur', '/app/accueil', 'accueil');
  ajouter('demandeur', '/app/tickets?vue=mes-demandes', 'tickets-liste');
  ajouter('demandeur', '/app/tickets/nouveau', 'tickets-nouveau');
  if (refs.ficheDemandeur) ajouter('demandeur', `/app/tickets/detail?ref=${refs.ficheDemandeur}`, 'tickets-detail');
  if (refs.annulerDemandeur) ajouter('demandeur', `/app/tickets/action?ref=${refs.annulerDemandeur}&action=annuler`, 'tickets-action');
  ajouter('demandeur', '/app/profil', 'profil');
  for (const code of [403, 404, 500]) ajouter('demandeur', `/erreur/${code}`, 'erreur');

  ajouter('technicien', '/app/accueil', 'accueil');
  for (const vue of ['mes-tickets', 'file-equipe', 'mes-demandes']) ajouter('technicien', `/app/tickets?vue=${vue}`, 'tickets-liste');
  ajouter('technicien', '/app/tickets/nouveau', 'tickets-nouveau');
  if (refs.ficheTechnicien) {
    ajouter('technicien', `/app/tickets/detail?ref=${refs.ficheTechnicien}`, 'tickets-detail');
    ajouter('technicien', `/app/tickets/action?ref=${refs.ficheTechnicien}&action=mettreEnAttente`, 'tickets-action');
  }
  ajouter('technicien', '/app/profil', 'profil');
  // Refonte 9 écrans (D-08) : l'onglet « Activité » du profil, ouvert par son adresse.
  ajouter('technicien', '/app/profil#activite', 'profil');

  ajouter('responsable', '/app/accueil', 'accueil');
  ajouter('responsable', '/app/supervision', 'supervision');
  ajouter('responsable', '/app/tickets?vue=tous', 'tickets-liste');
  ajouter('responsable', '/app/rapports', 'rapports');
  // Refonte 9 écrans (D-09) : chaque onglet des rapports, ouvert par son adresse,
  // est audité affiché (un panneau masqué n'est pas contrôlé).
  for (const onglet of ['sla', 'tickets', 'equipes']) ajouter('responsable', `/app/rapports#${onglet}`, 'rapports');
  ajouter('responsable', '/app/tickets/nouveau', 'tickets-nouveau');
  if (refs.ficheResponsable) ajouter('responsable', `/app/tickets/detail?ref=${refs.ficheResponsable}`, 'tickets-detail');
  if (refs.affecterResponsable) ajouter('responsable', `/app/tickets/action?ref=${refs.affecterResponsable}&action=affecter`, 'tickets-action');
  ajouter('responsable', '/app/admin/politiques-sla', 'admin-politiques-sla'); // lecture seule (2.4) : 403 attendu ou lecture
  ajouter('responsable', '/app/profil', 'profil');

  ajouter('administrateur', '/app/accueil', 'accueil');
  ajouter('administrateur', '/app/admin/utilisateurs', 'admin-utilisateurs');
  ajouter('administrateur', '/app/admin/utilisateurs?action=nouveau', 'admin-utilisateurs');
  ajouter('administrateur', `/app/admin/utilisateurs?id=${refs.idCompte}&action=desactiver`, 'admin-utilisateurs');
  ajouter('administrateur', `/app/admin/utilisateurs?id=${refs.idCompte}&action=mot-de-passe`, 'admin-utilisateurs');
  ajouter('administrateur', '/app/admin/equipes', 'admin-equipes');
  ajouter('administrateur', '/app/admin/equipes?action=nouveau', 'admin-equipes');
  ajouter('administrateur', '/app/admin/categories', 'admin-categories');
  ajouter('administrateur', '/app/admin/categories?action=nouveau', 'admin-categories');
  ajouter('administrateur', '/app/admin/politiques-sla', 'admin-politiques-sla');
  ajouter('administrateur', '/app/admin/politiques-sla?priorite=CRITIQUE&action=modifier', 'admin-politiques-sla');
  ajouter('administrateur', '/app/tickets?vue=mes-demandes', 'tickets-liste');
  ajouter('administrateur', '/app/tickets/nouveau', 'tickets-nouveau');
  if (refs.ficheAdministrateur) ajouter('administrateur', `/app/tickets/detail?ref=${refs.ficheAdministrateur}`, 'tickets-detail');
  ajouter('administrateur', '/app/profil', 'profil');
  return p;
}

/** Console : seules les réponses 403, 404 et 500 des pages d'erreur sont attendues. */
const attendue = (ligne) => /status of (403|404|500)/.test(ligne);

/* ---------- Audit d'une page ---------- */

async function auditerAdresse(onglet, entree) {
  const connecte = entree.role !== 'anonyme';
  for (const theme of THEMES) {
    await definirTheme(onglet, theme);
    await onglet.taille(1280);
    await onglet.aller(BASE + entree.adresse);
    await prete(onglet);
    const pageReelle = await onglet.evaluer('document.body.dataset.page');
    await onglet.touche('Shift', { code: 'ShiftLeft', vk: 16 }); // modalité clavier : :focus-visible
    for (const largeur of LARGEURS) {
      await onglet.taille(largeur);
      await onglet.rendu();
      const resultat = await onglet.evaluer(`(${auditerPage.toString()})(${JSON.stringify({ largeur, tactile: false, zoom: false, page: pageReelle, connecte })})`);
      enregistrer({ adresse: entree.adresse, role: entree.role, largeur: String(largeur), theme }, resultat);
    }
    if (theme === 'clair') {
      // WCAG 1.4.4 : 1 280 px zoomés à 200 % = 640 px CSS à l'échelle 2.
      await onglet.taille(640, { echelle: 2 });
      await onglet.rendu();
      const zoom = await onglet.evaluer(`(${auditerPage.toString()})(${JSON.stringify({ largeur: 640, tactile: false, zoom: true, page: pageReelle, connecte })})`);
      enregistrer({ adresse: entree.adresse, role: entree.role, largeur: '1280 à 200 %', theme }, zoom);
      // ENF-RSP-03 : 360 px en mode tactile simulé (pointer: coarse).
      await onglet.taille(360, { mobile: true, echelle: 2 });
      await onglet.tactile(true);
      await onglet.recharger();
      await prete(onglet);
      await onglet.touche('Shift', { code: 'ShiftLeft', vk: 16 });
      const tactile = await onglet.evaluer(`(${auditerPage.toString()})(${JSON.stringify({ largeur: 360, tactile: true, zoom: false, page: pageReelle, connecte })})`);
      enregistrer({ adresse: entree.adresse, role: entree.role, largeur: '360 tactile', theme }, tactile);
      verificateur({ adresse: entree.adresse, role: entree.role, largeur: '360 tactile', theme })(
        await onglet.evaluer("matchMedia('(pointer: coarse)').matches"), 'RSP-03 mode tactile simulé actif (pointer: coarse)', 'document');
      await onglet.tactile(false);
      await onglet.taille(1280);
    }
  }
  // B4, DF-43 : lien d'évitement et ordre du focus comparé à l'ordre visuel, sur
  // chaque page connectée, à 1 280 px en thème clair.
  if (connecte) {
    const ctxClavier = { adresse: entree.adresse, role: entree.role, largeur: '1280', theme: 'clair' };
    await definirTheme(onglet, 'clair');
    await onglet.taille(1280);
    await onglet.aller(BASE + entree.adresse);
    await prete(onglet);
    await lienEvitement(onglet, verificateur(ctxClavier));
    const arrets = await ordreTabulation(onglet, verificateur(ctxClavier));
    parcoursFaits.push(`Tabulation ${entree.adresse} (${entree.role}) : ${arrets} arrêts.`);
  }
  const console = onglet.console.splice(0).filter((l) => !attendue(l));
  verificateur({ adresse: entree.adresse, role: entree.role, largeur: 'toutes', theme: 'les deux' })(console.length === 0, 'Console vide', 'console', console.slice(0, 3).join(' | '));
}

/* ---------- Parcours ---------- */

async function parcours(onglet, refs) {
  const ctx = (adresse, role, largeur = '1280', theme = 'clair') => ({ adresse, role, largeur, theme });
  await definirTheme(onglet, 'clair');
  await onglet.taille(1280);

  // Lien d'évitement et ordre de tabulation (B4) : faits pour chaque page
  // connectée dans auditerAdresse (DF-43).

  // Dialogues : palette, aide des raccourcis, abandon de saisie (B4).
  await connecter(onglet, 'demandeur');
  await onglet.aller(`${BASE}/app/accueil`);
  await prete(onglet);
  const v = verificateur(ctx('/app/accueil', 'demandeur'));
  await dialogue(onglet, v, {
    nom: 'palette (bouton « Rechercher »)',
    declencheur: await onglet.evaluer(`(() => { document.querySelector('[data-ouvre-palette]').focus(); return ${ACTIF}; })()`),
    ouvrir: () => onglet.entree(),
  });
  await dialogue(onglet, v, {
    nom: 'palette (Ctrl+K)',
    declencheur: await onglet.evaluer(`(() => { document.querySelector('.menu-principal a').focus(); return ${ACTIF}; })()`),
    ouvrir: () => onglet.touche('k', { code: 'KeyK', vk: 75, modifiers: 2 }),
  });
  await dialogue(onglet, v, {
    nom: 'aide des raccourcis (« ? »)',
    declencheur: await onglet.evaluer(`(() => { document.querySelector('.menu-principal a').focus(); return ${ACTIF}; })()`),
    ouvrir: () => onglet.touche('?', { code: 'Slash', vk: 191, text: '?', modifiers: 8 }),
  });
  await onglet.aller(`${BASE}/app/tickets/nouveau`);
  await prete(onglet);
  await onglet.evaluer("document.querySelector('[name=titre]').focus()");
  await onglet.ecrire('Saisie commencée');
  await dialogue(onglet, verificateur(ctx('/app/tickets/nouveau', 'demandeur')), {
    nom: 'abandon de saisie',
    declencheur: await onglet.evaluer(`(() => { document.querySelector('[data-abandonner]').focus(); return ${ACTIF}; })()`),
    ouvrir: () => onglet.entree(),
  });

  // Formulaire de nouveau ticket au clavier seul (B4).
  await onglet.aller(`${BASE}/app/tickets/nouveau`);
  await prete(onglet);
  await nouveauTicketAuClavier(onglet, verificateur(ctx('/app/tickets/nouveau', 'demandeur')));
  parcoursFaits.push('Nouveau ticket rempli et envoyé au clavier seul (refus puis succès).');

  // Messages après redirection.
  await onglet.aller(`${BASE}/app/accueil`);
  await prete(onglet);
  await messagesAnnonces(onglet, verificateur(ctx('/app/accueil', 'demandeur')));

  // Tiroir du menu sous 768 px (B4).
  await onglet.taille(360);
  await onglet.aller(`${BASE}/app/accueil`);
  await prete(onglet);
  await tiroir(onglet, verificateur(ctx('/app/accueil', 'demandeur', '360')));
  await onglet.taille(1280);

  // B5 : moins d'animations, couleurs forcées.
  await onglet.medias([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await onglet.aller(`${BASE}/app/tickets?vue=mes-demandes`);
  await prete(onglet);
  const vb5 = verificateur(ctx('/app/tickets?vue=mes-demandes', 'demandeur', '1280', 'moins d’animations'));
  const animees = await onglet.evaluer(`[...document.querySelectorAll('[class*="jauge"], [class*="squelette"]')].filter((e) => { const s = getComputedStyle(e); return s.animationName !== 'none' && parseFloat(s.animationDuration) > 0 || parseFloat(s.transitionDuration) > 0.01; }).map((e) => e.className).slice(0, 3)`);
  vb5(animees.length === 0, 'B5 moins d’animations : jauges sans animation ni transition', animees.join(' | '));
  await onglet.evaluer("document.querySelector('[data-ouvre-palette]').click()");
  await onglet.attendre("Boolean(document.querySelector('[data-palette][open]'))", 3000);
  vb5(await onglet.evaluer("getComputedStyle(document.querySelector('[data-palette]')).animationName === 'none'"), 'B5 moins d’animations : palette sans fondu', 'dialog#palette');
  await onglet.echap();
  await onglet.medias([{ name: 'prefers-reduced-motion', value: 'no-preference' }, { name: 'forced-colors', value: 'active' }]);
  await onglet.aller(`${BASE}/app/tickets?vue=mes-demandes`);
  await prete(onglet);
  const vfc = verificateur(ctx('/app/tickets?vue=mes-demandes', 'demandeur', '1280', 'couleurs forcées'));
  const pastilles = await onglet.evaluer(`[...document.querySelectorAll('.pastille, .priorite, .marque-escalade')].filter((p) => p.getClientRects().length).map((p) => {
    const s = getComputedStyle(p); const texte = p.textContent.trim();
    const bordure = p.classList.contains('priorite') || (s.borderStyle !== 'none' && parseFloat(s.borderWidth) > 0);
    return { texte, bordure, classe: p.className };
  })`);
  vfc(pastilles.length > 0, 'B5 couleurs forcées : pastilles présentes', 'liste');
  for (const p of pastilles) vfc(p.texte !== '' && p.bordure, 'B5 couleurs forcées : pastille lisible (texte et bordure)', p.classe, p.texte);
  await onglet.capture(path.join(CAPTURES, 'couleurs-forcees-liste.png'), { pleinePage: false });
  await onglet.medias([{ name: 'prefers-color-scheme', value: 'light' }, { name: 'forced-colors', value: 'none' }, { name: 'prefers-reduced-motion', value: 'no-preference' }]);

  // B7 : pages d'erreur ; page 500 par une erreur inattendue ; panne « serveur ».
  for (const r of ['anonyme', 'demandeur']) {
    await connecter(onglet, r);
    for (const code of [403, 404, 500]) {
      await onglet.aller(`${BASE}/erreur/${code}`);
      await prete(onglet);
      const ve = verificateur(ctx(`/erreur/${code}`, r));
      const p = await onglet.evaluer(`(() => { const lien = [...document.querySelectorAll('.erreur-liens a')].find((a) => a.getClientRects().length);
        return { entete: Boolean(document.querySelector('header.entete')), pied: Boolean(document.querySelector('footer.pied')), lien: lien?.getAttribute('href') ?? null,
          technique: /(Error|TypeError|stack|undefined|\\.js:\\d+|at \\w+ \\()/.test(document.querySelector('main').innerText) }; })()`);
      ve(p.entete && p.pied, 'B7 page d’erreur : gabarit commun (en-tête et pied)', `/erreur/${code}`);
      ve(!p.technique, 'B7 page d’erreur : aucun détail technique', `/erreur/${code}`);
      ve(p.lien === (r === 'anonyme' ? '/connexion' : '/app/accueil'), `B7 page d’erreur : lien vers ${r === 'anonyme' ? 'la connexion' : 'l’accueil'}`, `/erreur/${code}`, String(p.lien));
    }
  }
  await onglet.aller(`${BASE}/app/accueil`);
  await prete(onglet);
  onglet.console.splice(0);
  await onglet.evaluer("setTimeout(() => { throw new Error('Défaut provoqué par l’audit') }, 0)");
  const vers500 = await onglet.attendre("location.pathname === '/erreur/500'", 6000);
  await prete(onglet);
  const v500 = verificateur(ctx('/erreur/500', 'demandeur'));
  v500(vers500, 'B7 erreur inattendue -> page 500', await onglet.evaluer('location.pathname'));
  v500(!(await onglet.evaluer("document.body.innerText.includes('Défaut provoqué')")), 'B7 page 500 : le message de l’erreur n’est pas affiché', '/erreur/500');
  await onglet.capture(path.join(CAPTURES, 'page-500.png'), { pleinePage: false });
  onglet.console.splice(0); // erreur provoquée : journalisée, attendue

  // Panne « serveur » puis action sur une fiche (DF-42, TF-29, ENF-ERG-03) :
  // la fiche reste affichée avec le message d'indisponibilité, la saisie est
  // gardée, aucun détail technique. La page 500 se contrôle à son adresse et
  // par une exception non prévue (ci-dessus), jamais par cette panne.
  if (refs.ficheDemandeur) {
    await onglet.aller(`${BASE}/app/tickets/detail?ref=${refs.ficheDemandeur}`);
    await prete(onglet);
    await onglet.evaluer("import('/ressources/js/maquette/services/demonstration.js').then((m) => m.definirPanne('serveur', true))");
    const saisie = 'Commentaire écrit pendant la panne';
    await onglet.evaluer(`(() => { const f = document.querySelector('form:has(textarea[name=contenu])'); f.contenu.value = '${saisie}'; f.requestSubmit(); })()`);
    await onglet.attendre("[...document.querySelectorAll('.zone-messages [role=alert]')].some((e) => e.textContent.trim())", 8000);
    const constat = await onglet.evaluer(`(() => { const f = document.querySelector('form:has(textarea[name=contenu])');
      return { chemin: location.pathname, saisie: f?.contenu.value ?? null,
        message: [...document.querySelectorAll('.zone-messages [role=alert]')].map((e) => e.textContent.trim()).filter(Boolean)[0] ?? null,
        technique: /(Error|TypeError|stack|undefined|\\.js:\\d+|at \\w+ \\(|SERVEUR_INDISPONIBLE)/.test(document.querySelector('main').innerText) }; })()`);
    const vp = verificateur(ctx(`/app/tickets/detail?ref=${refs.ficheDemandeur}`, 'demandeur'));
    vp(constat.chemin === '/app/tickets/detail', 'B7 panne « serveur » : la fiche reste affichée (DF-42)', 'form commentaire', constat.chemin);
    vp(constat.message === 'Le service est momentanément indisponible. Réessayez dans un instant.', 'B7 panne « serveur » : message d’indisponibilité annoncé (role=alert)', '.zone-messages', String(constat.message));
    vp(constat.saisie === saisie, 'B7 panne « serveur » : saisie gardée (ENF-ERG-03)', 'textarea[name=contenu]', String(constat.saisie));
    vp(!constat.technique, 'B7 panne « serveur » : aucun détail technique', 'main');
    parcoursFaits.push(`Panne « serveur » + commentaire sur une fiche : la fiche reste affichée, message « ${constat.message} », saisie ${constat.saisie === saisie ? 'gardée' : 'perdue'}.`);
    await onglet.evaluer("import('/ressources/js/maquette/services/demonstration.js').then((m) => m.definirPanne('serveur', false))");
    onglet.console.splice(0);
  }
}

/* ---------- Captures ---------- */

async function captures(onglet, refs) {
  const c = (nom) => path.join(CAPTURES, `${nom}.png`);
  await connecter(onglet, 'responsable');
  for (const theme of THEMES) {
    await definirTheme(onglet, theme);
    await onglet.taille(360, { hauteur: 780 });
    await onglet.aller(`${BASE}/app/tickets?vue=tous`);
    await prete(onglet);
    await onglet.capture(c(`liste-360-${theme}`));
  }
  await definirTheme(onglet, 'sombre');
  await onglet.taille(1920);
  await onglet.aller(`${BASE}/app/supervision`);
  await prete(onglet);
  await onglet.capture(c('supervision-1920-sombre'));
  await definirTheme(onglet, 'clair');
  await onglet.aller(`${BASE}/app/supervision`);
  await prete(onglet);
  await onglet.capture(c('supervision-1920'));
  if (refs.ficheResponsable) {
    await onglet.taille(768);
    await onglet.aller(`${BASE}/app/tickets/detail?ref=${refs.ficheResponsable}`);
    await prete(onglet);
    await onglet.capture(c('fiche-768'));
  }
  // Niveaux de gris (ENF-ACC-02) : filtre posé par l'audit, le temps de la capture.
  await onglet.taille(1280);
  for (const [nom, adresse] of [['gris-liste', '/app/tickets?vue=tous'], ['gris-fiche', refs.ficheResponsable && `/app/tickets/detail?ref=${refs.ficheResponsable}`], ['gris-supervision', '/app/supervision']]) {
    if (!adresse) continue;
    await onglet.aller(BASE + adresse);
    await prete(onglet);
    await onglet.evaluer("document.documentElement.style.filter = 'grayscale(1)'");
    await onglet.capture(c(nom));
  }
  // Focus visible et lien d'évitement (clavier).
  await onglet.aller(`${BASE}/app/accueil`);
  await prete(onglet);
  await onglet.evaluer('document.activeElement?.blur(); window.scrollTo(0, 0)');
  await onglet.tab();
  await onglet.capture(c('lien-evitement'), { pleinePage: false });
  await tabJusqua(onglet, "e.matches('.menu-principal a')", 10);
  await onglet.capture(c('focus-lien'), { pleinePage: false });
  await tabJusqua(onglet, "e.tagName === 'BUTTON' && e.closest('main')", 40);
  await onglet.capture(c('focus-bouton'), { pleinePage: false });
  // Zoom de 200 % (1 280 px, échelle 2).
  await onglet.taille(640, { echelle: 2 });
  await onglet.aller(`${BASE}/app/supervision`);
  await prete(onglet);
  await onglet.capture(c('zoom-200-supervision'));
  await onglet.taille(1280);
}

/* ---------- Rapport ---------- */

function grouper() {
  const groupes = new Map();
  for (const k of kos) {
    const cle = [k.adresse, k.role, k.theme, k.controle, k.element].join('|');
    if (!groupes.has(cle)) groupes.set(cle, { ...k, largeurs: [] });
    const g = groupes.get(cle);
    if (!g.largeurs.includes(k.largeur)) g.largeurs.push(k.largeur);
  }
  return [...groupes.values()];
}

const cellule = (t) => String(t ?? '').replaceAll('|', '\\|').replace(/\s+/g, ' ');

async function ecrireRapport(debut, entrees) {
  const groupes = grouper();
  const parControle = new Map();
  for (const k of kos) parControle.set(k.controle, (parControle.get(k.controle) ?? 0) + 1);
  const l = [];
  l.push('# Rapport d’audit — responsive et accessibilité (DF-38)', '');
  l.push(`Produit par \`npm run audit\` le ${new Date(debut).toISOString()} (durée : ${Math.round((Date.now() - debut) / 1000)} s).`, '');
  l.push(`- Pages parcourues : ${entrees.length} (adresse et rôle), en thème clair et sombre ;`);
  l.push(`- largeurs : ${LARGEURS.join(', ')} px, plus 360 px en mode tactile et 1 280 px zoomé à 200 % ;`);
  l.push(`- **contrôles : ${nombreControles}** ; **KO : ${kos.length}** (${groupes.length} distincts une fois les largeurs regroupées).`, '');
  l.push('## Pages parcourues', '', '| Rôle | Adresse |', '|---|---|');
  for (const e of entrees) l.push(`| ${e.role} | ${cellule(e.adresse)} |`);
  l.push('', '## KO', '');
  if (groupes.length === 0) l.push('Aucun KO.');
  else {
    l.push('| Page | Rôle | Largeur | Thème | Contrôle | Élément | Détail |', '|---|---|---|---|---|---|---|');
    for (const g of groupes) l.push(`| ${cellule(g.adresse)} | ${g.role} | ${g.largeurs.join(', ')} | ${g.theme} | ${cellule(g.controle)} | ${cellule(g.element)} | ${cellule(g.detail)} |`);
    l.push('', '### KO par contrôle', '', '| Contrôle | KO |', '|---|---|');
    for (const [c, n] of [...parControle].sort((a, b) => b[1] - a[1])) l.push(`| ${cellule(c)} | ${n} |`);
  }
  l.push('', '## Exceptions admises', '');
  const ex = [...exceptions.values()];
  if (ex.length === 0) l.push('Aucune.');
  else {
    l.push('| Page | Rôle | Contrôle | Élément | Motif |', '|---|---|---|---|---|');
    for (const e of ex) l.push(`| ${cellule(e.adresse)} | ${e.role} | ${cellule(e.controle)} | ${cellule(e.element)} | ${cellule(e.motif)} |`);
  }
  l.push('', '## Parcours', '');
  for (const p of parcoursFaits) l.push(`- ${p}`);
  l.push('');
  await writeFile(path.join(DOSSIER_AUDIT, 'rapport.md'), l.join('\n'), 'utf8');
  return groupes;
}

/* ---------- Programme ---------- */

async function principal() {
  const debut = Date.now();
  await mkdir(DOSSIER_AUDIT, { recursive: true });
  await mkdir(CAPTURES, { recursive: true });
  const serveur = await demarrerServeur();
  let chrome = null;
  let entrees = [];
  try {
    chrome = await lancerChrome({ profil: PROFIL });
    const onglet = await Onglet.ouvrir(chrome.port);
    await onglet.medias([{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await reinitialiser(onglet);
    const refs = await choisirTickets(onglet);
    entrees = plan(refs);
    let role = null;
    for (const [i, entree] of entrees.entries()) {
      if (entree.role !== role) await connecter(onglet, (role = entree.role));
      process.stdout.write(`\r${i + 1}/${entrees.length} ${entree.role} ${entree.adresse}`.padEnd(100));
      await auditerAdresse(onglet, entree);
    }
    process.stdout.write('\nParcours au clavier, préférences du système, pages d’erreur…\n');
    await parcours(onglet, refs);
    await reinitialiser(onglet);
    await captures(onglet, refs);
    await onglet.fermer();
  } finally {
    await chrome?.fermer();
    if (serveur) await new Promise((r) => serveur.close(r));
  }
  const groupes = await ecrireRapport(debut, entrees);
  console.log(`\nContrôles : ${nombreControles} ; KO : ${kos.length} (${groupes.length} distincts).`);
  for (const g of groupes) console.log(`KO  ${g.adresse} | ${g.role} | ${g.largeurs.join(', ')} | ${g.theme} | ${g.controle} | ${g.element}${g.detail ? ` | ${g.detail}` : ''}`);
  console.log(`Rapport : ${path.relative(RACINE, path.join(DOSSIER_AUDIT, 'rapport.md'))}`);
  return kos.length === 0 ? 0 : 1;
}

principal().then((code) => {
  process.exitCode = Math.max(process.exitCode ?? 0, code); // 2 si le profil n’a pu être supprimé
}, (erreur) => {
  console.error('\nAudit interrompu :', erreur);
  process.exitCode = 2;
});
