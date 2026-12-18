import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { createStudioDraft,normalizeStudioDraft } from '../server/studio-document.js';
import { collectionView,normalizeContent,normalizeSharedLinks,resolveSharedContent } from '../server/shared-content.js';
import { isRootLanding } from '../src/landing-routing.js';
import contents from '../api/contents.js';
import studio from '../api/studio.js';
import { runtime } from '../server/runtime.js';
import { callHandler } from '../server/worker-adapter.js';

const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222', rid='33333333-3333-4333-8333-333333333333';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const ref={id:'metier-musicien',version:'1.1.0'};
const draft=()=>createStudioDraft(ref);
test('shared reference contract rejects duplicates, invalid categories, oversized lists and embedded authority',()=>{
 assert.deepEqual(normalizeSharedLinks({services:[rid]}),{services:[rid]});
 for(const input of [{services:[rid,rid]},{services:[rid],media:[rid]},{fake:[rid]},{services:[{id:rid}]},{services:['other']},[],null])assert.equal(normalizeSharedLinks(input),null);
 assert.equal(normalizeStudioDraft({...draft(),linkedEventId:'../wrong'}),null);
 assert.equal(normalizeStudioDraft({...draft(),sharedCollections:{services:[rid,rid]}}),null);
 assert.deepEqual(normalizeContent({source:'services',title:' Concert ',body:'Texte',archived:false,owner_id:b,id:rid}),{source:'services',title:'Concert',body:'Texte',archived:false});
 assert.equal(normalizeContent({source:'services',title:'',body:'',archived:false}),null);
});
test('one record is rendered by several drafts, archive hides it and unlink preserves it',()=>{
 const first={...draft(),sharedCollections:{services:[rid]}};
 const second={...draft(),sharedCollections:{services:[rid]}};
 first.collections.services=[{id:rid,title:'Local',body:'',visible:true}];
 const row={id:rid,source:'services',title:'Cocktail',body:'Unique',archived:false};
 assert.deepEqual(collectionView(first,'services',[row]).map(x=>x.key),['local:'+rid,'shared:'+rid]);
 assert.equal(collectionView(second,'services',[row])[0].title,'Cocktail');
 assert.equal(collectionView(first,'media',[row]).length,0);
 row.title='Nouveau';assert.equal(collectionView(first,'services',[row])[1].title,'Nouveau');assert.equal(collectionView(second,'services',[row])[0].title,'Nouveau');
 row.archived=true;assert.equal(collectionView(first,'services',[row]).length,1);assert.equal(collectionView(second,'services',[row]).length,0);
 row.archived=false;second.sharedCollections.services=[];assert.equal(collectionView(second,'services',[row]).length,0);assert.equal(collectionView(first,'services',[row]).length,2);
});
test('private routes remain authenticated and never enter the public Worker',()=>{
 assert.equal(isRootLanding('/','','#/contenus'),false);
 assert.match(read('../src/App.tsx'),/tab==='contenus' && !readOnly/);
 assert.doesNotMatch(read('../worker/public.js'),/api\/contents|cadence_content_library/);
});

// Actual isolated PostgreSQL migrations + real API handlers with a SQL-backed
// minimal PostgREST-shaped test adapter. No external database, no network keys.
test('isolated DB: migrations, two accounts, linked sites, edits, archive, revision and native event ownership',async()=>{
 const db=await PGlite.create({extensions:{pgcrypto}});
 try{
  await db.exec(`create schema auth;create table auth.users(id uuid primary key);
  create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id text primary key,bucket_id text,name text);
  create role anon;create role authenticated;create role authenticator;create role service_role bypassrls;create role cadence_public;
  grant usage on schema public to anon,authenticated,service_role,cadence_public;`);
  for(const f of ['0001_schema.sql','0002_auth_rls.sql','0003_quotas.sql','0004_expense_defaults_v1.sql','proposed/0006_studio_spaces.sql','proposed/0007_content_library.sql'])await db.exec(read('../migrations/'+f));
  await db.query('insert into auth.users(id) values ($1),($2)',[a,b]);
  await db.query(`insert into public.events(id,workspace,format_id,title,date,tracks,moments,providers,tasks,owner_id) values ('own_event','a','mariage','Event','2027-01-01','[]','[]','[]','[]',$1),('other_event','b','mariage','Other','2027-01-01','[]','[]','[]','[]',$2)`,[a,b]);
  for(const role of ['anon','authenticated','cadence_public']){
   for(const table of ['cadence_content_library','cadence_studio_spaces']){
    for(const priv of ['SELECT','INSERT','UPDATE','DELETE']){
     const q=await db.query('select has_table_privilege($1,$2,$3) as yes',[role,'public.'+table,priv]);assert.equal(q.rows[0].yes,false);
    }
   }
  }
  assert.equal((await db.query("select relrowsecurity from pg_class where oid='public.cadence_content_library'::regclass")).rows[0].relrowsecurity,true);
  assert.equal((await db.query("select has_table_privilege('service_role','public.cadence_content_library','DELETE') as yes")).rows[0].yes,false);
  // Adapter validates identifiers and projects SQL values using parameterized queries.
  const allowed=new Set(['cadence_content_library','cadence_studio_spaces','events']);
  const columns=new Set(['id','owner_id','source','revision','updated_at','title','body','archived','draft','template']);
  const ident=x=>{assert.ok(columns.has(x),x);return '"'+x+'"';};
  const tok=x=>x.repeat(24)+'.'+'b'.repeat(24)+'.'+'c'.repeat(24);
  const client={auth:{getUser:async token=>({data:{user:{id:token===tok('a')?a:b}}})},from:table=>{
   assert.ok(allowed.has(table));let filters=[],action='select',payload,selection='*',orders=[],range;
   const finish=async single=>{
    const params=[];const param=v=>{params.push(v);return '$'+params.length;};
    const proj=selection==='*'?'*':selection.split(',').map(s=>s==='title:draft->>title'?"draft->>'title' as title":s==='linked_event_id:draft->>linkedEventId'?"draft->>'linkedEventId' as linked_event_id":ident(s)).join(',');
    let sql;
    if(action==='insert'){sql='insert into public.'+table+' ('+Object.keys(payload).map(ident).join(',')+') values ('+Object.values(payload).map(param).join(',')+') returning '+proj;}
    else{
     sql=action==='update'?'update public.'+table+' set '+Object.entries(payload).map(([k,v])=>ident(k)+'='+param(v)).join(','):'select '+proj+' from public.'+table;
     if(filters.length)sql+=' where '+filters.map(([k,v,kind])=>kind==='in'?ident(k)+' in ('+v.map(param).join(',')+')':ident(k)+'='+param(v)).join(' and ');
     if(action==='update')sql+=' returning '+proj;
     else{if(orders.length)sql+=' order by '+orders.map(([k,v])=>ident(k)+(v?' asc':' desc')).join(',');if(range)sql+=' limit '+param(range[1]-range[0]+1)+' offset '+param(range[0]);}
    }
    const result=await db.query(sql,params);return {data:single?(result.rows[0]||null):result.rows,error:null};
   };
   const api={select:s=>{selection=s;return api;},eq:(k,v)=>{filters.push([k,v]);return api;},in:(k,v)=>{filters.push([k,v,'in']);return api;},order:(k,o)=>{orders.push([k,o.ascending]);return api;},range:(x,y)=>{range=[x,y];return api;},insert:x=>{action='insert';payload=x;return api;},update:x=>{action='update';payload=x;return api;},single:()=>finish(true),maybeSingle:()=>finish(true),then:(res,rej)=>finish(false).then(res,rej)};return api;
  }};
  async function call(handler,method,who,query='',body){
   const response=await runtime.run({client},()=>callHandler(handler,new Request('https://cadence.test/api/test'+query,{method,headers:who?{authorization:'Bearer '+tok(who),'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined})));
   return {status:response.status,body:await response.json()};
  }
  assert.equal((await call(contents,'GET',null,'?source=services')).status,401);
  const record=await call(contents,'POST','a','',{source:'services',title:'Un seul service',body:'Description',archived:false,owner_id:b});
  assert.equal(record.status,201,JSON.stringify(record.body));const item=record.body;assert.ok(!('owner_id' in item));
  assert.deepEqual((await call(contents,'GET','b','?source=services')).body.items,[]);
  assert.equal((await call(contents,'PUT','b','',{...item,title:'FORGED'})).status,404);
  const sites=[];
  for(let n=0;n<2;n++){
   const created=await call(studio,'POST','a','',{template:ref,reuseIdentity:false});assert.equal(created.status,201);
   const s=created.body;
   const saved=await call(studio,'PUT','a','',{id:s.id,revision:1,draft:{...s.draft,sharedCollections:{services:[item.id]},linkedEventId:'own_event'}});
   assert.equal(saved.status,200,JSON.stringify(saved.body));sites.push(saved.body);assert.equal(saved.body.sharedRecords[0].id,item.id);
  }
  const foreign=await call(studio,'POST','b','',{template:ref,reuseIdentity:false});
  const index=await call(studio,'GET','a','');
  assert.equal(index.status,200);assert.equal(index.body.length,2);
  assert.ok(index.body.every(row=>row.linkedEventId==='own_event'&&row.modelName&&row.cover.startsWith('/images/one/')&&!('draft' in row)&&!('owner_id' in row)));
  const otherIndex=await call(studio,'GET','b','');
  assert.equal(otherIndex.status,200);assert.equal(otherIndex.body.length,1);
  assert.equal(otherIndex.body[0].linkedEventId,'');

  assert.equal((await call(studio,'PUT','b','',{id:foreign.body.id,revision:1,draft:{...foreign.body.draft,sharedCollections:{services:[item.id]}}})).status,400);
  assert.equal((await call(studio,'PUT','a','',{id:sites[0].id,revision:2,draft:{...sites[0].draft,linkedEventId:'other_event'}})).status,400);
  assert.equal((await call(studio,'PUT','a','',{id:sites[0].id,revision:2,draft:{...sites[0].draft,sharedCollections:{media:[item.id]}}})).status,400);
  const updated=await call(contents,'PUT','a','',{...item,title:'Service actualisé'});assert.equal(updated.status,200,JSON.stringify(updated.body));
  assert.equal((await call(contents,'PUT','a','',{...item,title:'Version perdue'})).status,409);
  for(const s of sites){
   const fresh=await call(studio,'GET','a','?id='+s.id);assert.equal(fresh.body.revision,2);assert.equal(fresh.body.sharedRecords[0].title,'Service actualisé');assert.equal(collectionView(fresh.body.draft,'services',fresh.body.sharedRecords)[0].title,'Service actualisé');
  }
  const archived=await call(contents,'PUT','a','',{...updated.body,archived:true});assert.equal(archived.status,200);
  const reload=await call(studio,'GET','a','?id='+sites[0].id);assert.deepEqual(collectionView(reload.body.draft,'services',reload.body.sharedRecords),[]);
  assert.equal(reload.body.draft.sharedCollections.services[0],item.id);
  const unlink=await call(studio,'PUT','a','',{id:sites[0].id,revision:2,draft:{...sites[0].draft,sharedCollections:{}}});assert.equal(unlink.status,200);
  assert.equal((await db.query('select count(*)::int as n from public.cadence_content_library')).rows[0].n,1);
  assert.equal((await db.query('select count(*)::int as n from public.events')).rows[0].n,2);
  assert.equal((await resolveSharedContent(client,b,sites[1].draft)).complete,false);
 }finally{await db.close();}
});
