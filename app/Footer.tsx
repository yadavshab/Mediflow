'use client'
import {useState} from 'react'
import {ShieldCheck,LockKeyhole,HeartPulse,Phone,FileText,Scale,X} from 'lucide-react'
import type {T} from './CareTools'

type PolicyKey='privacy'|'terms'|'security'|null

export default function Footer({t,onNavigate}:{t:T;onNavigate:(page:number)=>void}){
 const [modal,setModal]=useState<PolicyKey>(null)
 const year=new Date().getFullYear()
 return <>
  <footer className="sitefoot-wrap noprint">
   <div className="footgrid">
    <div className="footbrand">
     <div className="brand"><HeartPulse/><span>MediFlow</span></div>
     <p>{t('Private emergency care coordination, hospital bed availability, and encrypted patient pass management.','निजी आपातकालीन देखभाल समन्वय, अस्पताल बेड उपलब्धता और एन्क्रिप्टेड मरीज़ पास प्रबंधन।')}</p>
     <span className="footbadge"><LockKeyhole size={14}/> {t('256-bit AES-GCM & TLS/SSL Protected','256-बिट AES-GCM और TLS/SSL सुरक्षित')}</span>
    </div>
    <div>
     <h4>{t('Platform','प्लेटफ़ॉर्म')}</h4>
     <ul>
      <li><button type="button" onClick={()=>onNavigate(0)}>{t('Smart admission','स्मार्ट प्रवेश')}</button></li>
      <li><button type="button" onClick={()=>onNavigate(1)}>{t('My requests','मेरे अनुरोध')}</button></li>
      <li><button type="button" onClick={()=>onNavigate(2)}>{t('Hospital access','अस्पताल प्रवेश')}</button></li>
      <li><button type="button" onClick={()=>onNavigate(3)}>{t('Admin access','एडमिन प्रवेश')}</button></li>
     </ul>
    </div>
    <div>
     <h4>{t('Legal & Compliance','कानूनी और अनुपालन')}</h4>
     <ul>
      <li><button type="button" onClick={()=>setModal('privacy')}><FileText size={14}/>{t('Privacy Policy','गोपनीयता नीति')}</button></li>
      <li><button type="button" onClick={()=>setModal('terms')}><Scale size={14}/>{t('Terms of Service','सेवा की शर्तें')}</button></li>
      <li><button type="button" onClick={()=>setModal('security')}><ShieldCheck size={14}/>{t('256-Bit Security & Encryption','256-बिट सुरक्षा और एन्क्रिप्शन')}</button></li>
     </ul>
    </div>
    <div>
     <h4>{t('Emergency & Support','आपातकाल और सहायता')}</h4>
     <ul>
      <li><a href="tel:112"><Phone size={14}/>{t('National Emergency: 112','राष्ट्रीय आपातकाल: 112')}</a></li>
      <li><a href="https://wa.me/918395972715?text=HELP" target="_blank" rel="noreferrer">{t('WhatsApp Support','WhatsApp सहायता')}</a></li>
      <li><a href="https://abha.abdm.gov.in/" target="_blank" rel="noreferrer">{t('ABHA / ABDM Portal','ABHA / ABDM पोर्टल')}</a></li>
     </ul>
    </div>
   </div>
   <div className="footbottom">
    <small>© {year} MediFlow Healthcare Technologies Pvt. Ltd. · {t('Copyright Limited. All rights reserved.','कॉपीराइट लिमिटेड। सर्वाधिकार सुरक्षित।')}</small>
    <small>{t('For care coordination only · Not a substitute for clinical diagnosis or 112 dispatch.','केवल देखभाल समन्वय के लिए · नैदानिक निदान या 112 डिस्पैच का विकल्प नहीं।')}</small>
   </div>
  </footer>
  {modal&&<div className="overlay" onClick={()=>setModal(null)}>
   <section className="modalcard" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}>
    <div className="line">
     <h2>{modal==='privacy'?t('Privacy Policy','गोपनीयता नीति'):modal==='terms'?t('Terms of Service','सेवा की शर्तें'):t('256-Bit Security & Encryption','256-बिट सुरक्षा और एन्क्रिप्शन')}</h2>
     <button type="button" aria-label="Close" onClick={()=>setModal(null)}><X size={18}/></button>
    </div>
    {modal==='privacy'&&<>
     <p>{t('MediFlow encrypts all patient names, phone numbers, and request records at rest using 256-bit AES-GCM with per-record HKDF-SHA256 derived keys.','MediFlow सभी मरीज़ के नाम, फ़ोन नंबर और अनुरोध रिकॉर्ड को 256-बिट AES-GCM और HKDF-SHA256 कुंजियों से एन्क्रिप्ट करता है।')}</p>
     <p>{t('Patient PII is masked in general lists and only revealed to the assigned hospital reception during an active request. Camera previews stay local in your browser and are never uploaded.','मरीज़ की निजी जानकारी सामान्य सूची में छिपी रहती है और केवल सक्रिय अनुरोध के दौरान संबंधित अस्पताल को दिखती है। कैमरा फोटो ब्राउज़र से बाहर अपलोड नहीं होती।')}</p>
     <p>{t('WhatsApp completion notifications are sent only to the phone number you provide on the request. We never sell or share data with third-party advertisers.','WhatsApp पूर्णता सूचना केवल आपके दिए गए नंबर पर भेजी जाती है। डेटा कभी किसी तीसरे पक्ष को नहीं बेचा जाता।')}</p>
    </>}
    {modal==='terms'&&<>
     <p>{t('MediFlow is a care-coordination platform connecting patients with participating hospitals. Hospital bed counts, equipment, and tariffs are self-reported by facility staff.','MediFlow मरीजों और अस्पतालों के बीच समन्वय का मंच है। बेड, उपकरण और शुल्क अस्पताल स्टाफ द्वारा दर्ज किए जाते हैं।')}</p>
     <p>{t('Submitting a request creates a temporary 10-minute resource hold and does not guarantee clinical admission or ambulance dispatch. In life-threatening emergencies, always dial 112 directly.','अनुरोध करने से 10 मिनट का अस्थायी होल्ड बनता है; यह भर्ती या एम्बुलेंस डिस्पैच की गारंटी नहीं है। गंभीर आपातकाल में सीधे 112 पर कॉल करें।')}</p>
    </>}
    {modal==='security'&&<>
     <p>{t('Data at Rest: 256-bit AES-GCM authenticated encryption with 12-byte random IVs, 32-byte salts, and 128-bit authentication tags.','डेटा सुरक्षा: 256-बिट AES-GCM एन्क्रिप्शन (12-बाइट रैंडम IV, 32-बाइट सॉल्ट और 128-बिट टैग)।')}</p>
     <p>{t('Data in Transit: Enforced HTTPS/TLS with Strict-Transport-Security (HSTS) headers.','ट्रांजिट सुरक्षा: HSTS हेडर के साथ एन्फोर्स्ड 256-बिट SSL/TLS।')}</p>
     <p>{t('Access Control: PBKDF2-HMAC-SHA256 (100,000 iterations) credential verification, HMAC-SHA256 signed 15-minute sessions, optional TOTP 2FA, and 3-attempt lockout.','प्रवेश नियंत्रण: PBKDF2-SHA256 (100,000 राउंड), HMAC-SHA256 हस्ताक्षरित 15-मिनट सत्र, 2FA और 3-प्रयास लॉकआउट।')}</p>
    </>}
    <button type="button" className="primary" style={{marginTop:14}} onClick={()=>setModal(null)}>{t('Close','बंद करें')}</button>
   </section>
  </div>}
 </>
}
