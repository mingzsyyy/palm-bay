import {survey,surveyCells,cellAt,cellTag,catalog,footingAt,districtPalette} from './recipe.js'
import {serializePlot,adaptFinish} from './scene-state.js'

// Icon groups only partition the root of the canonical directory. No second asset tree.
export const sections=[
 ['buildings','建筑与店铺','M4 21V4h10v17M14 9h6v12M2 21h20M7.5 8h3M7.5 12h3M7.5 16h3M17 13h.5M17 16h.5',
  'solana_diner tidal_records palm_inn coral_cinema bay_market surf_lofts bay_service watch_station north_roast north_surf north_depot'],
 ['places','街区与广场','M3 20h18M5 17l4-6h6l4 6M9 11V4h7l-2 2 2 2H9M4 10V7M20 10V7',
  'north_lane bay_site sunset_fair palm_court bay_turnaround quay_parking'],
 ['coast','海岸与码头','M3 15q2 3 4 0t4 0 4 0 4 0M3 20q2 3 4 0t4 0 4 0 4 0M5 12h10L12 4zM12 4v8',
  'marsh_reserve palm_marina wild_cape sand_key skerry_chain tide_walk quay_masonry quay_stair tide_staff dock_buffer sea_guard quay_light pelican_sign pier_buoy rock_apron fishing_spot'],
 ['street','交通与街具','M4 11l2-5h12l2 5M3 17v-6h18v6zM5 17v2h2v-2M17 17v2h2v-2M6 14h2M16 14h2',
  'coast_convertible cycle_stop signal_arm press_box soda_vendor corner_blades slat_bench boulevard_lamp hydrant parking_clock'],
 ['plants','植被与花池','M5 18c-5-9 4-13 15-14 1 10-3 18-13 15M3 21 15 9',
  'tree_grille bloom_trough sea_grape feather_palm'],
 ['props','生活与杂物','M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9M8 5.5l9 5',
  'menu_easel recycle_cart curb_litter backdoor_sort vinyl_carrier street_board'],
 ['paving','街道铺装','M4 20 8 4h8l4 16M12 4v3M12 10v3M12 16v4',
  'terrazzo_walk west_plaza quay_walk lane_turn drain_channel crosswalk reflective_divider curb_parking service_cover'],
 ['install','建筑设备','M3 3v5l4 4 5-5-4-4h5l3 4-1 5 6 6-3 3-6-6-5 1-4-3z',
  'deck_package roof_spine loading_lamp service_panel fire_ladder junction_lines roof_door flue_vent'],
 ['terrain','地形与水体','M2 7l10-4 10 4-10 4zM2 12l10 4 10-4M2 17l10 4 10-4',
  'boulevard_base harbor_water basin_plinth']
]
const membership=new Map(sections.flatMap(([key,,,ids])=>ids.split(' ').map(id=>[id,key])))
export const sectionFor=id=>membership.get(id)??'props'
export const legend=[
 ['road','车道','#6d809b'],['drive','车坪','#899095'],['walk','人行道','#c1b8a4'],
 ['path','石径','#dcb485'],['plaza','广场','#c18c7d'],['court','球场','#499c91'],
 ['soil','泥地','#ac794e'],['grass','草坡','#86ad6b'],['rock','岩坡','#918185'],
 ['sand','沙滩','#f5d08d'],['shoal','浅滩','#44b8b0'],['water','海面','#23557e']
]
const swatch=Object.fromEntries(legend.map(([id,,color])=>[id,color]))
export function touchesWaves(n,sea=survey.sea){
 const g=n.model
 if(!g.parts.some(q=>q.surface==='water'))return false
 for(const q of g.parts)if(q.role==='ground'){
  for(let k=q.vertexStart;k<q.vertexStart+q.vertices;k++)if(g.pos[3*k+1]<sea+.338)return true
 }
 return false
}
// A selection stores only survey indices. Rebuilding the recipes, changing
// finishes or undoing an edit never makes it point to a different parcel.
const valid=i=>Number.isInteger(i)&&!!surveyCells[i]
export function rectangle(first,last){
 if(!valid(first)||!valid(last))throw Error('地块地址超出地图')
 const a=surveyCells[first],b=surveyCells[last],set=new Set()
 for(let r=Math.min(a.row,b.row);r<=Math.max(a.row,b.row);r++)
  for(let c=Math.min(a.col,b.col);c<=Math.max(a.col,b.col);c++)set.add(r*survey.width+c)
 return set
}
export function contiguous(state,first){
 if(!valid(first))throw Error('请选择起始地块')
 const id=state.tiles[first].id,set=new Set([first])
 const step=i=>{if(state.tiles[i]?.id===id)set.add(i)}
 for(const i of set){
  const {col}=surveyCells[i]
  if(col)step(i-1)
  if(col<survey.width-1)step(i+1)
  step(i-survey.width);step(i+survey.width)
 }
 return set
}
const editKeys=new Set(['rise','delta','ramp','east','south','brightness','waves','clarity','detail','tone','joint','material','reset'])
export function regionEdit(state,edits,cells,op,amount,first,last){
 const zone=new Set(cells)
 if(!editKeys.has(op))throw Error('未识别的地块操作')
 if(!zone.size||![...zone].every(valid))throw Error('请先框选地块')
 const next={...edits},applied=new Set(),matched=new Set(),bases=new Set()
 let skipped=0,clipped=0
 const water=['waves','clarity','tone'].includes(op)
 const numeric=!['material','reset'].includes(op)
 if(numeric&&!Number.isFinite(amount))throw Error('请输入有效数值')
 if(op==='material'&&!Object.hasOwn(swatch,amount))throw Error('未知的材质')
 // A plane modifies the displacement field relative to the surveyed road,
 // keeping every curb, trench and the structural slab. The endpoints give
 // the run and sign, even when the rectangle is drawn in reverse.
 let plane
 if(op==='ramp'){
  if(first===last||!zone.has(first)||!zone.has(last))throw Error('请指定坡道起点和终点')
  const a=surveyCells[first],b=surveyCells[last],dx=b.col-a.col,dz=b.row-a.row
  const unit=amount/(dx*dx+dz*dz),base=state.tiles[first].params.rise
  if(Math.max(Math.abs(unit*dx),Math.abs(unit*dz))>.62000001)throw Error('坡度过大，请拉长选区或减小总高差')
  plane=t=>({rise:base+((t.col-a.col)*dx+(t.row-a.row)*dz)*unit,east:dx*unit,south:dz*unit})
 }
 for(const i of zone){
  const t=state.tiles[i],ref=surveyCells[i],key=t.key,old=edits[key]||{}
  let vals={...old}
  const controls=catalog[t.id].controls
  if(op==='reset')vals={}
  else if(op==='material'){
   if(!districtPalette(i).includes(amount)){skipped++;continue}
   if(t.id!=='tile_'+amount)vals=adaptFinish(ref,amount,old)
  }else{
   if(water&&!touchesWaves(t)){skipped++;continue}
   const patch=plane?plane(ref):op==='delta'?{rise:t.params.rise+amount}:{[op]:amount}
   let skip=false
   for(const [k,v] of Object.entries(patch)){
    const c=controls.find(q=>q.key===k)
    if(!c){skip=true;break}
    if(c.step===1&&!Number.isInteger(v))throw Error('此项需要整数')
    if(v<c.min-1e-7||v>c.max+1e-7){
     if(plane)throw Error(ref.address+' 坡道超过本格高差范围，请减小数值')
     if(op!=='delta'&&op!=='rise')throw Error(c.label+'范围为 '+c.min+' 至 '+c.max)
     clipped++
    }
    const value=+Math.max(c.min,Math.min(c.max,v)).toFixed(6)
    if(Math.abs(t.inherited[k]-value)<1e-7)delete vals[k]
    else vals[k]=value
   }
   if(skip){skipped++;continue}
  }
  matched.add(i)
  if(Object.keys(old).length===Object.keys(vals).length&&Object.entries(old).every(([k,v])=>v===vals[k]))continue
  if(Object.keys(vals).length)next[key]=vals
  else delete next[key]
  applied.add(i)
  if(['rise','delta','ramp','east','south','reset'].includes(op)){
   const b=footingAt(ref.x,ref.z)
   if(b)bases.add(b)
  }
 }
 return {next:applied.size?next:edits,applied,matched,skipped,clipped,bases}
}

export function mapUI({$,walkStrips,button,view,get,choose,group,plan,dirty,save,finish,begin,applyRegion,blocked}){
 const {width:W,rows:H}=survey,scale=20
 const field=$('#plotMap'),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 canvas.width=W*scale;canvas.height=H*scale
 let grid=true,paths=false,open=false,shown=null,hover=-1,last=0
 const tile=()=>get().state.index.get(get().selected)
 const current=()=>tile()?.params.cell??-1
 function redraw(){
  const {state}=get()
  if(state===shown)return
  shown=state
  for(const {col,row,x,z,cell} of surveyCells){
   const n=state.tiles[cell],a=col*scale,b=row*scale,type=n.id.slice(5)
   const h=state.height(x,z)
   ctx.fillStyle=swatch[type];ctx.fillRect(a,b,scale,scale)
   if(type==='water'||type==='shoal'){
    ctx.fillStyle='rgba(92,239,220,'+Math.min(.5,Math.max(0,(h+4.6)*.132))+')';ctx.fillRect(a,b,scale,scale)
   }
   if(footingAt(x,z)){
    ctx.fillStyle='#221e3158';ctx.fillRect(a,b,scale,scale)
   }
   ctx.strokeStyle='#07132240';ctx.lineWidth=1.26;ctx.strokeRect(a,b,scale,scale)
   if(state.changed.has(n.key)){
    ctx.strokeStyle='#ffac78';ctx.lineWidth=3.5;ctx.strokeRect(a+3,b+3,scale-6,scale-6)
   }
  }
  if(paths){
   const k=scale/survey.span
   ctx.beginPath()
   for(const [,x0,x1,z0,z1] of walkStrips)ctx.rect((x0-survey.x)*k,(z0-survey.z)*k,(x1-x0)*k,(z1-z0)*k)
   ctx.lineWidth=4;ctx.strokeStyle='#203e4a';ctx.stroke()
   ctx.fillStyle='#61ffdb';ctx.fill()
  }
  field.querySelector('img').src=canvas.toDataURL()
 }
 function hint(cell){
  if(batch)return
  const s=cell>=0?surveyCells[cell]:null
  const path=paths&&s&&walkStrips.find(([,x0,x1,z0,z1])=>s.x+1>x0&&s.x-1<x1&&s.z+1>z0&&s.z-1<z1)
  if(path){$('#cellHint').textContent=s.address+'　预留 · '+path[0];return}
  $('#cellHint').textContent=s?s.address+'　'+catalog[get().state.tiles[cell].id].name+'　'+get().state.height(s.x,s.z).toFixed(2)+' m':'点击地图或场景，方向键移至邻格'
 }
 // One tool in the existing editor. Selection is transient, only the
 // ordinary per-instance overrides are written to history and local storage.
 const stage=$('#stage'),paint=$('#plotSelection'),tool=$('#rangeTools')
 const ann=paint.getContext('2d'),op=$('#rangeOp'),amount=$('#rangeNum'),slider=$('#rangeSlider')
 const from=$('#rangeFrom'),to=$('#rangeTo'),msg=$('#rangeCheck'),apply=$('#rangeApply')
 const material=$('#rangeMat'),setMsg=(s,w=false)=>{msg.textContent=s;msg.classList.toggle('warn',w)}
 paint.width=canvas.width;paint.height=canvas.height
 const controls={
  delta:['升降值',.12,-1.2,1.2,.01,'正数抬高，负数降低。保留选区内原来的高差。'],
  rise:['相对初始地形',.1,-1.2,1.2,.01,'统一相对于原始地形的高差，保留每格坡向。'],
  ramp:['终点相对起点',.24,-2.4,2.4,.01,'沿框选方向平滑增加高差。保留路缘，起点沿用原有高差。'],
  brightness:['倍率',1.04,.6,1.32,.01,'只调整表面明度，保留各格的随机细节。'],
  detail:['细节密度',10,0,18,1,'不同材质分别调整磨损、颗粒、草叶等细节。'],
  joint:['缝宽',9,4,30,1,'适用于人行道、石径与广场。'],
  clarity:['清澈度',.92,.22,1,.01,'仅作用于有水的地块，边缘过渡到原有水色。'],
  waves:['倍率',.72,.2,1.65,.01,'只改变有水格的浪幅。所有波浪共享世界坐标和时间。'],
  tone:['配色编号',1,0,2,1,'只改变有水格的配色，保持海床高度不变。'],
  material:[,,,,,'保留适用参数和原始标高。陆地铺装与自然岸线各用一组材质。'],
  reset:[,,,,,'还原所选地块的材质和全部地形参数，模型的独立参数保持不变。']
 }
 let batch=false,drag=null,first=-1,end=-1,mask=new Set(),linked=false,candidate=null,tick=0,lastMove=null
 const addresses=new Map(surveyCells.map(c=>[c.address,c.cell]))
 for(const [kind,name] of legend)material.add(new Option(name,kind))
 material.value='plaza'
 function sliderFill(){
  const a=(+slider.value-Number(slider.min))/(Number(slider.max)-Number(slider.min))
  slider.style.setProperty('--progress',100*a+'%')
 }
 function review(){
  if(!batch)return
  const {state,edits}=get(),key=op.value
  candidate=null;apply.disabled=true
  apply.textContent='应用到选区'
  if(!mask.size){setMsg('选定区域后可预览影响范围。');return}
  if(from.value.trim().toUpperCase()!==cellTag(first)||to.value.trim().toUpperCase()!==cellTag(end)){setMsg('按回车或点选取，更新选区。');return}
  try{
   if(linked&&key==='ramp')throw Error('坡道需要矩形选区，请按选取恢复矩形。')
   if(!$('#rangeNumLine').hidden&&!amount.validity.valid)throw Error('请输入 '+amount.min+' 到 '+amount.max+' 之间的有效数值')
   const result=regionEdit(state,edits,mask,key,key==='material'?material.value:amount.valueAsNumber,first,end)
   const {matched,applied,skipped,clipped,bases}=result
   const details=[]
   view.ink(mask,'ffe58c',matched);dirty()
   if(skipped)details.push('斜纹跳过 '+skipped+' 格')
   if(clipped)details.push('限幅 '+clipped+' 格')
   if(bases.size)details.push(bases.size+' 处地基联动')
   const verdict=matched.size?(applied.size?'将修改 '+applied.size+' 格':'参数已一致'):'没有适用地块'
   setMsg([verdict,...details].join(' · '),!!clipped||!matched.size)
   if(applied.size){
    candidate=result
    apply.disabled=false
    apply.textContent=key==='reset'?'还原 '+applied.size+' 格':'应用到 '+applied.size+' 格'
   }
  }catch(e){view.ink(mask,'ffe58c');dirty();setMsg(e.message,true)}
 }
 function configure(){
  const key=op.value,[title,value,min,max,step,note]=controls[key]
  $('#rangeMatLine').hidden=key!=='material';$('#rangeNumLine').hidden=!title
  $('#rangeNote').textContent=note
  if(title){
   $('#rangeLabel').textContent=title
   for(const input of [slider,amount])Object.assign(input,{min,max,step,value,required:true})
   sliderFill()
  }
  review()
 }
 function outline(){
  ann.clearRect(0,0,paint.width,paint.height)
  ann.fillStyle='#fff8a974';ann.strokeStyle='#fffcbd';ann.lineWidth=5
  ann.beginPath()
  for(const k of mask){
   const {col,row}=surveyCells[k]
   const x=col*scale,y=row*scale,X=x+scale,Y=y+scale
   ann.fillRect(x,y,scale,scale)
   if(!col||!mask.has(k-1)){ann.moveTo(x,y);ann.lineTo(x,Y)}
   if(col===W-1||!mask.has(k+1)){ann.moveTo(X,y);ann.lineTo(X,Y)}
   if(!mask.has(k-W)){ann.moveTo(x,y);ann.lineTo(X,y)}
   if(!mask.has(k+W)){ann.moveTo(x,Y);ann.lineTo(X,Y)}
  }
  ann.stroke()
  if(mask.size){
   const {col,row}=surveyCells[first]
   ann.fillStyle='#ffe577';ann.fillRect(col*scale,row*scale,scale,scale)
  }
  if(drag||!mask.size){view.ink(mask,'ffe58c');dirty()}
  $('#rangeLink').disabled=!mask.size
  $('#rangeLink').textContent=linked?'恢复矩形选区':'连选同材质'
  $('#rangeStats').textContent=mask.size?mask.size+' 格 · '+4*mask.size+' m²'+(linked?' · 相连':''):'拖动框选地块'
  $('#cellHint').textContent=mask.size?cellTag(first)+(linked?' · 同材质连选':' → '+cellTag(end))+' · '+mask.size+' 格':'左图或场景中拖动选择'
  from.value=valid(first)?cellTag(first):'';to.value=valid(end)?cellTag(end):''
  if(!drag)review()
 }
 function box(a,b){
  if(!valid(a)||!valid(b))return
  first=a;end=b;linked=false
  mask=rectangle(a,b);outline()
 }
 function setBatch(value){
  if(value===batch)return
  if(!value)stopDrag()
  const prev=current()
  batch=value
  tool.hidden=paint.hidden=!batch
  $('#rangeMode').setAttribute('aria-pressed',String(batch))
  $('#showGrid').disabled=batch
  $('#showGrid').setAttribute('aria-pressed',String(batch||grid))
  $('article').classList.toggle('ranging',batch)
  stage.classList.toggle('ranging',batch)
  first=end=-1;mask=new Set();linked=false;candidate=null
  view.ink(null)
  if(batch){
   begin()
   if(prev>=0)box(prev,prev)
   else outline()
   $('.inspector').scrollTop=0
  }
  mount();dirty()
 }
 function point(target,x,y){
  if(target===field)return at({clientX:x,clientY:y})
  const r=stage.getBoundingClientRect()
  const k=view.pick((x-r.left)/r.width*2-1,1-2*(y-r.top)/r.height,true)
  return get().state.index.get(k)?.params?.cell??-1
 }
 function stopDrag(){
  if(tick)cancelAnimationFrame(tick)
  tick=0;lastMove=null
  if(!drag)return
  const {target,id}=drag
  drag=null
  if(target.hasPointerCapture(id))target.releasePointerCapture(id)
 }
 function resizeBox(){
  tick=0
  if(!drag||!lastMove)return
  const i=point(drag.target,...lastMove)
  if(valid(i)&&i!==end)box(first,i)
 }
 for(const target of [field,stage]){
  target.addEventListener('pointerdown',e=>{
   if(!open||e.button!==0||drag||(!batch&&!e.shiftKey)||blocked())return
   e.stopImmediatePropagation();e.preventDefault()
   const i=point(target,e.clientX,e.clientY)
   if(!valid(i))return
   if(!batch)setBatch(true)
   drag={id:e.pointerId,target}
   target.setPointerCapture(e.pointerId)
   box(e.shiftKey&&first>=0?first:i,i)
  },true)
  target.addEventListener('pointermove',e=>{
   if(!drag||drag.id!==e.pointerId||drag.target!==target)return
   e.stopImmediatePropagation()
   lastMove=[e.clientX,e.clientY]
   if(!tick)tick=requestAnimationFrame(resizeBox)
  },true)
  target.addEventListener('pointerup',e=>{
   if(!drag||drag.id!==e.pointerId||drag.target!==target)return
   e.stopImmediatePropagation()
   const i=point(target,e.clientX,e.clientY)
   stopDrag()
   if(valid(i))box(first,i)
   else review()
  },true)
  for(const type of ['pointercancel','lostpointercapture'])target.addEventListener(type,e=>{
   if(drag&&drag.target===target&&drag.id===e.pointerId){stopDrag();review()}
  },true)
  target.addEventListener('click',e=>{if(batch&&e.button===0&&!blocked())e.stopImmediatePropagation()},true)
 }
 $('#rangeMode').onclick=()=>setBatch(!batch)
 $('#rangeClose').onclick=()=>setBatch(false)
 $('#rangeGo').onclick=()=>{
  const a=addresses.get(from.value.trim().toUpperCase()),b=addresses.get(to.value.trim().toUpperCase())
  if(!valid(a)||!valid(b)){setMsg('行列地址应在 R01C01 至 R65C53 之间',true);apply.disabled=true;return}
  box(a,b)
 }
 for(const input of [from,to]){
  input.oninput=()=>{apply.disabled=true;setMsg('按回车或点选取，更新选区。')}
  input.onkeydown=e=>{if(e.key==='Enter')$('#rangeGo').click()}
 }
 $('#rangeLink').onclick=()=>{
  if(!mask.size)return
  if(linked)box(first,end)
  else{linked=true;mask=contiguous(get().state,first);outline()}
 }
 apply.onclick=()=>{
  review()
  if(!batch||!candidate)return
  const {next,applied}=candidate
  try{applyRegion(next,applied.size)}catch(e){setMsg(e.message,true)}
 }
 op.onchange=configure;material.onchange=review
 slider.oninput=()=>{amount.value=slider.value;sliderFill();review()}
 amount.oninput=()=>{slider.value=amount.value;sliderFill();review()}
 configure()
 document.addEventListener('keydown',e=>{
  if(!batch||e.defaultPrevented||blocked())return
  if(e.key==='Escape'){
   e.preventDefault();e.stopImmediatePropagation();setBatch(false)
  }
 },true)
 function mount(){
  if(batch&&get().selected!=='root'){setBatch(false);return}
  const {state}=get(),cell=current()
  const parcel=cell>=0
  $('#parcel').hidden=!parcel
  $('#parcel .destination').hidden=$('#parcel .cover-select').hidden=$('#finishHint').hidden=!open
  if(parcel){
   const {row,col,x,z,address}=surveyCells[cell]
   $('#gridRow').value=row+1;$('#gridCol').value=col+1
   $('#parcelAddress').textContent=address
   const h=state.height(x,z),pad=footingAt(x,z)
   const water=h<survey.sea&&touchesWaves(tile())
   const select=$('#finish'),ref=surveyCells[cell]
   if(select.dataset.key!==ref.region){
    select.dataset.key=ref.region
    select.replaceChildren(...districtPalette(cell).map(k=>new Option(catalog['tile_'+k].name,k)))
   }
   select.value=tile().id.slice(5)
   const modified=tile().id!==ref.id
   select.classList.toggle('modified',modified)
   $('#finishHint').textContent=(modified?'原为'+catalog[ref.id].name+'。':'')+(ref.region==='harbor_water'?'保留岸线与水位，调整海床可改变水深。':'换材保留路缘、地基和标线。')
   $('#parcelInfo').textContent='X '+x+'    Z '+z+'  ·  '+(water?'底高 ':'标高 ')+h.toFixed(2)+' m'+(pad?'\n'+catalog[pad].name+'基座内同步整平':water?'\n参考水深 '+Math.max(0,survey.sea-h).toFixed(2)+' m':'')
   last=cell
  }
  view.paths(open&&paths?walkStrips:null)
  view.terrain(open&&(grid||batch),parcel?tile().x:999,parcel?tile().z:999)
  if(!open)return
  redraw()
  const cursor=$('#plotCursor')
  cursor.hidden=!parcel
  if(parcel){
   cursor.style.left=(cell%W+.5)/W*100+'%'
   cursor.style.top=(Math.floor(cell/W)+.5)/H*100+'%'
  }
  if(batch)outline()
  else hint(hover>=0?hover:cell)
  for(const el of document.querySelectorAll('#legend button')){
   const {item}=el.dataset
   const copies=state.types.get(item)
   el.setAttribute('aria-pressed',String(tile()?.id===item))
   el.disabled=!copies?.length
   if(!copies)el.querySelector('small').textContent='0'
   if(copies)el.querySelector('small').textContent=tile()?.id===item&&copies.length>1?tile().globalOrdinal+'/'+copies.length:copies.length>1?'×'+copies.length:''
  }
 }
 function toggle(value){
  if(!value&&batch)setBatch(false)
  open=value
  $('aside').classList.toggle('terrain',open)
  $('#terrainTab').setAttribute('aria-pressed',String(open))
  $('#assetsTab').setAttribute('aria-pressed',String(!open))
  $('#plotPanel').hidden=!open
  $('#list').hidden=open;$('.filter').hidden=open
  $('#collapse').hidden=open
  mount();dirty()
 }
 function focus(i){
  const key=get().state.tiles[i]?.key
  if(!key)return
  if(open)choose(key)
 }
 function at(e){
  const box=field.getBoundingClientRect()
  const i=Math.min(W-1,Math.max(0,Math.floor((e.clientX-box.x)*W/box.width)))
  const j=Math.min(H-1,Math.max(0,Math.floor((e.clientY-box.y)*H/box.height)))
  return i+W*j
 }
 field.onclick=e=>{field.focus({preventScroll:true});focus(at(e))}
 field.onpointermove=e=>{hover=at(e);hint(hover)}
 field.onpointerleave=()=>{hover=-1;hint(current())}
 document.addEventListener('keydown',e=>{
  if(!open||blocked()||batch||e.altKey||e.ctrlKey||e.metaKey||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return
  const step={ArrowRight:1,ArrowLeft:-1,ArrowUp:-W,ArrowDown:W}[e.key]
  if(!step)return
  e.preventDefault()
  let i=current()>=0?current():last
  if((i%W===0&&step===-1)||(i%W===W-1&&step===1))return
  hover=-1;focus(i+step)
 })
 $('#showPaths').onclick=()=>{paths=!paths;shown=null;$('#showPaths').setAttribute('aria-pressed',String(paths));mount();dirty()}
 $('#showGrid').onclick=()=>{grid=!grid;$('#showGrid').setAttribute('aria-pressed',String(grid));mount();dirty()}
 $('#planView').onclick=()=>{grid=true;$('#showGrid').setAttribute('aria-pressed','true');plan();mount()}
 $('#goCell').onclick=()=>{
   const row=+$('#gridRow').value,col=+$('#gridCol').value
   if(!$('#gridRow').reportValidity()||!$('#gridCol').reportValidity()||!row||!col)return
   focus((row-1)*W+col-1)
 }
 for(const key of ['#gridRow','#gridCol'])$(key).onkeydown=e=>{if(e.key==='Enter')$('#goCell').click()}
 $('#finish').onchange=e=>{if(open&&current()>=0)finish(e.target.value)}
 $('#plotExport').onclick=()=>save('palm-bay-plot.json',serializePlot(get().state,get().edits))
 const add=(host,id,label,color)=>{
  const b=button('',()=>group(id),label)
  const name=document.createElement('span'),count=document.createElement('small')
  name.textContent=label;b.dataset.item=id;b.title=catalog[id].name+' · 再次点击切换实例'
  if(color){const dot=document.createElement('i');dot.style.backgroundColor=color;b.append(dot)}
  b.append(name,count);$(host).append(b)
 }
 for(let [kind,label,col] of legend)add('#legend','tile_'+kind,label,col)
 return {toggle,focus,mount,open:()=>open,cell:current,ranging:()=>batch}
}
