// Mise en forme des dates et durées (noyau/format.js) : heure de Tunis,
// heures et minutes, espace insécable entre nombre et unité.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { formaterDateHeure, formaterDuree, libelleTempsRestant, segmentsAdresseElectronique } from '../../main/webapp/ressources/js/noyau/format.js';

const NBSP = ' ';
const lisible = (texte) => texte.replaceAll(NBSP, ' ');

test('formaterDateHeure : jj/mm/aaaa hh:mm à Tunis (ENF-ERG-07)', () => {
  assert.equal(formaterDateHeure('2026-12-07T08:00:00Z'), '07/12/2026 09:00');
  assert.equal(formaterDateHeure('2026-12-07T16:54:00Z'), '07/12/2026 17:54');
  assert.equal(formaterDateHeure('2026-12-07T23:05:00Z'), '08/12/2026 00:05', 'minuit à Tunis, 23 h en UTC');
  assert.equal(formaterDateHeure('2026-12-31T23:30:00Z'), '01/01/2027 00:30');
  assert.equal(formaterDateHeure('2026-07-01T11:00:00Z'), '01/07/2026 12:00', 'pas d\'heure d\'été à Tunis');
});

test('formaterDateHeure : instant illisible refusé', () => {
  assert.throws(() => formaterDateHeure('hier'), RangeError);
  assert.throws(() => formaterDateHeure(null), RangeError);
});

test('formaterDuree : « 45 min », « 1 h 05 », « 72 h », jamais de jours (RG-ECH-04)', () => {
  assert.equal(lisible(formaterDuree(0)), '0 min');
  assert.equal(lisible(formaterDuree(45)), '45 min');
  assert.equal(lisible(formaterDuree(59)), '59 min');
  assert.equal(lisible(formaterDuree(60)), '1 h');
  assert.equal(lisible(formaterDuree(65)), '1 h 05');
  assert.equal(lisible(formaterDuree(200)), '3 h 20');
  assert.equal(lisible(formaterDuree(1500)), '25 h');
  assert.equal(lisible(formaterDuree(4320)), '72 h');
});

test('formaterDuree : espace insécable U+00A0 entre nombre et unité', () => {
  assert.equal(formaterDuree(45), `45${NBSP}min`);
  assert.equal(formaterDuree(65), `1${NBSP}h${NBSP}05`);
  assert.equal(formaterDuree(4320), `72${NBSP}h`);
  assert.ok(!formaterDuree(65).includes(' '), 'aucune espace sécable');
});

test('formaterDuree : durée négative ou non entière refusée', () => {
  assert.throws(() => formaterDuree(-1), RangeError);
  assert.throws(() => formaterDuree(1.5), RangeError);
});

test('libelleTempsRestant : « 3 h 20 restantes », « retard de 1 h 05 » (9.1)', () => {
  assert.equal(lisible(libelleTempsRestant(200)), '3 h 20 restantes');
  assert.equal(lisible(libelleTempsRestant(-65)), 'retard de 1 h 05');
  assert.equal(lisible(libelleTempsRestant(45)), '45 min restantes');
  assert.equal(lisible(libelleTempsRestant(-1)), 'retard de 1 min');
  assert.equal(lisible(libelleTempsRestant(1)), '1 min restante');
  assert.equal(lisible(libelleTempsRestant(0)), '0 min restante');
  assert.equal(lisible(libelleTempsRestant(60)), '1 h restante');
  assert.throws(() => libelleTempsRestant(2.5), RangeError);
});

test('segmentsAdresseElectronique : coupure seulement après « @ » et après un point (refonte R6)', () => {
  assert.deepEqual(segmentsAdresseElectronique('tech.proximite1@helpdesk.example'), ['tech.', 'proximite1@', 'helpdesk.', 'example']);
  assert.deepEqual(segmentsAdresseElectronique('admin@helpdesk.example'), ['admin@', 'helpdesk.', 'example']);
  assert.deepEqual(segmentsAdresseElectronique('sansarobase'), ['sansarobase']);
  assert.deepEqual(segmentsAdresseElectronique(''), []);
  assert.deepEqual(segmentsAdresseElectronique(null), []);
  const adresse = 'responsable.equipe@service.helpdesk.example';
  assert.equal(segmentsAdresseElectronique(adresse).join(''), adresse, 'rien perdu ni ajouté');
  for (const s of segmentsAdresseElectronique(adresse).slice(0, -1)) assert.match(s, /[@.]$/);
});

// Étape 17 (rubrique E, ENF-ERG-07) : l'affichage ne dépend pas du fuseau du
// poste. Le même calcul est rejoué dans un processus dont la variable TZ vaut
// America/New_York puis Asia/Tokyo ; les chaînes doivent être identiques.
test('formaterDateHeure et formaterDuree : mêmes résultats avec TZ=America/New_York et TZ=Asia/Tokyo (ENF-ERG-07)', async () => {
  const { execFileSync } = await import('node:child_process');
  const module = new URL('../../main/webapp/ressources/js/noyau/format.js', import.meta.url).href;
  const instants = ['2026-12-07T08:00:00Z', '2026-12-07T23:05:00Z', '2026-12-31T23:30:00Z', '2026-07-01T11:00:00Z', '2026-03-29T01:30:00Z', '2026-11-01T05:30:00Z'];
  const script = `import(${JSON.stringify(module)}).then((m) => process.stdout.write(JSON.stringify({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone, dates: ${JSON.stringify(instants)}.map(m.formaterDateHeure), durees: [0, 45, 65, 4320].map(m.formaterDuree) })))`;
  const attendu = { dates: instants.map(formaterDateHeure), durees: [0, 45, 65, 4320].map(formaterDuree) };
  for (const tz of ['America/New_York', 'Asia/Tokyo']) {
    const sortie = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, TZ: tz }, encoding: 'utf8' }));
    assert.equal(sortie.tz, tz, 'le processus enfant tourne bien dans ce fuseau');
    assert.deepEqual({ dates: sortie.dates, durees: sortie.durees }, attendu, tz);
    for (const d of sortie.dates) assert.match(d, /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
  }
});
