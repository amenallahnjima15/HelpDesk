// Tests de pagesAffichees() et resumePagination() (composants/pagination.js), sans DOM.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { pagesAffichees, resumePagination, ELLIPSE } from '../../main/webapp/ressources/js/composants/pagination.js';

const E = ELLIPSE;

test('1 page', () => {
  assert.deepEqual(pagesAffichees(1, 1), [1]);
});

test('5 pages : toutes affichées, sans ellipse', () => {
  assert.deepEqual(pagesAffichees(3, 5), [1, 2, 3, 4, 5]);
});

test('12 pages, au début', () => {
  assert.deepEqual(pagesAffichees(1, 12), [1, 2, 3, 4, 5, E, 12]);
  assert.deepEqual(pagesAffichees(4, 12), [1, 2, 3, 4, 5, E, 12]);
});

test('12 pages, au milieu (exemple du cahier)', () => {
  assert.deepEqual(pagesAffichees(5, 12), [1, E, 4, 5, 6, E, 12]);
  assert.deepEqual(pagesAffichees(8, 12), [1, E, 7, 8, 9, E, 12]);
});

test('12 pages, à la fin', () => {
  assert.deepEqual(pagesAffichees(9, 12), [1, E, 8, 9, 10, 11, 12]);
  assert.deepEqual(pagesAffichees(12, 12), [1, E, 8, 9, 10, 11, 12]);
});

test('page hors limites : ramenée dans [1, total]', () => {
  assert.deepEqual(pagesAffichees(0, 12), pagesAffichees(1, 12));
  assert.deepEqual(pagesAffichees(-3, 12), pagesAffichees(1, 12));
  assert.deepEqual(pagesAffichees(40, 12), pagesAffichees(12, 12));
  assert.deepEqual(pagesAffichees(Number.NaN, 5), [1, 2, 3, 4, 5]);
});

test('aucune page', () => {
  assert.deepEqual(pagesAffichees(1, 0), []);
});

test('au plus 7 positions, page courante toujours présente', () => {
  for (let total = 1; total <= 30; total += 1) {
    for (let page = 1; page <= total; page += 1) {
      const pages = pagesAffichees(page, total);
      assert.ok(pages.length <= 7, `${page}/${total}`);
      assert.ok(pages.includes(page), `${page}/${total}`);
      assert.equal(pages[0], 1);
      assert.equal(pages[pages.length - 1], total);
    }
  }
});

test('résumé « 21 à 40 sur 57 tickets »', () => {
  assert.equal(resumePagination(2, 20, 57), '21 à 40 sur 57 tickets');
  assert.equal(resumePagination(3, 20, 57), '41 à 57 sur 57 tickets');
  assert.equal(resumePagination(0, 20, 57), '1 à 20 sur 57 tickets');
  assert.equal(resumePagination(1, 20, 0), '0 tickets');
});
