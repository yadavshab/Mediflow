import {env as workerEnv} from 'cloudflare:workers'
const env=workerEnv as typeof workerEnv & {MEDIFLOW_TWILIO_SID?:string;MEDIFLOW_TWILIO_VERIFY_SID?:string;MEDIFLOW_TWILIO_TOKEN?:string}
import {row,write,seal,unseal,rate} from './security'
import {isIntlPhone} from '../inventory'

type Proof={phone:string;sid:string;until:number;verified:boolean}
export function otpConfigured(){
 return /^AC[0-9a-f]{32}$/i.test(env.MEDIFLOW_TWILIO_SID||'') &&
 /^VA[0-9a-f]{32}$/i.test(env.MEDIFLOW_TWILIO_VERIFY_SID||'') &&
 !!env.MEDIFLOW_TWILIO_TOKEN
}
async function getProof(user:string){
 const id='mf-otp:'+user
 const r=await row(id,await seal(null,id))
 return {id,version:r.version,proof:await unseal<Proof|null>(r.value,id)}
}
export async function phoneVerified(user:string,phone?:string){
 if(!phone||!isIntlPhone(phone)||!otpConfigured())return false
 const {proof}=await getProof(user)
 return !!proof?.verified && proof.phone===phone && proof.until>Date.now()
}
export async function processOtp(user:string,phone:string,code?:string){
 if(!otpConfigured())return 503
 const checking=code!==undefined
 if(!await rate('otp-'+(checking?'check':'send')+':'+user,3,600000))return 429
 const {id,version,proof}=await getProof(user)
 if(checking&&(!proof||proof.verified||proof.until<=Date.now()||proof.phone!==phone))return 409
 if(!checking&&!await rate('otp-cooldown:'+user,1,60000))return 429
 const body=new URLSearchParams()
 if(checking){body.set('VerificationSid',proof!.sid);body.set('Code',code)}
 else{body.set('To',phone);body.set('Channel','sms')}
 const path=checking?'VerificationCheck':'Verifications'
 const r=await fetch('https://verify.twilio.com/v2/Services/'+env.MEDIFLOW_TWILIO_VERIFY_SID+'/'+path,{
 method:'POST',body,redirect:'error',signal:AbortSignal.timeout(8000),
 headers:{Authorization:'Basic '+btoa(env.MEDIFLOW_TWILIO_SID+':'+env.MEDIFLOW_TWILIO_TOKEN),'Content-Type':'application/x-www-form-urlencoded'}
 })
 if(!r.ok)return r.status===429?429:checking&&r.status===404?409:502
 const data=await r.json() as {sid:string;status:string;to:string}
 if(!/^VE[0-9a-f]{32}$/i.test(data.sid)||data.to!==phone)return 502
 if(checking&&(data.status!=='approved'||data.sid!==proof!.sid))return 422
 if(!checking&&data.status!=='pending')return 502
 const next:Proof={phone,sid:data.sid,verified:checking,until:Date.now()+600000}
 return await write(id,version,await seal(next,id))?200:409
}
