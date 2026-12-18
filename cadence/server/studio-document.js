import catalogue from './one-catalogue.js';
import { eventModel } from './model-templates.js';
import { contentSources, normalizeSharedLinks } from './shared-content.js';

// Adapter of the ONE document concepts (pages, blocks, collection sources).
// Source: aimeoneok@933bf8e, src/components/editor/editing.ts and Collections.tsx.
// No source demo records, publication states, credentials or account store are copied.
export const collectionLabels = contentSources;
export const studioModels = catalogue.models.filter(m=>!eventModel(m.id));
const byId = new Map(studioModels.map(m=>[m.id,m]));
const kinds = ['text','collection','programme-preview','dial','territory-grid','discovery'];
export const studioModel = id => typeof id==='string' ? byId.get(id)||null : null;
const obj = x => x && typeof x==='object' && !Array.isArray(x);
const safeId = x => typeof x==='string' && /^[a-zA-Z0-9_:-]{1,90}$/.test(x);
const validText = (x,max) => typeof x==='string' && x.length<=max && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(x);
const text = (x,max) => validText(x,max)?x.trim():'';
const label = (x,max) => validText(x,max)&&!!x.trim();
const unique = xs => new Set(xs.map(x=>x.id)).size===xs.length;
const sourceOf = s => s.source || (['programme-preview','dial','discovery'].includes(s.kind)?'events':s.kind==='territory-grid'?'places':'');
export function studioTemplate(ref) {
 const m = obj(ref)&&studioModel(ref.id);
 return m && m.version===ref.version ? {id:m.id,version:m.version}:null;
}
export function createStudioDraft(ref, card={}) {
 const template=studioTemplate(ref);
 if(!template)return null;
 const m=studioModel(template.id);
 const pages=m.pages.map(p=>({id:p.id,name:p.name,visible:true}));
 const sections=m.sections.map((s,i)=>({id:'s-'+(i+1),page:s.page,kind:s.kind,source:sourceOf(s),heading:s.name,body:'',visible:true,layout:'list'}));
 // Dedicated collection pages are views of the same records as homepage blocks.
 for(const p of pages){
   const source=p.id.startsWith('collection:')?p.id.slice(11):p.id==='programmation'?'events':p.id==='carte'?'places':'';
   if(!sections.some(s=>s.page===p.id)){
      const collection=Object.hasOwn(collectionLabels,source);
      sections.push({id:'s-'+(sections.length+1),page:p.id,kind:collection?'collection':'text',source:collection?source:'',heading:p.name,body:'',visible:true,layout:'list'});
   }
 }
 const collections=Object.fromEntries(Object.keys(collectionLabels).map(k=>[k,[]]));
 return {schema:1,title:text(card?.name,90)||m.name,subtitle:[text(card?.activity,100),text(card?.city,80)].filter(Boolean).join(' · '),intro:text(card?.bio,300),cover:true,accent:'#242424',pages,sections,collections};
}
export function normalizeStudioDraft(draft) {
 if(!obj(draft)||draft.schema!==1||!label(draft.title,100)||!validText(draft.subtitle,200)||!validText(draft.intro,3000)||typeof draft.cover!=='boolean'||typeof draft.accent!=='string'||!/^#[0-9a-f]{6}$/i.test(draft.accent))return null;
 const {pages,sections,collections}=draft;
 if(!Array.isArray(pages)||!pages.length||pages.length>12||!pages.every(p=>obj(p)&&safeId(p.id)&&label(p.name,90)&&typeof p.visible==='boolean')||!unique(pages)||!pages.some(p=>p.visible))return null;
 if(!Array.isArray(sections)||sections.length>72||!sections.every(s=>obj(s)&&safeId(s.id)&&pages.some(p=>p.id===s.page)&&kinds.includes(s.kind)&&validText(s.heading,100)&&validText(s.body,3000)&&typeof s.visible==='boolean'&&['list','grid'].includes(s.layout)&&typeof s.source==='string'&&(s.kind==='text'?s.source==='':Object.hasOwn(collectionLabels,s.source)))||!unique(sections))return null;
 if(!obj(collections)||Object.keys(collections).length!==Object.keys(collectionLabels).length)return null;
 const clean={};
 for(const k of Object.keys(collectionLabels)){
  const records=collections[k];
  if(!Array.isArray(records)||records.length>40||!records.every(r=>obj(r)&&safeId(r.id)&&label(r.title,120)&&validText(r.body,1000)&&typeof r.visible==='boolean')||!unique(records))return null;
  clean[k]=records.map(r=>({id:r.id,title:r.title.trim(),body:r.body.trim(),visible:r.visible}));
 }
 const shared=draft.sharedCollections===undefined?undefined:normalizeSharedLinks(draft.sharedCollections);
 if(shared===null)return null;
 if(draft.linkedEventId!==undefined&&(typeof draft.linkedEventId!=='string'||(draft.linkedEventId!==''&&!/^[A-Za-z0-9_-]{1,80}$/.test(draft.linkedEventId))))return null;
 const normalized={schema:1,title:draft.title.trim(),subtitle:draft.subtitle.trim(),intro:draft.intro.trim(),cover:draft.cover,accent:draft.accent.toLowerCase(),pages:pages.map(p=>({id:p.id,name:p.name.trim(),visible:p.visible})),sections:sections.map(s=>({id:s.id,page:s.page,kind:s.kind,source:s.source,heading:s.heading.trim(),body:s.body.trim(),visible:s.visible,layout:s.layout})),collections:clean,...(shared===undefined?{}:{sharedCollections:shared}),...(draft.linkedEventId===undefined?{}:{linkedEventId:draft.linkedEventId})};
 return new TextEncoder().encode(JSON.stringify(normalized)).length<=150000 ? normalized:null;
}
