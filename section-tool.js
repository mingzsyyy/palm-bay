import {Vector3,Matrix4} from 'three'
import {terrainSection,sectionPoint,plotCode,sectionCSV} from './terrain-profile.js'

const accent='#8bf1cf',blue='#85d7ff',orange='#ffab80'
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const number=(v,n=2)=>(Math.abs(v)<.5*10**-n?0:v).toFixed(n)
const signed=(v,n=2)=>(v>=.5*10**-n?'+':'')+number(v,n)
const mark=(tag,cls)=>{
 const e=document.createElement(tag);e.className=cls;return e
}
function fit(canvas,w,h){
 const p=Math.min(2,window.devicePixelRatio||1)
 const width=Math.round(w*p),height=Math.round(h*p)
 if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
 const c=canvas.getContext('2d')
 c.setTransform(p,0,0,p,0,0)
 c.clearRect(0,0,w,h)
 c.lineCap='round';c.lineJoin='round'
 c.font='11px "Segoe UI","Microsoft YaHei",sans-serif'
 c.textBaseline='middle'
 return c
}
function segment(ctx,ax,ay,bx,by,color,width=1){
 ctx.strokeStyle=color;ctx.lineWidth=width
 ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke()
}
const dot=(ctx,x,y,r,tint)=>{
 ctx.fillStyle=tint;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill()
}
const chartLeft=50,chartRight=13
function drawProfile(canvas,p,distance,pinned){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 const c=fit(canvas,w,h)
 const x=d=>chartLeft+(w-chartLeft-chartRight)*d/p.length
 // Vertical exaggeration is only for the graph. Grades always use metres.
 let low=Math.min(p.low,pinned?.low??Infinity),high=Math.max(p.high,pinned?.high??-Infinity)
 if(p.wet>.00001||p.sea>low-.24)high=Math.max(high,p.sea)
 if(p.sea>low-.24)low=Math.min(low,p.sea)
 const pad=Math.max(.092,.09*(high-low))
 low-=pad;high+=pad
 const bed=h-17,top=6,y=v=>top+(high-v)*(bed-top)/(high-low)
 c.textAlign='right'
 const decimals=high-low<.8?2:1
 for(let i=0;i<=3;i++){
  const v=high-i*(high-low)/3
  segment(c,chartLeft,y(v),w-chartRight,y(v),'#bddeff25',1)
  c.fillStyle='#abc0d4';c.fillText(number(v,decimals),chartLeft-7,y(v))
 }
 c.textAlign='center'
 for(let i=0;i<=4;i++){
  const d=i*p.length*.25
  if(i===0||i===4)c.fillStyle=i===0?accent:orange
  else c.fillStyle='#a4bed2'
  c.fillText(i===0?'A':i===4?'B':number(d,p.length>50?0:1)+' m',x(d),h-5)
 }
 // Cell columns make it easy to select a very short tile within a long cut.
 let k=0,prev
 for(const s of p.segments){
  if(prev!==s.cell){k++;prev=s.cell;segment(c,x(s.lo),top,x(s.lo),bed,'#cbdeee0d')}
  if(k%2){c.fillStyle='#b4deff07';c.fillRect(x(s.lo),top,x(s.hi)-x(s.lo),bed-top)}
 }
 const path=r=>{
  c.beginPath();c.moveTo(x(0),y(r.start))
  for(const s of r.segments){c.lineTo(x(s.lo),y(s.a));c.lineTo(x(s.hi),y(s.b))}
 }
 path(p)
 c.lineTo(x(p.length),bed);c.lineTo(x(0),bed);c.closePath()
 const earth=c.createLinearGradient(0,top,0,bed)
 earth.addColorStop(0,'#80e2b55e');earth.addColorStop(1,'#3e97872b')
 c.fillStyle=earth;c.fill()
 if(p.sea>low&&p.sea<high){
  const tide=y(p.sea)
  c.save()
  path(p);c.lineTo(x(p.length),top);c.lineTo(x(0),top);c.closePath();c.clip()
  c.fillStyle='#309ed354';c.fillRect(chartLeft,tide,x(p.length)-chartLeft,bed-tide)
  c.restore()
  c.setLineDash([5,4]);segment(c,chartLeft,tide,x(p.length),tide,'#77cef6dc');c.setLineDash([])
 }
 path(p);c.strokeStyle=accent;c.lineWidth=1.8;c.stroke()
 for(const s of p.segments)if(s.submerged>0)segment(c,x(s.lo),y(s.a),x(s.hi),y(s.b),blue,1.9)
 for(const s of p.segments)if(Math.abs(s.grade)>.5&&!s.submerged)segment(c,x(s.lo),y(s.a),x(s.hi),y(s.b),orange,2)
 for(const a of p.breaks){
  const q=sectionPoint(p,a.d)
  segment(c,x(a.d),y(q.y),x(a.d),y(q.y-a.h),orange,2.6)
 }
 if(pinned){
  path(pinned);c.setLineDash([3,4]);c.strokeStyle='#ffcf95';c.lineWidth=1.4;c.stroke();c.setLineDash([])
 }
 if(distance!=null){
  const q=sectionPoint(p,distance)
  segment(c,x(q.d),top,x(q.d),bed,'#eefeffa4',1.2)
  dot(c,x(q.d),y(q.y),5,'#102039')
  dot(c,x(q.d),y(q.y),3.4,'#effffd')
 }
 dot(c,x(0),y(p.start),3.4,accent);dot(c,x(p.length),y(p.end),3.4,orange)
}

// The line is a survey overlay. Picking and drawing use the same display
// camera. The overlay never adds vertices to a model or to the GLB.
function projectedTrace(canvas,viewport,p,view,distance,anchor){
 const c=fit(canvas,innerWidth,innerHeight)
 const {left,top,width,height}=viewport.getBoundingClientRect()
 const matrix=new Matrix4().multiplyMatrices(view.camera.projectionMatrix,view.camera.matrixWorldInverse)
 const pos=new Vector3(),project=(x,y,z)=>{
  pos.set(x,y,z).applyMatrix4(matrix)
  return pos.z<-1||pos.z>1||!Number.isFinite(pos.x+pos.y)?null:
   [left+(1+pos.x)*width*.5,top+(1-pos.y)*height*.5]
 }
 const pt=(d,h)=>project(p.A[0]+p.dx*d,h+.016,p.A[1]+p.dz*d)
 const label=(point,letter,tint)=>{
  if(!point)return
  dot(c,...point,12,'#061922ec');dot(c,...point,9,tint)
  c.font='bold 12px "Segoe UI"';c.textAlign='center';c.fillStyle='#09262c'
  c.fillText(letter,point[0],point[1]+.4)
 }
 if(anchor){
  label(project(anchor[0],anchor[1],anchor[2]),'A',accent);return
 }
 const path=[]
 for(const s of p.segments){
  path.push(pt(s.lo,s.a),pt(s.hi,s.b))
 }
 const trace=(col,l)=>{
  let active=false
  c.beginPath();c.lineWidth=l;c.strokeStyle=col
  for(const point of path){
   if(!point){active=false;continue}
   if(!active)c.moveTo(...point)
   else c.lineTo(...point)
   active=true
  }
  c.stroke()
 }
 trace('#062432c4',4.6);trace('#aaffdfef',1.75)
 label(path[0],'A',accent);label(path.at(-1),'B',orange)
 if(distance!=null){
  const q=sectionPoint(p,distance),t=pt(q.d,q.y)
  if(t){dot(c,...t,7,'#071d29');dot(c,...t,4.6,'#ffecaa')}
 }
}

function mapTrace(canvas,map,p,grid,d,anchor){
 const host=map?.closest('#plotMap,#mapFrame')
 if(!host){canvas.remove();return}
 if(canvas.parentNode!==host)host.append(canvas)
 const {clientWidth:w,clientHeight:h}=host
 if(!w||!h)return
 const c=fit(canvas,w,h)
 const xy=(x,z)=>[(x-grid.origin[0])/(2*grid.columns)*w,(z-grid.origin[1])/(2*grid.rows)*h]
 if(anchor){dot(c,...xy(anchor[0],anchor[2]),5,accent);return}
 const a=xy(...p.A),b=xy(...p.B)
 segment(c,...a,...b,'#112436bc',4)
 segment(c,...a,...b,'#efffcf',1.8)
 const tag=(p,s,tint)=>{
  const x=clamp(p[0],8,w-8),y=clamp(p[1],8,h-8)
  dot(c,x,y,8,'#061425')
  c.font='600 10px "Segoe UI"';c.fillStyle=tint;c.textAlign='center';c.fillText(s,x,y+.25)
 }
 tag(a,'A',accent);tag(b,'B',orange)
 if(d!=null){
  const q=sectionPoint(p,d),pt=xy(q.x,q.z)
  dot(c,...pt,5,'#13233a');dot(c,...pt,3,'#ffefa5')
 }
}
export function sectionTool({button,canvas,view,read,focus,blocked,prepare,map,initial,refit}){
 const inset=mark('canvas','scope-map')
 inset.setAttribute('aria-hidden','true')
 const root=mark('section',''),trace=mark('canvas','')
 root.id='groundScope';root.setAttribute('aria-label','地形剖面')
 root.hidden=trace.hidden=true;trace.id='probeTrace';trace.setAttribute('aria-hidden','true')
 root.innerHTML=`<div class="probe-head">
  <b>地形剖面</b><span></span>
  <button data-id="draw" aria-pressed="false" title="在地图或场景选起点和终点">画线</button>
  <button data-id="row" title="沿当前格中心从西向东">横切</button>
  <button data-id="col" title="沿当前格中心从北向南">纵切</button>
  <button data-id="pin" aria-pressed="false" title="保留当前曲线，与修改后的结果对照">留底对比</button>
  <button data-id="save" title="按实际三角形分段，下载米制高程表">导出 CSV</button>
  <button data-id="close" aria-label="关闭地形剖面" title="关闭地形剖面">×</button>
 </div>
 <div class="probe-data"></div>
 <canvas tabindex="0" role="slider" aria-label="剖面上的位置" aria-valuemin="0"></canvas>
 <output></output>`
 document.body.append(trace,root)
 const $=s=>root.querySelector(s),ctrl=id=>$('[data-id="'+id+'"]')
 const head=$('.probe-head span'),data=$('.probe-data'),chart=$('canvas'),info=$('output')
 let A,B,profile,baseline,last,list,lastW=0,lastH=0,sampling=false,anchor=null,over=null,pointer=null
 const signature=new Matrix4(),currentCamera=new Matrix4()
 let raf=0,needsRefresh=true,active=false,grid=null,metric=null
 const setPress=(b,v)=>b.setAttribute('aria-pressed',String(v))
 function showInfo(){
  if(sampling){
   info.textContent=anchor?'已指定 A，在同一视图选 B。Esc 取消。':'在场景或小地图上点 A、点 B，或从起点拖到终点。Esc 取消。'
   return
  }
  if(!profile)return
  const d=over??metric
  const at=q=>plotCode(q.cell,grid.columns)
  if(d==null){
   const steps=profile.breaks.length
   info.title='绿色为地面，橙色为台阶或陡坡，蓝色为低于静水位的地面。为便于读数，纵横轴分别缩放，坡度按真实尺寸计算。'
   info.textContent=at(sectionPoint(profile,0))+' → '+at(sectionPoint(profile,profile.length))+'　'+profile.cells.size+' 格 · '+steps+' 处高差突变　'+(baseline?'虚线为修改前　':'')+'移入读数，点曲线选格'
   return
  }
  const q=sectionPoint(profile,d),ref=baseline&&sectionPoint(baseline,d)
  info.innerHTML='<strong>'+at(q)+'</strong>　距 A '+number(q.d)+' m　高程 '+number(q.y,3)+' m　坡度 '+signed(100*q.grade,1)+'%'+
   (q.depth>.0001?'　水深 '+number(q.depth)+' m':'')+(ref?'　变化 '+signed(q.y-ref.y,3)+' m':'')
  chart.setAttribute('aria-valuenow',number(q.d,3))
  chart.setAttribute('aria-valuetext',info.textContent)
 }
 function present(){
  showInfo()
  drawProfile(chart,profile,over??metric,baseline)
  needsRefresh=true
 }
 function summary(){
  const p=profile
  head.textContent=number(p.length)+' m'
  const stat=(label,v,tint='')=>'<span class="'+tint+'">'+label+' <strong>'+v+'</strong></span>'
  data.innerHTML=stat('高程',number(p.low)+' ～ '+number(p.high)+' m')+
   stat('净差',signed(p.end-p.start)+' m')+stat('最大坎高',number(p.maxStep)+' m',p.maxStep>.001?'ledge':'')+
   stat('静水位',number(p.sea)+' m','tide')+stat('水下段',number(p.wet)+' m','tide')
  chart.setAttribute('aria-valuemax',number(p.length,3))
  chart.setAttribute('aria-valuenow','0')
  chart.removeAttribute('aria-valuetext')
  present()
 }
 function clearPin(){
  baseline=null;setPress(ctrl('pin'),false);ctrl('pin').textContent='留底对比'
 }
 function draw(x,y,keep=false){
  try{
   const p=terrainSection(grid.tiles,grid.sea,x,y)
   A=p.A;B=p.B;profile=p
   if(!keep){clearPin();over=metric=null}
   summary();return true
  }catch(e){info.textContent=e.message;return false}
 }
 function orient(axis){
  selectLine(false)
  const [[x,z],w,h]=[grid.origin,grid.columns*2,grid.rows*2]
  const n=grid.tiles[grid.cell]
  const u=n?n.x:x+w/2,v=n?n.z:z+h/2
  if(axis==='row')return draw([x,v],[x+w,v])
  return draw([u,z],[u,z+h])
 }
 function selectLine(value){
  sampling=value;anchor=null;pointer=null
  document.body.classList.toggle('probing',value)
  setPress(ctrl('draw'),value)
  ctrl('draw').textContent=value?'取消':'画线'
  needsRefresh=true;showInfo()
 }
 function fitBounds(p){
  const [x,z]=grid.origin
  return [clamp(p[0],x,x+grid.columns*2),clamp(p[1],z,z+grid.rows*2)]
 }
 function frame(){
  if(!active)return
  if(blocked()){close();return}
  const g=read()
  if(!g?.tiles?.length){close();return}
  const changedFrame=!grid||grid.columns!==g.columns||grid.rows!==g.rows||grid.origin[0]!==g.origin[0]||grid.origin[1]!==g.origin[1]
  grid=g
  if(changedFrame||!profile){
   const endpoints=!profile&&initial?.(g)
   if(!endpoints||!draw(...endpoints))orient('col')
  }else if(g.tiles!==list||g.sea!==last){
   if(!draw(A,B,true))orient('col')
  }
  list=g.tiles;last=g.sea
  view.camera.updateMatrixWorld()
  currentCamera.multiplyMatrices(view.camera.projectionMatrix,view.camera.matrixWorldInverse)
  if(innerWidth!==lastW||innerHeight!==lastH){
   lastW=innerWidth;lastH=innerHeight;present()
  }
  if(needsRefresh||!inset.isConnected&&map())mapTrace(inset,map(),profile,grid,over??metric,anchor)
  if(needsRefresh||!signature.equals(currentCamera)){
   projectedTrace(trace,canvas,profile,view,over??metric,anchor)
   signature.copy(currentCamera);needsRefresh=false
  }
  raf=requestAnimationFrame(frame)
 }
 function close(){
  if(!active)return
  active=false;selectLine(false)
  root.hidden=trace.hidden=true;setPress(button,false)
  cancelAnimationFrame(raf);inset.remove();refit?.()
 }
 function open(){
  if(active)return
  prepare?.()
  if(blocked())return
  setPress(button,true);active=true
  root.hidden=trace.hidden=false
  needsRefresh=true;lastW=0;refit?.();frame()
 }
 button.onclick=()=>active?close():open()
 ctrl('close').onclick=close
 ctrl('draw').onclick=()=>selectLine(!sampling)
 ctrl('row').onclick=()=>orient('row')
 ctrl('col').onclick=()=>orient('col')
 ctrl('pin').onclick=()=>{
  if(baseline)clearPin()
  else {baseline=profile;setPress(ctrl('pin'),true);ctrl('pin').textContent='取消对比'}
  present()
 }
 ctrl('save').onclick=()=>{
  const link=document.createElement('a'),code=d=>plotCode(sectionPoint(profile,d).cell,grid.columns)
  link.href=URL.createObjectURL(new Blob([sectionCSV(profile,grid.columns)],{type:'text/csv;charset=utf-8'}))
  link.download='profile-'+code(0)+'-'+code(profile.length)+'.csv'
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 }

 function distanceAt(clientX){
  const box=chart.getBoundingClientRect()
  return profile.length*clamp((clientX-box.left-chartLeft)/(box.width-chartLeft-chartRight),0,1)
 }
 chart.onpointermove=e=>{over=distanceAt(e.clientX);present()}
 chart.onpointerleave=()=>{over=null;present()}
 function selectAt(d){
  metric=d;selectLine(false)
  const q=sectionPoint(profile,d)
  focus(q.cell);present()
 }
 chart.onclick=e=>selectAt(distanceAt(e.clientX))
 document.addEventListener('keydown',e=>{
  if(!active)return
  if(e.key==='Escape'){
   e.preventDefault();e.stopImmediatePropagation()
   if(sampling)selectLine(false);else close()
   return
  }
  if(e.target!==chart||!['ArrowLeft','ArrowRight','Home','End','Enter'].includes(e.key))return
  e.preventDefault();e.stopImmediatePropagation()
  if(e.key==='Enter'){selectAt(metric??0);return}
  const dir=e.key==='ArrowLeft'?-1:1,step=e.shiftKey?2:.1
  over=null;metric=e.key==='End'?profile.length:e.key==='Home'?0:clamp((metric??0)+dir*step,0,profile.length)
  present()
 },true)
 const mouse=e=>e.target===canvas||map()?.contains(e.target)
 function locate(e){
  const element=map(),mini=element?.contains(e.target)
  const box=(mini?element:canvas).getBoundingClientRect()
  const u=(e.clientX-box.x)/box.width,v=(e.clientY-box.y)/box.height
  if(Math.min(u,v)<0||Math.max(u,v)>1)return null
  if(mini){
   const [x,z]=grid.origin
   const c=clamp(Math.floor(u*grid.columns),0,grid.columns-1),r=clamp(Math.floor(v*grid.rows),0,grid.rows-1)
   const X=x+c*2+1,Z=z+r*2+1
   return [X,grid.height(X,Z),Z]
  }
  const hit=view.hitPoint(2*u-1,1-2*v,true)
  if(!hit)return null
  return [hit.point.x,hit.point.y,hit.point.z]
 }
 function place(e){
  const point=locate(e)
  if(!point){info.textContent='请落在有地块的位置。';return}
  if(!anchor){anchor=point;showInfo();needsRefresh=true;return}
  if(draw(fitBounds([anchor[0],anchor[2]]),fitBounds([point[0],point[2]])))selectLine(false)
 }
 // Use capture only while a section is being laid out. Selection, painting
 // and orbit controls immediately regain the left button on the second hit.
 let ignoreClick=false
 document.addEventListener('pointerdown',e=>{
  ignoreClick=false
  if(!active||!sampling||e.button!==0||!mouse(e)||e.altKey)return
  e.preventDefault();e.stopImmediatePropagation()
  ignoreClick=true
  if(pointer)return
  const surface=e.target===canvas?canvas:map()
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,surface,had:!!anchor}
  surface.setPointerCapture(e.pointerId)
  if(!anchor)place(e)
 },true)
 document.addEventListener('pointermove',e=>{
  if(pointer?.id===e.pointerId)e.stopImmediatePropagation()
 },true)
 function stop(e){
  if(pointer?.id!==e.pointerId)return
  e.preventDefault();e.stopImmediatePropagation()
  const down=pointer;pointer=null
  if(down.surface.hasPointerCapture(e.pointerId))down.surface.releasePointerCapture(e.pointerId)
  const drag=Math.hypot(e.clientX-down.x,e.clientY-down.y)>4
  if(e.type==='pointerup'&&(down.had||drag))place(e)
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(name,stop,true)
 document.addEventListener('click',e=>{
  if(ignoreClick&&e.button===0&&mouse(e)){e.stopImmediatePropagation();e.preventDefault()}
  ignoreClick=false
 },true)
 return {open,close,active:()=>active}
}

