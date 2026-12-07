// app.js — point d'entrée JavaScript de HelpDesk SLA.
// Il démarre le contrôleur de chaque page, choisi d'après l'attribut
// data-page du <body> (ex. data-page="styleguide").
//
// Les contrôleurs sont chargés à la demande (import dynamique) : app.js ne
// dépend statiquement d'aucun fichier, en particulier d'aucun fichier de
// ressources/js/maquette, qui disparaîtra au passage aux JSP.

/** Table des contrôleurs : nom de page -> module exportant demarrer(). */
const CONTROLEURS = {
  styleguide: './maquette/styleguide.js',
};

const page = document.body.dataset.page ?? '';
const cheminControleur = CONTROLEURS[page];

if (cheminControleur) {
  import(cheminControleur)
    .then((controleur) => controleur.demarrer())
    .catch((erreur) => {
      console.error(`Contrôleur de la page « ${page} » non démarré :`, erreur);
    });
}
