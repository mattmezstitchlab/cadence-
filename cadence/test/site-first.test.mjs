import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import catalogue from '../server/one-catalogue.js';
import { eventModel } from '../server/model-templates.js';
import { studioModel } from '../server/studio-document.js';
import { websiteCatalogue } from '../src/model-filter.ts';
import { modelHref,galleryModelId,galleryIntent,postAuthHref,isRootLanding } from '../src/landing-routing.js';
import { websiteSpaces } from '../src/space-index.ts';
const read=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8');

test('website-first catalogue excludes standalone tool showcases and presents real site models',()=>{
 const sites=websiteCatalogue(catalogue.models);
 assert.equal(sites[0].id,'format-site');
 assert.equal(sites.length,136);
 assert.ok(sites.every(m=>eventModel(m.id)||studioModel(m.id)));
 for(const id of ['modele-cadence-mariage','modele-cadence-evenements','modele-aime-union','format-document','format-support']) assert.ok(!sites.some(m=>m.id===id));
 assert.ok(sites.some(m=>m.id==='format-mariage'));
 assert.ok(sites.some(m=>m.id==='format-boutique'));
});
test('a chosen website model survives authentication without accepting redirects or creating anything',()=>{
 const id='format-site', route='modeles/m/'+id;
 const auth=new URL(modelHref(false,id),'https://cadence.invalid');
 assert.equal(auth.searchParams.get('destination'),route);
 assert.equal(modelHref(true,id),'/#'+route);
 assert.equal(galleryModelId('#/'+route),id);
 assert.equal(galleryIntent('#'+route),'all');
 assert.equal(postAuthHref(undefined,route),'/#'+route);
 assert.equal(isRootLanding('/','','#'+route),false);
 for(const bad of ['modeles/m/../evil','modeles/m/https://foreign.invalid','modeles/m/a/b','//foreign.invalid'])assert.equal(postAuthHref(undefined,bad),'/#bureau');
});
test('an associated event is represented by its site, but other events remain discoverable',()=>{
 const entries=[{engine:'event',id:'a'},{engine:'event',id:'b'},{engine:'studio',id:'x',linkedEvent:{id:'a'}}];
 assert.deepEqual(websiteSpaces(entries).map(s=>s.id),['b','x']);
 assert.equal(entries.length,3);
});
test('CADENCE is accessible from the site editor, uses saved owned records, and returns to the site',()=>{
 const studio=read('StudioSite.tsx'), app=read('App.tsx');
 assert.match(studio,/createEvent\(saveEventLink\)/);
 assert.match(studio,/draft:\{\.\.\.draft,linkedEventId:id\}/);
 assert.match(studio,/revision:stored.revision/);
 assert.match(studio,/EventTools navigate=\{tab=>visit\(linkedEvent.id,tab\)\}/);
 assert.match(app,/linkedCreation.current=done/);
 assert.match(app,/Retour à mon site/);
 assert.match(read('Landing.tsx'),/<PublicGallery publicMode/);
});
