import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, LayoutGrid, List, Plus, Save, Trash2 } from 'lucide-react';
import { collectionLabels, studioModel, type StudioDraft, type StudioRecord, type StudioSection, type StudioSpace } from '../server/studio-document.js';
import { errText, request, type Plan, type Tab } from './model';
import { collectionView, linkedIds, type ContentRecord } from '../server/shared-content.js';
import { SharedPicker } from './ContentLibrary';
import { EventTools, OneDock, type DockZone } from './OneDock';
import './studio-site.css';

import StudioSpaces, { type SpaceIndexState } from './StudioSpaces';
import type { SpaceEntry } from './space-index';
import { readAccountIdentity } from './identity-account';
import type { Identity } from './identity';

const uid=()=>crypto.randomUUID();
function Preview({draft,modelId,page,preview,select,selectHero,sharedRecords}:{selectHero:()=>void;draft:StudioDraft;modelId:string;page:string;preview:boolean;select:(id:string)=>void;sharedRecords:ContentRecord[]}){
 const model=studioModel(modelId);
 const current=draft.pages.find(p=>p.id===page);
 const blocks=draft.sections.filter(s=>s.page===page&&(preview?s.visible:true));
 return <div className="studio-preview" style={{'--studio-accent':draft.accent} as CSSProperties}>
  <header className="studio-preview-nav"><strong>{draft.title}</strong><span>{current?.name}</span></header>
  {page===draft.pages[0]?.id&&<div className={'studio-hero'+(draft.cover&&model?' has-cover':'')} style={draft.cover&&model?{backgroundImage:'linear-gradient(0deg,#0009,#0002),url("'+model.cover+'")'}:undefined}><div>{!preview&&<button type="button" className="studio-hero-edit" onClick={selectHero} aria-label="Modifier la couverture">Modifier</button>}<h1>{draft.title}</h1>{draft.subtitle&&<p>{draft.subtitle}</p>}{draft.intro&&<p>{draft.intro}</p>}</div></div>}
  {blocks.map(s=>{
   const records=collectionView(draft,s.source,sharedRecords);
   if(preview&&!s.body&&!records.length)return null;
   return <section key={s.id} className={'studio-preview-block'+(!s.visible?' studio-hidden':'')}>
    {!preview&&<button className="studio-edit-block" onClick={()=>select(s.id)}>{s.visible?'Modifier':'Masquée · Modifier'}</button>}
    {s.heading&&<h2>{s.heading}</h2>}{s.body&&<p className="studio-pre">{s.body}</p>}
    {!!s.source&&<div className={'studio-records '+s.layout}>{records.map(r=><article key={r.key}><h3>{r.title}</h3>{r.body&&<p className="studio-pre">{r.body}</p>}</article>)}{!preview&&!records.length&&<p className="studio-muted">Aucun contenu dans {collectionLabels[s.source]||s.source}.</p>}</div>}
   </section>;
  })}
  <footer className="studio-preview-footer">{draft.title}</footer>
 </div>;
}

function RecordList({draft,source,change}:{draft:StudioDraft;source:string;change:(rows:StudioRecord[])=>void}){
 const rows=draft.collections[source]||[];
 const patch=(id:string,v:Partial<StudioRecord>)=>change(rows.map(r=>r.id===id?{...r,...v}:r));
 return <div className="studio-record-edit">
  {rows.map(r=><div key={r.id} className="studio-fields studio-record-form">
    <label>Titre<input value={r.title} maxLength={120} onChange={e=>patch(r.id,{title:e.target.value})}/></label>
    <label>Description<textarea value={r.body} maxLength={1000} rows={3} onChange={e=>patch(r.id,{body:e.target.value})}/></label>
    <div className="studio-actions"><button type="button" className="btn" onClick={()=>patch(r.id,{visible:!r.visible})}>{r.visible?<Eye size={16}/>:<EyeOff size={16}/>} {r.visible?'Visible':'Masqué'}</button><button type="button" className="btn" onClick={()=>change(rows.filter(x=>x.id!==r.id))} aria-label={'Retirer '+r.title}><Trash2 size={16}/></button></div>
  </div>)}
  <button type="button" className="btn" disabled={rows.length>=40} onClick={()=>change([...rows,{id:uid(),title:'Nouveau contenu',body:'',visible:true}])}><Plus size={16}/>Ajouter un contenu</button>
 </div>;
}

function SiteEditor({space,onDirty,plans,visit,createEvent}:{createEvent:(done:(id:string)=>Promise<boolean>)=>void;space:StudioSpace;onDirty:(dirty:boolean)=>void;plans:Plan[];visit:(id:string,tab:Tab)=>void}){
 const [stored,setStored]=useState(space);
 const [draft,setDraft]=useState(space.draft);
 const [sharedRecords,setSharedRecords]=useState<ContentRecord[]>(space.sharedRecords||[]);
 const mergeRecords=useCallback((items:ContentRecord[])=>setSharedRecords(prev=>{const map=new Map(prev.map(r=>[r.id,r]));for(const r of items){const old=map.get(r.id);if(!old||r.revision>=old.revision)map.set(r.id,r);}return [...map.values()];}),[]);
 const [page,setPage]=useState(space.draft.pages[0].id);
 const [selection,setSelection]=useState('');
 const [panel,setPanel]=useState<DockZone|null>(null);
 const [contentOpen,setContentOpen]=useState(false);
 const [toolMode,setToolMode]=useState<'cadence'|'edit'>('cadence');
 const [eventChoice,setEventChoice]=useState(space.draft.linkedEventId||'');
 const [cadenceMessage,setCadenceMessage]=useState('');
 const [preview,setPreview]=useState(false);
 const [collection,setCollection]=useState('services');
 const [message,setMessage]=useState('');
 const [saving,setSaving]=useState(false);
 const [identityCandidate,setIdentityCandidate]=useState<Identity|null>(null);
 const [identityLoading,setIdentityLoading]=useState(false);
 const [identityNotice,setIdentityNotice]=useState('');
 const lock=useRef(false);
 const dirty=JSON.stringify(stored.draft)!==JSON.stringify(draft);
 const model=studioModel(stored.template.id);
 const linkedEvent=plans.find(p=>p.id===draft.linkedEventId);
 const activePage=draft.pages.find(p=>p.id===page)||draft.pages[0];
 const blocks=draft.sections.filter(s=>s.page===activePage.id);
 const block=blocks.find(s=>s.id===selection);
 useEffect(()=>{onDirty(dirty||saving);return()=>onDirty(false);},[dirty,saving,onDirty]);
 useEffect(()=>{if(!dirty&&!saving)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty,saving]);
 const patch=(v:Partial<StudioDraft>)=>{setDraft(d=>({...d,...v}));setMessage('');};
 const edit=(id:string,v:Partial<StudioSection>)=>{setDraft(d=>({...d,sections:d.sections.map(s=>s.id===id?{...s,...v}:s)}));setMessage('');};
 const pageEdit=(v:Partial<{name:string;visible:boolean}>)=>patch({pages:draft.pages.map(p=>p.id===activePage.id?{...p,...v}:p)});
 const choose=(id:string)=>{setSelection(id);setToolMode('edit');setPanel('ai');};
 function add(source=''){
  if(draft.sections.length>=72)return;
  const id=uid();
  patch({sections:[...draft.sections,{id,page:activePage.id,kind:source?'collection':'text',source,heading:source?collectionLabels[source]:'Nouvelle rubrique',body:'',visible:true,layout:'list'}]});
  choose(id);
 }
 function move(id:string,delta:number){
  const pos=blocks.findIndex(s=>s.id===id),other=blocks[pos+delta];if(!other)return;
  const a=draft.sections.findIndex(s=>s.id===id),b=draft.sections.findIndex(s=>s.id===other.id);
  const items=[...draft.sections];[items[a],items[b]]=[items[b],items[a]];patch({sections:items});
 }
 async function save(){
  if(lock.current||!dirty)return;lock.current=true;setSaving(true);setMessage('');
  try{const saved=await request<StudioSpace>('studio','PUT',{id:stored.id,revision:stored.revision,draft});setStored(saved);setDraft(saved.draft);mergeRecords(saved.sharedRecords||[]);setMessage('Enregistré.');}catch(e){setMessage(errText(e));}finally{lock.current=false;setSaving(false);}
 }
 async function saveEventLink(id:string){
  if(lock.current)return false;
  lock.current=true;setSaving(true);setCadenceMessage('');
  try{
   const saved=await request<StudioSpace>('studio','PUT',{id:stored.id,revision:stored.revision,draft:{...draft,linkedEventId:id}});
   setStored(saved);setDraft(saved.draft);setEventChoice(id);mergeRecords(saved.sharedRecords||[]);setCadenceMessage(id?'CADENCE est associé à ce site.':'Événement dissocié du site. Il reste dans vos projets.');return true;
  }catch(e){setCadenceMessage('Association non enregistrée : '+errText(e));return false;}
  finally{lock.current=false;setSaving(false);}
 }
 function openCadence(){setToolMode('cadence');setPanel('ai');}
 async function prepareIdentity(){
  setIdentityLoading(true);setIdentityNotice('');
  try{const {card}=await readAccountIdentity();setIdentityCandidate(card);if(!card)setIdentityNotice('Créez votre carte dans Mes espaces.');}
  catch(e){setIdentityNotice(errText(e));}finally{setIdentityLoading(false);}
 }
 function applyIdentity(){
  if(!identityCandidate)return;
  patch({title:identityCandidate.name,subtitle:[identityCandidate.activity,identityCandidate.city].filter(Boolean).join(' · '),intro:identityCandidate.bio});
  setIdentityCandidate(null);setIdentityNotice('Carte reprise dans ce brouillon. Enregistrez pour conserver les modifications.');
 }
 function showPreview(){
  if(!preview&&!activePage.visible){setPage(draft.pages.find(p=>p.visible)!.id);setSelection('');}
  setPanel(null);
  setPreview(x=>!x);
 }
 const pageList=preview?draft.pages.filter(p=>p.visible):draft.pages;
 return <section className="studio-site">
  <div className="studio-top">
   <h1 className="studio-visually-hidden">{draft.title}</h1><span className="studio-private">Secret</span>
   {!preview&&<select className="studio-page-select" aria-label="Page" value={activePage.id} onChange={e=>{setPage(e.target.value);setSelection('');}}>{draft.pages.map(p=><option key={p.id} value={p.id}>{p.name}{p.visible?'':' (masquée)'}</option>)}</select>}
   <div className="studio-actions"><button className="btn" onClick={showPreview}>{preview?<EyeOff size={17}/>:<Eye size={17}/>} {preview?'Modifier':'Aperçu'}</button><button className="btn primary" disabled={!dirty||saving} onClick={()=>void save()}><Save size={17}/>{saving?'Enregistrement…':'Enregistrer'}</button></div>
  </div>
  <div className="studio-status" role="status">{message|| (dirty?'Modifications non enregistrées':'')}</div>
  <div className={'studio-layout'+(preview?' is-preview':'')}>
   <div className="studio-canvas">
    {preview&&<nav className="studio-preview-tabs">{pageList.map(p=><button className="btn" aria-current={p.id===activePage.id?'page':undefined} key={p.id} onClick={()=>setPage(p.id)}>{p.name}</button>)}</nav>}
    <Preview draft={draft} modelId={stored.template.id} page={activePage.id} preview={preview} select={choose} selectHero={()=>setPanel('me')} sharedRecords={sharedRecords}/>
   </div>
  </div>
   {!preview&&<OneDock zone={panel} onSelect={zone=>{if(zone==='ai')setToolMode('cadence');setPanel(zone);}} titles={{ai:toolMode==='cadence'?'CADENCE':'Modifier',plus:'Ajouter',me:'Mon espace'}}>
    {panel==='ai'&&toolMode==='cadence'?<div className="studio-fields cadence-in-site">
      <button className="btn" onClick={()=>setToolMode('edit')}>Modifier le site</button>
      {linkedEvent?<><p className="cadence-context">{linkedEvent.title}</p><EventTools navigate={tab=>visit(linkedEvent.id,tab)}/></>:<><p>Organiser un événement depuis ce site.</p><button className="btn primary" disabled={saving||dirty} onClick={()=>createEvent(saveEventLink)}>Nouvel événement</button></>}
      {dirty&&<p className="studio-muted">Enregistrez le site avant de créer ou d’associer un événement.</p>}
      <details className="studio-fields"><summary>{linkedEvent?'Modifier l’association':'Associer un événement existant'}</summary>
        <label>Événement<select value={eventChoice} onChange={e=>setEventChoice(e.target.value)}><option value="">Aucun événement</option>{eventChoice&&!plans.some(p=>p.id===eventChoice)&&<option value={eventChoice}>Événement indisponible</option>}{plans.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
        <button className="btn" disabled={saving||dirty||eventChoice===(stored.draft.linkedEventId||'')||(!!eventChoice&&!plans.some(p=>p.id===eventChoice))} onClick={()=>void saveEventLink(eventChoice)}>{eventChoice?'Associer au site':'Dissocier du site'}</button>
      </details>
      {cadenceMessage&&<p role="status">{cadenceMessage}</p>}
      <button className="btn" onClick={()=>{setContentOpen(true);setPanel('me');}}>Mes contenus</button>
    </div>:panel==='plus'?<div className="studio-fields"><button className="btn" disabled={draft.pages.length>=12||saving} onClick={()=>{const id=uid();patch({pages:[...draft.pages,{id,name:'Nouvelle page',visible:true}]});setPage(id);setSelection('');setToolMode('edit');setPanel('ai');}}><Plus size={15}/>Ajouter une page</button><button className="btn" disabled={draft.sections.length>=72||saving} onClick={()=>add()}><Plus size={16}/>Texte</button><label>Collection<select value={collection} onChange={e=>setCollection(e.target.value)}>{Object.entries(collectionLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><button className="btn" disabled={draft.sections.length>=72||saving} onClick={()=>add(collection)}><Plus size={16}/>Rubrique de collection</button></div>:
    <fieldset disabled={saving} className="studio-fields">
    {panel==='me'?<>
     <button type="button" className="btn" disabled={identityLoading||saving} onClick={()=>void prepareIdentity()}>{identityLoading?'Ouverture de la carte…':'Reprendre ma carte universelle'}</button>
     {identityCandidate&&<div className="panel identity-review"><strong>{identityCandidate.name}</strong><p>{[identityCandidate.activity,identityCandidate.city].filter(Boolean).join(' · ')}</p><p>{identityCandidate.bio}</p><p className="studio-muted">Remplacer le nom, l’activité/ville et la présentation de ce site secret. Les rubriques et les contenus restent inchangés.</p><div className="studio-actions"><button type="button" className="btn primary" onClick={applyIdentity}>Reprendre ces informations</button><button type="button" className="btn" onClick={()=>setIdentityCandidate(null)}>Annuler</button></div></div>}
     {identityNotice&&<p role="status" className="studio-muted">{identityNotice}</p>}
     <label>Nom du site<input value={draft.title} maxLength={100} onChange={e=>patch({title:e.target.value})}/></label>
     <label>Activité / ville<input value={draft.subtitle} maxLength={200} onChange={e=>patch({subtitle:e.target.value})}/></label>
     <label>Présentation<textarea value={draft.intro} maxLength={3000} rows={4} onChange={e=>patch({intro:e.target.value})}/></label>
     <label>Accent <input type="color" value={draft.accent} onChange={e=>patch({accent:e.target.value})}/></label>
     <label className="studio-check"><input type="checkbox" checked={draft.cover} onChange={e=>patch({cover:e.target.checked})}/>Couverture du modèle (aperçu privé)</label>
     <button type="button" className="btn" onClick={openCadence}>Outils CADENCE</button>
     <details className="studio-fields" open={contentOpen} onToggle={e=>setContentOpen(e.currentTarget.open)}><summary>Mes contenus</summary>
     <label>Collection<select value={collection} onChange={e=>setCollection(e.target.value)}>{Object.entries(collectionLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
     <RecordList draft={draft} source={collection} change={rows=>patch({collections:{...draft.collections,[collection]:rows}})}/>
     <p className="studio-muted">Les contenus ci-dessus appartiennent uniquement à ce site.</p>
     <SharedPicker key={collection} source={collection} ids={draft.sharedCollections?.[collection]||[]} records={sharedRecords} canAdd={linkedIds(draft).length<80} onLoaded={mergeRecords} onChange={ids=>patch({sharedCollections:{...draft.sharedCollections,[collection]:ids}})}/>
    </details></>:<>
     <label>Modifier<select value={selection} onChange={e=>setSelection(e.target.value)}><option value="">Page : {activePage.name}</option>{blocks.map(b=><option key={b.id} value={b.id}>{b.heading||"Rubrique"}{b.visible?"":" (masquée)"}</option>)}</select></label>
     <h2>{block?'Rubrique':'Page'}</h2>
     {block?<><label>Titre<input value={block.heading} maxLength={100} onChange={e=>edit(block.id,{heading:e.target.value})}/></label><label>Texte<textarea rows={4} maxLength={3000} value={block.body} onChange={e=>edit(block.id,{body:e.target.value})}/></label><label className="studio-check"><input type="checkbox" checked={block.visible} onChange={e=>edit(block.id,{visible:e.target.checked})}/>Visible dans l'aperçu</label>
      {!!block.source&&<><label>Collection<select value={block.source} onChange={e=>edit(block.id,{source:e.target.value})}>{Object.entries(collectionLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><div className="studio-actions"><button className="btn" aria-pressed={block.layout==='list'} onClick={()=>edit(block.id,{layout:'list'})}><List size={16}/>Liste</button><button className="btn" aria-pressed={block.layout==='grid'} onClick={()=>edit(block.id,{layout:'grid'})}><LayoutGrid size={16}/>Mosaïque</button></div><button className="btn" onClick={()=>{setCollection(block.source);setContentOpen(true);setPanel('me');}}>Modifier les contenus</button>{!['collection','text'].includes(block.kind)&&<p className="studio-muted">Représentation par collection. Le moteur interactif d’origine reste à raccorder.</p>}</>}
      <div className="studio-actions"><button className="btn" onClick={()=>move(block.id,-1)} disabled={blocks[0]?.id===block.id} aria-label="Monter"><ArrowUp size={16}/></button><button className="btn" onClick={()=>move(block.id,1)} disabled={blocks.at(-1)?.id===block.id} aria-label="Descendre"><ArrowDown size={16}/></button><button className="btn" aria-label="Retirer la rubrique" onClick={()=>{patch({sections:draft.sections.filter(s=>s.id!==block.id)});setSelection('');}}><Trash2 size={16}/></button></div></>:<><label>Nom<input maxLength={90} value={activePage.name} onChange={e=>pageEdit({name:e.target.value})}/></label><label className="studio-check"><input type="checkbox" checked={activePage.visible} disabled={activePage.visible&&draft.pages.filter(p=>p.visible).length===1} onChange={e=>pageEdit({visible:e.target.checked})}/>Page visible</label></>}
      <details><summary>Fonctionnalités du modèle</summary>{model?.instruments.map(i=><p key={i.id} className="studio-muted">{i.id==='collections'?<><Check size={14}/> Collections</>:i.id+' · non activé ici'}</p>)}</details>
    </>}
    </fieldset>}
   </OneDock>}
 </section>;
}

export default function StudioSite({id,index,openSpace,back,create,onDirty,plans,visit,createEvent}:{createEvent:(done:(id:string)=>Promise<boolean>)=>void;id:string;index:SpaceIndexState;openSpace:(space:SpaceEntry)=>void;back:()=>void;create:()=>void;onDirty:(dirty:boolean)=>void;plans:Plan[];visit:(id:string,tab:Tab)=>void}){
 const [space,setSpace]=useState<StudioSpace|null>(null);
 const [problem,setProblem]=useState('');
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{if(!id)return;let live=true;request<StudioSpace>('studio?id='+encodeURIComponent(id)).then(v=>{if(live)setSpace(v);}).catch(e=>{if(live)setProblem(errText(e));});return()=>{live=false;};},[id,attempt]);
 if(!id)return <section className="office-home"><div className="office-heading"><h1>Mes sites</h1><button className="btn" onClick={back}>Mes espaces</button></div><StudioSpaces index={index} open={openSpace} create={create} visit={visit}/></section>;
 if(problem)return <div className="panel studio-notice"><p role="alert">{problem}</p><button className="btn" onClick={()=>{setProblem('');setAttempt(n=>n+1);}}>Réessayer</button><button className="btn" onClick={back}>Mes espaces</button></div>;
 if(!space)return <p role="status">Chargement du Studio…</p>;
 return <SiteEditor space={space} onDirty={onDirty} plans={plans} visit={visit} createEvent={createEvent}/>;
}
