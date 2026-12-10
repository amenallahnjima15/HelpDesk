// tf.mjs — tests fonctionnels TF-01 à TF-36 joués dans le navigateur
// (DF-39, 10.4). Étapes et résultats attendus repris du tableau 10.4 ; chaque
// test part de l'état laissé par le précédent, sur un jeu réinitialisé au
// début (et après TF-23). Une capture par test : tf-NN-<objet>.png.
// TF-26 et TF-32 sont hors maquette (matrice-tests.md).

import { Utilisateur, reinitialiser, prete, IDS, plus, memeInstant } from './outils.mjs';

/** Titres des tickets du jeu par situation du 10.2 (jeu-demonstration.js). */
export const SITUATIONS = Object.freeze({
  'retard-prise-en-charge': ['Courriels externes non reçus', 'Erreur à l’export de la paie'],
  'a-risque': ['Messagerie indisponible pour tout le site', 'Connexion Internet très lente à l’entrepôt', 'Copieur de la comptabilité bourre le papier'],
  depasses: ['Congés non enregistrés dans l’application RH', 'Postes de caisse bloqués au démarrage'],
  escalades: ['Messages de la logistique classés en indésirables'],
});

const ref = (n) => `TK-2026-${String(n).padStart(6, '0')}`;
const MESSAGE_CONFLIT = 'Ce ticket vient d\'être pris par un autre technicien. La liste a été rechargée.';
const MESSAGE_ECHEC_CONNEXION = 'Adresse électronique ou mot de passe incorrect.';
const MENU_DEMANDEUR = ['Accueil', 'Mes demandes', 'Nouveau ticket', 'Mon profil'];

/** Joue un test : toute exception devient un KO avec son message. */
async function jouer(ctx, id, objet, corps) {
  try {
    const { ok, detail } = await corps();
    ctx.noter(id, objet, ok, detail);
  } catch (erreur) {
    ctx.noter(id, objet, false, `exception : ${erreur.message}`);
  }
}

/** Instant courant de la maquette, saisi en heure de Tunis (champ datetime-local). */
async function saisieTunis(u, decalageMin) {
  const etat = await u.demonstration('etat()');
  const t = new Date(Date.parse(etat.instant) + (decalageMin + 60) * 60000).toISOString();
  return t.slice(0, 16);
}

/** Les TF du navigateur, dans l'ordre. `port` : port CDP du navigateur. */
export async function jouerTF(ctx, port) {
  const u = await Utilisateur.ouvrir(ctx, port, { nouveau: false });
  const u2 = await Utilisateur.ouvrir(ctx, port);
  await reinitialiser(u);

  await jouer(ctx, 'TF-01', 'Connexion réussie', async () => {
    const ok = await u.connecter('dem1');
    const menu = await u.evaluer("[...document.querySelectorAll('.menu-principal a')].filter((a) => a.getClientRects().length).map((a) => a.textContent.trim())");
    const h1 = await u.texte('h1');
    await u.capture('tf-01-accueil-demandeur');
    return { ok: ok && h1 === 'Accueil' && JSON.stringify(menu) === JSON.stringify(MENU_DEMANDEUR), detail: `accueil=${ok}, h1=${h1}, menu=${menu.join(', ')}` };
  });

  await jouer(ctx, 'TF-02', 'Connexion refusée', async () => {
    // Compte inactif : désactivé par l'administrateur (aucun compte inactif dans le jeu 10.2).
    await u.connecter('admin');
    await u.aller(`/app/admin/utilisateurs?id=${IDS.dem4}&action=desactiver`);
    await u.envoyer('form[data-formulaire-confirmation]');
    const inactif = (await u.donnees()).utilisateurs.find((x) => x.id === IDS.dem4).actif === false;
    const essais = [['dem1', 'Faux2026'], ['inconnu@helpdesk.example', 'Demo2026'], ['dem4', 'Demo2026']];
    const messages = [];
    let acces = false;
    for (const [compte, mdp] of essais) {
      acces = (await u.connecter(compte, mdp)) || acces;
      await u.rendu();
      messages.push(await u.evaluer("[...document.querySelectorAll('.zone-messages [role=alert], [data-erreur-connexion], .message-erreur')].map((e) => e.textContent.trim()).filter(Boolean).join(' ')"));
    }
    const session = await u.evaluer("sessionStorage.getItem('helpdesk-maquette:session:v1')");
    await u.capture('tf-02-connexion-refusee');
    await reinitialiser(u);
    const memes = messages.every((m) => m === messages[0]) && messages[0].includes(MESSAGE_ECHEC_CONNEXION);
    return { ok: inactif && memes && !acces && session === null, detail: `inactif=${inactif}, messages=${JSON.stringify(messages)}, accès=${acces}` };
  });

  await jouer(ctx, 'TF-03', 'Accès par rôle', async () => {
    await u.connecter('dem1');
    const resultats = [];
    for (const adresse of ['/app/admin/utilisateurs', '/app/supervision']) {
      await u.aller(adresse);
      resultats.push(`${adresse} -> ${await u.chemin()} « ${await u.texte('h1')} »`);
    }
    await u.capture('tf-03-acces-refuse');
    return { ok: resultats.every((r) => r.includes('/erreur/403') && r.includes('Accès refusé')), detail: resultats.join(' ; ') };
  });

  await jouer(ctx, 'TF-04', 'Déclaration invalide', async () => {
    const avant = (await u.donnees()).tickets.length;
    await u.aller('/app/tickets/nouveau');
    await u.remplir('form[data-formulaire-declaration]', { titre: 'Abc', description: 'Description assez longue pour être valide.', impact: 'MOYEN', urgence: 'MOYENNE' });
    const etat = await u.envoyer('form[data-formulaire-declaration]', { versFiche: false });
    const titre = await u.evaluer("document.querySelector('[name=titre]').value");
    const description = await u.evaluer("document.querySelector('[name=description]').value");
    const apres = (await u.donnees()).tickets.length;
    await u.capture('tf-04-declaration-invalide');
    const champs = await u.evaluer("[...document.querySelectorAll('.champ-erreur:not([hidden])')].filter((e) => e.textContent.trim()).map((e) => e.dataset.erreurChamp)");
    return {
      ok: etat.chemin === '/app/tickets/nouveau' && titre === 'Abc' && description.startsWith('Description') && champs.length === 2 && champs.includes('titre') && champs.includes('categorieId') && apres === avant,
      detail: `chemin=${etat.chemin}, saisie gardée=${titre}, messages=${JSON.stringify(etat.erreurs)} (${champs.join(', ')}), tickets ${avant}->${apres}`,
    };
  });

  let refTF05 = null;
  await jouer(ctx, 'TF-05', 'Déclaration valide', async () => {
    await u.aller('/app/tickets/nouveau');
    await u.remplir('form[data-formulaire-declaration]', { titre: 'Messagerie arrêtée pour tout le service', description: 'Aucun poste du service ne reçoit ni n’envoie de courriel.', categorieId: 'Messagerie', impact: 'ELEVE', urgence: 'ELEVEE' });
    const etat = await u.envoyer('form[data-formulaire-declaration]');
    refTF05 = new URL(`http://x${etat.chemin}`).searchParams.get('ref');
    const t = await u.ticket(refTF05);
    const texte = await u.texte();
    await u.capture('tf-05-declaration-valide');
    const ok = t && t.statut === 'NOUVEAU' && t.priorite === 'CRITIQUE' && t.equipeId === 3
      && memeInstant(t.echeancePriseEnCharge, plus(t.dateCreation, 30)) && memeInstant(t.echeanceResolution, plus(t.dateCreation, 240))
      && ['Nouveau', 'Critique', 'Applications métier'].every((m) => texte.includes(m));
    return { ok, detail: `${refTF05} ${t?.statut} ${t?.priorite} équipe ${t?.equipeId} ; prise en charge ${t?.echeancePriseEnCharge}, résolution ${t?.echeanceResolution} (création ${t?.dateCreation})` };
  });

  await jouer(ctx, 'TF-06', 'Cloisonnement', async () => {
    await u.connecter('dem2');
    await u.aller(`/app/tickets/detail?ref=${ref(35)}`); // ticket du demandeur 1
    const chemin = await u.chemin();
    const h1 = await u.texte('h1');
    await u.capture('tf-06-cloisonnement');
    return { ok: chemin === '/erreur/404' && h1 === 'Page ou ticket introuvable', detail: `${chemin} « ${h1} »` };
  });

  await jouer(ctx, 'TF-07', 'File d’équipe', async () => {
    await u.connecter('prox1');
    await u.aller('/app/tickets?vue=file-equipe');
    const affiches = await u.evaluer("[...document.querySelectorAll('[data-lignes] tr .liste-reference')].map((e) => e.textContent.trim())");
    const d = await u.donnees();
    const attendus = d.tickets.filter((t) => t.statut === 'NOUVEAU' && t.equipeId === 1)
      .sort((a, b) => Date.parse(a.echeancePriseEnCharge) - Date.parse(b.echeancePriseEnCharge)).map((t) => t.reference);
    await u.capture('tf-07-file-equipe');
    return { ok: JSON.stringify(affiches) === JSON.stringify(attendus) && attendus.length > 0, detail: `affichés ${affiches.join(', ')} ; attendus ${attendus.join(', ')}` };
  });

  await jouer(ctx, 'TF-08', 'Affectation', async () => {
    await u.connecter('responsable');
    const etat = await u.agir(ref(35), 'affecter', { technicienId: IDS.prox1 });
    const t = await u.ticket(ref(35));
    const h = await u.historique(ref(35));
    await u.capture('tf-08-affectation');
    const ligne = h.find((x) => x.action === 'AFFECTATION');
    return { ok: t.statut === 'AFFECTE' && t.technicienId === IDS.prox1 && Boolean(ligne) && etat.chemin.startsWith('/app/tickets/detail'), detail: `${t.statut}, technicien ${t.technicienId}, historique AFFECTATION=${Boolean(ligne)}, message « ${etat.message} »` };
  });

  await jouer(ctx, 'TF-09', 'Prise en charge', async () => {
    await u.connecter('prox1');
    const avant = await u.ticket(ref(35));
    const etat = await u.agir(ref(35), 'prendreEnCharge');
    const t = await u.ticket(ref(35));
    const texte = await u.texte();
    await u.capture('tf-09-prise-en-charge');
    const avantEcheance = Date.parse(t.datePriseEnCharge) <= Date.parse(avant.echeancePriseEnCharge);
    return { ok: t.statut === 'EN_COURS' && t.priseEnChargeDansDelai === true && avantEcheance && texte.includes('Respecté'), detail: `${t.statut}, dans le délai=${t.priseEnChargeDansDelai}, prise ${t.datePriseEnCharge} ≤ ${avant.echeancePriseEnCharge}, « Respecté » affiché=${texte.includes('Respecté')}, message « ${etat.message} »` };
  });

  await jouer(ctx, 'TF-10', 'Attribution concurrente', async () => {
    // Deux onglets (deux contextes de navigation, deux sessions) sur le même
    // magasin : la maquette n'a qu'un « serveur », le stockage du navigateur.
    await u.connecter('prox1');
    await u2.connecter('prox2');
    await u.aller('/app/tickets?vue=file-equipe');
    await u2.aller('/app/tickets?vue=file-equipe');
    const cible = ref(38);
    const bouton = (r) => `[...document.querySelectorAll('[data-lignes] tr')].find((tr) => tr.querySelector('.liste-reference')?.textContent.trim() === '${r}')?.querySelector('form[data-formulaire-attribuer]')`;
    const visibles = await u.evaluer(`Boolean(${bouton(cible)})`) && await u2.evaluer(`Boolean(${bouton(cible)})`);
    // Les deux techniciens cliquent presque en même temps, chacun avec la version
    // qu'il a lue : le second à écrire reçoit le conflit de version (RG-TIC-08).
    // (Avec un clic tardif, l'onglet du second aurait déjà retiré le ticket de sa
    // liste, recalculée au premier changement : DF-28.)
    await Promise.all([u.evaluer(`${bouton(cible)}.requestSubmit()`), u2.evaluer(`${bouton(cible)}.requestSubmit()`)]);
    // Issue observée dans chaque onglet : un message écrit, puis la fiche
    // (attribution acceptée) ou la liste rechargée sans le ticket (conflit).
    const issue = `[...document.querySelectorAll('.zone-messages > *')].some((e) => e.textContent.trim()) && (location.pathname === '/app/tickets/detail' || !(${bouton(cible)}))`;
    const etats = [];
    for (const x of [u, u2]) {
      await x.devant();
      await x.attendre(issue, 15000);
      await prete(x.o);
      etats.push({ x, chemin: await x.chemin(), message: await x.evaluer("[...document.querySelectorAll('.zone-messages > *')].map((e) => e.textContent.trim()).join(' ')") });
    }
    const refuse = etats.find((e) => e.message.includes(MESSAGE_CONFLIT));
    const accepte = etats.find((e) => e !== refuse);
    const t = await u.ticket(cible);
    const encoreListe = refuse ? await refuse.x.evaluer(`Boolean(${bouton(cible)})`) : true;
    if (refuse) await refuse.x.capture('tf-10-attribution-concurrente');
    const gagnant = accepte?.x === u ? IDS.prox1 : IDS.prox2;
    return { ok: visibles && Boolean(refuse) && accepte.chemin.startsWith('/app/tickets/detail') && t.technicienId === gagnant && t.statut === 'EN_COURS' && !encoreListe, detail: `refus « ${refuse?.message} » ; ${accepte?.chemin} ; un seul technicien : ${t.technicienId}, ${t.statut} ; liste rechargée sans le ticket=${!encoreListe}` };
  });

  await jouer(ctx, 'TF-11', 'Suspension et reprise', async () => {
    await u.connecter('prox1');
    const avant = await u.ticket(ref(21));
    await u.agir(ref(21), 'mettreEnAttente', { motifAttente: 'INFORMATION_DEMANDEUR', message: 'Merci de préciser le nom des postes concernés.' });
    const suspendu = await u.ticket(ref(21));
    await u.demonstration('avancerHorloge(2)'); // horloge de la maquette (maquette/horloge.js)
    await u.agir(ref(21), 'prendreEnCharge');
    const t = await u.ticket(ref(21));
    const texte = await u.texte();
    await u.capture('tf-11-suspension-reprise');
    const recul = (Date.parse(t.echeanceResolution) - Date.parse(avant.echeanceResolution)) / 60000;
    const m = t.suspensionCumuleeMin;
    const affichee = m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`;
    return { ok: suspendu.statut === 'EN_ATTENTE' && t.statut === 'EN_COURS' && recul === 2 && t.suspensionCumuleeMin - avant.suspensionCumuleeMin === 2 && texte.includes(`Suspensions cumulées\n${affichee}`), detail: `affiché « ${affichee} » (lu : ${JSON.stringify(texte.match(/Suspensions cumulées.{0,12}/s)?.[0])}), ` + `échéance reculée de ${recul} min, suspension cumulée ${avant.suspensionCumuleeMin} -> ${t.suspensionCumuleeMin} min` };
  });

  await jouer(ctx, 'TF-12', 'Mise en attente sans message', async () => {
    const avant = await u.ticket(ref(23));
    const etat = await u.agir(ref(23), 'mettreEnAttente', { motifAttente: 'INFORMATION_DEMANDEUR' });
    const t = await u.ticket(ref(23));
    await u.capture('tf-12-attente-sans-message');
    return { ok: etat.chemin.startsWith('/app/tickets/action') && etat.erreurs.length > 0 && t.statut === avant.statut && t.version === avant.version, detail: `chemin ${etat.chemin}, messages ${JSON.stringify(etat.erreurs)}, statut ${t.statut}` };
  });

  await jouer(ctx, 'TF-13', 'Résolution sans intervention', async () => {
    const avant = await u.ticket(ref(35)); // pris en charge en TF-09, aucune intervention
    await u.ouvrirAction(`/app/tickets/action?ref=${ref(35)}&action=resoudre`);
    const raison = await u.evaluer("(() => { const r = document.querySelector('[data-raison]'); return r && !r.hidden ? r.textContent.trim() : null; })()");
    const t = await u.ticket(ref(35));
    await u.capture('tf-13-resolution-sans-intervention');
    return { ok: Boolean(raison) && raison.includes('aucune intervention') && t.statut === avant.statut, detail: `refus « ${raison} », statut ${t.statut}` };
  });

  await jouer(ctx, 'TF-14', 'Intervention et résolution', async () => {
    await u.aller(`/app/tickets/detail?ref=${ref(35)}`);
    await u.ouvrirOnglet('interventions');
    await u.remplir('form[data-formulaire-intervention]', { type: 'SUR_SITE', dateDebut: await saisieTunis(u, -40), dureeMin: '30', compteRendu: 'Bourrage retiré, rouleaux d’entraînement remplacés.' });
    await u.envoyer('form[data-formulaire-intervention]');
    const solution = 'Rouleaux d’entraînement remplacés ; impression recto verso vérifiée sans bourrage.';
    await u.agir(ref(35), 'resoudre', { solution });
    const t = await u.ticket(ref(35));
    await u.ouvrirOnglet('interventions');
    const texteTech = await u.texte();
    await u.connecter('dem1');
    await u.aller(`/app/tickets/detail?ref=${ref(35)}`);
    const texteDem = await u.texte();
    await u.capture('tf-14-solution-demandeur');
    const ok = t.statut === 'RESOLU' && /Temps passé\s*:?\s*30 min/.test(texteTech) && t.resolutionDansDelai !== null && texteDem.includes(solution);
    return { ok, detail: `lu : ${JSON.stringify(texteTech.match(/.{0,10}emps passé.{0,20}/s)?.[0])} ; ${t.statut}, temps passé 30 min affiché=${/Temps passé\s*:?\s*30 min/.test(texteTech)}, constat résolution=${t.resolutionDansDelai}, solution visible du demandeur=${texteDem.includes(solution)}` };
  });

  await jouer(ctx, 'TF-15', 'Note interne', async () => {
    await u.connecter('prox1');
    await u.aller(`/app/tickets/detail?ref=${ref(23)}`);
    const note = 'Note interne de recette : poste à remplacer, ne pas prévenir encore.';
    await u.remplir('form[data-formulaire-commentaire]', { contenu: note, interne: true });
    await u.envoyer('form[data-formulaire-commentaire]');
    const vuTech = (await u.texte()).includes(note);
    await u.connecter('dem3'); // demandeur du ticket 23
    await u.aller(`/app/tickets/detail?ref=${ref(23)}`);
    const vuDem = (await u.texte()).includes(note);
    const page = await u.chemin();
    await u.capture('tf-15-note-interne-demandeur');
    return { ok: vuTech && !vuDem && page.startsWith('/app/tickets/detail'), detail: `vue par le technicien=${vuTech}, vue par le demandeur=${vuDem}` };
  });

  await jouer(ctx, 'TF-16', 'Confirmation', async () => {
    await u.connecter('dem1');
    await u.agir(ref(35), 'confirmer');
    const t = await u.ticket(ref(35));
    const actions = await u.actionsDeLaFiche();
    const commentaire = await u.evaluer("(() => { const f = document.querySelector('[data-formulaire-commentaire]'); return Boolean(f && !f.hidden && f.getClientRects().length); })()");
    await u.capture('tf-16-confirmation');
    return { ok: t.statut === 'CLOS' && actions.length === 0 && !commentaire, detail: `${t.statut}, actions proposées ${JSON.stringify(actions)}, formulaire de commentaire=${commentaire}` };
  });

  await jouer(ctx, 'TF-17', 'Contestation', async () => {
    const avant = await u.ticket(ref(25)); // Résolu, validation en cours, demandeur 1
    const motif = 'La sauvegarde a de nouveau échoué cette nuit.';
    await u.agir(ref(25), 'contester', { motif });
    const t = await u.ticket(ref(25));
    const texte = await u.texte();
    await u.capture('tf-17-contestation');
    return { ok: t.statut === 'REOUVERT' && t.technicienId === avant.technicienId && t.nbReouvertures === avant.nbReouvertures + 1 && texte.includes(motif), detail: `${t.statut}, technicien ${avant.technicienId} -> ${t.technicienId}, réouvertures ${t.nbReouvertures}, motif dans le fil=${texte.includes(motif)}` };
  });

  await jouer(ctx, 'TF-18', 'Clôture d’office', async () => {
    await u.connecter('responsable');
    await u.agir(ref(7), 'cloturerOffice'); // résolu, validation échue
    const echu = await u.ticket(ref(7));
    const avant = await u.ticket(ref(11)); // résolu, validation en cours
    const chemin = await u.ouvrirAction(`/app/tickets/action?ref=${ref(11)}&action=cloturerOffice`);
    const nonEchu = await u.ticket(ref(11));
    await u.capture('tf-18-cloture-office-refusee');
    return { ok: echu.statut === 'CLOS' && chemin === '/erreur/403' && nonEchu.statut === 'RESOLU' && nonEchu.version === avant.version, detail: `échu : ${echu.statut} ; non échu : ${chemin}, ${nonEchu.statut}` };
  });

  await jouer(ctx, 'TF-19', 'Transition interdite', async () => {
    await u.connecter('prox2');
    const avant = await u.ticket(ref(30)); // Affecté à tech.proximite2
    const chemin = await u.ouvrirAction(`/app/tickets/action?ref=${ref(30)}&action=resoudre`);
    // Requête envoyée « à la main » : appel direct du service, comme un POST forgé.
    const refus = await u.evaluer(`import('/ressources/js/maquette/services/tickets.js').then((m) => m.agir({ id: ${IDS.prox2} }, '${ref(30)}', 'resoudre', { solution: 'Solution forgée hors de la page, assez longue.', versionAttendue: ${avant.version} }).then(() => 'accepté', (e) => e.code))`);
    const t = await u.ticket(ref(30));
    await u.capture('tf-19-transition-interdite');
    return { ok: chemin === '/erreur/403' && refus !== 'accepté' && t.statut === 'AFFECTE' && t.version === avant.version, detail: `page ${chemin}, requête à la main : ${refus}, ticket ${t.statut} v${t.version}` };
  });

  await jouer(ctx, 'TF-20', 'Action d’un tiers', async () => {
    await u.connecter('prox1');
    const avant = await u.ticket(ref(20)); // ticket de tech.proximite2
    const chemin = await u.ouvrirAction(`/app/tickets/action?ref=${ref(20)}&action=mettreEnAttente`);
    const refus = await u.evaluer(`import('/ressources/js/maquette/services/tickets.js').then((m) => m.agir({ id: ${IDS.prox1} }, '${ref(20)}', 'mettreEnAttente', { motifAttente: 'INTERVENTION_TIERS', message: 'Message forgé hors de la page.', versionAttendue: ${avant.version} }).then(() => 'accepté', (e) => e.code))`);
    const t = await u.ticket(ref(20));
    await u.capture('tf-20-action-tiers');
    return { ok: chemin === '/erreur/403' && refus !== 'accepté' && t.statut === avant.statut && t.version === avant.version, detail: `page ${chemin}, requête à la main : ${refus}, ticket ${t.statut}` };
  });

  // TF-21 et TF-22 sur le jeu tel que chargé (10.2).
  await reinitialiser(u);

  await jouer(ctx, 'TF-21', 'Files de la supervision', async () => {
    await u.connecter('responsable');
    await u.aller('/app/supervision');
    const d = await u.donnees();
    const parTitre = (titre) => d.tickets.find((t) => t.titre === titre)?.reference;
    const ecarts = [];
    const files = await u.evaluer("Object.fromEntries([...document.querySelectorAll('[data-file]')].map((s) => [s.dataset.file, [...s.querySelectorAll('tbody tr')].map((tr) => tr.textContent.match(/TK-\\d{4}-\\d{6}/)?.[0]).filter(Boolean)]))");
    for (const [file, titres] of Object.entries(SITUATIONS)) {
      for (const titre of titres) if (!files[file]?.includes(parTitre(titre))) ecarts.push(`${parTitre(titre)} absent de ${file}`);
    }
    const nouveaux = d.tickets.filter((t) => t.statut === 'NOUVEAU').map((t) => t.reference);
    for (const r of nouveaux) if (!files['non-affectes']?.includes(r)) ecarts.push(`${r} absent de non-affectes`);
    const echus = d.tickets.filter((t) => t.statut === 'RESOLU' && Date.parse(t.dateResolution) + 7 * 86400000 < Date.parse(d.instantChargement)).map((t) => t.reference);
    for (const r of echus) if (!files['validations-echues']?.includes(r)) ecarts.push(`${r} absent de validations-echues`);
    await u.capture('tf-21-files-supervision');
    const resume = Object.entries(files).map(([f, l]) => `${f} ${l.length}`).join(', ');
    return { ok: ecarts.length === 0 && files['retard-prise-en-charge'].length === 2 && files['non-affectes'].length === 6 && echus.length === 1, detail: ecarts.length ? ecarts.join(' ; ') : resume };
  });

  await jouer(ctx, 'TF-22', 'Charge par technicien', async () => {
    const d = await u.donnees();
    const lignes = await u.evaluer("[...document.querySelectorAll('[data-charge] tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim()))");
    const ecarts = [];
    for (const tech of d.utilisateurs.filter((x) => x.role === 'TECHNICIEN')) {
      const nom = `${tech.prenom} ${tech.nom}`;
      const ligne = lignes.find((l) => l[0].includes(tech.nom));
      const compte = (s) => d.tickets.filter((t) => t.technicienId === tech.id && t.statut === s).length;
      const attendu = [compte('AFFECTE'), compte('EN_COURS'), compte('EN_ATTENTE'), compte('REOUVERT')];
      attendu.push(attendu.reduce((a, b) => a + b, 0));
      const affiche = ligne ? ligne.slice(2, 7).map(Number) : null;
      if (JSON.stringify(affiche) !== JSON.stringify(attendu)) ecarts.push(`${nom} : affiché ${JSON.stringify(affiche)}, calculé ${JSON.stringify(attendu)}`);
    }
    await u.capture('tf-22-charge-techniciens');
    return { ok: ecarts.length === 0 && lignes.length === 4, detail: ecarts.length ? ecarts.join(' ; ') : `${lignes.length} techniciens, valeurs identiques au jeu` };
  });

  await jouer(ctx, 'TF-23', 'Politique SLA', async () => {
    await u.connecter('admin');
    const avant = (await u.donnees()).tickets.filter((t) => t.priorite === 'HAUTE').map((t) => [t.reference, t.echeanceResolution, t.delaiResolutionMin]);
    await u.aller('/app/admin/politiques-sla?priorite=HAUTE&action=modifier');
    await u.remplir('form[data-formulaire]', { delaiResolutionMin: '600' });
    await u.envoyer('form[data-formulaire]');
    const politique = (await u.donnees()).politiquesSla.find((p) => p.priorite === 'HAUTE');
    await u.connecter('dem1');
    await u.aller('/app/tickets/nouveau');
    // Élevé et Moyenne -> Haute (RG-PRI-03).
    await u.remplir('form[data-formulaire-declaration]', { titre: 'Imprimantes du service hors ligne', description: 'Les trois imprimantes du service sont hors ligne depuis ce matin.', categorieId: 'Impression', impact: 'ELEVE', urgence: 'MOYENNE' });
    const etat = await u.envoyer('form[data-formulaire-declaration]');
    const nouveau = await u.ticket(new URL(`http://x${etat.chemin}`).searchParams.get('ref'));
    const apres = (await u.donnees()).tickets.filter((t) => avant.some(([r]) => r === t.reference)).map((t) => [t.reference, t.echeanceResolution, t.delaiResolutionMin]);
    await u.capture('tf-23-politique-nouveau-ticket');
    await reinitialiser(u); // la politique modifiée ne doit pas fausser la suite
    const ok = politique.delaiResolutionMin === 600 && nouveau?.priorite === 'HAUTE' && memeInstant(nouveau.echeanceResolution, plus(nouveau.dateCreation, 600)) && JSON.stringify(apres) === JSON.stringify(avant);
    return { ok, detail: `politique Haute ${politique.delaiResolutionMin} min ; ${nouveau?.reference} ${nouveau?.priorite}, résolution ${nouveau?.echeanceResolution} (création ${nouveau?.dateCreation}) ; ${avant.length} tickets Haute inchangés=${JSON.stringify(apres) === JSON.stringify(avant)}` };
  });

  await jouer(ctx, 'TF-24', 'Politique incohérente', async () => {
    await u.connecter('admin');
    const avant = (await u.donnees()).politiquesSla.find((p) => p.priorite === 'HAUTE');
    await u.aller('/app/admin/politiques-sla?priorite=HAUTE&action=modifier');
    await u.remplir('form[data-formulaire]', { delaiResolutionMin: String(avant.delaiPriseEnChargeMin - 10) });
    const etat = await u.envoyer('form[data-formulaire]', { versFiche: false });
    const apres = (await u.donnees()).politiquesSla.find((p) => p.priorite === 'HAUTE');
    await u.capture('tf-24-politique-incoherente');
    return { ok: etat.erreurs.length > 0 && JSON.stringify(apres) === JSON.stringify(avant), detail: `messages ${JSON.stringify(etat.erreurs)}, politique inchangée=${JSON.stringify(apres) === JSON.stringify(avant)}` };
  });

  await jouer(ctx, 'TF-25', 'Gestion des comptes', async () => {
    await u.aller('/app/admin/utilisateurs?action=nouveau');
    await u.remplir('form[data-formulaire]', { nom: 'Ferchichi', prenom: 'Sami', email: 'tech.recette@helpdesk.example', role: 'TECHNICIEN' });
    await u.evaluer("document.querySelector('form[data-formulaire] [name=equipeId]').dispatchEvent(new Event('change', { bubbles: true }))");
    await u.remplir('form[data-formulaire]', { equipeId: '1', motDePasse: 'Recette2026!' });
    await u.envoyer('form[data-formulaire]');
    const cree = (await u.donnees()).utilisateurs.find((x) => x.email === 'tech.recette@helpdesk.example');
    await u.aller(`/app/admin/utilisateurs?id=${IDS.prox1}&action=desactiver`);
    const texte = await u.texte();
    const bouton = await u.evaluer("Boolean([...document.querySelectorAll('form[data-formulaire-confirmation] button[type=submit]')].find((b) => b.getClientRects().length))");
    await u.capture('tf-25-desactivation-refusee');
    const forge = await u.evaluer(`import('/ressources/js/maquette/services/referentiels.js').then((m) => m.desactiverCompte({ id: ${IDS.admin} }, ${IDS.prox1}).then(() => 'accepté', (e) => e.code))`);
    const prox1 = (await u.donnees()).utilisateurs.find((x) => x.id === IDS.prox1);
    const refus = texte.split('\n').find((l) => /tickets actifs/.test(l)) ?? '';
    return { ok: Boolean(cree) && cree.role === 'TECHNICIEN' && cree.actif && prox1.actif === true && Boolean(refus) && !bouton && forge !== 'accepté', detail: `créé=${Boolean(cree)} (${cree?.role}) ; désactivation de tech.proximite1 refusée : « ${refus} », bouton de confirmation=${bouton}, requête à la main : ${forge}, actif=${prox1.actif}` };
  });

  await jouer(ctx, 'TF-27', 'Protection XSS', async () => {
    await u.connecter('dem1');
    const titre = '<script>window.__xss = 1</script> Écran <b>gras</b>';
    await u.evaluer('window.__xss = undefined');
    await u.aller('/app/tickets/nouveau');
    await u.remplir('form[data-formulaire-declaration]', { titre, description: 'Description avec <img src=x onerror="window.__xss=2"> dedans.', categorieId: 'Poste de travail', impact: 'FAIBLE', urgence: 'FAIBLE' });
    await u.envoyer('form[data-formulaire-declaration]');
    const h1 = await u.texte('h1');
    const injecte = await u.evaluer("window.__xss !== undefined || [...document.querySelectorAll('main script, main img[src=x], main b')].length > 0");
    await u.aller('/app/tickets?vue=mes-demandes');
    const liste = await u.evaluer(`[...document.querySelectorAll('.liste-titre')].some((e) => e.textContent.includes(${JSON.stringify(titre)}))`);
    const injecteListe = await u.evaluer("window.__xss !== undefined || [...document.querySelectorAll('main script, main b')].length > 0");
    await u.capture('tf-27-xss-liste');
    return { ok: h1.includes(titre) && !injecte && liste && !injecteListe, detail: `titre affiché tel quel=${h1.includes(titre)}, dans la liste=${liste}, script exécuté ou balise interprétée=${injecte || injecteListe}` };
  });

  await jouer(ctx, 'TF-28', 'Requêtes paramétrées', async () => {
    const avant = JSON.stringify(await u.donnees());
    u.consoleInattendue();
    await u.aller(`/app/tickets?vue=mes-demandes&texte=${encodeURIComponent("l'imprimante; DROP TABLE ticket;--")}`);
    const champ = await u.evaluer("document.querySelector('[name=texte]').value");
    const resultat = await u.evaluer("document.querySelector('[data-lignes]')?.innerText.trim().slice(0, 80)");
    const apres = JSON.stringify(await u.donnees());
    const console = u.consoleInattendue();
    await u.capture('tf-28-recherche-apostrophe');
    return { ok: champ === "l'imprimante; DROP TABLE ticket;--" && avant === apres && console.length === 0 && (await u.chemin()).startsWith('/app/tickets'), detail: `champ relu « ${champ} », résultat « ${resultat} », données inchangées=${avant === apres}, console ${console.length}` };
  });

  await jouer(ctx, 'TF-29', 'Annulation de transaction (simulée)', async () => {
    const avant = await u.donnees();
    await u.aller('/app/tickets/nouveau');
    await u.remplir('form[data-formulaire-declaration]', { titre: 'Déclaration pendant la panne', description: 'Cette déclaration ne doit laisser aucune trace.', categorieId: 'Matériel', impact: 'FAIBLE', urgence: 'FAIBLE' });
    await u.demonstration("definirPanne('serveur', true)");
    const etat = await u.envoyer('form[data-formulaire-declaration]', { versFiche: false });
    const message = await u.evaluer("[...document.querySelectorAll('.zone-messages [role=alert], [data-resume-erreurs]')].map((e) => e.textContent.trim()).filter(Boolean).join(' ')");
    const titre = await u.evaluer("document.querySelector('[name=titre]').value");
    await u.demonstration("definirPanne('serveur', false)");
    const apres = await u.donnees();
    u.consoleInattendue();
    await u.capture('tf-29-panne-declaration');
    const ok = Boolean(message) && apres.tickets.length === avant.tickets.length && apres.historique.length === avant.historique.length && titre === 'Déclaration pendant la panne';
    return { ok, detail: `message « ${message} », tickets ${avant.tickets.length}->${apres.tickets.length}, historique ${avant.historique.length}->${apres.historique.length}, saisie gardée=${titre === 'Déclaration pendant la panne'}, chemin ${etat.chemin}` };
  });

  await jouer(ctx, 'TF-30', 'Session', async () => {
    await u.connecter('dem1');
    await u.aller('/app/tickets?vue=mes-demandes');
    await u.o.aller(u.url('/deconnexion'));
    await u.attendre("location.pathname === '/connexion'", 5000);
    await u.evaluer('window.__auditAncien = true');
    await u.evaluer('history.back()');
    await u.attendre('!window.__auditAncien', 5000);
    await u.attendre("location.pathname === '/connexion'", 6000);
    await prete(u.o);
    const chemin = await u.chemin();
    const session = await u.evaluer("sessionStorage.getItem('helpdesk-maquette:session:v1')");
    await u.capture('tf-30-retour-arriere');
    return { ok: chemin.startsWith('/connexion') && session === null, detail: `après retour arrière : ${chemin}, session=${session}` };
  });

  await jouer(ctx, 'TF-31', 'Indépendance de B (simulée)', async () => {
    await u.connecter('responsable');
    await u.demonstration("definirPanne('rapports', true)");
    await u.aller('/app/rapports');
    await u.attendre("document.querySelector('main').innerText.includes('Service de reporting indisponible')", 8000);
    const rapports = (await u.texte()).includes('Service de reporting indisponible');
    await u.capture('tf-31-rapports-indisponibles');
    const pages = [];
    for (const adresse of ['/app/accueil', '/app/tickets?vue=tous', `/app/tickets/detail?ref=${ref(21)}`, '/app/supervision']) {
      await u.aller(adresse);
      pages.push(`${adresse}=${(await u.chemin()) === adresse && (await u.texte('h1')).length > 0}`);
    }
    const etat = await u.agir(ref(29), 'affecter', { technicienId: IDS.applications });
    const t = await u.ticket(ref(29));
    await u.demonstration("definirPanne('rapports', false)");
    u.consoleInattendue();
    return { ok: rapports && pages.every((p) => p.endsWith('true')) && t.statut === 'AFFECTE', detail: `PG-08 « Service de reporting indisponible »=${rapports} ; ${pages.join(', ')} ; affectation pendant la panne : ${t.statut} (${etat.message})` };
  });

  await jouer(ctx, 'TF-33', 'Requalification', async () => {
    await u.connecter('prox1');
    const avant = await u.ticket(ref(36)); // Affecté à tech.proximite1, urgence Faible
    await u.agir(ref(36), 'requalifier', { categorieId: String(avant.categorieId), impact: avant.impact, urgence: 'ELEVEE', motif: 'Tout l’entrepôt est bloqué, l’urgence est élevée.' });
    const t = await u.ticket(ref(36));
    await u.capture('tf-33-requalification');
    // Élevé et Élevée -> Critique : 30 min et 240 min depuis la création (RG-PRI-06).
    const ok = avant.urgence === 'FAIBLE' && t.urgence === 'ELEVEE' && t.priorite === 'CRITIQUE' && memeInstant(t.echeancePriseEnCharge, plus(t.dateCreation, 30)) && memeInstant(t.echeanceResolution, plus(t.dateCreation, 240));
    return { ok, detail: `${avant.priorite} -> ${t.priorite}, prise en charge ${t.echeancePriseEnCharge}, résolution ${t.echeanceResolution} (création ${t.dateCreation})` };
  });

  await jouer(ctx, 'TF-34', 'Transfert', async () => {
    const avant = await u.ticket(ref(23)); // En cours, tech.proximite1
    await u.agir(ref(23), 'transferer', { equipeId: '2', motif: 'Le défaut vient du commutateur de l’étage, pas du poste.' });
    const t = await u.ticket(ref(23));
    await u.capture('tf-34-transfert');
    const ok = t.statut === 'NOUVEAU' && t.equipeId === 2 && t.technicienId === null && t.echeancePriseEnCharge === avant.echeancePriseEnCharge && t.echeanceResolution === avant.echeanceResolution;
    return { ok, detail: `${t.statut}, équipe ${t.equipeId}, technicien ${t.technicienId}, échéances inchangées=${t.echeanceResolution === avant.echeanceResolution}` };
  });

  await jouer(ctx, 'TF-35', 'Escalade', async () => {
    const h0 = (await u.historique(ref(27))).length;
    await u.agir(ref(27), 'escalader', { motif: 'Les caisses sont bloquées, il faut une décision du responsable.' });
    const pose = (await u.ticket(ref(27))).escalade;
    await u.connecter('responsable');
    await u.agir(ref(27), 'leverEscalade', { decision: 'Retour arrière de la mise à jour validé, priorité maintenue.' });
    const t = await u.ticket(ref(27));
    const h = await u.historique(ref(27));
    await u.capture('tf-35-escalade-levee');
    return { ok: pose === true && t.escalade === false && h.length - h0 === 2, detail: `marque posée=${pose}, retirée=${!t.escalade}, ${h.length - h0} lignes d'historique (${h.slice(h0).map((x) => x.action).join(', ')})` };
  });

  await jouer(ctx, 'TF-36', 'Deuxième réouverture', async () => {
    // Ticket 25 (jeu réinitialisé après TF-23) : contesté, repris, résolu, puis contesté de nouveau.
    await u.connecter('dem1');
    await u.agir(ref(25), 'contester', { motif: 'La sauvegarde a de nouveau échoué cette nuit.' });
    const premiere = (await u.ticket(ref(25))).nbReouvertures;
    await u.connecter('reseau');
    await u.agir(ref(25), 'prendreEnCharge');
    await u.agir(ref(25), 'resoudre', { solution: 'Disque de sauvegarde remplacé ; deux sauvegardes complètes réussies.', '?motifDepassement': 'Disque de remplacement livré avec retard par le fournisseur.' });
    const resolu = (await u.ticket(ref(25))).statut;
    await u.connecter('dem1');
    await u.agir(ref(25), 'contester', { motif: 'La sauvegarde échoue encore une nuit sur deux.' });
    const t = await u.ticket(ref(25));
    await u.capture('tf-36-deuxieme-reouverture');
    return { ok: premiere === 1 && resolu === 'RESOLU' && t.statut === 'REOUVERT' && t.nbReouvertures === 2 && t.escalade === true, detail: `première réouverture=${premiere}, résolu=${resolu}, ${t.statut}, réouvertures ${t.nbReouvertures}, escaladé=${t.escalade}` };
  });

  const console = [...u.consoleInattendue(), ...u2.consoleInattendue()];
  ctx.noter('TF-console', 'Console sans erreur pendant les TF', console.length === 0, console.slice(0, 5).join(' | '));
  await u2.fermer();
  return u;
}
