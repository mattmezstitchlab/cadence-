import type { OneModel } from '../server/one-catalogue.js';
import { modelSearch, websiteCatalogue } from './model-filter.ts';

// Public catalogue: the six site purposes are the only top-level choices.
// Existing versioned compositions remain available as variants of a purpose.
export const siteFamilies = [
 {id:'vitrine',name:'Vitrine',base:'format-professionnel',description:'Présenter une activité'},
 {id:'portfolio',name:'Portfolio',base:'format-portefeuille',description:'Présenter des créations'},
 {id:'event',name:'Événement',base:'format-evenement',description:'Inviter et organiser'},
 {id:'boutique',name:'Boutique',base:'format-boutique',description:'Présenter des produits'},
 {id:'lieu',name:'Lieu',base:'format-tourisme',description:'Présenter un lieu'},
 {id:'collectif',name:'Collectif',base:'format-association',description:'Présenter une équipe ou une association'},
] as const;
export type SiteFamilyId = typeof siteFamilies[number]['id'];
export type SiteFamily = typeof siteFamilies[number];

const specificFamily:Record<string,SiteFamilyId> = {
 'format-professionnel':'vitrine','format-site':'vitrine','format-mini-site':'vitrine','format-personnel':'vitrine','format-personnalise':'vitrine',
 'format-portefeuille':'portfolio','format-artiste':'portfolio','format-cv':'portfolio',
 'format-evenement':'event','format-mariage':'event','format-boutique':'boutique',
 'format-tourisme':'lieu','format-territoire':'lieu','format-association':'collectif','format-entreprise':'collectif','format-culture':'collectif','format-collaboration':'collectif',
 'metier-photographe':'portfolio','metier-videaste':'portfolio','metier-dj':'portfolio','metier-architecte-interieur':'portfolio',
 'metier-lieu':'lieu','metier-chef':'lieu','metier-concierge':'lieu','metier-guide':'lieu','metier-hote':'lieu','metier-agent-immobilier':'lieu',
 'metier-commercant':'boutique','metier-producteur':'boutique','metier-patissier':'boutique','metier-bijoutier':'boutique','metier-robe':'boutique','metier-papetier':'boutique','metier-libraire':'boutique','metier-brocanteur':'boutique','metier-ceramiste':'boutique','metier-couturier':'boutique',
};
export function familyOf(model:OneModel):SiteFamilyId {
 const explicit=specificFamily[model.id];
 if(explicit)return explicit;
 if(model.group==='invitations')return 'event';
 if(model.universe==='artiste'||model.universe==='portefeuille'||model.universe==='cv')return 'portfolio';
 if(model.universe==='boutique')return 'boutique';
 if(model.universe==='tourisme'||model.universe==='territoire')return 'lieu';
 if(model.universe==='association'||model.universe==='culture'||model.universe==='collaboration')return 'collectif';
 return 'vitrine';
}
export function familyVariants(models:OneModel[],family:SiteFamilyId,query='',activity=''){
 return modelSearch(websiteCatalogue(models).filter(model=>familyOf(model)===family),'all','',query,activity);
}
const normalized=(value:string)=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('fr');
const common=new Set(['les','des','une','pour','avec','dans','sur','mon','mes','son','pro','professionnel','professionnelle']);
export function familyModel(models:OneModel[],family:SiteFamily,activity=''){
 const variants=familyVariants(models,family.id,'',activity);
 const words=normalized(activity).split(/[^\p{Letter}\p{Number}]+/u).filter(w=>w.length>=3&&!common.has(w));
 // Only automatically suggest an actual matching métier, never guess a private occasion.
 const relevant=family.id!=='event'&&words.length?variants.find(model=>model.group==='metiers'&&words.some(w=>normalized(model.name).includes(w))):undefined;
 return relevant||variants.find(model=>model.id===family.base)||null;
}
