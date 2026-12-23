'use client'
import {useState,useEffect} from 'react'
import type {T} from './CareTools'
export default function Backup({token,t,refresh}:{token:string;t:T;refresh:()=>void}){
 const [msg,M]=useState(''),[at,A]=useState(0)
 async function run(op:string){try{const r=await fetch('/api/backup',{method:'POST',headers:{'Content-Type':'application/json','x-mediflow':'1',authorization:'Bearer '+token},body:JSON.stringify({op})}),x=await r.json() as {error?:string;at?:number};if(!r.ok)return M(x.error||'Unavailable');if(x.at)A(x.at);if(op==='restore')refresh();M(op==='check'?'':t('Done','पूर्ण'))}catch{M('Unavailable')}}
 useEffect(()=>{let alive=true;(async()=>{try{const r=await fetch('/api/backup',{method:'POST',headers:{'Content-Type':'application/json','x-mediflow':'1',authorization:'Bearer '+token},body:JSON.stringify({op:'check'})}),x=await r.json() as {error?:string;at?:number};if(!alive)return;if(!r.ok)return M(x.error||'Unavailable');if(x.at)A(x.at);M('')}catch{if(alive)M('Unavailable')}})();return()=>{alive=false}},[token])
 return <details className="ops"><summary>{t('Encrypted backup & recovery','एन्क्रिप्टेड बैकअप और रिकवरी')}</summary><p>{at?new Date(at).toLocaleString():t('No snapshot','बैकअप नहीं है')}</p>
 <button onClick={()=>{if(!at||confirm('Replace existing encrypted backup?'))run('save')}}>{t('Save snapshot','बैकअप बनाएँ')}</button>
 <button disabled={!at} onClick={()=>{if(confirm('Replace current records with saved facilities and closed requests? This may restore deleted data. Active cases are excluded and hospitals must be reverified.'))run('restore')}}>{t('Restore closed records & facilities','बंद अनुरोध और अस्पताल वापस लाएँ')}</button><p>{msg}</p></details>
}
