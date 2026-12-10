// scenarios.mjs — scénarios de démonstration du 10.6 joués dans le navigateur
// (DF-39, rubrique D) : SD-1 à SD-3 en entier, SD-4 (sauf l'empreinte BCrypt,
// hors maquette), SD-6 en partie (page PG-08 alimentée par l'application B
// simulée). SD-5 est hors maquette. Un onglet par profil (une session chacun),
// une capture à chaque moment : sd-N-NN-<moment>.png. Le même script est joué
// dans Chrome et dans Edge (recette.mjs).

import { Utilisateur, reinitialiser, pause, IDS, plus, memeInstant } from './outils.mjs';

const ref = (n) => `TK-2026-${String(n).padStart(6, '0')}`;
const refDe = (chemin) => new URL(`http://x${chemin}`).searchParams.get('ref');

/** Joue un scénario : chaque moment est vérifié ; le premier écart arrête le scénario. */
async function scenario(ctx, id, objet, corps) {
  const debut = Date.now();
  const moments = [];
  const moment = (nom, ok, constat) => {
    moments.push(`${nom} : ${constat}`);
    if (!ok) throw new Error(`${nom} : ${constat}`);
  };
  try {
    await corps(moment);
    ctx.noter(id, objet, true, moments.join(' ; '));
  } catch (erreur) {
    ctx.noter(id, objet, false, [...moments.slice(0, -1), `écart — ${erreur.message}`].join(' ; '));
  }
  ctx.durees.push({ id, secondes: Math.round((Date.now() - debut) / 1000) });
}

async function sd1(ctx, onglets) {
  const { demandeur, responsable, technicien } = onglets;
  await scenario(ctx, 'SD-1', 'Parcours d’un incident critique (Demandeur, Responsable, Technicien)', async (moment) => {
    await demandeur.connecter('dem1');
    await responsable.connecter('responsable');
    await technicien.connecter('applications');

    await demandeur.aller('/app/tickets/nouveau');
    await demandeur.remplir('form[data-formulaire-declaration]', { titre: 'Application de facturation inaccessible pour tous', description: 'Message « service indisponible » sur tous les postes du service comptable.', categorieId: 'Application métier', impact: 'ELEVE', urgence: 'ELEVEE' });
    await demandeur.capture('sd-1-01-saisie-declaration');
    const etat = await demandeur.envoyer('form[data-formulaire-declaration]');
    const reference = refDe(etat.chemin);
    let t = await demandeur.ticket(reference);
    await demandeur.capture('sd-1-02-ticket-declare');
    moment('déclaration', t?.statut === 'NOUVEAU' && etat.message?.includes(reference), `${reference} ${t?.statut}, message « ${etat.message} »`);
    moment('priorité et échéances', t.priorite === 'CRITIQUE' && memeInstant(t.echeancePriseEnCharge, plus(t.dateCreation, 30)) && memeInstant(t.echeanceResolution, plus(t.dateCreation, 240)) && t.equipeId === 3, `${t.priorite}, prise en charge +30 min, résolution +240 min, équipe ${t.equipeId}`);

    await responsable.agir(reference, 'affecter', { technicienId: IDS.applications });
    t = await responsable.ticket(reference);
    await responsable.capture('sd-1-03-affectation');
    moment('affectation', t.statut === 'AFFECTE' && t.technicienId === IDS.applications, `${t.statut} à tech.applications`);

    await technicien.aller(`/app/tickets/detail?ref=${reference}`);
    await technicien.evaluer("document.querySelector('[data-actions] form[data-formulaire-action] button[type=submit]').click()");
    await technicien.attendre("Boolean(document.querySelector('.zone-messages [role=status]')?.textContent.trim())", 8000);
    await pause(300);
    t = await technicien.ticket(reference);
    await technicien.capture('sd-1-04-prise-en-charge');
    moment('prise en charge', t.statut === 'EN_COURS' && t.priseEnChargeDansDelai === true, `${t.statut}, engagement respecté=${t.priseEnChargeDansDelai}`);

    await technicien.evaluer("document.querySelector('[data-onglet=interventions]').click()");
    await pause(300);
    // L'intervention se place entre la création et maintenant (RG-INT-03) : l'horloge de
    // démonstration avance de 50 minutes (temps du travail), l'intervention commence 46 minutes plus tôt.
    await technicien.demonstration('avancerHorloge(50)');
    const etatHorloge = await technicien.demonstration('etat()');
    const debutIntervention = new Date(Date.parse(etatHorloge.instant) + (60 - 46) * 60000).toISOString().slice(0, 16); // heure de Tunis (UTC+1)
    await technicien.remplir('form[data-formulaire-intervention]', { type: 'A_DISTANCE', dateDebut: debutIntervention, dureeMin: '45', compteRendu: 'Service applicatif redémarré, file de messages purgée.' });
    await technicien.envoyer('form[data-formulaire-intervention]');
    const interventions = (await technicien.donnees()).interventions.filter((i) => i.ticketId === t.id);
    await technicien.capture('sd-1-05-intervention');
    moment('intervention', interventions.length === 1 && interventions[0].dureeMin === 45, `${interventions.length} intervention de ${interventions[0]?.dureeMin} min`);

    await technicien.agir(reference, 'resoudre', { solution: 'Service applicatif redémarré et file de messages purgée ; facturation vérifiée sur deux postes.' });
    t = await technicien.ticket(reference);
    await technicien.capture('sd-1-06-resolution');
    moment('résolution', t.statut === 'RESOLU' && t.resolutionDansDelai === true, `${t.statut}, engagement respecté=${t.resolutionDansDelai}`);

    await demandeur.agir(reference, 'confirmer', { '?noteSatisfaction': '5' });
    t = await demandeur.ticket(reference);
    const h = await demandeur.historique(reference);
    await demandeur.evaluer("document.querySelector('[data-onglet=historique]')?.click()");
    await demandeur.capture('sd-1-07-confirmation');
    const parcours = h.map((x) => x.statutApres).filter(Boolean);
    moment('confirmation et historique', t.statut === 'CLOS' && ['NOUVEAU', 'AFFECTE', 'EN_COURS', 'RESOLU', 'CLOS'].every((s) => parcours.includes(s)), `${t.statut} ; historique : ${h.map((x) => x.action).join(', ')}`);
  });
}

async function sd2(ctx, onglets) {
  const { technicien, responsable, admin } = onglets;
  await scenario(ctx, 'SD-2', 'Tenue des engagements (Technicien, Responsable, Administrateur)', async (moment) => {
    await technicien.connecter('prox1');
    await responsable.connecter('responsable');
    await admin.connecter('admin');

    await technicien.aller('/app/tickets?vue=mes-tickets&etatSla=A_RISQUE');
    const aRisque = await technicien.evaluer("document.querySelectorAll('[data-lignes] tr').length");
    await technicien.capture('sd-2-01-mes-tickets-a-risque');
    await responsable.aller('/app/supervision');
    const files = await responsable.evaluer("Object.fromEntries(['a-risque', 'depasses'].map((f) => [f, document.querySelectorAll('#' + f + ' tbody tr').length]))");
    await responsable.capture('sd-2-02-supervision-files');
    moment('files à risque et dépassés', aRisque > 0 && files['a-risque'] > 0 && files.depasses > 0, `à risque chez le technicien ${aRisque}, supervision : à risque ${files['a-risque']}, dépassés ${files.depasses}`);

    const avant = await technicien.ticket(ref(21));
    await technicien.agir(ref(21), 'mettreEnAttente', { motifAttente: 'INFORMATION_DEMANDEUR', message: 'Pouvez-vous indiquer le numéro de série du poste ?' });
    await technicien.capture('sd-2-03-mise-en-attente');
    const suspendu = await technicien.ticket(ref(21));
    moment('mise en attente', suspendu.statut === 'EN_ATTENTE', `${suspendu.statut}, horloge SLA suspendue`);
    await technicien.demonstration('avancerHorloge(15)'); // 15 minutes d'attente sur l'horloge de démonstration
    await technicien.agir(ref(21), 'prendreEnCharge');
    const repris = await technicien.ticket(ref(21));
    await technicien.capture('sd-2-04-reprise-echeance-reculee');
    const recul = (Date.parse(repris.echeanceResolution) - Date.parse(avant.echeanceResolution)) / 60000;
    moment('reprise', repris.statut === 'EN_COURS' && recul === 15, `${repris.statut}, échéance de résolution reculée de ${recul} min`);

    await admin.aller('/app/admin/politiques-sla?priorite=BASSE&action=modifier');
    await admin.remplir('form[data-formulaire]', { delaiResolutionMin: '4320' });
    await admin.capture('sd-2-05-politique-saisie');
    await admin.envoyer('form[data-formulaire]');
    const politique = (await admin.donnees()).politiquesSla.find((p) => p.priorite === 'BASSE');
    await admin.capture('sd-2-06-politique-modifiee');
    moment('modification d’une politique', politique.delaiResolutionMin === 4320, `Basse : résolution ${politique.delaiResolutionMin} min`);
  });
}

async function sd3(ctx, onglets) {
  const { demandeur } = onglets;
  await scenario(ctx, 'SD-3', 'Contestation (Demandeur)', async (moment) => {
    await demandeur.connecter('dem1');
    const avant = await demandeur.ticket(ref(25));
    await demandeur.aller(`/app/tickets/detail?ref=${ref(25)}`);
    await demandeur.capture('sd-3-01-ticket-resolu');
    moment('ticket résolu', avant.statut === 'RESOLU', `${ref(25)} ${avant.statut}, technicien ${avant.technicienId}`);
    await demandeur.agir(ref(25), 'contester', { motif: 'L’erreur de sauvegarde est revenue la nuit suivante.' });
    const t = await demandeur.ticket(ref(25));
    await demandeur.capture('sd-3-02-ticket-rouvert');
    moment('contestation', t.statut === 'REOUVERT' && t.technicienId === avant.technicienId && t.nbReouvertures === avant.nbReouvertures + 1, `${t.statut} chez le même technicien (${t.technicienId}), réouvertures ${t.nbReouvertures}`);
  });
}

async function sd4(ctx, onglets) {
  const { demandeur } = onglets;
  await scenario(ctx, 'SD-4', 'Sécurité (Demandeur) ; empreinte BCrypt hors maquette', async (moment) => {
    await demandeur.connecter('dem1');
    await demandeur.aller('/app/admin/utilisateurs');
    const refus = `${await demandeur.chemin()} « ${await demandeur.texte('h1')} »`;
    await demandeur.capture('sd-4-01-administration-refusee');
    moment('accès refusé à l’administration', refus.startsWith('/erreur/403') && refus.includes('Accès refusé'), refus);
    await demandeur.aller(`/app/tickets/detail?ref=${ref(21)}`); // ticket du demandeur 2
    const autrui = `${await demandeur.chemin()} « ${await demandeur.texte('h1')} »`;
    await demandeur.capture('sd-4-02-ticket-autrui-introuvable');
    moment('ticket d’autrui introuvable', autrui.startsWith('/erreur/404') && autrui.includes('introuvable'), autrui);
    const titre = '<script>window.__sd4 = 1</script> Imprimante';
    await demandeur.evaluer('window.__sd4 = undefined');
    await demandeur.aller('/app/tickets/nouveau');
    await demandeur.remplir('form[data-formulaire-declaration]', { titre, description: 'Test de neutralisation d’une balise de script.', categorieId: 'Impression', impact: 'FAIBLE', urgence: 'FAIBLE' });
    await demandeur.envoyer('form[data-formulaire-declaration]');
    const h1 = await demandeur.texte('h1');
    const execute = await demandeur.evaluer("window.__sd4 !== undefined || document.querySelectorAll('main script').length > 0");
    await demandeur.capture('sd-4-03-script-neutralise');
    moment('balise de script neutralisée', h1.includes(titre) && !execute, `titre affiché tel quel=${h1.includes(titre)}, script exécuté=${execute}`);
    moment('empreinte BCrypt en base', true, 'hors maquette (base de l’application A, voir le rapport)');
  });
}

/** Lit la page PG-08 : synthèse (libellé -> valeur) et charge par technicien. */
async function lireRapports(u) {
  await u.aller('/app/rapports');
  await u.attendre("Boolean(document.querySelector('[data-champ=chargeTotale]')?.textContent.trim())", 10000);
  await pause(300);
  return u.evaluer(`({
    synthese: Object.fromEntries([...document.querySelectorAll('.synthese-element, .synthese-mesure')].map((e) => [e.querySelector('[data-champ=libelle]').textContent.trim(), e.querySelector('[data-champ=valeur]').textContent.trim()])),
    charge: Object.fromEntries([...document.querySelectorAll('tr')].filter((tr) => tr.querySelector('[data-champ=chargeTotale]')).map((tr) => [tr.querySelector('[data-champ=technicien]').textContent.trim(), { total: Number(tr.querySelector('[data-champ=chargeTotale]').textContent), enCours: Number(tr.querySelector('[data-champ=enCours]').textContent) }])),
  })`);
}

/** Valeurs de l'application B simulée (contrat 8.5) pour la période affichée. */
function syntheseB(u) {
  return u.evaluer(`(async () => {
    const du = document.querySelector('[name=du]').value, au = document.querySelector('[name=au]').value;
    const m = await import('/ressources/js/maquette/services/reporting.js');
    return m.synthese(du, au);
  })()`);
}

async function sd6(ctx, onglets) {
  const { responsable, technicien } = onglets;
  await scenario(ctx, 'SD-6 (partiel)', 'Application B : PG-08 avant et après une résolution (8.5, 8.6) ; appels REST hors maquette', async (moment) => {
    await responsable.connecter('responsable');
    await technicien.connecter('prox1');
    const avant = await lireRapports(responsable);
    const bAvant = await syntheseB(responsable);
    await responsable.capture('sd-6-01-rapports-avant');
    const ligne = Object.keys(avant.charge).find((n) => n.includes('Chaabane'));
    moment('PG-08 ouverte', Boolean(ligne) && Object.keys(avant.synthese).length > 0, `${Object.keys(avant.synthese).length} indicateurs, charge de ${ligne} ${avant.charge[ligne]?.total}`);

    await technicien.agir(ref(23), 'resoudre', { solution: 'Câble réseau du poste remplacé ; connexion vérifiée.' });
    const t = await technicien.ticket(ref(23));
    await technicien.capture('sd-6-02-resolution-technicien');
    moment('résolution par le technicien', t.statut === 'RESOLU', `${ref(23)} ${t.statut}`);

    const apres = await lireRapports(responsable);
    const bApres = await syntheseB(responsable);
    await responsable.capture('sd-6-03-rapports-apres');
    const changes = Object.keys(apres.synthese).filter((k) => apres.synthese[k] !== avant.synthese[k]).map((k) => `${k} ${avant.synthese[k]} → ${apres.synthese[k]}`);
    // 8.6 : ticketsResolus compte le ticket résolu dans la période ; chargeTotale (RG-AFF-06) perd un ticket En cours.
    const ok = bApres.ticketsResolus === bAvant.ticketsResolus + 1 && bApres.ticketsCrees === bAvant.ticketsCrees
      && apres.charge[ligne].total === avant.charge[ligne].total - 1 && apres.charge[ligne].enCours === avant.charge[ligne].enCours - 1 && changes.length > 0;
    moment('indicateurs après rafraîchissement', ok, `B : ticketsResolus ${bAvant.ticketsResolus} → ${bApres.ticketsResolus}, ticketsCrees ${bAvant.ticketsCrees} → ${bApres.ticketsCrees} ; charge de ${ligne} ${avant.charge[ligne].total} → ${apres.charge[ligne].total} (en cours ${avant.charge[ligne].enCours} → ${apres.charge[ligne].enCours}) ; page : ${changes.join(', ')}`);
  });
}

/** Les scénarios, chacun sur un jeu réinitialisé. */
export async function jouerScenarios(ctx, port) {
  const premier = await Utilisateur.ouvrir(ctx, port, { nouveau: false });
  const autres = [await Utilisateur.ouvrir(ctx, port), await Utilisateur.ouvrir(ctx, port)];
  const onglets = (a, b, c) => ({ ...a, ...b, ...c });
  const [u1, u2, u3] = [premier, ...autres];
  for (const [jouer, roles] of [
    [sd1, onglets({ demandeur: u1 }, { responsable: u2 }, { technicien: u3 })],
    [sd2, onglets({ technicien: u1 }, { responsable: u2 }, { admin: u3 })],
    [sd3, { demandeur: u1 }],
    [sd4, { demandeur: u1 }],
    [sd6, onglets({ responsable: u1 }, { technicien: u2 })],
  ]) {
    await reinitialiser(u1);
    await jouer(ctx, roles);
  }
  const console = [u1, u2, u3].flatMap((u) => u.consoleInattendue());
  ctx.noter('SD-console', 'Console sans erreur pendant les scénarios', console.length === 0, console.slice(0, 5).join(' | '));
  await reinitialiser(u1);
  for (const u of autres) await u.fermer();
}
