import { useState } from 'react';
import type { Plan, Tab } from './model';
import { CalendarDays, UsersRound, Plus, LayoutGrid, Globe, LibraryBig, BriefcaseBusiness, ShoppingBag } from 'lucide-react';
import { IdentityCard } from './Identity';
import { filterSpaces, type SpaceEntry, type SpaceFilter } from './space-index';
import { SpaceCards, SpaceIndexStatus, type SpaceIndexState } from './StudioSpaces';
import type { Intent } from './model-filter';
import './office.css';

const filters=[{id:'all',label:'Tout',icon:LayoutGrid},{id:'event',label:'Événements',icon:CalendarDays},{id:'site',label:'Sites',icon:Globe},{id:'activity',label:'Activités',icon:BriefcaseBusiness},{id:'shop',label:'Boutiques',icon:ShoppingBag}] as const;
export function Office({plans,index,navigate,visit,openSpace,discover}:{plans:Plan[];index:SpaceIndexState;navigate:(tab:Tab)=>void;visit:(id:string,tab:Tab)=>void;openSpace:(space:SpaceEntry)=>void;discover:(intent:Intent)=>void}){
 const [section,setSection]=useState<SpaceFilter|'relations'>('all');
 const [query,setQuery]=useState('');
 const match=(value:string)=>value.toLocaleLowerCase('fr').includes(query.trim().toLocaleLowerCase('fr'));
 const visible=filterSpaces(index.spaces,section==='relations'?'all':section,query);
 const intent=section==='event'||section==='site'||section==='activity'||section==='shop'?section:'all';
 return <section className="office-home">
   <div className="office-heading"><div><h1>Mes espaces</h1><p>Une carte pour toutes vos activités.</p></div><button className="btn primary" onClick={()=>discover('all')}><Plus size={18}/>Créer un espace</button></div>
   <IdentityCard discover={()=>discover('all')}/>
   <div className="office-heading office-project-heading">
     <div className="office-actions" aria-label="Filtrer mes espaces">
       {filters.map(f=><button key={f.id} className="btn" aria-pressed={section===f.id} onClick={()=>setSection(f.id)}><f.icon size={16}/>{f.label}</button>)}
       <button className="btn" aria-pressed={section==='relations'} onClick={()=>setSection('relations')}><UsersRound size={16}/>Relations</button>
     </div>
     <label className="office-search"><span>Rechercher</span><input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
   </div>
   <div className="office-quick-links"><button className="btn" onClick={()=>navigate('contenus')}><LibraryBig size={17}/>Mes contenus</button><button className="btn" onClick={()=>navigate('agenda')} disabled={!plans.length}><CalendarDays size={17}/>Mon agenda</button></div>
   {section==='relations'?<div className="office-grid">
     {plans.flatMap(p=>p.providers.filter(v=>match(v.name+' '+v.role)).map(v=><button key={p.id+':'+v.id} className="btn office-relation" onClick={()=>visit(p.id,'prestataires')}><span><strong>{v.name}</strong> · {v.role}<br/><small>{p.title}</small></span></button>))}
     {!plans.some(p=>p.providers.some(v=>match(v.name+' '+v.role)))&&<p>Aucune relation trouvée.</p>}
   </div>:<>
     {section!=='event'&&<SpaceIndexStatus index={index}/>}
     <SpaceCards spaces={visible} open={openSpace} visit={visit}/>
     {!visible.length&&(section==='event'||!index.loading&&!index.error)&&<div className="panel office-empty"><h2>{query?'Aucun espace correspondant':'Créer un espace'}</h2>{query?<button className="btn" onClick={()=>setQuery('')}>Effacer la recherche</button>:<button className="btn primary" onClick={()=>discover(intent)}><Plus size={16}/>Découvrir les modèles</button>}</div>}
   </>}
 </section>;
}
