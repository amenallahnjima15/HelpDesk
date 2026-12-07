// app.js — point d'entrée JavaScript de la maquette.
// Il démarrera le contrôleur de chaque page, choisi d'après
// l'attribut data-page du <body> (ex. data-page="styleguide").

/** Contrôleurs de page, ajoutés aux étapes suivantes : { nomDePage: fonction }. */
const controleurs = {};

const page = document.body.dataset.page ?? '';

// Contrôle du socle : prouve que les modules ES sont chargés.
const etatJs = document.querySelector('[data-etat-js]');
if (etatJs) {
  etatJs.textContent = 'chargé (modules ES)';
}

controleurs[page]?.();
