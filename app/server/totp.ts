// RFC 6238. 160-bit secret, six digits and 30-second periods.
export function base32(data:Uint8Array){
 let acc=0,bits=0,text=''
 for(const n of data){acc=(acc<<8)|n;bits+=8;while(bits>=5){bits-=5;text+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[(acc>>>bits)&31]}}
 return text
}
export async function matchStep(secret:Uint8Array,code:string,now:number,last=-1){
 if(!/^\d{6}$/.test(code))return -1
 const key=await crypto.subtle.importKey('raw',new Uint8Array(secret),{name:'HMAC',hash:'SHA-1'},false,['sign'])
 const step=Math.floor(now/30000)
 let found=-1
 for(const n of [step-1,step,step+1]){
  const input=new DataView(new ArrayBuffer(8));input.setBigUint64(0,BigInt(n))
  const mac=new Uint8Array(await crypto.subtle.sign('HMAC',key,input.buffer))
  const value=(new DataView(mac.buffer).getUint32(mac[19]&15)&0x7fffffff)%1000000
  if(n>last&&value===Number(code))found=n
 }
 return found
}
