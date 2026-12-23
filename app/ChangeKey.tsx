'use client'
import {FactorPanel} from './FactorPanel'
import {useState,useEffect} from 'react'
import {KeyRound,LockKeyhole,Eye,EyeOff,Clock3} from 'lucide-react'
import {staffReq,KeyDisplay,type Session} from './StaffAuth'
import type {T} from './CareTools'
export function ChangeKey({t,session,logout,onRotated}:{t:T;session:Session;logout:()=>void;onRotated:(key:string)=>void}){
 const [show,S]=useState(false),[open,O]=useState(false),[current,C]=useState(''),[key,K]=useState(''),[busy,B]=useState(false),[error,E]=useState(''),[now,N]=useState(()=>Date.now())
 useEffect(()=>{const k=setInterval(()=>N(Date.now()),1000);return()=>clearInterval(k)},[])
 const s=Math.max(0,Math.ceil((session.expires-now)/1000))
 async function rotate(){B(true);E('');try{const r=await staffReq({op:'rotateSelf',currentKey:current},session.token),x=await r.json() as {error?:string;accessKey?:string};if(!r.ok){E(x.error||'Access denied');if(r.status===429)logout();return}C('');if(x.accessKey)onRotated(x.accessKey)}catch{E(t('Connection unavailable.','कनेक्शन उपलब्ध नहीं।'))}finally{B(false)}}
 return <article className="security-panel"><div className="line"><div><h3><LockKeyhole size={17}/> {t('Account security','खाता सुरक्षा')}</h3><small><Clock3 size={14}/> {t('Automatic logout in','अपने आप लॉग आउट')}: {Math.floor(s/60)}:{String(s%60).padStart(2,'0')} · {t('15-minute absolute session','15 मिनट सत्र')}</small></div><button onClick={()=>O(!open)} disabled={!!key}><KeyRound/>{t('Change password / access key','पासवर्ड / एक्सेस की बदलें')}</button></div>{open&&<div className="toolpanel">{key?<KeyDisplay value={key} t={t} onDone={logout}/>:<form onSubmit={e=>{e.preventDefault();rotate()}}><p>{t('Provide the current key. A new secure random key is generated and all old sessions are revoked. Save the new key before signing in again.','वर्तमान की दें। नई सुरक्षित की बनेगी और पुराने सत्र बंद होंगे। नई की सहेजें।')}</p><label>{t('Current access key','वर्तमान एक्सेस की')}<div className="keyrow"><input type={show?'text':'password'} value={current} onChange={e=>C(e.target.value.trim())} required autoComplete="off" maxLength={128}/><button type="button" aria-label="Toggle current key" onClick={()=>S(!show)}>{show?<EyeOff/>:<Eye/>}</button></div></label><button className="primary" disabled={busy||!current}>{t('Generate replacement key','नई की बनाएं')}</button>{error&&<p role="alert" className="warning">{error}</p>}</form>}</div>}<FactorPanel key={session.token} t={t} session={session}/></article>
}
