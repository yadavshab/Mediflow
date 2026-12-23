import {env} from 'cloudflare:workers'
import {business,hashId,receipt,sendWA} from '../../server/notifications'
import {db,noStore,rate} from '../../server/security'

export async function GET(req:Request){
 const q=new URL(req.url).searchParams,token=env.MEDIFLOW_WA_VERIFY_TOKEN
 if(!token||q.get('hub.mode')!=='subscribe'||q.get('hub.verify_token')!==token)return noStore({},403)
 return new Response(q.get('hub.challenge'),{headers:{'Content-Type':'text/plain','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
}
const portal='https://mediflow-larpers-care.violetcoil129.chatgpt.site/'
async function reply(m:{from:string,id:string,type:string,timestamp:string,text?:{body?:string}}){
 if(m.type!=='text'||!m.id||!/^\d{8,15}$/.test(m.from)||!Number.isFinite(+m.timestamp)||Math.abs(Date.now()-1000*Number(m.timestamp))>300000)return
 const key='mf-in:'+await hashId(m.id)
 const inserted=await db().prepare('INSERT OR IGNORE INTO demos(id,version,state) VALUES(?,0,?)').bind(key,'{}').run()
 if(!inserted.meta.changes||!await rate('wa:'+await hashId(env.MEDIFLOW_WA_APP_SECRET+':'+m.from),4))return
 const cmd=m.text?.body?.trim().toUpperCase()
 const lead=['STATUS','TRACK','PASS','स्थिति','पास'].includes(cmd||'')?'Sign in and open your requests to view status and available passes.':'MediFlow help • Send TRACK or PASS for access instructions.'
 const body=lead+' '+portal+' Do not send medical details, photos, passwords or OTPs here. This chat cannot dispatch an ambulance.'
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
   for(const s of value.statuses||[])await receipt(s.id,s.status)
   for(const m of value.messages||[])await reply(m)
  }
  return noStore({ok:true})
 }catch{return noStore({},503)}
}
