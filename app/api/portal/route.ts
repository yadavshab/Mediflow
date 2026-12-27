import {operations,operate,forwardPassToNext,advanceTimedOutPasses,cancelParallelSiblings} from '../../server/operations'
import {phoneVerified} from '../../server/otp'
import {initial,emptyHospital,available,normalize,type Data,type Pass} from '../../data'
import {matchesSpecialty,hasReportedSpecialty} from '../../categories'
import {DEFAULT_RESPONSE_SLA_MS,MAX_RESPONSE_SLA_MS,MIN_RESPONSE_SLA_MS,rankHospitalsForCase} from '../../triage'
import {identity,noStore,validWrite,readJSON,row,write,seal,unseal,roleFor,rate,patientOwner,issuePatientCookie} from '../../server/security'
import {z} from 'zod'
import {activeBedTypes,activeBedKeys,activeSpecialityIds,equipmentTypes,facilities,specialities,isIntlPhone} from '../../inventory'
import {prepareNotice,dispatchNotice,whatsappCompletionUrl} from '../../server/notifications'
const idx=z.number().int().min(0).max(49),qty=z.number().int().min(0).max(500)
const countObject=(keys:readonly string[])=>z.record(z.number().int().min(0).max(500)).refine(r=>Object.keys(r).every(k=>keys.includes(k)))
const extraBedSchema=z.enum(activeBedTypes.map(x=>x[0]) as [typeof activeBedTypes[number][0],...typeof activeBedTypes[number][0][]])
const input=z.discriminatedUnion('op',[
 ...operations,
 z.object({op:z.literal('book'),i:idx,name:z.string().trim().min(2).max(80).regex(/^[\p{L}\p{M} .'-]+$/u),phone:z.string().regex(/^\+?[0-9]{7,15}$/).optional(),photoCaptured:z.boolean().optional(),photoData:z.string().regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]{100,60000}$/).optional(),whatsappConsent:z.boolean().optional(),bedType:extraBedSchema.optional(),blood:z.enum(['—','A+','A-','B+','B-','AB+','AB-','O+','O-']),allergy:z.enum(['unknown','none','reported']),category:z.number().int().min(0).max(15),sub:z.number().int().min(0).max(2),severity:z.number().int().min(0).max(3),icu:z.boolean(),general:z.boolean(),vent:z.boolean(),oxygen:z.boolean(),bank:z.boolean(),ambulance:z.boolean(),autoSwitch:z.boolean().optional(),slaMs:z.number().int().min(MIN_RESPONSE_SLA_MS).max(MAX_RESPONSE_SLA_MS).optional(),aiScore:z.number().int().min(0).max(100).optional(),parallel:z.boolean().optional(),sbarNote:z.string().trim().max(240).optional(),preferAffordable:z.boolean().optional(),consent:z.literal(true)}),
 z.object({op:z.literal('update'),i:idx,name:z.string().trim().min(2).max(100),address:z.string().trim().min(2).max(200),lat:z.number().min(-90).max(90).nullable().optional(),lng:z.number().min(-180).max(180).nullable().optional(),publicPhone:z.string().max(40).regex(/^[+0-9 ()-]*$/).optional(),beds:qty,general:qty,oxygen:qty,bloodBank:z.boolean(),vent:qty,rate:z.number().int().min(0).max(999999),generalRate:z.number().int().min(0).max(999999).optional(),extraBeds:countObject(activeBedTypes.map(x=>x[0])).optional(),equipment:countObject(equipmentTypes.map(x=>x[0])).optional(),facilityServices:z.array(z.enum(facilities.map(x=>x[0]) as [typeof facilities[number][0],...typeof facilities[number][0][]])).max(facilities.length).optional(),specialistCounts:countObject(activeSpecialityIds.map(String)).optional(),notificationPhone:z.string().regex(/^\+[1-9][0-9]{7,14}$/).or(z.literal('')).optional(),notificationConsent:z.boolean().optional(),on:z.boolean(),spec:z.array(z.number().int().min(0).max(specialities.length-1)).max(activeSpecialityIds.length).refine(ids=>ids.every(i=>activeSpecialityIds.includes(i)))}),
 z.object({op:z.literal('decision'),code:z.string().max(15),status:z.enum(['accept','cancel','complete','refer']),i:idx,confirmed:z.boolean().optional()}),
 z.object({op:z.literal('alert')}),
 z.object({op:z.literal('reveal'),code:z.string().max(15)})
])
const mask=(s:string)=>Array.from(s.trim()).slice(0,1).join('')+'••••'
function view(d:Data,role:string|null,owner:string|null=null):Data{
 const staff=role!==null, h=d.h.map(x=>role?.startsWith('hospital:')&&role!=='hospital:'+x.i?{...initial().h[x.i]}:role===null?{...x,verification:x.verification.startsWith('DEMO')?'DEMO':x.verification?'verified':'',shifts:[],notificationPhone:'',notificationConsent:false}:x)
 return {h,alert:d.alert,passes:d.passes.filter(p=>role===null?!!owner&&p.ownerId===owner:!role.startsWith('hospital:')||role==='hospital:'+p.i).map(p=>{const {ownerId,name,phone,photoData,qrId,driver,doctor,rx,gps,completionWhatsAppUrl,...rest}=p;return {...rest,...(role===null?{rx}:{}),...(role===null||role==='hospital:'+p.i?{completionWhatsAppUrl}:{}),...(role!=='admin'&&p.status==='accept'?{gps}:{}),...(p.status==='accept'||p.status==='complete'?{qrId}:{}),phoneMasked:phone?'••••'+phone.slice(-4):undefined,alias:mask(name||'Patient'),...(staff&&role==='admin'?{blood:'—',allergy:'masked',category:undefined,sub:undefined,severity:undefined}: {})}}),log:role==='admin'?d.log:[]}
}
async function run(req:Request){try{
 const user=await identity();if(!user)return noStore({},401)
 if(!await rate(user+':'+req.method,req.method==='GET'?120:30))return noStore({error:'Rate limit reached. Retry in one minute.'},429,{'Retry-After':'60'})
 const token=req.headers.has('authorization'),role=await roleFor(user,req);if(token&&!role)return noStore({error:'Staff session expired.'},401)
 const appScope=req.headers.get('x-mediflow-app')
 if(appScope==='patient'&&role!==null)return noStore({error:'Cross-app access denied.'},403)
 if(req.method==='POST'&&appScope==='hospital'&&(!role||!role.startsWith('hospital:')))return noStore({error:'Hospital authentication required.'},403)
 if(req.method==='POST'&&appScope==='admin'&&role!=='admin')return noStore({error:'Admin authentication required.'},403)
 const id='mf3-data:'+user, r=await row(id,await seal(initial(),id));const d=normalize(await unseal<Data>(r.value,id)),now=Date.now()
 if(d.h.every(x=>!x.name)||d.h[0]?.name==='Metro Heart & Trauma Centre'){d.h=initial().h;await write(id,r.version,await seal(d,id))}
 let owner=role===null?await patientOwner(req):null,setCookieHeader:Record<string,string>={}
 if(role===null&&!owner){const issued=await issuePatientCookie(req);owner=issued.pid;setCookieHeader={'Set-Cookie':issued.cookie}}
 if(req.method==='GET'){
  const sweep=advanceTimedOutPasses(d,now)
  if(sweep.changed&&await write(id,r.version,await seal(d,id))){
   for(const sJob of sweep.jobs){try{await dispatchNotice(id,sJob)}catch{/* ignore */}}
   if(sweep.jobs.length){try{const latest=await row(id,await seal(initial(),id));return noStore(view(normalize(await unseal<Data>(latest.value,id)),role,owner),200,setCookieHeader)}catch{/* fall back to committed d */}}
  }
  return noStore(view(d,role,owner),200,setCookieHeader)
 }
 if(!validWrite(req))return noStore({},403)
 let job:ReturnType<typeof prepareNotice>;
 let a: z.infer<typeof input>;try{a=input.parse(await readJSON(req))}catch{return noStore({error:'Invalid input.'},400)}
 let issuedKey:string|undefined,whatsappUrl:string|undefined; const extraJobs:NonNullable<ReturnType<typeof prepareNotice>>[]=[]; if(a.op==='book'){
 if(role)return noStore({},403);const h=available(d,a.i)
 if(!h.verification||!h.name||!h.fresh||!h.on||!matchesSpecialty(h.spec,a.category)||a.icu&&!h.beds||a.general&&!h.general||a.vent&&!h.vent||a.oxygen&&!h.oxygen||a.bank&&!h.bloodBank||(Number(a.icu)+Number(a.general)+Number(!!a.bedType)>1)||a.bedType&&!h.extraBeds[a.bedType]||a.whatsappConsent&&(!a.phone||!isIntlPhone(a.phone))||d.passes.length>=500)return noStore({error:'Requested resources unavailable.'},409)
 const verifiedPhone=!!a.phone&&await phoneVerified(user,a.phone);const {op,consent,parallel,...fields}=a
 if(parallel&&d.passes.length<=495){
  const ranked=rankHospitalsForCase(d,{cat:a.category,sub:a.sub,sev:a.severity,bed:a.icu?'icu':a.general?'general':a.bedType||'none',oxygen:a.oxygen,vent:a.vent,bank:a.bank,ambulance:a.ambulance,preferAffordable:a.preferAffordable})
  const others=ranked.filter(r=>r.hospital.i!==a.i).slice(0,4)
  const raceId=crypto.randomUUID().slice(0,8),targets=[a.i,...others.map(x=>x.hospital.i)],raceSla=a.slaMs??60000
  for(let idxPos=targets.length-1;idxPos>=0;idxPos--){
   const ti=targets[idxPos],th=available(d,ti)
   let rCode='MF-'+crypto.randomUUID().slice(0,4).toUpperCase();while(d.passes.some(p=>p.code===rCode))rCode='MF-'+crypto.randomUUID().slice(0,4).toUpperCase()
   const rScore=idxPos===0?a.aiScore:others[idxPos-1]?.score
   const rp:Pass={ownerId:owner!,verifiedPhone,...fields,i:ti,slaMs:raceSla,respondBy:now+raceSla,autoSwitch:a.autoSwitch??true,triedHospitals:targets,parallelGroup:raceId,aiScore:rScore,alias:'Patient',created:now,until:now+600000,code:rCode,status:'pending'}
   const j=prepareNotice(rp,'hospitalNotice',th.notificationPhone,th.notificationConsent)
   if(j)extraJobs.push(j)
   d.passes.unshift(rp)
  }
 }else{
  let code='MF-'+crypto.randomUUID().slice(0,4).toUpperCase();while(d.passes.some(p=>p.code===code))code='MF-'+crypto.randomUUID().slice(0,4).toUpperCase()
  const slaMs=a.slaMs??DEFAULT_RESPONSE_SLA_MS;const p:Pass={ownerId:owner!,verifiedPhone,...fields,slaMs,respondBy:now+slaMs,autoSwitch:a.autoSwitch??true,triedHospitals:[a.i],alias:'Patient',created:now,until:now+600000,code,status:'pending'};job=prepareNotice(p,'hospitalNotice',h.notificationPhone,h.notificationConsent);d.passes.unshift(p)
 }
 }else if(a.op==='reveal'){
 const p=d.passes.find(x=>x.code===a.code)
 if(!p||role==='admin'||(role===null&&(!owner||p.ownerId!==owner))||(role!==null&&role!=='hospital:'+p.i))return noStore({},403)
 if(role!==null&&(!(p.status==='accept'||p.status==='pending'&&p.until>now||p.status==='complete')))return noStore({},403)
 d.log=[{at:now,i:p.i,action:'PII reveal '+(role?'hospital':'patient')},...d.log].slice(0,150)
 return await write(id,r.version,await seal(d,id))?noStore({name:p.name,phone:p.phone,photoData:p.photoData}):noStore({error:'Concurrent change. Try again.'},409)
 }else if(a.op==='update'){
 if(role!=='admin'&&role!=='hospital:'+a.i)return noStore({},403)
 if(role==='admin'){while(d.h.length<=a.i)d.h.push(emptyHospital(d.h.length))}
 if(!d.h[a.i])return noStore({error:'Invalid facility slot.'},400)
 if(role!=='admin'&&(!d.h[a.i].name||d.h[a.i].name!==a.name||d.h[a.i].address!==a.address||(a.lat!==undefined&&a.lat!==d.h[a.i].lat)||(a.lng!==undefined&&a.lng!==d.h[a.i].lng)||(a.publicPhone!==undefined&&a.publicPhone!==d.h[a.i].publicPhone)||(a.notificationPhone!==undefined&&a.notificationPhone!==d.h[a.i].notificationPhone)||(a.notificationConsent!==undefined&&a.notificationConsent!==d.h[a.i].notificationConsent)))return noStore({},403)
 if(a.notificationConsent&&!a.notificationPhone&&!d.h[a.i].notificationPhone)return noStore({error:'Notification requires a confirmed international number.'},400);if(d.h[a.i].name!==a.name||d.h[a.i].address!==a.address)d.h[a.i].verification='';const {op,...fields}=a;if(role!=='admin'){fields.rate=d.h[a.i].rate;fields.generalRate=d.h[a.i].generalRate}d.h[a.i]={...d.h[a.i],...fields,extraBeds:{...d.h[a.i].extraBeds,...fields.extraBeds},specialistCounts:{...d.h[a.i].specialistCounts,...fields.specialistCounts},updated:now}
 }else if(a.op==='alert'){if(role!=='admin')return noStore({},403);d.alert=!d.alert}
 else if(a.op==='decision'){
 if(role!=='admin'&&role!=='hospital:'+a.i&&!(role===null&&a.status==='cancel'))return noStore({},403)
 const p=d.passes.find(p=>p.i===a.i&&p.code===a.code&&(p.status==='accept'||p.status==='pending'&&p.until>now))
 if(!p)return noStore({},409)
 if(role===null&&(!owner||p.ownerId!==owner))return noStore({},403)
 const allowed:Record<string,string[]>={pending:['accept','cancel','refer'],accept:['cancel','complete']}
 if(!allowed[p.status]?.includes(a.status))return noStore({},409)
 if(a.status==='refer'){
  const res=forwardPassToNext(d,p,now,{timedOut:false})
  if(!res.next)return noStore({error:'No alternative matching hospital currently available.'},409)
  job=res.job
 }else{
  if(a.status==='accept'){
   const h=available({...d,passes:d.passes.filter(x=>x.code!==p.code)},p.i)
   if(!h.verification||!h.on||!h.fresh||p.category!==undefined&&!matchesSpecialty(h.spec,p.category)||p.icu&&!h.beds||p.general&&!h.general||p.bedType&&(!activeBedKeys.includes(p.bedType)||!h.extraBeds[p.bedType])||p.vent&&!h.vent||p.oxygen&&!h.oxygen||p.bank&&!h.bloodBank)return noStore({error:'Availability changed. Confirm current facility inventory before accepting.'},409)
   if(p.category!==undefined&&!hasReportedSpecialty(h.spec,p.category)&&a.confirmed!==true)return noStore({error:'Confirm appropriate specialist care and requested resources before accepting emergency intake.'},409)
   if(p.transferFrom){const origin=d.passes.find(x=>x.code===p.transferFrom);if(origin?.status!=='accept')return noStore({error:'Original request no longer active.'},409);origin.status='complete';origin.completedAt=now;delete origin.driver;delete origin.doctor;delete origin.gps}p.acceptedAt=now;p.qrId=crypto.randomUUID();cancelParallelSiblings(d,p);job=prepareNotice(p,'patientAcceptNotice',p.phone,p.whatsappConsent===true)
  }else if(a.status==='complete'){p.completedAt=now;if(p.phone&&isIntlPhone(p.phone)){whatsappUrl=whatsappCompletionUrl(p.phone,p,d.h[p.i].name,d.h[p.i].address);p.completionWhatsAppUrl=whatsappUrl;job=prepareNotice(p,'patientCompleteNotice',p.phone,true,decodeURIComponent(whatsappUrl.split('text=')[1]||''))}else{job=prepareNotice(p,'patientCompleteNotice',p.phone,p.whatsappConsent===true)}}
  p.status=a.status;if(a.status!=='accept'){delete p.driver;delete p.doctor;delete p.gps}
 }
 }else{const result=await operate(d,a,role,owner);if(!result)return noStore({error:'Check permissions, status and current availability.'},409);job=result.job;issuedKey=result.key}
 d.log=[{at:now,i:'i'in a&&typeof a.i==='number'?a.i:-1,action:a.op==='decision'?a.status:a.op},...d.log].slice(0,150)
 if(!await write(id,r.version,await seal(d,id)))return noStore({error:'Concurrent update. Try again.'},409);if(issuedKey)return noStore({...view(d,role,owner),issuedKey},200,setCookieHeader);const allJobs=[...(job?[job]:[]),...extraJobs];if(allJobs.length){try{for(const jb of allJobs)await dispatchNotice(id,jb);const latest=await row(id,await seal(initial(),id));return noStore({...view(normalize(await unseal<Data>(latest.value,id)),role,owner),...(whatsappUrl?{whatsappUrl}:{})},200,setCookieHeader)}catch{/* Booking committed; notification failure must not invite a duplicate booking. */}}return noStore({...view(d,role,owner),...(whatsappUrl?{whatsappUrl}:{})},200,setCookieHeader)
 }catch{return noStore({error:'Secure storage unavailable. Please retry later.'},503)}}
export const GET=run
export const POST=run
