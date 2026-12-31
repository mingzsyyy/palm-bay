import {radar} from './radar.js'
import * as T from 'three'
import {build} from './recipe.js'
import {flavors} from './activities.js'
import {waypoints} from './play.js'
const names={solana_diner:'索拉纳餐厅',tidal_records:'潮线唱片店',palm_inn:'棕榈之家旅馆',coral_cinema:'珊瑚湾影院',surf_lofts:'海风公寓',bay_market:'生鲜市场',service_garage:'汽修站',garage_store:'汽修接待室',watch_room:'七号海巡站',port_beacon:'南堤灯塔',north_roast:'琥珀巷咖啡',north_surf:'白沫冲浪店',north_depot:'湿地访客中心'}
const checks={sit:'小憩片刻',switch:'点亮街区',drink:'喝杯汽水',climb:'登顶灯塔'}
export function dispense(root,q,index){
 const group=new T.Group()
 group.position.set(q.x,q.y,q.z);group.rotation.y=q.a
 // Use the same spun can asset and printed colours as the display shelf.
 const model=build('reef_can',{flavour:[3,1,6][index]})[0].model
 const geo=new T.BufferGeometry(),rgb=new Float32Array(model.pos.length)
 geo.setAttribute('position',new T.BufferAttribute(model.pos,3))
 geo.setIndex(new T.BufferAttribute(model.indices,1))
 for(const p of model.parts){
  const c=new T.Color(p.color)
  for(let v=p.vertexStart;v<p.vertexStart+p.vertices;v++){
   const i=v*3,light=.86+.135*model.normal[i+1]-.19*model.normal[i]
   c.toArray(rgb,i)
   for(let j=0;j<3;j++)rgb[i+j]*=light
  }
 }
 geo.setAttribute('color',new T.BufferAttribute(rgb,3))
 const soda=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true}))
 soda.rotation.y=.37
 group.add(soda)
 const tray=new T.Group()
 function edge(x,y,z,w,h,d,color){
  const b=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color}))
  b.position.set(x,y,z);tray.add(b)
 }
 edge(-.145,.328,.506,.325,.016,.171,0x424955)
 edge(-.145,.341,.585,.329,.03,.015,0xb7bec4)
 for(const x of [-.3,.01])edge(x,.35,.506,.014,.05,.161,0x61697a)
 group.add(tray)
 group.traverse(m=>m.layers.enable(4))
 root.add(group)
 return {frame(t){
   const a=Math.min(1,Math.max(0,(t-.47)/.49))
   group.visible=a>0
   tray.scale.z=.08+.92*a;tray.position.z=.421*(1-tray.scale.z)
   soda.visible=a>.37
   soda.position.set(-.145,.336+.025*Math.sin(Math.PI*a),.44+.075*a)
   soda.rotation.z=.16*(1-a)
  },remove(){
   root.remove(group)
   group.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose()}})
  }}
}
function district(x,z){
 if(x< -36&&z>40)return ['月牙椰沙洲','CRESCENT KEY']
 if(x< -36&&z<32)return x< -47?['落霞浅滩','SUNSET STRAND']:['西湾环路','WEST BAY DRIVE']
 if(z>30)return ['南堤渔港','SOUTH HARBOR']
 if(x>=1&&z< -26)return ['北滩湿地','NORTH MARSH']
 if(z< -26)return ['琥珀街','AMBER STREET']
 if(x>27)return ['白浪岬','WHITECAP POINT']
 if(x>=15&&z>0&&z<13)return ['风帆环岛','SAIL CIRCLE']
 if(z>=22.9||x>14.7)return ['海堤步道','OCEAN WALK']
 if(x< -14.4)return ['珊瑚大道','CORAL AVENUE']
 if(z< -10)return x>=1?['滨海球场','BAYSIDE COURT']:['日翼汽修站','SUNJET']
 return ['棕榈湾大街','PALM BAY']
}
export function panel(game,A,visit,order,audio,onMenu,{ctx,position,camera,stop,reset}){
 const el=document.createElement('div')
 el.id='playPanel'
 el.innerHTML=`
  <div id="flight">
   <div id="contextLine" hidden></div>
   <div id="playToast" role="status" hidden></div>
   <i class="sight"></i>
   <div id="playRadar">
    <canvas width="524" height="524" aria-label="小地图，北向固定，箭头表示人物朝向"></canvas>
    <svg class="gameProgress" viewBox="0 0 200 200" aria-hidden="true">
     <path pathLength="100" d="M9 130 A96 96 0 0 0 96 196"/>
     <path pathLength="100" d="M104 196 A96 96 0 0 0 191 130"/>
    </svg>
   </div>
   <div class="district"><strong></strong><small></small></div>
   <div class="expedition"><span></span><b></b><small><kbd>M</kbd> 地图</small>
   <button id="leaveBay" title="退出游戏并返回编辑器"><kbd>X</kbd> 退出游戏</button></div>
   <div id="resumeBay" hidden><button>点击画面继续</button><small>聚焦游戏后用 WASD 行走</small></div>
   <div id="bayKeys"></div>
  </div>
  <div id="playStops" hidden>
   <div class="bayGuide">
    <div class="bayChart"><canvas width="880" height="1100" aria-label="棕榈湾全图"></canvas>
     <div class="mapCaption">PALM BAY <small>棕榈湾</small></div></div>
    <section><div class="menuTitle"><strong>街区地图</strong><button id="mapReturn">返回游戏　M</button></div>
     <div id="walkTasks"></div><div class="travelList"></div>
     <div class="hotkeys">WASD 行走　 Shift 跑步　 鼠标环视　 E 互动　 Tab 释放鼠标</div>
     <div class="gameOptions"><button id="playAudio"></button><button id="playReset">回到起点</button><button id="playExit">退出游戏　X</button></div>
    </section>
   </div>
  </div>
  <div id="vending" hidden></div>`
 document.body.append(el)
 const get=s=>el.querySelector(s)
 const flight=get('#flight'),hint=get('#contextLine'),notice=get('#playToast'),cross=get('.sight'),stops=get('#playStops'),brief=get('.expedition'),where=get('.district'),list=get('#walkTasks'),buttons=get('.travelList'),speaker=get('#playAudio'),vendor=get('#vending'),bars=get('.gameProgress')
 const points=[]
 let timer,seen='',last='',previous=''
 const text=(e,s)=>{if(e.textContent!==s)e.textContent=s}
 function toast(msg){
  clearTimeout(timer);notice.hidden=false;notice.textContent=msg
  timer=setTimeout(()=>notice.hidden=true,2400)
 }
 function menu(open){
  stops.hidden=!open;flight.hidden=open
  if(open){map.map();text(speaker,audio.enabled()?'原声开　V':'开启原声　V')}
  onMenu(open)
 }
 const heading=title=>{
  const t=document.createElement('strong');t.textContent=title;buttons.append(t)
 }
 const nav=(title,p,id='',point=p)=>{
  const i=points.length,b=document.createElement('button')
  points.push({id,p:point})
  b.textContent=title;b.dataset.id=id
  b.onmouseenter=b.onfocus=()=>map.map(i)
  b.onclick=()=>visit(p)
  buttons.append(b)
 }
 heading('夜游体验')
 for(const [title,p] of A.outdoor)nav(title,p)
 heading('街区地标')
 for(const [id,d] of game.stops)nav(names[id]||d.name,game.spawn(d),id,d)
 for(const [id,p] of Object.entries(waypoints))nav(p.title,p,id)
 const map=radar(ctx,position,get('#playRadar canvas'),get('.bayChart canvas'),points,game.visited)
 get('#mapReturn').onclick=()=>menu(false)
 get('#playExit').onclick=get('#leaveBay').onclick=stop
 const resume=get('#resumeBay'),keys=get('#bayKeys')
 resume.querySelector('button').onclick=()=>onMenu(false)
 get('#playReset').onclick=reset
 speaker.onclick=()=>audio.toggle()
 vendor.innerHTML='<strong>REEF <em>快饮</em></strong><small>选择口味　/　免费试饮</small>'
 flavors.forEach(([name,color],i)=>{
  const b=document.createElement('button');b.style.setProperty('--flavor',color)
  b.textContent=(i+1)+'　'+name;b.onclick=()=>order(i)
  vendor.append(b)
 })
 const tip=document.createElement('small')
 tip.textContent='1 – 3 直接选购　·　E 确认　·　Q 取消'
 vendor.append(tip)
 // Resolve a point on the selected instance after the camera has applied
 // view bob, recoil and ADS. Keep long labels in the central safe area.
 const anchor=new T.Vector3()
 let hx,hy
 function placeHint(item){
  let u=0,v=-.29
  if(item){
   const d=item.d
   if(d){
    const along=Math.max(-.7*d.w,Math.min(.7*d.w,(position.x-d.x)*d.cs-(position.z-d.z)*d.sn))
    anchor.set(d.x+along*d.cs,d.y+1.28,d.z-along*d.sn)
   }else anchor.set(item.x,item.type==='descend'?A.climb.level+.84:item.y+item.aim,item.z)
   anchor.project(camera)
   if(anchor.z>-1&&anchor.z<=1&&Number.isFinite(anchor.x)&&Number.isFinite(anchor.y)){
    u=Math.max(-.38,Math.min(.38,anchor.x))
    v=Math.max(-.365,Math.min(.28,anchor.y))
    // Reserve the centre for the sights and the actual impact point.
    if(Math.abs(u)<.245&&Math.abs(v)<.164)v=v>.07?.17:-.17
   }
  }
  const x=Math.round((1+u)*500),y=Math.round((1-v)*500)
  if(x!==hx||y!==hy){
   hint.style.left=x/10+'%';hint.style.top=y/10+'%'
   hx=x;hy=y
  }
 }
 function update({at,foot,yaw,prompt,target,flavor,held,free,paused,locked,climbing,top,circuit}){
  const total=game.visited.size,n=A.goals.size,left=ctx.hostiles?.filter(e=>e.hp>0).length??0,key=total+'/'+n+'/'+left
  if(seen!==key){
   for(const b of buttons.children)if(b.dataset.id)b.classList.toggle('visited',game.visited.has(b.dataset.id))
   text(brief.firstChild,'消灭敌人　'+((ctx.hostiles?.length??0)-left)+' / '+(ctx.hostiles?.length??0))
   text(brief.children[1],left?'◈':'✓')
   bars.children[0].setAttribute('stroke-dasharray',(1-left/(ctx.hostiles?.length||1))*100+' 101')
   bars.children[1].setAttribute('stroke-dasharray',n*25+' 101')
   text(list,'剩余敌人 '+left+'　·　红点为敌人　｜　探访 '+total+'/'+game.stops.size+'　'+Object.entries(checks).map(([k,v])=>(A.goals.has(k)?'✓ ':'◇ ')+v).join('　'))
   seen=key
  }
  const closed=flavor===null||!stops.hidden
  if(vendor.hidden!==closed)vendor.hidden=closed
  if(!stops.hidden)return
  if(flavor!==null)for(let i=0;i<3;i++)vendor.children[2+i].classList.toggle('choice',i===flavor)
  const [label,area]=district(position.x,position.z)
  const name=at||label
  if(last!==name){
   last=name;text(where.firstChild,name);text(where.lastChild,area)
   where.getAnimations().forEach(a=>a.cancel())
   where.animate([{opacity:1},{opacity:1,offset:.72},{opacity:0}],{duration:5350,fill:'both'})
  }
  map.turn(yaw)
  const lines=[]
  if(free)lines.push('单击画面继续环视')
  else {
   if(prompt)lines.push(prompt)
   if(circuit)lines.push('L　'+(A.off.has(circuit.key)?'打开':'关闭')+circuit.name)
   if(held!=null)lines.push('F　饮用 · '+flavors[held][0])
   if(climbing)lines.push('W / S　调整攀爬方向')
   else if(top)lines.push('A / D　沿环廊行走')
  }
  const info=lines.join('\n')
  if(previous!==info){
   previous=info;hint.replaceChildren()
   for(const line of lines){
    const row=document.createElement('div'),m=/^([A-Z](?: \/ [A-Z])?)　(.+)$/.exec(line)
    if(m){const k=document.createElement('kbd');k.textContent=m[1];row.append(k,m[2])}
    else row.textContent=line
    hint.append(row)
   }
  }
  resume.hidden=!paused||flavor!==null
  keys.hidden=paused||flavor!==null
  text(keys,free?'点击画面恢复环视　·　X 退出':locked?'左键射击　·　右键瞄准　·　空格跳跃　·　Shift 跑步　·　E 互动　·　Tab 释放鼠标':'左键射击　·　右键瞄准　·　WASD 行走　·　空格跳跃　·　Shift 跑步　·　E 互动')
  const hideHint=!info||flavor!==null||paused,hideCross=free||paused||flavor!==null
  if(!hideHint)placeHint(free?null:target)
  if(hint.hidden!==hideHint)hint.hidden=hideHint
  if(cross.hidden!==hideCross)cross.hidden=hideCross
 }
 return {update,menu,dismiss(){clearTimeout(timer);notice.hidden=true},toggleMenu:()=>menu(stops.hidden),open:()=>!stops.hidden,toast,remove(){clearTimeout(timer);el.remove()}}
}
