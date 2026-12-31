import recording from './rain.js'
// Light Rain, soundrecorder7, Freesound 167034, CC0 1.0. See 音效来源.md.
// Crossfade in decoded PCM. Preserve the recorded stereo field and drop transients.
export function seamless(ctx,recording){
 const fade=Math.min(Math.round(recording.sampleRate*1.47),recording.length>>2)
 const length=recording.length-fade
 const out=ctx.createBuffer(recording.numberOfChannels,length,recording.sampleRate)
 for(let i=0;i<recording.numberOfChannels;i++){
  const x=recording.getChannelData(i),y=out.getChannelData(i)
  y.set(x.subarray(fade))
  for(let j=0;j<fade;j++){
   const a=(j+.5)/fade*Math.PI*.5
   y[length-fade+j]=x[length+j]*Math.cos(a)+x[j]*Math.sin(a)
  }
 }
 return out
}
export function makeSound(button,environment){
 const ctx=new AudioContext(),main=ctx.createGain(),rain=ctx.createGain(),muffle=ctx.createBiquadFilter()
 main.gain.value=.74;main.connect(ctx.destination)
 muffle.type='lowpass';muffle.Q.value=.54;muffle.frequency.value=12600
 rain.gain.value=0;muffle.connect(rain).connect(main)
 let active=false,rainReady=false,loading=false
 function level(){
  if(!active)return
  const {weather,indoors,wind}=environment()
  const t=ctx.currentTime
  const damp=indoors?.245:1
  rain.gain.setTargetAtTime((weather>1?3.45:weather?1.98:0)*damp*(wind?1:.95),t,.24)
  muffle.frequency.setTargetAtTime(indoors?1390:weather>1?14200:10500,t,.2)
 }
 async function init(){
  if(loading||rainReady)return
  loading=true
  try{
   const res=await fetch(recording)
   if(!res.ok)throw Error('rain HTTP '+res.status)
   const audio=await ctx.decodeAudioData(await res.arrayBuffer())
   const s=ctx.createBufferSource()
   s.buffer=seamless(ctx,audio);s.loop=true;s.connect(muffle);s.start()
   rainReady=true;level()
  }catch(e){console.warn('雨声素材加载失败',e)}
  finally{loading=false}
 }
 const texture=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
 const data=texture.getChannelData(0)
 for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
 // Mechanical cues, footsteps and fabric are synthesized per action.
 function hit(freq,to,duration,volume,delay=0,noise=false,side=0){
  const time=ctx.currentTime+delay,src=noise?ctx.createBufferSource():ctx.createOscillator()
  const amp=ctx.createGain(),pan=ctx.createStereoPanner()
  pan.pan.value=side
  let rate
  if(noise){
   src.buffer=texture
   const filter=ctx.createBiquadFilter()
   filter.type='bandpass';filter.Q.value=.85;rate=filter.frequency
   src.connect(filter).connect(amp)
  }else{rate=src.frequency;src.connect(amp)}
  rate.setValueAtTime(freq,time);rate.exponentialRampToValueAtTime(to,time+duration)
  amp.gain.setValueAtTime(.00001,time);amp.gain.exponentialRampToValueAtTime(volume,time+.006)
  amp.gain.exponentialRampToValueAtTime(.00001,time+duration)
  amp.connect(pan).connect(main)
  src.start(time,noise?Math.random()*.15:0);src.stop(time+duration+.01)
  src.onended=()=>{src.disconnect();amp.disconnect();pan.disconnect()}
 }
 let foot=1
 function cue(type,kind=''){
  if(!active||ctx.state!=='running')return
  if(type==='body'){
   // Damped low transient, followed by a short, broad cloth rustle.
   const r=.87+Math.random()*.22
   hit(138*r,46,.158,.29)
   hit(357*r,94,.145,.72,.001,true)
   hit(928*r,286,.113,.39,.007,true)
   hit(1420*r,377,.162,.141,.024,true)
   return
  }
  if(type==='fall'){
   hit(104,42,.263,.174);hit(222,66,.251,.46,.012,true)
   hit(848,156,.234,.179,.021,true)
   return
  }
  if(type==='step'){
   const plank=/梯|桥|栈|廊|平台|木/.test(kind),inside=environment().indoors
   const a=.91+.2*Math.random(),pan=(foot*=-1)*.17
   hit((plank?176:119)*a,66,.147,.033,0,false,pan)
   hit(plank?517:inside?966:713,257,.181,.12,.014,true,pan)
   if(!inside&&environment().weather)hit(3020*a,1071,.19,.038,.067,true,pan)
   if(plank)hit(377*a,295,.155,.013,.048,false,pan)
  }else if(type==='door'||type==='shut'){
   hit(1670,430,.12,.16,0,true);hit(124,87,.35,.036,.04)
   hit(449,187,.17,.058,.375);hit(910,210,.18,.17,.388,true)
   if(kind==='slide')hit(526,1690,.58,.069,.018,true)
   if(kind==='roller')for(let i=0;i<8;i++)hit(371,140,.124,.15,i*.06,true)
  }else if(type==='switch'){hit(1983,545,.09,.155,0,true);hit(470,225,.066,.062,.041)}
  else if(type==='chair'){hit(764,218,.437,.103,0,true);hit(218,152,.206,.023,.029)}
  else if(type==='rung'){hit(478,410,.195,.031);hit(1267,1062,.155,.01);hit(973,265,.15,.11,.01,true)}
  else if(type==='vend'){
   hit(1250,1242,.14,.031);hit(132,224,.76,.03,.16);hit(533,183,.72,.11,.15,true)
   for(let i=0;i<4;i++){hit(572-i*33,239,.13,.06,.57+i*.081);hit(1497,300,.18,.132,.61+i*.079,true)}
  }else if(type==='drink'){
   hit(2010,695,.095,.068);hit(4921,1768,.64,.097,.014,true)
   hit(481,198,.132,.049,.32);hit(373,196,.142,.04,.53)
  }else if(type==='take')hit(675,411,.115,.043)
  else hit(1109,780,.079,.021)
 }
 async function set(enabled){
  active=enabled
  if(enabled){
   init()
   await ctx.resume()
  }else await ctx.suspend()
  level()
  button.textContent=active?'原声开':'开启原声'
  button.setAttribute('aria-pressed',String(active))
 }
 setInterval(level,250)
 document.addEventListener('pointerdown',e=>{if(e.target.closest('button,input,select,summary'))cue('tap')},true)
 return {ctx,main,cue,set,enabled:()=>active}
}
