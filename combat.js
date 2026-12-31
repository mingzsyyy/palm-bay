import * as T from 'three'
import {workshop} from './arsenal.js'
import {deployment,trace} from './patrol.js'
import {bank} from './fx-bank.js'

const tuning=[
 // hit points, movement speed, alert distance, damage, warning, recovery
 [3,1.41,17,10,1.04,2.15],[2,2.12,16,8,.83,1.94],
 [6,.86,19,17,1.48,2.93],[3,1.84,18,9,1.12,2.32]
]
let decoded
function soundKit(audio){
 const {ctx,main}=audio.channel(),voices=new Set()
 const output=ctx.createGain();output.connect(main)
 decoded??=Object.fromEntries(Object.entries(bank).map(([key,uri])=>[key,fetch(uri).then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b)).catch(e=>{console.warn('音效加载失败',key,e)})]))
 let disposed=false,breath,muted=false,lastLevel=-1
 function play(key,gain,rate=1,pan=0){
  if(!audio.enabled()||disposed)return
  decoded[key].then(buf=>{
   if(!buf||disposed||!audio.enabled())return
   const src=ctx.createBufferSource(),volume=ctx.createGain(),stereo=ctx.createStereoPanner()
   src.buffer=buf;src.playbackRate.value=rate;volume.gain.value=gain
   stereo.pan.value=Math.max(-1,Math.min(1,pan))
   src.connect(volume).connect(stereo).connect(output)
   src.onended=()=>{src.disconnect();volume.disconnect();stereo.disconnect();voices.delete(src)}
   voices.add(src);src.start()
  })
 }
 decoded.pant.then(buf=>{
  if(!buf||disposed)return
  const src=ctx.createBufferSource()
  breath=ctx.createGain();breath.gain.value=0
  src.buffer=buf;src.loop=true;src.connect(breath).connect(output)
  voices.add(src);src.start()
 })
 return {play,update(level,paused){
  if(muted!==paused){
   muted=paused;output.gain.setTargetAtTime(paused?0:1,ctx.currentTime,.06)
  }
  if(breath&&Math.abs(lastLevel-level)>.008){
   lastLevel=level;breath.gain.setTargetAtTime(.176*level,ctx.currentTime,.22)
  }
 },close(){disposed=true;for(const s of voices)s.stop();output.disconnect()}}
}

const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
const damp=(a,b,s,dt)=>a+(b-a)*(1-Math.exp(-s*dt))
function ease(v){v=clamp(v,0,1);return v*v*(3-2*v)}
function orient(e,target,dt){
 const d=target-e.root.rotation.y
 e.root.rotation.y+=Math.atan2(Math.sin(d),Math.cos(d))*(e.facing?1-Math.exp(-dt*7.6):1)
 e.facing=true
}
// Solve the two segments from the requested ground contact and swing height.
// Heel travel follows distance covered rather than the frame clock.
function gaitPose(e,dt,time,dx,dz,aim){
 const pace=dt>0?Math.hypot(dx,dz)/dt:0
 e.speed=damp(e.speed,Math.min(1,pace*.69),12,dt)
 const heading=e.root.rotation.y,c=Math.cos(heading),s=Math.sin(heading)
 if(dx*dx+dz*dz>1e-9){
  const n=Math.max(.0001,Math.hypot(dx,dz))
  e.forward=damp(e.forward,(dx*s+dz*c)/n,13,dt)
  e.side=damp(e.side,(dx*c-dz*s)/n,13,dt)
 }
 const run=e.speed,breath=Math.sin(time*(1.91+e.type*.13)+e.id*1.56)
 const wave=Math.cos(e.phase),hit=e.stun/.255,flinch=Math.sin(hit*Math.PI)*Math.sqrt(hit)
 const alert=e.alert?1:0
 e.raise=damp(e.raise,alert,7,dt)
 const stagger=(e.id%2?1:-1)
 const weight=(.013*breath+stagger*.017)*(1-run)+.033*run*wave
 const height=.984-.026*run+.018*run*Math.cos(2*e.phase)-.033*flinch-.012*e.raise+.004*breath
 e.root.position.set(e.x,e.y+height*e.size,e.z)
 for(let j=0;j<2;j++){
  const sign=j*2-1,load=sign*Math.sin(e.phase),swing=Math.max(0,sign*wave)
  const step=load*run*.261
  const reach=.116*stagger*sign*(1-run)+e.forward*step
  const spread=sign*(.075+.018*alert)+e.side*step-weight
  const lift=run*.155*swing*swing
  const drop=height-.07-.078-lift
  const a=.435,b=.437,d=clamp(Math.hypot(drop,reach,spread),.37,a+b-.001)
  const bend=Math.acos(clamp((d*d-a*a-b*b)/(2*a*b),-1,1))
  e.legs[j].position.x=sign*.096+weight
  e.legs[j].rotation.set(-Math.atan2(reach,drop)-bend*.5,sign*.106,Math.atan2(spread,drop),'ZXY')
  e.knees[j].rotation.x=bend
  e.feet[j].rotation.set(-e.legs[j].rotation.x-bend+.31*run*swing*load,0,-e.legs[j].rotation.z)
 }
 const lean=.059+.085*run+.022*breath
 e.torso.position.x=weight
 e.torso.rotation.set(lean-.26*flinch-.53*e.shot,.093*run*Math.sin(e.phase)+stagger*.077+.26*e.side*run+e.hitSide*.29*flinch,-weight*.9+e.hitSide*.21*flinch)
 e.arms.rotation.set((1-e.raise)*(.73+.1*breath)+e.raise*aim-lean+.032*breath-.92*e.shot+.26*flinch,-e.torso.rotation.y*.88,-e.torso.rotation.z*.65)
 e.head.rotation.set(-lean*.8+aim*.58-.32*flinch,-e.torso.rotation.y+(1-e.raise)*.5*Math.sin(.79*time+e.id),.042*breath+flinch*e.hitSide*.15)
 e.signal.position.set(0,.004,.677).applyQuaternion(e.arms.quaternion).add(e.arms.position).applyQuaternion(e.torso.quaternion).add(e.torso.position)
 e.shadow.position.set(e.x,e.y+.014,e.z);e.shadow.rotation.z=heading
 e.signal.visible=e.wind>0||e.shot>.07
}
// Stagger, knee buckle, shoulder impact and a short settling phase.
function collapse(e,dt,audio){
 const prev=e.death
 e.death=Math.max(0,prev-dt)
 const time=2.45-e.death
 if(prev>1.74&&e.death<=1.74)audio.cue('fall')
 const side=e.hitSide,back=e.id%3!==1
 const fold=ease(time/.45),tip=ease((time-.16)/.57),land=ease((time-.56)/.24)
 const recoil=Math.sin(Math.PI*ease(time/.26)),bounce=Math.sin(Math.PI*ease((time-.735)/.173))
 const angle=back?-1:1
 e.signal.visible=false
 e.root.position.y=e.y+e.size*(.974-.396*fold-.429*tip+.034*bounce)
 e.root.rotation.x=angle*(tip*1.50-.066*bounce)
 e.root.rotation.z=side*(.21*fold+.26*tip-.38*land)
 e.torso.rotation.set(-.34*recoil+.36*fold-.34*land,side*(.23*fold-.14*tip),.137*side*fold)
 e.arms.rotation.set(.3*recoil+.88*fold+(back?.13:-1.92)*land,.67*side*tip,.24*side*land)
 e.head.rotation.set(.19*fold-.42*recoil-.16*land,side*.9*tip,side*.11)
 for(let j=0;j<2;j++){
  const k=j===0?-1:1
  // Express the feet in the pelvis yaw frame. Solve from the hip
  // back to the ground instead of rotating the shins through the pavement.
  const leg=e.legs[j],shin=e.knees[j],foot=e.feet[j]
  const bodyPitch=e.root.rotation.x,roll=e.root.rotation.z
  const hipY=(e.root.position.y-e.y)/e.size+Math.cos(bodyPitch)*(leg.position.y*Math.cos(roll)+leg.position.x*Math.sin(roll))
  const step=clamp(.118*k*side*(1-fold)-angle*(.29*fold+.547*tip),-.84,.84)
  const drop=Math.max(.015,hipY-.078)
  const bend=Math.acos(clamp((drop*drop+step*step-.3802)/.3802,-1,1))
  let thigh=-Math.atan2(step,drop)-bend*.5
  if(!back)thigh=Math.max(thigh,Math.acos(clamp((hipY-.097)/.435,0,1)))
  const kneeY=hipY-.435*Math.cos(thigh)
  const minimum=Math.acos(clamp((kneeY-.078)/.437,-1,1))
  const calf=(thigh+bend<0?-1:1)*Math.max(minimum,Math.abs(thigh+bend))
  leg.rotation.set(thigh-bodyPitch,k*.03,k*(.075+.12*tip)-roll)
  shin.rotation.x=calf-thigh
  foot.rotation.set(-calf*(1-(back?.92:.07)*land),k*.08,-k*.072)
 }
 e.shadow.scale.set(1,1+tip*.85,1)
 if(!e.death)e.root.visible=e.shadow.visible=false
}

export function operation({game,support,position,view,audio,held,ctx}){
 const kit=workshop(),gun=kit.handgun(),fx=soundKit(audio),camera=view.camera
 const field=new T.Group(),enemies=[],anchors=deployment(game,support)
 ctx.hostiles=enemies
 const hud=document.createElement('div')
 hud.id='operation'
 hud.innerHTML='<div class="visor"></div><div class="bearing"></div><div class="reticle"></div><div class="combatStats"><span>HP　<b></b></span><meter min="0" max="100"></meter><em>PB–9　<strong>∞</strong></em></div><div class="radio"></div><div class="outcome" hidden><strong></strong><small>R　重新行动　　 X　退出游戏</small></div>'
 document.getElementById('playPanel').append(hud)
 const find=k=>hud.querySelector(k),hp=find('b'),gauge=find('meter'),veil=find('.visor'),bearing=find('.bearing'),cross=find('.reticle'),caption=find('.radio'),result=find('.outcome')
 const cameraDir=new T.Vector3(),end=new T.Vector3(),to=new T.Vector3(),start=new T.Vector3()
 const ray=new T.Ray(),sphere=new T.Sphere(),hit=new T.Vector3(),axis=new T.Vector3(0,0,1)
 const flash=kit.tracer()
 // A single dynamic buffer carries a brief cone of dust or incandescent flecks.
 const bits=16,trail=new Float32Array(bits*6),rgb=new Float32Array(bits*6),paths=[]
 const spray=new T.BufferGeometry()
 spray.setAttribute('position',new T.BufferAttribute(trail,3).setUsage(T.DynamicDrawUsage))
 spray.setAttribute('color',new T.BufferAttribute(rgb,3))
 const sparks=new T.LineSegments(spray,new T.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 sparks.frustumCulled=false
 let lifetime=0
 function impact(point,hard){
  sparks.position.copy(point)
  lifetime=burst=hard?.24:.175
  for(let j=0;j<bits;j++){
   const a=j*2.39996+Math.random()*.6,r=(.6+Math.random()*2.3)*(hard?1:.58)
   paths[j]=new T.Vector3(Math.cos(a)*r,Math.sin(a)*r+.73,Math.random()*2-1)
   paths[j].addScaledVector(cameraDir,-.93)
   rgb.set(hard?[1,.77,.29,1,.25,.02]:[1,.82,.54,.48,.24,.13],j*6)
  }
  spray.attributes.color.needsUpdate=true
 }
 function scatter(dt){
  if(burst<=0){sparks.visible=false;return}
  const t=lifetime-burst+.014
  for(let i=0;i<bits;i++){
   const v=paths[i],j=i*6,q=t+(.014+.009*(i%4))*burst/lifetime
   trail[j]=v.x*t;trail[j+1]=v.y*t-3.7*t*t;trail[j+2]=v.z*t
   trail[j+3]=v.x*q;trail[j+4]=v.y*q-3.7*q*q;trail[j+5]=v.z*q
  }
  spray.attributes.position.needsUpdate=true
  sparks.visible=true;sparks.material.opacity=burst/lifetime;burst-=dt
 }
 field.add(flash,sparks)
 const shadows=new T.ShaderMaterial({transparent:true,depthWrite:false,
  vertexShader:`varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 q;void main(){
   vec2 p=vec2(abs(q.x)-.32,q.y-sign(q.x)*.175);
   float a=.57*exp(-dot(p,p)*17.)+.36*max(0.,1.-dot(q,q));
   gl_FragColor=vec4(.012,.045,.073,a);
  }`})
 const disc=new T.CircleGeometry(.56,24)
 for(const [id,p] of anchors.entries()){
  const rig=kit.enemy(p.type,enemies.filter(e=>e.anchor.type===p.type).length),shadow=new T.Mesh(disc,shadows)
  shadow.rotation.x=-Math.PI/2
  field.add(rig.root,shadow)
  enemies.push({...rig,anchor:p,shadow,id})
 }
 // Register only after the rig subtrees, shadows and transient FX exist.
 // The stationary pass draws layer 4. Registering an empty group made
 // every child drop out of that pass on the second still frame.
 view.encounter({field,gun})
 let idle=0,clock=0,health=100,done='',delay=0,kick=0,stamina=0,bob=0,sting=0,beam=0,burst=0,notice=0
 let incoming=0,armed=false,pain=0,radio=0,ready=false,hitAt=-9,lastX=0,lastZ=0
 function say(text,seconds=1.8){caption.textContent=text;notice=seconds}
 let sight=0,raise=0
 // A patrol has a fixed heading per leg. Phase only runs the feet.
 function planLeg(e){
  const home=Math.hypot(e.x-e.anchor.x,e.z-e.anchor.z)
  const heading=e.id*1.72+e.leg*.936
  for(let i=0;i<8;i++){
   const back=i===0&&home>1.75
   const a=back?Math.atan2(e.anchor.x-e.x,e.anchor.z-e.z):heading+2.39996*i
   const length=back?home:2.8+.68*((e.id+e.leg+i)%4)
   const u=Math.sin(a),w=Math.cos(a)
   let y=e.y,reach=0
   // Sample the actual walkable corridor instead of a radius around a prop.
   for(let d=.22;d<=length;d+=.22){
    const x=e.x+d*u,z=e.z+d*w
    if((x-e.anchor.x)**2+(z-e.anchor.z)**2>42)break
    const foot=game.test(x,z,y)
    if(!foot||foot.indoors)break
    reach=d;y=foot.y
   }
   if(reach<1.32)continue
   e.goalX=e.x+reach*u;e.goalZ=e.z+reach*w;e.leg++
   return true
  }
  e.leg++;e.rest=1.85
  return false
 }
 function settle(e,wait){
  e.goalX=e.goalZ=null;e.rest=wait
 }
 function patrol(e,dt){
  if(e.rest>0){e.rest-=dt;return}
  if(e.goalX===null&&!planLeg(e))return
  const x=e.goalX-e.x,z=e.goalZ-e.z,d=Math.hypot(x,z)
  if(d<.09){settle(e,1.35+.28*(e.id%5));return}
  const target=Math.atan2(x,z)
  orient(e,target,dt)
  if(Math.cos(e.root.rotation.y-target)<.75)return
  const stride=Math.min(d,dt*Math.min(1.14,tuning[e.type][1])*Math.min(1,d/.47))
  if(!tryStep(e,x*stride/d,z*stride/d))settle(e,1.25)
 }
 function tryStep(e,mx,mz){
  const x=e.x+mx,z=e.z+mz
  if((e.anchor.x-x)**2+(e.anchor.z-z)**2>7.8**2)return false
  const next=game.test(x,z,e.y)
  if(!next||next.indoors||enemies.some(o=>o!==e&&o.hp&&(o.x-x)**2+(o.z-z)**2<1.08**2))return false
  e.x=x;e.z=z;e.y=next.y;e.phase+=Math.hypot(mx,mz)*(e.type===1?4.28:5.27)
  return true
 }
 function reset(){
  sight=raise=0;held.delete('MouseAim')
  idle=clock=delay=kick=stamina=bob=sting=beam=burst=pain=radio=0
  gun.reset();armed=false;ready=false;done='';health=100;hitAt=-9;held.clear()
  result.hidden=true;hud.classList.remove('ended')
  for(const e of enemies){
   Object.assign(e,e.anchor,{hp:tuning[e.anchor.type][0],death:0,phase:e.id*.67,alert:false,check:0,cool:1.6+e.id*.079,wind:0,dir:1,stun:0,shot:0,speed:0,side:0,forward:1,raise:0,hitSide:1,facing:false})
   e.root.visible=e.shadow.visible=true;e.shadow.scale.set(1,1,1)
   e.root.scale.setScalar(e.size);e.root.rotation.set(0,0,0);e.shadow.visible=true
   e.torso.rotation.set(0,0,0)
   e.leg=0;e.dodge=0;settle(e,.21*(e.id%7))
   e.root.rotation.y=e.id*1.72
   gaitPose(e,0,0,0,0,0)
  }
  say('清除全岛巡逻兵　·　M 查看敌人位置',4.4)
 }
 reset()
 function finish(won){
  done=won?'行动完成　·　全岛已清除':'行动失败'
  held.clear();result.hidden=false;find('.outcome strong').textContent=done
  hud.classList.add('ended');notice=0
  audio.cue(won?'visit':'chair')
 }
 function fire(){
  if(done||delay>0)return
  gun.fire();armed=true;delay=.177;kick=1;fx.play('gun',.61,.96+Math.random()*.08)
  camera.getWorldDirection(cameraDir);ray.set(camera.position,cameraDir)
  let nearest=86,target=null,damage=1
  for(const e of enemies){
   if(e.hp<=0)continue
   for(const [height,r,points] of [[.568,.16,3],[.229,e.type===2?.281:.25,1],[-.072,.227,1],[-.417,.21,1],[-.76,.188,1]]){
    sphere.center.copy(e.root.position);sphere.center.y+=height*e.size
    sphere.radius=r*e.size
    if(!ray.intersectSphere(sphere,hit))continue
    const distance=hit.distanceTo(ray.origin)
    if(distance<nearest){nearest=distance;target=e;damage=points}
   }
  }
  ray.at(nearest,end)
  const fraction=trace(game,ray.origin,end)
  if(fraction<1||!target){
   if(fraction<1){
    impact(ray.at(nearest*fraction,end),true)
    fx.play('impact',.13,.78+Math.random()*.44)
   }
   return
  }
  const e=target
  e.hp=Math.max(0,e.hp-damage);e.hitSide=target.id%2?1:-1;e.stun=.255;e.wind=0;e.cool=Math.max(e.cool,.44)
  impact(end,false)
  sting=.17;cross.classList.toggle('kill',!e.hp)
  audio.cue('body')
  fx.play('grunt',e.hp?.12:.21,.8+e.type*.092+Math.random()*.09)
  if(!e.hp){
   e.death=2.45
   if(enemies.every(o=>o.hp===0))finish(true)
  }
 }
 function attack(e,damage){
  e.shot=.13;start.copy(e.signal.position).multiplyScalar(e.size).applyQuaternion(e.root.quaternion).add(e.root.position)
  end.copy(e.lock)
  if(trace(game,start,end)<1)return
  const len=start.distanceTo(end)
  flash.position.lerpVectors(start,end,.5)
  flash.quaternion.setFromUnitVectors(axis,to.subVectors(end,start).normalize())
  flash.scale.z=len;beam=.086
  camera.getWorldDirection(cameraDir)
  const yaw=Math.atan2(cameraDir.x,cameraDir.z)
  const source=Math.atan2(start.x-position.x,start.z-position.z)
  fx.play('gun',.25,.65+e.type*.078,Math.sin(yaw-source)*.82)
  if(end.distanceTo(position)>.98||pain>.16)return
  incoming=source;health=Math.max(0,health-damage);hitAt=clock;pain=.36
  fx.play('grunt',.27,.87+Math.random()*.22)
  if(!health)finish(false)
 }
 function advance(e,dt){
  if(!e.hp){
   if(e.death>0)collapse(e,dt,audio)
   return
  }
  const [,speed,radius,damage,warn,cool]=tuning[e.type]
  const dx=position.x-e.x,dz=position.z-e.z,d=Math.max(.01,Math.hypot(dx,dz))
  const h=.978*e.size
  e.shot=Math.max(0,e.shot-dt)
  e.check-=dt;e.cool-=dt;e.stun=Math.max(0,e.stun-dt)
  if(e.check<=0){
   e.check=.139+.017*(e.id%4)
   const seen=d<radius&&Math.abs(position.y-e.y)<5&&trace(game,start.set(e.x,e.y+h+.34*e.size,e.z),position)===1
   if(!e.alert&&seen&&radio<=0&&clock>1.2){
    fx.play('call',.34);radio=10
    say('敌方通讯　·　发现目标',1.25)
   }
   if(e.alert&&!seen)settle(e,.55)
   e.alert=seen
   if(!seen)e.wind=0
  }
  const fromX=e.x,fromZ=e.z
  if(!e.facing)e.raise=e.alert?1:0
  if(e.alert){
   orient(e,Math.atan2(dx,dz),dt)
   if(e.wind>0){
    e.wind-=dt
    if(e.wind<=0){e.wind=0;attack(e,damage);e.cool=cool}
   }else if(!e.stun&&e.cool<=0){
    e.wind=warn;e.lock=position.clone()
   }
  }
  if(!e.facing)orient(e,e.id*1.72,0)
  e.dodge=Math.max(0,e.dodge-dt)
  if(!e.wind&&!e.stun&&d>2.75&&clock>2.45&&dt>0){
   if(!e.alert)patrol(e,dt)
   else if(!e.dodge){
    const side=e.dir*(e.type===1?.91:.47),forward=d>6?.86:.03
    const step=dt*speed/(d*Math.max(1,Math.hypot(side,forward)))
    if(!tryStep(e,step*(dx*forward+dz*side),step*(dz*forward-dx*side))){
     e.dir*=-1;e.dodge=.45
    }
   }
  }
  const mx=e.x-fromX,mz=e.z-fromZ
  const aim=clamp(Math.atan2(e.y+h+.36-position.y,d),-.4,.4)
  gaitPose(e,dt,idle,mx,mz,aim)
  e.signal.scale.setScalar(e.shot>.07?3.3:.43+(1-e.wind/warn)*.95)
 }
 function tick(dt,paused){
  const move=Math.hypot(position.x-lastX,position.z-lastZ)
  lastX=position.x;lastZ=position.z
  if(paused||done){held.delete('MouseAim');raise=0}
  const aiming=held.has('MouseAim')
  raise=clamp(raise+dt*(aiming?5.9:-7.2),0,1)
  sight=raise*raise*(3-2*raise)
  hud.classList.toggle('aimed',sight>.87)
  const running=!aiming&&(held.has('ShiftLeft')||held.has('ShiftRight'))&&move>.005&&move<1.5
  if(!paused&&!done){
   if(!armed&&move>.001&&move<1.5)armed=true
   idle+=dt
   if(armed)clock+=dt
   delay-=dt;radio-=dt;notice-=dt
   if(!ready&&audio.enabled()){ready=true;fx.play('rush',.28)}
   stamina=Math.max(0,Math.min(1,stamina+(running?dt*.41:-dt*.27)))
   bob+=(Math.min(1,move/Math.max(.01,dt*3))-bob)*Math.min(1,dt*9)
   if(clock-hitAt>5)health=Math.min(100,health+dt*6)
   for(const e of enemies){advance(e,armed?dt:0);if(done)break}
  }else if(done)for(const e of enemies)if(!e.hp)advance(e,dt)
  fx.update(stamina,paused||!!done)
  pain=Math.max(0,pain-dt);sting=Math.max(0,sting-dt);kick*=Math.exp(-dt*10)
  beam-=dt;flash.visible=beam>0;scatter(dt)
  veil.style.opacity=String(Math.min(1,pain*2.6))
  bearing.hidden=!pain||paused||!!done
  if(!bearing.hidden){
   camera.getWorldDirection(cameraDir)
   bearing.style.transform='translate(-50%,-50%) rotate('+(Math.atan2(cameraDir.x,cameraDir.z)-incoming)+'rad)'
   bearing.style.opacity=String(Math.min(1,pain*5))
  }
  cross.classList.toggle('hit',sting>0);cross.hidden=paused||!!done
  gun.update(camera.aspect,idle,dt,bob,paused,camera,sight)
  gun.scene.visible=!done&&!paused
  const text=String(Math.ceil(health))
  if(hp.textContent!==text){hp.textContent=text;gauge.value=health;hud.classList.toggle('low',health<33)}
  caption.hidden=notice<=0||paused||!!done
  return !paused
 }
 return {tick,fire,reset,sight:()=>sight,recoil:()=>kick*(.017-.008*sight),ended:()=>!!done,
  occupied:(x,z)=>enemies.some(e=>e.hp&&Math.hypot(e.x-x,e.z-z)<.643),
  close(){view.encounter(null);spray.dispose();sparks.material.dispose();gun.dispose();kit.dispose();disc.dispose();shadows.dispose();fx.close();hud.remove();delete ctx.hostiles}}
}
