import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import catalogue from '../server/one-catalogue.js';
import {siteFamilies,familyModel} from '../src/site-families.ts';
import {previewActions,previewContent} from '../src/model-preview.ts';
const find=id=>catalogue.models.find(m=>m.id===id);
test('all six website screens show contextual visitor actions and catalogue sections',()=>{
 for(const family of siteFamilies){
  const model=familyModel(catalogue.models,family);
  const content=previewContent(family.id,model);
  assert.equal(content.title,model.name);
  assert.equal(content.description,model.description);
  assert.equal(content.actions.length,2);
  assert.ok(content.pages.length);
 }
 assert.deepEqual(previewActions('vitrine',find('format-professionnel')),['Demander un devis','Prendre rendez-vous']);
 assert.deepEqual(previewActions('portfolio',find('metier-musicien')),['Demander un devis','Vérifier la disponibilité']);
 assert.deepEqual(previewActions('event',find('modele-promesse')),['Confirmer ma présence','Voir le programme']);
});
test('preview identity uses existing public presentation fields without changing the model',()=>{
 const model=find('metier-musicien');
 const content=previewContent('portfolio',model,{name:'Matt Mez Sax',activity:'Saxophoniste',city:'Lille',bio:'Musique live'});
 assert.equal(content.title,'Matt Mez Sax');
 assert.equal(content.subtitle,'Saxophoniste · Lille');
 assert.equal(content.description,'Musique live');
 assert.equal(model.name,'Musicien / saxophoniste');
 assert.ok(content.pages.includes('Formules live'));
});
test('the restored devices are used in both galleries and preview actions are not transactional',()=>{
 const gallery=readFileSync(new URL('../src/OneGallery.tsx',import.meta.url),'utf8');
 const preview=readFileSync(new URL('../src/ModelPreview.tsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/model-preview.css',import.meta.url),'utf8');
 assert.match(gallery,/<ModelDevices model=\{model\} family=\{family\} card=\{card\}/);
 assert.match(gallery,/<ModelPreviewDetail model=\{selected\} family=\{selectedFamily\}/);
 assert.match(preview,/<Screen \{\.\.\.props\} mobile\/>/);
 assert.match(preview,/actions\.map\(\(action,i\)=><span/);
 assert.doesNotMatch(preview,/\b(fetch|request|window\.location|href=)/);
 assert.match(css,/@media\(max-width:700px\).*grid-template-columns:minmax\(0,1fr\)/);
});
