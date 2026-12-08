// erreur.js — contrôleur de la page d'erreur (PG-14).
// La variante affichée est choisie par le conteneur (body[data-code-http]) ;
// ce contrôleur reprend seulement son titre dans celui de l'onglet.

export function demarrer() {
  const code = document.body.dataset.codeHttp ?? '404';
  const titre = document.querySelector(`[data-variante-erreur="${code}"] h1`);
  if (titre) document.title = `${titre.textContent} — HelpDesk SLA`;
}
