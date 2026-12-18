import test from 'node:test';
import assert from 'node:assert/strict';
import { assembleSpaces,filterSpaces } from '../src/space-index.ts';
import { galleryIntent,galleryRoute,galleryHref,isRootLanding,postAuthHref,accountHref } from '../src/landing-routing.js';
const plans=[{id:'same',title:'Été en musique',date:'2027-06-26',venue:'Lille',format_id:'concert'}];
const formats=[{id:'concert',name:'Concert',cover:'/images/event-concert.jpg'}];
const sites=[
 {id:'same',template:{id:'metier-musicien',version:'1.1.0'},title:'Artiste',kind:'activity',modelName:'Musicien',cover:'/images/one/metier-musicien.webp',linkedEventId:'same'},
 {id:'shop',template:{id:'format-boutique',version:'1.0.0'},title:'Ma boutique',kind:'shop',modelName:'Boutique',cover:'https://untrusted.invalid/image',linkedEventId:'not-owned'},
 {id:'site',template:{id:'format-site',version:'1.0.0'},title:'Portfolio'}
];
test('one space index retains engine-specific identities, including identical ids, without copying private data',()=>{
 const spaces=assembleSpaces(plans,formats,sites);
 assert.equal(spaces.length,4);assert.equal(new Set(spaces.map(s=>s.key)).size,4);
 const activity=spaces.find(s=>s.key==='studio:same');
 assert.deepEqual(activity.linkedEvent,{id:'same',title:'Été en musique'});
 assert.equal(activity.cover,'/images/one/metier-musicien.webp');
 const shop=spaces.find(s=>s.kind==='shop');
 assert.equal(shop.cover,'');assert.equal(shop.linkedUnavailable,true);assert.ok(!('linkedEvent' in shop));
 assert.ok(!('draft' in activity));assert.ok(!('owner_id' in activity));
 assert.equal(spaces.find(s=>s.engine==='event').date,'2027-06-26');
 assert.equal(filterSpaces(spaces,'all','ete musique').length,2);
 assert.equal(filterSpaces(spaces,'event','lille').length,1);
 assert.equal(filterSpaces(spaces,'sites').length,3);
 assert.deepEqual(filterSpaces(spaces,'activity').map(s=>s.id),['same']);
 assert.equal(filterSpaces(spaces,'site').length,1);
 assert.equal(filterSpaces(spaces,'shop').length,1);
 assert.equal(filterSpaces(spaces,'all','inexistant').length,0);
 assert.equal(assembleSpaces(plans,formats,[]).length,1);
});
test('creation intent follows all allowed private routes and survives login, never accepts arbitrary destinations',()=>{
 for(const intent of ['all','site','activity','event','shop']){
  const route=galleryRoute(intent);
  assert.equal(galleryIntent('#/'+route),intent);
  assert.equal(isRootLanding('/','','#'+route),false);
  assert.equal(galleryHref(true,intent),'/#'+route);
  const url=new URL(galleryHref(false,intent),'https://cadence.invalid');
  assert.equal(url.searchParams.get('destination'),route);
  assert.equal(postAuthHref(undefined,route),'/#'+route);
 }
 for(const route of ['modeles/../../admin','https://foreign.invalid','//evil.invalid','modeles/unknown']){
  assert.equal(postAuthHref(undefined,route),'/#bureau');
  assert.equal(new URL(accountHref(undefined,route),'https://cadence.invalid').searchParams.has('destination'),false);
 }
});
