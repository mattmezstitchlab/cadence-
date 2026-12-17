import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decideRsvp, guardRevision, hashToken, projectSite, tokenOK } from '../server/site.js';
import { openPublic, publicConnectionString } from '../server/public-db.js';
import worker, { allowed, handleSite, isRsvpConflict } from '../worker/public.js';

const tokenA = 'a'.repeat(43);
const tokenB = 'b'.repeat(43);
const digestA = hashToken(tokenA);
const now = Date.parse('2026-06-01T00:00:00Z');
const siteKey = '11111111-1111-4111-8111-111111111111';
const connectionString = 'postgresql://cadence_public:local-only-password@db.example.test:5432/postgres?sslmode=require';
const lea = { id: 'g1', first: 'Léa', last: 'Martin', status: 'pending', email: 'lea@example.test', phone: '0601' };
const homonym = { id: 'g2', first: 'Léa', last: 'Martin', status: 'pending', email: 'autre@example.test', phone: '0602' };
const passes = [
  { guestId: 'g1', token: digestA, expiresAt: '2099-01-01T00:00:00.000Z', revokedAt: null },
  { guestId: 'g2', token: hashToken(tokenB), expiresAt: '2099-01-01T00:00:00.000Z', revokedAt: null },
];

function clientFactory({ role = 'cadence_public', connectError = null } = {}) {
  const clients = [];
  class FakeClient {
    constructor(config) {
      this.config = config;
      this.queries = [];
      this.closed = false;
      clients.push(this);
    }
    async connect() {
      if (connectError) throw connectError;
    }
    async query(sql, params = []) {
      this.queries.push({ sql, params });
      if (sql === 'select current_user as role') return { rows: [{ role }] };
      return { rows: [] };
    }
    async end() {
      this.closed = true;
    }
  }
  return { FakeClient, clients };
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
        key: siteKey,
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

test('Hyperdrive only accepts a dedicated PostgreSQL login; no API key or JWT fallback exists', async () => {
  assert.equal(publicConnectionString({ HYPERDRIVE: { connectionString } }), connectionString);
  assert.equal(publicConnectionString({ SUPABASE_PUBLIC_KEY: 'legacy-jwt' }), '');
  assert.equal(publicConnectionString({ SUPABASE_SERVICE_ROLE_KEY: 'not-used' }), '');
  assert.equal(publicConnectionString({ HYPERDRIVE: { connectionString: 'https://db.example.test' } }), '');
  assert.equal(publicConnectionString({ HYPERDRIVE: { connectionString: 'postgres://service_role:secret@db.example.test/postgres' } }), '');
  assert.equal(publicConnectionString({ HYPERDRIVE: { connectionString: 'postgres://anon:secret@db.example.test/postgres' } }), '');
  assert.equal(publicConnectionString({ HYPERDRIVE: { connectionString: 'postgres://cadence_public@db.example.test/postgres' } }), '');

  const accepted = clientFactory();
  const client = await openPublic({ HYPERDRIVE: { connectionString } }, accepted.FakeClient);
  assert.ok(client instanceof accepted.FakeClient);
  assert.equal(client.config.connectionString, connectionString);
  assert.equal(client.config.application_name, 'cadence-public');
  assert.equal(client.config.connectionTimeoutMillis, 5000);
  assert.equal(client.config.query_timeout, 8000);
  assert.deepEqual(client.queries, [{ sql: 'select current_user as role', params: [] }]);
  await client.end();

  const refused = clientFactory({ role: 'postgres' });
  assert.equal(await openPublic({ HYPERDRIVE: { connectionString } }, refused.FakeClient), null);
  assert.equal(refused.clients[0].closed, true);
  const broken = clientFactory({ connectError: new Error('connection refused') });
  await assert.rejects(() => openPublic({ HYPERDRIVE: { connectionString } }, broken.FakeClient), /connection refused/);
  assert.equal(broken.clients[0].closed, true);
});

test('the public worker only serves the mini-site and safely closes each PostgreSQL client', async () => {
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
  const unconfigured = await worker.fetch(new Request(`https://sites.example/api/site?key=${siteKey}`), {});
  assert.equal(unconfigured.status, 503);
  const nullAnswer = await worker.fetch(new Request('https://sites.example/api/site', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ key: siteKey, invite: tokenA, status: null }),
  }), {});
  assert.equal(nullAnswer.status, 400);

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

  const view = { title: 'Camille et Adrien', rsvp: true, greeting: 'Léa' };
  const readCalls = [];
  const readClient = {
    async query(sql, params) {
      readCalls.push({ sql, params });
      if (sql.includes('cadence_public_consume_quota')) return { rows: [{ hits: 1 }] };
      if (sql.includes('cadence_public_site')) return { rows: [{ view }] };
      throw new Error('unexpected SQL');
    },
    async end() { this.ended = true; },
  };
  const readResponse = await handleSite(
    new Request(`https://sites.example/api/site?key=${siteKey}&invite=${tokenA}`, {
      headers: { 'cf-connecting-ip': '203.0.113.5' },
    }),
    {},
    async () => readClient,
  );
  assert.equal(readResponse.status, 200);
  assert.deepEqual(await readResponse.json(), view);
  assert.deepEqual(readCalls[0].params, ['site-read', siteKey, '203.0.113.5']);
  assert.deepEqual(readCalls[1].params, [siteKey, tokenA]);
  assert.equal(readClient.ended, true);

  const writeCalls = [];
  const writeClient = {
    async query(sql, params) {
      writeCalls.push({ sql, params });
      if (sql.includes('cadence_public_consume_quota')) return { rows: [{ hits: 1 }] };
      if (sql.includes('cadence_public_rsvp')) return { rows: [{ result: { ok: true } }] };
      throw new Error('unexpected SQL');
    },
    async end() { this.ended = true; },
  };
  const writeResponse = await handleSite(new Request('https://sites.example/api/site', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.6' },
    body: JSON.stringify({ key: siteKey, invite: tokenA, status: 'confirmed' }),
  }), {}, async () => writeClient);
  assert.equal(writeResponse.status, 200);
  assert.deepEqual(await writeResponse.json(), { ok: true });
  assert.deepEqual(writeCalls[0].params, ['site-write', siteKey, '203.0.113.6']);
  assert.deepEqual(writeCalls[1].params, [siteKey, tokenA, 'confirmed']);
  assert.equal(writeClient.ended, true);

  let opened = false;
  const invalid = await handleSite(new Request('https://sites.example/api/site', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ key: siteKey, invite: tokenA, status: null }),
  }), {}, async () => {
    opened = true;
    return null;
  });
  assert.equal(invalid.status, 400);
  assert.equal(opened, false);
});

test('proposed SQL locks revocation while the public Worker stays isolated and the organizer API is preserved', () => {
  const sql = readFileSync(new URL('../migrations/proposed/0005_public_site.sql', import.meta.url), 'utf8');
  const publicSource = readFileSync(new URL('../worker/public.js', import.meta.url), 'utf8');
  const publicDb = readFileSync(new URL('../server/public-db.js', import.meta.url), 'utf8');
  const mainWorker = readFileSync(new URL('../worker/index.js', import.meta.url), 'utf8');
  const publicConfig = readFileSync(new URL('../wrangler.public.jsonc', import.meta.url), 'utf8');
  const organizerSite = readFileSync(new URL('../api/site.js', import.meta.url), 'utf8');
  assert.match(sql, /for update/i);
  assert.match(sql, /answer is null or answer not in/);
  assert.match(sql, /pass->>'expiresAt' is null/);
  assert.match(sql, /pg_catalog\.pg_input_is_valid/);
  assert.match(sql, /revoke temporary on database/i);
  assert.match(sql, /events_public_site_key_unique/);
  assert.match(sql, /cadence_public_consume_quota/);
  assert.match(sql, /scope_key not in \('site-read', 'site-write'\)/);
  assert.match(sql, /grant connect on database/i);
  assert.doesNotMatch(sql, /grant cadence_public to authenticator/i);
  assert.doesNotMatch(sql, /alter [^;]*owner to cadence_public/i);
  assert.doesNotMatch(sql, /grant usage on schema extensions to cadence_public/i);
  assert.match(sql, /moment->>'public' = 'true'/);
  assert.match(publicSource, /cadence_public_site/);
  assert.match(publicSource, /cadence_public_rsvp/);
  assert.match(publicSource, /cadence_public_consume_quota/);
  assert.doesNotMatch(publicSource, /service_role|SUPABASE_SERVICE_ROLE_KEY|db-client|createClient|HS256/i);
  assert.doesNotMatch(publicDb, /service_role|SUPABASE_SERVICE_ROLE_KEY|createClient|HS256/i);
  assert.match(publicDb, /current_user as role/);
  assert.match(publicConfig, /"binding": "HYPERDRIVE"/);
  assert.match(publicConfig, /REPLACE_WITH_HYPERDRIVE_CONFIG_ID/);
  assert.doesNotMatch(publicConfig, /service_role|SUPABASE_SERVICE_ROLE_KEY|SUPABASE_PUBLIC_KEY/i);
  assert.match(organizerSite, /import supabase from '\.\/db-client\.js'/);
  assert.match(organizerSite, /eventByKey/);
  assert.match(mainWorker, /['"]\/api\/site['"]:\s*site/);
  assert.match(mainWorker, /'\/api\/events'/);
});
