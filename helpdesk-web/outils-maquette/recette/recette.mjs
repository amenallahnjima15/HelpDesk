// recette.mjs — recette complète de la maquette (décision DF-39), lancée par
// « npm run recette ». Aucune dépendance.
//
// Enchaîne : npm test, npm run verifier, npm run audit, puis les parcours du
// navigateur sans tête : TF-01 à TF-36 (tf.mjs), contrôles transverses
// (transverses.mjs) et scénarios SD-1 à SD-4 et SD-6 (scenarios.mjs), ceux-ci
// dans Chrome puis dans Edge. Écrit target/recette/rapport.md avec, pour
// chaque test, OK, KO ou « hors maquette » ; s'arrête à la première phase qui
// a un KO, après avoir écrit le rapport, avec un code de sortie non nul.
//
// Options : --phases=test,verifier,audit,tf,transverses,scenarios (toutes par
// défaut) ; --navigateurs=chrome,edge.

import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { creerServeur } from '../serveur.mjs';
import { lancerChrome, trouverChrome, trouverEdge } from '../audit/navigateur.mjs';
import { creerContexte } from './outils.mjs';
import { jouerTF } from './tf.mjs';
import { jouerTransverses } from './transverses.mjs';
import { jouerScenarios } from './scenarios.mjs';
import { HORS_MAQUETTE } from './hors-maquette.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE = path.resolve(ICI, '..', '..');
const CIBLE = path.join(RACINE, 'target');
const DOSSIER = path.join(CIBLE, 'recette');
const CAPTURES = path.join(CIBLE, 'captures', 'etape-17');
const PORT = Number(process.env.PORT ?? 5173);
const BASE = `http://localhost:${PORT}`;
const option = (nom, defaut) => (process.argv.find((a) => a.startsWith(`--${nom}=`))?.split('=')[1] ?? defaut).split(',');
const PHASES = option('phases', 'test,verifier,audit,tf,transverses,scenarios');
const NAVIGATEURS = option('navigateurs', 'chrome,edge');
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const phases = [];

/** Lance une commande npm ; rend son code et la fin de sa sortie. */
function commande(script) {
  return new Promise((resolve) => {
    const debut = Date.now();
    const p = spawn(NPM, ['run', script, '--silent'], { cwd: RACINE, shell: process.platform === 'win32', env: { ...process.env, FORCE_COLOR: '0' } });
    let sortie = '';
    p.stdout.on('data', (d) => { sortie += d; });
    p.stderr.on('data', (d) => { sortie += d; });
    p.on('close', (code) => resolve({ code, sortie, duree: Math.round((Date.now() - debut) / 1000) }));
  });
}

/** Résumé utile d'une sortie : la ligne de bilan de chaque outil. */
function bilan(script, sortie) {
  const lignes = sortie.split(/\r?\n/);
  if (script === 'test') return lignes.filter((l) => /^ℹ (tests|pass|fail|skipped|todo) /.test(l)).join(' ; ');
  if (script === 'verifier') return lignes.filter((l) => /\d+ OK, \d+ KO/.test(l)).join(' ');
  return lignes.filter((l) => /^Contrôles :|^KO /.test(l)).slice(0, 6).join(' ; ');
}

async function phaseCommande(nom, script) {
  process.stdout.write(`${nom}… `);
  const r = await commande(script);
  const ok = r.code === 0;
  phases.push({ nom, ok, detail: `${bilan(script, r.sortie)} (${r.duree} s)`, tests: [] });
  console.log(ok ? 'OK' : 'KO');
  if (!ok) console.log(r.sortie.split(/\r?\n/).filter((l) => /not ok|KO|✖|Error/.test(l)).slice(0, 15).join('\n'));
  return ok;
}

async function serveurActif() {
  try {
    return (await fetch(`${BASE}/connexion`)).ok;
  } catch {
    return false;
  }
}

/** Phase navigateur : un navigateur jetable, un contexte, les tests de `jouer`. */
async function phaseNavigateur(nom, navigateur, jouer) {
  process.stdout.write(`${nom} (${navigateur})… `);
  const executable = navigateur === 'edge' ? trouverEdge() : trouverChrome();
  if (!executable) {
    phases.push({ nom: `${nom} (${navigateur})`, ok: false, detail: `${navigateur} introuvable`, tests: [] });
    console.log('KO');
    return false;
  }
  const debut = Date.now();
  // Captures de Chrome dans target/captures/etape-17, celles d'Edge dans son sous-dossier edge.
  const captures = navigateur === 'chrome' ? CAPTURES : path.join(CAPTURES, navigateur);
  await mkdir(captures, { recursive: true });
  const ctx = creerContexte({ base: BASE, captures, navigateur });
  const chrome = await lancerChrome({ profil: path.join(CIBLE, `profil-recette-${navigateur}`), executable, port: navigateur === 'edge' ? 9334 : 9333 });
  let version = '';
  try {
    version = (await (await fetch(`http://127.0.0.1:${chrome.port}/json/version`)).json()).Browser;
    await jouer(ctx, chrome.port);
  } catch (erreur) {
    ctx.noter(`${nom}`, 'Phase interrompue', false, erreur.stack ?? erreur.message);
  } finally {
    await chrome.fermer();
  }
  const ok = ctx.resultats.every((r) => r.statut === 'OK');
  phases.push({ nom: `${nom} (${navigateur})`, ok, detail: `${version} ; ${ctx.resultats.length} tests, ${ctx.resultats.filter((r) => r.statut === 'KO').length} KO (${Math.round((Date.now() - debut) / 1000)} s)`, tests: ctx.resultats, durees: ctx.durees, tableaux: ctx.tableaux });
  console.log(ok ? 'OK' : 'KO');
  for (const r of ctx.resultats.filter((x) => x.statut === 'KO')) console.log(`  KO ${r.id} ${r.objet} : ${r.detail}`);
  return ok;
}

const cellule = (t) => String(t ?? '').replaceAll('|', '\\|').replace(/\s+/g, ' ');

async function ecrireRapport(debut, arret) {
  const l = ['# Rapport de recette de la maquette (DF-39)', ''];
  l.push(`Produit par \`npm run recette\` le ${new Date(debut).toISOString()} (durée : ${Math.round((Date.now() - debut) / 1000)} s).`, '');
  const tous = phases.flatMap((p) => p.tests);
  const ko = tous.filter((t) => t.statut === 'KO').length + phases.filter((p) => !p.ok && p.tests.length === 0).length;
  l.push(`- Phases jouées : ${phases.length} ; tests du navigateur : ${tous.length} ; KO : ${ko}.`);
  l.push(arret ? `- **Recette arrêtée** après la phase « ${arret} » (KO).` : '- Recette complète.');
  l.push('', '## Phases', '', '| Phase | Résultat | Détail |', '|---|---|---|');
  for (const p of phases) l.push(`| ${p.nom} | ${p.ok ? 'OK' : 'KO'} | ${cellule(p.detail)} |`);
  for (const p of phases.filter((x) => x.tests.length)) {
    l.push('', `## ${p.nom}`, '', '| Test | Objet | Résultat | Constat |', '|---|---|---|---|');
    for (const t of p.tests) l.push(`| ${t.id} | ${cellule(t.objet)} | ${t.statut} | ${cellule(t.detail)} |`);
    for (const t of p.tableaux ?? []) {
      l.push('', `### ${t.titre}`, '', `| ${t.entetes.join(' | ')} |`, `|${t.entetes.map(() => '---').join('|')}|`);
      for (const ligne of t.lignes) l.push(`| ${ligne.map(cellule).join(' | ')} |`);
    }
    if (p.durees?.length) {
      l.push('', '| Scénario | Durée du parcours automatisé (indicative) |', '|---|---|');
      for (const d of p.durees) l.push(`| ${d.id} | ${d.secondes} s |`);
    }
  }
  l.push('', '## Hors maquette', '', '| Test | Objet | Résultat | À vérifier plus tard |', '|---|---|---|---|');
  for (const h of HORS_MAQUETTE) l.push(`| ${h.id} | ${cellule(h.objet)} | hors maquette | ${cellule(h.plusTard)} |`);
  l.push('');
  await writeFile(path.join(DOSSIER, 'rapport.md'), l.join('\n'), 'utf8');
}

async function principal() {
  const debut = Date.now();
  await mkdir(DOSSIER, { recursive: true });
  await mkdir(CAPTURES, { recursive: true });
  let arret = null;
  const etapes = [
    ['test', () => phaseCommande('npm test', 'test')],
    ['verifier', () => phaseCommande('npm run verifier', 'verifier')],
    ['audit', () => phaseCommande('npm run audit', 'audit')],
  ];
  for (const [cle, faire] of etapes) {
    if (!PHASES.includes(cle)) continue;
    if (!(await faire())) {
      arret = phases.at(-1).nom;
      break;
    }
  }
  if (!arret && PHASES.some((p) => ['tf', 'transverses', 'scenarios'].includes(p))) {
    const serveur = (await serveurActif()) ? null : creerServeur({ journal: false });
    if (serveur) await new Promise((r, e) => serveur.once('error', e).listen(PORT, '127.0.0.1', r));
    try {
      const navigation = [
        ['tf', 'TF-01 à TF-36', ['chrome'], jouerTF],
        ['transverses', 'Contrôles transverses', ['chrome'], jouerTransverses],
        ['scenarios', 'Scénarios SD-1 à SD-4 et SD-6', NAVIGATEURS, jouerScenarios],
      ];
      for (const [cle, nom, navigateurs, jouer] of navigation) {
        if (!PHASES.includes(cle) || arret) continue;
        for (const n of navigateurs) {
          if (!(await phaseNavigateur(nom, n, jouer))) {
            arret = phases.at(-1).nom;
            break;
          }
        }
      }
    } finally {
      if (serveur) await new Promise((r) => serveur.close(r));
    }
  }
  await ecrireRapport(debut, arret);
  const tests = phases.flatMap((p) => p.tests);
  console.log(`\nRecette : ${phases.length} phases, ${tests.length} tests du navigateur, ${tests.filter((t) => t.statut === 'KO').length} KO${arret ? `, arrêtée après « ${arret} »` : ''}.`);
  console.log(`Rapport : ${path.relative(RACINE, path.join(DOSSIER, 'rapport.md'))}`);
  return arret ? 1 : 0;
}

principal().then((code) => {
  process.exitCode = Math.max(process.exitCode ?? 0, code);
}, async (erreur) => {
  console.error('Recette interrompue :', erreur);
  await rm(path.join(CIBLE, 'profil-recette-chrome'), { recursive: true, force: true });
  await rm(path.join(CIBLE, 'profil-recette-edge'), { recursive: true, force: true });
  process.exitCode = 2;
});
