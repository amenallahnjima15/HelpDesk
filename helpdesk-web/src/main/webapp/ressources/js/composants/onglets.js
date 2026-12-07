// onglets.js — modèle ARIA des onglets (activation automatique).
// <div role="tablist" aria-label="…">
//   <button role="tab" id="t1" aria-controls="p1" aria-selected="true">Échanges <span class="onglet-compteur">4</span></button>
// </div>
// <div role="tabpanel" id="p1" aria-labelledby="t1" tabindex="0">…</div>
// Flèches gauche et droite (en boucle), Origine et Fin. Un seul onglet est
// dans l'ordre de tabulation (tabindex mobile). Aucun accès au DOM à l'import.

function selectionner(onglets, cible, { focus = true } = {}) {
  for (const onglet of onglets) {
    const actif = onglet === cible;
    onglet.setAttribute('aria-selected', String(actif));
    onglet.tabIndex = actif ? 0 : -1;
    const panneau = document.getElementById(onglet.getAttribute('aria-controls'));
    if (panneau) panneau.hidden = !actif;
  }
  if (focus) cible.focus();
}

/** Branche un groupe d'onglets à partir de son élément role="tablist". */
export function initialiserOnglets(liste) {
  const onglets = [...liste.querySelectorAll('[role="tab"]')];
  if (onglets.length === 0) return;
  const initial = onglets.find((o) => o.getAttribute('aria-selected') === 'true') ?? onglets[0];
  selectionner(onglets, initial, { focus: false });

  for (const onglet of onglets) {
    onglet.addEventListener('click', () => selectionner(onglets, onglet));
    onglet.addEventListener('keydown', (evenement) => {
      const i = onglets.indexOf(onglet);
      const cibles = {
        ArrowRight: onglets[(i + 1) % onglets.length],
        ArrowLeft: onglets[(i - 1 + onglets.length) % onglets.length],
        Home: onglets[0],
        End: onglets[onglets.length - 1],
      };
      const cible = cibles[evenement.key];
      if (!cible) return;
      evenement.preventDefault();
      selectionner(onglets, cible);
    });
  }
}
