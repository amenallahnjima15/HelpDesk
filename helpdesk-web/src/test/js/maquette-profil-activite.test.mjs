// Étape 15 (DF-37) : changement de mot de passe (PG-13, EF-AUT-05, RG-REF-02),
// fil d'activité calculé sur l'historique (B2, H-04) et recherche de la
// palette (B3, Q16, même cloisonnement que la liste).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { creerServiceComptes, MESSAGES_MOT_DE_PASSE } from '../../main/webapp/ressources/js/maquette/services/comptes.js';
import {
  creerServiceActivite, EVENEMENTS_FIL, TICKETS_PALETTE, AUTEUR_SYSTEME, LIBELLES_DEPASSEMENT,
} from '../../main/webapp/ressources/js/maquette/services/activite.js';
import { creerServiceTickets } from '../../main/webapp/ressources/js/maquette/services/tickets.js';
import { creerMagasin } from '../../main/webapp/ressources/js/maquette/donnees/magasin.js';
import { creerHorloge } from '../../main/webapp/ressources/js/maquette/horloge.js';
import { creerServeur } from '../../main/webapp/ressources/js/maquette/serveur.js';
import { creerSession } from '../../main/webapp/ressources/js/maquette/session.js';
import { voitTicket } from '../../main/webapp/ressources/js/domaine/permissions.js';

const T0 = '2026-12-08T10:00:00.000Z';
const stockageFactice = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

function environnement() {
  const horloge = creerHorloge({ heureReelle: () => Date.parse(T0), stockage: stockageFactice() });
  const magasin = creerMagasin({ stockage: stockageFactice(), horloge, cible: null });
  const serveur = creerServeur({ latence: 0, attendre: async () => {} });
  const signaux = [];
  const changements = { signaler: (o) => signaux.push(o), ecouter: () => () => {} };
  return {
    magasin,
    horloge,
    signaux,
    comptes: creerServiceComptes({ magasin, serveur, horloge, changements }),
    activite: creerServiceActivite({ magasin, serveur, horloge }),
    tickets: creerServiceTickets({ magasin, serveur, horloge, changements }),
  };
}

const compte = (magasin, email) => magasin.lire().utilisateurs.find((u) => u.email === email);

/* ---------- PG-13 : changement de mot de passe ---------- */

test('PG-13 : fiche en lecture (nom, prénom, adresse, rôle, équipe, service), jamais le mot de passe', async () => {
  const { comptes, magasin } = environnement();
  const tech = await comptes.profil({ id: compte(magasin, 'tech.proximite1@helpdesk.example').id });
  assert.equal(tech.nom, 'Chaabane');
  assert.equal(tech.prenom, 'Walid');
  assert.equal(tech.email, 'tech.proximite1@helpdesk.example');
  assert.equal(tech.roleLibelle, 'Technicien');
  assert.ok(tech.equipe?.nom);
  assert.equal(tech.service, 'Support informatique');
  assert.ok(!('motDePasse' in tech));
  const demandeur = await comptes.profil({ id: compte(magasin, 'demandeur1@helpdesk.example').id });
  assert.equal(demandeur.equipe, null);
  assert.equal(demandeur.service, 'Comptabilité');
});

test('changerMotDePasse : chaque refus de B1, message près du champ, rien d\'écrit', async () => {
  const { comptes, magasin, signaux } = environnement();
  const u = { id: compte(magasin, 'demandeur1@helpdesk.example').id };
  const cas = [
    [['Faux2026', 'Nouveau2027', 'Nouveau2027'], { motDePasseActuel: MESSAGES_MOT_DE_PASSE.actuelIncorrect }],
    [['Demo2026', 'court1', 'court1'], { nouveauMotDePasse: MESSAGES_MOT_DE_PASSE.regle }],
    [['Demo2026', 'sanschiffre', 'sanschiffre'], { nouveauMotDePasse: MESSAGES_MOT_DE_PASSE.regle }],
    [['Demo2026', '12345678', '12345678'], { nouveauMotDePasse: MESSAGES_MOT_DE_PASSE.regle }],
    [['Demo2026', 'Demo2026', 'Demo2026'], { nouveauMotDePasse: MESSAGES_MOT_DE_PASSE.identique }],
    [['Demo2026', 'Nouveau2027', 'Nouveau2028'], { confirmation: MESSAGES_MOT_DE_PASSE.confirmation }],
  ];
  for (const [[actuel, nouveau, confirmation], champs] of cas) {
    const e = await comptes.changerMotDePasse(u, actuel, nouveau, confirmation).catch((x) => x);
    assert.equal(e.code, 'VALIDATION', JSON.stringify(champs));
    assert.deepEqual(e.champs, champs);
  }
  assert.equal(compte(magasin, 'demandeur1@helpdesk.example').motDePasse, 'Demo2026');
  assert.deepEqual(signaux, []);
  assert.equal(MESSAGES_MOT_DE_PASSE.regle, 'Au moins 8 caractères, dont une lettre et un chiffre.');
  assert.equal(MESSAGES_MOT_DE_PASSE.actuelIncorrect, 'Mot de passe actuel incorrect.');
  assert.equal(MESSAGES_MOT_DE_PASSE.identique, 'Le nouveau mot de passe doit différer de l’actuel.');
  assert.equal(MESSAGES_MOT_DE_PASSE.confirmation, 'La confirmation ne correspond pas.');
});

test('changerMotDePasse : un actuel faux ne révèle pas si le nouveau égale l\'enregistré', async () => {
  const { comptes, magasin } = environnement();
  const u = { id: compte(magasin, 'demandeur1@helpdesk.example').id };
  const e = await comptes.changerMotDePasse(u, 'Faux2026', 'Demo2026', 'Demo2026').catch((x) => x);
  assert.deepEqual(e.champs, { motDePasseActuel: MESSAGES_MOT_DE_PASSE.actuelIncorrect });
});

test('changerMotDePasse : succès, une écriture, signal, session conservée, reconnexion avec le nouveau', async () => {
  const { comptes, magasin, signaux } = environnement();
  const session = creerSession({ stockage: stockageFactice(), heureReelle: () => Date.parse(T0) });
  const c = await comptes.authentifier('demandeur1@helpdesk.example', 'Demo2026');
  session.ouvrir(c);
  const avant = session.lire();
  const r = await comptes.changerMotDePasse({ id: c.id }, 'Demo2026', 'Nouveau2027', 'Nouveau2027');
  assert.equal(r.message, 'Mot de passe modifié.');
  assert.deepEqual(signaux, ['donnees']);
  assert.deepEqual(session.lire(), avant, 'la session reste ouverte (PG-13)');
  assert.ok(!JSON.stringify(r).includes('Nouveau2027'), 'mot de passe jamais rendu');
  await assert.rejects(comptes.authentifier('demandeur1@helpdesk.example', 'Demo2026'));
  assert.equal((await comptes.authentifier('demandeur1@helpdesk.example', 'Nouveau2027')).id, c.id);
});

test('changerMotDePasse : compte désactivé entre-temps -> refus de session', async () => {
  const { comptes, magasin } = environnement();
  const id = compte(magasin, 'demandeur4@helpdesk.example').id;
  magasin.modifier((d) => {
    d.utilisateurs.find((u) => u.id === id).actif = false;
  });
  const e = await comptes.changerMotDePasse({ id }, 'Demo2026', 'Nouveau2027', 'Nouveau2027').catch((x) => x);
  assert.equal(e.code, 'NON_AUTHENTIFIE');
});

/* ---------- B2 : fil d'activité ---------- */

test('fil : par rôle, hors ses propres actions, dans le périmètre, trié, 20 au plus', async () => {
  const { activite, magasin } = environnement();
  const d = magasin.lire();
  const tickets = new Map(d.tickets.map((t) => [t.reference, t]));
  for (const u of d.utilisateurs) {
    const r = await activite.activite({ id: u.id });
    assert.equal(r.maintenant, T0);
    assert.ok(r.evenements.length <= EVENEMENTS_FIL, u.email);
    for (let i = 1; i < r.evenements.length; i += 1) {
      assert.ok(r.evenements[i - 1].date >= r.evenements[i].date, `${u.email} : tri du plus récent au plus ancien`);
    }
    for (const e of r.evenements) {
      const t = tickets.get(e.reference);
      assert.ok(voitTicket(u, t), `${u.email} voit ${e.reference}`);
      assert.notEqual(e.auteur, `${u.prenom} ${u.nom}`, `${u.email} : ses propres actions sont exclues`);
      assert.ok(e.date <= T0);
      assert.ok(e.action && e.dateTexte);
      if (u.role === 'DEMANDEUR') assert.equal(t.demandeurId, u.id);
      if (u.role === 'RESPONSABLE') {
        assert.ok(['Affectation', 'Réaffectation', 'Escalade', LIBELLES_DEPASSEMENT.resolution, LIBELLES_DEPASSEMENT.priseEnCharge].includes(e.action), e.action);
      }
      if (u.role === 'TECHNICIEN' && t.technicienId !== u.id && t.demandeurId !== u.id) {
        assert.ok(['Création', 'Transfert'].includes(e.action) && t.statut === 'NOUVEAU' && t.equipeId === u.equipeId, `${u.email} ${e.reference}`);
      }
    }
    if (u.role === 'ADMINISTRATEUR') {
      assert.equal(r.actif, false);
      assert.deepEqual(r.evenements, []);
    } else {
      assert.equal(r.actif, true);
    }
  }
  // Le responsable a lui-même fait la plupart des affectations du jeu : elles sont exclues.
  const responsable = d.utilisateurs.find((u) => u.role === 'RESPONSABLE');
  const fil = await activite.activite({ id: responsable.id });
  assert.ok(fil.evenements.length > 0);
  assert.ok(fil.evenements.some((e) => e.action === 'Escalade'));
  // Le technicien de proximité : le jeu dépasse 20 événements, la limite s'applique.
  const tech = d.utilisateurs.find((u) => u.email === 'tech.proximite1@helpdesk.example');
  assert.equal((await activite.activite({ id: tech.id })).evenements.length, EVENEMENTS_FIL);
});

test('fil : l\'affectation par le responsable apparaît en tête du fil du technicien, pas du responsable', async () => {
  const { activite, tickets, magasin, horloge } = environnement();
  const responsable = compte(magasin, 'responsable@helpdesk.example');
  const tech = compte(magasin, 'tech.proximite1@helpdesk.example');
  const nouveau = magasin.lire().tickets.find((t) => t.statut === 'NOUVEAU' && t.equipeId === tech.equipeId && t.demandeurId !== tech.id);
  horloge.avancer?.(60);
  await tickets.agir({ id: responsable.id }, nouveau.reference, 'affecter', { technicienId: tech.id, versionAttendue: nouveau.version });
  const filTech = await activite.activite({ id: tech.id });
  assert.equal(filTech.evenements[0].reference, nouveau.reference);
  assert.equal(filTech.evenements[0].action, 'Affectation');
  assert.equal(filTech.evenements[0].auteur, 'Leila Hamdi');
  const filResponsable = await activite.activite({ id: responsable.id });
  assert.ok(!filResponsable.evenements.some((e) => e.reference === nouveau.reference && e.action === 'Affectation' && e.date === filTech.evenements[0].date));
});

test('fil : ligne sans auteur affichée « Système » (RG-TRA-02)', async () => {
  const { activite, magasin } = environnement();
  const responsable = compte(magasin, 'responsable@helpdesk.example');
  const r = await activite.activite({ id: responsable.id });
  const systeme = r.evenements.filter((e) => e.auteur === AUTEUR_SYSTEME);
  assert.ok(systeme.every((e) => typeof e.action === 'string'));
  assert.equal(AUTEUR_SYSTEME, 'Système');
});

/* ---------- B3 : recherche de la palette (Q16) ---------- */

test('palette : 8 tickets au plus, cloisonnement de la liste (périmètre RG-TIC-07), recherche par mot et par référence', async () => {
  const { activite, magasin } = environnement();
  const d = magasin.lire();
  const responsable = d.utilisateurs.find((u) => u.role === 'RESPONSABLE');
  const tous = await activite.rechercherPalette({ id: responsable.id }, 'TK-');
  assert.equal(tous.tickets.length, TICKETS_PALETTE);
  assert.equal(tous.total, d.tickets.length, 'le responsable voit tous les tickets');
  for (const u of d.utilisateurs.filter((x) => x.role !== 'RESPONSABLE')) {
    const r = await activite.rechercherPalette({ id: u.id }, 'TK-');
    for (const t of r.tickets) assert.ok(voitTicket(u, d.tickets.find((x) => x.reference === t.reference)), `${u.email} ${t.reference}`);
    if (u.role !== 'TECHNICIEN') assert.equal(r.total, d.tickets.filter((t) => t.demandeurId === u.id).length, u.email);
  }
  const demandeur = d.utilisateurs.find((u) => u.email === 'demandeur1@helpdesk.example');
  const sien = d.tickets.find((t) => t.demandeurId === demandeur.id);
  const autre = d.tickets.find((t) => t.demandeurId !== demandeur.id);
  assert.deepEqual((await activite.rechercherPalette({ id: demandeur.id }, sien.reference.toLowerCase())).tickets.map((t) => t.reference), [sien.reference]);
  assert.equal((await activite.rechercherPalette({ id: demandeur.id }, autre.reference)).total, 0, 'hors périmètre : rien');
  const mot = sien.titre.split(/\s+/).find((m) => m.length > 4);
  const parMot = await activite.rechercherPalette({ id: demandeur.id }, mot.toUpperCase());
  assert.ok(parMot.tickets.some((t) => t.reference === sien.reference));
  assert.ok(parMot.tickets.every((t) => t.statutLibelle));
});

test('palette : texte vide ou de plus de 100 caractères -> aucun ticket', async () => {
  const { activite, magasin } = environnement();
  const responsable = compte(magasin, 'responsable@helpdesk.example');
  assert.equal((await activite.rechercherPalette({ id: responsable.id }, '   ')).total, 0);
  assert.equal((await activite.rechercherPalette({ id: responsable.id }, 'a'.repeat(101))).total, 0);
});
