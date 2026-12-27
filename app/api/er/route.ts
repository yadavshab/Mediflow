import {z} from 'zod'
import {initial,normalize,available,type Data} from '../../data'
import {hasReportedSpecialty,matchesSpecialty} from '../../categories'
import {activeBedKeys} from '../../inventory'
import {identity,noStore,validWrite,readJSON,row,write,seal,unseal,roleFor,rate} from '../../server/security'
import {hmacSign,hmacVerify} from '../../server/crypto'
import {cancelParallelSiblings,forwardPassToNext} from '../../server/operations'
import {prepareNotice,dispatchNotice} from '../../server/notifications'
import {generateSbarSummary} from '../../triage'

const actSchema=z.discriminatedUnion('op',[
 z.object({op:z.literal('mint'),code:z.string().max(15)}),
 z.object({op:z.literal('decide'),code:z.string().max(15),i:z.number().int().min(0).max(49),exp:z.number(),sig:z.string().min(40).max(70),action:z.enum(['accept','refer'])}),
])

async function verifyMagic(user:string,code:string,i:number,exp:number,sig:string){
 if(exp<=Date.now())return false
 return hmacVerify(`${user}:${code}:${i}:${exp}`,sig,'er-link')
}

export async function GET(req:Request){
 try{
  const user=await identity();if(!user)return noStore({},401)
  if(!await rate(user+':er:GET',60))return noStore({error:'Rate limit reached.'},429)
  const u=new URL(req.url),code=u.searchParams.get('code')||'',i=Number(u.searchParams.get('i')||'-1'),exp=Number(u.searchParams.get('exp')||'0'),sig=u.searchParams.get('sig')||''
  if(!code||!Number.isInteger(i)||i<0||i>49||!await verifyMagic(user,code,i,exp,sig))return noStore({error:'Invalid or expired ER action link.'},403)
  const id='mf3-data:'+user,r=await row(id,await seal(initial(),id)),d=normalize(await unseal<Data>(r.value,id))
  const p=d.passes.find(x=>x.code===code&&x.i===i)
  if(!p)return noStore({error:'Request not found.'},404)
  return noStore({
   code:p.code,i:p.i,hospitalName:d.h[i]?.name||'Hospital',status:p.status,until:p.until,respondBy:p.respondBy,aiScore:p.aiScore,parallelGroup:p.parallelGroup,
   sbar:generateSbarSummary(p,false),sbarHi:generateSbarSummary(p,true),
  })
 }catch{return noStore({error:'Unable to load ER action card.'},503)}
}

export async function POST(req:Request){
 try{
  const user=await identity();if(!user)return noStore({},401)
  if(!validWrite(req))return noStore({},403)
  if(!await rate(user+':er:POST',30))return noStore({error:'Rate limit reached.'},429)
  const a=actSchema.parse(await readJSON(req))
  const id='mf3-data:'+user,r=await row(id,await seal(initial(),id)),d=normalize(await unseal<Data>(r.value,id)),now=Date.now()

  if(a.op==='mint'){
   const role=await roleFor(user,req)
   const p=d.passes.find(x=>x.code===a.code&&x.status==='pending'&&x.until>now)
   if(!p||!role||(role!=='admin'&&role!=='hospital:'+p.i))return noStore({error:'Unauthorized.'},403)
   const exp=now+900000
   const sig=await hmacSign(`${user}:${p.code}:${p.i}:${exp}`,'er-link')
   return noStore({path:`/er?code=${encodeURIComponent(p.code)}&i=${p.i}&exp=${exp}&sig=${encodeURIComponent(sig)}`,exp})
  }

  if(!await verifyMagic(user,a.code,a.i,a.exp,a.sig))return noStore({error:'Invalid or expired ER action link.'},403)
  const p=d.passes.find(x=>x.code===a.code&&x.i===a.i&&x.status==='pending'&&x.until>now)
  if(!p)return noStore({error:'Request is no longer pending.'},409)

  let job:ReturnType<typeof prepareNotice>
  if(a.action==='accept'){
   const h=available({...d,passes:d.passes.filter(x=>x.code!==p.code)},p.i)
   if(!h.verification||!h.on||!h.fresh||(p.category!==undefined&&!matchesSpecialty(h.spec,p.category))||(p.icu&&!h.beds)||(p.general&&!h.general)||(p.bedType&&(!activeBedKeys.includes(p.bedType)||!h.extraBeds[p.bedType]))||(p.vent&&!h.vent)||(p.oxygen&&!h.oxygen)||(p.bank&&!h.bloodBank))return noStore({error:'Facility availability changed.'},409)
   if(p.category!==undefined&&!hasReportedSpecialty(h.spec,p.category))return noStore({error:'Specialist confirmation required in full reception portal.'},409)
   p.status='accept';p.acceptedAt=now;p.qrId=crypto.randomUUID();cancelParallelSiblings(d,p)
   job=prepareNotice(p,'patientAcceptNotice',p.phone,p.whatsappConsent===true)
  }else{
   const res=forwardPassToNext(d,p,now,{timedOut:false})
   if(!res.next)return noStore({error:'No alternative matching hospital currently available.'},409)
   job=res.job
  }

  d.log=[{at:now,i:a.i,action:'er_link_'+a.action},...d.log].slice(0,150)
  if(!await write(id,r.version,await seal(d,id)))return noStore({error:'Concurrent update. Try again.'},409)
  if(job){try{await dispatchNotice(id,job)}catch{/* ignore */}}
  return noStore({ok:true,status:a.action==='accept'?'accept':'refer',code:p.code})
 }catch{return noStore({error:'Invalid request.'},400)}
}
