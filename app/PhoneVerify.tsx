'use client'
import {useEffect,useState} from 'react'
import {isIntlPhone} from './inventory'
export function PhoneVerify({phone,hi,onVerified}:{phone:string;hi:boolean;onVerified:(v:string)=>void}){
 if(!isIntlPhone(phone))return <small>{hi?'SMS सत्यापन के लिए +91 के साथ नंबर लिखें।':'Include country code (e.g. +91) for SMS verification.'}</small>
 return <Control key={phone} phone={phone} hi={hi} onVerified={onVerified}/>
}
function Control({phone,hi,onVerified}:{phone:string;hi:boolean;onVerified:(v:string)=>void}){
 const t=(en:string,hn:string)=>hi?hn:en
 const [phase,setPhase]=useState('loading'),[busy,setBusy]=useState(false),[code,setCode]=useState(''),[error,setError]=useState('')
 async function request(op:string){
  setBusy(true);setError('')
  try{
   const r=await fetch('/api/otp',{method:'POST',headers:{'x-mediflow':'1','Content-Type':'application/json'},body:JSON.stringify({op,phone,code:op==='check'?code:undefined})})
   if(!r.ok){
    if(r.status===409)setPhase('ready')
    if(op==='status')setPhase('unavailable')
    setError(r.status===429?t('Attempt limit reached. Retry later.','सीमा पूरी हुई। बाद में प्रयास करें।'):r.status===422?t('Incorrect code.','गलत कोड।'):r.status===409?t('Request a new code.','नया कोड मँगाएँ।'):t('SMS verification unavailable.','SMS सत्यापन उपलब्ध नहीं है।'))
    return
   }
   const result=await r.json() as {verified:boolean;configured?:boolean}
   if(result.verified)onVerified(phone)
   setPhase(result.verified?'verified':op==='send'?'sent':result.configured?'ready':'offline')
  }catch{setError(t('Check your connection and retry.','नेटवर्क जाँचें और पुनः कोशिश करें।'));if(op==='status')setPhase('unavailable')}
  finally{setBusy(false);setCode('')}
 }
 useEffect(()=>{const id=setTimeout(()=>void request('status'),450);return()=>clearTimeout(id)},[phone])
 useEffect(()=>{if(phase!=='verified')return;const id=setInterval(()=>void request('status'),30000);return()=>clearInterval(id)},[phase])
 return <div aria-live="polite">
 {phase==='verified'&&<strong>{t('Mobile verified','मोबाइल सत्यापित')}</strong>}
 {phase==='offline'&&<small>{t('SMS verification provider not connected.','SMS सत्यापन सेवा जुड़ी नहीं है।')}</small>}
 {phase==='loading'&&<small>{t('Checking verification…','सत्यापन जाँच रहे हैं…')}</small>}
 {phase==='unavailable'&&<button type="button" disabled={busy} onClick={()=>request('status')}>{t('Retry','फिर कोशिश करें')}</button>}
 {phase==='sent'&&<><label>{t('SMS code','SMS कोड')}<input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/></label>
 <button type="button" disabled={busy||code.length<4} onClick={()=>request('check')}>{t('Verify code','कोड सत्यापित करें')}</button></>}
 {(phase==='ready'||phase==='sent')&&<button type="button" disabled={busy} onClick={()=>request('send')}>{phase==='sent'?t('Resend SMS','SMS फिर भेजें'):t('Send verification SMS','सत्यापन SMS भेजें')}</button>}
 {error&&<p role="alert">{error}</p>}
 </div>
}
