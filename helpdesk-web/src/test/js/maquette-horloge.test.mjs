// Horloge de la maquette (maquette/horloge.js, décision DF-21) : instant
// courant = heure réelle + décalage persistant, sous une clé versionnée.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { creerHorloge, CLE_HORLOGE } from '../../main/webapp/ressources/js/maquette/horloge.js';

/** Stockage factice, comme localStorage. */
const stockageFactice = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const REEL = Date.parse('2026-12-08T10:00:00.000Z');

test('maintenant() : heure réelle injectée, en ISO 8601 UTC', () => {
  const h = creerHorloge({ heureReelle: () => REEL, stockage: stockageFactice() });
  assert.equal(h.maintenant(), '2026-12-08T10:00:00.000Z');
  assert.equal(h.decalageMinutes(), 0);
});

test('avancer(minutes) : décalage cumulé, persistant sous la clé versionnée', () => {
  const s = stockageFactice();
  const h = creerHorloge({ heureReelle: () => REEL, stockage: s });
  assert.equal(h.avancer(90), '2026-12-08T11:30:00.000Z');
  assert.equal(h.avancer(-30), '2026-12-08T11:00:00.000Z');
  assert.equal(CLE_HORLOGE, 'helpdesk-maquette:horloge:v1');
  assert.equal(s.getItem(CLE_HORLOGE), '60');
  // Une autre page (autre instance) retrouve le décalage.
  assert.equal(creerHorloge({ heureReelle: () => REEL, stockage: s }).maintenant(), '2026-12-08T11:00:00.000Z');
  assert.throws(() => h.avancer(1.5), TypeError);
});

test('remettreAZero() : retour à l\'heure réelle, clé effacée', () => {
  const s = stockageFactice();
  const h = creerHorloge({ heureReelle: () => REEL, stockage: s });
  h.avancer(180);
  assert.equal(h.remettreAZero(), '2026-12-08T10:00:00.000Z');
  assert.equal(s.getItem(CLE_HORLOGE), null);
});

test('l\'heure réelle avance d\'elle-même ; le décalage s\'y ajoute', () => {
  let reel = REEL;
  const h = creerHorloge({ heureReelle: () => reel, stockage: stockageFactice() });
  h.avancer(60);
  reel += 5 * 60000;
  assert.equal(h.maintenant(), '2026-12-08T11:05:00.000Z');
});

test('stockage refusé ou absent : décalage gardé en mémoire', () => {
  const refuse = { getItem() { throw new Error('refusé'); }, setItem() { throw new Error('refusé'); }, removeItem() { throw new Error('refusé'); } };
  const h = creerHorloge({ heureReelle: () => REEL, stockage: refuse });
  assert.equal(h.avancer(30), '2026-12-08T10:30:00.000Z');
  const sans = creerHorloge({ heureReelle: () => REEL, stockage: null });
  assert.equal(sans.avancer(15), '2026-12-08T10:15:00.000Z');
});
