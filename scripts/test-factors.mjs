import {build} from 'esbuild'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
const sql=new DatabaseSync(':memory:')
sql.exec('CREATE TABLE demos (id TEXT PRIMARY KEY,version INTEGER NOT NULL,state TEXT NOT NULL)')
globalThis.__MF_TEST_ENV={MEDIFLOW_PII_KEY:randomBytes(32).toString('base64'),DB:{prepare(statement){return {bind(...args){return {async run(){return {meta:sql.prepare(statement).run(...args)}},async first(){return sql.prepare(statement).get(...args)??null}}}}}}}
globalThis.__MF_TEST_ID=null
async function moduleFor(path){
 const {outputFiles}=await build({entryPoints:[path],bundle:true,write:false,format:'esm',platform:'node',plugins:[{name:'test-adapters',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'worker',namespace:'test'}));b.onResolve({filter:/chatgpt-auth$/},()=>({path:'identity',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},a=>({contents:a.path==='worker'?'export const env=globalThis.__MF_TEST_ENV':'export async function getChatGPTUser(){return globalThis.__MF_TEST_ID?{userId:globalThis.__MF_TEST_ID}:null}',loader:'js'}))}}]})
 return import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'))
}
const staff=await moduleFor('app/api/staff/route.ts'),portal=await moduleFor('app/api/portal/route.ts')
async function call(mod,body,token){const method=body?'POST':'GET',r=await mod[method](new Request('https://example.invalid/api',{method,headers:{...(body?{'x-mediflow':'1','Content-Type':'application/json',origin:'https://example.invalid'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})}));return {status:r.status,body:await r.json()}}
import {createHmac} from 'node:crypto'
globalThis.__MF_TEST_ID='unit-mfa'
const password=(await call(staff,{op:'setup'})).body.accessKey
const login=otp=>call(staff,{op:'login',role:'admin',password,otp})
const {token}=(await login()).body
const {secret,recovery}=(await call(staff,{op:'beginFactor',currentKey:password},token)).body
const bits=Array.from(secret,c=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('')
const raw=Buffer.from(bits.match(/.{8}/g).map(v=>parseInt(v,2)))
function code(n){
 const buf=Buffer.alloc(8);buf.writeBigUInt64BE(BigInt(n))
 const mac=createHmac('sha1',raw).update(buf).digest()
 return ((mac.readUInt32BE(mac[19]&15)&0x7fffffff)%1000000).toString().padStart(6,'0')
}
const step=Math.floor(Date.now()/30000)
assert.equal((await call(staff,{op:'confirmFactor',otp:code(step)},token)).status,200)
assert.equal((await login()).status,401)
assert.equal((await login(code(step))).status,401)
assert.equal((await login(code(step+1))).status,200)
assert.equal((await login(code(step+1))).status,401)
const r=await login(recovery)
assert.equal(r.status,200)
assert.equal((await call(staff,undefined,r.body.token)).body.factor,false)
console.log('PASS: authenticator setup, second factor enforcement, replay protection and recovery')
