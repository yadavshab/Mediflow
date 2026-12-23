import {identity,noStore,validWrite,readJSON,row,write,seal,unseal,rate,roleFor} from '../../server/security'
import {initial,type Data} from '../../data'
export async function POST(req:Request){
 try{
 const u=await identity();if(!u||!validWrite(req)||await roleFor(u,req)!=='admin')return noStore({},403)
 if(!await rate('backup:'+u,6))return noStore({},429)
 const {op}=await readJSON(req),id='mf3-data:'+u,bid='mf-snapshot:'+u,r=await row(id,await seal(initial(),id)),d=await unseal<Data>(r.value,id)
 const backup=await row(bid,await seal(null,bid)),old=await unseal<{at:number;d:Data}|null>(backup.value,bid)
 if(op==='check')return noStore({at:old?.at})
 if(op==='save'){
 for(const p of d.passes){delete p.driver;delete p.doctor;delete p.gps}
 const at=Date.now();return await write(bid,backup.version,await seal({at,d},bid))?noStore({at}):noStore({},409)}
 if(op!=='restore'||!old)return noStore({},400)
 if(d.passes.some(p=>p.status==='accept'||p.status==='pending'&&p.until>Date.now()))return noStore({error:'Resolve active requests first.'},409)
 const restored=old.d
 restored.passes=restored.passes.filter(p=>p.status==='complete'||p.status==='cancel')
 for(const h of restored.h){h.on=false;h.updated=0;h.verification='';h.notificationConsent=false;h.shifts=[]}
 restored.log=[{action:'Snapshot restored',i:-1,at:Date.now()},...d.log].slice(0,150);restored.alert=d.alert
 return await write(id,r.version,await seal(restored,id))?noStore({ok:true}):noStore({},409)
 }catch{return noStore({},503)}
}
