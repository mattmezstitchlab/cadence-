import { ArrowUpRight, Globe, Plus } from 'lucide-react';
import type { SpaceEntry } from './space-index';
import { spaceLabels } from './space-index';
import { displayDate, type Tab } from './model';

export type SpaceIndexState={spaces:SpaceEntry[];loading:boolean;error:string;retry:()=>void};
export function SpaceCards({spaces,open,visit}:{spaces:SpaceEntry[];open:(space:SpaceEntry)=>void;visit:(id:string,tab:Tab)=>void}){
 return <div className="office-grid universal-space-grid">
   {spaces.map(space=><article className="panel universal-space" key={space.key}>
     <button type="button" className="space-open" onClick={()=>open(space)} aria-label={'Ouvrir '+space.title}>
       <span className="universal-space-cover">{space.cover?<img src={space.cover} alt="" loading="lazy"/>:<Globe size={30}/>}<span>{spaceLabels[space.kind]}{space.engine==='studio'?' · Secret':''}</span></span>
       <span className="universal-space-info"><span><strong>{space.title}</strong><small>{space.description}{space.date?' · '+displayDate(space.date,'short'):''}{space.venue?' · '+space.venue:''}</small></span><ArrowUpRight size={18}/></span>
     </button>
     {space.linkedEvent&&<button className="btn linked-space" onClick={()=>visit(space.linkedEvent!.id,'site')}>Événement lié : {space.linkedEvent.title}<ArrowUpRight size={14}/></button>}
     {space.linkedUnavailable&&<p className="muted">Événement lié indisponible</p>}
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
