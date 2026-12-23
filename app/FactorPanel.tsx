'use client'
import {useState,useEffect} from 'react'
import {staffReq,type Session} from './StaffAuth'
import type {T} from './CareTools'

export function FactorPanel({session,t}:{session:Session;t:T}){
 const [enabled,setEnabled]=useState<boolean|null>(null)
 const [alerts,setAlerts]=useState<{at:number;role:string;action:string}[]>([])
 const [open,setOpen]=useState(false),[key,setKey]=useState(''),[otp,setOtp]=useState('')
 const [pending,setup]=useState<{secret:string;recovery:string}|null>(null)
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 useEffect(()=>{
  let alive=true
  async function refresh(){
   try{
    const r=await fetch('/api/staff',{cache:'no-store',headers:{Authorization:'Bearer '+session.token}})
    if(!r.ok)return
    const x=await r.json() as {factor?:boolean;alerts?:{at:number;role:string;action:string}[]}
    if(alive){setEnabled(!!x.factor);setAlerts(x.alerts||[])}
   }catch{}
  }
  refresh();const timer=setInterval(refresh,15000)
  return()=>{alive=false;clearInterval(timer)}
 },[session.token])
 function reset(){setup(null);setKey('');setOtp('');setOpen(false);setError('')}
 useEffect(()=>{if(!pending)return;const timer=setTimeout(reset,300000);return()=>clearTimeout(timer)},[pending])
 async function act(){
  setBusy(true);setError('')
  try{
   const r=await staffReq(pending?{op:'confirmFactor',otp}:{op:'beginFactor',currentKey:key},session.token)
   const data=await r.json() as {error?:string;secret:string;recovery:string}
   if(!r.ok){setError(data.error||'Access denied');return}
   if(pending){setEnabled(true);reset()}
   else{setKey('');setup(data)}
  }catch{setError(t('Could not update security settings.','सुरक्षा सेटिंग अपडेट नहीं हुई।'))}
  finally{setBusy(false)}
 }
 return <div style={{marginTop:16}}>
 {alerts.length>0&&<details className="warning"><summary>{t('Security alerts in the last 24 hours','पिछले 24 घंटे की सुरक्षा चेतावनियाँ')}</summary>{alerts.map((a,i)=><p key={i}>{a.action} · {a.role} · {new Date(a.at).toLocaleString()}</p>)}</details>}
 {enabled===true?<strong>{t('Authenticator 2FA enabled · Use a fresh code at your next login.','2FA चालू है। अगले लॉगिन पर नया कोड डालें।')}</strong>:enabled===false?<button onClick={()=>open?reset():setOpen(true)} disabled={busy}>{open?t('Cancel setup','रद्द करें'):t('Set up two-factor authentication','दो चरण की सुरक्षा जोड़ें')}</button>:<small>{t('Checking authenticator status…','ऑथेंटिकेटर स्थिति जाँच…')}</small>}
 {open&&!enabled&&<form className="toolpanel" onSubmit={e=>{e.preventDefault();act()}}>
 {pending?<><p>{t('Add this setup key in your authenticator app. Select time-based codes. Setup expires after five minutes.','ऑथेंटिकेटर में टाइम आधारित की दर्ज करें। सेटअप पाँच मिनट में समाप्त होगा।')}</p>
 <code style={{overflowWrap:'anywhere'}}>{pending.secret}</code>
 <p>{t('Save this one-time recovery key separately. Using it with your access key resets 2FA.','रिकवरी की अलग सुरक्षित रखें। एक्सेस की के साथ इसे डालने से 2FA रीसेट होगा।')}</p>
 <code style={{overflowWrap:'anywhere'}}>{pending.recovery}</code>
 <label><input type="checkbox" required/> {t('I saved the recovery key','मैंने रिकवरी की सहेज ली')}</label>
 <label>{t('Six-digit code','छह अंकों का कोड')}<input value={otp} onChange={e=>setOtp(e.target.value)} inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" required/></label></>:<label>{t('Confirm current access key','वर्तमान एक्सेस की दर्ज करें')}<input type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value.trim())} maxLength={128} required/></label>}
 <button disabled={busy} className="primary">{pending?t('Confirm and enable','पुष्टि करें'):t('Continue','आगे बढ़ें')}</button>
 {error&&<p role="alert">{error}</p>}</form>}
 </div>
}
