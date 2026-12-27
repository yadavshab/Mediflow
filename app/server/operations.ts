import {activeBedKeys,activeSpecialityIds} from '../inventory'
import {z} from 'zod'
import {available,type Data,type Pass} from '../data'
import {matchesSpecialty} from '../categories'
import {DEFAULT_RESPONSE_SLA_MS,rankHospitalsForCase} from '../triage'
import {prepareNotice} from './notifications'
import {accessKey} from './security'
const facility=z.number().int().min(0).max(49),code=z.string().max(15)
export const operations=[
 z.object({op:z.literal('verify'),i:facility,reference:z.string().trim().min(3).max(80),confirmed:z.literal(true)}),
 z.object({op:z.literal('shift'),i:facility,doctor:z.string().trim().min(2).max(70),specialty:z.number().int().refine(i=>activeSpecialityIds.includes(i)),start:z.number(),end:z.number()}),
 z.object({op:z.literal('removeShift'),i:facility,key:z.string()}),
 z.object({op:z.literal('transfer'),code,i:facility,consent:z.literal(true)}),
 z.object({op:z.literal('escalate'),code,i:facility.optional(),auto:z.boolean().optional(),lat:z.number().min(-90).max(90).optional(),lng:z.number().min(-180).max(180).optional()}),
 z.object({op:z.literal('autoswitch'),code,enabled:z.boolean()}),
 z.object({op:z.literal('coverage'),code,result:z.enum(['Review requested','PM-JAY Eligible','Documents needed','Confirmed manually','Declined manually'])}),
 z.object({op:z.literal('abha'),code,abhaId:z.string().trim().min(4).max(60).regex(/^[a-zA-Z0-9._@-]+$/)}),
 z.object({op:z.literal('family'),code,phone:z.string().regex(/^\+[1-9]\d{7,14}$/),consent:z.literal(true)}),
 z.object({op:z.literal('dispatch'),code,kind:z.enum(['driver','doctor','stop'])}),
] as const
export function cancelParallelSiblings(d:Data,accepted:Pass){
 if(!accepted.parallelGroup)return
 for(const x of d.passes){
  if(x.parallelGroup===accepted.parallelGroup&&x.code!==accepted.code&&x.status==='pending'){
   x.status='cancel';x.supersededBy=accepted.code;delete x.driver;delete x.doctor;delete x.gps
  }
 }
}

export function forwardPassToNext(
 d:Data,
 p:Pass,
 now:number,
 opts:{nextI?:number;pos?:{lat:number;lng:number}|null;timedOut?:boolean}={}
):{next?:Pass;job?:ReturnType<typeof prepareNotice>;exhausted?:boolean}{
 if(p.status!=='pending'||p.until<=now||d.passes.length>=500)return {}
 const sla=p.slaMs??DEFAULT_RESPONSE_SLA_MS
 const siblings=p.parallelGroup?d.passes.filter(x=>x.parallelGroup===p.parallelGroup&&x.status==='pending'):[p]
 const otherPending=siblings.filter(x=>x.code!==p.code)
 const tried=Array.from(new Set([...(p.triedHospitals??[p.i]),...siblings.map(s=>s.i),p.i]))
 const ranked=rankHospitalsForCase(d,{
  cat:p.category??-1,
  sub:p.sub,
  sev:p.severity,
  bed:p.icu?'icu':p.general?'general':p.bedType||'none',
  oxygen:p.oxygen,
  vent:p.vent,
  bank:p.bank,
  ambulance:p.ambulance,
  preferAffordable:p.preferAffordable,
  pos:opts.pos??null,
  exclude:tried,
 })
 const target=opts.nextI!==undefined?ranked.find(r=>r.hospital.i===opts.nextI):ranked[0]
 // If one hospital in a parallel race refers while others are still pending, only release that slot and backfill 1 replacement.
 const singleSlot=Boolean(p.parallelGroup&&!opts.timedOut&&otherPending.length>0)
 const cancelSet=singleSlot?[p]:siblings
 if(!target){
  if(opts.timedOut||singleSlot){
   for(const s of cancelSet){s.status='cancel';s.timedOut=!!opts.timedOut;delete s.driver;delete s.doctor;delete s.gps}
   return {exhausted:!singleSlot}
  }
  return {}
 }
 let nextCode='MF-'+crypto.randomUUID().slice(0,4).toUpperCase()
 while(d.passes.some(x=>x.code===nextCode))nextCode='MF-'+crypto.randomUUID().slice(0,4).toUpperCase()
 for(const s of cancelSet){s.status='cancel';s.timedOut=true;s.escalatedTo=nextCode;delete s.driver;delete s.doctor;delete s.gps}
 const nextSla=singleSlot?sla:(p.parallelGroup?DEFAULT_RESPONSE_SLA_MS:sla)
 const nextTried=[...tried,target.hospital.i]
 for(const s of otherPending){s.triedHospitals=nextTried}
 const next:Pass={ownerId:p.ownerId,verifiedPhone:p.verifiedPhone,code:nextCode,alias:p.alias,name:p.name,phone:p.phone,photoCaptured:p.photoCaptured,photoData:p.photoData,category:p.category,sub:p.sub,severity:p.severity,icu:p.icu,general:p.general,bedType:p.bedType,oxygen:p.oxygen,vent:p.vent,bank:p.bank,ambulance:p.ambulance,blood:p.blood,allergy:p.allergy,whatsappConsent:p.whatsappConsent,abhaId:p.abhaId,coverage:p.coverage,sbarNote:p.sbarNote,preferAffordable:p.preferAffordable,escalatedFrom:p.code,...(singleSlot?{parallelGroup:p.parallelGroup}:{}),i:target.hospital.i,created:now,until:now+600000,respondBy:now+nextSla,slaMs:nextSla,autoSwitch:p.autoSwitch??true,triedHospitals:nextTried,aiScore:target.score,status:'pending'}
 d.passes.unshift(next)
 return {next,job:prepareNotice(next,'hospitalNotice',target.hospital.notificationPhone,target.hospital.notificationConsent)}
}

export function advanceTimedOutPasses(d:Data,now:number){
 const jobs:NonNullable<ReturnType<typeof prepareNotice>>[]=[]
 let changed=false
 const seenGroups=new Set<string>()
 const overdue=d.passes.filter(p=>p.status==='pending'&&p.autoSwitch!==false&&p.until>now&&now>=(p.respondBy??((p.created??now)+(p.slaMs??DEFAULT_RESPONSE_SLA_MS))))
 for(const p of overdue){
  const key=p.parallelGroup||p.code
  if(seenGroups.has(key)||p.status!=='pending')continue
  seenGroups.add(key)
  const res=forwardPassToNext(d,p,now,{timedOut:true})
  if(res.next||res.exhausted){
   changed=true
   d.log=[{at:now,i:res.next?res.next.i:p.i,action:res.next?'auto_escalate':'sla_exhausted'},...d.log].slice(0,150)
   if(res.job)jobs.push(res.job)
  }
 }
 return {changed,jobs}
}

export async function operate(d:Data,a:z.infer<typeof operations[number]>,role:string|null,owner?:string|null){
 const admin=role==='admin', now=Date.now()
 if(a.op==='verify'){if(!admin||!d.h[a.i].name)return false;d.h[a.i].verification=a.reference;return {}}
 if(a.op==='shift'||a.op==='removeShift'){
 const h=d.h[a.i];if(!h.name||(!admin&&role!=='hospital:'+a.i))return false
 if(a.op==='removeShift'){h.shifts=h.shifts.filter(x=>x.key!==a.key);return {}}
 if(a.end<=a.start||a.end<=now||a.end-a.start>86400000||a.start>now+90*86400000||h.shifts.length>=100)return false
 h.shifts.push({key:crypto.randomUUID(),doctor:a.doctor,start:a.start,end:a.end,specialty:a.specialty});return {}
 }
 const p=d.passes.find(x=>x.code===a.code)
 if(!p||p.status==='cancel'||p.status==='pending'&&p.until<=now)return false
 const assigned=role==='hospital:'+p.i
 if(a.op==='autoswitch'){
 if(role||!owner||p.ownerId!==owner||p.status!=='pending')return false
 p.autoSwitch=a.enabled;return {}
 }
 if(a.op==='escalate'){
 if(role||!owner||p.ownerId!==owner||p.status!=='pending'||d.passes.length>=500)return false
 const sla=p.slaMs??DEFAULT_RESPONSE_SLA_MS
 const deadline=p.respondBy??((p.created??now)+sla)
 if(a.auto&&now<deadline)return false
 const pos=a.lat!==undefined&&a.lng!==undefined?{lat:a.lat,lng:a.lng}:null
 const res=forwardPassToNext(d,p,now,{nextI:a.i,pos,timedOut:!!a.auto})
 if(!res.next&&!res.exhausted)return false
 return {job:res.job}
 }
 if(a.op==='family'){
 if(role||!owner||p.ownerId!==owner||p.familyNotice&&p.familyNotice.state!=='not_configured')return false
 return {job:prepareNotice(p,'familyNotice',a.phone,true)}
 }
 if(a.op==='coverage'){
 if(a.result==='Review requested'?(role!==null||!owner||p.ownerId!==owner):!assigned||!p.coverage)return false
 p.coverage=a.result;return {}
 }
 if(a.op==='abha'){
 if(role!==null||!owner||p.ownerId!==owner)return false
 p.abhaId=a.abhaId;return {}
 }
 if(p.status!=='accept')return false
 if(a.op==='dispatch'){
 if(!assigned||!d.h[p.i].verification)return false
 if(a.kind==='stop'){delete p.driver;delete p.doctor;delete p.gps;return {}}
 if(a.kind==='driver'&&!p.ambulance)return false
 const key=accessKey();p[a.kind]={key,expires:now+900000};return {key}
 }
 if(a.op==='transfer'){
 if(role||!owner||p.ownerId!==owner||a.i===p.i||p.transferFrom!==undefined||d.passes.length>=500)return false
 const h=available(d,a.i)
 if(!h.name||!h.verification||!h.fresh||!h.on||!matchesSpecialty(h.spec,p.category!)||p.icu&&!h.beds||p.general&&!h.general||p.bedType&&(!activeBedKeys.includes(p.bedType)||!h.extraBeds[p.bedType])||p.oxygen&&!h.oxygen||p.vent&&!h.vent||p.bank&&!h.bloodBank||d.passes.some(x=>x.transferFrom===p.code&&x.status==='pending'&&x.until>now))return false
 let ref='MF-'+crypto.randomUUID().slice(0,4).toUpperCase();while(d.passes.some(x=>x.code===ref))ref='MF-'+crypto.randomUUID().slice(0,4).toUpperCase()
 const next={ownerId:p.ownerId,code:ref,alias:p.alias,name:p.name,phone:p.phone,photoCaptured:p.photoCaptured,photoData:p.photoData,category:p.category,sub:p.sub,severity:p.severity,icu:p.icu,general:p.general,bedType:p.bedType,oxygen:p.oxygen,vent:p.vent,bank:p.bank,ambulance:p.ambulance,blood:p.blood,allergy:p.allergy,whatsappConsent:p.whatsappConsent,transferFrom:p.code,i:a.i,created:now,until:now+600000,status:'pending'}
 d.passes.unshift(next);return {job:prepareNotice(next,'hospitalNotice',h.notificationPhone,h.notificationConsent)}
 }
 return false
}
