import {env as workerEnv} from 'cloudflare:workers'
import {available,initial,normalize,type Data} from '../../data'
import {business,hashId,receipt,sendWA} from '../../server/notifications'
import {db,noStore,rate,row,seal,unseal} from '../../server/security'

const env=workerEnv as typeof workerEnv & {MEDIFLOW_PUBLIC_URL?:string}

export async function GET(req:Request){
 const q=new URL(req.url).searchParams,token=env.MEDIFLOW_WA_VERIFY_TOKEN
 if(!token||q.get('hub.mode')!=='subscribe'||q.get('hub.verify_token')!==token)return noStore({},403)
 return new Response(q.get('hub.challenge'),{headers:{'Content-Type':'text/plain','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
}

async function liveHospitalSummary(){
 const id='mf3-data:local-demo'
 const r=await row(id,await seal(initial(),id))
 const d=normalize(await unseal<Data>(r.value,id))
 const top=d.h.filter(h=>!!h.name).map(h=>available(d,h.i)).filter(h=>h.on&&(h.beds>0||h.general>0)).slice(0,4)
 if(!top.length)return 'No live hospital capacity reported right now.'
 return 'Live Hospital Availability:\n'+top.map(h=>`${h.name}: ICU ${h.beds}, General ${h.general}, O2 ${h.oxygen}, Vent ${h.vent}`).join('\n')
}

async function reply(m:{from:string,id:string,type:string,timestamp:string,text?:{body?:string}},portalUrl:string){
 if(m.type!=='text'||!m.id||!/^\d{8,15}$/.test(m.from)||!Number.isFinite(+m.timestamp)||Math.abs(Date.now()-1000*Number(m.timestamp))>300000)return
 const key='mf-in:'+await hashId(m.id)
 const inserted=await db().prepare('INSERT OR IGNORE INTO demos(id,version,state) VALUES(?,0,?)').bind(key,'{}').run()
 if(!inserted.meta.changes||!await rate('wa:'+await hashId(env.MEDIFLOW_WA_APP_SECRET+':'+m.from),4))return
 const cmd=m.text?.body?.trim().toUpperCase()||''
 let lead='MediFlow help • Send BEDS for live hospital capacity, or TRACK / PASS for access instructions.'
 if(['BEDS','HOSPITALS','CAPACITY','अस्पताल','बेड'].includes(cmd)){
  lead=await liveHospitalSummary()
 }else if(['STATUS','TRACK','PASS','स्थिति','पास'].includes(cmd)){
  lead='Sign in and open your requests to view status and available passes.'
 }
 const body=lead+'\n'+portalUrl+' Do not send medical details, photos, passwords or OTPs here. For emergencies in India call 112.'
 await sendWA(m.from,{type:'text',text:{preview_url:false,body}})
}
export async function POST(req:Request){
 const secret=env.MEDIFLOW_WA_APP_SECRET
 if(!secret||!env.MEDIFLOW_WA_PHONE_ID||!env.MEDIFLOW_WA_TOKEN)return noStore({},503)
 const signature=req.headers.get('x-hub-signature-256')||''
 if(!/^sha256=[a-f0-9]{64}$/i.test(signature))return noStore({},403)
 if(Number(req.headers.get('content-length'))>1048576)return noStore({},413)
 const reader=req.body?.getReader()
 if(!reader)return noStore({},400)
 const chunks:Uint8Array[]=[]
 let len=0
 while(true){const part=await reader.read();if(part.done)break;len+=part.value.length;if(len>1048576){await reader.cancel();return noStore({},413)}chunks.push(part.value)}
 const bytes=new Uint8Array(len)
 let offset=0
 for(const c of chunks){bytes.set(c,offset);offset+=c.length}
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify'])
 const mac=Uint8Array.from(signature.slice(7).match(/../g)!,h=>parseInt(h,16))
 if(!await crypto.subtle.verify('HMAC',key,mac,bytes))return noStore({},403)
 try{
  const payload=JSON.parse(new TextDecoder().decode(bytes))
  if(payload.object!=='whatsapp_business_account')return noStore({},400)
  for(const entry of payload.entry||[])for(const change of entry.changes||[]){
   const value=change.value
   if(change.field!=='messages'||value?.metadata?.phone_number_id!==env.MEDIFLOW_WA_PHONE_ID||value.metadata.display_phone_number?.replace(/\D/g,'')!==business)continue
   const portalUrl=env.MEDIFLOW_PUBLIC_URL||(new URL(req.url).origin+'/')
   for(const s of value.statuses||[])await receipt(s.id,s.status)
   for(const m of value.messages||[])await reply(m,portalUrl)
  }
  return noStore({ok:true})
 }catch{return noStore({},503)}
}
