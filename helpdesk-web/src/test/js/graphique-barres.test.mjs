// Graphique en barres (composants/graphique-barres.js, étape 7) : échelle
// commune, zéros, noms accessibles. DOM minimal simulé : le composant ne
// crée que des éléments, des classes, des attributs et du texte.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { echelleBarres, nomBarre, creerGraphiqueBarres, axeGradue } from '../../main/webapp/ressources/js/composants/graphique-barres.js';

class Element {
  constructor(balise) {
    this.tagName = balise.toUpperCase();
    this.children = [];
    this.attributs = {};
    this.dataset = {};
    this.style = {};
    this.className = '';
    this.texte = '';
    this.href = undefined;
  }
  append(...enfants) {
    this.children.push(...enfants);
  }
  setAttribute(nom, valeur) {
    this.attributs[nom] = String(valeur);
  }
  getAttribute(nom) {
    return this.attributs[nom] ?? null;
  }
  set textContent(t) {
    this.texte = t;
  }
  get textContent() {
    return this.texte + this.children.map((c) => c.textContent).join('');
  }
}

/** Texte lu par un lecteur d'écran : sans les parties aria-hidden. */
const texteAccessible = (e) => (e.getAttribute('aria-hidden') === 'true' ? '' : e.texte + e.children.map(texteAccessible).join(''));
const trouver = (e, classe) => (e.className.split(' ').includes(classe) ? e : e.children.map((c) => trouver(c, classe)).find(Boolean));

function avecDocument(fonction) {
  globalThis.document = { createElement: (b) => new Element(b) };
  try {
    return fonction();
  } finally {
    delete globalThis.document;
  }
}

test('échelle commune : la plus grande valeur du groupe occupe toute la piste', () => {
  assert.deepEqual(echelleBarres([{ nombre: 2 }, { nombre: 8 }, { nombre: 4 }, { nombre: 0 }]), [25, 100, 50, 0]);
  assert.deepEqual(echelleBarres([{ nombre: 3 }, { nombre: 3 }]), [100, 100]);
  assert.deepEqual(echelleBarres([{ nombre: 1 }, { nombre: 3 }]), [33.3, 100]);
});

test('groupe à zéro : toutes les pistes restent vides, sans division par zéro', () => {
  assert.deepEqual(echelleBarres([{ nombre: 0 }, { nombre: 0 }]), [0, 0]);
  assert.deepEqual(echelleBarres([]), []);
});

test('axe gradué (refonte R5) : borne au palier lisible supérieur (5, 10, 20, 50, 100…), graduations régulières entières', () => {
  assert.deepEqual(axeGradue(0), { borne: 5, graduations: [0, 1, 2, 3, 4, 5] });
  assert.deepEqual(axeGradue(3), { borne: 5, graduations: [0, 1, 2, 3, 4, 5] });
  assert.deepEqual(axeGradue(5), { borne: 5, graduations: [0, 1, 2, 3, 4, 5] });
  assert.deepEqual(axeGradue(7), { borne: 10, graduations: [0, 2, 4, 6, 8, 10] });
  assert.deepEqual(axeGradue(11), { borne: 20, graduations: [0, 5, 10, 15, 20] });
  assert.deepEqual(axeGradue(47), { borne: 50, graduations: [0, 10, 20, 30, 40, 50] });
  assert.deepEqual(axeGradue(51), { borne: 100, graduations: [0, 20, 40, 60, 80, 100] });
  assert.deepEqual(axeGradue(101), { borne: 200, graduations: [0, 50, 100, 150, 200] });
  for (let m = 0; m <= 1200; m += 1) {
    const { borne, graduations } = axeGradue(m);
    assert.ok(borne >= m && borne >= 5, `borne ${borne} pour ${m}`);
    assert.equal(graduations.at(-1), borne);
    const pas = graduations[1] - graduations[0];
    assert.ok(Number.isInteger(pas) && graduations.every((g, i) => g === i * pas), `graduations ${graduations}`);
  }
});

test('échelle sur la borne de l\'axe : la barre occupe nombre / borne de la piste ; une borne trop petite est ignorée', () => {
  assert.deepEqual(echelleBarres([{ nombre: 2 }, { nombre: 7 }, { nombre: 0 }], 10), [20, 70, 0]);
  assert.deepEqual(echelleBarres([{ nombre: 8 }], 5), [100]);
  assert.deepEqual(echelleBarres([{ nombre: 0 }], 5), [0]);
});

test('nom accessible « Libellé : N »', () => {
  assert.equal(nomBarre({ libelle: 'En cours', nombre: 11 }), 'En cours : 11');
});

test('rendu : un élément de liste par barre, lien si adresse, dessin aria-hidden, nom « Libellé : N »', () => {
  const liste = avecDocument(() =>
    creerGraphiqueBarres(
      [
        { cle: 'HAUTE', libelle: 'Haute', nombre: 4, adresse: '/app/tickets?vue=tous&priorite=HAUTE' },
        { cle: 'BASSE', libelle: 'Basse', nombre: 0, adresse: '/app/tickets?vue=tous&priorite=BASSE' },
      ],
      { etiquette: 'Tickets actifs par priorité' },
    ),
  );
  assert.equal(liste.tagName, 'UL');
  assert.equal(liste.getAttribute('aria-label'), 'Tickets actifs par priorité');
  assert.equal(liste.children.length, 2);
  const [haute, basse] = liste.children;
  assert.equal(haute.tagName, 'LI');
  assert.equal(haute.dataset.barre, 'HAUTE');
  const lien = haute.children[0];
  assert.equal(lien.tagName, 'A');
  assert.equal(lien.href, '/app/tickets?vue=tous&priorite=HAUTE');
  assert.equal(texteAccessible(lien), 'Haute : 4');
  assert.equal(trouver(haute, 'graphique-barres-piste').getAttribute('aria-hidden'), 'true');
  assert.equal(trouver(haute, 'graphique-barres-remplissage').style.width, '100%');
  // Barre à zéro : piste présente, remplissage nul, valeur écrite.
  assert.ok(trouver(basse, 'graphique-barres-piste'));
  assert.equal(trouver(basse, 'graphique-barres-remplissage').style.width, '0%');
  assert.equal(texteAccessible(basse), 'Basse : 0');
});

test('rendu sans adresse : barre non cliquable (aucun lien présenté comme fonctionnel)', () => {
  const liste = avecDocument(() => creerGraphiqueBarres([{ libelle: 'Nouveau', nombre: 2 }]));
  assert.equal(liste.children[0].children[0].tagName, 'SPAN');
});
