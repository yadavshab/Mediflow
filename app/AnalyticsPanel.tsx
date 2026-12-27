'use client'
import {BarChart3,Clock,BedDouble,CheckCircle2} from 'lucide-react'
import {available,type Data} from './data'
import {categories} from './categories'
import type {T} from './CareTools'

export default function AnalyticsPanel({d,t,hi}:{d:Data;t:T;hi:boolean}){
 const total=d.passes.length
 const accepted=d.passes.filter(p=>p.status==='accept').length
 const completed=d.passes.filter(p=>p.status==='complete').length
 const escalated=d.passes.filter(p=>p.timedOut||p.escalatedTo).length
 const acceptTimes=d.passes.filter(p=>p.acceptedAt&&p.created).map(p=>(p.acceptedAt!-p.created!)/1000)
 const avgAcceptSec=acceptTimes.length?Math.round(acceptTimes.reduce((a,b)=>a+b,0)/acceptTimes.length):0

 const activeHospitals=d.h.filter(h=>h.name&&h.on)
 const totalIcu=activeHospitals.reduce((n,h)=>n+h.beds,0)
 const freeIcu=activeHospitals.reduce((n,h)=>n+available(d,h.i).beds,0)
 const totalGen=activeHospitals.reduce((n,h)=>n+h.general,0)
 const freeGen=activeHospitals.reduce((n,h)=>n+available(d,h.i).general,0)
 const totalBeds=totalIcu+totalGen
 const heldBeds=(totalIcu-freeIcu)+(totalGen-freeGen)
 const occupancyPct=totalBeds?Math.round((heldBeds/totalBeds)*100):0

 const catCounts=new Map<number,number>()
 for(const p of d.passes){if(p.category!==undefined)catCounts.set(p.category,(catCounts.get(p.category)||0)+1)}
 const topCats=Array.from(catCounts.entries()).sort((a,b)=>b[1]-a[1]).slice(0,4)
 const maxCat=topCats[0]?.[1]||1

 const slaRows=activeHospitals.map(h=>{
  const hp=d.passes.filter(p=>p.i===h.i)
  const ok=hp.filter(p=>p.status==='accept'||p.status==='complete').length
  const missed=hp.filter(p=>p.timedOut||p.escalatedTo).length
  const handled=ok+missed
  return {name:h.name,ok,missed,pct:handled?Math.round((ok/handled)*100):100,total:hp.length}
 }).filter(r=>r.total>0).slice(0,5)

 return <article className="ops">
  <div className="line"><h2><BarChart3 size={20}/> {t('Live operations analytics','लाइव संचालन विश्लेषण')}</h2><small>{activeHospitals.length} {t('active hospitals','सक्रिय अस्पताल')}</small></div>
  <div className="tiles">
   <article>{t('Total requests','कुल अनुरोध')}<strong>{total}</strong><small>{escalated} {t('auto-escalated','ऑटो-फ़ॉरवर्ड')}</small></article>
   <article><span className="line"><CheckCircle2 size={14}/>{t('Completion rate','पूर्णता दर')}</span><strong>{total?Math.round((completed/total)*100):0}%</strong><small>{completed} {t('completed','पूर्ण')} · {accepted} {t('active','सक्रिय')}</small></article>
   <article><span className="line"><Clock size={14}/>{t('Avg accept time','औसत स्वीकृति समय')}</span><strong>{avgAcceptSec?avgAcceptSec+'s':'—'}</strong></article>
   <article><span className="line"><BedDouble size={14}/>{t('Bed occupancy','बेड उपयोग')}</span><strong>{occupancyPct}%</strong><small>{heldBeds} / {totalBeds} {t('held','आरक्षित')}</small></article>
  </div>
  {slaRows.length>0&&<div className="analytics-bars">
   <h3>{t('Hospital SLA compliance','अस्पताल प्रतिक्रिया (SLA) प्रदर्शन')}</h3>
   {slaRows.map(r=><div key={r.name} className="bar-row">
    <div className="line"><span>{r.name}</span><small>{r.ok} {t('accepted','स्वीकृत')} · {r.missed} {t('escalated/missed','छूटे/फ़ॉरवर्ड')} ({r.pct}%)</small></div>
    <div className="bar-track"><div className="bar-fill" style={{width:r.pct+'%'}}/></div>
   </div>)}
  </div>}
  {topCats.length>0&&<div className="analytics-bars">
   <h3>{t('Top requested categories','शीर्ष अनुरोध श्रेणियाँ')}</h3>
   {topCats.map(([cat,count])=><div key={cat} className="bar-row">
    <div className="line"><span>{categories[cat]?.[hi?1:0]||t('Category','श्रेणी')}</span><small>{count}</small></div>
    <div className="bar-track"><div className="bar-fill" style={{width:Math.round((count/maxCat)*100)+'%'}}/></div>
   </div>)}
  </div>}
 </article>
}
