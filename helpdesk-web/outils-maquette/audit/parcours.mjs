// parcours.mjs — parcours scénarisés de l'audit (DF-38, B4, B5, B7) :
// lien d'évitement, ordre de tabulation, dialogues, tiroir, formulaire au
// clavier, préférences du système, pages d'erreur, messages après redirection.
// Chaque fonction reçoit l'onglet et `verifier(condition, controle, element, detail)`.


/** Description courte de l'élément actif. */
export const ACTIF = `(() => { const e = document.activeElement; if (!e || e === document.body) return 'body';
  let s = e.tagName.toLowerCase(); if (e.id) s += '#' + e.id;
  const t = (e.getAttribute('aria-label') || e.textContent || e.name || '').replace(/\\s+/g, ' ').trim().slice(0, 40);
  return t ? s + ' « ' + t + ' »' : s; })()`;

/**
 * Page démarrée : app.js installe le panneau de démonstration après le
 * demarrer() du contrôleur de page, premier chargement des données compris.
 * La page technique /deconnexion n'en a pas : elle n'est jamais prête, elle
 * renvoie vers /connexion, que l'attente rejoint.
 */
export const PAGE_DEMARREE = "document.readyState === 'complete' && document.body.classList.contains('avec-panneau-demo')";

/**
 * Contenu chargé : plus aucun aria-busy="true", visible ou non (le conteneur
 * d'une page reste caché tant qu'il charge), sauf état final qui le laisse :
 * indisponibilité affichée ou fonction complémentaire masquée (DF-41).
 */
export const PAGE_CHARGEE = "!document.querySelector('[aria-busy=true]') || Boolean(document.querySelector('[data-indisponible]:not([hidden]), [data-masquee]:not([hidden])'))";

/**
 * Attend que la page soit prête : garde passée, page démarrée, contenu chargé,
 * aucune redirection demandée par la page en cours (sinon, même attente sur la
 * nouvelle page), rendu terminé.
 */
export async function prete(onglet) {
  for (let tour = 0; tour < 4; tour += 1) {
    await onglet.attendre('document.body.dataset.garde === "autorise" || ["erreur", "connexion", "deconnexion"].includes(document.body.dataset.page)', 15000);
    await onglet.attendre(`(${PAGE_DEMARREE}) && (${PAGE_CHARGEE})`, 15000);
    if (!onglet.navigationDemandee) break;
    await onglet.finNavigation();
  }
  await onglet.rendu();
}

/** Tabule jusqu'à un élément qui vérifie `condition` (expression sur `e`), au plus `max` fois. */
export async function tabJusqua(onglet, condition, max = 60) {
  for (let i = 0; i < max; i += 1) {
    await onglet.tab();
    if (await onglet.evaluer(`((e) => Boolean(e) && (${condition}))(document.activeElement)`)) return true;
  }
  return false;
}

/** B4 : lien d'évitement premier focalisable, Entrée -> contenu principal. */
export async function lienEvitement(onglet, verifier) {
  await onglet.evaluer('document.activeElement?.blur(); window.scrollTo(0, 0)');
  await onglet.tab();
  const premier = await onglet.evaluer(`(() => { const e = document.activeElement; const r = e.getBoundingClientRect();
    return { evitement: e.classList.contains('lien-evitement'), texte: e.textContent.trim(), href: e.getAttribute('href'), visible: r.top >= 0 && r.bottom <= innerHeight && r.width > 1 }; })()`);
  verifier(premier.evitement && premier.texte === 'Aller au contenu' && premier.href === '#contenu', 'B4 lien d’évitement premier focalisable', await onglet.evaluer(ACTIF));
  verifier(premier.visible, 'B4 lien d’évitement visible au focus', 'a.lien-evitement');
  await onglet.entree();
  await onglet.attendre("document.activeElement?.id === 'contenu' || Boolean(document.getElementById('contenu')?.contains(document.activeElement))", 3000);
  verifier(await onglet.evaluer("document.activeElement?.id === 'contenu' || document.getElementById('contenu')?.contains(document.activeElement)"), 'B4 Entrée sur le lien d’évitement -> contenu principal', await onglet.evaluer(ACTIF));
}

/**
 * B4 : ordre de tabulation. Aucun tabindex positif ; pas de piège (le focus
 * finit par quitter la page) ; ordre visuel : on ne remonte pas vers la
 * gauche (retour en arrière dans le sens de lecture).
 */
export async function ordreTabulation(onglet, verifier) {
  const positifs = await onglet.evaluer('[...document.querySelectorAll("[tabindex]")].filter((e) => Number(e.getAttribute("tabindex")) > 0).length');
  verifier(positifs === 0, 'B4 aucun tabindex positif', 'document', `${positifs}`);
  const total = await onglet.evaluer('document.querySelectorAll("a[href], button, input, select, textarea, summary, [tabindex]").length');
  // Départ explicite du premier focalisable (le lien d'évitement) : blur() ne
  // remet pas le point de départ de Chrome en haut si la page a placé le focus.
  await onglet.evaluer("window.scrollTo(0, 0); document.querySelector('a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]:not([tabindex=\"-1\"])').focus()");
  const parcours = [];
  let piege = null;
  let repetitions = 0;
  for (let i = 0; i < total + 20; i += 1) {
    if (i > 0) await onglet.tab();
    const etat = await onglet.evaluer(`(() => { const e = document.activeElement; if (!e || e === document.body) return null;
      const r = e.getBoundingClientRect(); return { cle: ${ACTIF} + ' @' + Math.round(r.left + scrollX) + ',' + Math.round(r.top + scrollY), x: r.left + scrollX, y: r.top + scrollY, h: r.height, entete: Boolean(e.closest('header')), dialogue: Boolean(e.closest('dialog[open], [data-tiroir][data-ouvert]')) }; })()`);
    if (etat === null) break;
    // Même élément plusieurs fois de suite : un champ date fait parcourir ses
    // segments (jour, mois, année) par Tab ; au-delà de 5, c'est un piège.
    if (parcours.length && parcours.at(-1).cle === etat.cle) {
      repetitions += 1;
      if (repetitions > 5) {
        piege = etat.cle;
        break;
      }
      continue;
    }
    repetitions = 0;
    if (parcours.length > 2 && parcours[0].cle === etat.cle) break; // retour au début : la page est parcourue
    parcours.push(etat);
  }
  verifier(piege === null && parcours.length < total + 10, 'B4 tabulation sans piège', piege ?? `${parcours.length} arrêts`);
  verifier(parcours.length > 3, 'B4 tabulation : la page entière est parcourue', `${parcours.length} arrêts`);
  for (let i = 1; i < parcours.length; i += 1) {
    const a = parcours[i - 1];
    const b = parcours[i];
    // Ordre visuel : remonter n'est admis que vers une colonne située à droite
    // (lecture en colonnes du contenu) ; dans l'en-tête, qui se lit par
    // rangées, toute remontée est un écart (DF-43).
    const remonte = b.y + b.h < a.y - 8;
    const recule = b.x < a.x - 24;
    verifier(!(remonte && (recule || (a.entete && b.entete))), 'B4 tabulation dans l’ordre visuel', b.cle, `après ${a.cle}`);
  }
  return parcours.length;
}

/** B4 : un dialogue ouvert garde le focus, se ferme par Échap et rend le focus. */
export async function dialogue(onglet, verifier, { nom, ouvrir, declencheur }) {
  await ouvrir();
  await onglet.attendre("Boolean(document.querySelector('dialog[open]')?.contains(document.activeElement))", 3000);
  const ouvert = await onglet.evaluer("Boolean(document.querySelector('dialog[open]'))");
  verifier(ouvert, `B4 ${nom} : ouverture au clavier`, declencheur);
  if (!ouvert) return;
  verifier(await onglet.evaluer("document.querySelector('dialog[open]').contains(document.activeElement)"), `B4 ${nom} : focus dans le dialogue`, await onglet.evaluer(ACTIF));
  let dedans = true;
  for (let i = 0; i < 12; i += 1) {
    await onglet.tab(i % 4 === 3);
    if (!(await onglet.evaluer("document.querySelector('dialog[open]')?.contains(document.activeElement)"))) dedans = false;
  }
  verifier(dedans, `B4 ${nom} : Tab et Maj+Tab restent dans le dialogue`, await onglet.evaluer(ACTIF));
  await onglet.echap();
  await onglet.attendre("!document.querySelector('dialog[open]')", 3000);
  verifier(!(await onglet.evaluer("Boolean(document.querySelector('dialog[open]'))")), `B4 ${nom} : Échap ferme`, declencheur);
  const rendu = await onglet.evaluer(ACTIF);
  verifier(rendu === declencheur, `B4 ${nom} : focus rendu au déclencheur`, rendu, `attendu ${declencheur}`);
}

/** B4 : tiroir du menu sous 768 px, au clavier, aria-expanded à jour. */
export async function tiroir(onglet, verifier) {
  await onglet.evaluer("document.querySelector('[data-ouvre-tiroir]').focus()");
  await onglet.entree();
  await onglet.attendre("document.querySelector('[data-ouvre-tiroir]').getAttribute('aria-expanded') === 'true' && document.querySelector('[data-tiroir]').contains(document.activeElement)", 3000);
  verifier(await onglet.evaluer("document.querySelector('[data-ouvre-tiroir]').getAttribute('aria-expanded') === 'true'"), 'B4 tiroir : Entrée ouvre, aria-expanded="true"', 'button[data-ouvre-tiroir]');
  verifier(await onglet.evaluer("document.querySelector('[data-tiroir]').contains(document.activeElement)"), 'B4 tiroir : focus dans le tiroir', await onglet.evaluer(ACTIF));
  let dedans = true;
  for (let i = 0; i < 25; i += 1) {
    await onglet.tab(i % 5 === 4);
    if (!(await onglet.evaluer("document.querySelector('[data-tiroir]').contains(document.activeElement)"))) dedans = false;
  }
  verifier(dedans, 'B4 tiroir : le focus reste dans le tiroir ouvert', await onglet.evaluer(ACTIF));
  await onglet.echap();
  await onglet.attendre("document.querySelector('[data-ouvre-tiroir]').getAttribute('aria-expanded') === 'false' && document.activeElement?.hasAttribute('data-ouvre-tiroir')", 3000);
  verifier(await onglet.evaluer("document.querySelector('[data-ouvre-tiroir]').getAttribute('aria-expanded') === 'false'"), 'B4 tiroir : Échap ferme, aria-expanded="false"', 'button[data-ouvre-tiroir]');
  verifier(await onglet.evaluer("document.activeElement?.hasAttribute('data-ouvre-tiroir')"), 'B4 tiroir : focus rendu au bouton « Menu »', await onglet.evaluer(ACTIF));
}

/** B4 : nouveau ticket rempli et envoyé au clavier seul ; un refus place le focus sur le résumé ou le premier champ fautif. */
export async function nouveauTicketAuClavier(onglet, verifier) {
  await onglet.evaluer('document.activeElement?.blur(); window.scrollTo(0, 0)');
  const versEnvoi = await tabJusqua(onglet, "e.matches('[data-enregistrer]')");
  verifier(versEnvoi, 'B4 nouveau ticket : bouton « Enregistrer » atteint au clavier', 'button[data-enregistrer]');
  await onglet.entree();
  await onglet.attendre("((e) => Boolean(e && (e.matches('[data-resume-erreurs], [role=alert]') || e.getAttribute('aria-invalid') === 'true')))(document.activeElement)", 5000);
  const focus = await onglet.evaluer(`(() => { const e = document.activeElement; return Boolean(e && (e.matches('[data-resume-erreurs], [role=alert]') || e.getAttribute('aria-invalid') === 'true')); })()`);
  verifier(focus, 'B4 nouveau ticket : refus -> focus sur le résumé ou le premier champ fautif', await onglet.evaluer(ACTIF));

  await onglet.evaluer('document.activeElement?.blur(); window.scrollTo(0, 0)');
  verifier(await tabJusqua(onglet, "e.name === 'titre'"), 'B4 nouveau ticket : titre atteint', 'input[name=titre]');
  await onglet.ecrire('Écran qui clignote au démarrage');
  verifier(await tabJusqua(onglet, "e.name === 'description'", 6), 'B4 nouveau ticket : description atteinte', 'textarea[name=description]');
  await onglet.ecrire('L’écran du poste clignote pendant une minute à chaque démarrage.');
  verifier(await tabJusqua(onglet, "e.name === 'categorieId'", 6), 'B4 nouveau ticket : catégorie atteinte', 'select[name=categorieId]');
  await onglet.touche('ArrowDown', { code: 'ArrowDown', vk: 40 });
  await onglet.touche('ArrowDown', { code: 'ArrowDown', vk: 40 });
  await onglet.attendre("document.querySelector('form[data-formulaire-declaration]').categorieId.value !== ''", 3000);
  for (const question of ['impact', 'urgence']) {
    verifier(await tabJusqua(onglet, `e.name === '${question}'`, 8), `B4 nouveau ticket : question ${question} atteinte`, `input[name=${question}]`);
    await onglet.touche(' ', { code: 'Space', vk: 32, text: ' ' });
    await onglet.touche('ArrowDown', { code: 'ArrowDown', vk: 40 });
    await onglet.attendre(`Boolean(document.querySelector('form[data-formulaire-declaration] [name=${question}]:checked'))`, 3000);
  }
  const rempli = await onglet.evaluer(`(() => { const f = document.querySelector('form[data-formulaire-declaration]'); return Boolean(f.titre.value && f.description.value && f.categorieId.value && f.querySelector('[name=impact]:checked') && f.querySelector('[name=urgence]:checked')); })()`);
  verifier(rempli, 'B4 nouveau ticket : tous les champs remplis au clavier', 'form');
  verifier(await tabJusqua(onglet, "e.matches('[data-enregistrer]')", 12), 'B4 nouveau ticket : retour au bouton « Enregistrer »', 'button[data-enregistrer]');
  await onglet.entree();
  const envoye = await onglet.attendre("location.pathname === '/app/tickets/detail'", 8000);
  verifier(envoye, 'B4 nouveau ticket : envoyé au clavier, fiche affichée', await onglet.evaluer('location.pathname'));
  if (envoye) {
    await prete(onglet);
    verifier(await onglet.evaluer("Boolean(document.querySelector('.zone-messages [role=status]'))"), 'ACC message de confirmation annoncé par role=status après redirection', '.zone-messages');
  }
}

/** Messages après redirection : role=status pour une confirmation, role=alert pour une erreur. */
export async function messagesAnnonces(onglet, verifier) {
  for (const [type, role] of [['confirmation', 'status'], ['erreur', 'alert'], ['information', 'status']]) {
    await onglet.evaluer(`import('/ressources/js/maquette/session.js').then((m) => m.session.deposerMessage('${type}', 'Message de contrôle de l’audit.'))`);
    await onglet.recharger();
    await prete(onglet);
    const r = await onglet.evaluer(`(() => { const m = [...document.querySelectorAll('.zone-messages > *')].find((x) => x.textContent.includes('Message de contrôle')); return m ? m.getAttribute('role') : null; })()`);
    verifier(r === role, `ACC message « ${type} » après redirection annoncé par role=${role}`, '.zone-messages', String(r));
  }
}
