import {env} from 'cloudflare:workers'
const enc=new TextEncoder(),dec=new TextDecoder()
export const bytes=(n:number)=>crypto.getRandomValues(new Uint8Array(n))
export const b64=(a:Uint8Array)=>{let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s)}
export const un64=(s:string)=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
export type Sealed={iv:string;cipher:string;v?:2;salt?:string}
const DEV_PII_KEY='bWVkaWZsb3ctZGV2LW9ubHktMzItYnl0ZS1rZXktMDE='
function root(){
 const secret=env.MEDIFLOW_PII_KEY||(import.meta.env?.PROD?'':DEV_PII_KEY);
 if(!secret)throw Error('MEDIFLOW_PII_KEY must be configured in production');
 const raw=un64(secret);if(raw.length!==32)throw Error('Invalid 256-bit encryption configuration');return raw
}
async function hmacKey(purpose:string){const m=await crypto.subtle.importKey('raw',root(),'HKDF',false,['deriveKey']);return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('MediFlow HMAC v1:'+purpose),info:enc.encode(purpose)},m,{name:'HMAC',hash:'SHA-256',length:256},false,['sign','verify'])}
export async function hmacSign(value:string,purpose='session'){return b64(new Uint8Array(await crypto.subtle.sign('HMAC',await hmacKey(purpose),enc.encode(value))))}
export async function hmacVerify(value:string,sig:string,purpose='session'){try{return await crypto.subtle.verify('HMAC',await hmacKey(purpose),un64(sig),enc.encode(value))}catch{return false}}
async function key(id:string,salt:Uint8Array<ArrayBuffer>){const master=await crypto.subtle.importKey('raw',root(),'HKDF',false,['deriveKey']);return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt,info:enc.encode('MediFlow record v2:'+id)},master,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
export async function seal(value:unknown,id:string):Promise<Sealed>{const iv=bytes(12),salt=bytes(32),ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('MediFlow:v2:'+id),tagLength:128},await key(id,salt),enc.encode(JSON.stringify(value)));return {v:2,salt:b64(salt),iv:b64(iv),cipher:b64(new Uint8Array(ct))}}
export async function unseal<T>(value:Sealed,id:string):Promise<T>{
 if(!value||typeof value.iv!=='string'||typeof value.cipher!=='string')throw Error('Malformed envelope');const iv=un64(value.iv);if(iv.length!==12)throw Error('Invalid nonce');const ciphertext=un64(value.cipher);if(ciphertext.length<16)throw Error('Invalid ciphertext');
 let k:CryptoKey,aad:Uint8Array<ArrayBuffer>;
 if(value.v===2){if(typeof value.salt!=='string')throw Error('Missing salt');const salt=un64(value.salt);if(salt.length!==32)throw Error('Invalid salt');k=await key(id,salt);aad=enc.encode('MediFlow:v2:'+id)}
 else if(value.v===undefined&&value.salt===undefined){k=await crypto.subtle.importKey('raw',root(),'AES-GCM',false,['decrypt']);aad=enc.encode(id)}
 else throw Error('Unsupported envelope');
 return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},k,ciphertext))) as T
}
// A domain-separated keyed pseudonym keeps raw guest network identifiers out of rate-limit storage.
export async function privateId(value:string){const m=await crypto.subtle.importKey('raw',root(),'HKDF',false,['deriveKey']);const k=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('MediFlow directory rate v1'),info:enc.encode('pseudonym')},m,{name:'HMAC',hash:'SHA-256',length:256},false,['sign']);return b64(new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode(value))))}
