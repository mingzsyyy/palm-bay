// Velocities are in the player's horizontal frame, independent of the view bob.
// Integrating the exponential gives the same acceleration over uneven frames.
const clamp01=x=>Math.max(0,Math.min(1,x))
const damp=(x,target,rate,dt)=>target+(x-target)*Math.exp(-rate*dt)
export function stride(reduce=false){
 let forward,side,phase,load,run,bank,nod,tap,wasSpeed
 const view={rise:0,sway:0,roll:0,pitch:0,fov:0}
 function reset(){
  forward=side=load=run=bank=nod=wasSpeed=0
  phase=.45;tap=null
  for(const name in view)view[name]=0
 }
 reset()
 function moving(){return !!(tap||forward||side||load||run||bank||nod)}
 function push(f,l,sprint){tap={f,l,sprint,left:.078}}
 function drive(dt,f,l,sprint){
  let dz=0,dx=0
  function integrate(t,a,b,quick){
   const speed=(quick?5.46:2.68)/Math.max(1,Math.hypot(a,b))
   const rate=a||b?11.7:18.5
   const F=damp(forward,speed*a,rate,t),S=damp(side,speed*b,rate,t)
   dz+=a*speed*t+(forward-F)/rate
   dx+=b*speed*t+(side-S)/rate
   forward=Math.abs(F)<.002?0:F;side=Math.abs(S)<.002?0:S
  }
  if(f||l)tap=null
  if(tap){
   const t=Math.min(tap.left,dt)
   integrate(t,tap.f,tap.l,tap.sprint);dt-=t;tap.left-=t
   if(tap.left<=0)tap=null
  }
  if(dt>0)integrate(dt,f,l,sprint)
  return [dz,dx]
 }
 // Use the displacement *after* collision resolution. No footsteps against a wall.
 function step(dt,distance,strafe){
  if(dt<=0)return false
  const speed=Math.min(5.46,distance/dt)
  const fast=clamp01((speed-2.68)/2.78),weight=clamp01(speed/2.68)
  const settle=(v,target,rate)=>{
   const value=damp(v,target,rate,dt)
   return Math.abs(value)<.0008?0:value
  }
  load=settle(load,weight,14);run=settle(run,fast,7)
  bank=settle(bank,Math.max(-1,Math.min(1,strafe/(dt*3.2))),10)
  nod=settle(nod,Math.max(-1,Math.min(1,(speed-wasSpeed)/Math.max(.001,dt*22))),12)
  wasSpeed=speed
  const before=Math.floor(phase/Math.PI)
  phase+=distance*Math.PI/(.837+.24*weight+.53*fast)
  const strike=Math.floor(phase/Math.PI)>before
  phase%=Math.PI*2
  if(!reduce){
   const stride=Math.sin(phase),double=2*phase
   view.rise=load*(-Math.cos(double)*(.013+.006*run)+.0016*Math.sin(double*2))
   view.sway=load*stride*(.013+.005*run)
   view.roll=load*Math.sin(phase+.4)*(.0024+.002*run)-.006*bank
   view.pitch=load*Math.sin(double-.9)*.0018-.004*nod
   view.fov=run*3.5
  }
  return strike
 }
 return {drive,step,push,reset,moving,view}
}

// When a host refuses pointer lock, the last few pixels become a turn zone.
// The inner boundary has zero slope so approaching it doesn't cause a jump.
export function edgeTurn(x,size,band){
 const t=clamp01(1-Math.min(x,size-x-1)/band)
 return (x<size/2?1:-1)*t*t*(3-2*t)
}

// Pointer lock reports relative motion. Without it, integrate the turn rate
// every frame, including frames where the cursor can't travel any farther.
export function mouseLook(){
 let previous=null,horizontal=0,vertical=0
 const reset=()=>{previous=null;horizontal=vertical=0}
 function sample(e,rect){
  if(!rect){reset();return [e.movementX,e.movementY]}
  const {left,top,width,height}=rect,x=e.clientX-left,y=e.clientY-top
  const dx=previous?x-previous.x:0,dy=previous?y-previous.y:0
  previous={x,y}
  horizontal=edgeTurn(x,width,Math.min(60,width*.04))
  vertical=edgeTurn(y,height,Math.min(36,height*.039))
  return [dx,dy]
 }
 function leave(e,rect){
  // Embedded views may end before the desktop does. Keep a horizontal turn
  // when crossing that boundary, but never carry a stale delta into re-entry.
  const moving=previous!==null
  reset()
  if(moving&&!e.relatedTarget){
   const x=e.clientX-rect.left
   if(x<=1||x>=rect.width-2)horizontal=x<=1?1:-1
  }
 }
 return {reset,sample,leave,active:()=>!!(horizontal||vertical),yaw:dt=>horizontal*dt*2.31,pitch:dt=>vertical*dt*1.28}
}

// The arc is in world metres, not an animation relative to the ground. A
// descending stair stretches the flight, a rising one catches the feet early.
export function jumpMotion(){
 let y=0,v=0,air=false,settle=0
 return {
  get airborne(){return air},
  get active(){return air||settle>0},
  launch(base){
   if(air||settle>.085)return false
   y=base;v=4.55;air=true;settle=0
   return true
  },
  advance(dt,base,limit){
   if(air){
    const n=Math.max(1,Math.ceil(dt*100)),t=dt/n
    for(let i=0;i<n;i++){
     y+=(v-8.9*t)*t;v-=17.8*t
     if(y>base+limit){y=base+limit;v=Math.min(0,v)}
     if(y<=base&&v<=0){air=false;settle=.17;break}
    }
    if(air)return Math.max(base,y)
   }else settle=Math.max(0,settle-dt)
   const s=settle/.17
   return base-.082*s*Math.sin(Math.PI*s)
  },
  reset(){air=false;y=v=settle=0}
 }
}
