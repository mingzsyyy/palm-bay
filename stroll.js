import {stride,mouseLook,jumpMotion} from './stride.js'
import {journey} from './journey.js'
import {walkSurface} from './walk-surface.js'
// Inspection camera. This deliberately leaves the render mesh, orbit target,
// current selection, and edit history alone. A blueprint may store a viewpoint.
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x))
const DEG=Math.PI/180
export function walker({button,playButton,canvas,view,orbit,initial,begin,finish,invalidate,save,audio}){
 const camera=view.camera
 let game,tap=0
 const look=mouseLook(),jump=jumpMotion()
 const gait=stride(matchMedia('(prefers-reduced-motion: reduce)').matches)
 const clearMouse=look.reset
 function resetMotion(){clearMouse();tap=0;gait.reset();jump.reset()}
 const held=new Set()
 let active=false,last=0,ctx,drag,base,support,foot
 const bar=document.createElement('div'),meter=document.createElement('div')
 bar.id='walkBar';meter.id='walkMeter'
 const controls=document.createElement('span')
 controls.textContent='WASD 移动　拖动环视　Shift 加速　滚轮调整视高'
 const b=document.createElement('button'),c=document.createElement('button')
 b.textContent='退出漫游  Esc';b.onclick=stop
 c.textContent='设为起点'
 c.title='导出蓝图时同时保存当前机位'
 c.onclick=()=>{
  if(!active||!save)return
  if(save(pose())!==false){
   c.textContent='起点已更新'
   clearTimeout(c.timer)
   c.timer=setTimeout(()=>c.textContent='设为起点',1400)
  }
  canvas.focus({preventScroll:true})
 }
 const home=document.createElement('button')
 home.textContent='回到起点'
 home.onclick=()=>{if(game)game.visit(ctx.home);else setPose(ctx.home);canvas.focus({preventScroll:true})}
 bar.append(controls,home);if(save)bar.append(c);bar.append(b)
 bar.hidden=meter.hidden=true
 document.body.append(bar,meter)
 // This point represents the character's eyes before animation. Swinging or
 // banking the rendered camera must never move the body or its collision tests.
 const position=camera.position.clone()
 let yaw=0,pitch=0,eye=1.62
 function pose(){
  const rounded=n=>Math.round(n*10000)/10000
  return {x:rounded(position.x),z:rounded(position.z),yaw:rounded(Math.atan2(Math.sin(yaw),Math.cos(yaw))/DEG),pitch:rounded(pitch/DEG),eye:rounded(eye),deckY:rounded(foot.y)}
 }
 function setPose(p){
  resetMotion()
  const {columns:W,rows:H,origin:[ox,oz]}=ctx
  position.x=clamp(p.x,ox+.085,ox+2*W-.085);position.z=clamp(p.z,oz+.085,oz+2*H-.085)
  yaw=(p.yaw??0)*DEG;pitch=clamp(p.pitch??-9,-83,83)*DEG;eye=clamp(p.eye??1.62,.245,6.5)
  foot=game?game.floor(p.deckY):support(position.x,position.z,p.deckY)
  elevate()
  aim()
 }
 function floor(){
  foot=game?game.floor(foot?.y):support(position.x,position.z,foot?.y)
  return foot.y
 }
 function elevate(){position.y=floor()+eye}
 let lookPending=false
 function aim(){
  lookPending=false
  if(game&&!game.looking())clearMouse()
  if(game?.busy())gait.reset()
  const m=gait.view,angle=pitch+m.pitch+(game?.recoil()||0),r=Math.cos(angle),s=Math.sin(yaw),c=Math.cos(yaw)
  const lens=camera.position.copy(position)
  if(game){
   lens.x-=m.sway*c;lens.z+=m.sway*s;lens.y+=m.rise
   const zoom=game.sight()
   const fov=64-19*zoom+m.fov*(1-zoom)
   if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
  }
  camera.lookAt(lens.x+r*s,lens.y+Math.sin(angle),lens.z+r*c)
  if(game)camera.rotateZ(m.roll)
  camera.updateMatrixWorld()
  if(game){
   game.update(foot,yaw,pitch)
   invalidate()
   return
  }
  const col=Math.floor((position.x-ctx.origin[0])*.5)+1,row=Math.floor((position.z-ctx.origin[1])*.5)+1
  const tag='R'+String(row).padStart(2,'0')+'C'+String(col).padStart(2,'0')
  const caption=tag+'　'+foot.kind+' '+foot.y.toFixed(2)+' m　·　视高 '+eye.toFixed(2)+' m'
  if(meter.textContent!==caption)meter.textContent=caption
  invalidate()
 }
 function start(play=false){
  if(active)return
  ctx=initial()
  if(!ctx)return
  support=walkSurface(ctx.nodes,ctx.height,ctx.sea)
  if(play===true&&playButton){
   game=journey({ctx,support,view,position,pose,setPose,held,canvas,audio,aim,stop,jump,launch:()=>jump.launch(foot.y)})
   ctx.home=game.home
   resetMotion()
   document.body.dataset.playing=''
   controls.textContent='WASD 行走　Shift 跑步　空格 跳跃　移动鼠标环视　E 互动　Tab 释放鼠标　M 导览'
   b.textContent='退出游玩  Esc'
  }else{
   controls.textContent='WASD 移动　拖动环视　Shift 加速　滚轮调整视高'
   b.textContent='退出漫游  Esc'
  }
  const {near,far,zoom,fov}=camera
  base={near,far,zoom,fov,position:camera.position.clone(),rotation:camera.quaternion.clone(),view:camera.view&&{...camera.view},orbit:orbit.enabled}
  active=true;drag=null;held.clear();last=0
  orbit.enabled=false
  begin()
  document.body.dataset.walking=''
  bar.hidden=meter.hidden=!!game
  canvas.tabIndex=0;canvas.focus({preventScroll:true})
  camera.clearViewOffset()
  camera.near=.052;camera.far=Math.max(315,ctx.columns*2+ctx.rows*2+150);camera.zoom=1;camera.fov=64
  camera.updateProjectionMatrix()
  view.walking(true);view.mark(null);view.terrain(false,-999,-999)
  setPose(ctx.home)
  if(game){lockAt=performance.now();firstDelta=true;game.lock();audio.start()}
 }
 function stop(){
  if(!active)return
  active=false;held.clear();drag=null;resetMotion()
  if(game){game.close();game=null;audio.finish();document.body.removeAttribute('data-playing')}
  document.body.removeAttribute('data-walking')
  bar.hidden=meter.hidden=true
  const {near,far,zoom,fov}=base
  Object.assign(camera,{near,far,zoom,fov,view:base.view})
  camera.position.copy(base.position);camera.quaternion.copy(base.rotation)
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  orbit.enabled=base.orbit
  view.walking(false);support=foot=ctx=null
  finish();invalidate()
  button.focus({preventScroll:true})
 }
 function tick(ms){
  if(!active)return
  const dt=last?Math.min(game?.142:.077,(ms-last)*.001):0
  last=ms
  const changed=game?.tick(dt)
  if(changed&&game.climbing())elevate()
  const v=(a,b)=>Number(held.has(a))-Number(held.has(b))
  let along=v('KeyW','KeyS'),lateral=v('KeyD','KeyA')
  const turn=v('ArrowLeft','ArrowRight'),tilt=v('ArrowUp','ArrowDown')
  const zoom=game?0:v('KeyE','KeyQ')
  const busy=game?.busy()
  if(busy){along=lateral=0;gait.reset()}
  if(game&&(!game.looking()||document.pointerLockElement===canvas))clearMouse()
  const settle=game&&!busy&&(jump.active||Math.abs(position.y-foot.y-eye)>.001)
  if(!along&&!lateral&&!turn&&!tilt&&!zoom&&!look.active()&&!gait.moving()&&!settle){
   if(changed||lookPending)aim()
   return
  }
  if(dt<=0){if(changed||lookPending)aim();return}
  tap=0
  const precision=1-.38*(game?.sight()||0)
  pitch=clamp(pitch+precision*(.933*dt*tilt+look.pitch(dt)),-1.47,1.47)
  yaw+=precision*(dt*1.44*turn+look.yaw(dt))
  const quick=!held.has('MouseAim')&&(held.has('ShiftLeft')||held.has('ShiftRight'))
  const [x,z]=ctx.origin
  const c=Math.cos(yaw),s=Math.sin(yaw)
  if(game){
   // Substeps preserve inertia and footfall timing when a detailed view is slow.
   if(!busy&&(along||lateral||gait.moving())){
    const count=Math.ceil(dt*60),t=dt/count
    for(let i=0;i<count;i++){
     const [dz,dx]=gait.drive(t,along,lateral,quick)
     const px=position.x,pz=position.z
     if(dx||dz)foot=game.move(foot,dz*s-dx*c,dz*c+dx*s,dx)
     position.x=clamp(position.x,x+.185,x+ctx.columns*2-.185)
     position.z=clamp(position.z,z+.185,z+ctx.rows*2-.185)
     const u=position.x-px,w=position.z-pz
     if(gait.step(t,Math.hypot(u,w),w*s-u*c)&&!jump.airborne)audio.cue('step',foot.kind)
    }
   }
  }else{
   eye=clamp(eye+zoom*dt*1.4,.245,6.5)
   const speed=(quick?4.26:1.794)*dt/Math.max(1,Math.hypot(along,lateral))
   position.x=clamp(position.x+speed*(along*s-lateral*c),x+.085,x+ctx.columns*2-.085)
   position.z=clamp(position.z+speed*(along*c+lateral*s),z+.085,z+ctx.rows*2-.085)
  }
  const h=floor(),y=h+eye
  if(game&&jump.active){
   if(!busy&&game.looking()){
    const airborne=jump.airborne
    position.y=eye+jump.advance(dt,h,airborne?game.clearance(h,eye):0)
    if(airborne&&!jump.airborne)audio.cue('step',foot.kind)
   }
  }else{
   position.y=Math.max(h+.138,position.y+(y-position.y)*(1-Math.exp(-dt*19.)))
   if(Math.abs(position.y-y)<.001)position.y=y
  }
  aim()
 }
 function protect(e){e.stopImmediatePropagation();if(e.cancelable)e.preventDefault()}
 addEventListener('keydown',e=>{
  if(!active||e.ctrlKey||e.altKey||e.metaKey)return
  if(lookPending&&!e.repeat)aim()
  if(game&&game.key(e)){protect(e);return}
  if(e.code==='Escape'){protect(e);stop();return}
  if(!/^(Key[WASDQE]|Arrow(Left|Right|Up|Down)|Shift(Left|Right))$/.test(e.code))return
  if(game&&!e.repeat&&/^Key[WASD]$/.test(e.code))tap=e.code
  held.add(e.code);protect(e)
 },true)
 addEventListener('keyup',e=>{
  if(!active)return
  if(game&&tap===e.code&&held.has(tap)){
   // Short taps between two render frames still take one measured step.
   const dz=(tap==='KeyW')-(tap==='KeyS'),dx=(tap==='KeyD')-(tap==='KeyA')
   if(!game.busy())gait.push(dz,dx,!held.has('MouseAim')&&(held.has('ShiftLeft')||held.has('ShiftRight')))
   tap=0
  }
  held.delete(e.code)
  if(!held.size){if(!game)elevate();aim()}
 },true)
 // Pointer events may be batched at a much higher rate than rendering.
 // Reading layout on each packet would synchronously flush HUD changes.
 let rect
 const forgetRect=()=>{rect=null;clearMouse()}
 new ResizeObserver(forgetRect).observe(canvas)
 addEventListener('resize',forgetRect)
 addEventListener('scroll',forgetRect,true)
 function pauseInput(e){
  held.clear();drag=null;last=0;forgetRect();tap=0;gait.reset()
  if(active){if(e.type==='blur'||!document.hasFocus()||document.hidden)game?.pause();aim()}
 }
 canvas.addEventListener('pointerenter',e=>{
  if(active&&game&&!document.hasFocus())pauseInput(e)
 })
 addEventListener('blur',pauseInput)
 document.addEventListener('visibilitychange',pauseInput)
 let lockAt=-Infinity,firstDelta=false
 document.addEventListener('pointerlockchange',()=>{
  clearMouse();if(document.pointerLockElement!==canvas)held.delete('MouseAim')
  lockAt=performance.now();firstDelta=true
 })
 // Mouse events, unlike pointerdown/up, report each button transition
 // while the other button is held. In particular left-click still fires in ADS.
 addEventListener('mousedown',e=>{
  if(!active||!game||e.target!==canvas||e.button!==0&&e.button!==2)return
  e.stopImmediatePropagation()
  if(game.resume()&&e.button===0)return
  if(e.button===2){
   if(game.looking()&&!game.busy())held.add('MouseAim')
  }else{
   if(lookPending)aim()
   game.click()
  }
 },true)
 addEventListener('mouseup',e=>{if(e.button===2)held.delete('MouseAim')},true)
 // Window capture precedes both OrbitControls and the editor's paint brush.
 for(let k of ['pointerdown','pointerup','pointercancel','lostpointercapture','pointermove','contextmenu','click','dblclick','wheel']){
  addEventListener(k,e=>{
   if(!active||e.target!==canvas)return
   // Keep native pointer focus in embedded views. Only consume the following mouse events.
   if(game&&k==='pointerdown'){
    e.stopImmediatePropagation()
    if(e.button===2&&document.pointerLockElement!==canvas&&canvas.hasPointerCapture?.(e.pointerId)===false)
     canvas.setPointerCapture(e.pointerId)
   }else protect(e)
   if(game){
    if(k==='pointerup'||k==='pointercancel'||(k==='lostpointercapture'&&document.pointerLockElement!==canvas))held.delete('MouseAim')
    return
   }
   if(k==='wheel'){eye=clamp(eye-clamp(e.deltaY,-193,193)*.0015,.25,6.5);elevate();aim();return}
   if(k==='pointerdown'){
    canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch];canvas.focus()
   }else if(k==='pointerup'||k==='pointercancel'){
    drag=null
   }
   else if(k==='pointermove'&&drag){
    yaw=drag[2]+(e.clientX-drag[0])*.00329;pitch=clamp(drag[3]+(e.clientY-drag[1])*.00329,-1.45,1.45)
    aim()
   }
  },{capture:true,passive:false})
 }
 canvas.addEventListener('mouseleave',e=>{
  if(active&&game?.looking()&&document.pointerLockElement!==canvas&&document.hasFocus()&&!document.hidden)look.leave(e,rect??=canvas.getBoundingClientRect())
  else clearMouse()
 })
 document.addEventListener('mousemove',e=>{
  if(!active||!game)return
  const locked=document.pointerLockElement===canvas
  if(!game.looking()||(!locked&&e.target!==canvas)){clearMouse();return}
  // Some embedded views report the pointer warp to centre as a real mouse move.
  if(!locked&&performance.now()-lockAt<180){clearMouse();return}
  if(locked){
   // Reject centre warp only during lock acquisition. Large real
   // deltas (a quick flick on a busy frame) must never be dropped.
   const warp=firstDelta&&performance.now()-lockAt<240
   firstDelta=false
   if(warp&&Math.hypot(e.movementX,e.movementY)>65)return
  }
  const [dx,dy]=look.sample(e,locked?null:(rect??=canvas.getBoundingClientRect()))
  if(!dx&&!dy)return
  const gain=.00278*(1-.38*game.sight())
  yaw-=dx*gain
  pitch=clamp(pitch-dy*gain,-1.47,1.47)
  // Keep every mouse delta. Only query the world and refresh the HUD once per frame.
  lookPending=true
 },true)
 button.onclick=()=>active?stop():start()
 if(playButton)playButton.onclick=()=>active?stop():start(true)
 return {tick,stop,start,active:()=>active,indoors:()=>!!foot?.indoors}
}

