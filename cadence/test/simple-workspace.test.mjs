import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = name => readFileSync(new URL('../src/'+name, import.meta.url), 'utf8');

test('private workspace uses the contextual tools instead of duplicate header navigation', () => {
  const ui = source('ui.tsx');
  const app = source('App.tsx');
  const dock = source('OneDock.tsx');
  assert.match(ui, /active && !readOnly && !spaces && \(\s*<nav className="nav-tabs"/);
  assert.match(dock, /function EventTools/);
  assert.match(dock, /eventCapabilities\.filter\(cap=>cap\.tab!==current\)/);
  assert.match(dock, /navigate\('communication'\)/);
  assert.match(dock, /onMe=\{\(\)=>go\('bureau'\)\}/);
  assert.match(app, /createBlank=\{\(\)=>open\(\{kind:'event',action:'create'\}\)\}/);
  assert.match(source('Minisite.tsx'), /EventTools current="site"/);
});

test('direct mini-site editing is opt-in and never appears in the guest view', () => {
  const visitor = source('SiteView.tsx');
  const editor = source('Minisite.tsx');
  assert.match(visitor, /if\(!onEdit\|\|!children\)return/);
  assert.equal((visitor.match(/onEdit=\{preview\?onEditSection:undefined\}/g)||[]).length,3);
  assert.equal((editor.match(/onEditSection=\{/g)||[]).length,1);
  const guestPreview = editor.slice(editor.indexOf('<dialog ref={previewDialog}'));
  assert.doesNotMatch(guestPreview, /onEditSection=\{/);
  const publicView = visitor.slice(visitor.indexOf('export function PublicSite'));
  assert.doesNotMatch(publicView, /onEditSection=\{/);
});

test('first card opens directly and existing identity can be edited without creating another space', () => {
  const card = source('Identity.tsx');
  assert.match(card, /setEditing\(!card\)/);
  assert.match(card, /identityFromExchange\(input\)/);
  assert.match(card, /saveAccountIdentity\(owner,fields,importId\)/);
  assert.match(card, /\(!card\|\|!hasSpaces\)/);
  assert.match(card, /<summary>Ville et présentation<\/summary>/);
});
