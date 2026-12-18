import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import catalogue from '../server/one-catalogue.js';
import { studioModel } from '../server/studio-document.js';
import { templateOptions } from '../server/model-templates.js';
import { websiteCatalogue } from '../src/model-filter.ts';
import { siteFamilies,familyOf,familyVariants,familyModel } from '../src/site-families.ts';
import { modelHref,postAuthHref } from '../src/landing-routing.js';

test('six universal choices partition every existing website composition without deleting any',()=>{
 assert.deepEqual(siteFamilies.map(f=>f.id),['vitrine','portfolio','event','boutique','lieu','collectif']);
 const variants=siteFamilies.flatMap(f=>familyVariants(catalogue.models,f.id));
 assert.equal(variants.length,136);
 assert.equal(new Set(variants.map(m=>m.id)).size,136);
 assert.deepEqual(new Set(variants.map(m=>m.id)),new Set(websiteCatalogue(catalogue.models).map(m=>m.id)));
 for(const f of siteFamilies){
   const model=familyModel(catalogue.models,f);
   assert.equal(model.id,f.base);
   assert.equal(familyOf(model),f.id);
   assert.ok(studioModel(model.id)||templateOptions(model.id).length>0);
   assert.ok(existsSync(new URL('../public'+model.cover,import.meta.url)));
 }
});
test('a known métier suggests its own composition only inside the appropriate family',()=>{
 const portfolio=siteFamilies.find(f=>f.id==='portfolio');
 const vitrine=siteFamilies.find(f=>f.id==='vitrine');
 const event=siteFamilies.find(f=>f.id==='event');
 assert.equal(familyModel(catalogue.models,portfolio,'Saxophoniste').id,'metier-musicien');
 assert.equal(familyModel(catalogue.models,portfolio,'Photographe').id,'metier-photographe');
 assert.equal(familyModel(catalogue.models,vitrine,'Plombier').id,'metier-plombier');
 assert.equal(familyModel(catalogue.models,vitrine,'Saxophoniste').id,vitrine.base);
 assert.equal(familyModel(catalogue.models,event,'Saxophoniste').id,event.base);
 assert.equal(familyModel(catalogue.models,portfolio,'xyznonexistant').id,portfolio.base);
});
test('event styles and professional variants preserve exact template and format through login',()=>{
 const wedding=familyVariants(catalogue.models,'event','roseraie')[0];
 assert.equal(wedding.id,'modele-roseraie');
 assert.ok(templateOptions(wedding.id).some(o=>o.occasion==='mariage'));
 assert.ok(templateOptions(wedding.id).some(o=>o.occasion==='anniversaire'));
 assert.ok(templateOptions('format-evenement').some(o=>o.occasion==='concert'));
 const url=new URL(modelHref(false,wedding.id),'https://cadence.invalid');
 assert.equal(postAuthHref(undefined,url.searchParams.get('destination')),'/#modeles/m/'+wedding.id);
 assert.equal(familyVariants(catalogue.models,'portfolio','saxophoniste')[0].id,'metier-musicien');
});
test('gallery renders fixed family cards and exposes variants only inside the chosen model',()=>{
 const gallery=readFileSync(new URL('../src/OneGallery.tsx',import.meta.url),'utf8');
 assert.match(gallery,/siteFamilies\.map\(family=>/);
 assert.match(gallery,/<div className="one-grid universal-model-grid">/);
 assert.match(gallery,/<FamilyVariants family=\{selectedFamily\}/);
 assert.match(gallery,/modelHref\(connected,selected.id\)/);
 assert.match(gallery,/<summary>\{family.id==='event'\?'Changer d’ambiance':'Adapter à mon activité'\}<\/summary>/);
});
