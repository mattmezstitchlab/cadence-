import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { expenseStatements } from '../scripts/expense-defaults.mjs';

const rows = JSON.parse(readFileSync(new URL('../migrations/seeds/expense_defaults_v1.json', import.meta.url), 'utf8'));
const formats = JSON.parse(readFileSync(new URL('../migrations/seeds/event_formats.json', import.meta.url), 'utf8'));
const sql = readFileSync(new URL('../migrations/0004_expense_defaults_v1.sql', import.meta.url), 'utf8');

function assign(name, role = '') {
  const match = (value) => rows.find((row) => row.pattern && new RegExp(row.pattern, 'i').test(value));
  return (match(name) || match(`${name} ${role}`) || rows.at(-1)).id;
}

test('the v1 catalogue is a new reference, not a recovered export', () => {
  assert.match(sql, /Référentiel officiel CADENCE v1/);
  assert.match(sql, /pas une récupération/);
  assert.doesNotMatch(sql.slice(sql.indexOf('insert into')), /€/);
  assert.equal(sql.includes('insert into public.expense_defaults'), true);
  assert.equal(readFileSync(new URL('../migrations/0001_schema.sql', import.meta.url), 'utf8').includes('insert into public.expense_defaults'), false);
  const insert = sql.slice(sql.indexOf('insert into public.expense_defaults'));
  assert.equal(insert, expenseStatements(rows));
});

test('categories are unique, ordered, and safe for the existing budget save', () => {
  assert.equal(rows.at(-1).id, 'autres');
  assert.equal(rows.at(-1).pattern, null);
  const ids = new Set();
  rows.forEach((row, index) => {
    assert.equal(ids.has(row.id), false, row.id);
    ids.add(row.id);
    assert.equal(row.position, index + 1);
    assert.equal(row.name.trim().length > 0 && row.name.length <= 70, true, row.name);
    if (index < rows.length - 1) {
      assert.equal(typeof row.pattern, 'string');
      new RegExp(row.pattern, 'i');
    }
  });
});

test('accents, case and unrecognized expenses follow the current matcher', () => {
  assert.equal(assign('Cérémonie laïque'), 'protocole');
  assert.equal(assign('ceremonie laique'), 'protocole');
  assert.equal(assign('CÉRÉMONIE'), 'protocole');
  assert.equal(assign('Gateau'), 'restauration');
  assert.equal(assign('Echauffement'), 'sport');
  assert.equal(assign('Demontage'), 'logistique');
  assert.equal(assign('Soirée'), 'autres');
  assert.equal(assign('Préparation'), 'autres');
  assert.equal(assign('Deuxième journée'), 'autres');
  assert.equal(assign('Clôture'), 'autres');
  assert.equal(assign('Note libre'), 'autres');
  assert.equal(assign('Retouche photo'), 'photo');
  assert.equal(assign('Retouches'), 'beaute');
  assert.equal(assign('Balances'), 'technique');
  assert.equal(assign('Ouverture de bal'), 'musique');
  assert.equal(assign('Café d’accueil'), 'restauration');
  assert.equal(assign("Café d'accueil"), 'restauration');
  assert.equal(assign('Prestation', 'Photographe'), 'photo');
  assert.equal(assign('Prestation', 'Traiteur'), 'restauration');
  assert.equal(assign('Prestation', 'Fleuriste'), 'decoration');
  assert.equal(assign('Prestation', 'Sécurité'), 'securite');
});

test('every library moment of the twelve formats has one category and no price', () => {
  const expected = {
    'Installation du lieu': 'lieu',
    'Répétition': 'protocole',
    'Dîner d’accueil': 'restauration',
    'Livraison des fleurs': 'decoration',
    'Coiffure & maquillage': 'beaute',
    'Petit-déjeuner': 'restauration',
    'Décoration florale': 'decoration',
    'Installation DJ': 'musique',
    'Photos des préparatifs': 'photo',
    'Habillage': 'beaute',
    'Déjeuner': 'restauration',
    'Mariage civil': 'protocole',
    'Navettes invités': 'transport',
    'Photos de couple': 'photo',
    'Cortège': 'protocole',
    'Cérémonie religieuse': 'protocole',
    'Cérémonie laïque': 'protocole',
    'Photographies de groupe': 'photo',
    'Vin d’honneur': 'restauration',
    'Saxophone live': 'musique',
    'Retouches': 'beaute',
    'Entrée en salle': 'protocole',
    'Dîner de mariage': 'restauration',
    'Discours des témoins': 'protocole',
    'Animations': 'musique',
    'Pièce montée': 'restauration',
    'Ouverture de bal': 'musique',
    'Soirée dansante': 'musique',
    'Navettes retour': 'transport',
    'Brunch du lendemain': 'restauration',
    'Nettoyage et restitution': 'logistique',
    'Décoration': 'decoration',
    'Livraison du gâteau': 'restauration',
    'Accueil des invités': 'accueil',
    'Apéritif': 'restauration',
    'Jeux et surprises': 'musique',
    'Dîner': 'restauration',
    'Gâteau et bougies': 'restauration',
    'Cadeaux': 'cadeaux',
    'Rangement': 'logistique',
    'Mise en place': 'logistique',
    'Accueil': 'accueil',
    'Cocktail': 'restauration',
    'Duo acoustique': 'musique',
    'Discours': 'protocole',
    'Soirée': 'autres',
    'Préparation': 'autres',
    'Arrivée des familles': 'accueil',
    'Baptême': 'protocole',
    'Photos de famille': 'photo',
    'Souvenirs et dragées': 'cadeaux',
    'Installation son & vidéo': 'technique',
    'Remise des badges': 'papeterie',
    'Café d’accueil': 'restauration',
    'Plénière d’ouverture': 'conferences',
    'Ateliers en groupes': 'conferences',
    'Table ronde': 'conferences',
    'Restitution collective': 'conferences',
    'Cocktail de clôture': 'restauration',
    'Démontage': 'logistique',
    'Montage de la scène': 'scene',
    'Accueil des équipes': 'accueil',
    'Discours de bienvenue': 'protocole',
    'Cocktail dînatoire': 'restauration',
    'Remise des prix': 'protocole',
    'Soirée DJ': 'musique',
    'Départ des navettes': 'transport',
    'Chargement': 'logistique',
    'Montage régie': 'technique',
    'Repas des équipes': 'restauration',
    'Balances': 'technique',
    'Contrôle lumières': 'technique',
    'Ouverture des portes': 'accueil',
    'Première partie': 'scene',
    'Concert': 'scene',
    'Montage du site': 'logistique',
    'Briefing bénévoles': 'logistique',
    'Ouverture du site': 'accueil',
    'Food trucks': 'restauration',
    'Concert découverte': 'scene',
    'Concert acoustique': 'scene',
    'DJ set': 'musique',
    'Tête d’affiche': 'scene',
    'Deuxième journée': 'autres',
    'Reportage photo': 'photo',
    'Discours inaugural': 'protocole',
    'Découpe du ruban': 'protocole',
    'Visite guidée': 'exposition',
    'Accrochage': 'exposition',
    'Éclairage': 'exposition',
    'Ouverture de la galerie': 'exposition',
    'Parole aux artistes': 'scene',
    'Verre de l’amitié': 'restauration',
    'Balisage': 'sport',
    'Retrait des dossards': 'sport',
    'Échauffement': 'sport',
    'Course': 'sport',
    'Ravitaillement': 'restauration',
    'Ouverture du lieu': 'lieu',
    'Présentation': 'conferences',
    'Clôture': 'autres',
  };
  const seen = new Set();
  for (const format of formats) {
    for (const moment of format.library) {
      seen.add(moment.name);
      assert.equal(assign(moment.name), expected[moment.name], `${format.id}: ${moment.name}`);
    }
  }
  assert.deepEqual([...seen].sort(), Object.keys(expected).sort());
});
