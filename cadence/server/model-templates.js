import models from './event-models.js';
const byId = new Map(models.map(m=>[m.id,m]));
// An occasion is not a new event engine. Unmatched family occasions explicitly
// reuse the "Soirée privée" format; the original occasion remains in the ref.
export const occasionFormats = Object.freeze({mariage:'mariage',anniversaire:'anniversaire',naissance:'prive',fiancailles:'prive',bapteme:'bapteme',famille:'prive',noces:'prive',pacs:'prive',baby:'prive',retraite:'prive'});
export const generalEventFormats = Object.freeze(['festival','concert','seminaire','entreprise','inauguration','vernissage','sport','libre','prive']);
export function eventModel(id) { return typeof id==='string' ? byId.get(id) || null : null; }
export function templateOptions(id) {
  const model=eventModel(id);
  if (!model) return [];
  if (model.group==='invitations') return model.occasionIds.map(occasion=>({occasion,formatId:occasionFormats[occasion]})).filter(x=>x.formatId);
  if (id==='format-mariage') return [{occasion:'mariage',formatId:'mariage'}];
  if (id==='format-evenement') return generalEventFormats.map(formatId=>({occasion:formatId,formatId}));
  return [];
}
export function normalizeTemplate(input, formatId) {
  if (!input || typeof input!=='object' || Array.isArray(input)) return null;
  const model=eventModel(input.id);
  if (!model || input.version!==model.version || typeof input.occasion!=='string') return null;
  const match=templateOptions(model.id).find(x=>x.occasion===input.occasion);
  if (!match || (formatId!==undefined && match.formatId!==formatId)) return null;
  return {id:model.id,version:model.version,occasion:match.occasion};
}
// Project the approved descriptor into CADENCE's existing sections. Do not copy
// fictional stories, dates, guests, prices, coordinates or sample moments.
export function adaptTemplate(base, formatId, input, story='') {
  const template=normalizeTemplate(input,formatId);
  if (!template || typeof story!=='string' || story.length>2000) return null;
  const model=eventModel(template.id);
  const preferred=['cover'];
  for(const s of model.sections) {
    let section;
    if(s.kind==='programme-preview'||s.kind==='countdown') section='program';
    else if(s.kind==='gallery') section='gallery';
    else if(s.kind==='places-list'||s.page==='infos'||s.page==='carte') section='places';
    else if(s.kind==='text') {
      if(/transport|hébergement|tenue|pratique/i.test(s.name)) section='practical';
      else if(/présence|rsvp|répond/i.test(s.name)) section='rsvp';
      else section='story';
    }
    if(section&&!preferred.includes(section)) preferred.push(section);
  }
  const existing=new Map(base.sections.map(s=>[s.id,s]));
  const order=[...new Set([...preferred,...base.sections.map(s=>s.id)])];
  return {...base,template,story:story.trim(),sections:order.filter(id=>existing.has(id)).map(id=>({...existing.get(id)}))};
}
