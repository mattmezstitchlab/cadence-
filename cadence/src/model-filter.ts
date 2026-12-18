import type { OneModel } from '../server/one-catalogue.js';
import { templateOptions } from '../server/model-templates.js';
export type Intent = 'all'|'event'|'site'|'activity'|'shop';
const normalized=(value:string)=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('fr').trim();
const searchTerms=(value:string)=>normalized(value).split(/[^\p{Letter}\p{Number}]+/u).filter(t=>t.length>1);
export function matchesUniverse(model:OneModel,universe:string) {
  return !universe || model.universe===universe || model.occasionIds.includes(universe);
}
export function matchesIntent(model:OneModel,intent:Intent) {
  if(intent==='all') return true;
  if(intent==='event') return templateOptions(model.id).length>0;
  if(intent==='activity') return model.group==='metiers'||['professionnel','artiste','association','entreprise','culture'].includes(model.universe);
  if(intent==='shop') return model.universe==='boutique';
  return model.group!=='invitations'&&model.universe!=='boutique'&&templateOptions(model.id).length===0;
}
export function modelSearch(models:OneModel[],intent:Intent,universe:string,query:string,activity:string) {
  const tokens=searchTerms(query), activityTokens=searchTerms(activity);
  return models.filter(m=>matchesIntent(m,intent)&&matchesUniverse(m,universe))
    .map((m,index)=>{
      const name=normalized(m.name);
      const haystack=normalized([m.name,m.universe,m.family||'',m.keywords,m.description,...m.fields,...m.serviceSuggestions].join(' '));
      const score=activityTokens.reduce((n,t)=>n+(name.includes(t)?8:haystack.includes(t)?1:0),0);
      return {m,index,haystack,score};
    }).filter(x=>tokens.every(t=>x.haystack.includes(t))).sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.m);
}

const nonSiteShowcases=new Set(['modele-cadence-mariage','modele-cadence-evenements','modele-aime-union','format-document','format-support']);
const firstSites=['format-site','format-professionnel','format-mariage','format-portefeuille','format-evenement','format-artiste','format-boutique','format-association','format-tourisme','format-mini-site','format-entreprise','format-personnel'];
export function websiteCatalogue(models:OneModel[]){
 const priority=(id:string)=>{const index=firstSites.indexOf(id);return index<0?firstSites.length:index;};
 return models.filter(m=>!nonSiteShowcases.has(m.id)).sort((a,b)=>priority(a.id)-priority(b.id));
}
