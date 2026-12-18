import { lazy, Suspense, useState } from 'react';
import type { Plan, Tab } from './model';
import { displayDate } from './model';
import { CalendarDays, UsersRound, Plus, ArrowUpRight, LayoutGrid, Globe, LibraryBig } from 'lucide-react';
import { IdentityCard } from './Identity';
import { eventCapabilities } from './capabilities';
import { publicFormats } from './catalog';
import './office.css';
const StudioSpaces=lazy(()=>import('./StudioSpaces'));

export function Office({ plans, navigate, visit, create, openStudio }: { plans: Plan[]; navigate: (tab: Tab) => void; visit: (id: string, tab: Tab) => void; create: () => void; openStudio:(id:string)=>void }) {
  const [section, setSection] = useState<'relations' | 'activity' | 'sites'>('activity');
  const [query, setQuery] = useState('');
  const match = (value: string) => value.toLowerCase().includes(query.trim().toLowerCase());
  return <section className="office-home">
    <div className="office-heading"><div><h1>Mes espaces</h1><p>Une carte pour toutes vos activités.</p></div><div className="office-actions"><button className="btn primary" onClick={()=>navigate('modeles')}><Globe size={18}/>Découvrir les modèles</button><button className="btn" onClick={create}><Plus size={18}/>Créer un événement</button></div></div>
    <IdentityCard/>
    <div className="office-heading office-project-heading">
      <div className="office-actions" aria-label="Vues de mes espaces">
        <button className="btn" aria-pressed={section==='activity'} onClick={()=>setSection('activity')}><LayoutGrid size={18}/>Mes événements</button>
        <button className="btn" aria-pressed={section==='sites'} onClick={()=>setSection('sites')}><Globe size={18}/>Mes sites</button>
        <button className="btn" aria-pressed={section==='relations'} onClick={()=>setSection('relations')}><UsersRound size={18}/>Mes relations</button>
        <button className="btn" onClick={()=>navigate('contenus')}><LibraryBig size={18}/>Mes contenus</button>
        <button className="btn" onClick={()=>navigate('agenda')} disabled={!plans.length}><CalendarDays size={18}/>Mon agenda</button>
      </div>
      <label className="office-search">Rechercher <input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    </div>
    {section==='sites'?<Suspense fallback={<p role="status">Chargement des sites…</p>}><StudioSpaces open={openStudio} create={()=>navigate('modeles')} query={query}/></Suspense>:section==='activity' ? <div className="office-grid">
      {plans.filter(p=>match(p.title+' '+p.venue)).map(p=>
        <article className="panel office-space" key={p.id}>
          {publicFormats.find(f=>f.id===p.format_id)?.cover&&<img className="office-cover" src={publicFormats.find(f=>f.id===p.format_id)?.cover} alt="" loading="lazy"/>}
          <div className="office-space-title"><div><h2>{p.title}</h2><p>{displayDate(p.date,'short')}{p.venue ? ' · '+p.venue : ''}</p></div>
          <button className="btn" onClick={()=>visit(p.id,'site')} aria-label={'Ouvrir le Studio de '+p.title}><ArrowUpRight size={18}/></button></div>
          <div className="office-modules">
            {eventCapabilities.map(cap=><button key={cap.id} className="btn" onClick={()=>visit(p.id,cap.tab)}>{cap.label}</button>)}
          </div>
        </article>)}
      {!plans.length && <div className="panel office-empty"><h2>Votre premier espace</h2><p>Choisissez le format de votre événement : le Studio et ses modules s’ouvriront dans le même espace.</p><button className="btn primary" onClick={create}><Plus size={16}/>Créer un événement</button></div>}
      {!!plans.length && !plans.some(p=>match(p.title+' '+p.venue)) && <p>Aucun événement ne correspond à la recherche.</p>}
    </div> : <div className="office-grid">
      {plans.flatMap(p=>p.providers.filter(v=>match(v.name+' '+v.role)).map(v=>
        <button key={p.id+':'+v.id} className="btn office-relation" onClick={()=>visit(p.id,'prestataires')}>
          <span><strong>{v.name}</strong> · {v.role}<br/><small>{p.title}</small></span>
        </button>))}
      {!plans.some(p=>p.providers.some(v=>match(v.name+' '+v.role))) && <p>Aucune relation trouvée.</p>}
    </div>}
  </section>;
}
