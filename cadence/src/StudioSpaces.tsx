import { ArrowUpRight, Globe, Plus } from 'lucide-react';
import type { SpaceEntry } from './space-index';
import { spaceLabels } from './space-index';
import { displayDate, type Tab } from './model';
import { eventCapabilities } from './capabilities';

export type SpaceIndexState={spaces:SpaceEntry[];loading:boolean;error:string;retry:()=>void};
export function SpaceCards({spaces,open,visit}:{spaces:SpaceEntry[];open:(space:SpaceEntry)=>void;visit:(id:string,tab:Tab)=>void}){
 return <div className="office-grid universal-space-grid">
   {spaces.map(space=><article className="panel universal-space" key={space.key}>
     <button type="button" className="universal-space-cover" onClick={()=>open(space)} aria-label={'Ouvrir '+space.title}>
       {space.cover?<img src={space.cover} alt="" loading="lazy"/>:<Globe size={30}/>}
       <span>{spaceLabels[space.kind]}{space.engine==='studio'?' · Secret':''}</span>
     </button>
     <div className="universal-space-info">
       <div className="office-space-title"><div><h2>{space.title}</h2><p>{space.description}{space.date?' · '+displayDate(space.date,'short'):''}{space.venue?' · '+space.venue:''}</p></div><button className="btn" onClick={()=>open(space)} aria-label={'Ouvrir le Studio de '+space.title}><ArrowUpRight size={18}/></button></div>
       {space.linkedEvent&&<button className="btn linked-space" onClick={()=>visit(space.linkedEvent!.id,'site')}>Événement lié : {space.linkedEvent.title}<ArrowUpRight size={14}/></button>}
       {space.linkedUnavailable&&<p className="muted">Événement lié indisponible</p>}
       {space.engine==='event'&&<div className="office-modules">{eventCapabilities.filter(cap=>cap.id!=='site').map(cap=><button key={cap.id} className="btn" onClick={()=>visit(space.id,cap.tab)}>{cap.label}</button>)}</div>}
     </div>
   </article>)}
 </div>;
}
export function SpaceIndexStatus({index}:{index:SpaceIndexState}){
 return <>{index.loading&&<p role="status">Ouverture des espaces Studio…</p>}{index.error&&<div className="panel studio-notice"><p role="alert">Les sites ne sont pas disponibles : {index.error}</p><button className="btn" onClick={index.retry}>Réessayer</button></div>}</>;
}
export default function StudioSpaces({index,open,create,visit}:{index:SpaceIndexState;open:(space:SpaceEntry)=>void;create:()=>void;visit:(id:string,tab:Tab)=>void}){
 const spaces=index.spaces.filter(s=>s.engine==='studio');
 return <><SpaceIndexStatus index={index}/><SpaceCards spaces={spaces} open={open} visit={visit}/>{!spaces.length&&!index.loading&&!index.error&&<div className="panel office-empty"><h2>Créer votre site</h2><button className="btn primary" onClick={create}><Plus size={16}/>Choisir un modèle</button></div>}</>;
}
