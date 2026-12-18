// Private per-account library. The draft stores only references, never a copy
// of these records. No record is made public by linking it to a site.
export const contentSources=Object.freeze({services:'Services',products:'Produits',projects:'Projets',media:'Médias',resources:'Ressources',events:'Dates',people:'Personnes',places:'Lieux',organizations:'Organisations',needs:'Besoins',documents:'Documents'});
export const contentId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isContentSource=x=>typeof x==='string'&&Object.hasOwn(contentSources,x);
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const text=(x,max)=>typeof x==='string'&&x.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(x);
export function normalizeContent(input){
 if(!obj(input)||!isContentSource(input.source)||!text(input.title,120)||!input.title.trim()||!text(input.body,1000)||typeof input.archived!=='boolean')return null;
 return {source:input.source,title:input.title.trim(),body:input.body.trim(),archived:input.archived};
}
export function normalizeSharedLinks(input){
 if(!obj(input)||Object.keys(input).some(k=>!isContentSource(k)))return null;
 const links={};const seen=new Set();
 for(const [source,ids] of Object.entries(input)){
  if(!Array.isArray(ids)||ids.length>40)return null;
  const clean=[];
  for(const id of ids){
   if(typeof id!=='string'||!contentId.test(id))return null;
   const key=id.toLowerCase();if(seen.has(key))return null;
   seen.add(key);clean.push(key);
  }
  if(clean.length)links[source]=clean;
 }
 return seen.size<=80?links:null;
}
export function linkedIds(draft){
 return Object.values(draft.sharedCollections||{}).flat();
}
export function projectContent(row){
 return {id:row.id,source:row.source,title:row.title,body:row.body,archived:row.archived,revision:row.revision,updated_at:row.updated_at};
}
export const contentFields='id,source,title,body,archived,revision,updated_at';
export async function resolveSharedContent(db,ownerId,draft){
 const ids=linkedIds(draft);
 if(!ids.length)return {records:[],complete:true};
 const {data,error}=await db.from('cadence_content_library').select(contentFields).eq('owner_id',ownerId).in('id',ids);
 if(error)throw error;
 const byId=new Map((data||[]).map(r=>[r.id,r]));
 const records=[];
 for(const [source,links] of Object.entries(draft.sharedCollections||{})){
  for(const id of links){
   const item=byId.get(id);
   if(item&&item.source===source)records.push(projectContent(item));
  }
 }
 return {records,complete:records.length===ids.length};
}
// Single rendering adapter for every representation; local record IDs and
// shared IDs are namespaced in the view to avoid collisions. No duplication in storage.
export function collectionView(draft,source,records){
 const local=(draft.collections[source]||[]).filter(r=>r.visible).map(r=>({key:'local:'+r.id,id:r.id,title:r.title,body:r.body}));
 const byId=new Map(records.filter(r=>r.source===source&&!r.archived).map(r=>[r.id,r]));
 const shared=(draft.sharedCollections?.[source]||[]).flatMap(id=>{
  const r=byId.get(id);return r?[{key:'shared:'+r.id,id:r.id,title:r.title,body:r.body}]:[];
 });
 return [...local,...shared];
}
