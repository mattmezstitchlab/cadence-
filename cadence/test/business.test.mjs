import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { expenseStatements } from '../scripts/expense-defaults.mjs';
import { musicPatch, sharePatch } from '../server/links.js';

const formats = JSON.parse(readFileSync(new URL('../migrations/seeds/event_formats.json', import.meta.url), 'utf8'));

test('the twelve recovered event types stay intact', () => {
  assert.deepEqual(
    formats.map((format) => format.id),
    ['mariage', 'anniversaire', 'prive', 'bapteme', 'seminaire', 'entreprise', 'concert', 'festival', 'inauguration', 'vernissage', 'sport', 'libre'],
  );
});

test('a new share link expires and an old one is revoked by clearing the key', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  const created = sharePatch({ share_key: null, share_expires_at: null }, true, now);
  assert.equal(typeof created.share_key, 'string');
  assert.equal(Date.parse(created.share_expires_at) > now, true);
  const kept = sharePatch(created, true, now);
  assert.equal(kept.share_key, created.share_key);
  assert.deepEqual(sharePatch(created, false, now), { share_key: null, share_expires_at: null });
});

test('an expired music link is rotated instead of reused', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  const next = musicPatch({ guest_key: 'old', guest_expires_at: '2026-12-01T00:00:00Z' }, 'guest', true, now);
  assert.notEqual(next.guest_key, 'old');
  assert.equal(Date.parse(next.guest_expires_at) > now, true);
  assert.deepEqual(musicPatch({ dj_key: 'dj', dj_expires_at: '2026-12-20T00:00:00Z' }, 'dj', false, now), {
    dj_key: null,
    dj_expires_at: null,
  });
});

test('expense defaults are imported only from a real export', () => {
  assert.throws(() => expenseStatements([]), /Export vide/);
  assert.throws(() => expenseStatements([{ id: 'lieu', name: 'Lieu', position: 1 }]), /pattern/);
  const sql = expenseStatements([{ id: 'lieu', name: "Lieu d'accueil", pattern: 'lieu|salle', position: 1 }]);
  assert.match(sql, /insert into public\.expense_defaults/);
  assert.match(sql, /Lieu d''accueil/);
  assert.equal(readFileSync(new URL('../migrations/0001_schema.sql', import.meta.url), 'utf8').includes('insert into public.expense_defaults'), false);
});
