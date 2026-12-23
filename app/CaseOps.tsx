'use client'
import {useState,useEffect} from 'react'
import {Ambulance} from 'lucide-react'
import {km} from './nearby'
import type {Data,Pass} from './data'
import type {T} from './CareTools'
export default function CaseOps({p,d,staff,reception,mut,t}:{p:Pass;d:Data;staff?:boolean;reception:boolean;mut:(a:Record<string,unknown>)=>Promise<unknown>;t:T}){
 const [key,K]=useState(''),[now,N]=useState(()=>Date.now())
 useEffect(()=>{const tmr=setInterval(()=>N(Date.now()),15000);return()=>clearInterval(tmr)},[])
 useEffect(()=>{if(key){const timer=setTimeout(()=>K(''),45000);return()=>clearTimeout(timer)}},[key])
 const code=p.code,h=d.h[p.i]
 const distKm=p.gps&&h?.lat!=null&&h?.lng!=null?km(p.gps,{lat:h.lat,lng:h.lng}):null
 const etaMin=distKm!==null?Math.max(1,Math.round((distKm/30)*60)):null
 const progress=distKm!==null?Math.min(96,Math.max(10,Math.round(100-distKm*6))):50
 if(p.status==='cancel'||p.status==='pending'&&p.until<now)return null
 async function issue(kind:string){K('');const k=await mut({op:'dispatch',code,kind});if(typeof k==='string')K(k)}
 return <div className="ops noprint">
 {p.transferFrom&&<p>{t('Transfer from','ट्रांसफर')} {p.transferFrom}</p>}
 {p.verifiedPhone&&<small>{t('Phone verified','फोन सत्यापित')}</small>}
 {p.gps&&<><p>{now-p.gps.at>30000?t('Last known GPS','पिछला GPS'):t('Ambulance GPS','एम्बुलेंस GPS')} · {new Date(p.gps.at).toLocaleTimeString()}{distKm!==null&&` · ${distKm.toFixed(1)} km (~${etaMin} min ETA)`} · <a target="_blank" rel="noreferrer" href={'https://maps.google.com/?q='+p.gps.lat+','+p.gps.lng}>{t('Open in Maps','मैप पर देखें')}</a></p>
 <div className="routegraph" aria-label="Ambulance route progress"><div className="routebar"/><span className="ambulancepin" style={{left:progress+'%'}}><Ambulance size={16}/></span></div></>}
 {p.rx&&<details><summary>{t('Prescription record','पर्चा रिकॉर्ड')}</summary><p>{p.rx.doctor} · {p.rx.registration} · {new Date(p.rx.at).toLocaleString()}</p><p style={{whiteSpace:'pre-wrap'}}>{p.rx.text}</p><small>{t('Clinician identity and signature not independently verified. Test record only.','डॉक्टर का स्वतंत्र सत्यापन नहीं हुआ। सिर्फ परीक्षण।')}</small></details>}
 {reception&&p.status==='accept'&&<details><summary>{t('Assign ambulance or clinician','चालक या डॉक्टर नियुक्त करें')}</summary><p>{t('Keys work for this request in this workspace for 15 minutes. Give only to verified staff.','कुंजी इसी खाते में 15 मिनट के लिए है। केवल सत्यापित स्टाफ को दें।')}</p>
 {p.ambulance&&<button onClick={()=>issue('driver')}>{t('Driver key','चालक कुंजी')}</button>}<button onClick={()=>issue('doctor')}>{t('Clinician key','डॉक्टर कुंजी')}</button><button onClick={()=>issue('stop')}>{t('Revoke both','दोनों हटाएँ')}</button>{key&&<input readOnly value={key} onFocus={e=>e.target.select()}/>}</details>}
 {(!staff||reception)&&<details><summary>{t('Cashless insurance & PM-JAY review','कैशलेस बीमा / PM-JAY जाँच')} · {p.coverage||'—'}</summary><p>{t('Manual hospital review for cashless / Ayushman Bharat (PM-JAY).','अस्पताल की मैनुअल कैशलेस / आयुष्मान भारत (PM-JAY) जाँच।')}</p>
 {!staff&&!p.coverage&&<button onClick={()=>mut({op:'coverage',code,result:'Review requested'})}>{t('Request eligibility check','जाँच का अनुरोध')}</button>}
 {reception&&p.coverage&&['PM-JAY Eligible','Documents needed','Confirmed manually','Declined manually'].map(result=><button key={result} onClick={()=>{if(confirm(result+'?'))mut({op:'coverage',code,result})}}>{result}</button>)}</details>}
 {!staff&&<details><summary>{t('ABHA Health ID','ABHA स्वास्थ्य आईडी')} · {p.abhaId||t('Not linked','लिंक नहीं')}</summary>
 <form onSubmit={e=>{e.preventDefault();const id=String(new FormData(e.currentTarget).get('abha')||'').trim();if(id)void mut({op:'abha',code,abhaId:id})}}><input name="abha" defaultValue={p.abhaId||''} minLength={4} maxLength={60} pattern="[a-zA-Z0-9._@-]+" placeholder="name@abdm" required/><button>{t('Link ABHA ID','ABHA जोड़ें')}</button></form></details>}
 {!staff&&<>
 <details><summary>{t('WhatsApp tracking & family alert','WhatsApp ट्रैकिंग और परिवार को सूचना')}</summary><p><a href="https://wa.me/918395972715?text=TRACK" target="_blank" rel="noreferrer">WhatsApp · +91 8395972715</a></p><small>{t('TRACK opens a general chat. Keep patient details inside MediFlow. Automated replies require WhatsApp Business setup.','चैट में निजी जानकारी न भेजें। स्वचालित उत्तर के लिए WhatsApp Business सेटअप ज़रूरी है।')}</small>
 <form onSubmit={e=>{e.preventDefault();const form=e.currentTarget;mut({op:'family',code,phone:new FormData(form).get('phone'),consent:true});form.reset()}}><input type="tel" name="phone" required placeholder="+91…" pattern="\+[1-9][0-9]{7,14}"/><label><input type="checkbox" required/>{t('Patient and recipient consent to a generic family alert.','मरीज़ और परिवार की सहमति है।')}</label><button>{t('Send family alert','परिवार को सूचना दें')}</button></form></details>
 {p.status==='accept'&&!p.transferFrom&&<details><summary>{t('Request hospital transfer','अस्पताल बदलने का अनुरोध')}</summary>
 <form onSubmit={e=>{e.preventDefault();mut({op:'transfer',code,i:Number(new FormData(e.currentTarget).get('to')),consent:true})}}><select name="to" required defaultValue=""><option value="">{t('Choose receiving hospital','दूसरा अस्पताल चुनें')}</option>{d.h.filter(x=>x.i!==p.i&&x.name&&x.verification&&x.on).map(x=><option key={x.i} value={x.i}>{x.name}</option>)}</select><label><input required type="checkbox"/>{t('Share this request with the selected hospital and close the original when accepted. This does not arrange transport.','नए अस्पताल से विवरण साझा करें और स्वीकृति पर पुराना अनुरोध बंद करें। वाहन अलग से बुक करें।')}</label><button>{t('Request transfer','ट्रांसफर अनुरोध')}</button></form></details>}</>}
 </div>
}
