import {operation} from './combat.js'
import {activities} from './activities.js'
import {panel,dispense} from './excursion.js'
import {playWorld,waypoints} from './play.js'

export function journey({ctx,support,view,position,pose,setPose,held,canvas,audio,aim,stop,jump,launch}){
 const game=playWorld(ctx.nodes,support,view.model())
 const A=activities(ctx.nodes,game,support),C=A.climb
 let circuit,seat,climb,current,flavor=null,hand=null,can,free=false,retired=false
 let paused=!document.hasFocus()||document.hidden
 let pendingUnlock=false,requesting=false,attempted=false,canAt=0,which=0,canItem=null
 const ui=panel(game,A,visit,order,audio,menu,{ctx,position,camera:view.camera,stop,reset:()=>visit(home)})
 const combat=operation({ctx,game,support,position,view,audio,held})
 const home=(ctx.arrival&&game.test(ctx.arrival.x,ctx.arrival.z,ctx.height(ctx.arrival.x,ctx.arrival.z))?ctx.arrival:null)||waypoints[ctx.destination]||game.spawn(game.stops.get(ctx.destination)||game.stops.get('solana_diner'))
 const onError=()=>{requesting=false;if(!retired)aim()}
 const onLock=()=>{
  requesting=false
  if(document.pointerLockElement===canvas){
   if(retired||paused||free||ui.open()||flavor!==null){release();return}
   pendingUnlock=false
  }
  else if(pendingUnlock)pendingUnlock=false
  else {held.clear();free=true}
  aim()
 }
 document.addEventListener('pointerlockchange',onLock)
 document.addEventListener('pointerlockerror',onError)
 function release(){
  if(document.pointerLockElement===canvas){pendingUnlock=true;document.exitPointerLock()}
 }
 function lock(){
  if(retired||ui.open()||flavor!==null)return
  canvas.focus({preventScroll:true})
  paused=!document.hasFocus()||document.hidden
  free=false
  if(paused)return
  // On embedded browsers without pointer lock we still use relative mouse
  // movement over the viewport. No button must be held to look around.
  if(!requesting&&document.pointerLockElement!==canvas&&canvas.requestPointerLock&&navigator.userActivation?.isActive!==false){
   attempted=true;requesting=true
   try{canvas.requestPointerLock()?.catch(onError)}catch{onError()}
  }
 }
 function menu(open){
  held.clear()
  if(open){flavor=null;release()}
  else lock()
  aim()
 }
 function goal(key,info){
  const first=!A.goals.has(key)
  A.goals.add(key)
  if(first&&A.goals.size===4)ui.toast('夜游完成　·　四项体验已集齐')
  else if(info)ui.toast(info)
 }
 function visit(p){
  ui.dismiss();seat=climb=null;flavor=null;held.clear()
  if(ui.open())ui.menu(false)
  else lock()
  setPose(p)
 }
 function order(index){
  if(flavor===null)return
  const q=current
  flavor=null
  if(q?.type!=='vend'||can||hand!==null)return
  which=index;canAt=0;canItem=q
  can=dispense(view.model(),q,index);can.frame(0)
  audio.cue('vend')
  const p=pose(),dx=q.x-position.x-.145*q.c+.508*q.s,dz=q.z-position.z+.145*q.s+.508*q.c
  setPose({...p,yaw:Math.atan2(dx,dz)*180/Math.PI,pitch:Math.atan2(q.y+.435-position.y,Math.hypot(dx,dz))*180/Math.PI})
  lock()
 }
 function stand(){
  const p=seat
  ui.dismiss()
  seat=null;held.clear()
  setPose(p);audio.cue('chair')
 }
 const beacon=ctx.nodes.find(n=>n.id==='beacon_lantern')
 const litFloors=new Set('solana_diner tidal_records bay_market palm_inn inn_upper loft_storey coral_cinema service_garage garage_store watch_room north_hall port_beacon'.split(' '))
 function flip(path,name){
  const on=A.off.has(path)
  view.switchLamp(path,on)
  if(on)A.off.delete(path);else A.off.add(path)
  audio.cue('switch');goal('switch',name+(on?'已开启':'已关闭'))
 }
 function action(){
  if(ui.open())return
  if(flavor!==null){order(flavor);return}
  if(climb){climb.pause=!climb.pause;aim();return}
  if(seat){stand();return}
  const q=current
  if(!q)return
  if(q.type==='door'){
   const d=q.d
   if(game.toggle(d,position.x,position.z))audio.cue(d.open?'door':'shut',d.n.id==='garage_door'?'roller':d.swing.length?'':'slide')
   else ui.toast('请先离开门槛')
  }else if(q.type==='seat'){
   seat=pose();held.clear()
   setPose(A.seat(q,position));audio.cue('chair');goal('sit','已坐下　·　按 E 或移动起身')
  }else if(q.type==='light'){
   flip(q.key,q.name)
  }else if(q.type==='ladder'||q.type==='descend'){
   const down=q.type==='descend'
   climb={t:down?1:0,dir:down?-1:1,pause:false,rung:-1}
   held.clear()
   setPose({...C.bottom,pitch:down?-44:42})
  }else if(q.type==='vend'){
   if(can&&canAt>=1){
    can.remove();can=null;canItem=null;hand=which;audio.cue('take')
    ui.toast('已取出汽水　·　按 F 饮用')
    view.doorChanged()
   }else if(!can&&hand===null){
    held.clear();flavor=0;release()
   }else if(hand!==null)ui.toast('按 F 喝掉手中的汽水')
  }
  aim()
 }
 function update(foot,yaw,pitch){
  const top=C?.above(position,foot.y)&&!climb
  circuit=top&&beacon?{key:'room:'+beacon.key,name:'引航灯'}:
   foot.indoors&&litFloors.has(foot.id)?{key:'room:'+foot.key,name:'室内灯'}:null
  const d=climb||seat||jump.airborne?null:A.choose(position,foot.y,yaw,pitch)
  if(flavor===null)current=d
  const at=top?'灯塔环廊':climb?'灯塔外梯':foot.indoors?game.locate(position.x,position.z,foot.y):null
  let prompt=''
  if(seat)prompt='E　起身'
  else if(climb)prompt='E　'+(climb.pause?'继续':'暂停')+'　·　'+Math.round(climb.t*100)+' %'
  else if(d){
   let verb={seat:'坐下',vend:hand!==null?'查看':can?canAt<1?'出货中…':'取出汽水':'选购汽水',light:A.off.has(d.key)?'开灯':'关灯',ladder:'攀爬',descend:'下塔',door:d.d?.open?'关门':'开门'}[d.type]
   prompt='E　'+verb+'　·　'+d.name
   if(d.d?.blocked)prompt='门扇受阻　·　请后退一步'
   else if(d.d&&game.occupied(d.d,position.x,position.z))prompt='离开门槛后可关门'
  }
  ui.update({yaw,at,foot,prompt,target:d,flavor,held:hand,free,paused,locked:document.pointerLockElement===canvas,climbing:!!climb,top,circuit})
 }
 function tick(dt){
  let changed=game.tick(dt,{x:position.x,y:position.y-1.59,z:position.z})
  if(can&&canAt<1){
   canAt=Math.min(1,canAt+dt)
   can.frame(canAt);changed=true
   if(canAt>=1&&current===canItem)ui.toast('汽水已送达　·　按 E 取出')
  }
  if(changed)view.doorChanged()
  if(!paused&&climb&&!climb.pause&&!ui.open()){
   climb.t=Math.max(0,Math.min(1,climb.t+climb.dir*dt*.218))
   const rung=Math.floor(climb.t*C.height/C.step)
   if(rung!==climb.rung){audio.cue('rung');climb.rung=rung}
   const done=(climb.dir>0&&climb.t>=1)||(climb.dir<0&&climb.t<=0)
   if(done){
    const top=climb.dir>0
    climb=null;held.clear()
    if(top){
     const {gallery,level,ladder}=C
     setPose({x:gallery.x+ladder.s*1.006,z:gallery.z+ladder.c*1.006,deckY:level,eye:1.57,yaw:ladder.a*180/Math.PI+60,pitch:-19})
     goal('climb','到达灯塔环廊　·　可沿护栏环行')
    }else setPose({...C.bottom,pitch:-7,yaw:C.bottom.yaw+100})
   }
   changed=true
  }
  return combat.tick(dt,paused||free||ui.open()||flavor!==null||!!climb)||changed
 }
 function floor(last){
  if(climb)return C.sample(position,climb.t)
  if(C?.above(position,last))return C.ledge(position,0,0)
  return support(position.x,position.z,last)
 }
 function move(f,dx,dz,lateral=0){
  if(climb||seat||ui.open()||flavor!==null||combat.occupied(position.x+dx,position.z+dz))return f
  if(C?.above(position,f.y)){
   // Keep sidestepping usable for an entire circuit, even when looking out.
   if(lateral){
    const u=position.z-C.gallery.z,v=position.x-C.gallery.x
    const k=lateral*.55
    dx=-u*k;dz=v*k
   }
   f=C.ledge(position,dx,dz)
  }else f=game.walk(position,f,dx,dz)
  return f
 }
 function key(e){
  const k=e.code
  if(e.repeat&&/^(Key[EMFVQL]|Tab|Escape|Digit)/.test(k))return true
  if(k==='KeyX'){if(!e.repeat)stop();return true}
  if(k==='Escape'){
   if(ui.open())ui.menu(false)
   else if(flavor!==null){flavor=null;lock();aim()}
   else stop()
   return true
  }
  if(paused&&!ui.open()&&flavor===null){
   if(e.repeat||!document.hasFocus())return true
   lock();aim()
  }
  if(combat.ended()){
   if(k==='KeyR'&&!e.repeat){seat=climb=null;hand=null;combat.reset();setPose(home);lock();aim()}
   return true
  }
  if(k==='Space'){
   if(!e.repeat&&!ui.open()&&flavor===null&&!free&&!paused&&!climb&&!seat){
    if(!attempted)lock()
    if(launch())aim()
   }
   return true
  }
  if(k==='KeyM'){ui.toggleMenu();return true}
  if(k==='KeyV'){audio.toggle();return true}
  if(k==='Tab'){free?lock():(free=true,release());held.clear();aim();return true}
  if(ui.open())return true
  if(flavor!==null){
   if(k==='KeyQ'){flavor=null;lock()}
   else if(/^Digit[123]$/.test(k))order(+k.slice(-1)-1)
   else if(k==='Enter'||k==='KeyE')order(flavor)
   else if(/^(ArrowUp|ArrowDown|KeyW|KeyS)$/.test(k))flavor=(flavor+(/Up|W/.test(k)?2:1))%3
   aim();return true
  }
  // #play can load without a gesture. The first movement key can grant lock.
  if(!attempted&&!free&&/^Key[WASD]$/.test(k))lock()
  if(k==='KeyL'&&circuit){flip(circuit.key,circuit.name);aim();return true}
  if(k==='KeyF'&&hand!==null){
   hand=null;audio.cue('drink');goal('drink','清凉解渴　·　空罐已回收');aim();return true
  }
  if(k==='KeyE'){if(!jump.airborne)action();return true}
  if(climb&&/^Key[WS]$/.test(k)){
   climb.dir=k==='KeyW'?1:-1;climb.pause=false;aim();return true
  }
  if(seat&&/^Key[WASD]$/.test(k)){stand();return true}
  return false
 }
 function close(){
  retired=true
  document.removeEventListener('pointerlockchange',onLock)
  document.removeEventListener('pointerlockerror',onError)
  release();game.reset()
  for(const key of A.off)view.switchLamp(key,true)
  combat.close();can?.remove();ui.remove()
 }
 function clearance(h,eye){
  // Sweep a head probe up to the apex. The feet still use the normal
  // horizontal collision path, so a jump cannot bypass a closed door.
  const {x,z}=position
  let cap=.85
  for(const d of game.all)if(Math.abs(d.y-h)<.4&&Math.abs(x-d.x)<3&&Math.abs(z-d.z)<3){
   const dx=x-d.x,dz=z-d.z
   if(Math.abs(dx*d.sn+dz*d.cs)<.34&&Math.abs(dx*d.cs-dz*d.sn)<d.w+.18)cap=Math.min(cap,Math.max(0,d.y+1.96-h-eye))
  }
  for(let k=.045;k<cap;k+=.045)if(game.obstacle(x,z,h+eye+.115+k,null,true))return k-.045
  return cap
 }
 return {home,action,update,clearance,sight:combat.sight,recoil:combat.recoil,move,visit,floor,key,tick,close,lock,
  pause(){paused=true;held.clear();release()},
  resume(){if(!paused&&!free&&document.activeElement===canvas&&document.hasFocus())return false
   if(ui.open()||flavor!==null)return false
   lock();aim();return true},
  busy:()=>!!(combat.ended()||paused||climb||seat||ui.open()||flavor!==null),climbing:()=>!!climb,
  looking:()=>!paused&&!free&&!ui.open()&&flavor===null,
  click(){if(free){lock();aim()}else if(ui.open())ui.menu(false);else if(flavor===null&&!climb){lock();combat.fire()}}
 }
}
