import {activeSpecialityIds} from './inventory'
export const categories = [
['Cardiac Emergencies','हृदय आपात स्थिति',['Chest Pain','Heart Attack','Irregular Heartbeat'],['सीने में दर्द','दिल का दौरा','अनियमित धड़कन']],
['Neurological Emergencies','तंत्रिका आपात स्थिति',['Stroke','Seizures','Loss of Consciousness'],['स्ट्रोक','दौरे','बेहोशी']],
['Trauma & Accidents','चोट और दुर्घटना',['Road Accidents','Heavy Bleeding','Bone Fractures'],['सड़क दुर्घटना','भारी रक्तस्राव','हड्डी टूटना']],
['Respiratory Emergencies','श्वसन आपात स्थिति',['Severe Asthma','Breathing Difficulty','Choking'],['गंभीर अस्थमा','सांस लेने में कठिनाई','दम घुटना']],
['Pediatric Emergencies','बाल आपात स्थिति',['High Fever','Severe Dehydration','Infant Breathing Distress'],['तेज़ बुखार','गंभीर निर्जलीकरण','शिशु को सांस की तकलीफ']],
['Obstetrics & Gynecology','प्रसूति और स्त्री रोग',['Emergency Labor','Pregnancy Bleeding','Maternal Complications'],['आपात प्रसव','गर्भावस्था में रक्तस्राव','मातृ जटिलताएं']],
['Burns & Scalds','जलना और झुलसना',['Fire Burns','Chemical Burns','Electric Shock'],['आग से जलना','रसायन से जलना','बिजली का झटका']],
['Poisoning & Overdose','विषाक्तता और ओवरडोज',['Drug Overdose','Food Poisoning','Toxic Ingestion'],['दवा की अधिक मात्रा','खाद्य विषाक्तता','विष का सेवन']],
['Gastrointestinal Emergencies','पाचन आपात स्थिति',['Severe Abdominal Pain','Blood Vomiting','Appendicitis'],['गंभीर पेट दर्द','खून की उल्टी','अपेंडिसाइटिस']],
['Orthopedic & Spine Injuries','हड्डी और रीढ़ की चोट',['Joint Dislocation','Spine Trauma','Severe Sprains'],['जोड़ खिसकना','रीढ़ की चोट','गंभीर मोच']],
['Allergic Reactions & Anaphylaxis','एलर्जी और एनाफिलैक्सिस',['Throat Swelling','Severe Hives','Anaphylactic Shock'],['गले में सूजन','गंभीर पित्ती','एनाफिलैक्टिक शॉक']],
['Infectious & Heat Emergencies','संक्रमण और गर्मी की आपात स्थिति',['Dengue/Malaria Complications','Sepsis','Heatstroke'],['डेंगू/मलेरिया जटिलताएं','सेप्सिस','लू']],
['Psychiatric Crisis','मानसिक स्वास्थ्य संकट',['Severe Panic Attack','Acute Psychosis','Self-Harm Risk'],['गंभीर घबराहट','तीव्र मनोविकृति','आत्म-हानि का जोखिम']],
['Eye & ENT Emergencies','आंख, कान, नाक और गला',['Eye Trauma','Heavy Nosebleed','Foreign Object in Ear/Nose'],['आंख की चोट','नाक से भारी रक्तस्राव','कान/नाक में वस्तु']],
['Urological & Renal Emergencies','मूत्र और गुर्दे की आपात स्थिति',['Severe Kidney Stone Pain','Urinary Retention','Acute Kidney Failure'],['गुर्दे की पथरी का गंभीर दर्द','मूत्र रुकना','तीव्र गुर्दा विफलता']],
['Animal Bites & Envenomation','पशु दंश और विष',['Snake Bite','Dog Bite','Scorpion Sting'],['सांप काटना','कुत्ता काटना','बिच्छू डंक']]
] as const
export const severity=['Unspecified','Moderate','Severe','Critical'] as const
export const severityHi=['अनिर्दिष्ट','मध्यम','गंभीर','अति गंभीर']
export const specFor=[1,4,2,5,3,6,7,8,9,10,11,12,13,14,16,22]
export function hasReportedSpecialty(spec:number[],category:number){const includes=(n:number)=>activeSpecialityIds.includes(n)&&spec.includes(n);return includes(specFor[category])||(category===13&&includes(15))||(category===14&&includes(17))}
// General emergency medicine is an intake option, not confirmation of specialist care.
export function matchesSpecialty(spec:number[],category:number){return hasReportedSpecialty(spec,category)||spec.includes(0)}
