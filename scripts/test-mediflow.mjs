import {build} from 'esbuild'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
const sql=new DatabaseSync(':memory:')
sql.exec('CREATE TABLE demos (id TEXT PRIMARY KEY,version INTEGER NOT NULL,state TEXT NOT NULL)')
globalThis.__MF_TEST_ENV={MEDIFLOW_REQUIRE_USER:'true',MEDIFLOW_PII_KEY:randomBytes(32).toString('base64'),DB:{prepare(statement){return {bind(...args){return {async run(){return {meta:sql.prepare(statement).run(...args)}},async first(){return sql.prepare(statement).get(...args)??null}}}}}}}
globalThis.__MF_TEST_ID=null
async function moduleFor(path){
 const {outputFiles}=await build({entryPoints:[path],bundle:true,write:false,format:'esm',platform:'node',plugins:[{name:'test-adapters',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'worker',namespace:'test'}));b.onResolve({filter:/chatgpt-auth$/},()=>({path:'identity',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},a=>({contents:a.path==='worker'?'export const env=globalThis.__MF_TEST_ENV':'export async function getChatGPTUser(){return globalThis.__MF_TEST_ID?{userId:globalThis.__MF_TEST_ID}:null}',loader:'js'}))}}]})
 return import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'))
}
const security=await moduleFor('app/server/security.ts');
const staff=await moduleFor('app/api/staff/route.ts'),portal=await moduleFor('app/api/portal/route.ts')
let patientCookie=''
async function call(mod,body,token,cookieOverride){const method=body?'POST':'GET',ck=cookieOverride!==undefined?cookieOverride:(!token?patientCookie:''),r=await mod[method](new Request('https://example.invalid/api',{method,headers:{...(body?{'x-mediflow':'1','Content-Type':'application/json',origin:'https://example.invalid'}:{}),...(token?{authorization:'Bearer '+token}:{}),...(ck?{cookie:ck}:{})},...(body?{body:JSON.stringify(body)}:{})}));const sc=r.headers.get('set-cookie');if(sc&&!token&&cookieOverride===undefined)patientCookie=sc.split(';')[0];return {status:r.status,body:await r.json()}}
assert.equal((await call(portal)).status,401);assert.equal((await call(staff,{op:'setup'})).status,401)
globalThis.__MF_TEST_ID='unit-owner'
let r=await call(staff,{op:'setup'});assert.equal(r.status,200);const adminKey=r.body.accessKey;assert.equal(adminKey.length,44);assert.equal((await call(staff,{op:'setup'})).status,403)
for(let i=0;i<3;i++){r=await call(staff,{op:'login',role:'admin',password:'wrong'});assert.equal(r.status,i===2?429:401)}
assert.equal((await call(staff,{op:'login',role:'admin',password:adminKey})).status,429)
const auth=sql.prepare('SELECT state FROM demos WHERE id=?').get('mf3-auth:unit-owner');const a=await security.unseal(JSON.parse(auth.state),'mf3-auth:unit-owner');a.credentials.admin.lockedUntil=0;a.credentials.admin.windowUntil=0;sql.prepare('UPDATE demos SET state=? WHERE id=?').run(JSON.stringify(await security.seal(a,'mf3-auth:unit-owner')),'mf3-auth:unit-owner')
r=await call(staff,{op:'login',role:'admin',password:adminKey});assert.equal(r.status,200);const admin=r.body.token
const hospital={op:'update',i:0,name:'Example Facility',address:'Fictional address',beds:2,general:4,oxygen:2,vent:1,rate:0,bloodBank:true,on:true,spec:[0,1,2,3,4],extraBeds:{hdu:1},equipment:{},specialistCounts:{'0':2},notificationPhone:'+919000000001',notificationConsent:true}
assert.equal((await call(portal,hospital)).status,403);assert.equal((await call(portal,hospital,admin)).status,200)
r=await call(staff,{op:'configure',role:'hospital:0'},admin);assert.equal(r.status,200);const hospitalKey=r.body.accessKey
r=await call(staff,{op:'login',role:'hospital:0',password:hospitalKey});assert.equal(r.status,200);const reception=r.body.token
assert.equal((await call(portal,{...hospital,i:1},reception)).status,403)
assert.equal((await call(portal,{op:'alert'},reception)).status,403)
const booking={op:'book',i:0,name:'Synthetic Person',phone:'+910000000001',photoCaptured:true,blood:'—',allergy:'unknown',category:0,sub:0,severity:0,icu:false,general:false,bedType:'hdu',whatsappConsent:false,oxygen:true,vent:false,bank:false,ambulance:true,consent:true}
assert.equal((await call(portal,booking)).status,409)
const verify={op:'verify',i:0,reference:'test only',confirmed:true}
assert.equal((await call(portal,verify,reception)).status,409)
assert.equal((await call(portal,verify,admin)).status,200)
assert.equal((await call(portal,{...booking,phone:'invalid',whatsappConsent:true})).status,400)
r=await call(portal,booking);assert.equal(r.status,200);const p=r.body.passes[0];assert.equal(p.alias,'S••••');assert.equal(p.name,undefined);assert.equal(p.phone,undefined);assert.equal(p.phoneMasked,'••••0001');assert.equal(p.photoCaptured,true);assert.equal(p.qrId,undefined);assert.equal(p.hospitalNotice.state,'not_configured');assert.equal((await call(portal,booking)).status,409)
const stored=sql.prepare('SELECT state FROM demos WHERE id=?').get('mf3-data:unit-owner').state
assert(!stored.includes('Synthetic Person'));assert(!stored.includes('+910000000001'));assert(JSON.parse(stored).cipher);assert.equal(JSON.parse(stored).v,2);assert.equal(JSON.parse(auth.state).v,2);assert(!auth.state.includes('credentials'))
r=await call(portal,undefined,admin);assert.equal(r.body.passes[0].category,undefined);assert.equal(r.body.passes[0].name,undefined)
assert.equal((await call(portal,{op:'reveal',code:p.code},admin)).status,403)
assert.equal((await call(portal,undefined,undefined,'')).body.passes.length,0)
assert.equal((await call(portal,{op:'reveal',code:p.code},undefined,'')).status,403)
assert.equal((await call(portal,{op:'decision',i:0,code:p.code,status:'cancel'},undefined,'')).status,403)
assert.equal((await call(portal,{op:'delete',code:p.code})).status,400)
r=await call(portal,{op:'reveal',code:p.code},reception);assert.equal(r.body.name,'Synthetic Person');assert.equal(r.body.phone,'+910000000001')
await call(portal,{...hospital,rate:99999,generalRate:88888},reception)
assert.equal((await call(portal,undefined,reception)).body.h[0].rate,0)
assert.equal((await call(portal,{op:'decision',i:0,code:p.code,status:'accept'})).status,403)
r=await call(portal,{op:'decision',i:0,code:p.code,status:'accept'},reception);assert.equal(r.status,200);assert(r.body.passes[0].qrId);assert(r.body.passes[0].acceptedAt);assert.equal(r.body.passes[0].patientAcceptNotice.state,'not_opted_in')
const field=await moduleFor('app/api/field/route.ts'),backup=await moduleFor('app/api/backup/route.ts')
assert.equal((await call(backup,{op:'save'},reception)).status,403)
assert.equal((await call(backup,{op:'save'},admin)).status,200)
assert.equal((await call(backup,{op:'restore'},admin)).status,409)
const dispatch={op:'dispatch',code:p.code,kind:'driver'}
assert.equal((await call(portal,dispatch)).status,409)
const gps={kind:'driver',lat:1,lng:2,key:(await call(portal,dispatch,reception)).body.issuedKey}
assert.equal((await call(field,gps)).status,200)
assert.equal((await call(portal)).body.passes[0].gps.lat,1)
assert.equal((await call(portal)).body.passes[0].driver,undefined)
const rx={kind:'doctor',doctor:'Test',registration:'test',text:'Synthetic',key:(await call(portal,{...dispatch,kind:'doctor'},reception)).body.issuedKey}
assert.equal((await call(field,rx)).status,200)
assert.equal((await call(field,rx)).status,403)
assert.equal((await call(portal,undefined,admin)).body.passes[0].rx,undefined)
r=await call(portal,{op:'decision',i:0,code:p.code,status:'complete'},reception);assert.equal(r.status,200);assert(r.body.passes[0].completedAt);assert.equal(r.body.passes[0].patientCompleteNotice.state,'not_configured')
assert.equal((await call(field,gps)).status,403)
sql.prepare('DELETE FROM demos WHERE id=?').run('rl3:unit-owner:POST')
assert.equal((await call(portal,{...hospital,i:1,extraBeds:{picu:15}},admin)).status,400)
assert.equal((await call(portal,{...hospital,i:1,spec:[6]},admin)).status,400)
assert.equal((await call(portal,{...booking,bedType:'picu'})).status,400)
assert.equal((await call(portal,{...hospital,i:1,name:'Second test'},admin)).status,200)
assert.equal((await call(portal,{...verify,i:1},admin)).status,200)
const first=(await call(portal,booking)).body.passes[0]
assert.equal((await call(portal,{op:'decision',i:0,code:first.code,status:'accept'},reception)).status,200)
const transfer=await call(portal,{op:'transfer',i:1,code:first.code,consent:true})
assert.equal(transfer.status,200)
assert.equal(transfer.body.passes[1].status,'accept')
const next=transfer.body.passes[0]
assert.equal((await call(portal,{op:'decision',i:1,code:next.code,status:'accept'},reception)).status,403)
const done=await call(portal,{op:'decision',i:1,code:next.code,status:'accept'},admin)
assert.equal(done.body.passes[1].status,'complete')
assert.equal((await call(staff,{op:'logout'},reception)).status,200)
assert.equal((await call(portal,undefined,reception)).status,401)
r=await call(staff,{op:'rotateSelf',currentKey:adminKey},admin);assert.equal(r.status,200);assert.notEqual(r.body.accessKey,adminKey);assert.equal((await call(portal,undefined,admin)).status,401);const newKey=r.body.accessKey;r=await call(staff,{op:'login',role:'admin',password:newKey});assert.equal(r.status,200);const newAdmin=r.body.token;const auth2=sql.prepare('SELECT state FROM demos WHERE id=?').get('mf3-auth:unit-owner');const a2=await security.unseal(JSON.parse(auth2.state),'mf3-auth:unit-owner');for(const s of a2.sessions)s.expires=Date.now()-1;sql.prepare('UPDATE demos SET state=? WHERE id=?').run(JSON.stringify(await security.seal(a2,'mf3-auth:unit-owner')),'mf3-auth:unit-owner');assert.equal((await call(portal,undefined,newAdmin)).status,401);
globalThis.__MF_TEST_ID='different-account'
assert.equal((await call(portal,undefined,admin)).status,401)
assert.equal((await call(portal)).body.passes.length,0)
console.log('PASS: authentication, 3-attempt lockout, role and hospital scope, encryption, masking, reveal audit, booking lifecycle, logout and identity isolation')

const nearby=await moduleFor('app/api/nearby/route.ts')
globalThis.__MF_TEST_ID=null;assert.equal((await call(nearby,{lat:28.6,lng:77.2,consent:false})).status,400)
globalThis.__MF_TEST_ID='test-directory'
assert.equal((await call(nearby,{lat:28.6,lng:77.2,consent:false})).status,400)
const originalFetch=globalThis.fetch
globalThis.fetch=async (url,opts)=>{assert(String(url).startsWith('https://overpass-api.de/api/interpreter?'));assert(new URL(url).searchParams.get('data').includes('28.6'));return Response.json({elements:[{type:'node',id:1,lat:28.601,lon:77.201,tags:{name:'Synthetic Directory Facility'}},{type:'node',id:2,lat:28.602,lon:77.202,tags:{}}]})}
r=await call(nearby,{lat:28.6001,lng:77.2001,consent:true});assert.equal(r.status,200);assert.equal(r.body.source,'OpenStreetMap');assert.equal(r.body.places.length,1);assert.equal(r.body.places[0].name,'Synthetic Directory Facility');assert.equal(r.body.places[0].price,undefined)
globalThis.__MF_TEST_ID=null;assert.equal((await call(nearby,{lat:28.6,lng:77.2,consent:true})).status,200)
let hits=[]
globalThis.__MF_TEST_ID='expand-test'
globalThis.fetch=async (url,opts)=>{hits.push(String(url));const body=String(new URL(url).search);if(body.includes('around%3A5000'))return Response.json({elements:[]});assert(body.includes('around%3A25000'));return Response.json({elements:[{type:'node',id:3,lat:28.65,lon:77.22,tags:{name:'Synthetic Expanded Facility'}}]})}
r=await call(nearby,{lat:28.6,lng:77.2,consent:true});assert.equal(r.status,200);assert.equal(r.body.radius,25000);assert.equal(r.body.places.length,1);assert.equal(hits.length,2)
globalThis.__MF_TEST_ID='failover-test';globalThis.fetch=async (url,opts)=>String(url).includes('overpass-api.de')?new Response(null,{status:503}):Response.json({elements:[{type:'node',id:3,lat:28.65,lon:77.22,tags:{name:'Synthetic Alternate Facility'}}]})
r=await call(nearby,{lat:28.6,lng:77.2,consent:true});assert.equal(r.status,200);assert.equal(r.body.places[0].name,'Synthetic Alternate Facility')
globalThis.__MF_TEST_ID='directory-outage-delhi';globalThis.fetch=async()=>new Response(null,{status:503})
r=await call(nearby,{lat:28.6,lng:77.2,consent:true});assert.equal(r.status,200);assert.equal(r.body.source,'Delhi government directory');assert(r.body.places.length>0);assert.equal(r.body.places[0].lat,null);assert.equal(r.body.places[0].price,undefined)
globalThis.__MF_TEST_ID='directory-outage-outside';r=await call(nearby,{lat:19.07,lng:72.87,consent:true});assert.equal(r.status,503)
globalThis.__MF_TEST_ID='area-test';globalThis.fetch=async (url,opts)=>String(url).includes('nominatim')?Response.json([{type:'suburb',display_name:'Synthetic locality',lat:'28.6',lon:'77.2'}]):Response.json({elements:[{type:'node',id:3,lat:28.65,lon:77.22,tags:{name:'Synthetic Area Facility'}}]})
r=await call(nearby,{area:'Synthetic locality',consent:true});assert.equal(r.status,200);assert.equal(r.body.areaLabel,'Synthetic locality');assert.equal(r.body.places[0].name,'Synthetic Area Facility')
globalThis.fetch=originalFetch
console.log('PASS: public unauthenticated discovery, radius expansion, provider failover and area search')
const key='crypto-self-test',record={name:'Sensitive test'}
const e=await security.seal(record,key),e2=await security.seal(record,key)
assert.equal(e.v,2);assert.notEqual(e.salt,e2.salt);assert.notEqual(e.iv,e2.iv);assert.deepEqual(await security.unseal(e,key),record)
await assert.rejects(()=>security.unseal(e,'another-account'))
const damaged=Buffer.from(e.cipher,'base64');damaged[0]^=1
await assert.rejects(()=>security.unseal({...e,cipher:damaged.toString('base64')},key))
const iv=randomBytes(12),root=await crypto.subtle.importKey('raw',Buffer.from(globalThis.__MF_TEST_ENV.MEDIFLOW_PII_KEY,'base64'),'AES-GCM',false,['encrypt'])
const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(key)},root,new TextEncoder().encode(JSON.stringify(record)))
assert.deepEqual(await security.unseal({iv:iv.toString('base64'),cipher:Buffer.from(ct).toString('base64')},key),record)
const oldAuth={credentials:{},sessions:[],audit:[]};sql.prepare('INSERT INTO demos(id,version,state) VALUES(?,0,?)').run('mf3-auth:legacy-auth',JSON.stringify(oldAuth))
assert.deepEqual((await security.authRow('legacy-auth')).value,oldAuth)
assert.equal(JSON.parse(sql.prepare('SELECT state FROM demos WHERE id=?').get('mf3-auth:legacy-auth').state).v,2)
console.log('PASS: per-record key derivation, nonce and salt uniqueness, tamper rejection, context isolation, legacy read and authentication migration')
console.log('PASS: consent-gated public directory parsing, approximate GPS, no fabricated rates, phone masking and encrypted storage')

const triage=await moduleFor('app/triage.ts')
const dataMod=await moduleFor('app/data.ts')
const heartGuess=triage.inferDiseaseTriage('Severe heart attack need ICU oxygen')
assert.equal(heartGuess.cat,0);assert.equal(heartGuess.sub,1);assert.equal(heartGuess.bed,'icu');assert.equal(heartGuess.oxygen,true)
const kidneyGuess=triage.inferDiseaseTriage('Acute kidney failure dialysis needed')
assert.equal(kidneyGuess.cat,14);assert.equal(kidneyGuess.sub,2)
const sampleData=dataMod.initial()
const cardiacRanked=triage.rankHospitalsForCase(sampleData,{cat:0,sub:1,sev:3,bed:'icu',oxygen:true})
assert.equal(cardiacRanked.length,8)
assert(cardiacRanked[0].score>=cardiacRanked[cardiacRanked.length-1].score)
assert(cardiacRanked.findIndex(x=>x.hospital.i===2)>cardiacRanked.findIndex(x=>x.hospital.i===0))
const renalRanked=triage.rankHospitalsForCase(sampleData,{cat:14,sub:2,sev:3,bed:'icu'})
assert(renalRanked[0].hospital.spec.includes(16)||renalRanked[0].hospital.spec.includes(17))

globalThis.__MF_TEST_ID='escalate-owner'
patientCookie=''
const eSetup=(await call(staff,{op:'setup'})).body.accessKey
const eAdmin=(await call(staff,{op:'login',role:'admin',password:eSetup})).body.token
const eBook=await call(portal,{op:'book',i:0,name:'Escalation Test',blood:'O+',allergy:'none',category:0,sub:1,severity:3,icu:true,general:false,oxygen:true,vent:false,bank:false,ambulance:false,autoSwitch:true,slaMs:120000,consent:true})
assert.equal(eBook.status,200)
const p0=eBook.body.passes[0]
assert.equal(p0.autoSwitch,true);assert.equal(p0.slaMs,120000);assert(p0.respondBy>p0.created)
assert.equal((await call(portal,{op:'escalate',code:p0.code,auto:true})).status,409)
assert.equal((await call(portal,{op:'escalate',code:p0.code,auto:false},eAdmin)).status,409)
assert.equal((await call(portal,{op:'escalate',code:p0.code,auto:false},undefined,'')).status,409)
assert.equal((await call(portal,{op:'autoswitch',code:p0.code,enabled:false})).status,200)
const manEsc=await call(portal,{op:'escalate',code:p0.code,auto:false})
assert.equal(manEsc.status,200)
const p1=manEsc.body.passes[0]
assert.notEqual(p1.i,0);assert.equal(p1.escalatedFrom,p0.code);assert.equal(p1.status,'pending');assert.equal(p1.triedHospitals.length,2)
assert.equal(manEsc.body.passes[1].status,'cancel');assert.equal(manEsc.body.passes[1].timedOut,true);assert.equal(manEsc.body.passes[1].escalatedTo,p1.code)
const dRow=sql.prepare('SELECT state FROM demos WHERE id=?').get('mf3-data:escalate-owner')
const dDec=await security.unseal(JSON.parse(dRow.state),'mf3-data:escalate-owner')
dDec.passes[0].respondBy=Date.now()-1000
sql.prepare('UPDATE demos SET state=? WHERE id=?').run(JSON.stringify(await security.seal(dDec,'mf3-data:escalate-owner')),'mf3-data:escalate-owner')
const autoEsc=await call(portal,{op:'escalate',code:p1.code,auto:true})
assert.equal(autoEsc.status,200)
const p2=autoEsc.body.passes[0]
assert.equal(p2.escalatedFrom,p1.code);assert.equal(p2.triedHospitals.length,3);assert(!p2.triedHospitals.slice(0,2).includes(p2.i))
const referRes=await call(portal,{op:'decision',i:p2.i,code:p2.code,status:'refer'},eAdmin)
assert.equal(referRes.status,200)
const p3=referRes.body.passes[0]
assert.equal(p3.escalatedFrom,p2.code);assert.equal(p3.triedHospitals.length,4);assert.equal(referRes.body.passes[1].escalatedTo,p3.code)
assert.equal((await call(portal,{op:'autoswitch',code:p3.code,enabled:true})).status,200)
const dRow2=sql.prepare('SELECT state FROM demos WHERE id=?').get('mf3-data:escalate-owner')
const dDec2=await security.unseal(JSON.parse(dRow2.state),'mf3-data:escalate-owner')
dDec2.passes[0].respondBy=Date.now()-1000
sql.prepare('UPDATE demos SET state=? WHERE id=?').run(JSON.stringify(await security.seal(dDec2,'mf3-data:escalate-owner')),'mf3-data:escalate-owner')
const swept=await call(portal,undefined,eAdmin)
assert.equal(swept.status,200)
assert.equal(swept.body.passes[0].escalatedFrom,p3.code)
console.log('PASS: AI disease triage ranking, manual/timeout auto-escalation, refer-next, background GET sweep, and tried-hospital deduplication')

const sbar=triage.generateSbarSummary({category:0,sub:1,severity:3,blood:'O+',allergy:'none',icu:true,general:false,oxygen:true,vent:false,bank:false,ambulance:true,sbarNote:'Left arm pain + sweating'},false)
assert(sbar.S.includes('Heart Attack')&&sbar.B.includes('Left arm pain')&&sbar.R.includes('ICU'))
assert(triage.firstAidForCategory(15,false).some(tip=>tip.includes('below heart')))
const penalData=dataMod.initial()
const baseScore=triage.rankHospitalsForCase(penalData,{cat:0,sub:1,sev:3,bed:'icu'}).find(x=>x.hospital.i===4).score
penalData.passes.push({code:'MF-MISS',i:4,until:Date.now()-1000,status:'cancel',timedOut:true,escalatedTo:'MF-NEXT',created:Date.now()-5000,alias:'A••••',blood:'—',allergy:'unknown',icu:true,vent:false})
const penalizedScore=triage.rankHospitalsForCase(penalData,{cat:0,sub:1,sev:3,bed:'icu'}).find(x=>x.hospital.i===4).score
assert(penalizedScore<baseScore)

const erApi=await moduleFor('app/api/er/route.ts')
globalThis.__MF_TEST_ID='parallel-er-owner'
patientCookie=''
const prSetup=(await call(staff,{op:'setup'})).body.accessKey
const prAdmin=(await call(staff,{op:'login',role:'admin',password:prSetup})).body.token
const raceBook=await call(portal,{op:'book',i:0,name:'Race Patient',blood:'A+',allergy:'none',category:0,sub:1,severity:3,icu:true,general:false,oxygen:true,vent:false,bank:false,ambulance:true,parallel:true,preferAffordable:true,sbarNote:'Chest pain + sweating',consent:true})
assert.equal(raceBook.status,200)
const racePasses=raceBook.body.passes
assert.equal(racePasses.length,5)
assert(racePasses.every(x=>x.parallelGroup===racePasses[0].parallelGroup&&x.status==='pending'))
assert.equal((await call(erApi,{op:'mint',code:racePasses[1].code})).status,403)
const minted=await call(erApi,{op:'mint',code:racePasses[1].code},prAdmin)
assert.equal(minted.status,200)
const u=new URL('https://example.invalid'+minted.body.path)
const qCode=u.searchParams.get('code'),qI=Number(u.searchParams.get('i')),qExp=Number(u.searchParams.get('exp')),qSig=u.searchParams.get('sig')
const cardRes=await erApi.GET(new Request('https://example.invalid/api/er?'+u.searchParams.toString()))
assert.equal(cardRes.status,200)
const cardJson=await cardRes.json()
assert.equal(cardJson.code,qCode);assert(cardJson.sbar.B.includes('Chest pain'))
const badCard=await erApi.GET(new Request(`https://example.invalid/api/er?code=${qCode}&i=${qI}&exp=${qExp}&sig=${qSig.slice(0,-2)}AA`))
assert.equal(badCard.status,403)
const singleRefer=await call(portal,{op:'decision',i:racePasses[0].i,code:racePasses[0].code,status:'refer'},prAdmin)
assert.equal(singleRefer.status,200)
assert.equal(singleRefer.body.passes.filter(x=>x.parallelGroup===racePasses[0].parallelGroup&&x.status==='pending').length,5)
const erAccept=await call(erApi,{op:'decide',code:qCode,i:qI,exp:qExp,sig:qSig,action:'accept'})
assert.equal(erAccept.status,200);assert.equal(erAccept.body.status,'accept')
const afterRace=await call(portal,undefined,prAdmin)
const winner=afterRace.body.passes.find(x=>x.code===qCode)
const referredOut=afterRace.body.passes.find(x=>x.code===racePasses[0].code)
const losers=afterRace.body.passes.filter(x=>x.code!==qCode&&x.code!==racePasses[0].code)
assert.equal(winner.status,'accept')
assert.equal(referredOut.status,'cancel');assert(referredOut.escalatedTo)
assert.equal(losers.length,4)
assert(losers.every(x=>x.status==='cancel'&&x.supersededBy===qCode))
console.log('PASS: self-healing penalty, SBAR/first-aid, 60s parallel race cancellation, and signed ER magic link')
