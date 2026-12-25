'use client'
import {useEffect,useRef,useState} from 'react'
import {Camera,Mic,Watch,MapPin,Video,MessageCircle} from 'lucide-react'
export type T=(e:string,h:string)=>string
export function CameraTool({t,onCapture}:{t:T,onCapture?:(value:boolean,dataUrl?:string)=>void}){
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),alive=useRef(true)
 const [photo,P]=useState(''),[msg,M]=useState('')
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;stream.current?.getTracks().forEach(x=>x.stop())}},[])
 async function start(){try{const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false});if(!alive.current){s.getTracks().forEach(x=>x.stop());return}stream.current?.getTracks().forEach(x=>x.stop());stream.current=s;if(video.current)video.current.srcObject=s;M('')}catch{M(t('Camera unavailable or permission denied. You can also upload a photo below.','कैमरा उपलब्ध नहीं है या अनुमति नहीं मिली। नीचे फोटो अपलोड कर सकते हैं।'))}}
 function finishDataUrl(srcCanvas:HTMLCanvasElement){const max=320,scale=Math.min(1,max/Math.max(srcCanvas.width,srcCanvas.height,1));const out=document.createElement('canvas');out.width=Math.max(1,Math.round(srcCanvas.width*scale));out.height=Math.max(1,Math.round(srcCanvas.height*scale));out.getContext('2d')?.drawImage(srcCanvas,0,0,out.width,out.height);const dataUrl=out.toDataURL('image/jpeg',.65);P(dataUrl);onCapture?.(true,dataUrl)}
 function capture(){const v=video.current;if(!v?.videoWidth)return;const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d')?.drawImage(v,0,0);finishDataUrl(c);stream.current?.getTracks().forEach(x=>x.stop())}
 function pickFile(file?:File){if(!file)return;const img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d')?.drawImage(img,0,0);finishDataUrl(c);URL.revokeObjectURL(url);M('')};img.onerror=()=>{URL.revokeObjectURL(url);M(t('Could not read photo.','फोटो पढ़ी नहीं जा सकी।'))};img.src=url}
 return <div className="toolpanel"><h3><Camera size={19}/>{t('Patient photo capture','मरीज़ की फोटो')}</h3><p>{t('Encrypted (256-bit AES-GCM) and attached to your pass for hospital reception verification.','256-बिट AES-GCM से एन्क्रिप्टेड; अस्पताल पास पर सत्यापन के लिए जुड़ेगी।')}</p><video ref={video} autoPlay playsInline muted style={{display:photo?'none':undefined}}/>{photo&&<img src={photo} alt="Patient photo"/>}<div className="actions"><button type="button" onClick={()=>{P('');onCapture?.(false);start()}}>{t('Open camera','कैमरा खोलें')}</button><button type="button" onClick={capture}>{t('Capture','फोटो लें')}</button><label className="details" style={{cursor:'pointer'}}>{t('Upload / Take photo','फोटो चुनें / लें')}<input type="file" accept="image/*" capture="user" style={{display:'none'}} onChange={e=>pickFile(e.target.files?.[0])}/></label><button type="button" onClick={()=>{P('');onCapture?.(false);stream.current?.getTracks().forEach(x=>x.stop());if(video.current)video.current.srcObject=null}}>{t('Clear','हटाएँ')}</button></div>{msg&&<p>{msg}</p>}</div>
}
export function WatchTool({t}:{t:T}){return <div className="toolpanel"><h3><Watch size={19}/>{t('Smartwatch vitals','स्मार्टवॉच वाइटल्स')}</h3><p>{t('No device connected. Readings remain blank until a device integration is configured.','डिवाइस जुड़ा नहीं है। इंटीग्रेशन होने तक रीडिंग खाली हैं।')}</p><div className="vitals"><span>HR <b>—</b></span><span>SpO₂ <b>—</b></span></div></div>}
type SpeechRec={lang:string;interimResults:boolean;continuous:boolean;maxAlternatives:number;onresult:(e:{results:ArrayLike<{isFinal?:boolean}&ArrayLike<{transcript:string;confidence?:number}>>})=>void;onerror:(e:{error?:string})=>void;onend:()=>void;start:()=>void;stop:()=>void;abort:()=>void}
export function speakText(text:string){
 if(typeof window==='undefined'||!('speechSynthesis' in window)||!text.trim())return
 try{
  window.speechSynthesis.cancel()
  const u=new SpeechSynthesisUtterance(text)
  u.lang=document.documentElement.lang==='hi'?'hi-IN':'en-IN'
  u.rate=0.95
  window.speechSynthesis.speak(u)
 }catch{/* ignore TTS unavailability */}
}
export function VoiceTool({t,onTranscript,matchedLabel}:{t:T;onTranscript?:(text:string)=>void;matchedLabel?:string}){
 const [note,N]=useState(''),[manual,M]=useState(''),[listening,L]=useState(false),[err,E]=useState(''),ref=useRef<SpeechRec|null>(null)
 useEffect(()=>()=>{ref.current?.abort();if(typeof window!=='undefined'&&'speechSynthesis' in window)try{window.speechSynthesis.cancel()}catch{}},[])
 async function listen(){
  E('')
  const w=window as unknown as {SpeechRecognition?:new()=>SpeechRec;webkitSpeechRecognition?:new()=>SpeechRec}
  const C=w.SpeechRecognition||w.webkitSpeechRecognition
  if(!C){E(t('Voice recognition is unavailable in this WebView — tap the text box below and use your keyboard mic 🎙️.','इस ऐप वेबव्यू में सीधे वॉइस पहचान उपलब्ध नहीं है — नीचे बॉक्स में कीबोर्ड माइक 🎙️ से बोलें।'));return}
  if(navigator.mediaDevices?.getUserMedia){
   try{const s=await navigator.mediaDevices.getUserMedia({audio:true});s.getTracks().forEach(x=>x.stop())}
   catch{E(t('Microphone permission denied. Allow mic permission in Android App Settings and retry.','माइक्रोफ़ोन की अनुमति नहीं मिली। फोन की App Settings में Microphone अनुमति चालू करें।'));return}
  }
  const r=new C();ref.current=r;r.lang=document.documentElement.lang==='hi'?'hi-IN':'en-IN';r.interimResults=true;r.continuous=false;r.maxAlternatives=3
  r.onresult=e=>{
   let finalBest='',interim=''
   for(let i=0;i<e.results.length;i++){
    const res=e.results[i],alts=Array.from({length:res.length},(_,j)=>res[j]?.transcript||'').filter(Boolean)
    const best=alts[0]||''
    if(res.isFinal)finalBest+=(finalBest?' ':'')+best
    else interim+=(interim?' ':'')+best
   }
   const text=(finalBest||interim).trim()
   if(text){N(text);M(text);onTranscript?.(text)}
  }
  r.onerror=ev=>{
   const code=ev?.error||''
   if(code==='not-allowed'||code==='service-not-allowed')E(t('Microphone permission blocked. Allow mic in App Settings or use keyboard mic below.','माइक्रोफ़ोन अनुमति बंद है। App Settings में चालू करें या नीचे कीबोर्ड माइक से लिखें।'))
   else if(code==='no-speech')E(t('No speech detected. Speak clearly and try again.','आवाज़ नहीं मिली। साफ़ बोलकर फिर प्रयास करें।'))
   else E(t('Microphone unavailable ('+code+'). You can use your keyboard mic below.','माइक्रोफ़ोन उपलब्ध नहीं है। नीचे कीबोर्ड माइक से बोलें।'))
   L(false)
  }
  r.onend=()=>L(false)
  try{r.start();L(true)}catch{L(false);E(t('Could not start microphone.','माइक्रोफ़ोन शुरू नहीं हो सका।'))}
 }
 function applyTyped(val:string){M(val);N(val);onTranscript?.(val)}
 return <div className="toolpanel"><h3><Mic size={19}/>{t('Voice SOS & TTS assistant','वॉइस SOS और TTS सहायक')}</h3><p>{t('Speak symptoms or bed needs (e.g. "Chest pain ICU oxygen" / "सीने में दर्द आईसीयू"). TTS reads back accurately.','लक्षण या बेड बोलें (जैसे "सीने में दर्द आईसीयू ऑक्सीजन")। TTS स्पष्ट पढ़कर सुनाएगा।')}</p><div className="actions"><button type="button" className={listening?'primary':''} onClick={listening?()=>ref.current?.stop():()=>void listen()}>{listening?t('Stop listening…','सुनना बंद करें…'):t('Start microphone','माइक्रोफ़ोन चालू करें')}</button><button type="button" disabled={!note&&!matchedLabel} onClick={()=>speakText(matchedLabel||note)}>{t('Speak (TTS)','सुनें (TTS)')}</button></div><input className="patientinput" value={manual} onChange={e=>applyTyped(e.target.value)} maxLength={160} placeholder={t('Or tap here & use phone keyboard mic 🎙️','या यहाँ टैप करके फोन कीबोर्ड का माइक 🎙️ दबाएँ')}/>{note&&<p role="status"><b>{t('Heard','सुना गया')}:</b> {note}</p>}{matchedLabel&&<p role="status" style={{color:'var(--accent)',fontWeight:600}}>{matchedLabel}</p>}{err&&<p role="alert" className="warning">{err}</p>}</div>
}
export function GpsTool({t}:{t:T}){const [coords,C]=useState<{latitude:number,longitude:number}|null>(null),[msg,M]=useState('');const id=useRef<number|null>(null);useEffect(()=>()=>{if(id.current!==null)navigator.geolocation.clearWatch(id.current)},[]);return <div className="toolpanel"><h3><MapPin size={18}/>{t('Live device GPS','लाइव GPS')}</h3><p>{t('Optional local location. Google Maps opens separately using your GPS if enabled.','वैकल्पिक स्थानीय GPS। Google Maps अलग खुलेगा।')}</p><div className="actions"><button type="button" onClick={()=>{if(!navigator.geolocation){M('GPS unavailable');return}if(id.current!==null)navigator.geolocation.clearWatch(id.current);id.current=navigator.geolocation.watchPosition(p=>{C(p.coords);M('')},()=>M(t('GPS unavailable or denied.','GPS उपलब्ध नहीं या अनुमति नहीं मिली।')),{enableHighAccuracy:true,timeout:12000})}}>{t('Enable GPS','GPS चालू करें')}</button><button type="button" onClick={()=>{if(id.current!==null)navigator.geolocation.clearWatch(id.current);id.current=null;C(null)}}>{t('Stop GPS','GPS बंद करें')}</button><a className="details" target="_blank" rel="noreferrer" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(coords?'hospitals near '+coords.latitude+','+coords.longitude:'hospitals near me')}>{t('Open Google Maps','Google Maps खोलें')}</a></div><small>{msg|| (coords?coords.latitude.toFixed(5)+', '+coords.longitude.toFixed(5):t('Location not shared','स्थान साझा नहीं है'))}</small></div>}
export function TeleTool({t}:{t:T}){const [open,O]=useState(false);return <><button onClick={()=>O(true)}><Video size={18}/>{t('Tele-ICU availability','Tele-ICU उपलब्धता')}</button>{open&&<div className="overlay" onClick={()=>O(false)}><section className="modalcard" onClick={e=>e.stopPropagation()}><h2>{t('Tele-ICU consultation preview','Tele-ICU परामर्श पूर्वावलोकन')}</h2><p>{t('No clinician connected. This is a local camera preview only.','कोई डॉक्टर जुड़ा नहीं है। केवल स्थानीय कैमरा पूर्वावलोकन।')}</p><CameraTool t={t}/><button onClick={()=>O(false)}>{t('Close','बंद करें')}</button></section></div>}</>}
export function Help({t}:{t:T}){return <div className="helpfloat"><a className="wa" href="https://wa.me/918395972715?text=HELP" target="_blank" rel="noreferrer"><MessageCircle size={19}/>{t('WhatsApp help','WhatsApp सहायता')}</a></div>}
