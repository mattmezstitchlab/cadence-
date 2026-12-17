import { quotaBucket, quotaWindow } from '../server/links.js';
import { openPublic } from '../server/public-db.js';
import { READ_LIMIT, WRITE_LIMIT, uid as siteUid } from '../server/site.js';

const jsonHeaders = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'cdn-cache-control': 'no-store',
  'surrogate-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
};

function json(status, error) {
  return new Response(JSON.stringify({ error }), { status, headers: jsonHeaders });
}

export function isRsvpConflict(error) {
  return error?.code === '40001' || /conflict/i.test(String(error?.message || ''));
}

function allowedAsset(pathname) {
  return pathname === '/' || pathname === '/site.html' || pathname.startsWith('/assets/') || pathname.startsWith('/images/');
}

export function allowed(method, pathname) {
  if (pathname === '/api/site') return method === 'GET' || method === 'POST' || method === 'OPTIONS';
  if (pathname.startsWith('/api/') || pathname === '/cadence-worker.js') return false;
  if (method !== 'GET' && method !== 'HEAD') return false;
  return allowedAsset(pathname);
}

async function quota(client, request, scope, id, max) {
  const address = request.headers.get('cf-connecting-ip') || 'local';
  const { error } = await client.rpc('consume_quota', {
    bucket_key: quotaBucket(scope, id, address),
    window_start: quotaWindow(),
    max_hits: max,
  });
  if (!error) return null;
  const message = `${error.message || ''} ${error.details || ''}`;
  if (error.code === 'P0001' || message.includes('quota')) return json(429, 'Trop de demandes. Réessayez plus tard.');
  return json(503, 'Publication non configurée.');
}

async function siteApi(request, env) {
  const client = openPublic(env);
  if (!client) return json(503, 'Publication non configurée.');
  const url = new URL(request.url);
  const body = request.method === 'POST' ? await request.json().catch(() => null) : null;
  const key = request.method === 'GET' ? url.searchParams.get('key') : body?.key;
  const invite = request.method === 'GET' ? url.searchParams.get('invite') : body?.invite;
  const limited = await quota(
    client,
    request,
    request.method === 'GET' ? 'site-read' : 'site-write',
    siteUid(key) ? key : 'invalid',
    request.method === 'GET' ? READ_LIMIT : WRITE_LIMIT,
  );
  if (limited) return limited;
  if (!siteUid(key)) return json(404, 'Lien invalide.');
  if (request.method === 'GET') {
    const { data, error } = await client.rpc('cadence_public_site', { site_key: key, invite_token: invite || null });
    if (error || !data) return json(404, 'Lien invalide.');
    return new Response(JSON.stringify(data), { status: 200, headers: jsonHeaders });
  }
  const { data, error } = await client.rpc('cadence_public_rsvp', {
    site_key: key,
    invite_token: invite || '',
    answer: body?.status,
  });
  if (isRsvpConflict(error)) return json(409, 'Réponse en conflit. Réessayez.');
  if (error || !data?.ok) return json(404, 'Lien invalide.');
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: jsonHeaders });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    if (!allowed(method, url.pathname)) {
      return json(method === 'GET' || method === 'HEAD' || url.pathname.startsWith('/api/') ? 404 : 405, method === 'GET' || method === 'HEAD' || url.pathname.startsWith('/api/') ? 'Introuvable.' : 'Méthode non autorisée.');
    }
    if (url.pathname === '/api/site') {
      if (method === 'OPTIONS') return new Response(null, { status: 204, headers: jsonHeaders });
      return siteApi(request, env);
    }
    const assetUrl = new URL(request.url);
    if (assetUrl.pathname === '/') assetUrl.pathname = '/site.html';
    const asset = await env.ASSETS.fetch(new Request(assetUrl, request));
    const headers = new Headers(asset.headers);
    headers.set('x-content-type-options', 'nosniff');
    headers.set('referrer-policy', 'no-referrer');
    headers.set('x-frame-options', 'DENY');
    if (assetUrl.pathname === '/site.html') headers.set('cache-control', 'no-store');
    return new Response(asset.body, { status: asset.status, headers });
  },
};
