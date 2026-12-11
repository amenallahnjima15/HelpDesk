// Composants de la refonte R7 (maquette de référence) : fonctions pures de la
// courbe, de l'anneau, de l'affichage du mot de passe et du temps SLA.
// Aucune de ces fonctions ne lit le DOM ; les constructeurs, eux, sont
// contrôlés dans le navigateur (styleguide, audit).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  pointsCourbe,
  pentesMonotones,
  cheminCourbe,
  cheminAire,
  axeCourbe,
} from '../../main/webapp/ressources/js/composants/graphique-courbe.js';
import {
  pourcentagesEntiers,
  arcsAnneau,
  CIRCONFERENCE_ANNEAU,
} from '../../main/webapp/ressources/js/composants/graphique-anneau.js';
import { typeMotDePasse } from '../../main/webapp/ressources/js/composants/champ.js';
import { axeGradue } from '../../main/webapp/ressources/js/composants/graphique-barres.js';

const CADRE = { largeur: 600, hauteur: 200, borne: 10 };

test('pointsCourbe : abscisses réparties de 0 à la largeur, ordonnées inversées', () => {
  const p = pointsCourbe([0, 5, 10], CADRE);
  assert.deepEqual(p, [
    { x: 0, y: 200 },
    { x: 300, y: 100 },
    { x: 600, y: 0 },
  ]);
});

test('pointsCourbe : valeur absente, négative ou au-delà de la borne ramenée dans le cadre', () => {
  const p = pointsCourbe([Number.NaN, -3, 25], CADRE);
  assert.deepEqual(p.map((q) => q.y), [200, 200, 0]);
});

test('pointsCourbe : un seul point au milieu ; borne nulle sans division par zéro', () => {
  assert.deepEqual(pointsCourbe([4], CADRE), [{ x: 300, y: 120 }]);
  const p = pointsCourbe([0, 0], { largeur: 100, hauteur: 50, borne: 0 });
  assert.deepEqual(p.map((q) => q.y), [50, 50]);
});

test('pentesMonotones : pente nulle à un extremum local et sur un palier', () => {
  const m = pentesMonotones([
    { x: 0, y: 10 },
    { x: 10, y: 0 },
    { x: 20, y: 10 },
    { x: 30, y: 10 },
  ]);
  assert.equal(m[1], 0, 'minimum local');
  assert.equal(m[2], 0, 'début de palier');
  assert.equal(m[3], 0, 'fin de palier');
});

/** Évalue la courbe de Bézier cubique C d'un chemin, segment par segment. */
function ordonneesDuChemin(d) {
  const nombres = d.replace(/[MC]/g, ' ').trim().split(/\s+/).map(Number);
  const segments = [];
  for (let i = 2; i + 5 < nombres.length; i += 6) {
    const y0 = nombres[i - 1];
    const [, y1, , y2, , y3] = nombres.slice(i, i + 6);
    segments.push([y0, y1, y2, y3]);
  }
  return segments;
}

test('cheminCourbe : passe par chaque point et ne dépasse jamais deux valeurs voisines', () => {
  const valeurs = [7, 10, 8, 6, 10, 10, 12, 0, 3];
  const points = pointsCourbe(valeurs, { largeur: 800, hauteur: 240, borne: 12 });
  const d = cheminCourbe(points);
  assert.ok(d.startsWith(`M${points[0].x} ${points[0].y}`));
  for (const p of points.slice(1)) assert.ok(d.includes(` ${p.x} ${p.y}`), `point ${p.x},${p.y}`);
  const segments = ordonneesDuChemin(d);
  assert.equal(segments.length, points.length - 1);
  segments.forEach(([y0, y1, y2, y3], i) => {
    const bas = Math.min(y0, y3) - 0.1;
    const haut = Math.max(y0, y3) + 0.1;
    for (let k = 0; k <= 20; k += 1) {
      const t = k / 20;
      const u = 1 - t;
      const y = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
      assert.ok(y >= bas && y <= haut, `segment ${i}, t=${t} : ${y} hors de [${bas}, ${haut}]`);
    }
  });
});

test('cheminCourbe et cheminAire : rien à relier avec moins de deux points', () => {
  assert.equal(cheminCourbe([]), '');
  assert.equal(cheminCourbe([{ x: 1, y: 2 }]), '');
  assert.equal(cheminAire([{ x: 1, y: 2 }], 100), '');
});

test('cheminAire : la courbe fermée sur l’axe des abscisses', () => {
  const points = pointsCourbe([2, 4], { largeur: 100, hauteur: 50, borne: 4 });
  const d = cheminAire(points, 50);
  assert.ok(d.startsWith(cheminCourbe(points)));
  assert.ok(d.endsWith(' L100 50 L0 50 Z'));
});

test('axeCourbe : borne imposée en quatre pas, sinon l’axe gradué des barres', () => {
  assert.deepEqual(axeCourbe([], 100), { borne: 100, graduations: [0, 25, 50, 75, 100] });
  const series = [{ valeurs: [7, 12] }, { valeurs: [5, Number.NaN, 11] }];
  assert.deepEqual(axeCourbe(series), axeGradue(12));
  assert.deepEqual(axeCourbe([{ valeurs: [] }]), axeGradue(0));
});

test('pourcentagesEntiers : la somme fait exactement 100 (plus fort reste)', () => {
  assert.deepEqual(pourcentagesEntiers([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(pourcentagesEntiers([46, 4]), [92, 8]);
  for (const n of [[44, 37, 31, 12], [1, 2, 3, 4, 5, 6, 7], [999, 1], [1, 0, 0]]) {
    const p = pourcentagesEntiers(n);
    assert.equal(p.reduce((a, b) => a + b, 0), 100, n.join(','));
  }
});

test('pourcentagesEntiers : une part nulle reste à 0, un total nul donne des zéros', () => {
  assert.deepEqual(pourcentagesEntiers([0, 3, 0]), [0, 100, 0]);
  assert.deepEqual(pourcentagesEntiers([0, 0]), [0, 0]);
  assert.deepEqual(pourcentagesEntiers([-2, Number.NaN, 1]), [0, 0, 100]);
});

test('arcsAnneau : les arcs se suivent depuis le haut, écart entre parts non nulles', () => {
  const arcs = arcsAnneau([1, 1], { circonference: 100, ecart: 2 });
  assert.deepEqual(arcs, [
    { longueur: 48, decalage: -0 },
    { longueur: 48, decalage: -50 },
  ]);
});

test('arcsAnneau : une seule part fait le tour entier ; une part nulle n’a pas d’arc', () => {
  const [seule] = arcsAnneau([5]);
  assert.equal(seule.longueur, CIRCONFERENCE_ANNEAU);
  const arcs = arcsAnneau([0, 5, 0], { circonference: 100 });
  assert.deepEqual(arcs.map((a) => a.longueur), [0, 100, 0]);
  assert.deepEqual(arcsAnneau([0, 0], { circonference: 100 }).map((a) => a.longueur), [0, 0]);
});

test('typeMotDePasse : texte quand affiché, masqué sinon', () => {
  assert.equal(typeMotDePasse(true), 'text');
  assert.equal(typeMotDePasse(false), 'password');
});

test('ordonnerParts (R8, décision 4 de R7) : nuances du plus grand au plus petit, égalités stables ; états SLA inchangés', async () => {
  const { ordonnerParts } = await import('../../main/webapp/ressources/js/composants/graphique-anneau.js');
  const nuances = [
    { cle: 'a', nombre: 12, ton: 'nuance-1' },
    { cle: 'b', nombre: 44, ton: 'nuance-2' },
    { cle: 'c', nombre: 12, ton: 'nuance-3' },
    { cle: 'd', nombre: 31, ton: 'nuance-4' },
  ];
  const copie = structuredClone(nuances);
  assert.deepEqual(ordonnerParts(nuances).map((p) => p.cle), ['b', 'd', 'a', 'c']);
  assert.deepEqual(nuances, copie, 'entrée non modifiée');
  assert.equal(ordonnerParts(nuances).length, nuances.length, 'aucune part fusionnée ni ajoutée');
  const etats = [{ cle: 'RESPECTE', nombre: 1, ton: 'delais' }, { cle: 'NON_RESPECTE', nombre: 9, ton: 'depasse' }];
  assert.deepEqual(ordonnerParts(etats).map((p) => p.cle), ['RESPECTE', 'NON_RESPECTE']);
  assert.deepEqual(ordonnerParts([{ cle: 'x', nombre: 1, ton: 'nuance-1' }, { cle: 'y', nombre: 2 }]).map((p) => p.cle), ['x', 'y']);
});
