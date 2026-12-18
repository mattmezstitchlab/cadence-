import { useState } from 'react';
import type { Plan, Tab } from './model';
import { Plus } from 'lucide-react';
import { IdentityCard } from './Identity';
import { filterSpaces, websiteSpaces, type SpaceEntry, type SpaceFilter } from './space-index';
import { SpaceCards, SpaceIndexStatus, type SpaceIndexState } from './StudioSpaces';
import type { Intent } from './model-filter';
import './office.css';

const filters=[{id:'all',label:'Tout'},{id:'event',label:'Événements'},{id:'site',label:'Sites'},{id:'activity',label:'Activités'},{id:'shop',label:'Boutiques'},{id:'relations',label:'Relations'}] as const;
export function Office({plans,index,visit,openSpace,discover}:{plans:Plan[];index:SpaceIndexState;visit:(id:string,tab:Tab)=>void;openSpace:(space:SpaceEntry)=>void;discover:(intent:Intent)=>void}){
 const [section,setSection]=useState<SpaceFilter|'relations'>('all');
 const [query,setQuery]=useState('');
 const match=(value:string)=>value.toLocaleLowerCase('fr').includes(query.trim().toLocaleLowerCase('fr'));
 const visible=filterSpaces(section==='all'?websiteSpaces(index.spaces):index.spaces,section==='relations'?'all':section,query);
 const intent=section==='event'||section==='site'||section==='activity'||section==='shop'?section:'all';
 return <section className="office-home">
   <div className="office-heading"><h1>Mes espaces</h1></div>
   <IdentityCard discover={()=>discover('all')} hasSpaces={index.spaces.length>0}/>
   {(index.spaces.length>0||plans.length>0)&&<details className="office-filters"><summary>Filtrer les espaces</summary><div className="office-actions"><label>Type <select value={section} onChange={e=>setSection(e.target.value as SpaceFilter|'relations')}>{filters.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}</select></label><label className="office-search"><span>Rechercher</span><input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label></div></details>}
   {section==='relations'?<div className="office-grid">
     {plans.flatMap(p=>p.providers.filter(v=>match(v.name+' '+v.role)).map(v=><button key={p.id+':'+v.id} className="btn office-relation" onClick={()=>visit(p.id,'prestataires')}><span><strong>{v.name}</strong> · {v.role}<br/><small>{p.title}</small></span></button>))}
     {!plans.some(p=>p.providers.some(v=>match(v.name+' '+v.role)))&&<p>Aucune relation trouvée.</p>}
   </div>:<>
     {section!=='event'&&<SpaceIndexStatus index={index}/>}
     <SpaceCards spaces={visible} open={openSpace} visit={visit}/>
     {!visible.length&&(query||section!=='all')&&(section==='event'||!index.loading&&!index.error)&&<div className="panel office-empty"><h2>{query?'Aucun espace correspondant':'Créer un espace'}</h2>{query?<button className="btn" onClick={()=>setQuery('')}>Effacer la recherche</button>:<button className="btn primary" onClick={()=>discover(intent)}><Plus size={16}/>Découvrir les modèles</button>}</div>}
   </>}
 </section>;
}
