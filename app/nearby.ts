export type Geo={lat:number;lng:number;accuracy?:number;at?:number}
export type Place={id:string;name:string;address:string;lat:number|null;lng:number|null;phone?:string;source:'Google Maps'|'OpenStreetMap'|'Delhi government directory';url:string}
export function km(a:Geo,b:Geo){const r=Math.PI/180,dLat=(b.lat-a.lat)*r,dLon=(b.lng-a.lng)*r;const x=Math.sin(dLat/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dLon/2)**2;return 6371*2*Math.asin(Math.sqrt(Math.min(1,x)))}
export const mapsSearch=(p?:Geo|null)=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p?'hospital near '+p.lat.toFixed(3)+','+p.lng.toFixed(3):'hospitals near me')
export const mapPlace=(name:string,address:string,id?:string)=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(name+' '+address)+(id?'&query_place_id='+encodeURIComponent(id):'')
export const directions=(name:string,address:string)=>'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(name+' '+address)
