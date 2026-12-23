'use client'
import {useEffect,useState} from 'react'
import {Smartphone,X} from 'lucide-react'
import type {T} from './CareTools'

type InstallPromptEvent=Event & {prompt:()=>Promise<void>;userChoice:Promise<{outcome:'accepted'|'dismissed'}>}

export default function InstallApp({t,onInstalled}:{t:T;onInstalled?:()=>void}){
 const [deferred,setDeferred]=useState<InstallPromptEvent|null>(null)
 const [iosHint,setIosHint]=useState(false)
 const [showGuide,setShowGuide]=useState(false)
 const [installed,setInstalled]=useState(false)

 useEffect(()=>{
  const standalone=window.matchMedia('(display-mode: standalone)').matches||(navigator as unknown as {standalone?:boolean}).standalone===true
  if(standalone){queueMicrotask(()=>setInstalled(true));return}
  const isIos=/iphone|ipad|ipod/i.test(navigator.userAgent)
  if(isIos)queueMicrotask(()=>setIosHint(true))
  const onPrompt=(e:Event)=>{e.preventDefault();setDeferred(e as InstallPromptEvent)}
  const onDone=()=>{setDeferred(null);setInstalled(true);onInstalled?.()}
  window.addEventListener('beforeinstallprompt',onPrompt)
  window.addEventListener('appinstalled',onDone)
  return()=>{window.removeEventListener('beforeinstallprompt',onPrompt);window.removeEventListener('appinstalled',onDone)}
 },[onInstalled])

 if(installed||(!deferred&&!iosHint))return null

 async function install(){
  if(deferred){
   await deferred.prompt()
   const choice=await deferred.userChoice
   if(choice.outcome==='accepted')setDeferred(null)
   return
  }
  setShowGuide(true)
 }

 return <>
  <button type="button" className="details" onClick={()=>void install()} aria-label={t('Install MediFlow App','MediFlow ऐप इंस्टॉल करें')}>
   <Smartphone size={16}/>{t('Install App','ऐप इंस्टॉल')}
  </button>
  {showGuide&&<div className="overlay" onClick={()=>setShowGuide(false)}>
   <section className="modalcard" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}>
    <div className="line">
     <h2>{t('Install MediFlow on iPhone / iPad','iPhone / iPad पर MediFlow इंस्टॉल करें')}</h2>
     <button type="button" aria-label="Close" onClick={()=>setShowGuide(false)}><X size={18}/></button>
    </div>
    <p>{t('1. Tap the Share button in Safari at the bottom of your screen.','1. Safari में नीचे Share बटन पर टैप करें।')}</p>
    <p>{t('2. Scroll down and tap "Add to Home Screen".','2. नीचे स्क्रॉल करें और "Add to Home Screen" चुनें।')}</p>
    <p>{t('3. Tap "Add" to install MediFlow as an app.','3. ऐप इंस्टॉल करने के लिए "Add" पर टैप करें।')}</p>
    <button type="button" className="primary" onClick={()=>setShowGuide(false)}>{t('Got it','समझ गया')}</button>
   </section>
  </div>}
 </>
}
