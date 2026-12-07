// styleguide.js — contrôleur de la page /styleguide (propre à la maquette).
// Chargé à la demande par app.js. Lit les jetons dans les styles calculés,
// calcule les contrastes, bascule le thème et mesure les chiffres tabulaires.

import { lireCouleur, versHex, rapportContraste, atteintAA } from '../noyau/contraste.js';

/** Paires texte/fond contrôlées (cf. contraste.test.mjs, qui contrôle les mêmes). */
const TEMPS = ['delais', 'risque', 'depasse', 'suspendu'];
const PAIRES = [
  ['--encre', '--surface'],
  ['--encre', '--givre'],
  ['--ardoise', '--surface'],
  ['--ardoise', '--givre'],
  ['--encre-inverse', '--encre'],
  ...TEMPS.flatMap((t) => [
    [`--temps-${t}`, '--surface'],
    [`--temps-${t}`, '--givre'],
    [`--temps-${t}`, `--temps-${t}-fond`],
  ]),
];

const POLICE_TEXTE = 'Atkinson Hyperlegible Next';
const POLICE_MONO = 'Atkinson Hyperlegible Mono';

const racine = document.documentElement;
const mediaSombre = window.matchMedia('(prefers-color-scheme: dark)');

/* ---------- Lecture des jetons ---------- */

let sonde;

/** Renvoie la couleur calculée d'un jeton (ex. « rgb(23, 32, 51) »). */
function couleurCalculee(jeton) {
  if (!sonde) {
    sonde = document.createElement('span');
    sonde.hidden = true;
    document.body.append(sonde);
  }
  sonde.style.color = `var(${jeton})`;
  return getComputedStyle(sonde).color;
}

function majEchantillons() {
  for (const echantillon of document.querySelectorAll('[data-jeton]')) {
    const jeton = echantillon.dataset.jeton;
    const pastille = echantillon.querySelector('.sg-echantillon-couleur');
    const valeur = echantillon.querySelector('[data-valeur]');
    if (pastille) pastille.style.backgroundColor = `var(${jeton})`;
    if (valeur) {
      const calculee = couleurCalculee(jeton);
      valeur.textContent = lireCouleur(calculee) ? versHex(calculee) : calculee;
    }
  }
}

/* ---------- Contrastes ---------- */

const formatRapport = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function cellule(texte, classe) {
  const td = document.createElement('td');
  if (classe) td.className = classe;
  td.textContent = texte;
  return td;
}

function majContrastes() {
  const corps = document.querySelector('[data-contrastes]');
  if (!corps) return;

  const lignes = [];
  let reussites = 0;
  for (const [texte, fond] of PAIRES) {
    const rapport = rapportContraste(couleurCalculee(texte), couleurCalculee(fond));
    const aa = atteintAA(rapport);
    if (aa) reussites += 1;

    const tr = document.createElement('tr');

    const tdTexte = document.createElement('td');
    const apercu = document.createElement('span');
    apercu.className = 'sg-apercu';
    apercu.setAttribute('aria-hidden', 'true');
    apercu.textContent = 'Aa';
    apercu.style.color = `var(${texte})`;
    apercu.style.backgroundColor = `var(${fond})`;
    const nom = document.createElement('code');
    nom.textContent = texte;
    tdTexte.append(apercu, nom);

    const tdFond = document.createElement('td');
    const nomFond = document.createElement('code');
    nomFond.textContent = fond;
    tdFond.append(nomFond);

    // Arrondi au dixième inférieur : un rapport de 4,47 ne doit pas s'afficher « 4,5 ».
    const affiche = Math.floor(rapport * 10) / 10;
    tr.append(tdTexte, tdFond, cellule(formatRapport.format(affiche), 'sg-tableau-nombre'), cellule(aa ? 'AA' : 'Insuffisant'));
    lignes.push(tr);
  }
  corps.replaceChildren(...lignes);

  const resume = document.querySelector('[data-resume-contrastes]');
  if (resume) {
    const theme = themeEffectif() === 'sombre' ? 'thème sombre' : 'thème clair';
    resume.textContent = `${reussites} paires sur ${PAIRES.length} atteignent AA dans le ${theme}.`;
  }
}

/* ---------- Thème ---------- */

/** Thème réellement affiché : attribut data-theme, sinon préférence du système. */
function themeEffectif() {
  const impose = racine.dataset.theme;
  if (impose === 'sombre' || impose === 'clair') return impose;
  return mediaSombre.matches ? 'sombre' : 'clair';
}

function majBascule(bouton) {
  const sombre = themeEffectif() === 'sombre';
  bouton.setAttribute('aria-pressed', String(sombre));
  bouton.textContent = sombre ? 'Thème clair' : 'Thème sombre';
}

function majTout(bouton) {
  if (bouton) majBascule(bouton);
  majEchantillons();
  majContrastes();
}

function brancherBascule() {
  const bouton = document.querySelector('[data-bascule-theme]');
  if (bouton) {
    bouton.addEventListener('click', () => {
      // Pas de mémorisation à cette étape (prévue à l'étape 15).
      racine.dataset.theme = themeEffectif() === 'sombre' ? 'clair' : 'sombre';
      majTout(bouton);
    });
  }
  mediaSombre.addEventListener('change', () => majTout(bouton));
  majTout(bouton);
}

/* ---------- Chiffres tabulaires ---------- */

function policeChargee(famille) {
  for (const face of document.fonts) {
    if (face.family.replace(/["']/g, '') === famille && face.status === 'loaded') return true;
  }
  return false;
}

/** Largeur en pixels d'un texte rendu dans la police donnée. */
function mesurer(texte, famille, variante) {
  const span = document.createElement('span');
  span.textContent = texte;
  Object.assign(span.style, {
    position: 'absolute',
    visibility: 'hidden',
    whiteSpace: 'nowrap',
    fontFamily: `"${famille}"`,
    fontSize: '32px',
    fontWeight: '400',
    fontVariantNumeric: variante,
  });
  document.body.append(span);
  const largeur = span.getBoundingClientRect().width;
  span.remove();
  return largeur;
}

async function mesurerChiffres() {
  const etat = document.querySelector('[data-etat-chiffres]');
  const mesures = document.querySelector('[data-mesures-chiffres]');
  if (!etat) return;

  await document.fonts.ready;
  await Promise.allSettled([
    document.fonts.load(`400 32px "${POLICE_TEXTE}"`, '0123456789'),
    document.fonts.load(`400 32px "${POLICE_MONO}"`, '0123456789'),
  ]);

  if (!policeChargee(POLICE_TEXTE)) {
    etat.textContent = `Mesure impossible : la police ${POLICE_TEXTE} n'est pas chargée.`;
    return;
  }

  const uns = mesurer('111111', POLICE_TEXTE, 'tabular-nums');
  const zeros = mesurer('000000', POLICE_TEXTE, 'tabular-nums');
  const unsProportionnels = mesurer('111111', POLICE_TEXTE, 'proportional-nums');
  const egales = Math.abs(uns - zeros) < 0.01;

  etat.textContent = egales
    ? 'Chiffres tabulaires disponibles'
    : 'Chiffres tabulaires indisponibles : la variante Mono servira aux décomptes';

  if (mesures) {
    const px = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    mesures.textContent =
      `Mesure à 32 px, ${POLICE_TEXTE}, tabular-nums : « 111111 » = ${px.format(uns)} px, ` +
      `« 000000 » = ${px.format(zeros)} px. Sans tabular-nums, « 111111 » = ${px.format(unsProportionnels)} px.`;
  }
}

/* ---------- Décompte d'exemple ---------- */

function demarrerDecompte() {
  const cibles = document.querySelectorAll('[data-decompte]');
  if (cibles.length === 0) return;
  let reste = 3 * 3600 + 20 * 60;
  const deux = (n) => String(n).padStart(2, '0');
  const afficher = () => {
    const h = Math.floor(reste / 3600);
    const min = Math.floor((reste % 3600) / 60);
    const s = reste % 60;
    const texte = `${h} h ${deux(min)} min ${deux(s)} s restantes`;
    cibles.forEach((cible) => {
      cible.textContent = texte;
    });
  };
  afficher();
  setInterval(() => {
    reste = reste > 0 ? reste - 1 : 3 * 3600 + 20 * 60;
    afficher();
  }, 1000);
}

/* ---------- Démarrage ---------- */

export function demarrer() {
  brancherBascule();
  demarrerDecompte();
  mesurerChiffres().catch((erreur) => {
    const etat = document.querySelector('[data-etat-chiffres]');
    if (etat) etat.textContent = `Mesure impossible : ${erreur.message}`;
  });
}
