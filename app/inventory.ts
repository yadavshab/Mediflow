// Hospital-provided inventory; counts are never inferred from directory listings.
export const bedTypes=[
 ['hdu','HDU / step-down','एचडीयू'],['nicu','NICU / neonatal','एनआईसीयू'],['picu','PICU / pediatric','पीआईसीयू'],['ccu','CCU / cardiac','सीसीयू'],['isolation','Isolation','आइसोलेशन'],['maternity','Maternity / labor','प्रसूति'],['emergency','Emergency observation','आपात निगरानी'],['trauma','Trauma','ट्रॉमा'],['burn','Burn unit','बर्न यूनिट'],['surgical','Surgical / post-op','सर्जरी'],['private','Private room','निजी कमरा'],['semiPrivate','Semi-private room','अर्ध निजी'],['psychiatric','Psychiatric','मानसिक स्वास्थ्य'],['palliative','Palliative care','पैलिएटिव केयर'],['rehabilitation','Rehabilitation','पुनर्वास']
] as const
export const equipmentTypes=[
 ['oxygenConcentrator','Oxygen concentrators','ऑक्सीजन कंसंट्रेटर'],['hfnc','High-flow oxygen','हाई फ्लो ऑक्सीजन'],['bipap','BiPAP / NIV','बाइपैप'],['monitor','Patient monitors','मॉनिटर'],['defibrillator','Defibrillators','डिफिब्रिलेटर'],['dialysis','Dialysis stations','डायलिसिस'],['infusionPump','Infusion pumps','इन्फ्यूजन पंप'],['nebulizer','Nebulizers','नेबुलाइज़र'],['ambulance','Ambulance availability (reported)','एम्बुलेंस उपलब्धता'],['ot','Operating theatres','ऑपरेशन थिएटर']
] as const
export const facilities=[
 ['ct','CT scan','सीटी स्कैन'],['mri','MRI','एमआरआई'],['xray','X-ray','एक्स-रे'],['ultrasound','Ultrasound','अल्ट्रासाउंड'],['lab','Emergency laboratory','आपात लैब'],['cathlab','Cath lab','कैथ लैब'],['pharmacy','24-hour pharmacy','24 घंटे फार्मेसी']
] as const
export const specialities=[
 ['General / emergency medicine','सामान्य / आपात चिकित्सा'],['Cardiology','हृदय रोग'],['Trauma / surgery','ट्रॉमा / सर्जरी'],['Pediatrics','बाल रोग'],['Neurology','तंत्रिका रोग'],['Pulmonology','श्वसन रोग'],['Obstetrics & gynecology','प्रसूति / स्त्री रोग'],['Burns / plastic surgery','बर्न / प्लास्टिक सर्जरी'],['Toxicology','विष विज्ञान'],['Gastroenterology','पाचन रोग'],['Orthopedics / spine','हड्डी / रीढ़'],['Allergy & immunology','एलर्जी'],['Infectious disease','संक्रामक रोग'],['Psychiatry','मानसिक रोग'],['Ophthalmology','नेत्र रोग'],['ENT','कान नाक गला'],['Urology','मूत्र रोग'],['Nephrology','गुर्दा रोग'],['Critical care / intensivist','गहन चिकित्सा'],['Anesthesiology','एनेस्थीसिया'],['Neonatology','नवजात चिकित्सा'],['Hematology','रक्त रोग'],['Emergency toxicology / bite care','विष / पशु दंश']
] as const
export const zeroCounts=(items:readonly (readonly [string,string,string])[])=>Object.fromEntries(items.map(x=>[x[0],0])) as Record<string,number>
export const extraBedKeys=bedTypes.map(x=>x[0])
export type BedKey=(typeof extraBedKeys)[number]
export const bedLabel=(key:string|undefined,hi:boolean)=>bedTypes.find(b=>b[0]===key)?.[hi?2:1]||''
export const isIntlPhone=(v:string)=>/^\+[1-9][0-9]{7,14}$/.test(v)

// Keep historical IDs and labels for old passes. Only these options are offered for new entries.
const removedBeds=new Set<string>(['picu','ccu','isolation','maternity','emergency','trauma','burn','surgical','private','semiPrivate','psychiatric','palliative'])
export const activeBedTypes=bedTypes.filter(x=>!removedBeds.has(x[0]))
export const activeBedKeys=activeBedTypes.map(x=>x[0])
const removedSpecialties=new Set([6,7,8,9,10,11,12,13,14,15])
export const activeSpecialityIds=specialities.map((_,i)=>i).filter(i=>!removedSpecialties.has(i))
