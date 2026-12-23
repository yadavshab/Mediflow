import {env} from 'cloudflare:workers'
import {isIntlPhone} from '../inventory'
import type {Data,Notice,Pass} from '../data'
import {db,write,seal,unseal,b64} from './security'

import {categories} from '../categories'
import {bedLabel} from '../inventory'
type Kind='hospitalNotice'|'patientAcceptNotice'|'patientCompleteNotice'|'familyNotice'
type Job={kind:Kind;code:string;phone:string;template:string;text?:string;created?:number;queued:number}
type Locator=Pick<Job,'kind'|'code'|'created'|'queued'>&{id:string}
const graph='https://graph.facebook.com/v25.0/'
export const business='918395972715'
export function completionSummary(p:Pass,hospitalName:string,hospitalAddress:string){
 const cat=p.category!==undefined?categories[p.category]?.[0]:undefined
 const bed=p.icu?'ICU':p.general?'General bed':bedLabel(p.bedType,false)||'Not requested'
 const addons=[p.oxygen?'Oxygen':null,p.vent?'Ventilator':null,p.bank?'Blood bank':null,p.ambulance?'Ambulance':null].filter(Boolean).join(', ')||'None'
 return [
  'MediFlow Request Completed',
  'Pass Code: '+p.code,
  'Hospital: '+(hospitalName||'Hospital'),
  hospitalAddress?'Address: '+hospitalAddress:null,
  cat?'Category: '+cat:null,
  'Bed: '+bed,
  'Resources: '+addons,
  p.abhaId?'ABHA ID: '+p.abhaId:null,
  p.rx?'Doctor Rx ('+p.rx.doctor+' · '+p.rx.registration+'): '+p.rx.text:null,
  'Completed At: '+new Date(p.completedAt||Date.now()).toLocaleString('en-IN')
 ].filter(Boolean).join('\n')
}
export function whatsappCompletionUrl(phone:string,p:Pass,hospitalName:string,hospitalAddress:string){
 return 'https://wa.me/'+phone.replace(/\D/g,'')+'?text='+encodeURIComponent(completionSummary(p,hospitalName,hospitalAddress))
}
export function prepareNotice(p:Pass,kind:Kind,phone:string|undefined,optedIn:boolean,text?:string):Job|undefined{
 const template={hospitalNotice:env.MEDIFLOW_WA_HOSPITAL_TEMPLATE,patientAcceptNotice:env.MEDIFLOW_WA_ACCEPT_TEMPLATE,patientCompleteNotice:env.MEDIFLOW_WA_COMPLETE_TEMPLATE,familyNotice:env.MEDIFLOW_WA_FAMILY_TEMPLATE}[kind]
 const configured=!!(env.MEDIFLOW_WA_TOKEN&&env.MEDIFLOW_WA_PHONE_ID&&(template||text)&&/^[0-9]+$/.test(env.MEDIFLOW_WA_PHONE_ID))
 const state:Notice['state']=!optedIn||!phone||!isIntlPhone(phone)?'not_opted_in':!configured?'not_configured':'sending'
 const queued=Date.now()
 p[kind]={state,at:queued}
 if(state==='sending')return {kind,code:p.code,phone:phone!,template:template||'',text,created:p.created,queued}
}
export async function hashId(value:string){
 return b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))))
}
async function existing<T>(key:string){
 const r=await db().prepare('SELECT version,state FROM demos WHERE id=?').bind(key).first<{version:number,state:string}>()
 if(!r)return
 return {version:r.version,value:await unseal<T>(JSON.parse(r.state),key)}
}
const order:Record<Notice['state'],number>={not_configured:0,not_opted_in:0,sending:1,unknown:2,submitted:3,sent:4,failed:5,delivered:6,read:7}
async function update(loc:Locator,state:Notice['state']){
 for(let n=0;n<5;n++){
  const r=await existing<Data>(loc.id)
  if(!r)return
  const p=r.value.passes.find(x=>x.code===loc.code&&x.created===loc.created)
  const notice=p?.[loc.kind]
  if(!p||!notice||notice.at<loc.queued||order[notice.state]===0||order[notice.state]>=order[state])return
  p[loc.kind]={state,at:Date.now()}
  if(await write(loc.id,r.version,await seal(r.value,loc.id)))return
 }
 throw Error('Concurrent receipt')
}
export async function receipt(id:string,status:string){
 if(!id||!['sent','failed','delivered','read'].includes(status))return
 const loc=await existing<Locator>('mf-wa:'+await hashId(id))
 if(loc)await update(loc.value,status as Notice['state'])
}
export async function sendWA(to:string,payload:Record<string,unknown>){
 return fetch(graph+env.MEDIFLOW_WA_PHONE_ID+'/messages',{method:'POST',headers:{Authorization:'Bearer '+env.MEDIFLOW_WA_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',to,...payload}),signal:AbortSignal.timeout(6000)})
}
export async function dispatchNotice(id:string,job:Job){
 const {kind,code,created,queued}=job,loc={id,kind,code,created,queued}
 let state:Notice['state']='unknown'
 try{
  const lookup=await fetch(graph+env.MEDIFLOW_WA_PHONE_ID+'?fields=display_phone_number',{headers:{Authorization:'Bearer '+env.MEDIFLOW_WA_TOKEN},signal:AbortSignal.timeout(4000)})
  const sender=await lookup.json() as {display_phone_number?:string}
  if(!lookup.ok||sender.display_phone_number?.replace(/\D/g,'')!==business){await update(loc,'failed');return}
  const r=await sendWA(job.phone.slice(1),job.template?{type:'template',template:{name:job.template,language:{code:'en_US'}}}:{type:'text',text:{preview_url:false,body:job.text||('MediFlow update for '+job.code)}})
  if(r.ok){
   const response=await r.json() as {messages?:{id:string}[]}
   const mid=response.messages?.[0]?.id
   if(mid){
    const key='mf-wa:'+await hashId(mid)
    await db().prepare('INSERT OR IGNORE INTO demos(id,version,state) VALUES(?,0,?)').bind(key,JSON.stringify(await seal(loc,key))).run()
    state='submitted'
   }
  }else if(r.status<500)state='failed'
 }catch{/* No automatic retry after an ambiguous send. */}
 await update(loc,state)
}
