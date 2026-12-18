import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, LibraryBig, Plus, UserRound, X } from 'lucide-react';
import type { Tab } from './model';
import { eventCapabilities } from './capabilities';
import type { Intent } from './model-filter';
import { galleryHref } from './landing-routing.js';

export type DockZone = 'ai' | 'plus' | 'me';
const zones = [{ id:'ai', label:'Outils', symbol:'AI' }, { id:'plus', label:'Créer', symbol:'+' }, { id:'me', label:'Mon espace', symbol:'ME' }] as const;
export function OneDock({zone,onSelect,children,titles,onCreate}:{onCreate?:()=>void;zone:DockZone|null;onSelect:(zone:DockZone|null)=>void;children:ReactNode;titles?:Partial<Record<DockZone,string>>}){
  const id=useId();
  const buttons=useRef<Array<HTMLButtonElement|null>>([]);
  const close=()=>{const index=zones.findIndex(item=>item.id===zone);onSelect(null);buttons.current[index]?.focus();};
  useEffect(()=>{
    if(!zone)return;
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!document.querySelector('[role="dialog"]')){onSelect(null);buttons.current[zones.findIndex(item=>item.id===zone)]?.focus();}};
    window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);
  },[zone,onSelect]);
  return <div className="one-dock">
    {zone&&<section className="one-dock-panel" id={id} aria-label={titles?.[zone]||zones.find(item=>item.id===zone)?.label}>
      <header className="one-dock-heading"><h2>{titles?.[zone]||zones.find(item=>item.id===zone)?.label}</h2><button type="button" className="one-dock-close" onClick={close} aria-label="Fermer le panneau"><X size={18}/></button></header>
      <div className="one-dock-body">{children}</div>
    </section>}
    <nav className="one-dock-nav" aria-label="AI + ME">
      {zones.map((item,index)=><button key={item.id} ref={element=>{buttons.current[index]=element;}} type="button" aria-expanded={item.id==='plus'&&onCreate?undefined:zone===item.id} aria-controls={zone===item.id?id:undefined} onClick={()=>item.id==='plus'&&onCreate?(onSelect(null),onCreate()):onSelect(zone===item.id?null:item.id)}><strong>{item.id==='plus'?<Plus size={23}/>:item.symbol}</strong><small>{item.label}</small></button>)}
    </nav>
  </div>;
}
export function WorkspaceDock({navigate,create,hasEvent,hasEvents,discover}:{navigate:(tab:Tab)=>void;create:()=>void;hasEvent:boolean;hasEvents:boolean;discover:(intent:Intent)=>void}){
 const [zone,setZone]=useState<DockZone|null>(null);
 const go=(tab:Tab)=>{setZone(null);navigate(tab);};
 return <OneDock zone={zone} onSelect={setZone} onCreate={()=>discover('all')}>
   <div className="one-dock-grid">
     {zone==='ai'&&<>{hasEvent?eventCapabilities.map(cap=><button key={cap.id} onClick={()=>go(cap.tab)}>{cap.label}</button>):hasEvents&&<button onClick={()=>go('agenda')}><CalendarDays size={19}/>Mon agenda</button>}<button onClick={()=>go('contenus')}><LibraryBig size={19}/>Mes contenus</button><button onClick={()=>{setZone(null);create();}}>Créer un événement sans modèle</button></>}
     {zone==='me'&&<><button onClick={()=>go('bureau')}><UserRound size={19}/>Ma carte et mes espaces</button><a href="/?compte">Compte</a><a href="/#accueil">Accueil</a></>}
   </div>
 </OneDock>;
}
export function LandingDock({enter,models,create,connected}:{enter:string;models:string;create:string;connected:boolean}){
 const [zone,setZone]=useState<DockZone|null>(null);
 return <OneDock zone={zone} onSelect={setZone} onCreate={()=>window.location.assign(galleryHref(connected,'all'))}>
   <div className="one-dock-grid">
     {zone==='ai'&&<><a href="#fonctions" onClick={()=>setZone(null)}>Découvrir les outils</a><a href="#evenements" onClick={()=>setZone(null)}>Formats d’événement</a><a href={create}>Événement sans modèle</a><details><summary>Autres accès</summary><div className="one-dock-grid"><a href="#participants">Participer</a><a href="#professionnels">Professionnels</a><a href={models}>Modèles de sites</a><a href="#communication">Communication</a><a href="https://lemondeaime.com/">AIME ONE</a><a href="https://lemondeaime.com/point-zero/">POINT ZÉRO</a></div></details></>}
     {zone==='me'&&<a href={enter}><UserRound size={19}/>Mon espace</a>}
   </div>
 </OneDock>;
}
