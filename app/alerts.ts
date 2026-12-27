let audioCtx:AudioContext|null=null
let unlocked=false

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

export function playAlertTone(kind:'incoming'|'accepted'|'escalated'|'critical'){
 const ctx=ensureContext()
 if(!ctx)return
 try{
  const now=ctx.currentTime
  const notes=
   kind==='accepted'?[[523.25,0,0.12],[659.25,0.11,0.14],[783.99,0.22,0.2]]:
   kind==='escalated'?[[440,0,0.12],[554.37,0.13,0.18]]:
   kind==='critical'?[[880,0,0.12],[660,0.14,0.12],[880,0.28,0.16]]:
   [[587.33,0,0.1],[783.99,0.11,0.16]]
  for(const [freq,offset,dur] of notes){
   const osc=ctx.createOscillator()
   const gain=ctx.createGain()
   osc.type=kind==='critical'?'sawtooth':'sine'
   osc.frequency.setValueAtTime(freq,now+offset)
   gain.gain.setValueAtTime(0.001,now+offset)
   gain.gain.exponentialRampToValueAtTime(0.08,now+offset+0.02)
   gain.gain.exponentialRampToValueAtTime(0.001,now+offset+dur)
   osc.connect(gain)
   gain.connect(ctx.destination)
   osc.start(now+offset)
   osc.stop(now+offset+dur+0.02)
  }
 }catch{/* ignore browser audio policy errors */}
}
