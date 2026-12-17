import assert from 'node:assert/strict';
import test from 'node:test';
import { linkedPeople } from '../src/faces.ts';

test('a moment only shows the provider already linked to it', () => {
  const people = [
    { id: 'photo', name: 'Photo & vidéo' },
    { id: 'musique', name: 'Musique' },
  ];
  assert.deepEqual(linkedPeople(people, 'photo'), [people[0]]);
  assert.equal(linkedPeople(people, 'photo')[0], people[0]);
  assert.deepEqual(linkedPeople(people, ''), []);
  assert.deepEqual(linkedPeople(people, 'absent'), []);
});
