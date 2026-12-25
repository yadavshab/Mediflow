import {seal,unseal,b64,un64,bytes,hmacSign,hmacVerify,type Sealed} from './crypto'
export {seal,unseal,b64,un64,bytes,privateId} from './crypto'
import {matchStep} from './totp'
import {env as workerEnv} from 'cloudflare:workers'
import {getChatGPTUser} from '../chatgpt-auth'
const env=workerEnv as typeof workerEnv & {MEDIFLOW_REQUIRE_USER?:string}
const enc=new TextEncoder(), dec=new TextDecoder()
let schemaReady:Promise<unknown>|null=null
export const db=()=>{if(!env.DB)throw Error('Storage unavailable');return env.DB}
async function ensureSchema(){const d=db();if(!schemaReady)schemaReady=d.prepare('CREATE TABLE IF NOT EXISTS demos(id TEXT PRIMARY KEY,version INTEGER NOT NULL,state TEXT NOT NULL)').bind().run().catch(e=>{schemaReady=null;throw e});await schemaReady}
export const noStore=(body:unknown,status=200,extra:Record<string,string>={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store, private','Pragma':'no-cache','Strict-Transport-Security':'max-age=31536000; includeSubDomains; preload','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow',...extra}})
export async function identity(){const user=(await getChatGPTUser())?.userId??null;if(user)return user;return env.MEDIFLOW_REQUIRE_USER==='true'?null:'local-demo'}
export async function patientOwner(req:Request):Promise<string|null>{
 const cookie=req.headers.get('cookie')?.match(/(?:^|;\s*)mf_patient=([A-Za-z0-9+/=_-]{16,48})\.([A-Za-z0-9+/=]{40,60})(?:;|$)/)
 const header=!cookie?req.headers.get('x-mediflow-patient')?.match(/^([A-Za-z0-9+/=_-]{16,48})\.([A-Za-z0-9+/=]{40,60})$/):null
 const match=cookie||header
 if(!match)return null
 const [,pid,sig]=match
 return (await hmacVerify('patient:'+pid,sig,'patient-cookie'))?pid:null
}
export async function issuePatientCookie(req:Request,pid=b64(bytes(18)).replace(/[+/=]/g,c=>c==='+'?'-':c==='/'?'_':'')){
 const sig=await hmacSign('patient:'+pid,'patient-cookie')
 const secure=new URL(req.url).protocol==='https:'?'; Secure':''
 return {pid,cookie:`mf_patient=${pid}.${sig}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax${secure}`}
}
export function validWrite(req:Request){return req.headers.get('x-mediflow')==='1' && (!req.headers.get('origin')||req.headers.get('origin')===new URL(req.url).origin)&&req.headers.get('sec-fetch-site')!=='cross-site'}
export async function readJSON(req:Request){if(Number(req.headers.get('content-length')||0)>80000)throw Error('Too large');const reader=req.body?.getReader();if(!reader)throw Error('Missing body');let size=0;const parts:Uint8Array[]=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>80000){await reader.cancel();throw Error('Too large')}parts.push(value)}const joined=new Uint8Array(size);let off=0;for(const p of parts){joined.set(p,off);off+=p.length}return JSON.parse(dec.decode(joined))}
export async function row<T>(id:string,seed:T){await ensureSchema();const d=db();await d.prepare('INSERT OR IGNORE INTO demos(id,version,state) VALUES(?,0,?)').bind(id,JSON.stringify(seed)).run();const r=await d.prepare('SELECT version,state FROM demos WHERE id=?').bind(id).first<{version:number,state:string}>();return {version:r!.version,value:JSON.parse(r!.state) as T}}
export async function write<T>(id:string,version:number,value:T){await ensureSchema();const r=await db().prepare('UPDATE demos SET state=?,version=version+1 WHERE id=? AND version=?').bind(JSON.stringify(id.startsWith('mf3-auth:')?await seal(value,id):value),id,version).run();return r.meta.changes===1}
export async function rate(id:string,limit:number,span=60000){await ensureSchema();const now=Date.now(),bucket=Math.floor(now/span);const r=await db().prepare("INSERT INTO demos(id,version,state) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET version=CASE WHEN state=excluded.state THEN version+1 ELSE 1 END,state=excluded.state RETURNING version").bind('rl3:'+id,String(bucket)).first<{version:number}>();return !!r&&r.version<=limit}
export const digest=async(s:string)=>b64(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))))
const PBKDF2_ITERS=100000
async function passwordHash(password:string,salt:string){const keyMaterial=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode('MediFlow:'+salt),iterations:PBKDF2_ITERS,hash:'SHA-256'},keyMaterial,256);return 'pbkdf2$'+b64(new Uint8Array(bits))}
async function verifyHash(password:string,salt:string,stored:string){if(stored.startsWith('pbkdf2$'))return eq(await passwordHash(password,salt),stored);return eq(await digest(salt+':'+password),stored)}
export function eq(a:string,b:string){let diff=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)diff|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return diff===0}
type Factor={secret:{iv:string;cipher:string};last:number;recovery:string}
export type Credential={factor?:Factor;pending?:Factor&{until:number};salt:string;hash:string;attempts:number;lockedUntil:number;windowUntil:number}
type Session={role:string;expires:number;hash:string}
type AuthState={credentials:Record<string,Credential>;sessions:Session[];audit:{at:number;action:string;role:string}[]}
export const authId=(id:string)=>'mf3-auth:'+id
export async function authRow(id:string){const key=authId(id);for(let attempt=0;attempt<5;attempt++){const r=await row<AuthState|Sealed>(key,await seal({credentials:{},sessions:[],audit:[]},key));if('cipher' in r.value)return {version:r.version,value:await unseal<AuthState>(r.value,key)};if(!r.value.credentials||!Array.isArray(r.value.sessions)||!Array.isArray(r.value.audit))throw Error('Invalid authentication storage');if(await write(key,r.version,r.value))return {version:r.version+1,value:r.value}}throw Error('Concurrent authentication upgrade')}
export const event=(s:AuthState,action:string,role:string)=>{s.audit.unshift({at:Date.now(),action,role});s.audit=s.audit.slice(0,150)}
export async function makeCredential(p:string):Promise<Credential>{const salt=b64(bytes(16));return {salt,hash:await passwordHash(p,salt),attempts:0,lockedUntil:0,windowUntil:0}}
export const accessKey=()=>b64(bytes(32))
export async function verifyCredential(p:string,c:Credential){return verifyHash(p,c.salt,c.hash)}
export const isRole=(r:unknown):r is string=>typeof r==='string'&&/^(admin|hospital:(?:[0-9]|[1-4][0-9]))$/.test(r)
export async function roleFor(id:string,req:Request){const token=req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9+/=]{40,220}(?:\.[A-Za-z0-9+/=]{40,60})?)$/)?.[1];if(!token)return null;const dot=token.indexOf('.');if(dot>0){const raw=token.slice(0,dot),sig=token.slice(dot+1);if(!await hmacVerify(id+':'+raw,sig,'session'))return null}else return null;const {value}=await authRow(id);const hash=await digest(token);return value.sessions.find(s=>s.expires>Date.now()&&eq(s.hash,hash))?.role??null}
export async function signIn(id:string,role:string,password:string,otp=''){
 const now=Date.now(),key=authId(id)
 // Reserve each attempt atomically before expensive verification, including concurrent attempts.
 let claimed:Credential|undefined
 for(let n=0;n<8;n++){const r=await authRow(id),c=r.value.credentials[role];if(!c)return noStore({error:'Access unavailable. Ask the administrator to configure this account.'},401)
 if(c.lockedUntil>now)return noStore({error:'Account locked for 15 minutes.',retryAfter:Math.ceil((c.lockedUntil-now)/1000)},429,{'Retry-After':String(Math.ceil((c.lockedUntil-now)/1000))})
 if(c.windowUntil<=now){c.attempts=0;c.windowUntil=now+900000}
 c.attempts++;if(c.attempts>=3)c.lockedUntil=now+900000
 event(r.value,'login attempt',role);if(await write(key,r.version,r.value)){claimed={...c};break}}
 if(!claimed)return noStore({error:'Try again shortly.'},409)
 const ok=await verifyHash(password,claimed.salt,claimed.hash)
 const factor=claimed.factor
 const recovery=!!factor&&ok&&otp.length>6&&eq(await digest(otp),factor.recovery)
 const step=ok&&factor&&!recovery?await matchStep(un64(await unseal<string>(factor.secret,key+':'+role)),otp,Date.now(),factor.last):-1
 for(let n=0;n<8;n++){const r=await authRow(id),c=r.value.credentials[role];if(!c||c.hash!==claimed.hash||c.factor?.secret.iv!==factor?.secret.iv)return noStore({error:'Credentials changed.'},401)
 if(!ok||factor&&!recovery&&step<=factor.last||factor&&!recovery&&step<=(c.factor?.last??-1)){event(r.value,c.lockedUntil>Date.now()?'login blocked':'login failed',role);if(await write(key,r.version,r.value))return noStore({error:c.lockedUntil>Date.now()?'Account locked for 15 minutes.':'Incorrect credentials.',remaining:Math.max(0,3-c.attempts)},c.lockedUntil>Date.now()?429:401);continue}
 if(recovery){delete c.factor;event(r.value,'2FA recovery used',role)}
 else if(c.factor)c.factor.last=step
 delete c.pending
 c.attempts=0;c.lockedUntil=0;c.windowUntil=0
 const rawToken=b64(bytes(32)),token=rawToken+'.'+await hmacSign(id+':'+rawToken,'session'),expires=Date.now()+3600000
 r.value.sessions=r.value.sessions.filter(s=>s.expires>Date.now()&&s.role!==role);r.value.sessions.push({hash:await digest(token),role,expires});event(r.value,'login granted',role)
 if(await write(key,r.version,r.value))return noStore({token,role,expires})
 }return noStore({error:'Try again shortly.'},409)
}
