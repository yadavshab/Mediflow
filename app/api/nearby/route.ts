import {env} from 'cloudflare:workers'
import {identity,validWrite,readJSON,rate,noStore,privateId,row,write,seal,unseal} from '../../server/security'
import {km,mapPlace,type Place,type Geo} from '../../nearby'
import {delhiDirectory,delhiRegion} from '../../server/delhi-directory'
const good=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max
function clean(s:unknown,max=180){return typeof s==='string'?s.trim().slice(0,max):''}
async function osm(p:Geo,radius:number,endpoint:string):Promise<Place[]>{
 const query='[out:json][timeout:8];(nwr["amenity"="hospital"](around:'+radius+','+p.lat+','+p.lng+');nwr["healthcare"="hospital"](around:'+radius+','+p.lat+','+p.lng+'););out center 250;'
 const r=await fetch(endpoint+'?'+new URLSearchParams({data:query}),{headers:{'Accept':'application/json'},signal:AbortSignal.timeout(8000)})
 if(!r.ok)throw Error('Directory unavailable')
 const x=await r.json() as {elements?:{type:string;id:number;lat?:number;lon?:number;center?:{lat:number;lon:number};tags?:Record<string,string>}[];remark?:string};if(!Array.isArray(x.elements)||x.remark&&x.elements.length===0)throw Error('Incomplete directory response');const seen=new Set<string>(),out:Place[]=[]
 for(const e of x.elements||[]){const t=e.tags||{},name=clean(t.name||t['name:en']),lat=e.lat??e.center?.lat,lng=e.lon??e.center?.lon;if(!name||!['node','way','relation'].includes(e.type)||!Number.isSafeInteger(e.id)||!good(lat,-90,90)||!good(lng,-180,180))continue;const dedup=name.toLowerCase()+':'+lat.toFixed(3)+':'+lng.toFixed(3);if(seen.has(dedup))continue;seen.add(dedup);const address=clean(t['addr:full']||[t['addr:housenumber'],t['addr:street'],t['addr:suburb'],t['addr:city'],t['addr:postcode']].filter(Boolean).join(', '));out.push({id:'osm:'+e.type+':'+e.id,name,address,lat,lng,phone:clean(t['contact:phone']||t.phone,40),source:'OpenStreetMap',url:'https://www.openstreetmap.org/'+e.type+'/'+e.id})}
 return out.sort((a,b)=>km(p,{lat:a.lat!,lng:a.lng!})-km(p,{lat:b.lat!,lng:b.lng!})).slice(0,20)
}
async function google(p:Geo,key:string,radius:number):Promise<Place[]>{
 const r=await fetch('https://places.googleapis.com/v1/places:searchNearby',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':key,'X-Goog-FieldMask':'places.id,places.displayName,places.formattedAddress,places.location,places.googleMapsUri'},body:JSON.stringify({includedTypes:['hospital'],maxResultCount:20,rankPreference:'DISTANCE',locationRestriction:{circle:{center:{latitude:p.lat,longitude:p.lng},radius}}}),signal:AbortSignal.timeout(10000)})
 if(!r.ok)throw Error('Google Places unavailable')
 const x=await r.json() as {places?:{id?:string;displayName?:{text?:string};formattedAddress?:string;location?:{latitude?:number;longitude?:number}}[]}
 return (x.places||[]).flatMap(a=>{const lat=a.location?.latitude,lng=a.location?.longitude,name=clean(a.displayName?.text),address=clean(a.formattedAddress);return good(lat,-90,90)&&good(lng,-180,180)&&name?[{id:clean(a.id,180),name,address,lat,lng,source:'Google Maps',url:mapPlace(name,address,a.id)}]:[]})
}
const endpoint='https://overpass-api.de/api/interpreter', secondary='https://overpass.private.coffee/api/interpreter'
const areaTypes=new Set(['city','town','village','suburb','neighbourhood','quarter','hamlet','municipality','city_district','administrative','borough','district','locality'])
async function areaCenter(area:string):Promise<{pos:Geo;label:string}>{
 const key='mf-area:'+await privateId(area.trim().toLowerCase())
 const cached=await row(key,await seal({},key));const stored=await unseal<{pos?:Geo;label?:string;until?:number}>(cached.value,key);
 if(stored.pos&&stored.label&&(stored.until||0)>Date.now())return {pos:stored.pos,label:stored.label}
 if(!await rate('mf-area-geocoding',1,1000))throw Error('Area search busy; retry shortly.')
 const q=new URLSearchParams({q:area,format:'jsonv2',limit:'5',addressdetails:'0'})
 const r=await fetch('https://nominatim.openstreetmap.org/search?'+q,{headers:{'User-Agent':'MediFlow hospital directory (https://mediflow-larpers-care.violetcoil129.chatgpt.site)','Accept':'application/json','Accept-Language':'en'},signal:AbortSignal.timeout(7000)})
 if(!r.ok)throw Error('Area lookup unavailable.')
 const results=await r.json() as {addresstype?:string;type?:string;lat?:string;lon?:string;display_name?:string}[],a=Array.isArray(results)?results.find(x=>areaTypes.has(x.addresstype||'')||areaTypes.has(x.type||'')):null;
 if(!a||!good(Number(a.lat),-90,90)||!good(Number(a.lon),-180,180))throw Error('Area not found. Enter a neighborhood and city, or open Maps.')
 const result={pos:{lat:+Number(a.lat).toFixed(3),lng:+Number(a.lon).toFixed(3)},label:clean(a.display_name,180)}
 await write(key,cached.version,await seal({...result,until:Date.now()+86400000},key));return result
}
export async function POST(req:Request){try{
 if(!validWrite(req))return noStore({},403)
 const x=await readJSON(req) as {area?:unknown;consent?:unknown;lat?:unknown;lng?:unknown;radius?:unknown},isArea=typeof x?.area==='string'&&x.area.trim().length>=2&&x.area.length<=100
 if(!x||x.consent!==true||(!isArea&&(!good(x.lat,-90,90)||!good(x.lng,-180,180))))return noStore({error:'Location permission or a search area is required.'},400)
 const id=await identity(),guest=req.headers.get('cf-connecting-ip')||'shared';
 const rateKey=id?'user:'+id:'guest:'+await privateId(guest)
 if(!await rate(rateKey+':nearby',5,60000)||!await rate('nearby-global',60,60000))return noStore({error:'Too many directory searches. Try again in a minute or open Maps.'},429)
 let p:Geo,label:string|undefined
 const areaStr=isArea?String(x.area):''
 if(isArea){try{const a=await areaCenter(areaStr.trim());p=a.pos;label=a.label}catch{if(delhiRegion(undefined,areaStr))return noStore({places:delhiDirectory(areaStr),source:'Delhi government directory',at:Date.now(),areaLabel:areaStr});return noStore({error:'Could not look up that area. Try GPS or open Maps with the area you entered.'},503)}}
 else p={lat:+Number(x.lat).toFixed(3),lng:+Number(x.lng).toFixed(3)}
 // Only approximate coordinates or a public area are sent. No patient information is accepted or returned.
 const requested=typeof x.radius==='number'&&[5000,10000,25000,50000].includes(x.radius)?x.radius:5000,wide=Math.max(requested,25000)
 const payload=(places:Place[],source:Place['source'],radius:number)=>noStore({places,source,at:Date.now(),radius,origin:isArea?p:undefined,areaLabel:label})
 const key=env.MEDIFLOW_GOOGLE_PLACES_KEY
 if(key){try{let places=await google(p,key,requested);if(!places.length&&wide>requested){places=await google(p,key,wide);if(places.length)return payload(places,'Google Maps',wide)}if(places.length)return payload(places,'Google Maps',requested)}catch{}}
 let hadResponse=false
 for(const host of [endpoint,secondary]){
  try{let places=await osm(p,requested,host);hadResponse=true;if(places.length)return payload(places,'OpenStreetMap',requested);if(wide>requested){places=await osm(p,wide,host);if(places.length)return payload(places,'OpenStreetMap',wide)}}catch{}
 }
 if(delhiRegion(p,label))return noStore({places:delhiDirectory(isArea?areaStr:undefined),source:'Delhi government directory',at:Date.now(),origin:isArea?p:undefined,areaLabel:label});
 return hadResponse?payload([],'OpenStreetMap',wide):noStore({error:'The hospital directory is temporarily unavailable. Open Google Maps or retry.'},503)
 }catch{return noStore({error:'Live directory unavailable. Use Google Maps directly.'},503)}}
