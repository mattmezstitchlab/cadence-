import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import catalogue from '../server/one-catalogue.js';
import eventModels from '../server/event-models.js';
import { adaptTemplate, eventModel, normalizeTemplate, templateOptions } from '../server/model-templates.js';
import { defaultSite, projectSite, sanitizeSite } from '../server/site.js';
import { modelSearch } from '../src/model-filter.ts';
import { isRootLanding, accountHref, postAuthHref } from '../src/landing-routing.js';
const formats=JSON.parse(readFileSync(new URL('../migrations/seeds/event_formats.json',import.meta.url)));
test('approved ONE index keeps all identities, groups, universe contracts and exact local cover derivatives',()=>{
 assert.equal(catalogue.models.length,141);
 assert.equal(new Set(catalogue.models.map(m=>m.id)).size,141);
 assert.equal(catalogue.universes.length,28);
 assert.equal(new Set(catalogue.universes.map(u=>u.id)).size,28);
 assert.equal(catalogue.occasions.length,10);
 for(const [group,count] of [['invitations',43],['formats',19],['metiers',79]]) assert.equal(catalogue.models.filter(m=>m.group===group).length,count);
 for(const m of catalogue.models){
  assert.ok(catalogue.universes.some(u=>u.id===m.universe),m.id);
  assert.match(m.sourceCover,/^public\/photos\/cover-[\w-]+\.webp$/);
  assert.match(m.sourceCoverSha256,/^[a-f0-9]{64}$/);
  assert.equal(m.cover,'/images/one/'+m.id+'.webp');
  const bytes=readFileSync(new URL('../public'+m.cover,import.meta.url));
  assert.equal(bytes.subarray(8,12).toString(),'WEBP');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),m.coverSha256,m.id);
  assert.ok(m.pages.length&&m.sections.length&&m.instruments.length&&m.license&&m.version);
 }
});
test('all 45 adapted descriptors are a strict projection of the ONE source, not a second model catalogue',()=>{
 const compatible=catalogue.models.filter(m=>m.group==='invitations'||['format-mariage','format-evenement'].includes(m.id));
 assert.equal(compatible.length,45);
 assert.deepEqual(eventModels,compatible.map(m=>({id:m.id,name:m.name,version:m.version,cover:m.cover,group:m.group,style:m.style,occasionIds:m.occasionIds,sections:m.sections.map(s=>({kind:s.kind,page:s.page,name:s.name}))})));
 for(const m of catalogue.models){
  const options=templateOptions(m.id);
  assert.equal(options.length>0,compatible.includes(m));
  for(const opt of options){
   assert.ok(formats.some(f=>f.id===opt.formatId),opt.formatId);
   const ref={id:m.id,version:m.version,occasion:opt.occasion};
   assert.deepEqual(normalizeTemplate(ref,opt.formatId),ref);
   const draft=adaptTemplate(defaultSite(opt.formatId),opt.formatId,ref,'');
   const site=sanitizeSite(draft);
   assert.ok(site,m.id);assert.equal(site.access,'private');assert.equal(site.key,null);assert.equal(site.story,'');
   assert.equal(site.cover,'');assert.equal(site.coverPublished,false);assert.equal(site.passes.length,0);
   assert.equal(site.sections.length,defaultSite(opt.formatId).sections.length);
   assert.equal(new Set(site.sections.map(x=>x.id)).size,site.sections.length);
  }
 }
});
test('search and recommendations are based on real métier metadata, not on generated projects',()=>{
 assert.equal(modelSearch(catalogue.models,'all','','','').length,141);
 assert.equal(modelSearch(catalogue.models,'event','','','').length,45);
 assert.equal(modelSearch(catalogue.models,'all','anniversaire','','').length,43);
 assert.equal(modelSearch(catalogue.models,'all','','saxophoniste','')[0].id,'metier-musicien');
 assert.equal(modelSearch(catalogue.models,'all','','','Saxophoniste')[0].id,'metier-musicien');
 assert.ok(modelSearch(catalogue.models,'activity','','médiateur','').some(m=>m.id==='metier-mediateur-numerique'));
 assert.equal(modelSearch(catalogue.models,'shop','','','').some(m=>m.id==='format-boutique'),true);
 assert.equal(eventModel('metier-musicien'),null);
});
test('invalid template, arbitrary files and model/occasion mismatch fail closed; only private preview uses model cover',()=>{
 const model=eventModels[0],ref={id:model.id,version:model.version,occasion:'mariage'};
 assert.equal(normalizeTemplate({...ref,id:'../../secret'}),null);
 assert.equal(normalizeTemplate({...ref,version:'999'}),null);
 assert.equal(normalizeTemplate({...ref,occasion:'boutique'}),null);
 assert.equal(normalizeTemplate(ref,'concert'),null);
 const site=adaptTemplate(defaultSite('mariage'),'mariage',ref,'Présentation choisie');
 const view=projectSite({title:'Mon événement',date:'2027-06-26',book:{site}},{phase:'before',cover:'/images/event-mariage.jpg'},true);
 assert.equal(view.cover.fallback,model.cover);assert.equal(view.story,'Présentation choisie');
 assert.equal(projectSite({date:'2027-06-26',book:{site}},{},false),null);
 const publicSite={...site,access:'link',key:'11111111-1111-4111-8111-111111111111',live:'before'};
 const published=projectSite({date:'2027-06-26',book:{site:publicSite}},{cover:'/images/event-mariage.jpg'},false);
 assert.equal(published.cover.fallback,'/images/event-mariage.jpg');
 assert.ok(!('template' in published));
});
test('gallery routing is authenticated, valid login destination only, no automatic sample event copies',()=>{
 assert.equal(isRootLanding('/','','#modeles'),false);
 assert.equal(isRootLanding('/','','#/modeles'),false);
 assert.equal(postAuthHref(undefined,'modeles'),'/#modeles');
 assert.equal(postAuthHref('mariage','modeles'),'/?creation=mariage');
 assert.equal(postAuthHref(undefined,'https://bad.example'),'/#bureau');
 assert.equal(new URL(accountHref(undefined,'modeles'),'https://cadence.invalid').searchParams.get('destination'),'modeles');
 const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
 assert.ok(app.includes("tab === 'modeles' && !readOnly"));
 assert.ok(!app.includes('?init=1'));
});
