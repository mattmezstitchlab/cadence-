import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import catalogue, { type OneModel } from '../server/one-catalogue.js';
import { templateOptions, type TemplateRef } from '../server/model-templates.js';
import { readAccountIdentity } from './identity-account';
import { identityPresentation, type Identity } from './identity';
import { eventCapabilities } from './capabilities';
import { modelSearch, type Intent } from './model-filter';
import { Dialog } from './ui';
import { errText, request, type Format } from './model';
import { studioModel, type StudioSpace } from '../server/studio-document.js';
import './one-gallery.css';

export type TemplateSelection={template:TemplateRef;formatId:string;story:string};
const intents=[{id:'all',name:'Tout'},{id:'event',name:'Événement'},{id:'site',name:'Site & portfolio'},{id:'activity',name:'Activité'},{id:'shop',name:'Boutique'}] as const;
const formatLabel=(formats:Format[],id:string)=>formats.find(f=>f.id===id)?.name||id;
const universeLabel=(id:string)=>catalogue.universes.find(u=>u.id===id)?.name||id;
const choiceLabel=(formats:Format[],id:string)=>catalogue.occasions.find(o=>o.id===id)?.name||formatLabel(formats,id);
const pageSize=12;

function ModelDetail({model,card,formats,close,choose,openStudio}:{model:OneModel;card:Identity|null;formats:Format[];close:()=>void;choose:(selection:TemplateSelection)=>void;openStudio:(id:string)=>void}) {
  const choices=templateOptions(model.id).filter(o=>formats.some(f=>f.id===o.formatId));
  const [occasion,setOccasion]=useState(choices[0]?.occasion||'');
  const [reuse,setReuse]=useState(!!card);
  const [creating,setCreating]=useState(false);
  const [problem,setProblem]=useState('');
  const canCreateSite=!!studioModel(model.id);
  async function createSite(){
    if(creating)return;setCreating(true);setProblem('');
    try{const created=await request<StudioSpace>('studio','POST',{template:{id:model.id,version:model.version},reuseIdentity:reuse});openStudio(created.id);}
    catch(e){setProblem(errText(e));setCreating(false);}
  }
  const target=choices.find(o=>o.occasion===occasion);
  const bridged=new Set<string>(eventCapabilities.map(x=>x.id));
  const connected=model.instruments.filter(i=>bridged.has(i.id)).map(i=>eventCapabilities.find(x=>x.id===i.id)!.label);
  const future=model.instruments.filter(i=>!bridged.has(i.id));
  return <Dialog wide title={model.name} close={()=>{if(!creating)close();}}>
    <div className="one-detail">
      <div className="one-detail-preview">
        <img src={model.cover} alt="" />
        <div><h2>{card?.name||model.name}</h2>{card?.activity&&<p>{card.activity}{card.city?' · '+card.city:''}</p>}{card?.bio&&<p>{card.bio}</p>}</div>
      </div>
      {target?<form className="one-create" onSubmit={e=>{e.preventDefault();choose({template:{id:model.id,version:model.version,occasion:target.occasion},formatId:target.formatId,story:reuse&&card?identityPresentation(card):''});}}>
        {choices.length>1&&<label>Type d’événement<select value={occasion} onChange={e=>setOccasion(e.target.value)}>{choices.map(o=><option key={o.occasion} value={o.occasion}>{choiceLabel(formats,o.occasion)}</option>)}</select></label>}
        <p className="form-note">Format CADENCE : {formatLabel(formats,target.formatId)}. Rien n’est publié automatiquement.</p>
        {card&&<label className="check-label"><input type="checkbox" checked={reuse} onChange={e=>setReuse(e.target.checked)}/>Reprendre ma carte</label>}
        <button className="btn primary" type="submit">{'Utiliser ce modèle'} <ArrowUpRight size={17}/></button>
      </form>:canCreateSite?<form className="one-create" onSubmit={e=>{e.preventDefault();void createSite();}}><p className="form-note">Site secret. Réservation, paiement et publication non activés.</p>{card&&<label className="check-label"><input type="checkbox" checked={reuse} disabled={creating} onChange={e=>setReuse(e.target.checked)}/>Reprendre ma carte</label>}{problem&&<p role="alert">{problem}</p>}<button className="btn primary" type="submit" disabled={creating}>{creating?'Création…':'Utiliser ce modèle'} <ArrowUpRight size={17}/></button></form>:<div className="one-unavailable"><strong>Composition indisponible</strong><p>Ce format ne peut pas être créé actuellement.</p></div>}
      <details className="one-details"><summary>Composition et fonctionnalités</summary>
      <p className="one-source">{universeLabel(model.universe)} · {model.author} · v{model.version}</p>
      <h3>Composition d’origine</h3>
      <div className="one-chips">{model.pages.map(p=><span key={p.id}>{p.name}</span>)}</div>
      <h3>Rubriques ({model.sections.length})</h3><ul>{model.sections.map((s,i)=><li key={s.page+':'+i}>{s.name}</li>)}</ul>
      <h3>Fonctionnalités du modèle</h3>
        {target&&connected.length>0&&<><p>Écrans CADENCE raccordés</p><div className="one-chips">{connected.map(n=><span key={n}>{n}</span>)}</div></>}
        <p>{target?'Autres instruments du modèle (non raccordés comme instruments ONE)':'Fonctionnalités du modèle (non activées automatiquement)'}</p><div className="one-chips">{(target?future:model.instruments).map(i=><span key={i.id}>{i.id}</span>)}</div>

      </details>
    </div>
  </Dialog>;
}

export default function OneGallery({formats,choose,openStudio,initialIntent,createBlank}:{createBlank:()=>void;initialIntent:Intent;formats:Format[];choose:(selection:TemplateSelection)=>void;openStudio:(id:string)=>void}) {
  const [card,setCard]=useState<Identity|null>(null);
  const [loaded,setLoaded]=useState(false);
  const [intent,setIntent]=useState<Intent>(initialIntent);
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
    <div className="one-gallery-heading"><h1>On crée quoi ?</h1>{!loaded&&<p role="status">Ouverture des modèles…</p>}</div>
    <div className="one-filter">
      <label className="one-search"><Search size={18}/><input aria-label="Rechercher un modèle" type="search" placeholder="Rechercher une activité, un modèle…" value={query} onChange={e=>{setQuery(e.target.value);setLimit(pageSize);}}/></label>
      <details className="one-more-filters"><summary>Filtrer{intent!=='all'||universe?' · actif':''}</summary><div className="gallery-filter-options"><label className="one-universe"><span>Type</span><select value={intent} onChange={e=>{setIntent(e.target.value as Intent);setUniverse('');setLimit(pageSize);}}>{intents.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
      <label className="one-universe"><span>Univers</span><select aria-label="Univers" value={universe} onChange={e=>{setUniverse(e.target.value);setLimit(pageSize);}}><option value="">Tous les univers</option>{catalogue.universes.map(u=><option key={u.id} value={u.id} disabled={!counts.get(u.id)}>{u.name}</option>)}</select></label></div></details>
    </div>
    {models.length?<div className="one-grid">{models.slice(0,limit).map(m=>
      <button className="one-model-card" type="button" key={m.id} onClick={()=>setSelected(m)} aria-label={'Voir '+m.name}>
        <div className="one-card-visual"><img src={m.cover} loading="lazy" decoding="async" alt=""/><div className="one-card-identity"><strong>{card?.name||m.name}</strong>{card?.activity&&<span>{card.activity}{card.city?' · '+card.city:''}</span>}</div></div>
        <div className="one-card-meta"><div><strong>{m.name}</strong><p>{universeLabel(m.universe)}</p></div><ArrowUpRight size={18}/></div>
      </button>)}</div>:<div className="panel one-empty">Aucun modèle correspondant. <button className="btn" onClick={()=>{setQuery('');setUniverse('');setIntent('all');setLimit(pageSize);}}>Afficher tous les modèles</button></div>}
    {limit<models.length&&<button className="btn one-more" onClick={()=>setLimit(n=>n+pageSize)}>Afficher {Math.min(pageSize,models.length-limit)} autres modèles</button>}
    <button className="btn subtle blank-event" onClick={createBlank}>Créer un événement sans modèle</button>
    {selected&&<ModelDetail key={selected.id} model={selected} card={card} formats={formats} openStudio={openStudio} close={()=>setSelected(null)} choose={selection=>{setSelected(null);choose(selection);}}/>}
  </section>;
}
