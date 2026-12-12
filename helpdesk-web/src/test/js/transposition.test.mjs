// Cohérence du guide de transposition docs/transposition-jsp.md avec le code
// (étape 18, C et rubrique 9) : une section par page du 9.2, chaque fonction
// de maquette/services/ dans les tableaux des services, chaque fichier JS et
// CSS dans le tableau des sorts, et aucune entrée qui n'existe plus.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { fichiersDe } from '../../../outils-maquette/controles-source.mjs';
import { routes } from '../../../outils-maquette/routes.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE = path.resolve(ICI, '..', '..', '..');
const RESSOURCES = path.join(RACINE, 'src', 'main', 'webapp', 'ressources');
const SERVICES = path.join(RESSOURCES, 'js', 'maquette', 'services');
const GUIDE = readFileSync(path.join(RACINE, '..', 'docs', 'transposition-jsp.md'), 'utf8');
const CAHIER = readFileSync(path.join(RACINE, '..', 'docs', 'cahier-extrait-frontend.md'), 'utf8');

/** Texte d'une section de niveau 2 du guide, jusqu'à la suivante. */
const section = (titre) => {
  const debut = GUIDE.indexOf(`\n## ${titre}`);
  assert.ok(debut >= 0, `section « ${titre} » absente`);
  const fin = GUIDE.indexOf('\n## ', debut + 4);
  return GUIDE.slice(debut, fin < 0 ? undefined : fin);
};

/** Premières cellules (sans accents graves) des lignes de tableau d'un texte. */
const cellules = (texte, rang) => texte.split('\n').filter((l) => l.startsWith('| ') && !/^\|\s*-/.test(l))
  .map((l) => l.slice(2, -2).split(' | ')[rang]?.replaceAll('`', '').trim()).filter(Boolean);

test('C1 : quatorze sections de pages, PG-01 à PG-14 du 9.2, dans l\'ordre, avec adresse, servlet et vue .jsp', () => {
  const duCahier = [...CAHIER.matchAll(/^\| (PG-\d\d) \| [^|]+ \| [^|]+ \|/gm)].map((m) => m[1]);
  assert.equal(new Set(duCahier).size, 14);
  const sections = [...GUIDE.matchAll(/^### (PG-\d\d) — /gm)].map((m) => m[1]);
  assert.deepEqual(sections, [...new Set(duCahier)]);
  const pages = section('C1 et C2. Pages du 9.2').split(/^### /m).filter((s) => /^PG-\d\d/.test(s));
  for (const p of pages) {
    const id = p.slice(0, 5);
    for (const rubrique of ['| Adresse |', '| Servlet et méthodes |', '| Vue cible |']) assert.ok(p.includes(rubrique), `${id} : ${rubrique}`);
    assert.match(p, /\/WEB-INF\/vues\/[\w/-]+\.jsp/, `${id} : vue .jsp`);
    assert.match(p, /Blocs dynamiques/, `${id} : correspondance des blocs (C2)`);
  }
});

test('C1 : chaque route servie par une servlet (routes.mjs) a sa vue .jsp citée dans le guide', () => {
  // /deconnexion : POST de ConnexionServlet, puis redirect ; sa page technique disparaît.
  assert.match(GUIDE, /la vue `deconnexion\.html` est une page technique de la maquette \(tient lieu du POST\), sans équivalent JSP/);
  for (const r of routes.filter((x) => x.servlet && x.adresse !== '/deconnexion')) {
    assert.ok(GUIDE.includes(r.vue.replace(/\.html$/, '.jsp')), `${r.adresse} : ${r.vue}`);
    assert.ok(GUIDE.includes(r.servlet), `${r.adresse} : ${r.servlet}`);
  }
});

test('C3 : chaque méthode des objets service et chaque fonction exportée de maquette/services/ figure dans les tableaux des services', async () => {
  const c3 = section('C3. Correspondance des services');
  const methodesGuide = cellules(c3.split('### 2)')[0], 1);
  const fonctionsGuide = cellules(c3.split('### 2)')[1] ?? '', 1);
  const methodes = [];
  const fonctions = [];
  for (const f of await fichiersDe(SERVICES, ['.js'])) {
    const source = readFileSync(f, 'utf8');
    const nom = path.basename(f);
    const m = source.match(/export const \{([^}]*)\} = service/);
    if (m) for (const x of m[1].split(',').map((s) => s.trim()).filter(Boolean)) methodes.push(`${nom} ${x}`);
    for (const x of source.matchAll(/export (?:async )?function (\w+)/g)) fonctions.push(`${nom} ${x[1]}`);
    for (const x of source.matchAll(/export const (\w+) = (?:\([^)]*\)|\w+) =>/g)) fonctions.push(`${nom} ${x[1]}`);
  }
  const ligne = (texte, rang) => cellules(texte, 0).map((fichier, i) => `${fichier} ${cellules(texte, rang)[i]}`);
  const lignesMethodes = ligne(c3.split('### 2)')[0], 1);
  const lignesFonctions = ligne(c3.split('### 2)')[1], 1);
  assert.equal(methodes.length, 68); // refonte R9 : rapports.js periodesRapides
  assert.deepEqual([...methodes].sort(), [...lignesMethodes.filter((l) => !l.startsWith('Fichier'))].filter((l) => !/^Codes du code/.test(l) && /\.js /.test(l)).sort());
  assert.deepEqual([...fonctions].sort(), [...lignesFonctions.filter((l) => /\.js /.test(l))].sort());
  assert.ok(methodesGuide.length > 0 && fonctionsGuide.length > 0);
});

test('C4 : chaque fichier JS et CSS de ressources/ a une ligne dans le tableau des sorts, avec un sort connu, et aucune ligne de trop', async () => {
  const c4 = section('C4. Sort de chaque fichier JavaScript et CSS');
  const lignes = c4.split('\n').filter((l) => /^\| (css|js)\//.test(l)).map((l) => l.slice(2, -2).split(' | '));
  const fichiers = [...(await fichiersDe(path.join(RESSOURCES, 'css'), ['.css'])), ...(await fichiersDe(path.join(RESSOURCES, 'js'), ['.js']))]
    .map((f) => path.relative(RESSOURCES, f).split(path.sep).join('/'));
  assert.deepEqual(lignes.map((c) => c[0]).sort(), fichiers.sort());
  for (const [fichier, sort] of lignes) assert.ok(['Garder', 'Adapter', 'Remplacer', 'Supprimer'].includes(sort), `${fichier} : ${sort}`);
  // Sorts imposés par l'étape 18 (C4).
  const sortDe = Object.fromEntries(lignes.map((c) => [c[0], c[1]]));
  for (const f of fichiers.filter((x) => x.startsWith('js/maquette/') || x.startsWith('css/maquette/'))) {
    assert.ok(['Supprimer', 'Remplacer'].includes(sortDe[f]), f);
  }
  assert.equal(sortDe['js/noyau/preferences.js'], 'Garder');
  assert.match(c4, /js\/maquette\/session\.js \| Remplacer \| HttpSession/);
  assert.match(c4, /js\/maquette\/garde\.js \| Remplacer \| AuthentificationFilter/);
  assert.match(c4, /js\/maquette\/donnees\/magasin\.js \| Remplacer \| JPA/);
  assert.match(c4, /outils-maquette\/` → Supprimer/);
});

test('C5 et C6 : ordre d\'intégration en sept lots et écarts reliés aux exigences ; décisions DF-44 reportées', () => {
  const c5 = section('C5. Ordre d\'intégration conseillé');
  assert.deepEqual(cellules(c5, 0).filter((c) => /^\d\./.test(c)), [
    '1. Gabarit et connexion', '2. Liste et fiche', '3. Actions', '4. Supervision', '5. Administration', '6. Rapports', '7. Profil',
  ]);
  const c6 = section('C6. Écarts connus entre la maquette et l\'application A');
  for (const exigence of ['ENF-SEC-01', 'EF-SLA-06', 'EF-ESC-05', 'EF-CLO-04', 'PG-12', 'DF-44']) assert.ok(c6.includes(exigence), exigence);
});
