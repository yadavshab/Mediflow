'use client'
import {useEffect,useRef,useState} from 'react'
import type {T} from './CareTools'
export default function Field({t}:{t:T}){
 const [msg,M]=useState(''),[live,L]=useState(false),[mode,S]=useState('driver'),timer=useRef<ReturnType<typeof setInterval>|null>(null),active=useRef(false)
 function stop(){active.current=false;if(timer.current)clearInterval(timer.current);L(false)}
 useEffect(()=>()=>stop(),[])
 async function send(body:object){try{const r=await fetch('/api/field',{method:'POST',headers:{'Content-Type':'application/json','x-mediflow':'1'},body:JSON.stringify(body)});if(!r.ok)throw Error();M(t('Saved at ','सहेजा गया ')+new Date().toLocaleTimeString());return true}catch{stop();M(t('Unable to save. Check connection, assignment and expiry.','संपर्क और कोड जाँचें।'));return false}}
 return <details className="ops" onToggle={e=>{if(!e.currentTarget.open)stop()}}><summary>{t('Ambulance driver & clinician access','एम्बुलेंस चालक और डॉक्टर प्रवेश')}</summary>
 <p>{t('Use a single-request key issued by reception in this workspace.','इसी खाते में रिसेप्शन से मिली अनुरोध कुंजी डालें।')}</p>
 <form key={mode} onSubmit={async e=>{e.preventDefault();const f=e.currentTarget,a=Object.fromEntries(new FormData(f))
 if(mode==='doctor'){if(confirm(t('Confirm this is a doctor-issued prescription for the assigned request.','डॉक्टर के पर्चे की पुष्टि करें।'))&&await send({...a,kind:mode}))f.reset();return}
 if(!navigator.geolocation)return M('GPS unavailable')
 active.current=true;L(true);M(t('Locating…','स्थान खोज रहे हैं…'))
 const tick=()=>navigator.geolocation.getCurrentPosition(x=>{if(active.current)void send({key:a.key,kind:mode,lat:x.coords.latitude,lng:x.coords.longitude})},()=>{stop();M('GPS unavailable')},{timeout:8000,enableHighAccuracy:true})
 tick();timer.current=setInterval(tick,12000)}}>
 <select disabled={live} value={mode} onChange={e=>{S(e.target.value);M('')}}><option value="driver">{t('Ambulance driver','चालक')}</option><option value="doctor">{t('Doctor','डॉक्टर')}</option></select>
 <input name="key" type="password" autoComplete="off" placeholder={t('Assignment key','अनुरोध कुंजी')} required readOnly={live}/>
 {mode==='doctor'&&<><input name="doctor" placeholder="Doctor name" required/><input name="registration" placeholder="Medical registration number" required/><textarea name="text" placeholder="Doctor-issued prescription · for testing only" maxLength={1500} required/></>}
 {!live&&<button className="primary">{mode==='driver'?t('Share my GPS every 12 seconds','GPS साझा करें'):t('Record prescription','पर्चा दर्ज करें')}</button>}</form>
 {live&&<button onClick={()=>{stop();M('GPS stopped')}}>{t('Stop sharing','साझा करना बंद करें')}</button>}<p role="status">{msg}</p></details>
}
