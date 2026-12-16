import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { applyApiHeaders } from '../server/http.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const index = read('../index.html');
const forbidden = ['rrweb', 'designarena', 'jsdelivr', 'postMessage', 'element-picker', 'data-arena'];
for (const token of forbidden) assert.equal(index.includes(token), false, token);
assert.match(index, /script-src 'self'/);
assert.match(index, /type="module" src="\/src\/main\.tsx"/);

const formats = JSON.parse(read('../migrations/seeds/event_formats.json'));
assert.equal(formats.length, 12);
const schema = read('../migrations/0001_schema.sql');
const auth = read('../migrations/0002_auth_rls.sql');
for (const format of formats) {
  assert.equal(schema.includes(`'${format.id}'`), true, format.id);
  assert.equal(schema.includes(format.name), true, format.name);
  readFileSync(new URL('../public' + format.cover, import.meta.url));
}
assert.equal(schema.includes('insert into public.expense_defaults'), false);
assert.match(auth, /enable row level security/);
assert.match(auth, /No API writes this table yet/);

const example = read('../.env.example');
for (const key of ['NEXT_PUBLIC_SUPABASE_URL=', 'SUPABASE_SERVICE_ROLE_KEY=']) {
  assert.equal(example.includes(key), true, key);
}
assert.equal(/eyJ|sb_secret_|postgres:\/\//.test(example), false);
const pkg = JSON.parse(read('../package.json'));
assert.equal(pkg.dependencies['react-router-dom'], undefined);
assert.equal(pkg.dependencies['framer-motion'], undefined);
assert.match(read('../.gitignore'), /^uploads\/$/m);

function capture(headers) {
  const sent = new Map();
  applyApiHeaders({ headers }, { setHeader: (key, value) => sent.set(key.toLowerCase(), value) });
  return sent;
}
const same = capture({ origin: 'https://cadence.example', host: 'cadence.example' });
assert.equal(same.get('access-control-allow-origin'), 'https://cadence.example');
const evil = capture({ origin: 'https://evil.example', host: 'cadence.example' });
assert.equal(evil.has('access-control-allow-origin'), false);
const forwarded = capture({
  origin: 'https://cadence.example',
  'x-forwarded-host': 'cadence.example',
  host: 'internal.local',
});
assert.equal(forwarded.get('access-control-allow-origin'), 'https://cadence.example');
for (const value of same.values()) assert.equal(String(value).includes('*'), false);

const digest = createHash('sha256').update(read('../migrations/seeds/event_formats.json')).digest('hex');
assert.equal(digest, '923e23bc98562706f1f61b162fddbdb20037cf36e84f5ae41628cc634988ed7d');
console.log('release checks ok');
