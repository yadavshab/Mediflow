'use client'
import {useState,useEffect} from 'react'
import {activeBedKeys,activeSpecialityIds} from './inventory'
import {types,hiTypes,available,type Data} from './data'
import type {T} from './CareTools'
export default function FacilityOps({d,i,admin,mut,t,hi}:{d:Data;i:number;admin:boolean;mut:(a:Record<string,unknown>)=>Promise<unknown>;t:T;hi:boolean}){
 const [now,N]=useState(()=>Date.now())
 useEffect(()=>{const tmr=setInterval(()=>N(Date.now()),30000);return()=>clearInterval(tmr)},[])
 const h=d.h[i],list=d.passes.filter(p=>p.i===i),active=list.filter(p=>p.status==='accept'),free=available(d,i)
 if(!h.name)return null
 const total=h.beds+h.general+activeBedKeys.reduce((n,k)=>n+(h.extraBeds[k]||0),0),held=total-free.beds-free.general-activeBedKeys.reduce((n,k)=>n+(free.extraBeds[k]||0),0)
 return <article className="ops" key={i}><div className="line"><h3>{h.name}</h3><span className="tag">{h.verification?t('Admin reviewed','एडमिन द्वारा जाँचा'):t('Verification required','सत्यापन ज़रूरी')}</span></div>
 {admin&&!h.verification&&<form onSubmit={e=>{e.preventDefault();mut({op:'verify',i,reference:new FormData(e.currentTarget).get('ref'),confirmed:true})}}>
 <input name="ref" minLength={3} maxLength={80} required placeholder={t('Hospital registration reference','अस्पताल पंजीकरण संदर्भ')}/>
 <label><input required type="checkbox"/>{t('I checked the facility registration and contact independently.','मैंने पंजीकरण और संपर्क की जाँच की है।')}</label><button className="primary">{t('Approve hospital','अस्पताल मंजूर करें')}</button></form>}
 <div className="tiles">{[t('Requests','अनुरोध'),t('Accepted','स्वीकृत'),t('Completed','पूर्ण'),t('Beds held in MediFlow','आरक्षित बेड')].map((x,k)=><article key={x}>{x}<strong>{[list.length,active.length,list.filter(p=>p.status==='complete').length,held+' / '+total][k]}</strong></article>)}</div>
 <details><summary>{t('Doctor duty roster','डॉक्टर ड्यूटी सूची')} · {h.shifts.filter(s=>s.start<=now&&s.end>now).length} {t('on duty','ड्यूटी पर')}</summary>
 <form onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,f=new FormData(form);if(await mut({op:'shift',i,doctor:f.get('doctor'),specialty:Number(f.get('spec')),start:Date.parse(String(f.get('start'))),end:Date.parse(String(f.get('end')))}))form.reset()}}>
 <input required name="doctor" placeholder={t('Doctor name','डॉक्टर का नाम')}/><select name="spec">{activeSpecialityIds.map(j=><option key={j} value={j}>{(hi?hiTypes:types)[j]}</option>)}</select>
 <label>{t('Starts','आरंभ')}<input type="datetime-local" name="start" required/></label><label>{t('Ends','समाप्त')}<input type="datetime-local" name="end" required/></label><button>{t('Add shift','शिफ्ट जोड़ें')}</button></form>
 {h.shifts.map(s=><p className="line" key={s.key}>{s.doctor} · {(hi?hiTypes:types)[s.specialty]} · {new Date(s.start).toLocaleString()} – {new Date(s.end).toLocaleString()}<button onClick={()=>mut({op:'removeShift',i,key:s.key})}>{t('Remove','हटाएँ')}</button></p>)}</details></article>
}
