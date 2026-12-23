import {identity,noStore,validWrite,readJSON,row,write,seal,unseal,rate} from '../../server/security'
import {initial,type Data} from '../../data'
import {z} from 'zod'
const request=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('driver'),lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180),key:z.string().length(44)}),
 z.object({kind:z.literal('doctor'),doctor:z.string().trim().min(2).max(80),registration:z.string().trim().min(3).max(60),text:z.string().trim().min(2).max(1500),key:z.string().length(44)})])
export async function POST(req:Request){
 try{
 const u=await identity();if(!u||!validWrite(req))return noStore({},403)
 if(!await rate('field:'+u,30))return noStore({},429)
 const a=request.parse(await readJSON(req)),id='mf3-data:'+u,r=await row(id,await seal(initial(),id)),d=await unseal<Data>(r.value,id)
 const p=d.passes.find(p=>p.status==='accept'&&p[a.kind]?.key===a.key&&(p[a.kind]?.expires||0)>Date.now())
 if(!p||!d.h[p.i].verification)return noStore({},403)
 const at=Date.now()
 if(a.kind==='driver')p.gps={lat:a.lat,lng:a.lng,at}
 else{p.rx={doctor:a.doctor,registration:a.registration,text:a.text,at};delete p.doctor;d.log=[{action:'Prescription recorded',i:p.i,at},...d.log].slice(0,150)}
 return await write(id,r.version,await seal(d,id))?noStore({ok:true}):noStore({},409)
 }catch{return noStore({},400)}
}
