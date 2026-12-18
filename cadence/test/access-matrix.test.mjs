import assert from 'node:assert/strict';
import test from 'node:test';
import { allowed, canSee, capabilities, supportBrief } from '../src/access-matrix.js';

test('a guest never receives the budget, contracts or another guest’s private file', () => {
  for (const id of ['budget', 'contracts', 'payments', 'missions', 'contacts']) {
    assert.equal(canSee('guest', id), false, id);
    assert.equal(['denied', 'absent', 'to-build'].includes(allowed('guest', id)), true, id);
  }
});

test('a provider does not see other providers’ contracts or the guest list as a right', () => {
  assert.equal(canSee('provider', 'contracts'), false);
  assert.equal(canSee('provider', 'payments'), false);
  assert.equal(allowed('provider', 'budget'), 'denied');
});

test('the organizer keeps the existing desk and the guest reuses the minisite', () => {
  assert.equal(allowed('organizer', 'planning'), 'exists');
  assert.equal(allowed('guest', 'rsvp'), 'exists');
  assert.equal(allowed('guest', 'music'), 'exists');
  assert.equal(capabilities.some((item) => item.id === 'identity' && item.guest === 'to-build'), true);
});

test('a support brief stays local and refuses a real event', () => {
  const brief = supportBrief();
  assert.equal(brief.transmitted, false);
  assert.equal(brief.test, true);
  assert.match(brief.title, /ESSAI/);
  assert.throws(() => supportBrief({ test: false, title: 'Vrai mariage' }));
});
