import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, LibraryBig, Plus, X } from 'lucide-react';
import type { Tab } from './model';
import { eventCapabilities } from './capabilities';
import type { Intent } from './model-filter';
import { galleryHref } from './landing-routing.js';

export type DockZone = 'ai' | 'plus' | 'me';
const zones = [{ id:'ai', label:'Outils', symbol:'AI' }, { id:'plus', label:'Créer', symbol:'+' }, { id:'me', label:'Mon espace', symbol:'ME' }] as const;
export function OneDock({zone,onSelect,children,titles,onCreate,onMe}:{onMe?:()=>void;onCreate?:()=>void;zone:DockZone|null;onSelect:(zone:DockZone|null)=>void;children:ReactNode;titles?:Partial<Record<DockZone,string>>}){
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
      {zones.map((item,index)=><button key={item.id} ref={element=>{buttons.current[index]=element;}} type="button" aria-expanded={(item.id==='plus'&&onCreate||item.id==='me'&&onMe)?undefined:zone===item.id} aria-controls={zone===item.id?id:undefined} onClick={()=>item.id==='plus'&&onCreate?(onSelect(null),onCreate()):item.id==='me'&&onMe?(onSelect(null),onMe()):onSelect(zone===item.id?null:item.id)}><strong>{item.id==='plus'?<Plus size={23}/>:item.symbol}</strong><small>{titles?.[item.id]||item.label}</small></button>)}
    </nav>
  </div>;
}
export function EventTools({navigate,current}:{navigate:(tab:Tab)=>void;current?:Tab}){
 return <div className="one-tool-list">{eventCapabilities.filter(cap=>cap.tab!==current).map(cap=><button key={cap.id} onClick={()=>navigate(cap.tab)}>{cap.label}</button>)}{current!=='communication'&&<button onClick={()=>navigate('communication')}>Communication</button>}</div>;
}
export function WorkspaceDock({navigate,hasEvent,hasEvents,discover,tab,createBlank}:{createBlank:()=>void;navigate:(tab:Tab)=>void;hasEvent:boolean;hasEvents:boolean;discover:(intent:Intent)=>void;tab:Tab}){
 const [zone,setZone]=useState<DockZone|null>(null);
 const go=(tab:Tab)=>{setZone(null);navigate(tab);};
 return <OneDock zone={zone} onSelect={setZone} onCreate={()=>discover('all')} onMe={()=>go('bureau')}>
   <div className="one-tool-list">
     {zone==='ai'&&<>{hasEvent?<EventTools navigate={go} current={tab}/>:hasEvents&&<button onClick={()=>go('agenda')}><CalendarDays size={19}/>Mon agenda</button>}{tab!=='contenus'&&<button onClick={()=>go('contenus')}><LibraryBig size={19}/>Mes contenus</button>}<button onClick={()=>{setZone(null);createBlank();}}>Organiser un événement</button></>}
   </div>
 </OneDock>;
}
export function LandingDock({enter,models,create,connected,websiteOnly=false}:{websiteOnly?:boolean;enter:string;models:string;create:string;connected:boolean}){
 const [zone,setZone]=useState<DockZone|null>(null);
 return <OneDock zone={zone} onSelect={setZone} onCreate={()=>websiteOnly?document.querySelector('.website-gallery')?.scrollIntoView({behavior:'smooth'}):window.location.assign(galleryHref(connected,'all'))} onMe={()=>window.location.assign(enter)}>
   <div className="one-dock-grid">
     {zone==='ai'&&websiteOnly&&<><p className="included-tools-note">Choisissez votre site. CADENCE vous accompagne pour gérer vos événements, votre planning et vos invités.</p><a href={enter}>Mon espace</a></>}
     {zone==='ai'&&!websiteOnly&&<><a href="#fonctions" onClick={()=>setZone(null)}>Découvrir les outils</a><a href="#evenements" onClick={()=>setZone(null)}>Formats d’événement</a><a href={create}>Événement sans modèle</a><details><summary>Autres accès</summary><div className="one-dock-grid"><a href="#participants">Participer</a><a href="#professionnels">Professionnels</a><a href={models}>Modèles de sites</a><a href="#communication">Communication</a><a href="https://lemondeaime.com/">AIME ONE</a><a href="https://lemondeaime.com/point-zero/">POINT ZÉRO</a></div></details></>}
   </div>
 </OneDock>;
}
