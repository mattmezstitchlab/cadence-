import type { Format, Plan } from './model';
import type { StudioTemplate } from '../server/studio-document.js';

export type SpaceKind = 'event' | 'site' | 'activity' | 'shop';
export type SpaceFilter = 'all' | 'sites' | SpaceKind;
export type StudioSummary = {
  id:string; template:StudioTemplate; title:string; revision:number; updated_at:string;
  kind?:'site'|'activity'|'shop'; modelName?:string; cover?:string; linkedEventId?:string;
};
export type SpaceEntry = {
  key:string; id:string; engine:'event'|'studio'; kind:SpaceKind; title:string;
  description:string; cover:string; date?:string; venue?:string;
  linkedEvent?:{id:string;title:string}; linkedUnavailable?:boolean;
};
export const spaceLabels:Record<SpaceKind,string>={event:'Site événementiel',site:'Site',activity:'Site d’activité',shop:'Boutique vitrine'};
const normalize=(value:string)=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('fr').trim();

/** One read-only index over existing owned records. Never copies or creates records. */
export function assembleSpaces(plans:Plan[],formats:Pick<Format,'id'|'name'|'cover'>[],sites:StudioSummary[]):SpaceEntry[]{
 const events=new Map(plans.map(plan=>[plan.id,plan]));
 const knownFormats=new Map(formats.map(format=>[format.id,format]));
 const result:SpaceEntry[] = plans.map(p=>{
   const format=knownFormats.get(p.format_id);
   return {key:'event:'+p.id,id:p.id,engine:'event',kind:'event',title:p.title,description:format?.name||'Événement',cover:format?.cover||'',date:p.date,venue:p.venue};
 });
 for(const s of sites){
   const linked=s.linkedEventId?events.get(s.linkedEventId):undefined;
   result.push({key:'studio:'+s.id,id:s.id,engine:'studio',kind:s.kind==='activity'||s.kind==='shop'?s.kind:'site',title:s.title,description:s.modelName||'Site',cover:typeof s.cover==='string'&&/^\/images\/one\/[\w-]+\.webp$/.test(s.cover)?s.cover:'',...(linked?{linkedEvent:{id:linked.id,title:linked.title}}:s.linkedEventId?{linkedUnavailable:true}:{})});
 }
 return result.sort((a,b)=>a.title.localeCompare(b.title,'fr',{sensitivity:'base'})||a.key.localeCompare(b.key));
}
export function filterSpaces(spaces:SpaceEntry[],filter:SpaceFilter,query=''){
 const terms=normalize(query).split(/\s+/).filter(Boolean);
 return spaces.filter(s=>(filter==='all'||(filter==='sites'?s.engine==='studio':s.kind===filter))&&terms.every(term=>normalize([s.title,s.description,s.venue||'',spaceLabels[s.kind],s.linkedEvent?.title||''].join(' ')).includes(term)));
}

// Present linked CADENCE records through their website. Records stay in the event
// engine and explicit event searches still work.
export function websiteSpaces(spaces:SpaceEntry[]){
 const attached=new Set(spaces.flatMap(s=>s.linkedEvent?[s.linkedEvent.id]:[]));
 return spaces.filter(s=>s.engine!=='event'||!attached.has(s.id));
}
