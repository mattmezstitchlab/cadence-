import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { studioModels,createStudioDraft,normalizeStudioDraft,studioTemplate } from '../server/studio-document.js';
import catalogue from '../server/one-catalogue.js';
import { eventModel } from '../server/model-templates.js';
import { isRootLanding } from '../src/landing-routing.js';
import handler from '../api/studio.js';
import { runtime } from '../server/runtime.js';
import { callHandler } from '../server/worker-adapter.js';

const model=studioModels.find(m=>m.id==='metier-musicien');
const ref={id:model.id,version:model.version};
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');

test('all 96 site models preserve source pages and sections, without any demo content',()=>{
 assert.equal(studioModels.length,96);
 for(const m of catalogue.models){
  const draft=createStudioDraft(m);
  if(eventModel(m.id)){assert.equal(draft,null);continue;}
  assert.ok(draft,m.id);
  assert.deepEqual(normalizeStudioDraft(draft),draft,m.id);
  assert.deepEqual(draft.pages.map(({id,name})=>({id,name})),m.pages);
  assert.deepEqual(draft.sections.slice(0,m.sections.length).map(({page,kind,heading})=>({page,kind,name:heading})),m.sections.map(({page,kind,name})=>({page,kind,name})));
  assert.ok(Object.values(draft.collections).every(rows=>rows.length===0));
  assert.equal(draft.intro,'');
 }
});
test('card prefill is deliberate; shared collection IDs survive a second representation',()=>{
 const d=createStudioDraft(ref,{name:'Matt Mez Sax',activity:'Saxophoniste',city:'Lille',bio:'Présentation',email:'private',token:'secret'});
 assert.equal(d.title,'Matt Mez Sax');assert.equal(d.subtitle,'Saxophoniste · Lille');
 assert.equal(d.intro,'Présentation');assert.equal(JSON.stringify(d).includes('private'),false);
 d.collections.services.push({id:'sax-live',title:'Cocktail',body:'',visible:true});
 const blocks=d.sections.filter(s=>s.source==='services');assert.ok(blocks.length>=3);
 blocks[0].layout='grid';const saved=normalizeStudioDraft(d);
 assert.ok(saved.sections.filter(s=>s.source==='services').length>=3);
 assert.deepEqual(saved.collections.services,[{id:'sax-live',title:'Cocktail',body:'',visible:true}]);
 assert.equal(studioTemplate({...ref,version:'fake'}),null);
});
test('schema rejects dangling references, forged kinds, invalid layout and strips authority fields',()=>{
 const d=createStudioDraft(ref);const clone=()=>structuredClone(d);
 for(const corrupt of [
  x=>x.sections[0].page='absent',x=>x.pages[0].id=x.pages[1].id,x=>x.pages.forEach(p=>p.visible=false),x=>x.sections[0].kind='script',
  x=>x.sections[1].source='private-key',x=>x.sections[0].layout='html',x=>x.title='',x=>x.accent='url(evil)',
  x=>x.collections.services=[{id:'x',title:'X',body:'a'.repeat(1001),visible:true}],
 ]){const x=clone();corrupt(x);assert.equal(normalizeStudioDraft(x),null);}
 const x=clone();x.owner_id='attacker';x.public=true;x.sections[0].html='<script>';x.collections.services.push({id:'a',title:'Test',body:'',visible:true,price:999,owner_id:'b'});
 const clean=normalizeStudioDraft(x);assert.ok(clean);
 assert.ok(!JSON.stringify(clean).includes('attacker'));assert.ok(!('public' in clean));assert.ok(!('html' in clean.sections[0]));assert.ok(!('price' in clean.collections.services[0]));
});
test('studio proposed migration: no direct access even from authenticated or public worker roles',async()=>{
 const db=await PGlite.create();
 try{
  await db.exec("create schema auth; create table auth.users(id uuid primary key); create role anon; create role authenticated; create role service_role bypassrls; create role cadence_public; grant usage on schema public to anon,authenticated,service_role,cadence_public;");
  await db.exec(read('../migrations/proposed/0006_studio_spaces.sql'));
  const r=await db.query("select relrowsecurity from pg_class where oid='public.cadence_studio_spaces'::regclass");
  assert.equal(r.rows[0].relrowsecurity,true);
  for(const role of ['anon','authenticated','cadence_public']){
   for(const priv of ['SELECT','INSERT','UPDATE','DELETE']){
    const q=await db.query('select has_table_privilege($1, $2, $3) as yes',[role,'public.cadence_studio_spaces',priv]);assert.equal(q.rows[0].yes,false,role+priv);
   }
  }
  assert.equal((await db.query("select has_table_privilege('service_role','public.cadence_studio_spaces','INSERT') as yes")).rows[0].yes,true);
 }finally{await db.close();}
});
test('private route is not a public landing or public worker API',()=>{
 assert.equal(isRootLanding('/','','#/studio'),false);
 assert.equal(isRootLanding('/','','#/studio/11111111-1111-4111-8111-111111111111'),false);
 assert.match(read('../src/App.tsx'),/tab==='studio' && !readOnly/);
 assert.match(read('../worker/index.js'),/'\/api\/studio': studio/);
 assert.doesNotMatch(read('../worker/public.js'),/api\/studio/);
});
test('real handler binds list, creation, updates and revision to the JWT user',async()=>{
 const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222';
 const tok=x=>x.repeat(24)+'.'+'b'.repeat(24)+'.'+'c'.repeat(24);
 const rows=[];let race=false;
 const client={auth:{getUser:async token=>({data:{user:{id:token===tok('a')?a:b,user_metadata:{cadence_identity_v1:{name:'Ma carte',activity:'Musicien'}}}}})},from:table=>{
  assert.equal(table,'cadence_studio_spaces');let filters=[],action='select',payload;
  const finish=single=>{let found=rows.filter(r=>filters.every(([k,v])=>r[k]===v));if(action==='insert'){rows.push(payload);found=[payload];}else if(action==='update'){if(race)found=[];found.forEach(r=>Object.assign(r,payload));}return {data:structuredClone(single?(found[0]||null):found),error:null};};
  const api={select:()=>api,eq:(k,v)=>{filters.push([k,v]);return api;},order:()=>api,range:()=>api,insert:x=>{action='insert';payload=x;return api;},update:x=>{action='update';payload=x;return api;},single:async()=>finish(true),maybeSingle:async()=>finish(true),then:(res,rej)=>Promise.resolve(finish(false)).then(res,rej)};return api;
 }};
 async function call(method,who,body,query=''){let res=await runtime.run({client},()=>callHandler(handler,new Request('https://cadence.test/api/studio'+query,{method,headers:who?{authorization:'Bearer '+tok(who),'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined})));return {status:res.status,body:await res.json()};}
 assert.equal((await call('GET',null)).status,401);
 const made=await call('POST','a',{template:ref,reuseIdentity:true,owner_id:b,draft:{title:'FORGED'}});
 assert.equal(made.status,201);const s=made.body;assert.equal(s.draft.title,'Ma carte');assert.equal(rows[0].owner_id,a);assert.ok(!('owner_id' in s));
 assert.equal((await call('GET','b',null,'?id='+s.id)).status,404);assert.deepEqual((await call('GET','b')).body,[]);
 assert.equal((await call('PUT','b',{id:s.id,revision:1,draft:s.draft})).status,404);
 s.draft.title='Mon nouveau nom';const updated=await call('PUT','a',{id:s.id,revision:1,draft:s.draft,template:{id:'evil'},owner_id:b});
 assert.equal(updated.status,200);assert.equal(updated.body.revision,2);assert.deepEqual(updated.body.template,ref);assert.equal(rows[0].owner_id,a);
 assert.equal((await call('GET','a',null,'?id='+s.id)).body.draft.title,'Mon nouveau nom');
 assert.equal((await call('PUT','a',{id:s.id,revision:1,draft:s.draft})).status,409);
 race=true;assert.equal((await call('PUT','a',{id:s.id,revision:2,draft:s.draft})).status,409);
 assert.equal((await call('POST','a',{template:{id:'fake',version:'1'},reuseIdentity:false})).status,400);
});
