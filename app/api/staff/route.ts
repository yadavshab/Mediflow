import {env as workerEnv} from 'cloudflare:workers'
import {base32,matchStep} from '../../server/totp'
import {seal,unseal,b64,bytes,un64,digest,eq} from '../../server/security'
const env=workerEnv as typeof workerEnv & {MEDIFLOW_ADMIN_SETUP_KEY?:string}
import {identity,noStore,validWrite,readJSON,authRow,authId,write,makeCredential,accessKey,isRole,roleFor,event,signIn,rate,verifyCredential} from '../../server/security'
export async function GET(req:Request){const id=await identity();if(!id)return noStore({},401);if(!await rate(id+':staff-get',60))return noStore({},429);const r=await authRow(id),role=await roleFor(id,req);return noStore({factor:role?!!r.value.credentials[role]?.factor:undefined,alerts:role?r.value.audit.filter(a=>(role==='admin'||a.role===role)&&a.at>Date.now()-86400000&&/failed|denied|blocked|recovery/.test(a.action)).slice(0,8):undefined,setupRequired:!r.value.credentials.admin,setupKeyRequired:!!env.MEDIFLOW_ADMIN_SETUP_KEY,role,configured:role==='admin'?Object.keys(r.value.credentials):undefined,audit:role==='admin'?r.value.audit:undefined})}
export async function POST(req:Request){const id=await identity();if(!id)return noStore({},401);if(!validWrite(req))return noStore({},403);if(!await rate(id+':staff-post',20))return noStore({error:'Too many requests. Try again in a minute.'},429)
 let b:Record<string,unknown>;try{b=await readJSON(req) as Record<string,unknown>}catch{return noStore({},400)}
 if(!b||typeof b!=='object')return noStore({},400);if(b.op==='login'){if(!isRole(b.role)||typeof b.password!=='string'||b.password.length>128)return noStore({},400);return signIn(id,b.role,b.password,typeof b.otp==='string'&&b.otp.length<=64?b.otp:'')}
 const r=await authRow(id),role=await roleFor(id,req);let generated:string|undefined
 if(b.op==='setup'){if(r.value.credentials.admin)return noStore({error:'Setup unavailable.'},403);if(env.MEDIFLOW_ADMIN_SETUP_KEY&&(typeof b.setupKey!=='string'||!eq(b.setupKey,env.MEDIFLOW_ADMIN_SETUP_KEY)))return noStore({error:'Setup authorization required.'},403);generated=accessKey();r.value.credentials.admin=await makeCredential(generated);event(r.value,'admin configured','admin')}
 else if(b.op==='configure'){if(role!=='admin'||!isRole(b.role)||b.role==='admin')return noStore({error:'Admin authorization required.'},403);generated=accessKey();r.value.credentials[b.role]={...await makeCredential(generated),factor:r.value.credentials[b.role]?.factor};r.value.sessions=r.value.sessions.filter(s=>s.role!==b.role);event(r.value,'credential rotated',b.role)}
 else if(b.op==='confirmFactor'){
 if(!role)return noStore({},403)
 const c=r.value.credentials[role], pending=c?.pending
 if(!pending||c.factor||pending.until<Date.now()||typeof b.otp!=='string')return noStore({error:'Restart authenticator setup.'},400)
 if(!await rate(id+':totp:'+role,3,300000))return noStore({error:'Retry setup in five minutes.'},429)
 const step=await matchStep(un64(await unseal<string>(pending.secret,authId(id)+':'+role)),b.otp,Date.now())
 if(step<0){event(r.value,'2FA setup failed',role);await write(authId(id),r.version,r.value);return noStore({error:'Invalid authenticator code.'},400)}
 c.factor={secret:pending.secret,recovery:pending.recovery,last:step};delete c.pending
 event(r.value,'2FA enabled',role)
 }
 else if(b.op==='rotateSelf'||b.op==='beginFactor'){
 if(!role||typeof b.currentKey!=='string'||b.currentKey.length>128)return noStore({error:'Current access key required.'},403)
 const c=r.value.credentials[role];if(!c)return noStore({},403)
 const now=Date.now()
 if(c.lockedUntil>now)return noStore({error:'Account locked for 15 minutes.'},429)
 if(c.windowUntil<=now){c.attempts=0;c.windowUntil=now+900000}
 c.attempts++;if(c.attempts>=3)c.lockedUntil=now+900000
 if(!await verifyCredential(b.currentKey,c)){event(r.value,'credential change denied',role);if(c.attempts>=3)r.value.sessions=r.value.sessions.filter(s=>s.role!==role);return await write(authId(id),r.version,r.value)?noStore({error:c.attempts>=3?'Account locked for 15 minutes.':'Incorrect current key.',remaining:Math.max(0,3-c.attempts)},c.attempts>=3?429:401):noStore({error:'Concurrent change. Retry.'},409)}
 if(b.op==='beginFactor'){
 if(c.factor)return noStore({error:'Already enrolled.'},409)
 const secret=bytes(20),recovery=base32(bytes(20))
 c.pending={secret:await seal(b64(secret),authId(id)+':'+role),last:-1,until:now+300000,recovery:await digest(recovery)}
 c.attempts=0;c.windowUntil=0;c.lockedUntil=0
 event(r.value,'2FA setup started',role)
 return await write(authId(id),r.version,r.value)?noStore({secret:base32(secret),recovery}):noStore({error:'Retry setup.'},409)
 }
 generated=accessKey();r.value.credentials[role]={...await makeCredential(generated),factor:c.factor};r.value.sessions=r.value.sessions.filter(s=>s.role!==role);event(r.value,'own credential rotated',role)
 }
 else if(b.op==='logout'){if(!role)return noStore({},401);r.value.sessions=r.value.sessions.filter(s=>s.role!==role);event(r.value,'logout',role)}
 else return noStore({},400)
 return await write(authId(id),r.version,r.value)?noStore({ok:true,accessKey:generated}):noStore({error:'Concurrent change. Retry.'},409)
}
