import { WorkspaceDock } from './OneDock';
import { assembleSpaces, websiteSpaces, type SpaceEntry } from './space-index';
import { useStudioIndex } from './useStudioIndex';
import type { Intent } from './model-filter';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { CalendarPlus, Check, CircleAlert, LoaderCircle, Plus, RotateCcw, X } from 'lucide-react';
import type { Commit, Format, Modal, Plan, Tab } from './model';
import {
  dayKey,
  teamKey,
  errText,
  getLocal,
  linkKey,
  musicAccess,
  request,
  RequestError,
  setLocal,
  siteKey,
  sortTime,
} from './model';
import DayDesk, { OfflineButton, OfflineLanding } from './DayDesk';
import { Authenticated } from './Account';
import { Landing, ShowcaseRoute } from './Landing';
import { RoleBench } from './RoleBench';
import { Spaces } from './Spaces';
import { SupportRequest } from './SupportRequest';
import { publicFormats } from './catalog';
import { isPreviewFeature, isRootLanding, validEventIntent, galleryIntent, galleryRoute, galleryModelId } from './landing-routing.js';
import { cachedLaunch, deskBase, hasLocal } from './offline';
import './management.css';
import { MusicProvider, SharedMusic } from './Playlist';
import { Banner, Header, Logo } from './ui';
import Editors from './Editors';
import Guests from './Guests';
import Planner from './Planner';
import { Printable, Providers, Tasks } from './Views';
import { Budget } from './Budget';
import { Office } from './Office';
import { Agenda } from './Agenda';
import { Minisite } from './Minisite';
import { PublicSite } from './SiteView';

import type { TemplateSelection } from './OneGallery';
const OneGallery = lazy(() => import('./OneGallery'));
const StudioSite = lazy(() => import('./StudioSite'));
const ContentLibrary = lazy(() => import('./ContentLibrary'));
const studioIdFromHash=()=> /^#\/?studio\/([0-9a-f-]{36})$/i.exec(location.hash)?.[1]||'';

const publicFormatIds = publicFormats.map((format) => format.id);

function currentTab(): Tab {
  if (linkKey) return 'planning';
  const key = location.hash.replace(/^#\/?/, '');
  if(key==='studio'||studioIdFromHash())return 'studio';
  if(galleryIntent(location.hash)!==null)return 'modeles';
  return key === 'contenus' || key === 'modeles' || key === 'bureau' || key === 'agenda' || key === 'budget' || key === 'taches' || key === 'prestataires' || key === 'invites' || key === 'site' || key === 'communication'
    ? key
    : 'planning';
}
async function loadEvents() {
  // Opening a new account must not copy sample events or guest lists.
  return request<Plan[]>(linkKey ? `events?partage=${encodeURIComponent(linkKey)}` : 'events');
}
export default function App() {
  const showcase = new URLSearchParams(window.location.search).get('vitrine');
  if (isPreviewFeature(showcase)) return <ShowcaseRoute feature={showcase} />;
  const space = new URLSearchParams(window.location.search).get('espace');
  if (space === 'participant' || space === 'prestataire' || space === 'equipe') {
    return <Spaces role={space === 'equipe' ? 'team' : space === 'prestataire' ? 'provider' : 'participant'} />;
  }
  if (new URLSearchParams(window.location.search).get('roles') === 'essai') return <RoleBench />;
  if (siteKey) return <PublicSite />;
  if (teamKey) return <DayDesk />;
  if (musicAccess) return <SharedMusic />;
  if (linkKey) return <Workspace />;
  if (isRootLanding(window.location.pathname, window.location.search, window.location.hash)) return <Landing />;
  if (!navigator.onLine || cachedLaunch) return dayKey ? <DayDesk /> : <OfflineLanding />;
  return <Authenticated>{dayKey ? <DayDesk /> : <Workspace />}</Authenticated>;
}
function Workspace() {
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [formats, setFormats] = useState<Format[]>([]);
  const [activeId, setActiveId] = useState(getLocal('actif') || '');
  const [tab, setTab] = useState<Tab>(currentTab);
  const [studioId,setStudioId]=useState(studioIdFromHash);
  const [selectedModel,setSelectedModel]=useState(()=>galleryModelId(location.hash));
  const [siteOrigin,setSiteOrigin]=useState<{siteId:string;eventId:string}|null>(null);
  const linkedCreation=useRef<((id:string)=>Promise<boolean>)|null>(null);
  const [creationKind,setCreationKind]=useState<Intent>(()=>galleryIntent(location.hash)||'all');
  const studioDirty=useRef(false);
  const lastHash=useRef(location.hash);
  const onStudioDirty=useCallback((dirty:boolean)=>{studioDirty.current=dirty;},[]);
  const [modal, setModal] = useState<Modal | null>(null);
  const [templateSelection,setTemplateSelection] = useState<TemplateSelection>();
  const [initialFormatId, setInitialFormatId] = useState<string | undefined>(undefined);
  const [creationIntent, setCreationIntent] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('creation')) return null;
    return validEventIntent(params.get('creation'), publicFormatIds) || '1';
  });
  const creationOpened = useRef(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const [mutationError, setMutationError] = useState('');
  const [toast, setToast] = useState('');
  const [day, setDay] = useState(0);
  const [focusId, setFocusId] = useState('');
  const [providerFilter, setProviderFilter] = useState('');
  const [past, setPast] = useState<Plan[]>([]);
  const [future, setFuture] = useState<Plan[]>([]);
  const lock = useRef(false);
  const plan = plans.find((p) => p.id === activeId) || plans[0];
  const format = formats.find((f) => f.id === plan?.format_id) || formats[0];
  const readOnly = !!linkKey;
  const studioIndex = useStudioIndex(!readOnly,tab,studioId);
  const spaces = assembleSpaces(plans,formats,studioIndex.rows);
  const spaceIndex = {...studioIndex,spaces};
  const eventContext = !['studio','contenus','bureau','modeles'].includes(tab)?plan:undefined;
  const currentId = plan?.id;
  const fetchEvents = useCallback(async () => setPlans(await loadEvents()), []);
  function retry() {
    setLoading(true);
    setProblem('');
    setAttempt((n) => n + 1);
  }
  useEffect(() => {
    let active = true;
    Promise.all([request<Format[]>('formats'), loadEvents()])
      .then(([types, events]) => {
        if (!active) return;
        if (!types.length) throw new Error();
        setFormats(types);
        setPlans(events);
      })
      .catch((e) => {
        if (active) setProblem(errText(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  useEffect(() => {
    if (creationIntent === null || !formats.length || linkKey || creationOpened.current) return;
    const intent = validEventIntent(creationIntent, formats.map((format) => format.id));
    setInitialFormatId(intent && intent !== '1' ? intent : undefined);
    setModal({ kind: 'event', action: 'create' });
    creationOpened.current = true;
  }, [creationIntent, formats]);
  useEffect(() => {
    const change = () => {
      if(location.hash===lastHash.current)return;
      if(studioDirty.current&&!window.confirm('Quitter le Studio sans enregistrer ?')){window.history.replaceState(window.history.state,'',location.pathname+location.search+lastHash.current);return;}
      studioDirty.current=false;lastHash.current=location.hash;setTab(currentTab());setStudioId(studioIdFromHash());setCreationKind(galleryIntent(location.hash)||'all');setSelectedModel(galleryModelId(location.hash));setSiteOrigin(null);
    };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!readOnly || !currentId) return;
    const interval = window.setInterval(() => {
      if (!document.hidden)
        void fetchEvents().catch((e) => {
          if (e instanceof RequestError && e.status === 404) setProblem(e.message);
          else setMutationError(errText(e));
        });
    }, 30000);
    return () => window.clearInterval(interval);
  }, [readOnly, currentId, fetchEvents]);
  function navigate(to: Tab, intent:Intent='all') {
    if (tab !== to || (to==='studio'&&studioId) || (to==='modeles'&&(creationKind!==intent||selectedModel))) {
      if(studioDirty.current&&!window.confirm('Quitter le Studio sans enregistrer ?'))return false;
      studioDirty.current=false;location.hash = '/' + (to==='modeles'?galleryRoute(intent):to);lastHash.current=location.hash;
      setTab(to);setStudioId('');setCreationKind(intent);setSelectedModel(null);
      if(['bureau','modeles','studio','contenus'].includes(to))setSiteOrigin(null);
    }
    setProviderFilter('');
    setFocusId('');return true;
  }
  function openStudio(id:string){
    if(readOnly||lock.current)return;
    if(studioDirty.current&&!window.confirm('Quitter le Studio sans enregistrer ?'))return;
    studioDirty.current=false;location.hash='/studio/'+id;lastHash.current=location.hash;setStudioId(id);setTab('studio');setCreationKind('all');setSelectedModel(null);setSiteOrigin(null);window.scrollTo(0,0);
  }
  function select(id: string, destination: Tab = 'site') {
    if (lock.current||!navigate(destination)) return false;
    if(siteOrigin&&siteOrigin.eventId!==id)setSiteOrigin(null);
    setActiveId(id);
    setLocal('actif', id);
    setDay(0);
    setPast([]);
    setFuture([]);
    setMutationError('');
    window.scrollTo(0, 0);return true;
  }
  function visitFromSite(id:string,destination:Tab){const from=studioId;if(select(id,destination)&&from)setSiteOrigin({siteId:from,eventId:id});}
  function createForSite(done:(id:string)=>Promise<boolean>){if(readOnly||lock.current||modal)return;linkedCreation.current=done;setInitialFormatId(undefined);setTemplateSelection(undefined);setMutationError('');setModal({kind:'event',action:'create'});}
  function openSpace(space:SpaceEntry){
    if(readOnly)return;
    if(space.engine==='studio')openStudio(space.id);
    else select(space.id,'site');
  }
  function discover(intent:Intent){navigate('modeles',intent);}
  function clearCreationRequest() {
    setInitialFormatId(undefined);
    setTemplateSelection(undefined);
    if (creationIntent === null) return;
    setCreationIntent(null);
    creationOpened.current = false;
    const url = new URL(window.location.href);
    url.searchParams.delete('creation');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }
  function open(value: Modal) {
    setMutationError('');
    if (value.kind === 'event' && value.action === 'create' && creationIntent === null) {
      setInitialFormatId(undefined);setTemplateSelection(undefined);
    }
    setModal(value);
  }
  function chooseTemplate(selection:TemplateSelection) {
    if(readOnly||lock.current) return;
    setInitialFormatId(selection.formatId);setTemplateSelection(selection);setMutationError('');
    setModal({kind:'event',action:'create'});
  }
  function close() {
    if (!lock.current) {
      setMutationError('');
      setModal(null);linkedCreation.current=null;
      clearCreationRequest();
    }
  }
  async function mutate(method: 'POST' | 'PUT' | 'DELETE', body: object, optimistic?: Plan) {
    if (lock.current || readOnly) return null;
    if (!navigator.onLine) {
      setMutationError('Utilisez le pack du jour J pour travailler sans réseau.');
      return null;
    }
    lock.current = true;
    setSaving(true);
    setMutationError('');
    setToast('');
    if (optimistic) setPlans((items) => items.map((p) => (p.id === optimistic.id ? optimistic : p)));
    try {
      const result = await request<Plan>('events', method, body);
      try {
        await fetchEvents();
      } catch {
        setPlans((items) =>
          method === 'DELETE'
            ? items.filter((p) => p.id !== plan.id)
            : method === 'POST'
              ? [...items, result]
              : items.map((p) => (p.id === result.id ? result : p)),
        );
        setMutationError('Modifications enregistrées. Actualisation du planning indisponible.');
      }
      return result;
    } catch (e) {
      setPlans(plans);
      setMutationError(errText(e));
      if (e instanceof RequestError && e.status === 409) {
        setPast([]);
        setFuture([]);
        await fetchEvents().catch(() => setProblem('Rechargez la page pour synchroniser le planning.'));
      }
      return null;
    } finally {
      setSaving(false);
      lock.current = false;
    }
  }
  const commit: Commit = async (next, message, mode = 'normal', share) => {
    const value = { ...next, share_key: plan.share_key, revision: plan.revision };
    const result = await mutate('PUT', { event: value, id: plan.id, revision: plan.revision, share }, value);
    if (!result) return false;
    if (mode === 'normal') {
      setPast((p) => [...p.slice(-24), plan]);
      setFuture([]);
    }
    if (mode === 'undo') {
      setPast((p) => p.slice(0, -1));
      setFuture((f) => [...f, plan]);
    }
    if (mode === 'redo') {
      setFuture((f) => f.slice(0, -1));
      setPast((p) => [...p, plan]);
    }
    if (providerFilter && !value.providers.some((p) => p.id === providerFilter)) setProviderFilter('');
    if (mode !== 'share') setToast(message);
    return true;
  };
  function history(redo: boolean) {
    const before = (redo ? future : past).at(-1);
    if (before && before.id === plan.id)
      void commit(before, redo ? 'Modification rétablie' : 'Modification annulée', redo ? 'redo' : 'undo');
  }
  async function create(event: Plan) {
    const result = await mutate('POST', { event });
    if (result) {
      const attach=linkedCreation.current;
      if(attach){linkedCreation.current=null;lock.current=true;setSaving(true);let linked=false;try{linked=await attach(result.id);}catch{/* event already exists; user can associate it from the Studio */}finally{lock.current=false;setSaving(false);}setToast(linked?'Événement associé à votre site.':'Événement créé. Association à terminer depuis le site.');}
      else{select(result.id, 'site');setToast('Événement créé. Personnalisez votre site.');}
    }
    return !!result;
  }
  async function remove() {
    const result = await mutate('DELETE', { id: plan.id, revision: plan.revision });
    if (result) {
      select(plans.find((p) => p.id !== plan.id)?.id || '', 'planning');
      setToast('Événement supprimé');
    }
    return !!result;
  }
  if (offline && !linkKey) return <OfflineLanding />;
  if (loading || problem)
    return (
      <main className="app-state">
        <Logo />
        {loading ? (
          <>
            <LoaderCircle className="spin accent" size={25} />
            <p>Chargement du planning…</p>
          </>
        ) : (
          <>
            <p role="alert">{problem}</p>
            {!readOnly && hasLocal() && (
              <a href={deskBase()} className="btn primary">
                Ouvrir le pack hors-ligne
              </a>
            )}
            <button className="btn" onClick={retry}>
              <RotateCcw size={16} />
              Réessayer
            </button>
            {readOnly && (
              <a className="accent" href="/">
                Ouvrir mon espace
              </a>
            )}
          </>
        )}
      </main>
    );
  const control = { plan, readOnly, open, saving, commit };
  return (
    <MusicProvider key={currentId} plan={readOnly ? undefined : plan}>
      <div className="app-shell">
        <Header
          plans={plans}
          active={eventContext}
          spaces={websiteSpaces(spaces)}
          activeSpaceKey={studioId?'studio:'+studioId:eventContext?'event:'+eventContext.id:undefined}
          openSpace={openSpace}
          formats={formats}
          select={select}
          navigate={navigate}
          open={open}
          tab={tab}
          readOnly={readOnly}
          showCommunication={!readOnly}
        />
        <main className="page-limit workspace">
          {siteOrigin&&eventContext?.id===siteOrigin.eventId&&<button type="button" className="btn subtle return-to-site" onClick={()=>openStudio(siteOrigin.siteId)}>← Retour à mon site</button>}
          {tab === 'modeles' && !readOnly ? <Suspense fallback={<p role="status">Chargement des modèles…</p>}><OneGallery key={creationKind+':'+(selectedModel||'')} initialModel={selectedModel} initialIntent={creationKind} formats={formats} choose={chooseTemplate} openStudio={openStudio}/></Suspense> : tab==='studio' && !readOnly ? <Suspense fallback={<p role="status">Chargement du Studio…</p>}><StudioSite key={studioId||'list'} id={studioId} index={spaceIndex} openSpace={openSpace} back={()=>navigate('bureau')} create={()=>discover('site')} onDirty={onStudioDirty} plans={plans} visit={visitFromSite} createEvent={createForSite}/></Suspense> : tab==='contenus' && !readOnly ? <Suspense fallback={<p role="status">Chargement des contenus…</p>}><ContentLibrary back={()=>navigate('bureau')} onDirty={onStudioDirty}/></Suspense> : tab === 'bureau' && !readOnly ? <Office plans={plans} index={spaceIndex} visit={select} openSpace={openSpace} discover={discover}/> : plan && format ? (
            <>
              <Banner
                plan={plan}
                format={format}
                open={open}
                readOnly={readOnly}
                compact={!readOnly}
                offline={!readOnly && <OfflineButton plan={plan} />}
              />
              {tab === 'agenda' && !readOnly && <Agenda plans={plans} visit={(id, n) => { select(id, 'planning'); setDay(n); }} />}
              {tab === 'planning' && (
                <Planner
                  key={plan.id}
                  {...control}
                  day={day}
                  setDay={(n) => {
                    setDay(n);
                    setFocusId('');
                  }}
                  focusId={focusId}
                  history={history}
                  canUndo={!!past.length}
                  canRedo={!!future.length}
                  providerFilter={providerFilter}
                  setProviderFilter={setProviderFilter}
                  blocked={!!modal}
                />
              )}
              {tab === 'prestataires' && (
                <Providers
                  {...control}
                  showSchedule={(id) => {
                    navigate('planning');
                    setProviderFilter(id);
                    setDay(plan.moments.filter((m) => m.provider === id).sort(sortTime)[0]?.day || 0);
                  }}
                />
              )}
              {tab === 'invites' && !readOnly && <Guests key={plan.id} plan={plan} />}
              {tab === 'budget' && !readOnly && <Budget {...control} />}
              {tab === 'taches' && <Tasks {...control} />}
              {tab === 'site' && !readOnly && (
                <Minisite key={plan.id} plan={plan} format={format} commit={commit} saving={saving} navigate={navigate} />
              )}
              {tab === 'communication' && !readOnly && <SupportRequest plan={plan} />}
            </>
          ) : (
            <section className="app-state no-events">
              <CalendarPlus className="accent" size={38} />
              <h1>Créez votre événement</h1>
              <button className="btn primary" onClick={() => open({ kind: 'event', action: 'create' })}>
                <Plus size={18} />
                Nouvel événement
              </button>
            </section>
          )}
        </main>
        {!readOnly&&!(tab==='studio'&&studioId)&&!(tab==='site'&&plan)&&!modal&&<WorkspaceDock key={tab} tab={tab} navigate={navigate} hasEvent={!!eventContext} hasEvents={plans.length>0} discover={discover} createBlank={()=>open({kind:'event',action:'create'})}/>}
        {modal && (plan || modal.kind === 'help' || (modal.kind === 'event' && modal.action === 'create')) && (
          <Editors
            {...control}
            formats={formats}
            reusableProviders={readOnly ? [] : plans.filter(p => p.id !== plan?.id).flatMap(p => p.providers).filter(p => p.name.trim()).map(p => ({ name: p.name, role: p.role || '', email: p.email || '', phone: p.phone || '', website: p.website || '' }))}
            initialFormatId={initialFormatId}
            templateSelection={templateSelection}
            siteLinked={tab==='studio'&&!!studioId}
            modal={modal}
            close={close}
            create={create}
            remove={remove}
            error={mutationError}
            onMoment={(m) => {
              setDay(m.day);
              setFocusId(m.id);
            }}
          />
        )}
        {!modal && (toast || mutationError) && (
          <div className={'toast' + (mutationError ? ' failure' : '')} role="status">
            {mutationError ? <CircleAlert size={17} /> : <Check size={17} />}
            {mutationError || toast}
            <button
              aria-label="Masquer"
              onClick={() => {
                setToast('');
                setMutationError('');
              }}
            >
              <X size={15} />
            </button>
          </div>
        )}
      </div>
      {plan && <Printable plan={plan} />}
    </MusicProvider>
  );
}
