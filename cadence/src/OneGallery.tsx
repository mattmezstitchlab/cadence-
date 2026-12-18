import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import catalogue, { type OneModel } from '../server/one-catalogue.js';
import { templateOptions, type TemplateRef } from '../server/model-templates.js';
import { readAccountIdentity } from './identity-account';
import { identityPresentation, type Identity } from './identity';
import { eventCapabilities } from './capabilities';
import type { Intent } from './model-filter';
import { familyModel, familyOf, familyVariants, siteFamilies, type SiteFamily } from './site-families';
import { Dialog } from './ui';
import { errText, request, type Format } from './model';
import { studioModel, type StudioSpace } from '../server/studio-document.js';
import { modelHref } from './landing-routing.js';
import './one-gallery.css';

export type TemplateSelection={template:TemplateRef;formatId:string;story:string};
const findModel=(id:string)=>catalogue.models.find(m=>m.id===id)||null;
const familyFor=(m:OneModel)=>siteFamilies.find(f=>f.id===familyOf(m))!;
const formatLabel=(formats:Format[],id:string)=>formats.find(f=>f.id===id)?.name||id;
const universeLabel=(id:string)=>catalogue.universes.find(u=>u.id===id)?.name||id;
const choiceLabel=(formats:Format[],id:string)=>catalogue.occasions.find(o=>o.id===id)?.name||formatLabel(formats,id);

function FamilyVariants({family,model,activity,onChoose,disabled=false}:{family:SiteFamily;model:OneModel;activity:string;onChoose:(m:OneModel)=>void;disabled?:boolean}){
  const [query,setQuery]=useState('');
  const [limit,setLimit]=useState(6);
  const [expanded,setExpanded]=useState(false);
  const variants=useMemo(()=>familyVariants(catalogue.models,family.id,query,activity),[family.id,query,activity]);
  const choose=(m:OneModel)=>{setExpanded(false);onChoose(m);};
  return <div className="family-variants">
    {family.id==='event'&&<label className="family-event-choice">Composition du site<select aria-label="Composition du site événementiel" disabled={disabled} value={model.id==='format-evenement'?'format-evenement':model.id==='format-mariage'?'format-mariage':'modele-promesse'} onChange={e=>{const next=findModel(e.target.value);if(next)choose(next);}}>
      <option value="format-evenement">Festival, concert, rencontre…</option>
      <option value="format-mariage">Mariage · livret de cérémonie</option>
      <option value="modele-promesse">Mariage, anniversaire, fête privée…</option>
    </select></label>}
    <details open={expanded} onToggle={e=>setExpanded(e.currentTarget.open)}>
      <summary>{family.id==='event'?'Changer d’ambiance':'Adapter à mon activité'}</summary>
      <label className="one-search"><Search size={16}/><input aria-label="Rechercher une variante" placeholder={family.id==='event'?'Rechercher une ambiance…':'Rechercher une activité…'} type="search" value={query} disabled={disabled} onChange={e=>{setQuery(e.target.value);setLimit(6);}}/></label>
      <div className="family-variant-grid">
        {variants.slice(0,limit).map(m=><button type="button" className="family-variant" key={m.id} disabled={disabled} aria-pressed={model.id===m.id} onClick={()=>choose(m)}><img src={m.cover} alt="" loading="lazy"/><strong>{m.name}</strong></button>)}
      </div>
      {!variants.length&&<p role="status">Aucune variante correspondante. Le modèle universel reste personnalisable.</p>}
      {limit<variants.length&&<button type="button" className="btn subtle" disabled={disabled} onClick={()=>setLimit(n=>n+6)}>Voir d’autres variantes</button>}
    </details>
  </div>;
}

function ModelDetail({model,family,onVariant,card,formats,close,choose,openStudio}:{family:SiteFamily;onVariant:(model:OneModel)=>void;model:OneModel;card:Identity|null;formats:Format[];close:()=>void;choose:(selection:TemplateSelection)=>void;openStudio:(id:string)=>void}) {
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
  return <Dialog wide title={family.name} close={()=>{if(!creating)close();}}>
    <div className="one-detail">
      <div className="one-detail-preview">
        <img src={model.cover} alt="" />
        <div><h2>{card?.name||model.name}</h2>{card?.activity&&<p>{card.activity}{card.city?' · '+card.city:''}</p>}{card?.bio&&<p>{card.bio}</p>}</div>
      </div>
      <FamilyVariants family={family} model={model} activity={card?.activity||''} onChoose={onVariant} disabled={creating}/>
      {target?<form className="one-create" onSubmit={e=>{e.preventDefault();choose({template:{id:model.id,version:model.version,occasion:target.occasion},formatId:target.formatId,story:reuse&&card?identityPresentation(card):''});}}>
        {choices.length>1&&<label>Type d’événement<select value={occasion} onChange={e=>setOccasion(e.target.value)}>{choices.map(o=><option key={o.occasion} value={o.occasion}>{choiceLabel(formats,o.occasion)}</option>)}</select></label>}
        <p className="form-note">Site événementiel, avec CADENCE inclus. Rien n’est publié automatiquement.{target.occasion!==target.formatId&&<> Format de gestion : {formatLabel(formats,target.formatId)}.</>}</p>
        {card&&<label className="check-label"><input type="checkbox" checked={reuse} onChange={e=>setReuse(e.target.checked)}/>Reprendre ma carte</label>}
        <button className="btn primary" type="submit">{'Utiliser ce modèle'} <ArrowUpRight size={17}/></button>
      </form>:canCreateSite?<form className="one-create" onSubmit={e=>{e.preventDefault();void createSite();}}><p className="form-note">Site secret avec accès à CADENCE. La réservation, le paiement et la publication ne sont pas activés.</p>{card&&<label className="check-label"><input type="checkbox" checked={reuse} disabled={creating} onChange={e=>setReuse(e.target.checked)}/>Reprendre ma carte</label>}{problem&&<p role="alert">{problem}</p>}<button className="btn primary" type="submit" disabled={creating}>{creating?'Création…':'Utiliser ce modèle'} <ArrowUpRight size={17}/></button></form>:<div className="one-unavailable"><strong>Composition indisponible</strong><p>Ce format ne peut pas être créé actuellement.</p></div>}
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

export default function OneGallery({formats=[],choose,openStudio,initialIntent='all',initialModel,publicMode=false,connected=false}:{initialIntent?:Intent;initialModel?:string|null;publicMode?:boolean;connected?:boolean;formats?:Format[];choose?:(selection:TemplateSelection)=>void;openStudio?:(id:string)=>void}) {
  const [card,setCard]=useState<Identity|null>(null);
  const [loaded,setLoaded]=useState(publicMode);
  const [selected,setSelected]=useState<OneModel|null>(()=>initialModel?findModel(initialModel):initialIntent==='event'?findModel('format-evenement'):initialIntent==='shop'?findModel('format-boutique'):null);
  useEffect(()=>{
    if(publicMode)return;
    let live=true;
    readAccountIdentity().then(({card})=>{if(live)setCard(card);}).catch(()=>{}).finally(()=>{if(live)setLoaded(true);});
    return ()=>{live=false;};
  },[publicMode]);
  const models=useMemo(()=>siteFamilies.map(family=>({family,model:familyModel(catalogue.models,family,card?.activity||'')})),[card?.activity]);
  const selectedFamily=selected?familyFor(selected):null;
  return <section className="one-gallery universal-model-gallery">
    <div className="one-gallery-heading"><h1>Quel site souhaite-t-on créer ?</h1><p>CADENCE inclus dans chaque site.</p>{!loaded&&<p role="status">Ouverture de votre carte…</p>}</div>
    <div className="one-grid universal-model-grid">{models.map(({family,model})=>model&&(
      <button className="one-model-card family-card" type="button" key={family.id} disabled={!loaded} onClick={()=>setSelected(model)} aria-label={'Créer un site : '+family.name}>
        <div className="one-card-visual"><img src={model.cover} loading="lazy" decoding="async" alt=""/>{card&&<div className="one-card-identity"><strong>{card.name}</strong>{card.activity&&<span>{card.activity}{card.city?' · '+card.city:''}</span>}</div>}</div>
        <div className="one-card-meta"><div><strong>{family.name}</strong><p>{family.description}</p></div><ArrowUpRight size={18}/></div>
      </button>))}</div>
    {selected&&selectedFamily&&(publicMode?<Dialog wide title={selectedFamily.name} close={()=>setSelected(null)}>
      <div className="one-detail">
        <div className="one-detail-preview"><img src={selected.cover} alt=""/><div><h2>{selected.name}</h2></div></div>
        <FamilyVariants family={selectedFamily} model={selected} activity="" onChoose={setSelected}/>
        <a className="btn primary public-model-use" href={modelHref(connected,selected.id)}>Utiliser ce modèle <ArrowUpRight size={17}/></a>
      </div>
    </Dialog>:loaded&&choose&&openStudio?<ModelDetail key={selected.id} model={selected} family={selectedFamily} onVariant={setSelected} card={card} formats={formats} openStudio={openStudio} close={()=>setSelected(null)} choose={selection=>{setSelected(null);choose(selection);}}/>:null)}
  </section>;
}
