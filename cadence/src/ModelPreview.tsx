import { useState } from 'react';
import { ArrowUpRight, Menu, Monitor, Smartphone } from 'lucide-react';
import type { OneModel } from '../server/one-catalogue.js';
import type { IdentityFields } from './identity';
import type { SiteFamily } from './site-families';
import { previewContent } from './model-preview';
import './model-preview.css';

type Props={model:OneModel;family:SiteFamily;card?:IdentityFields|null};

// No active links, forms, or booking calls in the catalogue. The outer card is
// the accessible control; these are representations of its future visitor site.
function Screen({model,family,card,mobile=false}:Props&{mobile?:boolean}){
 const content=previewContent(family.id,model,card);
 return <span className={'model-screen'+(mobile?' mobile-screen':'')}>
  <span className="screen-photo"><img src={model.cover} alt="" loading="lazy" decoding="async"/></span>
  <span className="screen-nav"><strong>{content.title}</strong>{mobile?<Menu aria-hidden="true"/>:<span className="screen-nav-links">{content.pages.slice(0,2).map(p=><span key={p}>{p}</span>)}<span>Contact</span></span>}</span>
  <span className="screen-hero">
   {content.subtitle&&<span className="screen-subtitle">{content.subtitle}</span>}
   <strong className="screen-title">{content.title}</strong>
   <span className="screen-description">{content.description}</span>
   <span className="screen-actions">{content.actions.map((action,i)=><span className={'screen-action'+(i===0?' main-action':'')} key={action}>{action}</span>)}</span>
  </span>
  <span className="screen-bottom"><strong>{content.pages[0]||'À propos'}</strong><span>{content.pages.slice(1).map(p=><span key={p}>{p} <ArrowUpRight aria-hidden="true"/></span>)}</span></span>
 </span>;
}
export function ModelDevices(props:Props){
 return <span className="model-devices" aria-hidden="true">
  <span className="model-desktop"><span className="model-monitor"><Screen {...props}/><span className="monitor-chin"/></span><span className="monitor-stand"/></span>
  <span className="model-phone"><Screen {...props} mobile/></span>
 </span>;
}
export function ModelPreviewDetail(props:Props){
 const [mobile,setMobile]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(max-width: 700px)').matches);
 return <div className="model-preview-detail">
  <div className="model-preview-switch" aria-label="Format de l’aperçu">
   <button type="button" className="btn" aria-pressed={!mobile} onClick={()=>setMobile(false)}><Monitor size={16}/> Ordinateur</button>
   <button type="button" className="btn" aria-pressed={mobile} onClick={()=>setMobile(true)}><Smartphone size={16}/> Mobile</button>
  </div>
  <div className={'model-preview-full'+(mobile?' full-mobile':'')}><Screen {...props} mobile={mobile}/></div>
  <p className="model-preview-note">Aperçu du site. Les actions illustrent la présentation ; elles ne sont pas activées par cet aperçu.</p>
 </div>;
}
