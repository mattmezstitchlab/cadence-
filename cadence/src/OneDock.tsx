import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, Globe, LayoutGrid, LibraryBig, Plus, UserRound, X, BriefcaseBusiness, ShoppingBag } from 'lucide-react';
import type { Tab } from './model';
import { eventCapabilities } from './capabilities';
import type { Intent } from './model-filter';
import { galleryHref } from './landing-routing.js';

export type DockZone = 'ai' | 'plus' | 'me';
const zones = [{ id:'ai', label:'Outils', symbol:'AI' }, { id:'plus', label:'Créer', symbol:'+' }, { id:'me', label:'Mon espace', symbol:'ME' }] as const;
export function OneDock({zone,onSelect,children,titles}:{zone:DockZone|null;onSelect:(zone:DockZone|null)=>void;children:ReactNode;titles?:Partial<Record<DockZone,string>>}){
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
      {zones.map((item,index)=><button key={item.id} ref={element=>{buttons.current[index]=element;}} type="button" aria-expanded={zone===item.id} aria-controls={zone===item.id?id:undefined} onClick={()=>onSelect(zone===item.id?null:item.id)}><strong>{item.id==='plus'?<Plus size={23}/>:item.symbol}</strong><small>{item.label}</small></button>)}
    </nav>
  </div>;
}
export function WorkspaceDock({navigate,create,hasEvent,discover}:{navigate:(tab:Tab)=>void;create:()=>void;hasEvent:boolean;discover:(intent:Intent)=>void}){
 const [zone,setZone]=useState<DockZone|null>(null);
 const go=(tab:Tab)=>{setZone(null);navigate(tab);};
 const pick=(intent:Intent)=>{setZone(null);discover(intent);};
 return <OneDock zone={zone} onSelect={setZone}>
   <div className="one-dock-grid">
     {zone==='ai'&&<>{hasEvent&&eventCapabilities.map(cap=><button key={cap.id} onClick={()=>go(cap.tab)}>{cap.label}</button>)}<button onClick={()=>go('contenus')}><LibraryBig size={19}/>Mes contenus</button><button onClick={()=>go('modeles')}><LayoutGrid size={19}/>Modèles</button></>}
     {zone==='plus'&&<><button onClick={()=>pick('event')}><CalendarDays size={19}/>Événement</button><button onClick={()=>pick('site')}><Globe size={19}/>Site</button><button onClick={()=>pick('activity')}><BriefcaseBusiness size={19}/>Activité</button><button onClick={()=>pick('shop')}><ShoppingBag size={19}/>Boutique</button><button onClick={()=>pick('all')}><LayoutGrid size={19}/>Tous les modèles</button><button onClick={()=>{setZone(null);create();}}>Événement sans modèle</button></>}
     {zone==='me'&&<><button onClick={()=>go('bureau')}><UserRound size={19}/>Ma carte</button><button onClick={()=>go('bureau')}><LayoutGrid size={19}/>Mes espaces</button><button onClick={()=>go('studio')}><Globe size={19}/>Mes sites</button><button onClick={()=>go('contenus')}><LibraryBig size={19}/>Mes contenus</button></>}
   </div>
 </OneDock>;
}
export function LandingDock({enter,models,create,connected}:{enter:string;models:string;create:string;connected:boolean}){
 const [zone,setZone]=useState<DockZone|null>(null);
 return <OneDock zone={zone} onSelect={setZone}>
   <div className="one-dock-grid">
     {zone==='ai'&&<><a href="#fonctions" onClick={()=>setZone(null)}>Découvrir les outils</a><a href="#evenements" onClick={()=>setZone(null)}>Formats d’événement</a><a href={models}>Modèles de sites</a></>}
     {zone==='plus'&&<><a href={enter}>Créer ma carte</a><a href={galleryHref(connected,'event')}>Événement</a><a href={galleryHref(connected,'site')}>Site</a><a href={galleryHref(connected,'activity')}>Activité</a><a href={galleryHref(connected,'shop')}>Boutique</a><a href={create}>Événement sans modèle</a></>}
     {zone==='me'&&<a href={enter}><UserRound size={19}/>Mon espace</a>}
   </div>
 </OneDock>;
}
