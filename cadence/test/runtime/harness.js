import { createHash, randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { AsyncLocalStorage } from 'node:async_hooks';
import access from '../../api/access.js';
import day from '../../api/day.js';
import documents from '../../api/documents.js';
import events from '../../api/events.js';
import guests from '../../api/guests.js';
import music from '../../api/music.js';
import studio from '../../api/studio.js';
import contents from '../../api/contents.js';
import { runtime } from '../../server/runtime.js';
import { callHandler } from '../../server/worker-adapter.js';

const handlers = { access, day, documents, events, guests, music, studio, contents };
const state = { rows: {}, files: new Map(), quota: 'ok', loseUpdate: false, lastUpload: null };

function match(row, filters) {
  return filters.every(([column, value]) => {
    if (Array.isArray(value)) return value.includes(row[column]);
    if (value === null) return row[column] == null;
    return row[column] === value;
  });
}
function finish(table, op, filters, payload, single) {
  const rows = state.rows[table] || (state.rows[table] = []);
  if (op === 'insert' || op === 'upsert') {
    const saved = Array.isArray(payload) ? payload : [payload];
    rows.push(...saved.map((row) => ({ ...row })));
    const data = single ? rows.at(-1) : saved;
    return { data, error: null };
  }
  const found = rows.filter((row) => match(row, filters));
  if (op === 'delete') {
    state.rows[table] = rows.filter((row) => !match(row, filters));
    return { data: single ? found[0] || null : found, error: null };
  }
  if (op === 'update') {
    if (!found.length || state.loseUpdate) return { data: null, error: null };
    const saved = found.map((row) => Object.assign(row, payload));
    return { data: single ? saved[0] : saved, error: null };
  }
  return { data: single ? found[0] || null : found, error: null };
}
function query(table) {
  const filters = [];
  let op = 'select';
  let payload = null;
  const api = {
    select() { return api; },
    insert(row) { op = 'insert'; payload = row; return api; },
    update(row) { op = 'update'; payload = row; return api; },
    upsert(row) { op = 'upsert'; payload = row; return api; },
    delete() { op = 'delete'; return api; },
    eq(column, value) { filters.push([column, value]); return api; },
    is(column, value) { filters.push([column, value]); return api; },
    in(column, value) { filters.push([column, value]); return api; },
    order() { return api; },
    range() { return api; },
    maybeSingle() { return Promise.resolve(finish(table, op, filters, payload, true)); },
    single() { return Promise.resolve(finish(table, op, filters, payload, true)); },
    then(resolve, reject) { return Promise.resolve(finish(table, op, filters, payload, false)).then(resolve, reject); },
  };
  return api;
}
const fake = {
  auth: { getUser: async (token) => ({ data: { user: { id: token.startsWith('z')?'22222222-2222-4222-8222-222222222222':'11111111-1111-4111-8111-111111111111', user_metadata:{cadence_identity_v1:{name:'Carte privée',activity:'Saxophoniste'}} } }, error: null }) },
  rpc: async () => (state.quota === 'exceeded' ? { error: { code: 'P0001', message: 'quota' } } : { error: null }),
  from: query,
  storage: {
    from() {
      return {
        async upload(path, body) {
          state.lastUpload = { path, name: body?.constructor?.name || typeof body, byteLength: body?.byteLength ?? body?.length ?? null };
          state.files.set(path, body);
          return { error: null };
        },
        async download(path) {
          const body = state.files.get(path);
          const bytes = body instanceof Uint8Array ? body : new Uint8Array();
          return { data: new Blob([bytes]), error: null };
        },
        async list() { return { data: [], error: null }; },
        async remove() { return { error: null }; },
      };
    },
  },
};

function bodyKind(body) {
  try {
    new Request('https://cadence.invalid/', { method: 'POST', body });
    return 'accepted';
  } catch (error) {
    return error instanceof Error ? error.message : 'rejected';
  }
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/probe') {
      try {
        const sample = Buffer.from('aGVsbG8=', 'base64');
        const globalBuffer = typeof globalThis.Buffer === 'function' ? globalThis.Buffer.from('aGVsbG8=', 'base64') : null;
        const local = new AsyncLocalStorage();
        return Response.json({
          buffer: typeof Buffer,
          globalBuffer: typeof globalThis.Buffer,
          decoded: new TextDecoder().decode(sample),
          globalDecoded: globalBuffer ? new TextDecoder().decode(globalBuffer) : null,
          hash: createHash('sha256').update('cadence').digest('hex').slice(0, 12),
          uuid: randomUUID(),
          asyncLocal: await local.run('ok', async () => local.getStore()),
          runtimeStore: runtime.getStore() ? 'leaked' : 'empty',
          bufferBody: bodyKind(sample),
          bytesBody: bodyKind(new Uint8Array(sample)),
          blobBody: bodyKind(new Blob([sample])),
        });
      } catch (error) {
        return Response.json({ error: error instanceof Error ? error.stack : String(error) }, { status: 500 });
      }
    }
    if (url.pathname === '/setup' && request.method === 'POST') {
      const body = await request.json();
      state.rows = body.rows || {};
      state.files = new Map();
      state.quota = body.quota || 'ok';
      state.loseUpdate = body.loseUpdate === true;
      state.lastUpload = null;
      return Response.json({ ok: true });
    }
    if (url.pathname === '/debug') return Response.json({ lastUpload: state.lastUpload });
    const name = url.pathname.split('/')[2];
    const handler = handlers[name];
    if (!handler) return Response.json({ error: 'Introuvable.' }, { status: 404 });
    try {
      return await runtime.run({ env: {}, client: fake }, () => callHandler(handler, request));
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : 'Action impossible.' },
        { status: 500 },
      );
    }
  },
};
