import {identity,noStore,validWrite,rate,readJSON} from '../../server/security'
import {phoneVerified,otpConfigured,processOtp} from '../../server/otp'
import {isIntlPhone} from '../../inventory'
export async function POST(req:Request){
 try{
  if(!validWrite(req))return noStore({},403)
  const user=await identity()
  if(!user)return noStore({},401)
  if(!await rate('otp:'+user,30))return noStore({},429)
  const body=await readJSON(req).catch(()=>null)
  if(!body||typeof body.phone!=='string'||!isIntlPhone(body.phone))return noStore({},400)
  if(body.op==='status')return noStore({configured:otpConfigured(),verified:await phoneVerified(user,body.phone)})
  if(body.op!=='send'&&body.op!=='check')return noStore({},400)
  if(body.op==='check'&&(typeof body.code!=='string'||!/^\d{4,10}$/.test(body.code)))return noStore({},400)
  const status=await processOtp(user,body.phone,body.op==='check'?body.code:undefined)
  return noStore({verified:status===200&&body.op==='check'},status)
 }catch{return noStore({},503)}
}
