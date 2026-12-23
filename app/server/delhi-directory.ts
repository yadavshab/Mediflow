import type {Place,Geo} from '../nearby'
// Public reference data, not inventory. Source: Government of NCT of Delhi, Health & Family Welfare.
const source='https://health.delhi.gov.in/health/delhi-government-hospitals'
const rows=[
 ['Acharya Shree Bhikshu Hospital','Moti Nagar, New Delhi 110015','011-25423011'],
 ['Ambedkar Nagar Hospital','Dakshinpuri, Sector 5, New Delhi 110062','011-26052014'],
 ['Aruna Asaf Ali Government Hospital','5 Rajpur Road, Delhi 110054','011-23965532'],
 ['Babu Jagjivan Ram Memorial Hospital','Jahangirpuri, New Delhi 110033','011-27631810'],
 ['Bhagwan Mahavir Hospital','H-4/5, Pitampura, Delhi 110034','011-27034535'],
 ['Burari Hospital','Kaushik Enclave, Burari, Delhi 110084','011-20874505'],
 ['Deen Dayal Upadhyay Hospital','Hari Nagar, New Delhi 110064','011-25494336'],
 ['Deep Chand Bandhu Hospital','Ashok Vihar, Kokiwala Bagh Phase IV, New Delhi 110052','011-27305953'],
 ['Dr. Baba Saheb Ambedkar Hospital','Rohini, Sector 6, Delhi 110085','011-27055585'],
 ['Dr. Hedgewar Arogya Sansthan','F-18 Karkardooma, Delhi 110032','011-20822313'],
 ['G.B. Pant Hospital (GIPMER)','Jawaharlal Nehru Marg, Delhi 110002','011-23238109'],
 ['Guru Govind Singh Government Hospital','Raghubir Nagar, New Delhi 110027','011-25984549'],
 ['Guru Teg Bahadur Hospital','Dilshad Garden, Delhi 110095','011-22586262'],
 ['Indira Gandhi Hospital','Dwarka Sector 9, New Delhi 110077','011-20895995'],
 ['Jag Pravesh Chandra Hospital','Shastri Park, Delhi 110053','011-22184453'],
 ['Lal Bahadur Shastri Hospital','Khichripur, New Delhi 110091','011-22774145'],
 ['Lok Nayak Hospital','Delhi Gate, Jawaharlal Nehru Marg, New Delhi 110002','011-23236000'],
 ['Maharishi Valmiki Hospital','Pooth Khurd, New Delhi 110039','011-27761521'],
 ['Pt. Madan Mohan Malviya Hospital','Malviya Nagar, Delhi 110017','011-20867259'],
 ['Rao Tula Ram Memorial Hospital','Jaffarpur, New Delhi 110073','011-20895186'],
 ['Sardar Vallabh Bhai Patel Hospital','East Patel Nagar, New Delhi 110008','011-20838218'],
 ['Satyawadi Raja Harish Chandra Hospital','Narela Sector 7A, Delhi 110040','011-20872602'],
 ['Sanjay Gandhi Memorial Hospital','S-Block, Mangolpuri, Delhi 110083','011-20873051'],
] as const
export function delhiRegion(p?:Geo,label?:string){return p? p.lat>=28.40&&p.lat<=28.89&&p.lng>=76.85&&p.lng<=77.35:/\\b(?:delhi|दिल्ली)\\b/i.test(label||'')}
export function delhiDirectory(area?:string):Place[]{
 const terms=(area||'').toLowerCase().split(/[^a-z]+/).filter(t=>t.length>2&&!['new','delhi','india','nct'].includes(t))
 const score=(p:Place)=>terms.filter(t=>(p.name+' '+p.address).toLowerCase().includes(t)).length
 return rows.map(([name,address,phone],i):Place=>({id:'delhi-gov:'+i,name,address,phone,lat:null,lng:null,source:'Delhi government directory',url:source})).sort((a,b)=>score(b)-score(a))
}
