// transverses.mjs — contrôles transverses de la recette (DF-39, rubrique E) :
// table d'accès (7.3, 2.4), trois clics (ENF-ERG-01), actions affichées selon le
// rôle (ENF-ERG-06), dates et fuseau (ENF-ERG-07), robustesse, fonctions
// complémentaires (DF-06). Chaque cellule ou chaque ligne est un test du rapport.

import { routes } from '../routes.mjs';
import { Utilisateur, reinitialiser, prete, IDS, COMPTES, MOT_DE_PASSE } from './outils.mjs';

const ref = (n) => `TK-2026-${String(n).padStart(6, '0')}`;
const MESSAGE_INDISPONIBLE = 'Le service est momentanément indisponible. Réessayez dans un instant.';
const PHRASE_MASQUEE = 'Cette fonction complémentaire est masquée dans cette démonstration.';

async function jouer(ctx, id, objet, corps) {
  try {
    const { ok, detail } = await corps();
    ctx.noter(id, objet, ok, detail);
    return ok;
  } catch (erreur) {
    ctx.noter(id, objet, false, `exception : ${erreur.message}`);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Table d'accès : chaque adresse de routes.mjs × chaque profil.

const PROFILS = [
  ['sans session', null],
  ['Demandeur', 'dem2'],
  ['Technicien', 'prox1'],
  ['Responsable', 'responsable'],
  ['Administrateur', 'admin'],
];

/**
 * Résultat attendu par adresse et par profil (7.3 : filtre ; 2.4 : périmètre du
 * service). « servie » : la page s'affiche à son adresse ; « 403 », « 404 » :
 * pages d'erreur ; « connexion » : redirection vers /connexion?retour=<adresse> ;
 * « → x » : redirection vers x. Le ticket 21 est au demandeur 2, affecté à
 * tech.proximite1 (équipe 1), En cours.
 */
const ACCES = [
  // adresse testée, [sans session, demandeur, technicien, responsable, administrateur]
  ['/connexion', ['servie', '→ /app/accueil', '→ /app/accueil', '→ /app/accueil', '→ /app/accueil'], 'PG-01 : déjà connecté, accueil'],
  ['/app/accueil', ['connexion', 'servie', 'servie', 'servie', 'servie']],
  ['/app/tickets', ['connexion', 'servie', 'servie', 'servie', 'servie']],
  ['/app/tickets/nouveau', ['connexion', 'servie', 'servie', 'servie', 'servie']],
  [`/app/tickets/detail?ref=${ref(21)}`, ['connexion', 'servie', 'servie', 'servie', '404'], '2.4 : l\'administrateur ne consulte que les siens'],
  [`/app/tickets/action?ref=${ref(21)}&action=mettreEnAttente`, ['connexion', '403', 'servie', '403', '404'], 'PG-06 : action du technicien affecté ; hors périmètre : 404'],
  ['/app/supervision', ['connexion', '403', '403', 'servie', '403']],
  ['/app/rapports', ['connexion', '403', '403', 'servie', '403']],
  ['/app/profil', ['connexion', 'servie', 'servie', 'servie', 'servie']],
  ['/app/admin/utilisateurs', ['connexion', '403', '403', '403', 'servie']],
  ['/app/admin/equipes', ['connexion', '403', '403', '403', 'servie']],
  ['/app/admin/categories', ['connexion', '403', '403', '403', 'servie']],
  ['/app/admin/politiques-sla', ['connexion', '403', '403', '403', 'servie'], '7.3 : /app/admin/* Administrateur (2.4 « lecture seule » : sur PG-07, DF-44)'],
  ['/erreur/403', ['servie', 'servie', 'servie', 'servie', 'servie']],
  ['/erreur/404', ['servie', 'servie', 'servie', 'servie', 'servie']],
  ['/erreur/500', ['servie', 'servie', 'servie', 'servie', 'servie']],
  ['/styleguide', ['servie', 'servie', 'servie', 'servie', 'servie'], 'page propre à la maquette, jamais livrée'],
  ['/', ['connexion', '→ /app/accueil', '→ /app/accueil', '→ /app/accueil', '→ /app/accueil'], 'redirection vers /app/accueil, puis filtre'],
  ['/app/adresse-inconnue', ['connexion', '404', '404', '404', '404'], 'adresse hors de routes.mjs sous /app/'],
  ['/adresse-inconnue', ['404', '404', '404', '404', '404'], 'adresse publique inconnue'],
  ['/deconnexion', ['→ /connexion', '→ /connexion', '→ /connexion', '→ /connexion', '→ /connexion'], 'jouée en dernier : ferme la session'],
];

/** Classe le résultat d'une visite. */
async function constater(u, adresse) {
  if (adresse.startsWith('/app/tickets/action')) await u.ouvrirAction(adresse);
  else await u.aller(adresse);
  await prete(u.o);
  const chemin = await u.chemin();
  const h1 = await u.texte('h1');
  const demande = new URL(`http://x${adresse}`);
  const atteint = new URL(`http://x${chemin}`);
  if (demande.pathname.startsWith('/erreur/') && atteint.pathname === demande.pathname) return 'servie';
  if (h1 === 'Accès refusé') return '403';
  if (h1 === 'Page ou ticket introuvable') return '404';
  if (atteint.pathname === '/connexion' && demande.pathname !== '/connexion') {
    const retour = atteint.searchParams.get('retour');
    const attendu = demande.pathname === '/' ? '/app/accueil' : demande.pathname + demande.search;
    if (demande.pathname === '/deconnexion') return '→ /connexion';
    return retour === attendu ? 'connexion' : `connexion (retour=${retour})`;
  }
  if (atteint.pathname === demande.pathname) return 'servie';
  return `→ ${atteint.pathname}`;
}

async function tableAcces(ctx, u) {
  // Toute adresse de routes.mjs figure dans la table (contrôle de complétude).
  const absentes = routes.map((r) => r.adresse).filter((a) => !ACCES.some(([x]) => new URL(`http://x${x}`).pathname === a));
  ctx.noter('ACC-complet', 'Table d\'accès : toutes les adresses de routes.mjs', absentes.length === 0, absentes.length ? `absentes : ${absentes.join(', ')}` : `${routes.length} adresses de routes.mjs, plus 2 inconnues`);
  const lignes = ACCES.map(([adresse]) => [adresse]);
  for (const [i, [nomProfil, compte]] of PROFILS.entries()) {
    for (const [j, [adresse, attendus, note]] of ACCES.entries()) {
      if (compte) await u.connecter(compte);
      else {
        // /deconnexion renvoie vers /connexion (location.replace) quand son contrôleur, importé
        // dynamiquement, a démarré, parfois après la fin du chargement de la page : attendre
        // /connexion, comme connecter(), avant de visiter l'adresse. Sinon ce renvoi peut remplacer
        // la page visitée (R10 : « connexion (retour=null) » au lieu de la page 404).
        await u.o.aller(u.url('/deconnexion'));
        await u.o.attendre("location.pathname === '/connexion'", 10000);
      }
      const obtenu = await constater(u, adresse);
      const ok = obtenu === attendus[i];
      ctx.noter(`ACC ${adresse} ${nomProfil}`, 'Table d\'accès (7.3, 2.4)', ok, `attendu ${attendus[i]}, obtenu ${obtenu}${note ? ` (${note})` : ''}`);
      lignes[j].push(ok ? obtenu : `**KO** ${obtenu} (attendu ${attendus[i]})`);
    }
  }
  ctx.tableau('Table d\'accès : adresse × profil (résultat obtenu, identique à l\'attendu sauf mention KO)', ['Adresse', ...PROFILS.map(([n]) => n)], lignes);
}

// ---------------------------------------------------------------------------
// ENF-ERG-01 : trois clics au plus depuis l'accueil.

/**
 * Clique sur le premier élément visible qui répond au sélecteur (lien,
 * bouton, onglet) et attend la page suivante. Le clic se fait comme un
 * utilisateur : élément.click(), pas de navigation par adresse.
 */
async function cliquer(u, selecteur) {
  const avant = await u.chemin();
  const ok = await u.evaluer(`(() => {
    const e = [...document.querySelectorAll(${JSON.stringify(selecteur)})].find((x) => x.getClientRects().length);
    if (!e) return false;
    e.click();
    return true;
  })()`);
  if (!ok) throw new Error(`rien à cliquer : ${selecteur}`);
  // Lien : navigation demandée, attendue par prete ; bouton : fin du traitement
  // (aria-busy levé), puis la nouvelle page si l'adresse a changé.
  await prete(u.o);
  if ((await u.chemin()) !== avant) await prete(u.o);
}

const lienTicket = (zone = 'main') => `${zone} a[href*="/app/tickets/detail?ref="]`;
const lienAction = (code) => `[data-actions] a[href*="action=${code}"]`;
const formulaire = (code) => `form[data-formulaire="${code}"]:not([hidden])`;
/** Bouton d'action directe de la fiche (prise en charge, reprise : sans page PG-06). */
const boutonDirect = (code) => `[data-actions] form[data-formulaire-action]:has(input[name=action][value=${code}]) button[type=submit]`;
const MESSAGE_FAIT = '.zone-messages [role=status]';

/** Actions courantes des scénarios SD-1 à SD-3 : profil, chemin de clics, élément atteint. */
const CLICS = [
  ['SD-1', 'Déclarer un ticket', 'dem1', ['a[href="/app/tickets/nouveau"]'], 'form[data-formulaire-declaration]'],
  ['SD-1', 'Affecter un ticket nouveau', 'responsable', ['a[href^="/app/tickets?vue=tous&statut=NOUVEAU"]', lienTicket(), lienAction('affecter')], formulaire('affecter')],
  ['SD-1', 'Prendre en charge', 'prox1', ['a[href^="/app/tickets?vue=mes-tickets&statut=AFFECTE"]', lienTicket(), boutonDirect('prendreEnCharge')], MESSAGE_FAIT],
  ['SD-1', 'Enregistrer une intervention', 'prox1', ['a[href^="/app/tickets?vue=mes-tickets&statut=EN_COURS"]', lienTicket(), '[data-onglet=interventions]'], 'form[data-formulaire-intervention]'],
  ['SD-1', 'Résoudre', 'prox1', ['a[href^="/app/tickets?vue=mes-tickets&statut=EN_COURS"]', lienTicket(), lienAction('resoudre')], formulaire('resoudre')],
  ['SD-1', 'Confirmer la résolution', 'dem1', ['a[href^="/app/tickets?vue=mes-demandes&statut=RESOLU"]', lienTicket(), lienAction('confirmer')], formulaire('confirmer')],
  ['SD-1', 'Commenter son ticket', 'dem1', ['a[href="/app/tickets?vue=mes-demandes"]', lienTicket()], 'form[data-formulaire-commentaire]'],
  ['SD-2', 'Voir ses tickets à risque', 'prox1', ['a[href^="/app/tickets?vue=mes-tickets&etatSla=A_RISQUE"]'], '[data-lignes] tr'],
  ['SD-2', 'Voir les tickets dépassés', 'responsable', ['a[href^="/app/tickets?vue=tous&etatSla=DEPASSE"]'], '[data-lignes] tr'],
  ['SD-2', 'Voir la supervision', 'responsable', ['.menu-principal a[href="/app/supervision"]'], '#a-risque'],
  ['SD-2', 'Mettre en attente', 'prox1', ['a[href^="/app/tickets?vue=mes-tickets&statut=EN_COURS"]', lienTicket(), lienAction('mettreEnAttente')], formulaire('mettreEnAttente')],
  ['SD-2', 'Reprendre un ticket en attente', 'prox1', ['a[href^="/app/tickets?vue=mes-tickets&statut=EN_ATTENTE"]', lienTicket(), boutonDirect('prendreEnCharge')], MESSAGE_FAIT],
  ['SD-2', 'Modifier une politique SLA', 'admin', ['.menu-principal a[href="/app/admin/politiques-sla"]', 'a[href*="priorite=HAUTE&action=modifier"]'], 'form[data-formulaire]:not([hidden]):has([name=delaiResolutionMin])'],
  ['SD-2', 'S\'attribuer un ticket de la file', 'prox1', ['a[href="/app/tickets?vue=file-equipe"]', 'form[data-formulaire-attribuer] button'], MESSAGE_FAIT],
  ['SD-3', 'Contester une résolution', 'dem1', ['a[href^="/app/tickets?vue=mes-demandes&statut=RESOLU"]', lienTicket(), lienAction('contester')], formulaire('contester')],
];

async function tableClics(ctx, u) {
  const lignes = [];
  for (const [scenario, action, compte, chemin, cible] of CLICS) {
    await jouer(ctx, `ERG-01 ${scenario} ${action}`, 'Trois clics au plus depuis l\'accueil (ENF-ERG-01)', async () => {
      await u.connecter(compte);
      const etapes = [];
      for (const s of chemin) {
        await cliquer(u, s);
        etapes.push(await u.evaluer('document.title.split(" — ")[0]'));
      }
      const atteint = await u.attendre(`[...document.querySelectorAll(${JSON.stringify(cible)})].some((e) => e.getClientRects().length && e.textContent.trim() !== "" || e.tagName === "FORM" && e.getClientRects().length)`, 15000);
      lignes.push([scenario, action, compte, String(chemin.length), etapes.join(' → '), atteint ? 'oui' : '**non**']);
      return { ok: atteint && chemin.length <= 3, detail: `${chemin.length} clic(s) : accueil → ${etapes.join(' → ')} ; atteint=${atteint}` };
    });
  }
  ctx.tableau('Trois clics (ENF-ERG-01) : clics depuis l\'accueil jusqu\'à l\'affichage du formulaire de l\'action, ou jusqu\'au clic qui l\'exécute quand elle n\'a pas de formulaire ; la saisie et le bouton de validation du formulaire ne sont pas comptés', ['Scénario', 'Action', 'Profil', 'Clics', 'Pages traversées', 'Atteinte'], lignes);
}

// ---------------------------------------------------------------------------
// ENF-ERG-06 : un même ticket vu par quatre profils.

/** Ticket 21 : En cours, affecté à tech.proximite1, demandeur 2, non escaladé. Attendus : tableau T et 2.4. */
const ERG06 = [
  ['dem2', 'Demandeur', []],
  ['prox1', 'Technicien affecté', ['escalader', 'mettreEnAttente', 'requalifier', 'resoudre', 'transferer']],
  ['prox2', 'Autre technicien de l\'équipe', []],
  ['responsable', 'Responsable', ['affecter', 'annuler', 'requalifier', 'transferer']],
];

async function actionsParRole(ctx, u) {
  const lignes = [];
  for (const [compte, profil, attendues] of ERG06) {
    await jouer(ctx, `ERG-06 ${profil}`, 'Actions affichées = actions permises (ENF-ERG-06)', async () => {
      await u.connecter(compte);
      await u.aller(`/app/tickets/detail?ref=${ref(21)}`);
      const affichees = (await u.actionsDeLaFiche()) ?? [];
      // Chaque action affichée ouvre bien sa page (permise) ; chaque action absente est refusée.
      const refusees = [];
      for (const code of ['affecter', 'prendreEnCharge', 'mettreEnAttente', 'resoudre', 'requalifier', 'transferer', 'escalader', 'leverEscalade', 'annuler', 'confirmer', 'contester', 'cloturerOffice']) {
        if (affichees.includes(code)) continue;
        const chemin = await u.ouvrirAction(`/app/tickets/action?ref=${ref(21)}&action=${code}`);
        if (chemin !== '/erreur/403') refusees.push(`${code} non refusée (${chemin})`);
      }
      await u.aller(`/app/tickets/detail?ref=${ref(21)}`);
      await u.capture(`erg-06-${compte}`);
      const ok = JSON.stringify(affichees) === JSON.stringify([...attendues].sort()) && refusees.length === 0;
      lignes.push([profil, affichees.join(', ') || 'aucune', [...attendues].sort().join(', ') || 'aucune', ok ? 'OK' : '**KO**']);
      return { ok, detail: `affichées ${JSON.stringify(affichees)}, attendues ${JSON.stringify(attendues)}${refusees.length ? ` ; ${refusees.join(', ')}` : ''}` };
    });
  }
  ctx.tableau(`Actions affichées sur la fiche de ${ref(21)} (En cours, affecté à tech.proximite1)`, ['Profil', 'Actions affichées', 'Actions permises (T, 2.4)', 'Résultat'], lignes);
}

// ---------------------------------------------------------------------------
// ENF-ERG-07 : dates en heure de Tunis, quel que soit le fuseau du poste.

const formatTunis = (iso) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Tunis', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
};

async function fuseaux(ctx, u) {
  await u.connecter('prox1');
  for (const fuseau of ['America/New_York', 'Asia/Tokyo']) {
    await jouer(ctx, `ERG-07 ${fuseau}`, 'Dates jj/mm/aaaa hh:mm en heure de Tunis, durées en heures et minutes (ENF-ERG-07)', async () => {
      await u.o.cdp('Emulation.setTimezoneOverride', { timezoneId: fuseau });
      const t = await u.ticket(ref(21));
      const h = await u.historique(ref(21));
      await u.aller(`/app/tickets/detail?ref=${ref(21)}`);
      const fuseauPage = await u.evaluer('Intl.DateTimeFormat().resolvedOptions().timeZone');
      await u.ouvrirOnglet('historique');
      const texte = await u.evaluer("document.querySelector('main').textContent.replace(/[\\u00a0\\u202f]/g, ' ')");
      const dates = texte.match(/\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}[ ,Tà]*\d{1,2}[:h]\d{2}/g) ?? [];
      const malFormees = dates.filter((d) => !/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/.test(d));
      const attendues = [formatTunis(t.echeanceResolution), formatTunis(h[0].dateAction)];
      const absentes = attendues.filter((d) => !texte.includes(d));
      const suspension = (await u.texte('[data-champ="suspension"]'));
      const dureeOk = /^(\d+ h \d{2}|\d+ min)$/.test(suspension);
      await u.aller('/app/tickets?vue=mes-tickets');
      const liste = await u.evaluer("document.querySelector('main').textContent.replace(/[\\u00a0\\u202f]/g, ' ')");
      const datesListe = liste.match(/\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}[ ,Tà]*\d{1,2}[:h]\d{2}/g) ?? [];
      const listeMal = datesListe.filter((d) => !/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/.test(d));
      await u.capture(`erg-07-${fuseau.split('/')[1].toLowerCase()}`);
      await u.o.cdp('Emulation.setTimezoneOverride', { timezoneId: '' });
      return {
        ok: fuseauPage === fuseau && malFormees.length === 0 && absentes.length === 0 && dureeOk && listeMal.length === 0 && dates.length > 0,
        detail: `fuseau du navigateur ${fuseauPage} ; ${dates.length} dates sur la fiche, ${datesListe.length} dans la liste, mal formées ${JSON.stringify([...malFormees, ...listeMal])} ; heure de Tunis attendue ${attendues.join(', ')} ${absentes.length ? `absente : ${absentes.join(', ')}` : 'affichée'} ; suspension « ${suspension} »`,
      };
    });
  }
}

// ---------------------------------------------------------------------------
// Robustesse.

async function robustesse(ctx, u, u2) {
  await jouer(ctx, 'ROB-1', 'Données locales corrompues : reprise sur le jeu de démonstration', async () => {
    await u.connecter('dem1');
    u.consoleInattendue();
    await u.evaluer("localStorage.setItem('helpdesk-maquette:v1', '{\"tickets\": [corrompu')");
    await u.aller('/app/tickets?vue=mes-demandes');
    const d = await u.donnees();
    const lignes = await u.evaluer("document.querySelectorAll('[data-lignes] tr').length");
    const console = u.consoleInattendue().filter((l) => !/warn|avertissement/i.test(l));
    await u.capture('rob-1-donnees-corrompues');
    return { ok: d?.tickets?.length === 40 && lignes > 0 && console.length === 0 && (await u.chemin()).startsWith('/app/tickets'), detail: `magasin relu : ${d?.tickets?.length} tickets, ${lignes} lignes affichées, console ${JSON.stringify(console)}` };
  });

  await jouer(ctx, 'ROB-2', 'Deux onglets : une action dans l\'un est visible dans l\'autre au rafraîchissement', async () => {
    await u.connecter('prox1');
    await u2.connecter('responsable');
    await u2.aller(`/app/tickets/detail?ref=${ref(21)}`);
    const commentaire = 'Commentaire de recette écrit dans un autre onglet.';
    const avant = (await u2.texte()).includes(commentaire);
    await u.aller(`/app/tickets/detail?ref=${ref(21)}`);
    await u.remplir('form[data-formulaire-commentaire]', { contenu: commentaire });
    await u.envoyer('form[data-formulaire-commentaire]');
    await u2.devant();
    await u2.o.recharger();
    await prete(u2.o);
    const apres = (await u2.texte()).includes(commentaire);
    await u2.capture('rob-2-deux-onglets');
    return { ok: !avant && apres, detail: `avant rafraîchissement=${avant}, après=${apres}` };
  });

  await jouer(ctx, 'ROB-3', 'Session expirée pendant une saisie : connexion, puis retour à l\'adresse d\'origine', async () => {
    await u.connecter('dem1');
    await u.aller('/app/tickets/nouveau');
    const titre = 'Saisie commencée avant l\'expiration';
    await u.remplir('form[data-formulaire-declaration]', { titre, description: 'La session expire pendant cette saisie.', categorieId: 'Matériel', impact: 'FAIBLE', urgence: 'FAIBLE' });
    const avant = (await u.donnees()).tickets.length;
    // 31 minutes d'inactivité (EF-AUT-04) : la session de l'onglet est vieillie, comme si l'utilisateur s'était absenté.
    await u.evaluer(`(() => { const k = 'helpdesk-maquette:session:v1'; const s = JSON.parse(sessionStorage.getItem(k)); s.derniereActivite = new Date(Date.parse(s.derniereActivite) - 31 * 60000).toISOString(); sessionStorage.setItem(k, JSON.stringify(s)); })()`);
    await u.evaluer("document.querySelector('form[data-formulaire-declaration]').requestSubmit()");
    await u.attendre("location.pathname === '/connexion'", 8000);
    await prete(u.o);
    const connexion = await u.chemin();
    const message = await u.texte('.zone-messages');
    const apresExpiration = (await u.donnees()).tickets.length;
    await u.capture('rob-3-session-expiree');
    await u.attendre('Boolean(document.querySelector("form [name=email]"))', 5000);
    await u.remplir('form', { email: COMPTES.dem1, motDePasse: MOT_DE_PASSE });
    await u.evaluer("document.querySelector('form').requestSubmit()");
    await u.attendre("location.pathname !== '/connexion'", 8000);
    await prete(u.o);
    const retour = await u.chemin();
    return {
      ok: connexion === `/connexion?retour=${encodeURIComponent('/app/tickets/nouveau')}` && /expiré/.test(message) && apresExpiration === avant && retour === '/app/tickets/nouveau',
      detail: `envoi après expiration → ${connexion} (« ${message} »), tickets ${avant}->${apresExpiration} ; après connexion → ${retour}`,
    };
  });

  await jouer(ctx, 'ROB-4', 'Panne « serveur » puis levée : l\'action aboutit au second essai', async () => {
    await u.connecter('prox1');
    await u.aller(`/app/tickets/action?ref=${ref(23)}&action=mettreEnAttente`);
    await u.attendre("Boolean(document.querySelector('form[data-formulaire=mettreEnAttente]:not([hidden])'))", 5000);
    await u.remplir('form[data-formulaire="mettreEnAttente"]', { motifAttente: 'INTERVENTION_TIERS', message: 'Pièce commandée chez le fournisseur.' });
    await u.demonstration("definirPanne('serveur', true)");
    await u.evaluer("document.querySelector('form[data-formulaire=mettreEnAttente]').requestSubmit()");
    await u.attendre(`document.querySelector('main').innerText.includes(${JSON.stringify(MESSAGE_INDISPONIBLE)})`, 8000);
    const premier = (await u.texte()).includes(MESSAGE_INDISPONIBLE);
    const garde = await u.evaluer("document.querySelector('form[data-formulaire=mettreEnAttente] [name=message]')?.value");
    const statut1 = (await u.ticket(ref(23))).statut;
    await u.capture('rob-4-panne-premier-essai');
    await u.demonstration("definirPanne('serveur', false)");
    const etat = await u.envoyer('form[data-formulaire="mettreEnAttente"]');
    const statut2 = (await u.ticket(ref(23))).statut;
    u.consoleInattendue();
    return { ok: premier && garde === 'Pièce commandée chez le fournisseur.' && statut1 === 'EN_COURS' && statut2 === 'EN_ATTENTE', detail: `1er essai : message=${premier}, saisie gardée=${Boolean(garde)}, ${statut1} ; 2e essai : ${statut2} (${etat.message})` };
  });

  ctx.noter('ROB-5', '1 000 tickets : la liste répond en moins de 300 ms (ENF-PER-01)', true, 'prouvé par npm test : src/test/js/maquette-liste-tickets.test.mjs, « volume : 1 000 tickets, chaque vue répond en moins de 300 ms avec 20 lignes au plus (ENF-PER-01, 02) » (phase npm test de cette recette)');
}

// ---------------------------------------------------------------------------
// Fonctions complémentaires (DF-06) : décochées, toutes masquées et elles seules.

/** Éléments visibles d'une page : liens du menu et actions de la fiche, avec la priorité O/C du cahier. */
const COMPLEMENTAIRES = [
  // profil, adresse, éléments C (EF/PG en C), éléments O qui doivent rester
  ['responsable', '/app/accueil', { menu: ['Rapports'] }, { menu: ['Accueil', 'Supervision', 'Tous les tickets', 'Mes demandes', 'Nouveau ticket'] }, 'PG-08 C ; PG-07, PG-03 O'],
  ['admin', '/app/accueil', { menu: ['Équipes', 'Catégories'] }, { menu: ['Utilisateurs', 'Politiques SLA'] }, 'PG-10, PG-11 C ; PG-09, PG-12 O'],
  ['prox1', `/app/tickets/detail?ref=${ref(21)}`, { actions: ['escalader', 'requalifier', 'transferer'] }, { actions: ['mettreEnAttente', 'resoudre'] }, 'EF-ESC-02, EF-QUA-04, EF-ESC-01 C ; EF-TRT O'],
  ['responsable', `/app/tickets/detail?ref=${ref(21)}`, { actions: ['annuler', 'requalifier', 'transferer'] }, { actions: ['affecter'] }, 'EF-TRT-08, EF-QUA-04, EF-ESC-01 C ; EF-AFF O'],
];

async function etatVisible(u) {
  return u.evaluer(`({
    menu: [...document.querySelectorAll('.menu-principal a')].filter((a) => a.getClientRects().length).map((a) => a.textContent.trim()),
    complementairesVisibles: [...document.querySelectorAll('[data-complementaire]')].filter((e) => !e.hidden && !e.closest('[hidden]') && e.getClientRects().length).length,
  })`);
}

async function complementaires(ctx, u) {
  for (const [compte, adresse, c, o, note] of COMPLEMENTAIRES) {
    await jouer(ctx, `DF-06 ${compte} ${adresse}`, 'Fonctions complémentaires : masquées décochées, elles seules ; rétablies recochées', async () => {
      await u.connecter(compte);
      const lire = async () => {
        await u.aller(adresse);
        const e = await etatVisible(u);
        e.actions = (await u.actionsDeLaFiche()) ?? [];
        return e;
      };
      const coche = await lire();
      await u.demonstration('definirComplementaires(false)');
      const decoche = await lire();
      await u.capture(`df-06-${compte}-${adresse.includes('detail') ? 'fiche' : 'accueil'}-decoche`);
      await u.demonstration('definirComplementaires(true)');
      const recoche = await lire();
      const cle = c.menu ? 'menu' : 'actions';
      const presents = (e, liste) => liste.every((x) => e[cle].includes(x));
      const absents = (e, liste) => liste.every((x) => !e[cle].includes(x));
      const ok = presents(coche, c[cle]) && presents(coche, o[cle])
        && absents(decoche, c[cle]) && presents(decoche, o[cle]) && decoche.complementairesVisibles === 0
        && JSON.stringify(recoche[cle]) === JSON.stringify(coche[cle]);
      return { ok, detail: `${note} ; cochées ${JSON.stringify(coche[cle])} ; décochées ${JSON.stringify(decoche[cle])} (blocs C visibles : ${decoche.complementairesVisibles}) ; recochées ${JSON.stringify(recoche[cle])}` };
    });
  }
  await jouer(ctx, 'DF-41 /app/rapports', 'Page complémentaire ouverte par son adresse, réglage décoché', async () => {
    await u.connecter('responsable');
    await u.demonstration('definirComplementaires(false)');
    await u.aller('/app/rapports');
    const texte = await u.texte();
    const chemin = await u.chemin();
    await u.capture('df-41-rapports-masques');
    await u.demonstration('definirComplementaires(true)');
    return { ok: chemin === '/app/rapports' && texte.includes(PHRASE_MASQUEE), detail: `${chemin} : « ${texte.slice(0, 120).replace(/\n+/g, ' ')} »` };
  });
}

/** Les contrôles transverses, dans l'ordre. */
export async function jouerTransverses(ctx, port) {
  const u = await Utilisateur.ouvrir(ctx, port, { nouveau: false });
  const u2 = await Utilisateur.ouvrir(ctx, port);
  await reinitialiser(u);
  await tableAcces(ctx, u);
  await reinitialiser(u);
  await tableClics(ctx, u);
  await reinitialiser(u); // les actions directes de la table des clics ont modifié le jeu
  await actionsParRole(ctx, u);
  await fuseaux(ctx, u);
  await complementaires(ctx, u);
  await reinitialiser(u);
  await robustesse(ctx, u, u2);
  const console = [...u.consoleInattendue(), ...u2.consoleInattendue()];
  ctx.noter('TR-console', 'Console sans erreur pendant les contrôles transverses', console.length === 0, console.slice(0, 5).join(' | '));
  await reinitialiser(u);
  await u2.fermer();
}
