import {activeBedKeys,activeSpecialityIds} from '../inventory'
import {z} from 'zod'
import {available,type Data} from '../data'
import {matchesSpecialty} from '../categories'
import {prepareNotice} from './notifications'
import {accessKey} from './security'
const facility=z.number().int().min(0).max(49),code=z.string().max(15)
export const operations=[
 z.object({op:z.literal('verify'),i:facility,reference:z.string().trim().min(3).max(80),confirmed:z.literal(true)}),
 z.object({op:z.literal('shift'),i:facility,doctor:z.string().trim().min(2).max(70),specialty:z.number().int().refine(i=>activeSpecialityIds.includes(i)),start:z.number(),end:z.number()}),
 z.object({op:z.literal('removeShift'),i:facility,key:z.string()}),
 z.object({op:z.literal('transfer'),code,i:facility,consent:z.literal(true)}),
 z.object({op:z.literal('coverage'),code,result:z.enum(['Review requested','PM-JAY Eligible','Documents needed','Confirmed manually','Declined manually'])}),
 z.object({op:z.literal('abha'),code,abhaId:z.string().trim().min(4).max(60).regex(/^[a-zA-Z0-9._@-]+$/)}),
 z.object({op:z.literal('family'),code,phone:z.string().regex(/^\+[1-9]\d{7,14}$/),consent:z.literal(true)}),
 z.object({op:z.literal('dispatch'),code,kind:z.enum(['driver','doctor','stop'])}),
] as const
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
