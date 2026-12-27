'use client'
import CaseOps from './CaseOps'
import {useEffect,useState} from 'react'
import {Ambulance,Printer,LockKeyhole,Bell,Download} from 'lucide-react'
import QR from '../vendor/qr.js'
import {categories,severity,severityHi} from './categories'
import {bedLabel} from './inventory'
import {DEFAULT_RESPONSE_SLA_MS,firstAidForCategory,generateSbarSummary,rankHospitalsForCase} from './triage'
import {TeleTool,type T} from './CareTools'
import type {Data,Pass,Notice} from './data'
const states=['pending','accept','complete']
function NoticeStatus({n,t,label,now}:{n?:Notice;t:T;label:string;now:number}){
 if(!n)return null
 const labelBy:Record<Notice['state'],string>={read:t('Read','पढ़ा गया'),sent:t('Sent','भेजा गया'),delivered:t('Delivered','पहुँचा'),not_opted_in:t('Not opted in','अनुमति नहीं'),not_configured:t('WhatsApp Business not configured','WhatsApp Business जुड़ा नहीं'),sending:t('Submitting to provider','प्रदाता को भेज रहे हैं'),submitted:t('Accepted by WhatsApp provider; delivery not verified','प्रदाता ने स्वीकार किया; डिलीवरी सत्यापित नहीं'),failed:t('Provider rejected message','संदेश अस्वीकृत'),unknown:t('Delivery status unknown','डिलीवरी स्थिति अज्ञात')}
 return <div className="notification-status"><Bell size={15}/> {label}: {labelBy[n.state==='sending'&&now-n.at>30000?'unknown':n.state]} · {new Date(n.at).toLocaleTimeString()}</div>
}
export function PassView({p,d,t,hi,staff,staffToken,mut,reveal,onRetry}:{p:Pass,d:Data,t:T,hi:boolean,staff?:boolean,staffToken?:string,mut:(b:Record<string,unknown>)=>Promise<unknown>,reveal?:(code:string)=>Promise<{name?:string;phone?:string;photoData?:string}|undefined>,onRetry?:()=>void}){
 const [details,D]=useState<{name?:string;phone?:string;photoData?:string}|null>(null),[revealError,RE]=useState(''),[now,N]=useState(()=>Date.now()),[loading,L]=useState(false),[erLink,EL]=useState('')
 useEffect(()=>{const k=setInterval(()=>N(Date.now()),1000);return()=>clearInterval(k)},[])
 useEffect(()=>{if(!details)return;const k=setTimeout(()=>D(null),45000);return()=>clearTimeout(k)},[details])
 const activeDetails=p.status==='cancel'?null:details
 const expired=p.status==='pending'&&p.until<=now,issued=p.status==='accept'||p.status==='complete'
 const status=expired?t('Expired','समाप्त'):p.supersededBy?t('Accepted elsewhere','अन्य अस्पताल में स्वीकृत'):p.timedOut?(p.escalatedTo?t('Timed out · Forwarded','समय समाप्त · आगे भेजा'):t('No response in window','समय सीमा में उत्तर नहीं')):({pending:t('Pending','लंबित'),accept:t('Accepted','स्वीकृत'),complete:t('Completed','पूर्ण'),cancel:t('Cancelled','रद्द')} as Record<string,string>)[p.status]
 const active=!expired&&!['cancel','complete'].includes(p.status),c=p.category===undefined?undefined:categories[p.category],actions:Record<string,string[]>={pending:['accept','refer','cancel'],accept:['complete','cancel']},labels:Record<string,string>={accept:t('Confirm & accept request','पुष्टि और स्वीकार'),refer:t('No bed · Forward to next hospital','बेड नहीं · अगले अस्पताल को भेजें'),complete:t('Mark completed','पूर्ण करें'),cancel:t('Cancel','रद्द')}
 const slaMs=p.slaMs??DEFAULT_RESPONSE_SLA_MS,respondBy=p.respondBy??((p.created??now)+slaMs),leftMs=Math.max(0,respondBy-now),autoOn=p.autoSwitch!==false
 const clock=String(Math.floor(leftMs/60000)).padStart(2,'0')+':'+String(Math.floor((leftMs%60000)/1000)).padStart(2,'0')
 const nextRanked=!staff&&p.status==='pending'&&!expired?rankHospitalsForCase(d,{cat:p.category??-1,sub:p.sub,sev:p.severity,bed:p.icu?'icu':p.general?'general':p.bedType||'none',oxygen:p.oxygen,vent:p.vent,bank:p.bank,ambulance:p.ambulance,preferAffordable:p.preferAffordable,exclude:p.triedHospitals??[p.i]}):[]
 const sbar=p.category!==undefined?generateSbarSummary(p,hi):null
 const firstAid=!staff&&(p.status==='pending'||p.status==='accept')&&!expired?firstAidForCategory(p.category,hi):[]
 const bed=p.icu?'ICU':p.general?t('General bed','सामान्य बेड'):bedLabel(p.bedType,hi)||t('Not requested','नहीं मांगा')
 const addons=[p.oxygen?t('Oxygen cylinder','ऑक्सीजन सिलेंडर'):null,p.vent?t('Ventilator','वेंटिलेटर'):null,p.bank?t('Blood bank','ब्लड बैंक'):null,p.ambulance?t('Ambulance assistance','एम्बुलेंस सहायता'):null].filter(Boolean).join(' · ')||t('None selected','कोई नहीं')
 const qr=issued?(()=>{const q=new QR(4,1) as {modules:boolean[][];addData:(s:string)=>void;make:()=>void};q.addData('MEDIFLOW:'+(p.qrId||p.code));q.make();return q})():null
 async function openDetails(){if(activeDetails){D(null);return}L(true);RE('');try{const n=await reveal?.(p.code);if(n?.name)D(n);else RE(t('Details unavailable.','विवरण उपलब्ध नहीं।'))}catch{RE(t('Access unavailable.','प्रवेश उपलब्ध नहीं।'))}finally{L(false)}}
 function print(full=false){if(!issued)return;if(full&&!activeDetails)return;if(full&&!confirm(t('This printout contains private patient details. Print only for authorized care staff. Continue?','प्रिंट में निजी मरीज़ विवरण हैं। केवल अधिकृत स्टाफ के लिए प्रिंट करें। आगे बढ़ें?')))return;const el=document.getElementById('pass-'+p.code);el?.classList.add('printing');if(full)el?.classList.add('print-full');window.print();el?.classList.remove('printing','print-full')}
 function downloadSlip(){const lines=['MediFlow Care Slip','Code: '+p.code,'Status: '+status,'Hospital: '+(d.h[p.i].name||'Hospital'),'Address: '+(d.h[p.i].address||'—'),'Bed: '+bed,'Resources: '+addons,p.abhaId?'ABHA ID: '+p.abhaId:null,p.coverage?'Insurance: '+p.coverage:null,p.rx?'Doctor Rx ('+p.rx.doctor+'): '+p.rx.text:null,'Created: '+(p.created?new Date(p.created).toLocaleString():'—')].filter(Boolean).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lines],{type:'text/plain;charset=utf-8'}));a.download='MediFlow-'+p.code+'.txt';a.click();URL.revokeObjectURL(a.href)}
 async function mintEr(){if(!staffToken)return;try{const r=await fetch('/api/er',{method:'POST',headers:{'Content-Type':'application/json','x-mediflow':'1',Authorization:'Bearer '+staffToken},body:JSON.stringify({op:'mint',code:p.code})});const res=await r.json() as {path?:string};if(r.ok&&res.path){const url=window.location.origin+res.path;EL(url);void navigator.clipboard?.writeText(url).catch(()=>{})}}catch{/* ignore */}}
 return <article className={'passcard '+(issued?'pass-issued':'')} id={'pass-'+p.code}>
 <div className="line"><span className={'tag'+(p.timedOut?' warn':'')}>{status}</span>{p.parallelGroup&&<span className="aibadge">{t('AI Multi-Hospital Race','AI बहु-अस्पताल रेस')}</span>}{p.aiScore&&<span className="aibadge">{p.aiScore}% {t('AI Match','AI मिलान')}</span>}{(p.severity===3||p.severity===2)&&<span className={'tag '+(p.severity===3?'triage-critical':'triage-severe')}>{(hi?severityHi:severity)[p.severity]}</span>}<b>{p.code}</b></div><h2>{d.h[p.i].name||t('Hospital','अस्पताल')}</h2><p className="caption">{issued?t('COORDINATION PASS · Hospital marked request '+(p.status==='accept'?'accepted':'completed')+'; not proof of clinical admission','समन्वय पास · अस्पताल द्वारा स्थिति अपडेट; भर्ती का प्रमाण नहीं'):t('REQUEST RECEIPT · QR and pass unlock after acceptance','अनुरोध रसीद · स्वीकृति के बाद QR और पास मिलेगा')}</p>
 {p.supersededBy&&<p><small>{t('Backup hold released — confirmed at','बैकअप होल्ड मुक्त — स्वीकृत हुआ')}: <a href={'#pass-'+p.supersededBy}>{p.supersededBy}</a></small></p>}
 {p.escalatedFrom&&<p><small>{t('AI escalated from','पिछले अनुरोध से स्वतः आगे भेजा')}: {p.escalatedFrom}</small></p>}
 {p.escalatedTo&&<p><small>{t('Forwarded to next hospital','अगले अस्पताल को भेजा गया')}: <a href={'#pass-'+p.escalatedTo}>{p.escalatedTo}</a></small></p>}
 <div className="passlayout"><div>{activeDetails?.photoData&&<img src={activeDetails.photoData} alt="Patient photo" className="pass-photo"/>}<h3><span className="screenname">{activeDetails?.name||p.alias}</span><span className="printname">{p.alias}</span> <span className="piitag"><LockKeyhole size={12}/> PII</span></h3>
 {(p.phoneMasked||activeDetails?.phone)&&<p>{t('Phone','फोन')}: <span className="screenname">{activeDetails?.phone||p.phoneMasked}</span><span className="printname">{p.phoneMasked}</span> <span className="piitag">PII</span></p>}
 {c&&<><p>{t('Medical category','चिकित्सा श्रेणी')}: {c[hi?1:0]}</p><p>{t('Reported concern','बताई गई समस्या')}: {c[hi?3:2][p.sub??0]}</p><p>{t('Reported severity','बताई गई गंभीरता')}: {(hi?severityHi:severity)[p.severity??0]}</p><p>{t('Blood group','रक्त समूह')}: {p.blood} · {t('Allergy','एलर्जी')}: {p.allergy}</p></>}
 <p>{t('Bed requested','बेड अनुरोध')}: {bed}</p><p>{t('Additional resources','अतिरिक्त सुविधाएँ')}: {addons}</p><p>{t('Facility address','अस्पताल का पता')}: {d.h[p.i].address||'—'}</p><p>{t('Requested at','अनुरोध समय')}: {p.created?new Date(p.created).toLocaleString():'—'}</p>
 {p.acceptedAt&&<p>{t('Accepted at','स्वीकृति समय')}: {new Date(p.acceptedAt).toLocaleString()}</p>}{p.completedAt&&<p>{t('Completed at','पूर्ण समय')}: {new Date(p.completedAt).toLocaleString()}</p>}
 {p.photoCaptured&&<small>{t('Encrypted patient photo attached (tap View full patient details to view)','एन्क्रिप्टेड मरीज़ फोटो जुड़ी है (देखने के लिए पूरा विवरण खोलें)')}</small>}
 {p.status==='pending'&&<p><small>{t('Pending resource hold expires','लंबित सुविधा होल्ड समाप्ति')}: {new Date(p.until).toLocaleTimeString()}</small></p>}</div>
 {!staff&&issued&&qr&&<div><svg className="qr" viewBox={'-4 -4 '+(qr.modules.length+8)+' '+(qr.modules.length+8)} width="155" aria-label="Pass reference QR code" style={{background:'white',color:'black'}}>{qr.modules.flatMap((r:boolean[],i:number)=>r.map((b,j)=>b?<rect fill="black" x={j} y={i} width="1" height="1" key={i+'-'+j}/>:null))}</svg><small>{t('Reference only; no private data','केवल संदर्भ; निजी डेटा नहीं')}</small></div>}</div>
 <div className="tracksteps">{states.map(s=><span className={states.indexOf(p.status)>=states.indexOf(s)&&p.status!=='cancel'?'reached':''} key={s}>{({pending:t('Requested','अनुरोध'),accept:t('Accepted','स्वीकृत'),complete:t('Completed','पूर्ण')} as Record<string,string>)[s]}</span>)}</div>
 {!staff&&p.status==='pending'&&!expired&&<div className="slabar noprint">
  <div className="line">
   <b>{leftMs>0?t('Hospital response timer: ','अस्पताल प्रतिक्रिया टाइमर: ')+clock:autoOn?t('Time elapsed — searching next best AI hospital…','समय पूरा — अगला सर्वश्रेष्ठ अस्पताल खोज रहे हैं…'):t('Hospital has not responded in time','अस्पताल ने समय पर उत्तर नहीं दिया')}</b>
   <div className="actions" style={{margin:0}}>
    <button type="button" onClick={()=>mut({op:'autoswitch',code:p.code,enabled:!autoOn})}>{autoOn?t('Auto-forward: ON','ऑटो-फॉरवर्ड: चालू'):t('Auto-forward: OFF','ऑटो-फॉरवर्ड: बंद')}</button>
    {nextRanked.length>0&&<button type="button" onClick={()=>mut({op:'escalate',code:p.code,auto:false})}>{t('Auto-Forward Now','अभी आगे भेजें')}</button>}
   </div>
  </div>
  <div className="bar-track"><div className="bar-fill" style={{width:Math.min(100,Math.max(4,Math.round((leftMs/slaMs)*100)))+'%'}}/></div>
  {nextRanked.length>0?<div className="altlist">
   <small><b>{t('AI Next Best Hospital Suggestions','AI अगले सर्वश्रेष्ठ अस्पताल सुझाव')}:</b></small>
   {nextRanked.slice(0,3).map((alt,idx)=><div className="altitem" key={alt.hospital.i}>
    <div><b>#{idx+1} {alt.hospital.name}</b><br/><small>{alt.score}% {t('AI Match','AI मिलान')}{(hi?alt.reasonsHi:alt.reasonsEn).length?' · '+(hi?alt.reasonsHi:alt.reasonsEn).join(' · '):''}</small></div>
    <button type="button" className={idx===0?'primary':''} onClick={()=>mut({op:'escalate',code:p.code,i:alt.hospital.i,auto:false})}>{t('Switch now','अभी बदलें')}</button>
   </div>)}
  </div>:<small>{t('All matching hospitals have already been notified. Call 112 if immediate care is needed.','सभी उपयुक्त अस्पतालों को अनुरोध भेजा जा चुका है। तुरंत मदद के लिए 112 पर कॉल करें।')}</small>}
 </div>}
 {sbar&&active&&<div className="toolpanel noprint"><h3>{t('AI SBAR Clinical Handover','AI SBAR नैदानिक सारांश')}</h3><p><b>S:</b> {sbar.S}</p><p><b>B:</b> {sbar.B}</p><p><b>A:</b> {sbar.A}</p><p><b>R:</b> {sbar.R}</p></div>}
 {firstAid.length>0&&<div className="toolpanel noprint"><h3>{t('Golden-Hour Pre-Arrival Checklist','अस्पताल पहुँचने तक प्राथमिक सावधानियाँ')}</h3>{firstAid.map((tip,idx)=><p key={idx}>• {tip}</p>)}</div>}
 {!staff&&p.status==='cancel'&&p.timedOut&&!p.escalatedTo&&onRetry&&<div className="warning noprint"><p>{t('No hospital accepted within the response window.','समय सीमा में किसी अस्पताल ने स्वीकार नहीं किया।')}</p><button type="button" className="primary" onClick={onRetry}>{t('Start new AI hospital search','नई AI अस्पताल खोज शुरू करें')}</button></div>}
 <CaseOps {...{p,d,staff,mut,t}} reception={!!staff&&!!reveal}/><div className="noprint"><NoticeStatus n={p.familyNotice} t={t} now={now} label={t('Family alert','परिवार सूचना')}/><NoticeStatus n={p.hospitalNotice} t={t} now={now} label={t('Hospital notification','अस्पताल सूचना')}/><NoticeStatus n={p.patientAcceptNotice} t={t} now={now} label={t('Acceptance WhatsApp','स्वीकृति WhatsApp')}/><NoticeStatus n={p.patientCompleteNotice} t={t} now={now} label={t('Completion WhatsApp','पूर्णता WhatsApp')}/>{p.status==='complete'&&p.completionWhatsAppUrl&&<a className="wa" style={{marginTop:8,display:'inline-flex'}} href={p.completionWhatsAppUrl} target="_blank" rel="noreferrer">{t('Send completion details on WhatsApp','WhatsApp पर पूर्णता विवरण भेजें')}</a>}</div>
 {p.ambulance&&<div className="toolpanel"><h3><Ambulance size={19}/>{t('Ambulance assistance','एम्बुलेंस सहायता')}</h3><p>{t('No ambulance tracking provider connected. This request does not dispatch a vehicle.','एम्बुलेंस ट्रैकिंग सेवा जुड़ी नहीं है। वाहन डिस्पैच नहीं हुआ।')}</p></div>}
 <div className="actions noprint">{active&&(staff?actions[p.status]||[]:['cancel']).map(s=><button className={s==='accept'||s==='complete'?'primary':''} key={s} onClick={()=>{if(s==='accept'&&!confirm(t('Confirm that the hospital can provide the relevant care and all requested resources before accepting.','स्वीकार करने से पहले अस्पताल की उपयुक्त देखभाल और संसाधनों की पुष्टि करें।')))return;if(s==='refer'&&!confirm(t('Forward this pending request directly to the next AI-matched hospital?','क्या यह अनुरोध सीधे अगले AI अस्पताल को भेजें?')))return;mut({op:'decision',i:p.i,code:p.code,status:s,confirmed:s==='accept'})}}>{labels[s]}</button>)}
 {staff&&p.status==='pending'&&!expired&&staffToken&&<button type="button" onClick={()=>void mintEr()}>{t('1-Tap ER Magic Link','1-टैप ER मैजिक लिंक')}</button>}
 {reveal&&(staff||issued||p.photoCaptured)&&<button onClick={openDetails} disabled={loading}>{activeDetails?t('Hide private details','निजी विवरण छिपाएं'):t('View full patient details','पूरा मरीज़ विवरण देखें')}</button>}
 {!staff&&issued&&<><button onClick={()=>print(false)}><Printer size={18}/>{t('Print masked pass','छिपे विवरण वाला पास प्रिंट')}</button>{activeDetails&&<button className="primary" onClick={()=>print(true)}><Printer size={18}/>{t('Print full patient pass','पूरा मरीज़ पास प्रिंट')}</button>}<button onClick={downloadSlip}><Download size={18}/>{t('Download slip','स्लिप डाउनलोड')}</button></>}
 {!staff&&<TeleTool t={t}/>}</div>
 {erLink&&<div className="keydisplay noprint"><small>{t('1-Tap ER Doctor Link (copied · valid 15 min):','1-टैप ER डॉक्टर लिंक (15 मिनट वैध):')}</small><input readOnly value={erLink} onFocus={e=>e.target.select()}/></div>}
 {revealError&&<p role="alert">{revealError}</p>}</article>
}
