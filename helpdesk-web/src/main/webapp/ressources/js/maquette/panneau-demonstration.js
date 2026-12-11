// panneau-demonstration.js — panneau de démonstration, absent de l'application A.
//
// Présent sur toutes les pages (connexion comprise), replié par défaut
// derrière un bouton fixe. Il passe uniquement par services/demonstration.js
// (horloge, pannes, jeu de données, liste des comptes) et services/comptes.js
// (connexion d'un compte), puis ouvre la session de l'onglet.
// Tout le panneau est construit nœud par nœud ; aucune donnée n'est insérée
// comme du HTML (ENF-SEC-05). Sa feuille de style est chargée ici, pour que
// les vues n'en gardent aucune trace.

import * as demonstration from './services/demonstration.js';
import { authentifier } from './services/comptes.js';
import { session } from './session.js';
import { ADRESSES } from '../noyau/adresse.js';
import { formaterDateHeure, formaterDuree } from '../noyau/format.js';
import { creerIcone } from '../composants/icone.js';
import { initialiserDialogue, ouvrirDialogue } from '../composants/dialogue.js';

const FEUILLE = '/ressources/css/maquette/panneau.css';
const TITRE = 'Démonstration — absent de l\'application réelle';
const INDISPONIBLE = 'Le service est momentanément indisponible. Réessayez dans un instant.';

/** Crée un élément avec classe et texte (textContent). */
function el(balise, { classe, texte, attributs = {} } = {}) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  for (const [nom, valeur] of Object.entries(attributs)) e.setAttribute(nom, valeur);
  return e;
}

function bouton(texte, classe = 'bouton-secondaire') {
  return el('button', { classe, texte, attributs: { type: 'button' } });
}

function section(titre, id) {
  const s = el('section', { classe: 'panneau-demo-section', attributs: { 'aria-labelledby': id } });
  s.append(el('h3', { texte: titre, attributs: { id } }));
  return s;
}

/** Charge la feuille du panneau ; résout même en cas d'échec (le panneau reste utilisable). */
function chargerFeuille() {
  return new Promise((resoudre) => {
    const lien = el('link', { attributs: { rel: 'stylesheet', href: FEUILLE } });
    lien.addEventListener('load', resoudre, { once: true });
    lien.addEventListener('error', resoudre, { once: true });
    document.head.append(lien);
  });
}

function construire() {
  const racine = el('aside', { classe: 'panneau-demo', attributs: { 'aria-label': 'Panneau de démonstration' } });
  const bascule = el('button', {
    classe: 'panneau-demo-bascule',
    attributs: { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'panneau-demo-corps' },
  });
  bascule.append(creerIcone('horloge'), el('span', { texte: 'Démonstration' }));
  // Mention de la bande (refonte R3) : la bande se lit comme un outil de la maquette.
  const mention = el('p', { classe: 'panneau-demo-mention', texte: 'Maquette : absent de l\'application réelle' });

  const corps = el('div', { classe: 'panneau-demo-corps', attributs: { id: 'panneau-demo-corps' } });
  corps.hidden = true;
  const tete = el('div', { classe: 'panneau-demo-tete' });
  const fermer = el('button', { classe: 'bouton-discret bouton-icone', attributs: { type: 'button', 'aria-label': 'Replier le panneau' } });
  fermer.append(creerIcone('fermer'));
  tete.append(el('h2', { classe: 'panneau-demo-titre', texte: TITRE }), fermer);
  const etat = el('p', { classe: 'panneau-demo-etat', attributs: { role: 'status' } });

  // Comptes.
  const sComptes = section('Changer de compte', 'panneau-demo-comptes');
  sComptes.append(el('p', { classe: 'panneau-demo-note', texte: `Mot de passe de démonstration, commun aux dix comptes : ${demonstration.MOT_DE_PASSE_DEMO}` }));
  const liste = el('ul', { classe: 'panneau-demo-comptes', attributs: { role: 'list' } });
  sComptes.append(liste);

  // Horloge.
  const sHorloge = section('Horloge', 'panneau-demo-horloge');
  const instant = el('p', { classe: 'chiffres' });
  const decalage = el('p', { classe: 'panneau-demo-note' });
  const boutonsHorloge = el('div', { classe: 'panneau-demo-boutons' });
  const avances = [['+15 min', 15], ['+1 h', 60], ['+1 jour', 1440]].map(([texte, minutes]) => {
    const b = bouton(texte);
    b.dataset.minutes = String(minutes);
    return b;
  });
  const reel = bouton('Revenir à l\'heure réelle');
  boutonsHorloge.append(...avances, reel);
  sHorloge.append(instant, decalage, boutonsHorloge);

  // Pannes.
  const sPannes = section('Pannes', 'panneau-demo-pannes');
  const cases = {};
  for (const [nom, libelle] of [['serveur', 'Serveur'], ['rapports', 'Rapports']]) {
    const label = el('label', { classe: 'choix-natif' });
    const caseACocher = el('input', { attributs: { type: 'checkbox', name: `panne-${nom}` } });
    label.append(caseACocher, el('span', { texte: libelle }));
    cases[nom] = caseACocher;
    sPannes.append(label);
  }
  // Rapports lents (DF-35 B3) : le reporting répond en 5 secondes, au-delà du
  // délai de 3 secondes de PG-08.
  const labelLents = el('label', { classe: 'choix-natif' });
  const lents = el('input', { attributs: { type: 'checkbox', name: 'rapports-lents' } });
  labelLents.append(lents, el('span', { texte: 'Rapports lents' }));
  sPannes.append(labelLents);

  // Affichage : réglage DF-06 des fonctions complémentaires.
  const sAffichage = section('Affichage', 'panneau-demo-affichage');
  const labelComplementaires = el('label', { classe: 'choix-natif' });
  const complementaires = el('input', {
    attributs: { type: 'checkbox', name: 'complementaires', 'aria-describedby': 'panneau-demo-complementaires-aide' },
  });
  labelComplementaires.append(complementaires, el('span', { texte: 'Montrer les fonctions complémentaires (C)' }));
  sAffichage.append(
    labelComplementaires,
    el('p', {
      classe: 'panneau-demo-note',
      texte: 'Décochée, la maquette ne montre que les fonctions obligatoires.',
      attributs: { id: 'panneau-demo-complementaires-aide' },
    }),
  );

  // Données.
  const sDonnees = section('Données', 'panneau-demo-donnees');
  const reinitialiser = bouton('Réinitialiser les données', 'bouton-danger');
  sDonnees.append(reinitialiser);

  const dialogue = el('dialog', {
    classe: 'dialogue',
    attributs: { id: 'panneau-demo-confirmation', 'aria-labelledby': 'panneau-demo-confirmation-titre', 'aria-describedby': 'panneau-demo-confirmation-texte' },
  });
  const formulaire = el('form', { classe: 'dialogue-formulaire', attributs: { method: 'dialog' } });
  const actions = el('div', { classe: 'dialogue-actions' });
  const garder = el('button', { classe: 'bouton-secondaire', texte: 'Garder les données', attributs: { type: 'submit', value: 'garder', autofocus: '' } });
  const confirmer = el('button', { classe: 'bouton-danger', texte: 'Réinitialiser', attributs: { type: 'submit', value: 'confirmer' } });
  actions.append(garder, confirmer);
  formulaire.append(
    el('h2', { classe: 'panneau-demo-dialogue-titre', texte: 'Réinitialiser les données de démonstration ?', attributs: { id: 'panneau-demo-confirmation-titre' } }),
    el('p', {
      texte: 'Le jeu de démonstration sera recréé : les tickets créés ou modifiés depuis seront perdus et l\'horloge reviendra à l\'heure réelle.',
      attributs: { id: 'panneau-demo-confirmation-texte' },
    }),
    actions,
  );
  dialogue.append(formulaire);

  corps.append(tete, etat, sComptes, sHorloge, sPannes, sAffichage, sDonnees);
  racine.append(mention, bascule, corps, dialogue);
  return { racine, bascule, corps, fermer, etat, liste, instant, decalage, avances, reel, cases, lents, complementaires, reinitialiser, dialogue };
}

export async function installer() {
  if (document.querySelector('.panneau-demo')) return;
  await chargerFeuille();
  const p = construire();
  document.body.append(p.racine);
  document.body.classList.add('avec-panneau-demo');
  initialiserDialogue(p.dialogue);

  const annoncer = (texte) => {
    p.etat.textContent = texte;
  };

  function rafraichir() {
    const e = demonstration.etat();
    p.instant.textContent = `Instant de la maquette : ${formaterDateHeure(e.instant)}, heure de Tunis`;
    p.decalage.textContent = e.decalageMin > 0 ? `Avance sur l'heure réelle : ${formaterDuree(e.decalageMin)}` : 'À l\'heure réelle';
    p.cases.serveur.checked = e.pannes.serveur;
    p.cases.rapports.checked = e.pannes.rapports;
    p.lents.checked = e.rapportsLents;
    p.complementaires.checked = e.complementaires;
  }

  function remplirComptes() {
    const connecte = session.lire()?.compte.email ?? null;
    const elements = demonstration.listerComptes().map((c) => {
      const li = el('li');
      const b = el('button', { classe: 'panneau-demo-compte', attributs: { type: 'button' } });
      b.dataset.email = c.email;
      b.append(
        el('span', { classe: 'panneau-demo-compte-nom', texte: c.nomComplet }),
        el('span', { classe: 'panneau-demo-compte-detail', texte: `${c.roleLibelle} · ${c.equipe ?? 'Aucune équipe'}${c.actif ? '' : ' · inactif'}` }),
      );
      if (c.email === connecte) {
        b.setAttribute('aria-current', 'true');
        b.append(el('span', { classe: 'panneau-demo-compte-detail', texte: 'Connecté dans cet onglet' }));
      }
      li.append(b);
      return li;
    });
    p.liste.replaceChildren(...elements);
  }

  function ouvrir() {
    rafraichir();
    remplirComptes();
    p.corps.hidden = false;
    p.bascule.setAttribute('aria-expanded', 'true');
    p.racine.dataset.ouvert = '';
    p.corps.querySelector('.panneau-demo-titre')?.setAttribute('tabindex', '-1');
    p.corps.querySelector('.panneau-demo-titre')?.focus();
  }

  function replier() {
    p.corps.hidden = true;
    p.bascule.setAttribute('aria-expanded', 'false');
    delete p.racine.dataset.ouvert;
    p.bascule.focus();
  }

  p.bascule.addEventListener('click', () => (p.corps.hidden ? ouvrir() : replier()));
  p.fermer.addEventListener('click', replier);
  p.corps.addEventListener('keydown', (evenement) => {
    if (evenement.key === 'Escape') {
      evenement.preventDefault();
      replier();
    }
  });

  p.liste.addEventListener('click', async (evenement) => {
    const b = evenement.target.closest('button[data-email]');
    if (!b || b.getAttribute('aria-busy') === 'true') return;
    b.setAttribute('aria-busy', 'true');
    annoncer('Connexion en cours…');
    try {
      const compte = await authentifier(b.dataset.email, demonstration.MOT_DE_PASSE_DEMO);
      session.ouvrir(compte);
      location.assign(ADRESSES.accueil);
    } catch (erreur) {
      b.removeAttribute('aria-busy');
      annoncer(erreur?.code === 'SERVEUR_INDISPONIBLE' ? INDISPONIBLE : `Connexion refusée : ${erreur?.message ?? 'erreur inconnue'}`);
    }
  });

  for (const b of p.avances) {
    b.addEventListener('click', () => {
      demonstration.avancerHorloge(Number(b.dataset.minutes));
      rafraichir();
      annoncer(`Horloge avancée de ${b.textContent.replace('+', '')}.`);
    });
  }
  p.reel.addEventListener('click', () => {
    demonstration.remettreHorloge();
    rafraichir();
    annoncer('Horloge revenue à l\'heure réelle.');
  });

  // Effet immédiat (DF-06) : le gabarit masque ou montre [data-complementaire]
  // dès le signal du service de démonstration.
  p.complementaires.addEventListener('change', () => {
    demonstration.definirComplementaires(p.complementaires.checked);
    annoncer(p.complementaires.checked ? 'Fonctions complémentaires montrées.' : 'Fonctions complémentaires masquées.');
  });

  for (const [nom, caseACocher] of Object.entries(p.cases)) {
    caseACocher.addEventListener('change', () => {
      demonstration.definirPanne(nom, caseACocher.checked);
      const libelle = nom === 'serveur' ? 'Panne du serveur' : 'Panne des rapports';
      annoncer(`${libelle} ${caseACocher.checked ? 'activée' : 'levée'}.`);
    });
  }

  p.lents.addEventListener('change', () => {
    demonstration.definirRapportsLents(p.lents.checked);
    annoncer(`Rapports lents ${p.lents.checked ? 'activés' : 'désactivés'}.`);
  });

  p.reinitialiser.addEventListener('click', () => ouvrirDialogue(p.dialogue, p.reinitialiser));
  p.dialogue.addEventListener('dialogue:ferme', (evenement) => {
    if (evenement.detail.valeur !== 'confirmer') return;
    demonstration.reinitialiser();
    rafraichir();
    remplirComptes();
    annoncer('Données de démonstration recréées.');
  });

  // Cases et horloge justes dès l'installation, même panneau replié.
  rafraichir();
}
