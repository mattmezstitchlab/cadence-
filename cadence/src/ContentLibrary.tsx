import { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, ArchiveRestore, ArrowLeft, ChevronLeft, ChevronRight, Link2, Plus, Save, Unlink2 } from 'lucide-react';
import { contentSources, type ContentRecord, type ContentValues } from '../server/shared-content.js';
import { errText, request } from './model';
import './studio-site.css';

type LibraryPage={items:ContentRecord[];hasMore:boolean};
const empty=(source:string):ContentValues=>({source,title:'',body:'',archived:false});
function useLibrary(source:string,offset:number,attempt:number,onLoaded?:(items:ContentRecord[])=>void){
 const [result,setResult]=useState<{key:string;data:LibraryPage|null;error:string}>({key:'',data:null,error:''});
 const key=source+':'+offset+':'+attempt;
 useEffect(()=>{
  let live=true;
  request<LibraryPage>('contents?source='+encodeURIComponent(source)+'&offset='+offset).then(data=>{
   if(live){setResult({key,data,error:''});onLoaded?.(data.items);}
  }).catch(e=>{if(live)setResult({key,data:null,error:errText(e)});});
  return()=>{live=false;};
 },[source,offset,key,onLoaded]);
 return result.key===key?result:{key,data:null,error:''};
}

function Pagination({offset,more,change}:{offset:number;more:boolean;change:(n:number)=>void}){
 return <div className="studio-actions"><button className="btn" type="button" disabled={!offset} onClick={()=>change(Math.max(0,offset-50))} aria-label="Page précédente"><ChevronLeft size={16}/></button><span className="studio-muted">Page {offset/50+1}</span><button className="btn" type="button" disabled={!more} onClick={()=>change(offset+50)} aria-label="Page suivante"><ChevronRight size={16}/></button></div>;
}

// The Studio selects explicit account-library records. Association alone does
// not publish a record; removing the association never removes the record.
export function SharedPicker({source,ids,records,canAdd,onLoaded,onChange}:{source:string;ids:string[];records:ContentRecord[];canAdd:boolean;onLoaded:(items:ContentRecord[])=>void;onChange:(ids:string[])=>void}){
 const [offset,setOffset]=useState(0);
 const [attempt,setAttempt]=useState(0);
 const {data,error}=useLibrary(source,offset,attempt,onLoaded);
 const byId=new Map(records.filter(r=>r.source===source).map(r=>[r.id,r]));
 const available=(data?.items||[]).filter(r=>!r.archived&&!ids.includes(r.id));
 return <div className="studio-shared-picker">
  <h3>Contenus communs</h3>
  <p className="studio-muted">Liez des contenus de votre bibliothèque. Leurs modifications seront reprises dans les autres espaces à leur réouverture.</p>
  {ids.map(id=>{const r=byId.get(id);return <div key={id} className="studio-linked-row"><span><strong>{r?.title||'Contenu indisponible'}</strong>{r?.archived&&<small>Archivé · masqué</small>}</span><button className="btn" type="button" onClick={()=>onChange(ids.filter(x=>x!==id))} aria-label={'Détacher '+(r?.title||'le contenu')}><Unlink2 size={15}/></button></div>;})}
  {error?<><p role="alert" className="studio-muted">{error}</p><button className="btn" type="button" onClick={()=>setAttempt(n=>n+1)}>Réessayer</button></>:!data?<p role="status" className="studio-muted">Chargement…</p>:<>
   {available.map(r=><div key={r.id} className="studio-linked-row"><span>{r.title}</span><button type="button" className="btn" disabled={!canAdd||ids.length>=40} onClick={()=>onChange([...ids,r.id])}><Link2 size={15}/>Lier</button></div>)}
   {!available.length&&<p className="studio-muted">Aucun autre contenu disponible sur cette page.</p>}
   <Pagination offset={offset} more={data.hasMore} change={setOffset}/>
   <button type="button" className="btn" onClick={()=>setAttempt(n=>n+1)}>Actualiser les contenus</button>
  </>}
 </div>;
}

export default function ContentLibrary({back,onDirty}:{back:()=>void;onDirty:(dirty:boolean)=>void}){
 const [source,setSource]=useState('services');
 const [offset,setOffset]=useState(0);
 const [attempt,setAttempt]=useState(0);
 const {data,error}=useLibrary(source,offset,attempt);
 const [editing,setEditing]=useState<ContentRecord|null>(null);
 const [values,setValues]=useState<ContentValues>(empty('services'));
 const [message,setMessage]=useState('');
 const [saving,setSaving]=useState(false);
 const lock=useRef(false);
 const original=editing?{source:editing.source,title:editing.title,body:editing.body,archived:editing.archived}:empty(source);
 const dirty=JSON.stringify(original)!==JSON.stringify(values);
 useEffect(()=>{onDirty(dirty||saving);return()=>onDirty(false);},[dirty,saving,onDirty]);
 useEffect(()=>{if(!dirty&&!saving)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty,saving]);
 const reset=useCallback((next:string)=>{setEditing(null);setValues(empty(next));setMessage('');},[]);
 function choose(r:ContentRecord){
  if(saving||(dirty&&!window.confirm('Abandonner les modifications de ce contenu ?')))return;
  setEditing(r);setValues({source:r.source,title:r.title,body:r.body,archived:r.archived});setMessage('');
 }
 async function save(){
  if(lock.current||!values.title.trim()||!dirty)return;
  lock.current=true;setSaving(true);setMessage('');
  try{
   const stored=await request<ContentRecord>('contents',editing?'PUT':'POST',editing?{...values,id:editing.id,revision:editing.revision}:values);
   setEditing(stored);setValues({source:stored.source,title:stored.title,body:stored.body,archived:stored.archived});setAttempt(n=>n+1);setMessage('Enregistré.');
  }catch(e){setMessage(errText(e));}finally{setSaving(false);lock.current=false;}
 }
 return <section className="office-home content-library">
  <div className="office-heading"><div><h1>Mes contenus</h1><p>Une bibliothèque privée, réutilisable dans vos sites.</p></div><button className="btn" onClick={back}><ArrowLeft size={16}/>Mes espaces</button></div>
  <div className="content-library-layout">
   <div className="panel content-library-list">
    <label className="studio-fields">Collection<select value={source} disabled={saving} onChange={e=>{if(dirty&&!window.confirm('Abandonner les modifications de ce contenu ?'))return;setSource(e.target.value);setOffset(0);reset(e.target.value);}}>{Object.entries(contentSources).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <div className="studio-actions"><button className="btn primary" disabled={saving} onClick={()=>{if(!dirty||window.confirm('Abandonner les modifications de ce contenu ?'))reset(source);}}><Plus size={16}/>Nouveau contenu</button><button className="btn" disabled={saving} onClick={()=>setAttempt(n=>n+1)}>Actualiser</button></div>
    {error?<p role="alert">{error}</p>:!data?<p role="status">Chargement…</p>:<>
     {data.items.map(r=><button key={r.id} className="content-library-entry btn" aria-pressed={editing?.id===r.id} disabled={saving} onClick={()=>choose(r)}><span><strong>{r.title}</strong>{r.archived&&<small>Archivé</small>}</span>{r.archived&&<Archive size={16}/>}</button>)}
     {!data.items.length&&<p className="studio-muted">Aucun contenu dans cette collection.</p>}
     <Pagination offset={offset} more={data.hasMore} change={setOffset}/>
    </>}
   </div>
   <form className="panel content-library-form" onSubmit={e=>{e.preventDefault();void save();}}>
    <h2>{editing?'Modifier le contenu':'Nouveau contenu'}</h2>
    <fieldset className="studio-fields" disabled={saving}>
     <label>Titre<input maxLength={120} required value={values.title} onChange={e=>setValues(v=>({...v,title:e.target.value}))}/></label>
     <label>Description<textarea maxLength={1000} rows={7} value={values.body} onChange={e=>setValues(v=>({...v,body:e.target.value}))}/></label>
     {editing&&<button type="button" className="btn" onClick={()=>setValues(v=>({...v,archived:!v.archived}))}>{values.archived?<ArchiveRestore size={16}/>:<Archive size={16}/>} {values.archived?'Réactiver':'Archiver'}</button>}
     {values.archived&&<p className="studio-muted">Une fois enregistré, le contenu sera masqué dans tous les aperçus qui le référencent. Les liens sont conservés.</p>}
     <button className="btn primary" type="submit" disabled={!dirty||!values.title.trim()||saving}><Save size={16}/>{saving?'Enregistrement…':'Enregistrer'}</button>
    </fieldset>
    <p role="status" className="studio-muted">{message|| (dirty?'Modifications non enregistrées':editing?'Version '+editing.revision+' · Privé':'Privé')}</p>
   </form>
  </div>
 </section>;
}
