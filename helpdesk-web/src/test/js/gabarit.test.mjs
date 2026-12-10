// Gabarit, adresses et vues de l'étape 6 : menu du 9.1 lu dans entete.html
// (data-roles), adresses du 9.2 et leurs vues, couverture par la garde,
// structure des vues (E6, ENF-ACC-01, ENF-ACC-05) et échappement (ENF-SEC-05).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { routes, VUE_ERREUR } from '../../../outils-maquette/routes.mjs';
import { RACINE_WEBAPP } from '../../../outils-maquette/serveur.mjs';
import { regleAcces } from '../../main/webapp/ressources/js/maquette/garde.js';

const lire = (chemin) => readFileSync(path.join(RACINE_WEBAPP, ...chemin.split('/').filter(Boolean)), 'utf8');
const sansCommentaires = (html) => html.replace(/<!--(?!\s*#include)[\s\S]*?-->/g, '');
const ENTETE = sansCommentaires(lire('/WEB-INF/vues/commun/entete.html'));

/** Entrées du menu visibles pour un rôle, dans l'ordre du fragment. */
function menuDe(role) {
  return [...ENTETE.matchAll(/<li data-roles="([^"]+)"(?: data-complementaire)?><a href="([^"]+)">([^<]+)<\/a><\/li>/g)]
    .filter((m) => m[1].split(/\s+/).includes(role))
    .map((m) => [m[3], m[2]]);
}

/** Tableau du 9.1, entrées et ordre exacts. */
const MENUS_9_1 = {
  DEMANDEUR: ['Accueil', 'Mes demandes', 'Nouveau ticket', 'Mon profil'],
  TECHNICIEN: ['Accueil', 'Mes tickets', 'File de mon équipe', 'Mes demandes', 'Nouveau ticket', 'Mon profil'],
  RESPONSABLE: ['Accueil', 'Supervision', 'Tous les tickets', 'Rapports', 'Mes demandes', 'Nouveau ticket', 'Mon profil'],
  ADMINISTRATEUR: ['Accueil', 'Utilisateurs', 'Équipes', 'Catégories', 'Politiques SLA', 'Mes demandes', 'Nouveau ticket', 'Mon profil'],
};

const ADRESSES_MENU = {
  Accueil: '/app/accueil',
  'Mes demandes': '/app/tickets?vue=mes-demandes',
  'Mes tickets': '/app/tickets?vue=mes-tickets',
  'File de mon équipe': '/app/tickets?vue=file-equipe',
  'Tous les tickets': '/app/tickets?vue=tous',
  'Nouveau ticket': '/app/tickets/nouveau',
  Supervision: '/app/supervision',
  Rapports: '/app/rapports',
  Utilisateurs: '/app/admin/utilisateurs',
  Équipes: '/app/admin/equipes',
  Catégories: '/app/admin/categories',
  'Politiques SLA': '/app/admin/politiques-sla',
  'Mon profil': '/app/profil',
};

test('menu du 9.1 : entrées et ordre exacts pour les quatre rôles, lus dans entete.html', () => {
  for (const [role, attendu] of Object.entries(MENUS_9_1)) {
    assert.deepEqual(menuDe(role).map(([libelle]) => libelle), attendu, role);
  }
  const toutes = [...ENTETE.matchAll(/<li data-roles="/g)].length;
  assert.equal(toutes, 13, 'treize entrées distinctes, chacune avec data-roles');
  // Entrées des pages complémentaires, seules masquables : Rapports (PG-08, DF-35 B6),
  // Équipes (PG-10, EF-ADM-03) et Catégories (PG-11, EF-ADM-04) (DF-36).
  assert.deepEqual([...ENTETE.matchAll(/<li [^>]*data-complementaire[^>]*><a href="([^"]+)">/g)].map((m) => m[1]),
    ['/app/rapports', '/app/admin/equipes', '/app/admin/categories']);
});

test('menu : adresses de chaque entrée ; chaque entrée est permise au rôle qui la voit (garde)', () => {
  for (const role of Object.keys(MENUS_9_1)) {
    for (const [libelle, href] of menuDe(role)) {
      assert.equal(href, ADRESSES_MENU[libelle], libelle);
      assert.ok(regleAcces(href).roles.includes(role), `${role} voit « ${libelle} » mais la garde le refuserait`);
    }
  }
});

test('en-tête : nom de l\'application, lien d\'évitement, nav étiquetée, identité et déconnexion en POST', () => {
  assert.match(ENTETE, /<a class="lien-evitement" href="#contenu">Aller au contenu<\/a>/);
  assert.match(ENTETE, /<header class="entete">/);
  assert.match(ENTETE, /HelpDesk SLA/);
  assert.match(ENTETE, /<nav class="menu-principal" aria-label="Menu principal">/);
  assert.match(ENTETE, /data-session-champ="nomComplet"/);
  assert.match(ENTETE, /data-session-champ="roleLibelle"/);
  assert.match(ENTETE, /<form [^>]*method="post" action="\/deconnexion"/);
  assert.match(ENTETE, /aria-expanded="false" aria-controls="entete-tiroir"/);
  assert.match(ENTETE, /id="entete-tiroir"/);
  const pied = lire('/WEB-INF/vues/commun/pied.html');
  assert.match(pied, /<footer class="pied">/);
  assert.match(pied, /HelpDesk SLA/);
  assert.match(pied, /2026-2027/);
});

/* ---------- Adresses (9.2) ---------- */

const ADRESSES_9_2 = {
  '/connexion': '/WEB-INF/vues/connexion.html',
  '/deconnexion': '/WEB-INF/vues/deconnexion.html',
  '/app/accueil': '/WEB-INF/vues/accueil.html',
  '/app/tickets': '/WEB-INF/vues/tickets/liste.html',
  '/app/tickets/nouveau': '/WEB-INF/vues/tickets/nouveau.html',
  '/app/tickets/detail': '/WEB-INF/vues/tickets/detail.html',
  '/app/tickets/action': '/WEB-INF/vues/tickets/action.html',
  '/app/supervision': '/WEB-INF/vues/supervision.html',
  '/app/rapports': '/WEB-INF/vues/rapports.html',
  '/app/profil': '/WEB-INF/vues/profil.html',
  '/app/admin/utilisateurs': '/WEB-INF/vues/admin/utilisateurs.html',
  '/app/admin/equipes': '/WEB-INF/vues/admin/equipes.html',
  '/app/admin/categories': '/WEB-INF/vues/admin/categories.html',
  '/app/admin/politiques-sla': '/WEB-INF/vues/admin/politiques-sla.html',
  '/erreur/403': VUE_ERREUR,
  '/erreur/404': VUE_ERREUR,
  '/erreur/500': VUE_ERREUR,
};

test('adresses du 9.2 : chacune existe dans la table, avec sa vue', () => {
  for (const [adresse, vue] of Object.entries(ADRESSES_9_2)) {
    const route = routes.find((r) => r.adresse === adresse);
    assert.ok(route, `${adresse} absente`);
    assert.equal(route.vue, vue, adresse);
  }
  assert.deepEqual(routes.find((r) => r.adresse === '/'), { adresse: '/', redirection: '/app/accueil' });
  for (const code of [403, 404, 500]) assert.equal(routes.find((r) => r.adresse === `/erreur/${code}`).statut, code);
});

test('chaque adresse /app/* est couverte par la table de la garde ; les autres sont publiques', () => {
  for (const route of routes.filter((r) => r.vue)) {
    const regle = regleAcces(route.adresse);
    if (route.adresse.startsWith('/app/')) assert.ok(regle && regle.roles.length > 0, route.adresse);
    else assert.equal(regle, null, route.adresse);
  }
});

/* ---------- Vues ---------- */

const vues = [...new Set(routes.filter((r) => r.vue).map((r) => r.vue))];
const pagesDe = (vue) => routes.filter((r) => r.vue === vue);

test('vues : lang="fr", un main, body[data-page] conforme à la table, en-tête et pied inclus', () => {
  for (const vue of vues) {
    const html = sansCommentaires(lire(vue));
    assert.match(html, /<html lang="fr">/, vue);
    assert.equal((html.match(/<main\b/g) ?? []).length, 1, `${vue} : un seul main`);
    assert.match(html, /<meta charset="utf-8">/, vue);
    const page = html.match(/<body\b[^>]*data-page="([^"]+)"/)?.[1];
    for (const route of pagesDe(vue)) assert.equal(page, route.page, `${vue} : data-page`);
    assert.match(html, /<main [^>]*id="contenu"/, `${vue} : cible du lien d'évitement`);
    if (vue === '/WEB-INF/vues/deconnexion.html') continue; // page technique sans contenu visible
    assert.match(html, /<!--#include file="\/WEB-INF\/vues\/commun\/entete\.html" -->/, `${vue} : en-tête`);
    assert.match(html, /<!--#include file="\/WEB-INF\/vues\/commun\/pied\.html" -->/, `${vue} : pied`);
    if (vue !== '/WEB-INF/vues/outils/styleguide.html') {
      assert.match(html, /<!--#include file="\/WEB-INF\/vues\/commun\/messages\.html" -->/, `${vue} : zone de messages`);
    }
  }
});

test('vues : un seul h1 par page (la page d\'erreur : un par variante, une seule montrée)', () => {
  for (const vue of vues) {
    const html = sansCommentaires(lire(vue));
    if (vue === VUE_ERREUR) {
      const variantes = [...html.matchAll(/<section class="erreur" data-variante-erreur="(\d+)"[\s\S]*?<\/section>/g)];
      assert.deepEqual(variantes.map((v) => v[1]), ['403', '404', '500']);
      for (const v of variantes) assert.equal((v[0].match(/<h1\b/g) ?? []).length, 1, v[1]);
      assert.equal((html.match(/<h1\b/g) ?? []).length, 3);
    } else {
      assert.equal((html.match(/<h1\b/g) ?? []).length, 1, vue);
    }
  }
});

test('vues /app/* : contenu masqué jusqu\'à la décision de la garde (data-acces="protege") ; h1 au libellé du 9.2', () => {
  const titres = {
    '/app/accueil': 'Accueil',
    // PG-03 : le titre est le libellé de la vue, comme le menu (DF-28, B9) ; vue par défaut : Mes demandes.
    '/app/tickets': 'Mes demandes',
    '/app/tickets/nouveau': 'Nouveau ticket',
    '/app/tickets/detail': 'Fiche du ticket',
    '/app/tickets/action': 'Action sur un ticket',
    '/app/supervision': 'Supervision',
    '/app/rapports': 'Rapports SLA',
    '/app/profil': 'Mon profil',
    '/app/admin/utilisateurs': 'Utilisateurs',
    '/app/admin/equipes': 'Équipes',
    '/app/admin/categories': 'Catégories',
    '/app/admin/politiques-sla': 'Politiques SLA',
  };
  // PG-09 à PG-12 (étape 14) : h1 de la liste, remplacé selon l'action par le contrôleur (DF-36).
  // PG-13 (étape 15) : plus aucune page provisoire.
  for (const route of routes.filter((r) => r.vue)) {
    const html = lire(route.vue);
    const protege = /<body [^>]*data-acces="protege"/.test(html);
    assert.equal(protege, route.adresse.startsWith('/app/'), route.adresse);
    if (!route.adresse.startsWith('/app/')) continue;
    // Titre provisoire de la vue ; la fiche le remplace par le titre du ticket (DF-32 D),
    // la page d'action par le nom de l'action (DF-33 B2).
    assert.match(html, new RegExp(`<h1( [^>]*)?>${titres[route.adresse]}</h1>`), route.adresse);
    assert.doesNotMatch(html, /Cette page arrive à l'étape/, route.adresse);
  }
  assert.match(lire('/WEB-INF/vues/accueil.html'), /Bonjour, <span data-session-champ="prenom"><\/span>\./);
});

test('vues : chaque champ a son libellé associé (ENF-ACC-01) ; les formulaires partent en POST', () => {
  for (const vue of [...vues, '/WEB-INF/vues/commun/entete.html']) {
    const html = sansCommentaires(lire(vue));
    for (const champ of html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
      if (/type="(hidden|submit|button)"/.test(champ[2])) continue;
      const id = champ[2].match(/\bid="([^"]+)"/)?.[1];
      const dansLabel = new RegExp(`<label\\b[^>]*>(?:(?!</label>)[\\s\\S])*${champ[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(html);
      assert.ok(dansLabel || (id && html.includes(`<label for="${id}"`)), `${vue} : champ sans libellé ${champ[0]}`);
    }
    if (vue === '/WEB-INF/vues/outils/styleguide.html') continue; // formulaires de démonstration
    for (const formulaire of html.matchAll(/<form\b[^>]*>/g)) {
      // Seule exception : les filtres de PG-03, envoyés en GET (PG-03, DF-28 B7).
      if (vue === '/WEB-INF/vues/tickets/liste.html' && /\bdata-filtres\b/.test(formulaire[0])) {
        assert.match(formulaire[0], /method="get" action="\/app\/tickets"/, formulaire[0]);
        continue;
      }
      // Filtre par équipe de PG-07, envoyé en GET (PG-07, DF-34 B7).
      if (vue === '/WEB-INF/vues/supervision.html' && /\bdata-filtre\b/.test(formulaire[0])) {
        assert.match(formulaire[0], /method="get" action="\/app\/supervision"/, formulaire[0]);
        continue;
      }
      // Période de PG-08, envoyée en GET (8.5, DF-35 B4).
      if (vue === '/WEB-INF/vues/rapports.html' && /\bdata-periode\b/.test(formulaire[0])) {
        assert.match(formulaire[0], /method="get" action="\/app\/rapports"/, formulaire[0]);
        continue;
      }
      // Filtres des listes d'administration, envoyés en GET (DF-26, DF-36 B2).
      const admin = vue.match(/^\/WEB-INF\/vues\/admin\/(utilisateurs|equipes|categories)\.html$/);
      if (admin && /\bdata-filtres\b/.test(formulaire[0])) {
        assert.match(formulaire[0], new RegExp(`method="get" action="/app/admin/${admin[1]}"`), formulaire[0]);
        continue;
      }
      // Formulaire d'un <dialog> (composants/dialogue.js) : jamais envoyé au serveur.
      if (/method="dialog"/.test(formulaire[0])) continue;
      assert.match(formulaire[0], /method="post"/, `${vue} : ${formulaire[0]}`);
    }
  }
});

test('connexion (PG-01) : adresse et mot de passe masqué, obligatoires et signalés, POST /connexion', () => {
  const html = lire('/WEB-INF/vues/connexion.html');
  assert.match(html, /<form [^>]*method="post" action="\/connexion"/);
  assert.match(html, /<label for="connexion-email">Adresse électronique <span class="champ-obligatoire">obligatoire<\/span><\/label>/);
  assert.match(html, /<input [^>]*type="email" id="connexion-email" name="email" required autocomplete="username"/);
  assert.match(html, /<label for="connexion-mot-de-passe">Mot de passe <span class="champ-obligatoire">obligatoire<\/span><\/label>/);
  assert.match(html, /<input [^>]*type="password" id="connexion-mot-de-passe" name="motDePasse" required autocomplete="current-password"/);
});

test('page d\'erreur (PG-14) : trois variantes, liens vers l\'accueil ou la connexion selon la session', () => {
  const html = lire(VUE_ERREUR);
  assert.match(html, /<h1 id="erreur-titre-403">Accès refusé<\/h1>/);
  assert.match(html, /<h1 id="erreur-titre-404">Page ou ticket introuvable<\/h1>/);
  assert.match(html, /<h1 id="erreur-titre-500">Une erreur inattendue s'est produite<\/h1>/);
  assert.match(html, /<a data-session="connecte" href="\/app\/accueil">/);
  assert.match(html, /<a data-session="anonyme" href="\/connexion">/);
});

/* ---------- Échappement (ENF-SEC-05) ---------- */

test('échappement : ni innerHTML, ni outerHTML, ni insertAdjacentHTML, ni document.write dans js/pages, js/maquette et js/noyau', () => {
  const racine = path.join(RACINE_WEBAPP, 'ressources', 'js');
  const fichiers = readdirSync(racine, { recursive: true })
    .map((f) => String(f).split(path.sep).join('/'))
    .filter((f) => /^(pages|maquette|noyau)\/.*\.js$/.test(f));
  assert.ok(fichiers.includes('pages/connexion.js') && fichiers.includes('maquette/panneau-demonstration.js'));
  const fautes = fichiers.filter((f) => /\b(innerHTML|outerHTML|insertAdjacentHTML)\b|document\.write/.test(readFileSync(path.join(racine, f), 'utf8')));
  assert.deepEqual(fautes, []);
});

// Étape 17 (défaut ROB-3) : la garde est refaite à chaque requête au serveur
// simulé, sans toucher la session (un rafraîchissement n'est pas une activité).
test('gabarit.js branche le filtre de session sur le serveur simulé (AuthentificationFilter à chaque requête)', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../../main/webapp/ressources/js/maquette/gabarit.js', import.meta.url), 'utf8');
  assert.match(source, /serveur\.brancherFiltre\(\s*filtrerRequete\s*\)/);
  const corps = source.slice(source.indexOf('function filtrerRequete'), source.indexOf('function filtrerRequete') + 900);
  assert.ok(corps.includes('decider('), 'le filtre refait la décision de la garde');
  assert.ok(!corps.includes('toucher('), 'le filtre ne prolonge pas la session');
});
