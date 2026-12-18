import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Search, CalendarDays, Globe, BriefcaseBusiness, ShoppingBag, LayoutGrid } from 'lucide-react';
import catalogue, { type OneModel } from '../server/one-catalogue.js';
import { eventModel, templateOptions, type TemplateRef } from '../server/model-templates.js';
import { readAccountIdentity } from './identity-account';
import { identityPresentation, type Identity } from './identity';
import { eventCapabilities } from './capabilities';
import { modelSearch, type Intent } from './model-filter';
import { Dialog } from './ui';
import type { Format } from './model';
import './one-gallery.css';

export type TemplateSelection={template:TemplateRef;formatId:string;story:string};
const intents=[{id:'all',name:'Tout',icon:LayoutGrid},{id:'event',name:'Événement',icon:CalendarDays},{id:'site',name:'Site & portfolio',icon:Globe},{id:'activity',name:'Activité',icon:BriefcaseBusiness},{id:'shop',name:'Boutique',icon:ShoppingBag}] as const;
const formatLabel=(formats:Format[],id:string)=>formats.find(f=>f.id===id)?.name||id;
const universeLabel=(id:string)=>catalogue.universes.find(u=>u.id===id)?.name||id;
const choiceLabel=(formats:Format[],id:string)=>catalogue.occasions.find(o=>o.id===id)?.name||formatLabel(formats,id);
const pageSize=24;

function ModelDetail({model,card,formats,close,choose}:{model:OneModel;card:Identity|null;formats:Format[];close:()=>void;choose:(selection:TemplateSelection)=>void}) {
  const choices=templateOptions(model.id).filter(o=>formats.some(f=>f.id===o.formatId));
  const [occasion,setOccasion]=useState(choices[0]?.occasion||'');
  const [reuse,setReuse]=useState(false);
  const target=choices.find(o=>o.occasion===occasion);
  const bridged=new Set<string>(eventCapabilities.map(x=>x.id));
  const connected=model.instruments.filter(i=>bridged.has(i.id)).map(i=>eventCapabilities.find(x=>x.id===i.id)!.label);
  const future=model.instruments.filter(i=>!bridged.has(i.id));
  return <Dialog wide title={model.name} close={close}>
    <div className="one-detail">
      <div className="one-detail-preview">
        <img src={model.cover} alt="" />
        <div><h2>{card?.name||model.name}</h2>{card?.activity&&<p>{card.activity}{card.city?' · '+card.city:''}</p>}{card?.bio&&<p>{card.bio}</p>}</div>
      </div>
      <p className="one-source">{universeLabel(model.universe)} · {model.author} · v{model.version}</p>
      <h3>Composition d’origine</h3>
      <div className="one-chips">{model.pages.map(p=><span key={p.id}>{p.name}</span>)}</div>
      <details className="one-details"><summary>Rubriques ({model.sections.length})</summary><ul>{model.sections.map((s,i)=><li key={s.page+':'+i}>{s.name}</li>)}</ul></details>
      <details className="one-details"><summary>Fonctionnalités du modèle</summary>
        {target&&connected.length>0&&<><p>Écrans CADENCE raccordés</p><div className="one-chips">{connected.map(n=><span key={n}>{n}</span>)}</div></>}
        <p>{target?'Autres instruments du modèle (non raccordés comme instruments ONE)':'Instruments à raccorder au Studio universel'}</p><div className="one-chips">{(target?future:model.instruments).map(i=><span key={i.id}>{i.id}</span>)}</div>
      </details>
      {target?<form className="one-create" onSubmit={e=>{e.preventDefault();choose({template:{id:model.id,version:model.version,occasion:target.occasion},formatId:target.formatId,story:reuse&&card?identityPresentation(card):''});}}>
        {choices.length>1&&<label>Type d’événement<select value={occasion} onChange={e=>setOccasion(e.target.value)}>{choices.map(o=><option key={o.occasion} value={o.occasion}>{choiceLabel(formats,o.occasion)}</option>)}</select></label>}
        <p className="form-note">Format CADENCE : {formatLabel(formats,target.formatId)}. Les rubriques compatibles sont adaptées au mini-site existant; la couverture est proposée dans le Studio. Aucune date, aucun invité ni contenu d’exemple n’est ajouté.</p>
        {card&&<label className="check-label"><input type="checkbox" checked={reuse} onChange={e=>setReuse(e.target.checked)}/>Reprendre la présentation de ma carte dans le brouillon privé</label>}
        <button className="btn primary" type="submit">Utiliser ce modèle <ArrowUpRight size={17}/></button>
      </form>:<div className="one-unavailable"><strong>Composition à intégrer</strong><p>Le catalogue et sa structure sont disponibles. La création de cet espace attend le moteur de site universel; aucun faux site n’est créé.</p></div>}
    </div>
  </Dialog>;
}

export default function OneGallery({formats,back,choose}:{formats:Format[];back:()=>void;choose:(selection:TemplateSelection)=>void}) {
  const [card,setCard]=useState<Identity|null>(null);
  const [loaded,setLoaded]=useState(false);
  const [intent,setIntent]=useState<Intent>('all');
  const [universe,setUniverse]=useState('');
  const [query,setQuery]=useState('');
  const [limit,setLimit]=useState(pageSize);
  const [selected,setSelected]=useState<OneModel|null>(null);
  useEffect(()=>{
    let live=true;
    readAccountIdentity().then(({card})=>{if(live)setCard(card);}).catch(()=>{}).finally(()=>{if(live)setLoaded(true);});
    return ()=>{live=false;};
  },[]);
  const models=useMemo(()=>modelSearch(catalogue.models,intent,universe,query,card?.activity||''),[intent,universe,query,card?.activity]);
  const counts=useMemo(()=>new Map(catalogue.universes.map(u=>[u.id,modelSearch(catalogue.models,intent,u.id,query,'').length])),[intent,query]);
  return <section className="one-gallery">
    <button className="btn one-back" onClick={back}><ArrowLeft size={17}/>Mes espaces</button>
    <div className="one-gallery-heading"><h1>Que souhaite-t-on créer ?</h1><p>{card?.name? 'Les aperçus reprennent votre carte, '+card.name+'.' : loaded?'Choisissez une composition. Créez votre carte dans Mes espaces pour personnaliser les aperçus.':'Chargement de votre carte…'}</p></div>
    <div className="one-intents" role="group" aria-label="Intention de création">{intents.map(i=><button type="button" className="one-intent" key={i.id} aria-pressed={i.id===intent} onClick={()=>{setIntent(i.id);setUniverse('');setLimit(pageSize);}}><i.icon size={20}/>{i.name}</button>)}</div>
    <div className="one-filter">
      <label className="one-search"><Search size={18}/><input aria-label="Rechercher un modèle" type="search" placeholder="Rechercher une activité, un modèle…" value={query} onChange={e=>{setQuery(e.target.value);setLimit(pageSize);}}/></label>
      <label className="one-universe"><span>Univers</span><select value={universe} onChange={e=>{setUniverse(e.target.value);setLimit(pageSize);}}><option value="">Tous les univers</option>{catalogue.universes.map(u=><option key={u.id} value={u.id} disabled={!counts.get(u.id)}>{u.name} ({counts.get(u.id)||0})</option>)}</select></label>
      <p role="status">{models.length} modèle{models.length===1?'':'s'}</p>
    </div>
    {models.length?<div className="one-grid">{models.slice(0,limit).map(m=>
      <button className="one-model-card" type="button" key={m.id} onClick={()=>setSelected(m)} aria-label={'Voir '+m.name}>
        <div className="one-card-visual"><img src={m.cover} loading="lazy" decoding="async" alt=""/><div className="one-card-identity"><strong>{card?.name||m.name}</strong>{card?.activity&&<span>{card.activity}{card.city?' · '+card.city:''}</span>}</div></div>
        <div className="one-card-meta"><div><strong>{m.name}</strong><p>{universeLabel(m.universe)}</p></div><ArrowUpRight size={18}/></div>
        <div className="one-card-status">{eventModel(m.id)?'Créer un événement':'Structure disponible'}</div>
      </button>)}</div>:<div className="panel one-empty">Aucun modèle correspondant. <button className="btn" onClick={()=>{setQuery('');setUniverse('');setIntent('all');setLimit(pageSize);}}>Afficher tous les modèles</button></div>}
    {limit<models.length&&<button className="btn one-more" onClick={()=>setLimit(n=>n+pageSize)}>Afficher {Math.min(pageSize,models.length-limit)} autres modèles</button>}
    {selected&&<ModelDetail key={selected.id} model={selected} card={card} formats={formats} close={()=>setSelected(null)} choose={selection=>{setSelected(null);choose(selection);}}/>}
  </section>;
}
