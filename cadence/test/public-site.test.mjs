import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decideRsvp, guardRevision, hashToken, projectSite, tokenOK } from '../server/site.js';
import { openPublic } from '../server/public-db.js';
import worker, { allowed, isRsvpConflict } from '../worker/public.js';

const tokenA = 'a'.repeat(43);
const tokenB = 'b'.repeat(43);
const digestA = hashToken(tokenA);
const now = Date.parse('2026-06-01T00:00:00Z');
const lea = { id: 'g1', first: 'Léa', last: 'Martin', status: 'pending', email: 'lea@example.test', phone: '0601' };
const homonym = { id: 'g2', first: 'Léa', last: 'Martin', status: 'pending', email: 'autre@example.test', phone: '0602' };
const passes = [
  { guestId: 'g1', token: digestA, expiresAt: '2099-01-01T00:00:00.000Z', revokedAt: null },
  { guestId: 'g2', token: hashToken(tokenB), expiresAt: '2099-01-01T00:00:00.000Z', revokedAt: null },
];

function jwt(role) {
  const head = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ role })).toString('base64url');
  const sig = createHmac('sha256', 'test').update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

test('a token cannot impersonate another guest, even a homonym', () => {
  const people = [lea, homonym];
  const changed = decideRsvp(people, passes, tokenA, 'declined', now);
  assert.equal(changed.people[0].status, 'declined');
  assert.equal(changed.people[1].status, 'pending');
  assert.equal(changed.people[1].email, 'autre@example.test');
  assert.equal(changed.people.length, 2);
  const missing = decideRsvp(people, passes, 'c'.repeat(43), 'confirmed', now);
  assert.equal(missing.ok, false);
  assert.equal(missing.reason, 'invalid');
  assert.equal(decideRsvp(people, passes, tokenA, 'admin', now).reason, 'invalid');
});

test('expired, revoked and replayed tokens do not write twice or create guests', () => {
  const expired = decideRsvp([lea], [{ ...passes[0], expiresAt: '2000-01-01T00:00:00.000Z' }], tokenA, 'confirmed', now);
  assert.equal(expired.reason, 'expired');
  const revoked = decideRsvp([lea], [{ ...passes[0], revokedAt: '2026-05-01T00:00:00.000Z' }], tokenA, 'confirmed', now);
  assert.equal(revoked.reason, 'revoked');
  const first = decideRsvp([lea], passes, tokenA, 'confirmed', now);
  const replay = decideRsvp(first.people, passes, tokenA, 'confirmed', now);
  assert.equal(replay.unchanged, true);
  assert.equal(replay.people, undefined);
  const otherEvent = decideRsvp([lea], [], tokenA, 'confirmed', now);
  assert.equal(otherEvent.reason, 'invalid');
  const raced = guardRevision({ revision: 4, people: first.people }, 3, first.people);
  assert.equal(raced.conflict, true);
  assert.equal(tokenOK(tokenA), true);
  assert.equal(tokenOK('court'), false);
});

test('a private moment stays out of the public program and tokens stay out of the projection', () => {
  const event = {
    title: 'A',
    date: '2027-01-01',
    venue: 'Lieu',
    budget: 10,
    moments: [
      { name: 'Public', day: 0, start: 60, end: 120, place: 'Salle', public: true, notes: 'secret', cost: 80 },
      { name: 'Brief interne', day: 0, start: 10, end: 20, place: 'Régie', notes: 'privé' },
    ],
    providers: [{ name: 'Visible', role: 'Photo', directory: true, phone: '0600000000', email: 'a@b.c' }],
    book: {
      site: {
        key: '11111111-1111-4111-8111-111111111111',
        access: 'link',
        sections: [
          { id: 'program', visible: true },
          { id: 'team', visible: true },
          { id: 'rsvp', visible: true },
        ],
        story: '',
        practical: '',
        stay: '',
        links: [],
        pot: '',
        cover: '',
        gallery: [],
        passes,
        titleFont: 'serif',
        tone: 'paper',
      },
    },
  };
  const view = projectSite(event, {}, false);
  assert.deepEqual(view.program.map((moment) => moment.name), ['Public']);
  const encoded = JSON.stringify(view);
  assert.equal(encoded.includes(tokenA), false);
  assert.equal(encoded.includes(digestA), false);
  assert.equal(encoded.includes('Brief interne'), false);
  assert.equal(encoded.includes('0600000000'), false);
  assert.equal(encoded.includes('secret'), false);
});

test('public RSVP revision conflicts are returned as retryable conflicts', () => {
  assert.equal(isRsvpConflict({ code: '40001', message: 'serialization failure' }), true);
  assert.equal(isRsvpConflict({ message: 'conflict while saving RSVP' }), true);
  assert.equal(isRsvpConflict({ code: '23505', message: 'duplicate key' }), false);
});

test('the public worker refuses every route except the mini-site and its assets', async () => {
  for (const [method, path, ok] of [
    ['GET', '/api/site', true],
    ['POST', '/api/site', true],
    ['OPTIONS', '/api/site', true],
    ['PUT', '/api/site', false],
    ['GET', '/api/events', false],
    ['POST', '/api/guests', false],
    ['GET', '/api/documents', false],
    ['GET', '/api/auth-config', false],
    ['GET', '/cadence-worker.js', false],
    ['GET', '/', true],
    ['GET', '/images/mariage.webp', true],
    ['GET', '/assets/site.js', true],
    ['POST', '/', false],
  ]) assert.equal(allowed(method, path), ok, `${method} ${path}`);
  const denied = await worker.fetch(new Request('https://sites.example/api/events'), {});
  assert.equal(denied.status, 404);
  assert.equal(denied.headers.get('cache-control'), 'no-store');
  const unconfigured = await worker.fetch(new Request('https://sites.example/api/site?key=11111111-1111-4111-8111-111111111111'), {});
  assert.equal(unconfigured.status, 503);
  let assetsCalled = false;
  const page = await worker.fetch(new Request('https://sites.example/'), {
    ASSETS: {
      fetch: async (request) => {
        assetsCalled = true;
        assert.equal(new URL(request.url).pathname, '/site.html');
        return new Response('<html></html>', { headers: { 'content-type': 'text/html' } });
      },
    },
  });
  assert.equal(assetsCalled, true);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
  const service = jwt('service_role');
  const dedicated = jwt('cadence_public');
  assert.equal(openPublic({ NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLIC_KEY: service }), null);
  assert.equal(
    openPublic({
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_PUBLIC_KEY: dedicated,
      SUPABASE_SERVICE_ROLE_KEY: dedicated,
    }),
    null,
  );
  assert.equal(
    openPublic({ NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLIC_KEY: 'sb_secret_live' }),
    null,
  );
  assert.equal(
    openPublic({ NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLIC_KEY: 'sb_publishable_live' }),
    null,
  );
  assert.equal(openPublic({ NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLIC_KEY: jwt('anon') }), null);
  assert.equal(openPublic({ NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLIC_KEY: 'not-a-jwt' }), null);
  assert.ok(openPublic({ NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLIC_KEY: dedicated }));
  const sql = readFileSync(new URL('../migrations/proposed/0005_public_site.sql', import.meta.url), 'utf8');
  const workerSource = readFileSync(new URL('../worker/public.js', import.meta.url), 'utf8');
  const current = readFileSync(new URL('../worker/index.js', import.meta.url), 'utf8');
  assert.match(sql, /revokedAt/);
  assert.match(sql, /expiresAt/);
  assert.match(sql, /cadence_public/);
  assert.match(sql, /extensions\.digest/);
  assert.match(sql, /event_public_covers/);
  assert.match(sql, /search_path = ''/);
  assert.match(sql, /grant cadence_public to authenticator/);
  assert.match(sql, /errcode = '40001'/);
  assert.doesNotMatch(sql, /alter [^;]*owner to cadence_public/i);
  assert.doesNotMatch(sql, /grant usage on schema extensions to cadence_public/);
  assert.doesNotMatch(sql, /insert into public\.event_seating/i);
  assert.match(sql, /moment->>'public' = 'true'/);
  assert.match(workerSource, /site-read/);
  assert.match(workerSource, /site-write/);
  assert.doesNotMatch(workerSource, /db-client/);
  assert.match(current, /\/api\/events/);
  assert.doesNotMatch(current, /cadence_public_site/);
});
