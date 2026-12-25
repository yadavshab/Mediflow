import {available,type Data} from './data'
import {categories,hasReportedSpecialty,matchesSpecialty,specFor} from './categories'
import {activeSpecialityIds,specialities} from './inventory'
import {km} from './nearby'

export const DEFAULT_RESPONSE_SLA_MS=150000
export const MIN_RESPONSE_SLA_MS=120000
export const MAX_RESPONSE_SLA_MS=180000

export type TriageGuess={
 cat:number
 sub?:number
 sev?:number
 bed?:string
 oxygen?:boolean
 vent?:boolean
 bank?:boolean
 ambulance?:boolean
 reason:string
}

export type RankedHospital={
 hospital:ReturnType<typeof available>
 score:number
 distanceKm:number|null
 specialtyMatch:boolean
 reasonsEn:string[]
 reasonsHi:string[]
}

const subRules:{rx:RegExp;cat:number;sub:number;sev?:number;bed?:string;oxygen?:boolean;vent?:boolean;bank?:boolean;ambulance?:boolean}[]=[
 {rx:/heart attack|myocardial|cardiac arrest|दिल का दौरा|हार्ट अटैक/,cat:0,sub:1,sev:3,bed:'icu',oxygen:true,ambulance:true},
 {rx:/chest pain|angina|सीने में दर्द|छाती में दर्द/,cat:0,sub:0,sev:2,bed:'icu',oxygen:true},
 {rx:/palpitation|arrhythmia|irregular heart|अनियमित धड़कन|धड़कन/,cat:0,sub:2,sev:2,bed:'icu'},
 {rx:/stroke|paralysis|slurred speech|लकवा|स्ट्रोक|फालिज/,cat:1,sub:0,sev:3,bed:'icu',ambulance:true},
 {rx:/seizure|epilepsy|fits|मिर्गी|दौरे/,cat:1,sub:1,sev:2,bed:'icu'},
 {rx:/unconscious|faint|coma|बेहोश|होश नहीं/,cat:1,sub:2,sev:3,bed:'icu',ambulance:true},
 {rx:/road accident|crash|collision|सड़क दुर्घटना|एक्सीडेंट/,cat:2,sub:0,sev:3,bed:'icu',bank:true,ambulance:true},
 {rx:/heavy bleeding|hemorrhage|रक्तस्राव|खून बह/,cat:2,sub:1,sev:3,bank:true},
 {rx:/fracture|broken bone|हड्डी टूट|फ्रैक्चर/,cat:2,sub:2,sev:2,bed:'general'},
 {rx:/severe asthma|asthma attack|गंभीर अस्थमा|दमा/,cat:3,sub:0,sev:2,oxygen:true},
 {rx:/breathing|shortness of breath|dyspnea|spo2|सांस लेने|सांस फूल/,cat:3,sub:1,sev:2,oxygen:true},
 {rx:/choking|airway blocked|दम घुट|गले में अटक/,cat:3,sub:2,sev:3,oxygen:true,ambulance:true},
 {rx:/infant breathing|newborn|baby breath|शिशु को सांस|नवजात/,cat:4,sub:2,sev:3,bed:'nicu',oxygen:true},
 {rx:/dehydration|निर्जलीकरण|दस्त उल्टी/,cat:4,sub:1,sev:2,bed:'general'},
 {rx:/child.*fever|pediatric.*fever|बच्चे.*बुखार|तेज़ बुखार/,cat:4,sub:0,sev:2,bed:'general'},
 {rx:/labor|delivery|contraction|प्रसव|डिलीवरी/,cat:5,sub:0,sev:2,bed:'general',ambulance:true},
 {rx:/pregnancy bleed|गर्भावस्था.*रक्त/,cat:5,sub:1,sev:3,bank:true,bed:'icu'},
 {rx:/electric shock|बिजली का झटका|करंट/,cat:6,sub:2,sev:3,bed:'icu'},
 {rx:/chemical burn|acid|तेजाब|रसायन/,cat:6,sub:1,sev:3,bed:'icu'},
 {rx:/burn|fire|आग से जल|जलन/,cat:6,sub:0,sev:2,bed:'icu'},
 {rx:/overdose|drug|दवा ज्यादा|ओवरडोज/,cat:7,sub:0,sev:3,bed:'icu'},
 {rx:/food poison|खाद्य विषाक्त|फूड पॉइजनिंग/,cat:7,sub:1,sev:2,bed:'general'},
 {rx:/poison|toxic|जहर|विष/,cat:7,sub:2,sev:3,bed:'icu'},
 {rx:/blood vomit|खून की उल्टी/,cat:8,sub:1,sev:3,bank:true,bed:'icu'},
 {rx:/appendic|अपेंडिक्स|अपेंडिसाइटिस/,cat:8,sub:2,sev:2,bed:'general'},
 {rx:/stomach|abdom|पेट दर्द|गैस्ट्रो/,cat:8,sub:0,sev:1,bed:'general'},
 {rx:/spine|रीढ़ की चोट/,cat:9,sub:1,sev:3,bed:'icu'},
 {rx:/dislocat|जोड़ खिसक/,cat:9,sub:0,sev:2,bed:'general'},
 {rx:/anaphyla|throat swell|गले में सूजन|एनाफिलैक्सिस/,cat:10,sub:0,sev:3,oxygen:true,bed:'icu'},
 {rx:/dengue|malaria|डेंगू|मलेरिया/,cat:11,sub:0,sev:2,bank:true,bed:'general'},
 {rx:/sepsis|सेप्सिस/,cat:11,sub:1,sev:3,bed:'icu'},
 {rx:/heatstroke|heat stroke|लू लग/,cat:11,sub:2,sev:2,bed:'general'},
 {rx:/panic|psych|self.?harm|घबराहट|मनोविकृति|आत्म/,cat:12,sub:0,sev:2,bed:'general'},
 {rx:/eye|nosebleed|आंख|नाक से खून/,cat:13,sub:0,sev:1,bed:'general'},
 {rx:/kidney failure|dialysis|renal failure|किडनी फेल|डायलिसिस|गुर्दा/,cat:14,sub:2,sev:3,bed:'icu'},
 {rx:/kidney stone|पथरी|पेशाब रुक/,cat:14,sub:0,sev:2,bed:'general'},
 {rx:/snake|सांप/,cat:15,sub:0,sev:3,bed:'icu',ambulance:true},
 {rx:/dog bite|rabies|कुत्ता काट/,cat:15,sub:1,sev:2,bed:'general'},
 {rx:/scorpion|बिच्छू/,cat:15,sub:2,sev:2,bed:'general'},
]

const catRules:[RegExp,number][]=[
 [/cardiac|heart|chest|angina|दिल|हृदय|सीने|छाती/,0],
 [/neuro|stroke|seizure|brain|paralysis|unconscious|स्ट्रोक|दौरे|दिमाग|लकवा|बेहोश/,1],
 [/trauma|accident|bleed|fracture|injury|head|चोट|दुर्घटना|एक्सीडेंट|खून|हड्डी/,2],
 [/breath|asthma|lung|respir|suffocat|सांस|दमा|अस्थमा|फेफड़े/,3],
 [/child|pediat|infant|baby|newborn|बच्च|शिशु|नवजात/,4],
 [/preg|labor|matern|delivery|गर्भ|प्रसूति|डिलीवरी/,5],
 [/burn|fire|scald|acid|जलन|आग|जला/,6],
 [/poison|overdose|toxin|जहर|विष|दवा/,7],
 [/stomach|abdom|vomit|gastro|गैस्ट्रो|पेट|उल्टी/,8],
 [/ortho|bone|spine|joint|हड्डी|रीढ़|जोड़/,9],
 [/allerg|swelling|rash|anaphyl|एलर्जी|सूजन/,10],
 [/dengue|malaria|fever|sepsis|infection|डेंगू|मलेरिया|बुखार|संक्रमण/,11],
 [/panic|psych|mental|मानसिक|घबराहट/,12],
 [/eye|ear|nose|ent|आंख|कान|नाक/,13],
 [/kidney|renal|urine|dialysis|गुर्दे|किडनी|पेशाब/,14],
 [/snake|bite|dog|rabies|scorpion|सांप|कुत्ता|बिच्छू|काट/,15],
]

export function inferDiseaseTriage(text:string):TriageGuess|null{
 const q=text.trim().toLowerCase()
 if(!q)return null
 const subHit=subRules.find(r=>r.rx.test(q))
 let cat=subHit?.cat??-1
 let sub=subHit?.sub
 let sev=subHit?.sev
 let bed=subHit?.bed
 let oxygen=subHit?.oxygen
 let vent=subHit?.vent
 let bank=subHit?.bank
 let ambulance=subHit?.ambulance
 if(cat<0){
  const hit=catRules.find(([rx])=>rx.test(q))
  if(!hit)return null
  cat=hit[1]
  sub=0
 }
 if(/critical|urgent|emergency|serious|अति गंभीर|तुरंत|इमरजेंसी/.test(q))sev=3
 else if(/severe|high|गंभीर|ज्यादा/.test(q))sev=Math.max(sev??0,2)
 else if(/moderate|medium|मध्यम/.test(q))sev=sev??1
 if(/\bicu\b|आईसीयू|आई सी यू/.test(q))bed='icu'
 else if(/\bnicu\b|एनआईसीयू/.test(q))bed='nicu'
 else if(/\bhdu\b|एचडीयू/.test(q))bed='hdu'
 else if(/general|सामान्य/.test(q))bed='general'
 if(/oxygen|o2|ऑक्सीजन/.test(q))oxygen=true
 if(/vent|ventilator|वेंटिलेटर/.test(q))vent=true
 if(/blood|ब्लड|रक्त/.test(q))bank=true
 if(/ambulance|एम्बुलेंस/.test(q))ambulance=true
 const label=categories[cat]?.[0]||'General'
 return {cat,sub,sev,bed,oxygen,vent,bank,ambulance,reason:label}
}

const catEquipment:Record<number,string[]>={
 0:['defibrillator','monitor','ot'],
 1:['monitor','infusionPump','ot'],
 2:['ot','ambulance','monitor'],
 3:['hfnc','bipap','nebulizer','oxygenConcentrator'],
 4:['oxygenConcentrator','nebulizer','infusionPump'],
 14:['dialysis','infusionPump'],
}

const catFacilities:Record<number,string[]>={
 0:['cathlab','lab','pharmacy'],
 1:['ct','mri','lab'],
 2:['ct','xray','lab'],
 3:['xray','lab','pharmacy'],
 5:['ultrasound','lab','pharmacy'],
 8:['ultrasound','ct','lab'],
 9:['xray','ct','mri'],
 14:['ultrasound','lab','pharmacy'],
}

const catExtraSpecs:Record<number,number[]>={
 0:[18,19],
 1:[18,19,2],
 2:[18,19,21],
 3:[18,1],
 4:[20,18],
 5:[18,19,21],
 6:[18,19],
 7:[18,22],
 8:[2,18],
 9:[2,19],
 10:[18,5],
 11:[18,21],
 14:[16,17,18],
 15:[22,18],
}

export function rankHospitalsForCase(
 d:Data,
 opts:{
  cat:number
  sub?:number
  sev?:number
  bed?:string
  oxygen?:boolean
  vent?:boolean
  bank?:boolean
  ambulance?:boolean
  pos?:{lat:number;lng:number}|null
  exclude?:number[]
 }
):RankedHospital[]{
 const excluded=new Set(opts.exclude??[])
 const bed=opts.bed||'general'
 const eligible=d.h
  .map(raw=>available(d,raw.i))
  .filter(h=>
   !excluded.has(h.i)&&
   Boolean(h.name)&&
   Boolean(h.verification)&&
   h.on&&
   h.fresh&&
   (opts.cat<0||matchesSpecialty(h.spec,opts.cat))&&
   (bed!=='icu'||h.beds>0)&&
   (bed!=='general'||h.general>0)&&
   (bed==='icu'||bed==='general'||bed==='none'||(h.extraBeds[bed]||0)>0)&&
   (!opts.oxygen||h.oxygen>0)&&
   (!opts.vent||h.vent>0)&&
   (!opts.bank||h.bloodBank)
  )

 return eligible.map(h=>{
  let score=22
  const reasonsEn:string[]=[]
  const reasonsHi:string[]=[]
  const specialtyMatch=opts.cat>=0&&hasReportedSpecialty(h.spec,opts.cat)

  if(specialtyMatch){
   score+=34
   const primarySpec=specFor[opts.cat]
   const spEn=specialities[primarySpec]?.[0]||'Specialist'
   const spHi=specialities[primarySpec]?.[1]||'विशेषज्ञ'
   reasonsEn.push(`${spEn} specialist`)
   reasonsHi.push(`${spHi} विशेषज्ञ`)
   if((h.specialistCounts?.[String(primarySpec)]||0)>0)score+=4
  }else if(h.spec.includes(0)){
   score+=10
   reasonsEn.push('General emergency intake')
   reasonsHi.push('सामान्य आपात सेवा')
  }

  if(opts.cat===4&&opts.sub===2&&h.spec.includes(20)){
   score+=8
   if((h.extraBeds.nicu||0)>0){
    score+=6
    reasonsEn.push(`NICU (${h.extraBeds.nicu} free)`)
    reasonsHi.push(`NICU (${h.extraBeds.nicu} खाली)`)
   }
  }
  if(opts.cat===14&&h.spec.includes(17)){
   score+=8
   reasonsEn.push('Nephrology')
   reasonsHi.push('गुर्दा विशेषज्ञ')
  }

  for(const sp of catExtraSpecs[opts.cat]||[]){
   if(activeSpecialityIds.includes(sp)&&h.spec.includes(sp))score+=3
  }
  if((opts.sev??0)>=2&&h.spec.includes(18)){
   score+=7
   reasonsEn.push('Critical care ICU')
   reasonsHi.push('गहन चिकित्सा (ICU)')
  }

  const wantedFac=catFacilities[opts.cat]||[]
  const facHits=wantedFac.filter(f=>h.facilityServices?.includes(f))
  if(facHits.length){
   score+=Math.min(10,facHits.length*4)
   if(facHits.includes('cathlab')){reasonsEn.push('Cath Lab');reasonsHi.push('कैथ लैब')}
   else if(facHits.includes('ct')||facHits.includes('mri')){reasonsEn.push('CT/MRI imaging');reasonsHi.push('CT/MRI सुविधा')}
  }

  const wantedEq=catEquipment[opts.cat]||[]
  const eqHits=wantedEq.filter(eq=>(h.equipment?.[eq]||0)>0)
  if(eqHits.length)score+=Math.min(8,eqHits.length*3)
  if(opts.cat===14&&(h.equipment?.dialysis||0)>0){
   score+=6
   reasonsEn.push(`${h.equipment.dialysis} dialysis`)
   reasonsHi.push(`${h.equipment.dialysis} डायलिसिस`)
  }
  if(opts.ambulance&&(h.equipment?.ambulance||0)>0){
   score+=5
   reasonsEn.push(`${h.equipment.ambulance} ambulances`)
   reasonsHi.push(`${h.equipment.ambulance} एम्बुलेंस`)
  }

  const bedCount=bed==='icu'?h.beds:bed==='general'?h.general:bed==='none'?h.general+h.beds:(h.extraBeds[bed]||0)
  score+=Math.min(8,Math.floor(bedCount/5))

  let distanceKm:number|null=null
  if(opts.pos&&h.lat!==null&&h.lng!==null){
   distanceKm=km(opts.pos,{lat:h.lat,lng:h.lng})
   score+=Math.max(0,Math.round(14-Math.min(14,distanceKm*0.9)))
   reasonsEn.push(`${distanceKm.toFixed(1)} km away`)
   reasonsHi.push(`${distanceKm.toFixed(1)} किमी दूर`)
  }

  const clamped=Math.max(45,Math.min(99,Math.round(score)))
  return {hospital:h,score:clamped,distanceKm,specialtyMatch,reasonsEn:reasonsEn.slice(0,3),reasonsHi:reasonsHi.slice(0,3)}
 }).sort((a,b)=>{
  if(b.score!==a.score)return b.score-a.score
  const da=a.distanceKm??Infinity,db=b.distanceKm??Infinity
  if(da!==db)return da-db
  return a.hospital.i-b.hospital.i
 })
}
