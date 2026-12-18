import { useEffect, useState } from 'react';
import { errText, request, type Tab } from './model';
import type { StudioSummary } from './space-index';

export function useStudioIndex(enabled:boolean,tab:Tab,studioId:string){
 const [rows,setRows]=useState<StudioSummary[]>([]);
 const [loading,setLoading]=useState(enabled);
 const [error,setError]=useState('');
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
   if(!enabled)return;
   let live=true;
   // Refresh on returning from creation/editing; the event engine remains available independently.
   request<StudioSummary[]>('studio').then(v=>{if(live){setRows(v);setError('');}}).catch(e=>{if(live)setError(errText(e));}).finally(()=>{if(live)setLoading(false);});
   return()=>{live=false;};
 },[enabled,tab,studioId,attempt]);
 return {rows,loading,error,retry:()=>{setLoading(true);setError('');setAttempt(n=>n+1);}};
}
