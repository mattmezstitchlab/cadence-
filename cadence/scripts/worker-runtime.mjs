import { spawn } from 'node:child_process';
import { studioModel } from '../server/studio-document.js';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const root = new URL('..', import.meta.url);
const USER = '11111111-1111-4111-8111-111111111111';
const TOKEN = `${'a'.repeat(24)}.${'b'.repeat(24)}.${'c'.repeat(24)}`;
const book = {
  currency: 'EUR',
  categories: [{ id: 'divers', name: 'Divers', cap: null }],
  lines: [],
  journal: [],
  contacts: [],
  assignments: [],
  docs: [],
  routes: '',
  parking: '',
  address: '',
  waiting: [],
};
const event = {
  id: 'evt-1',
  workspace: USER,
  owner_id: USER,
  format_id: 'mariage',
  title: 'Essai',
  venue: 'Lieu',
  date: '2027-06-26',
  budget: 0,
  guests: 0,
  tracks: [{ id: 'prep', name: 'Préparatifs', icon: 'sparkles', color: 'peach' }],
  moments: [],
  providers: { items: [], book },
  tasks: [],
  share_key: null,
  revision: 1,
};
const plan = {
  format_id: 'mariage',
  title: 'Essai',
  venue: 'Lieu',
  date: '2027-06-26',
  budget: 0,
  guests: 0,
  tracks: event.tracks,
  moments: [],
  providers: [],
  tasks: [],
  book,
};
const accessRow = {
  id: '22222222-2222-4222-8222-222222222222',
  event_id: 'evt-1',
  name: 'Léa',
  role: 'coordinator',
  target: '',
  finance: false,
  place: true,
  needs: false,
  expires_at: '2027-06-26T00:00:00.000Z',
  revoked_at: null,
};

function start(args) {
  const child = spawn('npx', ['wrangler', 'dev', '--local', '--ip', '127.0.0.1', ...args], {
    cwd: new URL('.', root),
    env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });
  const closed = new Promise((resolve) => child.once('close', resolve));
  let log = '';
  child.stdout.on('data', (chunk) => { log += chunk; });
  child.stderr.on('data', (chunk) => { log += chunk; });
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(log.slice(-2000) || 'Wrangler did not start')), 40000);
    const watch = () => {
      if (/Ready on|localhost:|127\.0\.0\.1:/.test(log)) {
        clearTimeout(timer);
        resolve(log);
      }
    };
    child.stdout.on('data', watch);
    child.stderr.on('data', watch);
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`wrangler exited ${code}\n${log.slice(-2000)}`));
    });
  });
  return { child, closed, ready, log: () => log };
}
function signalTree(child, signal) {
  if (process.platform === 'win32') {
    child.kill(signal);
    return;
  }
  try {
    process.kill(-child.pid, signal);
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
}
async function stop({ child, closed }) {
  const force = setTimeout(() => signalTree(child, 'SIGKILL'), 5000);
  try {
    signalTree(child, 'SIGTERM');
    await closed;
  } finally {
    clearTimeout(force);
  }
}
async function json(url, options) {
  const response = await fetch(url, options);
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: response.status, type: response.headers.get('content-type') || '', body, text };
}
const auth = { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' };

const failures = [];
function check(name, condition, detail) {
  if (condition) console.log('ok', name);
  else {
    failures.push(name + (detail ? `: ${detail}` : ''));
    console.error('FAIL', name, detail || '');
  }
}

const config = readFileSync(new URL('./wrangler.jsonc', root), 'utf8');
check('workers.dev stays closed', /"workers_dev": false/.test(config));
check('no D1, R2 or KV', !/"d1_|"r2_|"kv_/.test(config));
check('API precedes assets', config.includes('"/api/*"'));

const harness = start(['--config', 'test/runtime/wrangler.jsonc', '--port', '8788']);
try {
  await harness.ready;
  const probe = await json('http://127.0.0.1:8788/probe');
  check('probe is JSON from workerd', probe.status === 200 && probe.type.includes('application/json'), JSON.stringify(probe.body));
  const caps = probe.body;
  check('Buffer decodes base64', caps.decoded === 'hello', JSON.stringify(caps));
  check('node:crypto runs', typeof caps.hash === 'string' && caps.hash.length === 12 && caps.uuid.includes('-'));
  check('AsyncLocalStorage is request-local', caps.asyncLocal === 'ok' && caps.runtimeStore === 'empty', JSON.stringify(caps));
  check('fetch accepts file bytes', [caps.bufferBody, caps.bytesBody, caps.blobBody].includes('accepted'), JSON.stringify(caps));
  console.log('probe', JSON.stringify(caps));

  await json('http://127.0.0.1:8788/setup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rows: { events: [event], event_access: [], event_seating: [{ event_id: 'evt-1', people: [], tables: [], journal: [], revision: 1 }] } }),
  });
  const uploaded = await json('http://127.0.0.1:8788/api/documents', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ eventId: 'evt-1', name: 'note.txt', type: 'text/plain', base64: 'aGVsbG8=' }),
  });
  check('document upload', uploaded.status === 201 && uploaded.body.size === 5 && uploaded.type.includes('json'), JSON.stringify(uploaded.body));
  const debug = await json('http://127.0.0.1:8788/debug');
  const fetched = await json('http://127.0.0.1:8788/api/documents?eventId=evt-1&id=' + uploaded.body.id, { headers: auth });
  check('document download round-trip', fetched.status === 200 && fetched.body.base64 === 'aGVsbG8=', JSON.stringify(fetched.body));
  const badFile = await json('http://127.0.0.1:8788/api/documents', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ eventId: 'evt-1', name: 'x', type: 'application/zip', base64: 'aGVsbG8=' }),
  });
  check('document rejection stays JSON', badFile.status === 400 && badFile.type.includes('json'), JSON.stringify(badFile.body));

  const created = await json('http://127.0.0.1:8788/api/access', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ eventId: 'evt-1', name: 'Léa', role: 'coordinator', finance: false, place: true, needs: false }),
  });
  check('access creation', created.status === 201 && created.body.expires_at && created.body.revoked_at === null, JSON.stringify(created.body));
  const listed = await json('http://127.0.0.1:8788/api/access?eventId=evt-1', { headers: auth });
  check('access list', listed.status === 200 && listed.body.access.length === 1 && Array.isArray(listed.body.tables), JSON.stringify(listed.body));
  const removed = await json('http://127.0.0.1:8788/api/access', {
    method: 'DELETE',
    headers: auth,
    body: JSON.stringify({ eventId: 'evt-1', id: created.body.id }),
  });
  check('access revocation', removed.status === 200 && removed.body.ok === true, JSON.stringify(removed.body));

  await json('http://127.0.0.1:8788/setup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      rows: {
        events: [event],
        event_access: [{ ...accessRow, expires_at: '2020-01-01T00:00:00.000Z' }],
        event_seating: [{ event_id: 'evt-1', people: [], tables: [], journal: [], revision: 1 }],
      },
    }),
  });
  const expired = await json('http://127.0.0.1:8788/api/day?equipe=' + accessRow.id);
  check('expired team link is JSON 403', expired.status === 403 && expired.type.includes('json'), JSON.stringify(expired.body));
  await json('http://127.0.0.1:8788/setup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rows: { events: [event], event_access: [accessRow], event_seating: [{ event_id: 'evt-1', people: [], tables: [], journal: [], revision: 1 }] } }),
  });
  const dayView = await json('http://127.0.0.1:8788/api/day?equipe=' + accessRow.id);
  check('live team link', dayView.status === 200 && dayView.body.role === 'coordinator' && dayView.body.version === '1:1', JSON.stringify(dayView.body));
  await json('http://127.0.0.1:8788/setup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ quota: 'exceeded', rows: { events: [event], event_access: [accessRow], event_seating: [] } }),
  });
  const limited = await json('http://127.0.0.1:8788/api/day?equipe=' + accessRow.id);
  check('team quota is JSON 429', limited.status === 429 && limited.type.includes('json'), JSON.stringify(limited.body));

  const vendorEvent = structuredClone(event);
  vendorEvent.providers.items = [
    { id: 'photo', name: 'Photo fixture', role: 'Photographe' },
    { id: 'food', name: 'PRIVATE_OTHER_VENDOR', role: 'Traiteur' },
  ];
  vendorEvent.providers.book.lines = [
    { id: 'line-photo', provider: 'photo', name: 'Photo fixture', stage: 'Réservé', final: 800, payments: [] },
    { id: 'line-food', provider: 'food', name: 'PRIVATE_OTHER_VENDOR', stage: 'Réservé', final: 4321, payments: [] },
  ];
  const vendor = { ...accessRow, role: 'vendor', target: 'photo', finance: true, place: false, needs: false, expires_at: '2099-01-01T00:00:00Z' };
  const vendorUrl = 'http://127.0.0.1:8788/api/day?equipe=' + vendor.id;
  const seedVendor = async (grant) => {
    const setup = await json('http://127.0.0.1:8788/setup', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rows: { events: [vendorEvent], event_access: [grant], event_seating: [] } }),
    });
    assert.equal(setup.status, 200);
  };
  await seedVendor(vendor);
  const own = await json(vendorUrl + '&target=food&role=admin');
  check('vendor HTTP projection ignores forged role and target', own.status === 200 && own.body.role === 'vendor' && own.body.finance?.lines?.length === 1 && own.body.finance.lines[0].id === 'line-photo' && !own.text.includes('PRIVATE_OTHER_VENDOR') && !own.text.includes('4321') && own.body.guests.length === 0 && own.body.docs.length === 0, JSON.stringify(own.body));
  const write = await json(vendorUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op: { type: 'task' } }) });
  check('vendor cannot write day operations', write.status === 403, JSON.stringify(write.body));
  await seedVendor({ ...vendor, finance: false });
  const noFinance = await json(vendorUrl);
  check('vendor without finance grant receives no finance', noFinance.status === 200 && noFinance.body.finance === null, JSON.stringify(noFinance.body));
  await seedVendor({ ...vendor, revoked_at: '2026-01-01T00:00:00Z' });
  const revoked = await json(vendorUrl);
  check('revoked vendor HTTP access denied', revoked.status === 403, JSON.stringify(revoked.body));

  const conflict = await json('http://127.0.0.1:8788/api/events', {
    method: 'PUT',
    headers: auth,
    body: JSON.stringify({ id: 'evt-1', revision: 4, event: plan }),
  });
  check('stale planning revision is JSON 409', conflict.status === 409 && conflict.type.includes('json'), JSON.stringify(conflict.body));
  await json('http://127.0.0.1:8788/setup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rows: { events: [structuredClone(event)] } }),
  });
  const saved = await json('http://127.0.0.1:8788/api/events', {
    method: 'PUT',
    headers: auth,
    body: JSON.stringify({ id: 'evt-1', revision: 1, event: plan }),
  });
  check('current planning revision is saved', saved.status === 200 && saved.body.revision === 2, JSON.stringify(saved.body));
  await json('http://127.0.0.1:8788/setup', {
    method:'POST', headers:{'content-type':'application/json'},
    body:JSON.stringify({rows:{events:[],expense_defaults:[{id:'divers',name:'Divers',pattern:''}]}}),
  });
  const template={id:'modele-cadence-mariage',version:'1.0.0',occasion:'mariage'};
  const draft={...plan,title:'Nouveau projet',book:{site:{template,story:'Présentation choisie',key:'forged',access:'link',coverPublished:true,passes:[{secret:'DONT_COPY'}]},private:'DONT_COPY'}};
  const createdTemplate=await json('http://127.0.0.1:8788/api/events',{method:'POST',headers:auth,body:JSON.stringify({event:draft})});
  check('template creates one private real event without copying arbitrary book data',createdTemplate.status===201&&createdTemplate.body.book?.site?.template?.id===template.id&&createdTemplate.body.book.site.story==='Présentation choisie'&&createdTemplate.body.book.site.access==='private'&&createdTemplate.body.book.site.key===null&&createdTemplate.body.book.site.coverPublished===false&&createdTemplate.body.book.site.passes.length===0&&!createdTemplate.text.includes('DONT_COPY'),JSON.stringify(createdTemplate.body));
  const reloadTemplate=await json('http://127.0.0.1:8788/api/events',{headers:auth});
  check('template origin and draft are persisted on reload',reloadTemplate.status===200&&reloadTemplate.body.length===1&&reloadTemplate.body[0].book.site.template.id===template.id,JSON.stringify(reloadTemplate.body));
  const badTemplate=await json('http://127.0.0.1:8788/api/events',{method:'POST',headers:auth,body:JSON.stringify({event:{...draft,format_id:'concert'}})});
  check('incompatible event template rejected',badTemplate.status===400,JSON.stringify(badTemplate.body));

  await json('http://127.0.0.1:8788/setup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      loseUpdate: true,
      rows: {
        events: [structuredClone(event)],
        event_access: [accessRow],
        event_seating: [{
          event_id: 'evt-1',
          revision: 3,
          tables: [{ id: 'table-1', name: 'Table 1' }],
          people: [{ id: 'guest-1', first: 'Camille', last: 'Martin', table: '', locked: false, status: 'confirmed' }],
          journal: [],
        }],
      },
    }),
  });
  const seat = await json('http://127.0.0.1:8788/api/day?equipe=' + accessRow.id, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      op: { id: '33333333-3333-4333-8333-333333333333', at: '2026-12-16T12:00:00.000Z', type: 'seat', target: 'guest-1', from: '', value: 'table-1' },
    }),
  });
  check('lost day revision is JSON 409', seat.status === 409 && seat.type.includes('json'), JSON.stringify(seat.body));
  await json('http://127.0.0.1:8788/setup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({rows:{cadence_studio_spaces:[]}})});
  const studioUrl='http://127.0.0.1:8788/api/studio';
  const studioMade=await json(studioUrl,{method:'POST',headers:auth,body:JSON.stringify({template:{id:'metier-musicien',version:'1.1.0'},reuseIdentity:true})});
  check('studio HTTP creates private source-based document',studioMade.status===201&&studioMade.body.draft.title==='Carte privée'&&studioMade.body.revision===1&&studioMade.body.template.id==='metier-musicien'&&!('owner_id' in studioMade.body),JSON.stringify(studioMade.body));
  const studioId=studioMade.body.id;
  const studioOther={...auth,authorization:'Bearer '+('z'.repeat(24))+'.'+('b'.repeat(24))+'.'+('c'.repeat(24))};
  const stranger=await json(studioUrl+'?id='+studioId,{headers:studioOther});
  check('studio HTTP rejects cross-account read',stranger.status===404);
  const studioSaved=await json(studioUrl,{method:'PUT',headers:auth,body:JSON.stringify({id:studioId,revision:1,draft:{...studioMade.body.draft,title:'Site enregistré'}})});
  check('studio HTTP saves revision',studioSaved.status===200&&studioSaved.body.revision===2&&studioSaved.body.draft.title==='Site enregistré');
  const studioReload=await json(studioUrl+'?id='+studioId,{headers:auth});
  check('studio HTTP reload returns persisted draft',studioReload.status===200&&studioReload.body.draft.title==='Site enregistré');
  const studioConflict=await json(studioUrl,{method:'PUT',headers:auth,body:JSON.stringify({id:studioId,revision:1,draft:studioMade.body.draft})});
  check('studio HTTP detects stale revision',studioConflict.status===409);
  const studioAnonymous=await json(studioUrl+'?id='+studioId);
  check('studio HTTP no anonymous document',studioAnonymous.status===401);
  await json('http://127.0.0.1:8788/setup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({rows:{cadence_studio_spaces:[],cadence_content_library:[],events:[event,{...event,id:'other-event',owner_id:'22222222-2222-4222-8222-222222222222'}]}})});
  const contentUrl='http://127.0.0.1:8788/api/contents';
  const record=await json(contentUrl,{method:'POST',headers:auth,body:JSON.stringify({source:'services',title:'Cocktail live',body:'Prestation originale',archived:false,owner_id:'FORGED'})});
  check('library HTTP creates one owned content record',record.status===201&&record.body.revision===1&&!('owner_id' in record.body),JSON.stringify(record.body));
  const otherLibrary=await json(contentUrl+'?source=services',{headers:studioOther});
  check('library HTTP protects contents across accounts',otherLibrary.status===200&&otherLibrary.body.items.length===0);
  const twoSites=[];
  for(const name of ['metier-musicien','format-site']){
    const version=name==='metier-musicien'?'1.1.0':'1.0.0';
    // Both model versions are from the source catalogue; derive exact version
    // using the imported catalogue in this test below.
    const realVersion=studioModel(name)?.version||version;
    const made=await json(studioUrl,{method:'POST',headers:auth,body:JSON.stringify({template:{id:name,version:realVersion},reuseIdentity:false})});
    check('library site fixture created '+name,made.status===201,JSON.stringify(made.body));twoSites.push(made.body);
  }
  for(const site of twoSites){
    const attached=await json(studioUrl,{method:'PUT',headers:auth,body:JSON.stringify({id:site.id,revision:1,draft:{...site.draft,sharedCollections:{services:[record.body.id]},linkedEventId:event.id}})});
    check('site HTTP links a single library ID and an owned native event',attached.status===200&&attached.body.sharedRecords[0]?.id===record.body.id&&attached.body.draft.collections.services.length===0,JSON.stringify(attached.body));
  }
  const unifiedIndex=await json(studioUrl,{headers:auth});
  check('unified private index lists original linked sites without draft or owner fields',unifiedIndex.status===200&&unifiedIndex.body.length===2&&unifiedIndex.body.every(row=>row.linkedEventId===event.id&&row.cover.startsWith('/images/one/')&&!('draft' in row)&&!('owner_id' in row)),JSON.stringify(unifiedIndex.body));
  const otherIndex=await json(studioUrl,{headers:studioOther});
  check('unified index stays within the authenticated owner',otherIndex.status===200&&otherIndex.body.length===0);
  const badLink=await json(studioUrl,{method:'PUT',headers:auth,body:JSON.stringify({id:twoSites[0].id,revision:2,draft:{...twoSites[0].draft,linkedEventId:'other-event'}})});
  check('site HTTP rejects another account event',badLink.status===400);
  const revised=await json(contentUrl,{method:'PUT',headers:auth,body:JSON.stringify({...record.body,title:'Cocktail et soirée'})});
  check('library HTTP edits the single source record',revised.status===200&&revised.body.revision===2);
  for(const site of twoSites){const latest=await json(studioUrl+'?id='+site.id,{headers:auth});check('shared update appears on reload without new site revision',latest.status===200&&latest.body.revision===2&&latest.body.sharedRecords[0]?.title==='Cocktail et soirée');}
  const foreign=await json(contentUrl,{method:'PUT',headers:studioOther,body:JSON.stringify({...revised.body,title:'FORGED'})});
  check('library HTTP cross-account update denied',foreign.status===404);
  const wrongSource=await json(studioUrl,{method:'PUT',headers:auth,body:JSON.stringify({id:twoSites[1].id,revision:2,draft:{...twoSites[1].draft,sharedCollections:{media:[record.body.id]}}})});
  check('site HTTP rejects wrong collection',wrongSource.status===400);
  const archived=await json(contentUrl,{method:'PUT',headers:auth,body:JSON.stringify({...revised.body,archived:true})});
  check('library HTTP archives without deleting references',archived.status===200&&archived.body.archived);
  const archivedSite=await json(studioUrl+'?id='+twoSites[0].id,{headers:auth});
  check('site HTTP receives archive state for private preview',archivedSite.status===200&&archivedSite.body.sharedRecords[0]?.archived===true&&archivedSite.body.draft.sharedCollections.services[0]===record.body.id);
  console.log('upload body', JSON.stringify(debug.body));
} finally {
  await stop(harness);
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}

const app = start(['--port', '8787']);
try {
  await app.ready;
  const page = await fetch('http://127.0.0.1:8787/inconnu');
  const pageType = page.headers.get('content-type') || '';
  const pageText = await page.text();
  check('SPA fallback stays outside the API', page.status === 200 && pageType.includes('text/html') && pageText.includes('id="root"'), pageType);
  const shell = await fetch('http://127.0.0.1:8787/cadence-worker.js');
  const shellType = shell.headers.get('content-type') || '';
  const shellText = await shell.text();
  check('offline worker is JavaScript', shell.ok && !shellType.includes('text/html') && shellText.includes("startsWith('/api/')"), shellType);
  const html = await (await fetch('http://127.0.0.1:8787/')).text();
  const asset = html.match(/\/assets\/[^"']+\.js/)?.[0];
  const assetResponse = asset ? await fetch('http://127.0.0.1:8787' + asset) : null;
  const assetType = assetResponse?.headers.get('content-type') || '';
  check('hashed asset is not the SPA shell', !!assetResponse?.ok && !assetType.includes('text/html'), asset + ' ' + assetType);
  const missing = await json('http://127.0.0.1:8787/api/inexistant');
  check('unknown API route is JSON 404', missing.status === 404 && missing.type.includes('json') && missing.body.error === 'Introuvable.');
  const broken = await json('http://127.0.0.1:8787/api/documents', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify({ eventId: 'evt-1' }),
  });
  check('unconfigured API error is JSON 500', broken.status === 500 && broken.type.includes('json') && !String(broken.text).includes('<html'), JSON.stringify(broken.body));
} finally {
  await stop(app);
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('worker runtime checks passed');
