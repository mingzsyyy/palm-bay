import {build,catalog,library,survey,cellAt,cellTag,surveyCells,footingAt} from './recipe.js'
import {canMove,canInsert,isAdded,wetProp,modelBottom,relativeContact,resetLocation,planPlacement} from './placements.js'

import {spacing,findSpot,walkway,walkStrips} from './spacing.js'
export function placementUI({$,button,canvas,view,get,mark,commit,select,plan,notice,dirty}){
 const tray=$('#drop'),modal=$('#stock'),panel=$('#posePanel'),label=$('#dropReadout')
 const input=$('#stockSearch'),classes=$('#stockClass'),catalogue=$('#stockList')
 const anchor=$('#dropAnchor'),lift=$('#dropHeight'),snap=$('#dropSnap')
 const stock=library.filter(p=>canInsert(p.id))
 const common=('slat_bench cycle_stop city_bicycle bloom_trough boulevard_lamp quay_light dock_bollard parking_stop feather_palm sea_grape cape_pine cape_gull cape_sage cape_yucca dune_mat riprap_stone cape_shingle pier_buoy harbor_boat steel_bin soda_vendor press_box menu_easel coast_convertible service_pickup fiesta_table diner_booth diner_table diner_meal diner_shake').split(' ').filter(canInsert)
 const round=(n,d=3)=>Number(n.toFixed(d))
 const angle=a=>Math.atan2(Math.sin(a),Math.cos(a))
 const rad=Math.PI/180
 const water=()=>anchor.value==='water'
 const attached=()=>anchor.value==='surface'
 let drop=null,down=null,tick=0,lastEvent=null,opened=null
 for(const family of new Set(stock.map(q=>q.family)))classes.append(new Option(family,family))
 function renderCatalogue(){
  const q=input.value.toLowerCase().trim(),cat=classes.value
  const items=cat==='common'&&!q?common.map(id=>catalog[id]):stock.filter(p=>(cat==='common'||!cat||p.family===cat)&&(!q||(p.id+' '+p.desc+' '+p.name).toLowerCase().includes(q)))
  const list=[]
  for(const p of items){
   const row=button('',()=>{modal.close();start(p.id)},p.name)
   const pic=document.createElement('img'),name=document.createElement('span')
   pic.loading='lazy';pic.alt='';pic.src=window.resources?.thumbs?.[p.id]||'thumbs/'+p.id+'.png'
   name.textContent=p.name;row.title=p.name+' · '+p.id;row.append(pic,name)
   list.push(row)
  }
  catalogue.replaceChildren(...list)
  if(!list.length)catalogue.textContent='没有匹配的模型'
  catalogue.scrollTop=0
 }
 function open(){
  cancel();classes.value='common';input.value='';renderCatalogue()
  modal.showModal();input.focus()
 }
 input.oninput=classes.onchange=renderCatalogue
 $('#stockClose').onclick=()=>modal.close()
 modal.onclose=()=>catalogue.replaceChildren()
 function status(text,warning=false){
  label.textContent=text;label.title=text;label.classList.toggle('warn',warning)
  $('#dropNow').disabled=!drop?.pose
 }
 function cancel(){
  if(!drop)return
  drop=null;down=null;lastEvent=null
  if(tick)cancelAnimationFrame(tick)
  tick=0;tray.hidden=true;document.body.removeAttribute('data-dropping')
  view.previewModel(null);mark();dirty()
 }
 function clear(message='移动到场景内，单击放下　Esc 取消'){
  drop.pose=null;$('#nearest').hidden=true;view.previewAt(null);status(message);dirty()
 }
 function start(id,source=null,move=null){
  cancel()
  const {state,selected}=get(),item=state.index.get(selected)
  const nodes=source?state.local(source):build(id,{},new Map(),{},true)
  const n=source?state.index.get(source):null
  const y=move&&n.pose?n.pose.offset:id==='watch_station'?.84:0
  let width=0,depth=0
  for(const node of nodes){
   const p=node.model.pos,c=Math.cos(node.a),s=Math.sin(node.a)
   for(let i=0;i<p.length;i+=3){
    width=Math.max(width,Math.abs(node.x+p[i]*c+p[i+2]*s))
    depth=Math.max(depth,Math.abs(node.z+p[i+2]*c-p[i]*s))
   }
  }
  drop={id,move,source,test:spacing(state.world,nodes,move),yaw:angle(n?.a??0),pose:null,hit:null,bottom:modelBottom(nodes),width,depth}
  view.previewModel(nodes)
  view.terrain(false,999,999)
  const tile=item?.id.startsWith('tile_')
  const table=n&&!move&&catalog[n.id].family==='店铺陈设'&&Math.max(width,depth)<.65
  anchor.value=n?.pose?.anchor??(wetProp(id)?'water':table?'surface':'ground')
  showPaths()
  lift.value=round(y,4)
  snap.checked=!!tile;snap.disabled=attached()
  $('#dropName').textContent=(move?'移动 ':source?'复制 ':'摆放 ')+catalog[id].name
  document.body.dataset.dropping=''
  tray.hidden=false;view.mark(null);dirty()
  if(tile)drop.hit={point:item,tile:true}
  if(move&&n.pose?.contact){
   const target=state.index.get(n.pose.contact.key)
   if(target)drop.hit={point:{x:n.x,z:n.z,y:n.pose.datum},key:target.key,up:1}
  }else if(move)drop.hit={point:n,tile:true}
  preview()
 }
 function preview(){
  if(!drop)return
  const {hit,id,yaw,width,depth,bottom}=drop
  if(!hit)return clear()
  const {state}=get()
  let {x,z}=hit.point
  const cell=cellAt(x,z)
  if(cell<0)return clear('请在矩形地块内选择落点')
  const tile=surveyCells[cell]
  if(snap.checked&&!attached()){x=tile.x;z=tile.z}
  if(lift.value===''||!lift.checkValidity())return clear('请检查高度')
  const height=state.height(x,z)
  let datum=height,offset=+lift.value
  const pose={x,z,offset,yaw,anchor:water()?'water':'ground',seat:false}
  const top=state.index.get(hit.key)
  if(water())datum=survey.sea
  else if(attached()&&!top?.id.startsWith('tile_')){
   if(!top||hit.up<.255)return clear('指向桌面或其他朝上的平面')
   datum=hit.point.y
   Object.assign(pose,relativeContact(top,x,datum,z,yaw))
   pose.seat=true
  }else if(attached()&&hit.water){pose.anchor='water';datum=survey.sea}
  else if(!wetProp(id)&&['店铺陈设','生活杂物'].includes(catalog[id].family))pose.seat=true
  const C=Math.cos(yaw),S=Math.sin(yaw),r=Math.abs(C)*width+Math.abs(S)*depth,h=Math.abs(C)*depth+Math.abs(S)*width
  let warning=''
  if(cellAt(x-r,z-h)<0||cellAt(x+r,z+h)<0)warning='轮廓越界'
  else if(water()&&height>=survey.sea)warning='落点无水'
  else if(pose.anchor==='ground'){
   if(height+offset<survey.sea-.065)warning='水面下'
   else if(footingAt(x,z))warning='建筑基座内'
   else if(walkway(x,z,r,h))warning='占用'+walkway(x,z,r,h)
   else if(!['sea_guard','bollard_row','cape_shingle','dune_mat','kerb_run','quay_masonry','crosswalk','reflective_divider'].includes(id)){
    const points=[[-1,-1],[1,1],[-1,1],[1,-1]].map(([u,v])=>state.height(x+.68*(C*u*width+S*v*depth),z+.68*(C*v*depth-S*u*width)))
    if(Math.max(...points)-Math.min(...points)>.205)warning='地面高差较大'
   }
  }
  const y=datum+offset-(pose.seat?bottom:0)
  const obstruction=drop.test(x,y,z,yaw,pose.contact?.key)
  if(obstruction&&!warning)warning='靠近'+catalog[obstruction.id].name
  $('#nearest').hidden=!(pose.anchor==='ground'&&!attached()&&warning&&Math.max(width,depth)<4.4)
  drop.pose=pose
  view.previewAt({x,y,z,yaw},!!warning)
  status(cellTag(cell)+'　'+round(y,2)+' m　'+round(yaw/rad,1)+'°　'+(warning||'单击放下'),!!warning)
  dirty()
 }
 function point(e){
  if(!drop)return
  const b=canvas.getBoundingClientRect()
  drop.hit=view.hitPoint((e.clientX-b.x)*2/b.width-1,1-(e.clientY-b.y)*2/b.height,!attached(),drop.move)
  preview()
 }
 function apply(){
  if(!drop?.pose)return
  try{
   const {edits,state}=get()
   const next=planPlacement(state,edits,drop)
   const warn=label.classList.contains('warn')?label.textContent.split('　').at(-1):''
   const id=drop.id
   cancel()
   commit(next.edits)
   select(next.key)
   notice(catalog[id].name+' 已放置　'+(warn?warn+'，请复核':'可撤销'))
  }catch(e){notice(e.message)}
 }
 function turn(sign=1){
  drop.yaw=angle(drop.yaw+15*sign*rad)
  preview()
 }
 canvas.addEventListener('pointerdown',e=>{
  if(!drop)return
  down=e.button===0?[e.clientX,e.clientY]:null
 })
 canvas.addEventListener('pointermove',e=>{
  if(!drop||e.buttons)return
  lastEvent=e
  if(!tick)tick=requestAnimationFrame(()=>{tick=0;if(drop&&lastEvent)point(lastEvent)})
 })
 canvas.addEventListener('click',e=>{
  if(!drop)return
  e.stopImmediatePropagation()
  if(!down||e.button||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return
  point(e);apply()
 },true)
 window.addEventListener('pointerdown',e=>{
  if(drop&&e.target!==canvas&&!tray.contains(e.target))cancel()
 },true)
 window.addEventListener('keydown',e=>{
  if(modal.open&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();modal.close();return}
  if(!drop)return
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cancel();return}
  if(e.ctrlKey||e.metaKey||e.altKey||/INPUT|SELECT/.test(e.target.tagName))return
  if(e.code==='KeyR'){turn(e.shiftKey?-1:1);e.preventDefault();e.stopImmediatePropagation()}
 },true)
 const showPaths=()=>view.paths($('#dropPaths').checked&&anchor.value==='ground'?walkStrips:null)
 $('#dropPaths').onchange=()=>{showPaths();dirty()}
 anchor.onchange=()=>{
  showPaths()
  snap.disabled=attached()
  if(lastEvent)point(lastEvent)
  else preview()
 }
 lift.oninput=snap.onchange=preview
 $('#turnDrop').onclick=e=>turn(e.shiftKey?-1:1)
 $('#cancelDrop').onclick=cancel
 $('#dropNow').onclick=apply
 $('#dropPlan').onclick=()=>{plan();view.terrain(false,999,999);showPaths();view.mark(null);dirty()}
 $('#nearest').onclick=()=>{
  const {test,pose,bottom,width,depth}=drop,{state}=get()
  if(!pose)return
  const opts={...pose,width,depth,yOffset:pose.offset-(pose.seat?bottom:0)}
  const ctx={reserve:walkway,
   test,height:state.height,sea:survey.sea,inBounds:(x,z)=>cellAt(x,z)>=0,
   material:(x,z)=>state.tiles[cellAt(x,z)]?.id.slice(5)
  }
  const facing=Math.round(pose.yaw/Math.PI*2)*Math.PI*.5
  let spot
  for(const yaw of new Set([pose.yaw,facing,angle(facing+Math.PI*.5)])){
   spot=findSpot({...opts,yaw},ctx)
   if(spot){drop.yaw=yaw;break}
  }
  if(!spot){notice('附近没有找到同材质空位，请手动选点');return}
  if(Math.abs(pose.yaw-drop.yaw)>.001)notice('建议角度 '+round(drop.yaw/rad,1)+'° · 确认后放置')
  snap.checked=false;lastEvent=null;drop.hit={point:spot,tile:true};preview()
 }
 function mount(){
  const {state,selected,edits}=get()
  const n=state.index.get(selected),id=n.id
  panel.replaceChildren();panel.hidden=false
  const row=document.createElement('div');row.className='buttons'
  panel.append(row)
  if(id==='palm_bay'||id.startsWith('tile_')){
   row.append(button(id==='palm_bay'?'＋ 在街区摆放模型':'＋ 在本格摆放模型',open))
   return
  }
  if(!canInsert(id)){panel.hidden=true;return}
  row.append(button('复制并摆放',()=>start(id,selected)))
  if(!canMove(selected))return
  row.append(button('移动',()=>start(id,selected,selected),'移动当前实例'))
  const details=document.createElement('details')
  const summary=document.createElement('summary')
  const pose=n.pose
  const title=pose?(isAdded(selected)?'新增物件':'已移动')+' · '+({ground:'地块',water:'水面',surface:'物面'})[pose.anchor]:'位置与朝向'
  summary.textContent=title+'　'+(cellAt(n.x,n.z)<0?'':cellTag(cellAt(n.x,n.z)))
  details.append(summary);panel.append(details)
  details.open=!!pose&&(opened===selected||isAdded(selected))
  details.ontoggle=()=>{if(details.open)opened=selected;else if(opened===selected)opened=null}
  const grid=document.createElement('div');grid.className='coords';details.append(grid)
  const raw=pose??{x:n.x,z:n.z,anchor:wetProp(id)?'water':'ground',offset:round(n.y-(wetProp(id)?survey.sea:state.height(n.x,n.z)),5),yaw:n.a}
  const edit=(k,text,min,max,digits=3)=>{
   const label=document.createElement('label'),input=document.createElement('input')
   const v=round(k==='yaw'?angle(raw.yaw)/rad:raw[k],digits)
   label.textContent=text
   Object.assign(input,{type:'number',value:v,min,max,step:digits===1?.1:.001})
   input.setAttribute('aria-label','定位'+text)
   input.disabled=!!pose?.contact&&['x','z'].includes(k)
   input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
   input.onchange=()=>{
    if(!input.value||!input.checkValidity()){input.value=v;return}
    const next={...raw,[k]:k==='yaw'?+input.value*rad:+input.value}
    if(k==='yaw'&&next.contact)next.contact={...next.contact,angle:next.contact.angle+next.yaw-raw.yaw}
    try{
     const data=planPlacement(state,edits,{id,move:selected,pose:next})
     opened=selected;commit(data.edits)
    }catch(e){notice(e.message);input.value=v}
   }
   label.append(input);grid.append(label)
  }
  edit('x','X',survey.x,survey.x+2*survey.width-.001)
  edit('z','Z',survey.z,survey.z+2*survey.rows-.001)
  edit('offset','升降',-65,65)
  edit('yaw','角度',-360,360,1)
  if(pose){
   const group=document.createElement('div');group.className='buttons'
   const b=button(isAdded(selected)?'移除新增实例':'恢复原位置',()=>{
    commit(resetLocation(state,edits,selected));notice('位置修改已保存 · 可撤销')
   })
   b.className='remove';group.append(b);details.append(group)
   if(pose.contact){
    const note=document.createElement('p'),support=state.index.get(pose.contact.key)
    note.textContent=pose.detached?'原支撑面已变化，请重新选落点。':'贴合 '+catalog[support.id].name+'，用「移动」重新选落点。'
    details.append(note)
   }
  }
 }
 return {mount,cancel,active:()=>!!drop}
}

