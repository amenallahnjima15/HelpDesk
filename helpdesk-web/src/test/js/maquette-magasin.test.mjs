// Magasin de la maquette (maquette/donnees/magasin.js) sur un stockage
// factice : lecture par copie, écriture tout ou rien, clé versionnée,
// réinitialisation, repli en mémoire, écoute des autres onglets.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { creerMagasin, CLE_MAGASIN } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';

const T0 = '2026-12-08T10:00:00.000Z';

const stockageFactice = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const consoleFactice = () => {
  const avertissements = [];
  return { avertissements, warn: (...a) => avertissements.push(a.join(' ')) };
};
const environnement = (options = {}) => {
  const stockage = options.stockage === undefined ? stockageFactice() : options.stockage;
  const horloge = creerHorloge({ heureReelle: () => Date.parse(T0), stockage: stockageFactice() });
  const journal = consoleFactice();
  const cible = new EventTarget();
  return { stockage, horloge, journal, cible, magasin: creerMagasin({ stockage, horloge, cible, console: journal }) };
};

test('stockage vide : jeu créé à l\'instant de l\'horloge, sous « helpdesk-maquette:v1 » ; rechargement : mêmes données', () => {
  const { stockage, horloge, magasin } = environnement();
  horloge.avancer(30);
  const d = magasin.lire();
  assert.equal(CLE_MAGASIN, 'helpdesk-maquette:v1');
  assert.equal(d.instantChargement, '2026-12-08T10:30:00.000Z');
  assert.equal(d.tickets.length, 40);
  assert.ok(stockage.getItem(CLE_MAGASIN));
  // Une autre page (autre magasin, même stockage) relit les mêmes données.
  horloge.avancer(60);
  assert.deepEqual(creerMagasin({ stockage, horloge, cible: null }).lire(), d);
});

test('lire() rend une copie : la modifier ne change pas le magasin', () => {
  const { magasin } = environnement();
  const d = magasin.lire();
  d.tickets[0].titre = 'Modifié hors magasin';
  d.tickets.pop();
  const relu = magasin.lire();
  assert.equal(relu.tickets.length, 40);
  assert.notEqual(relu.tickets[0].titre, 'Modifié hors magasin');
});

test('modifier() : enregistre et rend la valeur de la fonction ; erreur -> rien n\'est enregistré', () => {
  const { stockage, magasin } = environnement();
  const rendu = magasin.modifier((d) => {
    d.tickets[0].titre = 'Titre modifié';
    return { ok: true };
  });
  assert.deepEqual(rendu, { ok: true });
  assert.equal(magasin.lire().tickets[0].titre, 'Titre modifié');

  const avant = stockage.getItem(CLE_MAGASIN);
  assert.throws(
    () => magasin.modifier((d) => {
      d.tickets[1].titre = 'Ne doit pas rester';
      d.prochainNumero += 10;
      throw new Error('échec au milieu de la transaction');
    }),
    /échec au milieu/,
  );
  assert.equal(stockage.getItem(CLE_MAGASIN), avant);
});

test('clé d\'une autre version ou document d\'une autre version : jeu recréé', () => {
  const s = stockageFactice();
  s.setItem('helpdesk-maquette:v0', JSON.stringify({ version: 0, tickets: [] }));
  const { magasin } = environnement({ stockage: s });
  assert.equal(magasin.lire().tickets.length, 40);

  const s2 = stockageFactice();
  s2.setItem(CLE_MAGASIN, JSON.stringify({ version: 99, tickets: [] }));
  assert.equal(environnement({ stockage: s2 }).magasin.lire().version, 1);

  const s3 = stockageFactice();
  s3.setItem(CLE_MAGASIN, '{ illisible');
  assert.equal(environnement({ stockage: s3 }).magasin.lire().tickets.length, 40);
});

test('réinitialiser(instant) recrée le jeu ; sans instant : horloge remise à zéro et jeu à l\'heure réelle', () => {
  const { horloge, magasin } = environnement();
  magasin.modifier((d) => {
    d.tickets = [];
  });
  magasin.reinitialiser('2026-12-20T08:00:00.000Z');
  let d = magasin.lire();
  assert.equal(d.tickets.length, 40);
  assert.equal(d.instantChargement, '2026-12-20T08:00:00.000Z');

  horloge.avancer(600);
  magasin.reinitialiser();
  d = magasin.lire();
  assert.equal(horloge.decalageMinutes(), 0);
  assert.equal(d.instantChargement, T0);
});

test('compteurs prochainId et prochainNumero conservés dans le magasin', () => {
  const { magasin } = environnement();
  magasin.modifier((d) => {
    d.prochainNumero += 1;
  });
  assert.equal(magasin.lire().prochainNumero, 42);
  assert.equal(magasin.lire().prochainId.ticket, 41);
});

test('stockage refusé dès la lecture : repli en mémoire, un seul avertissement', () => {
  const refuse = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('SecurityError'); }, removeItem() {} };
  const { magasin, journal } = environnement({ stockage: refuse });
  assert.equal(magasin.lire().tickets.length, 40);
  magasin.modifier((d) => {
    d.tickets[0].titre = 'Gardé en mémoire';
  });
  assert.equal(magasin.lire().tickets[0].titre, 'Gardé en mémoire');
  magasin.lire();
  assert.equal(journal.avertissements.length, 1);
  assert.match(journal.avertissements[0], /mémoire/);
});

test('écriture refusée (quota) : repli en mémoire, un seul avertissement, données conservées', () => {
  const s = stockageFactice();
  let plein = false;
  const quota = { ...s, setItem: (k, v) => { if (plein) throw new Error('QuotaExceededError'); s.setItem(k, v); } };
  const { magasin, journal } = environnement({ stockage: quota });
  magasin.lire();
  plein = true;
  magasin.modifier((d) => {
    d.tickets[0].titre = 'Après le quota';
  });
  magasin.modifier((d) => {
    d.tickets[1].titre = 'Encore après';
  });
  const d = magasin.lire();
  assert.equal(d.tickets[0].titre, 'Après le quota');
  assert.equal(d.tickets[1].titre, 'Encore après');
  assert.equal(journal.avertissements.length, 1);
});

test('sans stockage (null) : mémoire seule, sans avertissement', () => {
  const { magasin, journal } = environnement({ stockage: null });
  assert.equal(magasin.lire().tickets.length, 40);
  assert.equal(journal.avertissements.length, 0);
});

test('ecouter() : prévenu quand un autre onglet écrit la clé du magasin ; arrêt de l\'écoute', () => {
  const { magasin, cible } = environnement();
  magasin.lire();
  const recus = [];
  const arreter = magasin.ecouter((d) => recus.push(d.tickets.length));
  const evenement = (key) => Object.assign(new Event('storage'), { key });
  cible.dispatchEvent(evenement('autre-cle'));
  assert.equal(recus.length, 0);
  cible.dispatchEvent(evenement(CLE_MAGASIN));
  assert.deepEqual(recus, [40]);
  arreter();
  cible.dispatchEvent(evenement(CLE_MAGASIN));
  assert.deepEqual(recus, [40]);
});

test('deux onglets sur le même stockage : l\'écriture de l\'un est lue par l\'autre', () => {
  const s = stockageFactice();
  const onglet1 = environnement({ stockage: s }).magasin;
  const onglet2 = environnement({ stockage: s }).magasin;
  onglet1.lire();
  onglet2.modifier((d) => {
    d.tickets[0].titre = 'Écrit par l\'onglet 2';
  });
  assert.equal(onglet1.lire().tickets[0].titre, 'Écrit par l\'onglet 2');
});

test('réglages de la maquette : clé séparée des données', () => {
  const { magasin, stockage } = environnement();
  assert.deepEqual(magasin.reglages.lire(), { complementaires: true }); // DF-06 : valeur par défaut
  magasin.reglages.ecrire({ pannes: { serveur: true } });
  assert.deepEqual(magasin.reglages.lire(), { complementaires: true, pannes: { serveur: true } });
  assert.equal(stockage.getItem(CLE_MAGASIN), null);
});
