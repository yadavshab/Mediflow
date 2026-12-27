import {Cross,LocateFixed,Plus,Minus} from 'lucide-react'
import {areas,hindi,points} from './data'
import {useState} from 'react'
export default function MapView({list,place,hi,choose,active}:{list:{i:number;name:string;fresh:boolean;on:boolean}[];place:number;hi:boolean;choose:(i:number)=>void;active:number}){
 const [zoom,Z]=useState(1)
 const [pos,P]=useState([50,50])
 const t=(e:string,h:string)=>hi?h:e
 return <div className="map"><div className="terrain" style={{transform:'scale('+zoom+')',transformOrigin:pos.join('% ')+'%'}}>
 <svg width="100%" height="100%" viewBox="0 0 600 500" preserveAspectRatio="none">
 <defs><pattern width="86" height="76" id="streets" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)"><rect width="86" height="76" fill="#080808"/><path d="M0 0H86V76H0Z M0 26H86M30 26V76M50 26V0M30 50H86" stroke="#18181b" strokeWidth="3" fill="none"/></pattern></defs>
 <rect width="600" height="500" fill="url(#streets)"/>
 <path d="M0 72L104 44 122 98 62 138 0 165M0 307L75 299 114 358 88 423 0 456M181 500L237 376 332 412 317 500M387 75L436 45 467 83 427 121M342 264L400 270 425 328 385 368 324 329M527 500L526 359 600 335V500" fill="#121212"/>
 <path d="M502 -10C451 77 572 116 503 212S457 362 518 510" stroke="#18181b" strokeWidth="30" fill="none"/>
 {['M-5 232L128 193 170 145 257 121 370 85 605 124','M60 -5L151 141 270 220 389 264 513 282 610 252','M-5 343L123 300 271 220 444 195 608 172','M158 510L154 367 270 220 308 97 416 -5','M-20 408L131 361 336 305 399 421 449 512','M362 -20L379 80 444 195 389 264 338 305 252 511','M82 285C20 93 294 34 395 108S496 356 336 406 106 355 82 285Z','M-10 45L197 55 278 152 336 305 545 396 610 393','M62 500L117 319 270 220 378 80','M21 0L96 190 228 276 371 361 609 470'].map((d,i)=><g key={d} fill="none"><path d={d} stroke={i%3?'#262626':'#333333'} strokeWidth="10"/><path d={d} stroke={i%3?'#18181b':'#27272a'} strokeWidth="7"/></g>)}
 <circle cx="270" cy="220" r="41" stroke="#3f3f46" strokeWidth="9" fill="none"/>
 </svg>
 {points.map(([x,y],i)=><span className="town" key={i} style={{left:x+'%',top:y+5+'%'}}>{(hi?hindi:areas)[i]}</span>)}
 <span className="river">{t('Yamuna','यमुना')}</span>
 <i className="here" style={{left:points[place%points.length][0]+'%',top:points[place%points.length][1]+'%'}}/>
 {list.map(h=>{const pt=points[h.i%points.length];return <button key={h.i} aria-label={h.name} title={h.name} className={'pin '+(active===h.i?'active':'')+(!h.fresh||!h.on?' dim':'')} style={{left:pt[0]+(h.i%2?3:-4)+'%',top:pt[1]-2+'%'}} onClick={()=>choose(h.i)}><Cross size={17} fill="currentColor"/></button>})}
 </div>
 <div className="zoom"><button aria-label="Zoom in" onClick={()=>Z(Math.min(1.7,zoom+.2))}><Plus/></button><button aria-label="Zoom out" onClick={()=>Z(Math.max(1,zoom-.2))}><Minus/></button><button aria-label="Center" onClick={()=>{P(points[place%points.length]);Z(1)}}><LocateFixed/></button></div>
 <div className="legend"><b/> {t('Demo location','डेमो स्थान')} <small>{t('Illustrative map','नमूना नक्शा')}</small></div></div>
}
