let audioCtx:AudioContext|null=null
let unlocked=false
let activeStop:(()=>void)|null=null

function ensureContext(){
 if(typeof window==='undefined')return null
 const Ctx=window.AudioContext||(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext
 if(!Ctx)return null
 if(!audioCtx)audioCtx=new Ctx()
 if(audioCtx.state==='suspended')void audioCtx.resume().catch(()=>{})
 return audioCtx
}

export function bindAudioUnlock(){
 if(typeof window==='undefined'||unlocked)return ()=>{}
 const unlock=()=>{
  unlocked=true
  ensureContext()
 }
 window.addEventListener('pointerdown',unlock,{passive:true,once:true})
 window.addEventListener('keydown',unlock,{passive:true,once:true})
 return ()=>{
  window.removeEventListener('pointerdown',unlock)
  window.removeEventListener('keydown',unlock)
 }
}

export function vibrateEmergency(pattern:number[]=[260,100,260,100,420]){
 if(typeof navigator!=='undefined'&&typeof navigator.vibrate==='function'){
  try{navigator.vibrate(pattern)}catch{/* ignore vibration restrictions */}
 }
}

export function notifySystem(title:string,body:string){
 if(typeof window==='undefined'||!('Notification' in window))return
 try{
  if(Notification.permission==='granted'){
   new Notification(title,{body,tag:'mediflow-alert'})
  }
 }catch{/* ignore WebView notification restrictions */}
}

export function requestAlertPermission(){
 if(typeof window==='undefined'||!('Notification' in window))return
 if(Notification.permission==='default'){
  try{void Notification.requestPermission().catch(()=>{})}catch{/* ignore */}
 }
}

export function stopEmergencySiren(){
 try{activeStop?.()}catch{/* ignore */}
 activeStop=null
 if(typeof navigator!=='undefined'&&typeof navigator.vibrate==='function'){
  try{navigator.vibrate(0)}catch{/* ignore */}
 }
}

export function playEmergencySiren(mode:'hospital'|'sos_sent'='hospital'){
 stopEmergencySiren()
 vibrateEmergency(mode==='hospital'?[320,110,320,110,320,110,480]:[180,80,240])
 const ctx=ensureContext()
 if(!ctx)return
 try{
  const now=ctx.currentTime
  const cycles=mode==='hospital'?5:2
  const cycleSec=0.48
  const totalDur=cycles*cycleSec
  const osc=ctx.createOscillator()
  const sub=ctx.createOscillator()
  const gain=ctx.createGain()
  osc.type='sawtooth'
  sub.type='triangle'
  gain.gain.setValueAtTime(0.001,now)
  gain.gain.exponentialRampToValueAtTime(0.14,now+0.04)
  for(let k=0;k<cycles;k++){
   const t0=now+k*cycleSec
   const hi=k%2===0?1180:960
   const lo=k%2===0?660:720
   osc.frequency.setValueAtTime(lo,t0)
   osc.frequency.linearRampToValueAtTime(hi,t0+cycleSec*0.5)
   osc.frequency.linearRampToValueAtTime(lo,t0+cycleSec)
   sub.frequency.setValueAtTime(lo*0.5,t0)
   sub.frequency.linearRampToValueAtTime(hi*0.5,t0+cycleSec*0.5)
   sub.frequency.linearRampToValueAtTime(lo*0.5,t0+cycleSec)
  }
  gain.gain.setValueAtTime(0.14,now+totalDur-0.08)
  gain.gain.exponentialRampToValueAtTime(0.001,now+totalDur)
  osc.connect(gain)
  sub.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  sub.start(now)
  osc.stop(now+totalDur+0.03)
  sub.stop(now+totalDur+0.03)
  activeStop=()=>{
   try{osc.stop();sub.stop();osc.disconnect();sub.disconnect();gain.disconnect()}catch{/* ignore */}
  }
 }catch{/* ignore browser audio policy errors */}
}

export function playAlertTone(kind:'incoming'|'accepted'|'escalated'|'critical'){
 if(kind==='critical'||kind==='incoming'){
  playEmergencySiren('hospital')
  return
 }
 const ctx=ensureContext()
 if(!ctx)return
 try{
  const now=ctx.currentTime
  const notes=
   kind==='accepted'?[[523.25,0,0.12],[659.25,0.11,0.14],[783.99,0.22,0.2]]:
   [[440,0,0.12],[554.37,0.13,0.18]]
  for(const [freq,offset,dur] of notes){
   const osc=ctx.createOscillator()
   const gain=ctx.createGain()
   osc.type='sine'
   osc.frequency.setValueAtTime(freq,now+offset)
   gain.gain.setValueAtTime(0.001,now+offset)
   gain.gain.exponentialRampToValueAtTime(0.09,now+offset+0.02)
   gain.gain.exponentialRampToValueAtTime(0.001,now+offset+dur)
   osc.connect(gain)
   gain.connect(ctx.destination)
   osc.start(now+offset)
   osc.stop(now+offset+dur+0.02)
  }
 }catch{/* ignore browser audio policy errors */}
}
