import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyApiHeaders } from '../server/http.js';
import { looksLikeJwt, publicAuthConfig } from '../server/identity.js';
import { accessLive, quotaBucket, shareOpen } from '../server/links.js';
import { callHandler } from '../server/worker-adapter.js';
import worker, { apiResponse, routes } from '../worker/index.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('organizer tokens are session JWTs, not the old device uuid', () => {
  assert.equal(looksLikeJwt('6c1d0c3e-1e4a-4f0e-9c1a-6d5e8a1b2c3d'), false);
  assert.equal(looksLikeJwt('aaa.bbb.ccc'), false);
  assert.equal(looksLikeJwt(`${'a'.repeat(20)}.${'b'.repeat(20)}.${'c'.repeat(20)}`), true);
});

test('public auth config never returns the service role', () => {
  const secret = 'service-role-secret';
  assert.equal(publicAuthConfig({ NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: secret, SUPABASE_SERVICE_ROLE_KEY: secret }), null);
  assert.equal(publicAuthConfig({ NEXT_PUBLIC_SUPABASE_URL: 'http://example.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon' }), null);
  assert.deepEqual(publicAuthConfig({ NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co/auth', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key' }), {
    url: 'https://example.supabase.co',
    anonKey: 'anon-key',
  });
});

test('the new publishable key is accepted and the secret key stays out of auth-config', async () => {
  const publishable = 'sb_publishable_example';
  const secret = 'sb_secret_example';
  const url = 'https://suscgxireorcihpppiiy.supabase.co';
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: publishable,
    SUPABASE_SERVICE_ROLE_KEY: secret,
  };
  assert.deepEqual(publicAuthConfig(env), { url, anonKey: publishable });
  assert.equal(publicAuthConfig({ ...env, NEXT_PUBLIC_SUPABASE_ANON_KEY: secret }), null);
  assert.equal(looksLikeJwt(publishable), false);
  assert.equal(looksLikeJwt(secret), false);
  const opened = await worker.fetch(new Request('https://cadence.local/api/auth-config'), env);
  assert.equal(opened.status, 200);
  const config = await opened.json();
  assert.deepEqual(config, { url, anonKey: publishable });
  const refused = await worker.fetch(new Request('https://cadence.local/api/auth-config'), {
    ...env,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: secret,
  });
  assert.equal(refused.status, 503);

  const { runWithEnv } = await import('../api/db-client.js');
  const supabase = (await import('../api/db-client.js')).default;
  const seen = [];
  const previous = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    const headers = new Headers(options?.headers);
    seen.push({ apikey: headers.get('apikey'), authorization: headers.get('authorization') });
    return new Response('{}', { status: 401, headers: { 'content-type': 'application/json' } });
  };
  try {
    await runWithEnv(env, () => supabase.auth.getUser('aaaa.bbbb.cccc'));
  } finally {
    globalThis.fetch = previous;
  }
  assert.equal(seen.some((call) => call.apikey === secret && call.authorization === 'Bearer aaaa.bbbb.cccc'), true);
  assert.equal(seen.some((call) => call.apikey === publishable || call.authorization?.includes(publishable)), false);
});

test('a foreign origin is not reflected', async () => {
  const response = await callHandler((req, res) => {
    applyApiHeaders(req, res);
    res.status(200).json({ ok: true });
  }, new Request('https://cadence.example/api/events', { headers: { origin: 'https://evil.example', host: 'cadence.example' } }));
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  assert.equal(response.headers.get('content-type')?.includes('application/json'), true);
});

test('API routes stay JSON and are not the application shell', async () => {
  assert.deepEqual(Object.keys(routes).sort(), [
    '/api/access',
    '/api/contents',
    '/api/day',
    '/api/documents',
    '/api/events',
    '/api/formats',
    '/api/guests',
    '/api/music',
    '/api/site',
    '/api/studio',
  ]);
  const library = await callHandler(routes['/api/contents'], new Request('https://cadence.example/api/contents?source=services'));
  assert.equal(library.status,401);
  assert.match(library.headers.get('content-type'), /application\/json/);
  const studio = await callHandler(routes['/api/studio'], new Request('https://cadence.example/api/studio'));
  assert.equal(studio.status,401);
  assert.match(studio.headers.get('content-type'), /application\/json/);
  const missing = apiResponse(404, 'Introuvable.');
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: 'Introuvable.' });
  assert.equal(missing.headers.get('content-type')?.includes('text/html'), false);
});

test('the organizer Worker preserves its existing public-site API route', async () => {
  assert.equal(typeof routes['/api/site'], 'function');
  assert.match(read('../api/site.js'), /eventByKey/);
  assert.match(read('../api/site.js'), /present\(event\)/);
  assert.match(read('../worker/index.js'), /['"]\/api\/site['"]:\s*site/);

  const response = await worker.fetch(new Request('https://cadence.example/api/site'), {});
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: 'Configuration Supabase incomplète.' });
});

test('event isolation is bound to the authenticated user', () => {
  const events = read('../api/events.js');
  const guests = read('../api/guests.js');
  const operations = read('../server/operations.js');
  for (const source of [events, guests, operations]) assert.match(source, /owner_id', user\.id/);
  assert.doesNotMatch(events, /hash\(token\)/);
});

test('shared links expire, revoke and stay bounded', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  assert.equal(shareOpen({ share_key: 'k', share_expires_at: null }, now), false);
  assert.equal(shareOpen({ share_key: 'k', share_expires_at: '2026-12-17T00:00:00Z' }, now), true);
  assert.equal(accessLive({ revoked_at: '2026-12-16T00:00:00Z', expires_at: '2026-12-20T00:00:00Z' }, now), false);
  assert.equal(quotaBucket('partage', 'k', '203.0.113.5').startsWith('partage:k:203.0.113.5'), true);
});

test('the service worker does not cache API calls', () => {
  assert.match(read('../public/cadence-worker.js'), /pathname\.startsWith\('\/api\/'\)/);
});

test('Cloudflare config keeps secrets out of the repository', () => {
  const wrangler = read('../wrangler.jsonc');
  assert.match(wrangler, /nodejs_compat/);
  assert.match(wrangler, /\/api\/\*/);
  assert.match(wrangler, /"workers_dev": false/);
  assert.match(wrangler, /"preview_urls": false/);
  assert.match(wrangler, /"keep_vars": true/);
  assert.equal(/"d1_|"r2_|"kv_/.test(wrangler), false);
  assert.equal(wrangler.includes('SUPABASE_SERVICE_ROLE_KEY'), false);
  assert.equal(read('../.dev.vars.example').includes('sb_secret_'), false);
  assert.equal(read('../src/session.ts').includes('SUPABASE_SERVICE_ROLE_KEY'), false);
});
