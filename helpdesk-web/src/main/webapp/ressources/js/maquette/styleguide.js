// styleguide.js — contrôleur de la page /styleguide (propre à la maquette).
// Chargé à la demande par app.js. Lit les jetons dans les styles calculés,
// calcule les contrastes, bascule le thème et mesure les chiffres tabulaires.

import { lireCouleur, versHex, rapportContraste, atteintAA } from '../noyau/contraste.js';
import { creerIcone } from '../composants/icone.js';
import { initialiserBascules, definirEnCours, estInactif } from '../composants/bouton.js';
import { initialiserCompteurs, initialiserAffichageMotDePasse } from '../composants/champ.js';
import { creerJauge, initialiserJauges } from '../composants/jauge.js';
import {
  creerPastilleSla,
  creerPastilleStatut,
  creerPriorite,
  creerEtiquette,
  creerMarqueEscalade,
  creerAvatar,
  creerTempsSla,
  niveauPriorite,
} from '../composants/pastille.js';
import { creerGraphiqueCourbe } from '../composants/graphique-courbe.js';
import { creerGraphiqueAnneau } from '../composants/graphique-anneau.js';
import { EtatSla, StatutTicket, Priorite, TypeTicket } from '../domaine/enumerations.js';
import { initialiserTri, afficherTri, creerLigneVide, creerLignesSquelette, CROISSANT } from '../composants/tableau.js';
import { creerPagination } from '../composants/pagination.js';
import { initialiserOnglets } from '../composants/onglets.js';
import { initialiserMenu } from '../composants/menu.js';
import { initialiserDialogues } from '../composants/dialogue.js';
import { notifier } from '../composants/notification.js';
import { creerGraphiqueBarres } from '../composants/graphique-barres.js';

/** Paires texte/fond contrôlées (cf. contraste.test.mjs, qui contrôle les mêmes). */
const TEMPS = ['delais', 'risque', 'depasse', 'suspendu'];
const PAIRES = [
  ['--encre', '--surface'],
  ['--encre', '--givre'],
  ['--ardoise', '--surface'],
  ['--ardoise', '--givre'],
  ['--encre-inverse', '--encre'],
  // Refonte R1 : surfaces relevées et barre latérale (nuit).
  ['--encre', '--surface-relevee'],
  ['--ardoise', '--surface-relevee'],
  ['--ardoise', '--surface-survol'],
  ['--nuit-texte', '--nuit'],
  ['--nuit-actif', '--nuit-survol'],
  ...TEMPS.flatMap((t) => [
    [`--temps-${t}`, '--surface'],
    [`--temps-${t}`, '--givre'],
    [`--temps-${t}`, `--temps-${t}-fond`],
  ]),
  // Refonte R7 (DF-55) : bleu de l'interaction, entrée active, couleurs de sens.
  ['--principal', '--surface'],
  ['--principal', '--principal-fond'],
  ['--sur-principal', '--principal'],
  ['--nuit-actif', '--nuit-selection'],
  ['--violet', '--surface'],
  ['--bleu', '--surface'],
  ['--gris', '--surface'],
];

/** Police du texte (DF-56, refonte R7). */
const POLICE_TEXTE = 'Plus Jakarta Sans';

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

/** Cellule de tableau : contenu texte (inséré comme nœud texte) ou nœud. */
function cellule(contenu, classe) {
  const td = document.createElement('td');
  if (classe) td.className = classe;
  td.append(contenu);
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

/** Interrupteur WAI-ARIA (role="switch") : libellé fixe « Thème sombre », état dans aria-checked. */
function majBascule(bouton) {
  bouton.setAttribute('aria-checked', String(themeEffectif() === 'sombre'));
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
  await document.fonts.load(`400 32px "${POLICE_TEXTE}"`, '0123456789').catch(() => []);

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
    : 'Chiffres tabulaires indisponibles : les décomptes changeront de largeur';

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

/* ---------- Icônes ---------- */

/** Liste des symboles de ressources/icones/sprite.svg (cf. icones.test.mjs). */
export const ICONES = [
  'cercle-plein', 'pause', 'coche', 'croix', 'barre-oblique', 'horloge', 'alerte', 'exclamation',
  'tiret', 'recherche', 'plus', 'chevron-bas', 'chevron-droite', 'chevron-gauche', 'tri', 'tri-haut',
  'tri-bas', 'fermer', 'menu', 'utilisateur', 'filtre', 'information', 'fleche-montante', 'plus-d-actions',
  'lune', 'soleil', 'sortie', 'barre-laterale',
  // Refonte R7 : maquette de référence.
  'cloche', 'enveloppe', 'cadenas', 'oeil', 'oeil-barre', 'envoyer', 'calendrier', 'equipe',
  'casque', 'bouclier', 'fleche-droite',
];

/* ---------- Pastilles ---------- */

/** Rangées de pastilles construites depuis les énumérations du domaine (DF-13). */
function construireGaleriePastilles() {
  const rangees = {
    sla: () => Object.keys(EtatSla).map(creerPastilleSla),
    statut: () => Object.keys(StatutTicket).map(creerPastilleStatut),
    priorite: () => Object.keys(Priorite).map(creerPriorite),
    type: () => [...Object.keys(TypeTicket).map(creerEtiquette), creerMarqueEscalade()],
    // Refonte R7 : temps SLA (horloge, durée, état écrit) ; durées fictives de démonstration.
    temps: () => [
      creerTempsSla('DANS_LES_DELAIS', '3 h 10'),
      creerTempsSla('A_RISQUE', '1 h 23'),
      creerTempsSla('DEPASSE', 'retard de 12 min'),
      creerTempsSla('SUSPENDU', ''),
      creerTempsSla('SANS_OBJET', ''),
    ],
  };
  for (const liste of document.querySelectorAll('[data-galerie-pastilles]')) {
    const construire = rangees[liste.dataset.galeriePastilles];
    if (!construire) continue;
    liste.replaceChildren(
      ...construire().map((element) => {
        const li = document.createElement('li');
        li.append(element);
        return li;
      }),
    );
  }
}

function construireGalerieIcones() {
  const galerie = document.querySelector('[data-galerie-icones]');
  if (!galerie) return;
  galerie.replaceChildren(
    ...ICONES.map((id) => {
      const li = document.createElement('li');
      const nom = document.createElement('code');
      nom.textContent = id;
      li.append(creerIcone(id), nom);
      return li;
    }),
  );
}

/* ---------- Boutons ---------- */

function brancherBoutons() {
  // Boutons de démonstration : chacun agit en affichant une notification.
  // Un bouton aria-disabled n'exécute pas son action ; son texte l'explique.
  for (const bouton of document.querySelectorAll('button[data-demo]')) {
    bouton.addEventListener('click', () => notifier({ type: 'information', texte: bouton.dataset.demo }));
  }

  for (const bouton of document.querySelectorAll('button[data-demo-en-cours]')) {
    bouton.addEventListener('click', () => {
      if (estInactif(bouton)) return;
      definirEnCours(bouton, true);
      setTimeout(() => {
        definirEnCours(bouton, false);
        notifier({ type: 'confirmation', texte: 'Modifications enregistrées (démonstration)' });
      }, 2000);
    });
  }

  initialiserBascules(document);
  document.addEventListener('bascule:changement', (evenement) => {
    const bouton = evenement.target;
    if (bouton.matches('[data-niveaux-de-gris]')) {
      document.querySelector('[data-zone-gris]')?.classList.toggle('sg-gris', evenement.detail.presse);
    } else if (bouton.dataset.demoBascule) {
      const etat = evenement.detail.presse ? 'activé' : 'désactivé';
      notifier({ type: 'information', texte: `Filtre « ${bouton.dataset.demoBascule} » ${etat}` });
    }
  });
}

/* ---------- Jauges ---------- */

function brancherJauges() {
  const corps = document.querySelector('[data-jauges-demo]');
  if (!corps) return;
  // Garde une copie des attributs pour pouvoir rejouer le remplissage.
  const modele = corps.cloneNode(true);
  initialiserJauges(corps);
  document.querySelector('[data-rejouer-jauges]')?.addEventListener('click', () => {
    const copie = modele.cloneNode(true);
    corps.replaceChildren(...copie.children);
    initialiserJauges(corps);
  });
}

/* ---------- Tableau et pagination ---------- */

/** Six tickets fictifs ; échéances au format ISO pour le tri, affichées en jj/mm/aaaa hh:mm. */
const TICKETS = [
  {
    reference: 'TK-2026-000041', titre: 'Serveur de fichiers de la comptabilité inaccessible', type: 'INCIDENT',
    priorite: 'HAUTE', statut: 'EN_COURS', sla: { etat: 'A_RISQUE', consomme: 0.86, texte: '1 h 07 restantes' },
    echeance: '2026-12-07T16:30', technicien: 'Sarra Ben Ali',
  },
  {
    reference: 'TK-2026-000038', titre: "Imprimante du 2e étage bloquée en file d'attente", type: 'INCIDENT',
    priorite: 'MOYENNE', statut: 'AFFECTE', sla: { etat: 'DANS_LES_DELAIS', consomme: 0.35, texte: '5 h 12 restantes' },
    echeance: '2026-12-08T10:00', technicien: 'Youssef Trabelsi',
  },
  {
    reference: 'TK-2026-000035', titre: 'Messagerie indisponible pour le service des ressources humaines', type: 'INCIDENT',
    priorite: 'CRITIQUE', statut: 'EN_COURS', escalade: true,
    sla: { etat: 'DEPASSE', consomme: 1.18, texte: 'retard de 1 h 26' },
    echeance: '2026-12-07T13:04', technicien: 'Sarra Ben Ali',
  },
  {
    reference: 'TK-2026-000032', titre: "Création d'un compte pour une nouvelle recrue", type: 'DEMANDE',
    priorite: 'BASSE', statut: 'EN_ATTENTE',
    sla: { etat: 'SUSPENDU', consomme: 0.6, texte: 'Suspendu depuis 14:05', segmentsSuspendus: [[0.6, 0.75]] },
    echeance: '2026-12-09T12:00', technicien: 'Meriem Gharbi',
  },
  {
    reference: 'TK-2026-000029', titre: 'Installation du logiciel de paie sur deux postes', type: 'DEMANDE',
    priorite: 'MOYENNE', statut: 'RESOLU', sla: { etat: 'RESPECTE', consomme: 0.9, texte: 'résolu en 7 h 12' },
    echeance: '2026-12-05T17:00', technicien: 'Youssef Trabelsi',
  },
  {
    reference: 'TK-2026-000027', titre: 'Accès VPN refusé pour un poste nomade', type: 'INCIDENT',
    priorite: 'HAUTE', statut: 'CLOS', sla: { etat: 'NON_RESPECTE', consomme: 1.25, texte: '2 h 03 de retard' },
    echeance: '2026-12-04T11:15', technicien: 'Meriem Gharbi',
  },
];

const NB_COLONNES = 8;

/** « 2026-12-07T16:30 » -> « 07/12/2026 16:30 ». */
function formaterEcheance(iso) {
  const [date, heure] = iso.split('T');
  const [annee, mois, jour] = date.split('-');
  return `${jour}/${mois}/${annee} ${heure}`;
}

const COMPARATEURS = {
  reference: (a, b) => a.reference.localeCompare(b.reference),
  priorite: (a, b) => niveauPriorite(a.priorite) - niveauPriorite(b.priorite),
  sla: (a, b) => a.sla.consomme - b.sla.consomme,
  echeance: (a, b) => a.echeance.localeCompare(b.echeance),
  technicien: (a, b) => a.technicien.localeCompare(b.technicien, 'fr'),
};

function ligneTicket(ticket) {
  const tr = document.createElement('tr');

  const lien = document.createElement('a');
  lien.className = 'tableau-reference chiffres';
  lien.href = '#sg-titre-tableau';
  lien.dataset.ouvreTicket = ticket.reference;
  lien.textContent = ticket.reference;

  const titre = document.createElement('span');
  titre.textContent = ticket.titre;
  const celluleTitre = cellule(titre, 'sg-titre-ticket');
  if (ticket.escalade) {
    celluleTitre.append(' ', creerMarqueEscalade());
  }

  const sla = document.createElement('div');
  sla.className = 'sg-cellule-sla';
  sla.append(creerPastilleSla(ticket.sla.etat), creerJauge({ ...ticket.sla, taille: 'compacte' }));

  const echeance = document.createElement('span');
  echeance.textContent = formaterEcheance(ticket.echeance);

  const technicien = document.createElement('span');
  technicien.className = 'personne';
  technicien.append(creerAvatar(ticket.technicien), ticket.technicien);

  const type = cellule(creerEtiquette(ticket.type));
  type.dataset.secondaire = '';
  const celluleTechnicien = cellule(technicien);
  celluleTechnicien.dataset.secondaire = '';

  tr.append(
    cellule(lien),
    celluleTitre,
    type,
    cellule(creerPriorite(ticket.priorite)),
    cellule(creerPastilleStatut(ticket.statut)),
    cellule(sla),
    cellule(echeance, 'tableau-nombre'),
    celluleTechnicien,
  );
  return tr;
}

function brancherTableau() {
  const table = document.querySelector('[data-tableau-demo]');
  const corps = table?.querySelector('[data-corps-tableau]');
  if (!table || !corps) return;

  let tri = { cle: 'echeance', sens: CROISSANT };
  let affichage = 'donnees';

  const rendre = () => {
    table.setAttribute('aria-busy', String(affichage === 'chargement'));
    if (affichage === 'chargement') {
      corps.replaceChildren(...creerLignesSquelette(NB_COLONNES, 3));
    } else if (affichage === 'vide') {
      corps.replaceChildren(creerLigneVide(NB_COLONNES, 'Aucun ticket'));
    } else {
      const comparer = COMPARATEURS[tri.cle];
      const tries = [...TICKETS].sort((a, b) => (tri.sens === CROISSANT ? comparer(a, b) : comparer(b, a)));
      corps.replaceChildren(...tries.map(ligneTicket));
    }
  };

  initialiserTri(table);
  afficherTri(table, tri.cle, tri.sens);
  // Le tri appartient à la page : le composant ne fait qu'émettre la demande.
  table.addEventListener('tri:demande', (evenement) => {
    tri = evenement.detail;
    rendre();
  });

  table.addEventListener('click', (evenement) => {
    const lien = evenement.target.closest('[data-ouvre-ticket]');
    if (!lien) return;
    evenement.preventDefault();
    notifier({ type: 'information', texte: `Fiche ${lien.dataset.ouvreTicket} : page prévue à une étape suivante` });
  });

  const choix = [...document.querySelectorAll('[data-affichage-tableau]')];
  for (const bouton of choix) {
    bouton.addEventListener('click', () => {
      affichage = bouton.dataset.affichageTableau;
      choix.forEach((b) => b.setAttribute('aria-pressed', String(b === bouton)));
      rendre();
    });
  }

  rendre();

  // Pagination : la page courante vient de l'adresse (?page=n), comme en GET.
  const conteneur = document.querySelector('[data-pagination-demo]');
  if (conteneur) {
    const parametre = Number(new URLSearchParams(window.location.search).get('page'));
    conteneur.replaceChildren(
      creerPagination({
        courante: Number.isInteger(parametre) && parametre > 0 ? parametre : 5,
        parPage: 20,
        totalElements: 230,
        lien: (n) => `?page=${n}#sg-titre-tableau`,
      }),
    );
  }
}

/* ---------- Onglets, menu, dialogues, notifications ---------- */

function brancherFlottants() {
  document.querySelectorAll('[data-onglets]').forEach(initialiserOnglets);

  for (const menu of document.querySelectorAll('[data-menu]')) {
    initialiserMenu(menu);
    menu.addEventListener('menu:choix', (evenement) => {
      notifier({ type: 'information', texte: `Action « ${evenement.detail.libelle} » choisie (démonstration)` });
    });
  }

  initialiserDialogues(document);
  document.getElementById('sg-dialogue-annulation')?.addEventListener('dialogue:ferme', (evenement) => {
    if (evenement.detail.valeur === 'annuler') {
      notifier({ type: 'confirmation', texte: 'Ticket TK-2026-000041 annulé (démonstration)' });
    }
  });

  for (const bouton of document.querySelectorAll('button[data-notifier]')) {
    bouton.addEventListener('click', () => notifier({ type: bouton.dataset.notifier, texte: bouton.dataset.texte }));
  }
}

/* ---------- États ---------- */

function brancherEtats() {
  const zone = document.querySelector('[data-etat-erreur-demo]');
  if (!zone) return;
  const vueErreur = zone.querySelector('[data-vue-erreur]');
  const vueChargement = zone.querySelector('[data-vue-chargement]');
  const bouton = zone.querySelector('[data-reessayer]');
  bouton?.addEventListener('click', () => {
    vueErreur.hidden = true;
    vueChargement.hidden = false;
    setTimeout(() => {
      vueChargement.hidden = true;
      vueErreur.hidden = false;
      bouton.focus();
      notifier({ type: 'erreur', texte: 'Nouvel échec simulé : la liste reste indisponible.' });
    }, 1500);
  });
}

/* ---------- Démarrage ---------- */

/** Graphique en barres : un exemple lié (sans destination réelle) et un groupe à zéro. */
function construireGraphiques() {
  const exemple = document.querySelector('[data-sg-barres-exemple]');
  const zeros = document.querySelector('[data-sg-barres-zeros]');
  const actifs = ['NOUVEAU', 'AFFECTE', 'EN_COURS', 'EN_ATTENTE', 'REOUVERT'];
  const nombres = [6, 4, 11, 3, 0];
  exemple?.append(
    creerGraphiqueBarres(
      actifs.map((code, i) => ({ cle: code, libelle: StatutTicket[code], nombre: nombres[i] })),
      { etiquette: 'Tickets actifs par statut' },
    ),
  );
  zeros?.append(
    creerGraphiqueBarres(
      Object.keys(Priorite).map((code) => ({ cle: code, libelle: Priorite[code], nombre: 0 })),
      { etiquette: 'Tickets actifs par priorité' },
    ),
  );
}

/**
 * Graphiques de la maquette de référence (refonte R7) : courbe à deux séries
 * et anneaux. Valeurs fictives de démonstration, propres à cette page ; les
 * pages de l'application ne montrent que des valeurs calculées (R8, R9).
 */
function construireGraphiquesReference() {
  const courbe = document.querySelector('[data-sg-courbe]');
  courbe?.append(
    creerGraphiqueCourbe({
      titre: 'Tickets créés et résolus par jour (démonstration)',
      abscisses: ['04/12', '05/12', '06/12', '07/12', '08/12', '09/12', '10/12'],
      series: [
        { cle: 'crees', libelle: 'Créés', valeurs: [7, 10, 8, 6, 10, 10, 12] },
        { cle: 'resolus', libelle: 'Résolus', valeurs: [5, 8, 9, 4, 7, 9, 11] },
      ],
    }),
    // Refonte 9 écrans (D-05) : pourcentage borné à 100, un jour sans donnée = un trou.
    creerGraphiqueCourbe({
      titre: 'Taux de respect par jour, avec un jour sans ticket résolu (démonstration)',
      abscisses: ['04/12', '05/12', '06/12', '07/12', '08/12', '09/12', '10/12'],
      series: [{ cle: 'taux', libelle: 'Respect', valeurs: [100, 80, null, 75, 90, 100, 85] }],
      borne: 100,
      unite: ' %',
    }),
  );
  const respect = document.querySelector('[data-sg-anneau-respect]');
  respect?.append(
    creerGraphiqueAnneau({
      etiquette: 'Tickets résolus selon le respect de l’échéance (démonstration)',
      centre: { valeur: `92${String.fromCodePoint(0x202f)}%`, libelle: 'échéances respectées' },
      parts: [
        { cle: 'RESPECTE', libelle: EtatSla.RESPECTE, nombre: 46, ton: 'delais' },
        { cle: 'NON_RESPECTE', libelle: EtatSla.NON_RESPECTE, nombre: 4, ton: 'depasse' },
      ],
    }),
  );
  const nuances = document.querySelector('[data-sg-anneau-nuances]');
  nuances?.append(
    creerGraphiqueAnneau({
      etiquette: 'Tickets par équipe (démonstration)',
      centre: { valeur: '124', libelle: 'tickets' },
      parts: [
        { cle: 'a', libelle: 'Équipe A', nombre: 44, ton: 'nuance-1' },
        { cle: 'b', libelle: 'Équipe B', nombre: 37, ton: 'nuance-2' },
        { cle: 'c', libelle: 'Équipe C', nombre: 31, ton: 'nuance-3' },
        { cle: 'd', libelle: 'Équipe D', nombre: 12, ton: 'nuance-4' },
      ],
    }),
  );
}

export function demarrer() {
  construireGraphiquesReference();
  brancherBascule();
  demarrerDecompte();
  mesurerChiffres().catch((erreur) => {
    const etat = document.querySelector('[data-etat-chiffres]');
    if (etat) etat.textContent = `Mesure impossible : ${erreur.message}`;
  });
  construireGalerieIcones();
  construireGaleriePastilles();
  brancherBoutons();
  initialiserCompteurs(document);
  initialiserAffichageMotDePasse(document);
  brancherJauges();
  brancherTableau();
  brancherFlottants();
  brancherEtats();
  construireGraphiques();
}
