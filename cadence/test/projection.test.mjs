import assert from 'node:assert/strict';
import test from 'node:test';
import { participantQueryAllowed, supportDraft, vendorLedger, visibleMissions } from '../server/projection.js';

const book = {
  currency: 'EUR',
  lines: [
    { id: 'a', name: 'Photo', provider: 'photo', stage: 'Réservé', final: 800, payments: [{ amount: 200, state: 'Payé', kind: 'Acompte' }] },
    { id: 'b', name: 'Traiteur', provider: 'repas', stage: 'Réservé', final: 4000, payments: [{ amount: 4000, state: 'Payé', kind: 'Solde' }] },
  ],
};

test('a vendor ledger never includes another vendor’s money', () => {
  const photo = vendorLedger(book, 'photo');
  assert.equal(photo.isolated, true);
  assert.deepEqual(photo.lines.map((line) => line.id), ['a']);
  assert.equal(photo.paid, 200);
  assert.equal(JSON.stringify(photo).includes('Traiteur'), false);
  assert.equal(JSON.stringify(photo).includes('4000'), false);
  const missing = vendorLedger(book, '');
  assert.equal(missing.lines.length, 0);
  assert.equal(missing.paid, 0);
});

test('missions stay with the person they were assigned to', () => {
  const tasks = [
    { id: '1', name: 'Accueil', assignee: 'lea', day: 0, done: false },
    { id: '2', name: 'Budget privé', assignee: 'orga', day: 0, done: false },
    { id: '3', name: 'Sans attribution', day: 0, done: false },
  ];
  assert.deepEqual(visibleMissions(tasks, { role: 'member', target: 'lea' }).map((task) => task.id), ['1']);
  assert.equal(visibleMissions(tasks, { role: 'member', target: '' }).length, 0);
  assert.equal(visibleMissions(tasks, { role: 'coordinator' }).length, 3);
});

test('a share link is never a participant grant', () => {
  assert.equal(participantQueryAllowed(new URLSearchParams('espace=participant&partage=abc')), false);
  assert.equal(participantQueryAllowed(new URLSearchParams('espace=participant&site=abc')), true);
});

test('a support draft keeps the guest list out and is not transmitted', () => {
  const draft = supportDraft(
    { title: 'Une journée au Domaine', date: '2027-06-20', venue: 'Domaine des Ormes', people: [{ name: 'Camille' }] },
    ['Menus', 'Liste des invités'],
  );
  assert.equal(draft.transmitted, false);
  assert.equal(draft.guests, null);
  assert.deepEqual(draft.kinds, ['Menus']);
  assert.equal(JSON.stringify(draft).includes('Camille'), false);
});
