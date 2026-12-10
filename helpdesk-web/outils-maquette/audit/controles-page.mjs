// controles-page.mjs — contrôles d'accessibilité et de responsive exécutés
// dans la page rendue (DF-38, B2 et B3).
//
// auditerPage est sérialisée puis évaluée dans l'onglet : elle doit rester
// autonome (aucune variable extérieure). Le contraste est calculé par
// noyau/contraste.js, chargé par la page elle-même (même code que /styleguide
// et que les tests). Elle rend le nombre de contrôles, la liste des KO et les
// exceptions admises, chacune avec l'élément en cause.

/**
 * @param {{ largeur: number, tactile: boolean, zoom: boolean, page: string, connecte: boolean }} contexte
 * @returns {Promise<{ controles: number, ko: object[], exceptions: object[], mesures: object }>}
 */
export async function auditerPage(contexte) {
  const { rapportContraste } = await import('/ressources/js/noyau/contraste.js');
  let controles = 0;
  const ko = [];
  const exceptions = [];
  const verifier = (condition, controle, element, detail = '') => {
    controles += 1;
    if (!condition) ko.push({ controle, element: decrire(element), detail: String(detail) });
    return condition;
  };
  const admettre = (controle, element, motif) => exceptions.push({ controle, element: decrire(element), motif });

  /* ---------- Outils ---------- */

  function decrire(e) {
    if (!e || !e.tagName) return String(e ?? '');
    let s = e.tagName.toLowerCase();
    if (e.id) s += `#${e.id}`;
    const classes = [...e.classList].slice(0, 2);
    if (classes.length) s += `.${classes.join('.')}`;
    for (const a of ['name', 'href', 'data-champ', 'data-emplacement', 'type']) {
      if (e.hasAttribute(a)) {
        s += `[${a}="${String(e.getAttribute(a)).slice(0, 40)}"]`;
        break;
      }
    }
    const t = (e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
    return t ? `${s} « ${t} »` : s;
  }

  const style = (e) => getComputedStyle(e);
  function estRendu(e) {
    if (!e.isConnected || e.getClientRects().length === 0) return false;
    for (let x = e; x && x !== document.documentElement; x = x.parentElement) {
      const s = style(x);
      if (s.visibility === 'hidden' || s.opacity === '0') return false;
      if (x.tagName === 'DIALOG' && !x.open) return false;
    }
    return true;
  }
  /** Masqué visuellement, mais lu par les lecteurs d'écran (.visuellement-masque). */
  function estMasqueVisuellement(e) {
    for (let x = e; x && x !== document.body; x = x.parentElement) {
      const r = x.getBoundingClientRect();
      const s = style(x);
      if ((r.width <= 1 && r.height <= 1) || s.clipPath === 'inset(50%)' || s.clip === 'rect(0px, 0px, 0px, 0px)') return true;
    }
    return false;
  }
  const estVisible = (e) => estRendu(e) && !estMasqueVisuellement(e);

  /** Couleur avec alpha : rgb(), rgba(), color(srgb …), transparent. */
  function couleur(texte) {
    const v = String(texte).trim();
    if (v === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    let m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(v);
    if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]) };
    m = /^color\(srgb\s+([\d.e+-]+)\s+([\d.e+-]+)\s+([\d.e+-]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/.exec(v);
    if (m) return { r: m[1] * 255, g: m[2] * 255, b: m[3] * 255, a: m[4] === undefined ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]) };
    return null;
  }
  const composer = (dessus, dessous) => ({
    r: dessus.r * dessus.a + dessous.r * (1 - dessus.a),
    g: dessus.g * dessus.a + dessous.g * (1 - dessus.a),
    b: dessus.b * dessus.a + dessous.b * (1 - dessus.a),
    a: 1,
  });
  const hex = (c) => `#${[c.r, c.g, c.b].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('')}`;

  /** Fond effectif derrière un élément : couches composées jusqu'à un fond opaque. */
  function fondEffectif(e) {
    const couches = [];
    for (let x = e; x; x = x.parentElement) {
      const s = style(x);
      if (s.backgroundImage && s.backgroundImage !== 'none' && !s.backgroundImage.startsWith('url(')) return { degrade: true, element: x };
      const c = couleur(s.backgroundColor);
      if (c && c.a > 0) {
        couches.push(c);
        if (c.a >= 1) break;
      }
    }
    let resultat = couches.length && couches.at(-1).a >= 1 ? { ...couches.pop() } : (matchMedia('(prefers-color-scheme: dark)').matches && !document.documentElement.dataset.theme ? { r: 18, g: 18, b: 18, a: 1 } : { r: 255, g: 255, b: 255, a: 1 });
    while (couches.length) resultat = composer(couches.pop(), resultat);
    return { couleur: resultat };
  }

  /* ---------- B2 : responsive ---------- */

  const racine = document.documentElement;
  const debord = racine.scrollWidth - racine.clientWidth;
  verifier(debord <= 1, 'RSP-01 aucun défilement horizontal', 'document', `dépasse de ${debord} px`);

  if (contexte.largeur < 768) {
    for (const table of document.querySelectorAll('table')) {
      if (!estVisible(table)) continue;
      const r = table.getBoundingClientRect();
      let cadre = null;
      for (let x = table.parentElement; x && x !== document.body; x = x.parentElement) {
        if (['auto', 'scroll'].includes(style(x).overflowX)) {
          cadre = x;
          break;
        }
      }
      const tient = r.right <= racine.clientWidth + 1 && r.left >= -1;
      const cadreOk = cadre && cadre.getBoundingClientRect().right <= racine.clientWidth + 1;
      verifier(tient || cadreOk, 'RSP-02 tableau : colonnes secondaires masquées ou cadre défilant', table, `bord droit ${Math.round(r.right)} px pour ${racine.clientWidth} px`);
    }
  }

  // ENF-ERG-02 : chaque ligne de la liste montre référence, titre, priorité, statut et état SLA.
  if (contexte.page === 'tickets-liste') {
    for (const ligne of document.querySelectorAll('[data-lignes] tr, table.liste tbody tr')) {
      if (!estRendu(ligne) || ligne.querySelector('[colspan]')) continue;
      const voir = (sel) => [...ligne.querySelectorAll(sel)].some((e) => estVisible(e) && e.textContent.trim() !== '');
      const manque = [['référence', '.liste-reference'], ['titre', '.liste-titre'], ['priorité', '.priorite'], ['statut', '.pastille-statut'], ['état SLA', '.pastille-sla']]
        .filter(([, sel]) => !voir(sel)).map(([nom]) => nom);
      verifier(manque.length === 0, 'ERG-02 ligne de liste : référence, titre, priorité, statut, état SLA visibles', ligne, `absent : ${manque.join(', ')}`);
    }
  }

  // ENF-RSP-04 : aucune ressource d'un autre hôte.
  const externes = [
    ...performance.getEntriesByType('resource').map((e) => e.name),
    ...[...document.querySelectorAll('link[href], script[src], img[src], source[src], iframe[src]')].map((e) => e.href || e.src),
  ].filter((u) => /^https?:/.test(u) && new URL(u).host !== location.host);
  verifier(externes.length === 0, 'RSP-04 aucune ressource externe', 'document', externes.slice(0, 3).join(' '));

  // ENF-RSP-03 : cibles tactiles d'au moins 44 × 44 px, à 360 px en mode tactile.
  if (contexte.tactile) {
    const cibles = [...document.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], [role="option"], [role="menuitem"]')]
      .filter((e) => estRendu(e) && !e.closest('[inert]'));
    const zones = new Map();
    for (const e of cibles) {
      // Zone cliquable : l'élément et ses libellés (une case et son libellé, une carte-réponse).
      const rects = [e.getBoundingClientRect(), ...[...(e.labels ?? [])].map((l) => l.getBoundingClientRect())];
      const largeur = Math.max(...rects.map((r) => r.width));
      const hauteur = Math.max(...rects.map((r) => r.height));
      zones.set(e, { largeur, hauteur });
    }
    for (const [e, { largeur, hauteur }] of zones) {
      if (estMasqueVisuellement(e) && !(e.labels?.length)) continue;
      const grand = largeur >= 43.5 && hauteur >= 43.5;
      if (!grand && e.tagName === 'A' && style(e).display === 'inline') {
        // Lien dans une phrase : admis s'il est seul sur sa ligne de texte (aucune autre cible à côté).
        const r = e.getBoundingClientRect();
        const voisine = [...zones.keys()].some((x) => {
          if (x === e || x.contains(e) || e.contains(x)) return false;
          const q = x.getBoundingClientRect();
          return q.bottom > r.top - 2 && q.top < r.bottom + 2;
        });
        if (!voisine) {
          admettre('RSP-03 cible tactile', e, `lien dans une phrase, seul sur sa ligne (${Math.round(largeur)} × ${Math.round(hauteur)} px)`);
          controles += 1;
          continue;
        }
      }
      verifier(grand, 'RSP-03 cible tactile d’au moins 44 × 44 px', e, `${Math.round(largeur)} × ${Math.round(hauteur)} px`);
    }
  }

  /* ---------- B3 : accessibilité ---------- */

  verifier(racine.lang === 'fr', 'ACC-05 langue fr déclarée', 'html', racine.lang);
  const h1 = [...document.querySelectorAll('h1')].filter(estRendu);
  verifier(h1.length === 1, 'ACC-05 un seul h1', 'document', `${h1.length} h1`);
  let precedent = 0;
  for (const t of [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(estRendu)) {
    const niveau = Number(t.tagName[1]);
    if (precedent) verifier(niveau <= precedent + 1, 'ACC-05 aucun saut de niveau de titre', t, `h${precedent} puis h${niveau}`);
    precedent = niveau;
  }
  for (const [repere, sel] of [['header', 'header, [role="banner"]'], ['main', 'main, [role="main"]'], ['footer', 'footer, [role="contentinfo"]']]) {
    verifier([...document.querySelectorAll(sel)].some(estRendu), `ACC-05 repère ${repere} présent`, 'document');
  }
  const nav = [...document.querySelectorAll('nav, [role="navigation"]')].some((n) => n.isConnected);
  if (contexte.connecte) verifier(nav, 'ACC-05 repère nav présent', 'document');
  else if (!nav) admettre('ACC-05 repère nav', 'document', 'page sans session : pas de menu du rôle (9.1), donc pas de nav');

  // Libellés des champs (ENF-ACC-01).
  for (const champ of document.querySelectorAll('input:not([type="hidden"]), select, textarea')) {
    if (!champ.isConnected || champ.closest('template')) continue;
    if (!estRendu(champ) && !(champ.labels?.length && [...champ.labels].some(estRendu))) continue;
    const libelles = [...(champ.labels ?? [])].filter((l) => l.textContent.trim() !== '');
    const nomAria = (champ.getAttribute('aria-label') ?? '').trim()
      || (champ.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
    if (verifier(libelles.length > 0 || nomAria !== '', 'ACC-01 champ avec libellé associé', champ) && libelles.length === 0) {
      admettre('ACC-01 champ sans libellé visible', champ, `nom accessible : « ${nomAria} »`);
    }
  }

  // Tableaux : en-têtes th avec scope ; légende ou titre associé.
  for (const table of document.querySelectorAll('table')) {
    if (!estRendu(table)) continue;
    const ths = [...table.querySelectorAll('th')];
    verifier(ths.length > 0, 'ACC-05 tableau avec en-têtes th', table);
    for (const th of ths) verifier(['col', 'row', 'colgroup', 'rowgroup'].includes(th.getAttribute('scope')), 'ACC-05 en-tête th avec scope', th);
    const legende = table.querySelector('caption')?.textContent.trim() || table.getAttribute('aria-label')
      || (table.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
    verifier(Boolean(legende), 'ACC-05 tableau avec légende ou titre associé', table);
  }

  // Identifiants uniques et références ARIA existantes.
  const ids = new Map();
  for (const e of document.querySelectorAll('[id]')) ids.set(e.id, (ids.get(e.id) ?? 0) + 1);
  for (const [id, n] of ids) verifier(n === 1, 'ACC-05 aucun identifiant en double', `#${id}`, `${n} fois`);
  for (const e of document.querySelectorAll('[aria-labelledby], [aria-describedby], [aria-controls], [aria-activedescendant]')) {
    for (const attribut of ['aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-activedescendant']) {
      for (const id of (e.getAttribute(attribut) ?? '').split(/\s+/).filter(Boolean)) {
        verifier(document.getElementById(id) !== null, `ACC-05 ${attribut} vers un élément existant`, e, `#${id} absent`);
      }
    }
  }

  // Noms accessibles des boutons et des liens ; textes de remplacement des images.
  function nomAccessible(e) {
    const etiquette = (e.getAttribute('aria-label') ?? '').trim();
    if (etiquette) return etiquette;
    const par = (e.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
    if (par) return par;
    const texte = [...e.childNodes].map((n) => {
      if (n.nodeType === 3) return n.textContent;
      if (n.nodeType !== 1 || n.getAttribute('aria-hidden') === 'true') return '';
      if (n.tagName === 'IMG') return n.getAttribute('alt') ?? '';
      return nomAccessible(n) || n.textContent;
    }).join(' ').replace(/\s+/g, ' ').trim();
    return texte || (e.getAttribute('title') ?? '').trim() || (e.tagName === 'INPUT' ? e.value : '');
  }
  for (const e of document.querySelectorAll('button, a[href], [role="button"], input[type="submit"], input[type="button"]')) {
    if (!estRendu(e)) continue;
    verifier(nomAccessible(e) !== '', 'ACC-05 bouton ou lien avec nom accessible', e);
  }
  for (const img of document.querySelectorAll('img')) verifier(img.hasAttribute('alt'), 'ACC-05 image avec texte de remplacement', img);
  for (const svg of document.querySelectorAll('svg')) {
    if (!estRendu(svg) || svg.closest('[aria-hidden="true"]')) continue;
    const nom = (svg.getAttribute('aria-label') ?? '').trim() || svg.querySelector(':scope > title')?.textContent.trim() || (svg.getAttribute('aria-labelledby') ? 'oui' : '');
    verifier(svg.getAttribute('aria-hidden') === 'true' || nom, 'ACC-05 image SVG décorative (aria-hidden) ou nommée', svg);
  }

  // ENF-ACC-02 : pastilles de priorité, de statut et d'état SLA écrites en toutes lettres.
  for (const p of document.querySelectorAll('.priorite, .pastille, .marque-escalade')) {
    if (!estRendu(p)) continue;
    const texte = [p, ...p.querySelectorAll('span')].some((s) => estVisible(s) && [...s.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() !== ''));
    verifier(texte, 'ACC-02 pastille avec son libellé en texte visible', p);
  }

  // ENF-ACC-04 / WCAG 1.4.3 : contraste du texte visible.
  const vus = new Set();
  const marcheur = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = marcheur.nextNode(); n; n = marcheur.nextNode()) {
    if (n.textContent.trim() === '') continue;
    const e = n.parentElement;
    if (!e || vus.has(e) || e.closest('script, style, template, [aria-hidden="true"] svg, option')) continue;
    vus.add(e);
    if (!estVisible(e) || e.closest(':disabled, [inert]')) continue;
    const s = style(e);
    const texteCouleur = couleur(s.color);
    if (!texteCouleur) continue;
    const fond = fondEffectif(e);
    if (fond.degrade) {
      admettre('ACC-04 contraste', e, `fond en dégradé (${decrire(fond.element)}), non mesuré`);
      continue;
    }
    let opacite = 1;
    for (let x = e; x; x = x.parentElement) opacite *= Number(style(x).opacity);
    const premier = composer({ ...texteCouleur, a: texteCouleur.a * opacite }, fond.couleur);
    const rapport = rapportContraste(hex(premier), hex(fond.couleur));
    const taille = parseFloat(s.fontSize);
    const gras = Number(s.fontWeight) >= 700;
    const grand = taille >= 24 || (gras && taille >= 18.66);
    const seuil = grand ? 3 : 4.5;
    verifier(rapport >= seuil - 0.005, `ACC-04 contraste du texte ≥ ${seuil} (1.4.3)`, e, `${rapport.toFixed(2)} : ${hex(premier)} sur ${hex(fond.couleur)}`);
  }

  // Messages après redirection : role status (confirmation), alert (erreur).
  for (const m of document.querySelectorAll('.zone-messages > *')) {
    const type = [...m.classList].find((c) => c.startsWith('message-'))?.slice(8);
    if (!type) continue;
    const attendu = type === 'erreur' ? 'alert' : 'status';
    verifier(m.getAttribute('role') === attendu, `ACC message « ${type} » annoncé par role=${attendu}`, m, m.getAttribute('role'));
  }

  // ENF-ACC-03 / WCAG 2.4.7 et 1.4.11 : indicateur de focus visible et contrasté.
  const focalisables = [...document.querySelectorAll('a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')]
    .filter((e) => estRendu(e) && !e.closest('[inert], [hidden]'));
  const instantane = (x) => {
    const s = style(x);
    return { outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, ombre: s.boxShadow, style: s.outlineStyle, largeur: parseFloat(s.outlineWidth), couleur: s.outlineColor };
  };
  const actif = document.activeElement;
  for (const e of focalisables) {
    const chaine = [e, e.parentElement, e.parentElement?.parentElement].filter(Boolean);
    document.activeElement?.blur?.();
    const avant = chaine.map(instantane);
    e.focus({ preventScroll: true });
    if (document.activeElement !== e) continue;
    const apres = chaine.map(instantane);
    let indicateur = null;
    for (let i = 0; i < chaine.length && !indicateur; i += 1) {
      if (apres[i].style !== 'none' && apres[i].largeur > 0 && apres[i].outline !== avant[i].outline) indicateur = { element: chaine[i], couleur: apres[i].couleur };
      else if (apres[i].ombre !== avant[i].ombre && apres[i].ombre !== 'none') indicateur = { element: chaine[i], couleur: (/(rgba?\([^)]*\)|color\([^)]*\))/.exec(apres[i].ombre) ?? [])[1] };
    }
    if (!verifier(indicateur !== null, 'ACC-03 focus visible (2.4.7)', e)) continue;
    const c = couleur(indicateur.couleur ?? '');
    const fond = fondEffectif(indicateur.element.parentElement ?? indicateur.element);
    if (c && !fond.degrade) {
      const rapport = rapportContraste(hex(composer(c, fond.couleur)), hex(fond.couleur));
      verifier(rapport >= 3 - 0.005, 'ACC-03 indicateur de focus contrasté ≥ 3 (1.4.11)', e, `${rapport.toFixed(2)}`);
    }
  }
  document.activeElement?.blur?.();
  if (actif && actif !== document.body) actif.focus?.({ preventScroll: true });

  // WCAG 1.4.4 : à 200 %, aucun texte coupé (hors cadres défilants).
  if (contexte.zoom) {
    for (const e of document.body.querySelectorAll('*')) {
      if (!estVisible(e) || !e.textContent.trim()) continue;
      const s = style(e);
      const coupeX = ['hidden', 'clip'].includes(s.overflowX) && e.scrollWidth > e.clientWidth + 1;
      const coupeY = ['hidden', 'clip'].includes(s.overflowY) && e.scrollHeight > e.clientHeight + 1;
      if (!coupeX && !coupeY) continue;
      if (s.textOverflow === 'ellipsis' && e.title) {
        admettre('1.4.4 texte coupé', e, 'points de suspension, texte complet dans title');
        continue;
      }
      verifier(false, 'ZOOM-200 aucun texte coupé (1.4.4)', e, coupeX ? 'coupé en largeur' : 'coupé en hauteur');
    }
  }

  return { controles, ko, exceptions };
}
