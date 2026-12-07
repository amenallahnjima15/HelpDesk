// Référence TK-AAAA-NNNNNN (RG-TIC-03).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { formaterReference, estReferenceValide } from '../../main/webapp/ressources/js/domaine/reference.js';

test('formaterReference : six chiffres, zéros à gauche', () => {
  assert.equal(formaterReference(2026, 1), 'TK-2026-000001');
  assert.equal(formaterReference(2026, 41), 'TK-2026-000041');
  assert.equal(formaterReference(2027, 999999), 'TK-2027-999999');
});

test('formaterReference : année ou numéro hors format refusés', () => {
  for (const [annee, numero] of [[2026, 0], [2026, 1000000], [2026, 1.5], [26, 1], [20260, 1], ['2026', 1]]) {
    assert.throws(() => formaterReference(annee, numero), RangeError, `${annee}, ${numero}`);
  }
});

test('estReferenceValide : références valides', () => {
  for (const r of ['TK-2026-000041', 'TK-2026-000131', 'TK-1999-999999']) assert.equal(estReferenceValide(r), true, r);
});

test('estReferenceValide : références invalides', () => {
  const invalides = [
    'TK-2026-41', 'TK-2026-0000041', 'tk-2026-000041', 'TK2026000041', 'TK-26-000041',
    ' TK-2026-000041', 'TK-2026-000041 ', 'XX-2026-000041', 'TK-2026-00004A', '', null, 202600041,
  ];
  for (const r of invalides) assert.equal(estReferenceValide(r), false, String(r));
});
