import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { identityFromExchange, importedIdentityId, nextIdentity, storedIdentity, identityExchange, identityPresentation, validateIdentity } from '../src/identity.ts';
import { eventCapabilities } from '../src/capabilities.ts';
const id='d22027e1-9e45-4ddf-8db5-20ad595cbad1';
const created='2026-12-18T16:00:00.000Z',updated='2026-12-18T16:01:00.000Z';
const profile={name:'Artiste',activity:'Saxophoniste',city:'Lille',bio:'Musique pour événements'};
const val = (value,visibility='public')=>({value,visibility});
test('public POINT ZÉRO card import copies only allowed public presentation fields',()=>{
 const card={schema:'aime.universal-card',version:2,audience:'public',fields:{
  name:val('Artiste'),activity:val('Saxophoniste'),city:val('Lille','private'),bio:val('Texte','shared'),
  email:val('secret@example.org'),photo:val('data:image/jpeg;base64,abc'),permissions:val('admin')
 }};
 assert.deepEqual(identityFromExchange(card),{name:'Artiste',activity:'Saxophoniste',city:'',bio:''});
 assert.throws(()=>identityFromExchange({...card,audience:'studio'}));
 assert.throws(()=>identityFromExchange({...card,version:'2'}));
 assert.throws(()=>identityFromExchange({...card,fields:{name:val('A\u0000B')}}));
 assert.throws(()=>identityFromExchange({...card,fields:{name:val('A','private')}}));
});
test('card identity remains stable across updates; portable public format round trips',()=>{
 const first=nextIdentity(profile,null,id,created);
 const second=nextIdentity({...profile,city:'Tourcoing'},first,'ignored',updated);
 assert.equal(second.id,id);assert.equal(second.createdAt,created);assert.equal(second.updatedAt,updated);
 assert.deepEqual(storedIdentity(second),second);
 const exp=identityExchange(second);
 assert.equal(exp.cardId,id);assert.equal(exp.audience,'public');
 assert.equal(importedIdentityId(exp),id);
 assert.equal(importedIdentityId({...exp,cardId:'bad'}),undefined);
 assert.equal(importedIdentityId({...exp,audience:'studio'}),undefined);
 assert.deepEqual(exp.sections,{identity:['name','activity','city'],contents:['bio']});
 assert.deepEqual(identityFromExchange(exp),{...profile,city:'Tourcoing'});
 assert.equal(identityPresentation(second),'Artiste · Saxophoniste · Tourcoing\n\nMusique pour événements');
});
test('invalid input, credentials and arbitrary metadata never enter the portable card',()=>{
 assert.throws(()=>validateIdentity({...profile,bio:'api_key: something-secret'}));
 assert.throws(()=>validateIdentity({...profile,activity:'a'.repeat(101)}));
 assert.equal(storedIdentity({...profile,id:'not-a-card',createdAt:created,updatedAt:updated}),null);
 const clean=storedIdentity({...nextIdentity(profile,null,id,created),isAdmin:true,phone:'private'});
 assert.ok(!('isAdmin' in clean));assert.ok(!('phone' in clean));
 assert.equal(identityPresentation({...profile,email:'confidential@example.org'}).includes('confidential'),false);
});
test('capability registry points exclusively to existing CADENCE tabs, never another app or role',()=>{
 const ids=eventCapabilities.map(cap=>cap.id), tabs=eventCapabilities.map(cap=>cap.tab);
 assert.equal(new Set(ids).size,ids.length);
 assert.deepEqual(tabs,['site','planning','agenda','invites','prestataires','budget','taches']);
 const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
 for(const tab of tabs) assert.ok(app.includes("tab === '"+tab+"'"),tab);
 assert.ok(app.includes("tab === 'bureau' && !readOnly ? <Office"));
 assert.ok(app.includes("tab === 'site' && !readOnly"));
 const mini=readFileSync(new URL('../src/Minisite.tsx',import.meta.url),'utf8');
 assert.ok(mini.includes("setSite(current=>({...current,story:cardText}))"));
 assert.ok(!readFileSync(new URL('../src/identity-account.ts',import.meta.url),'utf8').includes('service_role'));
});
