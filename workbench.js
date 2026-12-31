import {catalog,library,plotDefaults,build,relativeContact,modelBottom} from './recipe.js'
import {legend,touchesWaves} from './map-ui.js'
import {PlotSession,blankPlot,toCell,makeTag,packed,defaultFooting,canRipple} from './plot-state.js'
import {selectionBox,extractBlock,blockFootprint,rotatedSize,stampBlock,blockAlignment} from './plot-blocks.js'
import {draftRoute,routePoints,routeKinds} from './plot-layout.js'
import {bayPlan,bayDefaults} from './seeded-bay.js'
import {walker} from './stroll.js'
import {connectSky} from './sunlight.js'
import {sectionTool} from './section-tool.js'
import {viewer} from './render.js'
import {cameraCard} from './stills.js'
import {Vector3,Box3,Matrix4} from 'three'
import {OrbitControls} from './vendor/OrbitControls.js'

const $=s=>document.querySelector(s),all=s=>document.querySelectorAll(s)
const canvas=$('#space'),view=viewer(canvas),cam=view.camera,orbit=new OrbitControls(cam,canvas)
const colors=Object.fromEntries(legend.map(([id,,c])=>[id,c]))
const label=Object.fromEntries(legend.map(([id,name])=>[id,name]))
const draftKey='palm-bay.square-plot.draft.v1',assets=window.resources??{}
let terrainEdit=true
let w,dirty=true,grid=false,wave=true,rain=false,last=0,t=0,timer,tool='select'
let brush='grass',radius=0,prop='feather_palm',path='root',preset='ramp',saved=true
const frame=()=>new Promise(r=>requestAnimationFrame(r))
const round=(n,v=3)=>Number(n.toFixed(v))
const el=(type,text,cls='')=>{
 const a=document.createElement(type);a.className=cls
 if(text!=null)a.textContent=text
 return a
}
function btn(parent,name,act,cls=''){
 const b=el('button',name,cls)
 b.onclick=act;parent.append(b);return b
}
function pressed(b,flag){b.setAttribute('aria-pressed',String(flag))}
function title(text,parent){
 const h=el('h3',text);h.append(el('span',null,'space'))
 parent.append(h);return h
}
function thumbnail(id){
 const a=el('img');a.alt='';a.loading='lazy'
 a.onerror=()=>a.remove()
 a.src=assets.thumbs?.[id]||('thumbs/'+id+'.png')
 return a
}
function tell(text,error=false){
 clearTimeout(timer);const e=$('#notice')
 e.textContent=text;e.hidden=false;e.classList.toggle('error',error)
 timer=setTimeout(()=>e.hidden=true,error?4200:2050)
}
function download(name,data,kind){
 const a=el('a')
 a.href=URL.createObjectURL(new Blob([data],{type:kind}))
 a.download=name;document.body.append(a);a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 a.remove()
}
const baseName=()=>w.plan.name.replace(/[^\w\u4e00-\u9fff-]+/g,'-')||'palm-bay'
function remember(){
 try{
  localStorage.setItem(draftKey,JSON.stringify(w.plan))
  $('#saveState').textContent='已存草稿'
 }catch{$('#saveState').textContent='请导出保存'}
 preset='draft';$('#examples').value=preset
}
const boundsCache=new WeakMap()
function worldBounds(n) {
 const g=n.model
 if(!boundsCache.has(g))boundsCache.set(g,new Box3().setFromArray(g.pos))
 return boundsCache.get(g).clone().applyMatrix4(new Matrix4().makeRotationY(n.a).setPosition(n.x,n.y,n.z))
}
function checkedView(){
 return ['total','top','center'].find(k=>$('#'+k).getAttribute('aria-pressed')==='true')
}
function fit(mode='total'){
 const {nodes,sea,origin,columns,rows}=w.world
 if(mode==='center'&&!w.node)mode='total'
 const focus=mode==='center',tile=focus&&w.object<0,subject=focus&&!tile?currentNode():null
 const benthic=subject&&(catalog[subject.id].family==='海洋生物'||['sea_ribbon','ulva_frond','cape_tidepool'].includes(subject.id))
 const heading=(subject?.a??0)+(subject?.id==='lagoon_fish'?1.27:.573)
 const view=mode==='top'?new Vector3(0,1.97,.001):tile?new Vector3(.53,1.46,1.03):subject?
  new Vector3(Math.sin(heading)*1.347,benthic&&subject.id!=='cape_gull'?subject.id==='lagoon_fish'?1.413:2.343:.786,Math.cos(heading)*1.347):
  new Vector3(.628,1.014,1.409)
 view.normalize()
 const right=new Vector3(view.z,0,-view.x).normalize(),up=new Vector3().crossVectors(view,right)
 cam.fov=39
 const tan=Math.tan(cam.fov*Math.PI/360),hidden=document.body.classList.contains('minimal')
 const side=hidden?18:Math.max($('aside.left').getBoundingClientRect().right,innerWidth-$('aside.right').getBoundingClientRect().left)+17
 const top=$('#hint').getBoundingClientRect().bottom+14
 const tray=$('#groundScope'),covered=tray&&!tray.hidden?tray:$('#views')
 const bottom=innerHeight-covered.getBoundingClientRect().top+15
 const border=focus?.74:.966
 const fx=Math.max(.2,1-2*side/innerWidth)*cam.aspect*tan*border,fu=Math.max(.24,1-2*top/innerHeight)*tan*border,fd=Math.max(.24,1-2*bottom/innerHeight)*tan*border
 const ref=new Vector3(origin[0]+columns,0,origin[1]+rows),p=new Vector3()
 let l=Infinity,r=-Infinity,u=-Infinity,d=Infinity,front=-Infinity
 function measure(x,y,z){
  p.set(x,y,z).sub(ref)
  const X=right.dot(p),Y=up.dot(p),Z=view.dot(p)
  front=Math.max(front,Z)
  l=Math.min(l,X-Z*fx);r=Math.max(r,X+Z*fx)
  u=Math.max(u,Y+Z*fu);d=Math.min(d,Y-Z*fd)
 }
 if(tile){
  const n=w.node
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
   const x=n.x+i*.25,z=n.z+j*.25
   measure(x,Math.max(sea,w.world.heightOn(n.cell,x,z)),z)
  }
 }else for(const n of nodes){
  if(subject&&n!==subject&&!n.key.startsWith(subject.key+'.')||!n.model.pos.length)continue
  const {min,max}=worldBounds(n)
  for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z])measure(x,y,z)
 }
 if(!Number.isFinite(l))return focus?fit('total'):undefined
 const depth=Math.max((r-l)/(2*fx),(u-d)/(fu+fd),front+.08)
 const mid=ref.clone().addScaledVector(right,(r+l)*.5).addScaledVector(up,(u+d+(fd-fu)*depth)*.5)
 const box=subject?worldBounds(subject):null,base=subject&&!box.isEmpty()?box.getCenter(p):
  tile?p.set(w.node.x,Math.max(w.world.height(w.node.x,w.node.z),sea),w.node.z):
  p.set(ref.x,Math.max(w.world.height(ref.x,ref.z),sea),ref.z)
 const radius=Math.max(.115,depth-view.dot(base.sub(ref)))
 cam.position.copy(mid).addScaledVector(view,depth)
 cam.near=Math.max(.0009,Math.min(.12,radius*.024,Math.abs(depth-front)*.128));cam.far=350+16*Math.max(columns,rows)+radius
 cam.updateProjectionMatrix()
 orbit.target.copy(cam.position).addScaledVector(view,-radius)
 orbit.maxPolarAngle=1.53;orbit.minDistance=.035;orbit.maxDistance=cam.far*.6
 orbit.update()
 for(let k of ['total','top','center'])pressed($('#'+k),mode===k)
 dirty=true
}
orbit.addEventListener('change',()=>dirty=true)
orbit.addEventListener('start',()=>{for(const id of ['total','top','center'])pressed($('#'+id),false)})
function resize(){
 const d=Math.min(devicePixelRatio*1.427,2,3840/innerWidth,2160/innerHeight,Math.sqrt(5.2e6/(innerWidth*innerHeight)))
 view.size(Math.round(innerWidth*d),Math.round(innerHeight*d));dirty=true
 if(w&&checkedView()&&!tour.active())fit(checkedView())
}
function renderScene(){
 const scene=w.world
 view.load(scene.nodes,true,undefined,undefined,scene)
 dirty=true
}
function showGrid(){
 const tile=w.object<0?w.world.tiles[w.cell]:null
 view.terrain(grid,tile?.x??-999,tile?.z??-999)
 pressed($('#grid'),grid)
}
let nextProblem=0
function showProblems(){
 const items=w.issues||[],host=$('#problems')
 host.hidden=!items.length
 host.replaceChildren()
 if(!items.length){nextProblem=0;return}
 const q=items[nextProblem%items.length]
 const total=items.filter(q=>q.type==='edge'&&q.fillable).length
 const buttons=el('nav')
 const id=makeTag(Math.floor(q.cell/w.world.columns),q.cell%w.world.columns)
 host.append(el('b','岸线检查　'+items.length+' 处'),el('p',id+'　'+q.label),buttons)
 btn(buttons,items.length>1?'依次定位':'定位',()=>{
  nextProblem++
  if(!terrainEdit&&q.owner!==undefined)select(q.owner,true)
  else select(q.cell)
  fit('center')
 })
 if(total&&!terrainEdit)btn(buttons,'补止车柱 × '+total,()=>{
  mode('select');path='root'
  if(change(()=>w.protectShore(),false)){
   fit('center');tell('已加 '+total+' 组止车柱，点击撤销可移除')
  }
 })
 host.title='检查车道是否贴水、被淹，浮标是否搁浅，以及常用陆上模型的锚点。请在预览中复核实际通行空间。'
}
function refresh(reset=false,keep=false){
 if(terrainEdit&&w.object>=0){w.choose(w.cell);path='root'}
 if(reset)renderScene()
 const child=currentNode()
 showProblems()
 view.mark(terrainEdit||tool==='line'?null:child?.key)
 showGrid()
 $('#undo').disabled=!w.undoStack.length;$('#redo').disabled=!w.redoStack.length
 $('#center').disabled=!w.node
 $('#size').textContent=w.plan.name+'　·　'+w.world.columns+' × '+w.world.rows+' 格　·　'+w.world.tiles.length*4+' m²　·　'+w.plan.objects.length+' 个物件'
 $('#materialCount').textContent=w.world.tiles.length+' 格'
 $('#objectCount').textContent='× '+w.feature.length
 const counts={}
 for(const n of w.world.tiles)counts[n.id]=(counts[n.id]||0)+1
 for(const b of all('#paints button')){
  pressed(b,(tool==='paint'?brush:w.object<0?w.entry?.material:null)===b.dataset.paint)
  b.querySelector('small').textContent=counts['tile_'+b.dataset.paint]||''
 }
 const right=$('#inspector'),scroll=keep?right.scrollTop:0
 right.replaceChildren()
 if(!w.node||tool==='block'||tool==='line')worldPanel(right)
 else if(w.object<0)cellPanel(right)
 else objectPanel(right,child)
 right.scrollTop=scroll
 if(!$('#modelList').hidden)modelList()
 if(tool==='block')drawBlock()
 else if(tool==='line')routeSketch.update()
 else hint()
 dirty=true
}
function change(act,keep=true){
 try{
  const changed=act()
  if(changed!==false)remember()
  refresh(changed!==false,keep)
  return true
 }catch(e){tell(e.message,true);refresh(false,keep);return false}
}
function switchPlan(input,name='draft'){
 copy=null
 const plan=new PlotSession(input)
 sounding.close()
 if(w){
  plan.undoStack=[...w.undoStack.slice(-46),w.snapshot()]
 }
 w=plan
 renderScene();tool='select';path='root';preset=name;grid=false
 $('#examples').value=name
 if(name==='draft')remember()
 else $('#saveState').textContent='示例地图'
 mode('select');refresh();fit();$('#loading').hidden=true
}
async function sample(key){
 if(key==='bay'){
  const opts={}
  if(location.hash==='#bay'){
   const url=new URLSearchParams(location.search)
   for(const k of Object.keys(bayDefaults))if(url.has(k))opts[k]=k==='dress'?url.get(k)!=='0':Number(url.get(k))
  }
  switchPlan(bayPlan(opts),'bay')
 }else if(key==='draft'){
  const json=localStorage.getItem(draftKey)
  if(!json){tell('暂无草稿，编辑后会自动保存');$('#examples').value=preset;return}
  switchPlan(JSON.parse(json))
 }else{
  const name=key==='reef'?'plot-reef':key==='cafe'?'plot-cafe':key==='quay'?'plot-quay':key==='inlet'?'plot-inlet':'plot-demo'
  const plan=assets.plans?.[name]||await (await fetch('./'+name+'.json')).json()
  switchPlan({...plan,name:key==='reef'?'岩岸潮池':key==='cafe'?'日落小餐台':key==='quay'?'海巡站与沙湾':key==='inlet'?'松林潮湾':'观潮坡道'},key)
 }
}
function select(i,isProp=false,reset=true){
 if(terrainEdit&&isProp)return
 if(reset)mode('select')
 w.choose(i,isProp);path='root'
 if(terrainEdit&&i>=0)grid=true
 refresh(false)
 if((terrainEdit||isProp)&&checkedView()==='center')fit(w.node?'center':'total')
}
function currentNode(){
 if(w.object<0||path==='root')return w.node
 const n=w.world.nodes.find(n=>n.owner===w.object&&n.localPath===path)
 if(n)return n
 path='root';return w.node
}
const methods={
 up:['抬升','每格只抬一次，保留已有坡向和地表细节。','#ffcb86'],
 down:['下压','降低海床可加深近岸水域，海平面保持不变。','#54b8ee'],
 smooth:['平滑','参考周围八格逐步降低突变，重复涂绘可继续柔化。','#ad90e8'],
 level:['找平','设置统一的标高，清除所选格的坡差和自然起伏。','#81ead7'],
 terrace:['台地','同编号的相邻格平滑衔接，不同编号按实际落差立墙。刷回 0 可接回默认地形。','#ffc474'],
 ramp:['拉坡','从起点拖至终点，按直线连接。可指定终点相对起点的升降量。','#ffb47f']
}
let sculptMode='up'
function pickMethod(op){
 sculptMode=op
 for(const b of all('.terrainActions button'))pressed(b,b.dataset.tool===op)
 $('#terraceLines').hidden=op!=='terrace'
 $('#stepLine').hidden=!['up','down'].includes(op)
 $('#softLine').hidden=op!=='smooth';$('#levelLines').hidden=op!=='level';$('#rampLines').hidden=op!=='ramp'
 $('#gradeHelp').textContent=methods[op][1]
 if(w)hint()
}
for(const b of all('.terrainActions button'))b.onclick=()=>pickMethod(b.dataset.tool)
$('#flatDeck').onchange=e=>$('#deckLevel').disabled=!e.target.checked
$('#connectGrades').onchange=e=>$('#gradeDelta').disabled=e.target.checked
$('#sampleLevel').onclick=()=>{
 const n=w.world.tiles[w.cell]
 if(!n){tell('先拾取一个地块作为标高参考');return}
 $('#levelHeight').value=round(w.world.height(n.x,n.z),3)
}
pickMethod('up')
const drawTool=()=>tool==='sculpt'||tool==='paint'
function sculptStroke(marks){
 path='root'
 const opt={from:marks.first,to:marks.last}
 const read=id=>{
  const el=$(id)
  if(!el.value.trim()||!Number.isFinite(el.valueAsNumber)||+el.value<+el.min||+el.value>+el.max)throw Error('请输入 '+el.min+' 到 '+el.max+' 之间的数值')
  return el.valueAsNumber
 }
 change(()=>{
  if(sculptMode==='up'||sculptMode==='down')opt.distance=read('#stepHeight')
  if(sculptMode==='level')opt.target=read('#levelHeight')
  if(sculptMode==='terrace'){
   opt.terrace=read('#deckGroup')
   opt.facing=Number($('#deckSkin').value)
   opt.flatten=$('#flatDeck').checked
   if(opt.flatten)opt.target=read('#deckLevel')
  }
  if(sculptMode==='smooth')opt.strength=read('#softness')/100
  if(sculptMode==='ramp'&&!$('#connectGrades').checked)opt.delta=read('#gradeDelta')
  return w.sculpt(marks,sculptMode,opt)
 },false)
}
function hint(){
 const n=$('#hint')
 n.textContent=tool==='line'?'单击加点　·　拖动旋转　·　退格撤点　·　Enter 应用　·　Esc 取消':tool==='block'?blockHint():tool==='sculpt'?methods[sculptMode][0]+'　·　左键拖动　Alt 旋转　Esc 退出':tool==='paint'?label[brush]+'  ·  左键涂绘，松开完成　右键平移':
 placing()?catalog[prop].name+'　·　'+(dock==='surface'?'请点模型的朝上表面':dock==='water'?'点击海面摆放':'点击地面摆放')+'　R 旋转　Esc 结束':
 w.entry?.supports?'选中钢索　·　右侧可跳到任一端立柱调整位置或高度':
 w.object>=0?'已选中 '+catalog[w.node.id].name+'　·　右侧调整参数或移动':
 w.cell>=0?(terrainEdit?'选择左侧材质替换当前格　·　方向键选择邻格':'地块只读　·　切换到地块编辑可调整参数'):
 terrainEdit?'单击选中地块　·　双击聚焦　·　方向键切换邻格':'单击选中物件　·　Shift 单击查看下方地块'
}
function setEditor(ground){
 if(!w||ground===terrainEdit)return
 down=null;copy=null;path='root';sounding.close()
 terrainEdit=ground
 if(ground&&w.object>=0)w.choose(w.cell)
 grid=ground&&w.cell>=0
 mode('select')
 if(!ground){
  $('#modelList').hidden=false
  $('#toggleList').setAttribute('aria-expanded','true')
  $('#toggleList').textContent='收起'
 }
 refresh()
}
$('#tileEdit').onclick=()=>setEditor(true)
$('#assetEdit').onclick=()=>setEditor(false)
function mode(name,source=null,on=null){
 if((terrainEdit?['place','move']:['paint','sculpt','block']).includes(name))return
 pressed($('#tileEdit'),terrainEdit);pressed($('#assetEdit'),!terrainEdit)
 for(const id of ['paint','sculpt','block'])$('#'+id+'Mode').hidden=!terrainEdit
 $('#layers').hidden=$('#placeMode').hidden=terrainEdit
 clearBlock()
 clearGhost()
 routeSketch.close()
 if(name==='line'){sounding.close();routeSketch.restrict()}
 tool=name;document.body.dataset.tool=tool;copy=null
 if(placing()){
  if(name==='move')prop=w.entry.id
  else if(source){copy=structuredClone(source);delete copy.supports;prop=source.id}
  makeGhost(on)
 }
 if(drawTool()||tool==='block'||tool==='line')grid=true
 if(stroke){stroke=null;view.ink(null)}
 for(let k of ['select','paint','sculpt','place','line','block'])pressed($('#'+k+'Mode'),k===tool||k==='place'&&tool==='move')
 $('#tileShelf').hidden=!terrainEdit||name==='place'||name==='move'||name==='sculpt'||name==='block'||name==='line'
 $('#lineShelf').hidden=name!=='line'
 $('#blockShelf').hidden=name!=='block'
 if(name==='block'){
  if(w.cell>=0)selectedArea=selectionBox(w,w.cell)
  drawBlock()
 }
 $('.left .scroll').scrollTop=0
 $('#objectShelf').hidden=name!=='place'&&name!=='move'
 $('#brushSize').hidden=!drawTool()
 $('#reliefShelf').hidden=name!=='sculpt'
 if(name==='place'||name==='move')modelShelf()
 if(w){
  showGrid()
  hint()
 }
}
function paint(indices){
 if(!terrainEdit)return false
 path='root'
 return change(()=>w.paint(indices,brush,$('#keepLevel').checked),false)
}
function paintShelf(){
 for(const [id,name,color] of legend){
  const b=btn($('#paints'),'',()=>{
   brush=id
   if(w.node&&w.object<0&&tool==='select'){paint([w.cell]);return}
   mode('paint');refresh()
  })
  b.dataset.paint=id;b.title=catalog['tile_'+id].name
  const sw=el('i')
  sw.style.setProperty('--tint',color)
  b.append(sw,el('span',name),el('small'))
  $('#fill').append(new Option(name,id))
 }
 $('#fill').value='grass'
}
const staples='slat_bench diner_table diner_plate diner_burger diner_shake diner_fork diner_meal cycle_stop coast_convertible service_pickup boulevard_lamp quay_light sea_guard bollard_row parking_stop kerb_run crosswalk reflective_divider bloom_trough sea_grape feather_palm cape_pine cape_sage cape_yucca cape_oats dune_mat dune_flower cape_outcrop cape_drift cape_shingle cape_gull pier_buoy harbor_boat reef_knuckle sea_window cape_tidepool tide_anemone tide_scallop stone_crab reef_star lagoon_fish rock_urchin sea_ribbon ulva_frond pool_mussels press_box soda_vendor fiesta_table taco_truck compact_excavator solana_diner tidal_records palm_inn bay_market surf_lofts coral_cinema'.split(' ').filter(k=>catalog[k])
const blocked=['palm_bay','harbor_water','boulevard_base','basin_plinth','cape_banks','cape_sand','wild_cape','sand_key','shell_bank','quay_parking','bay_turnaround']
const allProps=library.filter(n=>!n.id.startsWith('tile_')&&!blocked.includes(n.id))
function modelShelf(){
 const cont=$('#models'),query=$('#search').value.trim().toLowerCase(),family=$('#kind').value
 cont.replaceChildren()
 const choices=family==='常用'&&!query?staples.map(id=>catalog[id]):allProps.filter(q=>(family==='常用'||family==='全部模型'||q.family===family)&&(!query||(q.id+' '+q.name+' '+q.desc).toLowerCase().includes(query)))
 $('#propCount').textContent=choices.length+' 种'
 for(const q of choices){
  const b=btn(cont,'',()=>{
   prop=q.id;copy=null
   if(tool!=='place')mode('place')
   else makeGhost()
   for(const item of cont.children)pressed(item,item.dataset.asset===prop)
   hint()
  })
  b.title=q.id;b.dataset.asset=q.id;b.append(thumbnail(q.id),el('span',q.name))
  pressed(b,prop===q.id)
 }
 if(!choices.length)cont.append(el('p','没有匹配的模型'))
}
function modelList(){
 const list=$('#modelList'),top=list.scrollTop
 list.replaceChildren()
 const types=new Map()
 w.feature.forEach((n,i)=>{
  if(!types.has(n.id))types.set(n.id,[])
  types.get(n.id).push(i)
 })
 for(const [id,copies] of types){
  const q=catalog[id],index=copies.indexOf(w.object)
  const b=btn(list,'',()=>select(copies[(index+1)%copies.length],true))
  b.append(thumbnail(q.id),el('span',q.name))
  if(copies.length>1)b.append(el('small',index<0?'×'+copies.length:(index+1)+'/'+copies.length))
  pressed(b,index>=0)
 }
 if(!w.feature.length)list.append(el('p','通过「摆放」添加模型'))
 list.scrollTop=top
}

function input(parent,q,value,apply){
 const f=el('div',null,'field'),l=el('label',q.label)
 const a=el('input'),b=el('input')
 a.type='number';b.type='range'
 const min=Math.min(value,q.min),max=Math.max(value,q.max)
 const step=q.step??.01
 const sliderMin=q.reach?Math.max(min,round(value-q.reach,6)):min
 const sliderMax=q.reach?Math.min(max,round(value+q.reach,6)):max
 const accurate=t=>{
  const ticks=(value-t)/step
  if(Math.abs(ticks-Math.round(ticks))<1e-6)return step
  return Math.min(step,10**-Math.min(6,String(round(value,6)).split('.')[1]?.length||4))
 }
 a.setAttribute('aria-label',q.label+'数值');b.setAttribute('aria-label',q.label)
 for(const t of [a,b]){
  t.min=t===b?sliderMin:min;t.max=t===b?sliderMax:max;t.step=accurate(+t.min);t.value=round(value,6)
  t.onchange=()=>{
   let v=+t.value
   if(!t.value||!Number.isFinite(v)){t.value=value;return}
   v=Math.max(min,Math.min(max,v))
   if(step===1)v=Math.round(v)
   if(v!==value)apply(round(v,6))
   else t.value=value
  }
 }
 const bar=()=>b.style.setProperty('--fill',(b.value-sliderMin)*100/(sliderMax-sliderMin)+'%')
 b.oninput=()=>{a.value=b.value;bar()};a.oninput=()=>{b.value=a.value;bar()}
 a.onkeydown=e=>{if(e.key==='Enter')a.blur();if(e.key==='Escape'){a.value=value;b.value=value;bar();a.blur()}}
 bar();l.append(a);f.append(l,b);parent.append(f)
}
function line(parent,name,note='',icon=null){
 const a=el('div',null,'line'),s=el('div')
 if(icon)a.append(icon)
 s.append(el('strong',name),el('small',note))
 a.append(s);parent.append(a)
}
const edges=['north','west','south','east']
function newMargins(){
 return {...Object.fromEntries(edges.map(id=>[id,$('#'+id).valueAsNumber])),material:$('#fillExtension').value}
}
function previewGrowth(){
 const {north:N,west:L,south:S,east:E,material}=newMargins()
 const {columns:W,rows:H}=w.world
 const cols=W+L+E,rows=H+S+N
 const m=$('#extendNote'),b=$('#commitExtend'),picture=$('#expansion')
 if(![N,S,L,E].every(v=>Number.isInteger(v)&&v>=0)||cols>64||rows>64){
  m.textContent='请输入非负整数，扩展后最多 64 列、64 行。';b.disabled=true;return
 }
 const ctx=picture.getContext('2d'),cw=picture.width,ch=picture.height
 const scale=Math.min((cw-6)/cols,(ch-6)/rows),x=(cw-cols*scale)/2,y=(ch-rows*scale)/2
 ctx.clearRect(0,0,cw,ch)
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const c=i-L,r=j-N,current=c>=0&&c<W&&r>=0&&r<H
  const sample=w.world.tiles[Math.min(H-1,Math.max(0,r))*W+Math.min(W-1,Math.max(0,c))]
  ctx.fillStyle=colors[current||material==='edge'?sample.id.slice(5):material]
  ctx.globalAlpha=current?.53:1
  const gap=scale>6?1:0
  ctx.fillRect(x+i*scale,y+j*scale,scale-gap,scale-gap)
 }
 ctx.globalAlpha=1;ctx.strokeStyle='#9affde';ctx.lineWidth=2.5
 ctx.strokeRect(x+L*scale,y+N*scale,W*scale,H*scale)
 m.textContent=cols+' × '+rows+' 格　·　'+(4*cols*rows)+' m²　·　新增 '+(cols*rows-W*H)+' 格'
 b.disabled=W===cols&&H===rows
}
function openExtend(){
 $('#extension').showModal();previewGrowth()
}
for(const [id,name] of legend)$('#fillExtension').append(new Option(name,id))
$('#cancelExtend').onclick=()=>$('#extension').close()
$('#extendPlan').oninput=previewGrowth
$('#extendPlan').onsubmit=e=>{
 e.preventDefault()
 const v=newMargins(),modeId=checkedView()
 $('#extension').close()
 if(change(()=>w.extend(v),false)){
  mode('select');refresh();fit(modeId==='top'?'top':'total')
  tell('边界已扩展，原物件保留世界坐标')
 }
}
function worldPanel(p){
 const {plan,world}=w
 const name=el('input');name.value=plan.name;name.id='name';name.maxLength=42
 name.setAttribute('aria-label','地图名称')
 name.onchange=()=>change(()=>w.apply(d=>d.name=name.value.trim()||'未命名地形'))
 title('蓝图名称',p);p.append(name)
 const map=el('canvas');map.id='map'
 const factor=Math.max(8,Math.min(42,Math.ceil(400/Math.max(world.rows,world.columns))))
 map.width=world.columns*factor;map.height=world.rows*factor
 const aspect=world.columns/world.rows
 const mapFrame=el('div');mapFrame.id='mapFrame';mapFrame.append(map)
 mapFrame.style.width='min(100%,'+(26*aspect)+'vh)'
 const ctx=map.getContext('2d')
 for(let r=0;r<world.rows;r++)for(let c=0;c<world.columns;c++){
  const m=toCell(plan.rows[r][c]).material
  ctx.fillStyle=colors[m];ctx.fillRect(c*factor,r*factor,factor-1,factor-1)
 }
 ctx.beginPath()
 for(let r=0;r<world.rows;r++)for(let c=0;c<world.columns;c++){
  const n=world.tiles[r*world.columns+c],x=c*factor,y=r*factor
  if(c>0&&n.terrace!==world.tiles[n.cell-1].terrace){ctx.moveTo(x,y);ctx.lineTo(x,y+factor)}
  if(r>0&&n.terrace!==world.tiles[n.cell-world.columns].terrace){ctx.moveTo(x,y);ctx.lineTo(x+factor,y)}
 }
 ctx.lineWidth=Math.max(2,factor*.108);ctx.strokeStyle='#ffe0a2';ctx.stroke()
 for(const q of w.feature){
  ctx.fillStyle='#f5f2d0';ctx.strokeStyle='#112837';ctx.lineWidth=Math.max(1,factor*.038);ctx.beginPath()
  ctx.arc((q.x-plan.origin[0])*.5*factor,(q.z-plan.origin[1])*.5*factor,.118*factor,0,Math.PI*2)
  ctx.fill();ctx.stroke()
 }
 if(plan.inspection){
  const {x,z,yaw=0}=plan.inspection
  ctx.save();ctx.translate((x-plan.origin[0])*.5*factor,(z-plan.origin[1])*.5*factor)
  ctx.rotate(-yaw*Math.PI/180);const r=Math.max(4,factor*.263)
  ctx.beginPath();ctx.moveTo(0,r);ctx.lineTo(-.65*r,-.72*r);ctx.lineTo(0,-.427*r);ctx.lineTo(.65*r,-.72*r);ctx.closePath()
  ctx.fillStyle='#6effe2';ctx.strokeStyle='#113947';ctx.lineWidth=1.4;ctx.fill();ctx.stroke();ctx.restore()
 }
 if(tool==='block'){
  const base=ctx.getImageData(0,0,map.width,map.height)
  map.outline=(rect,warning=false)=>{
   ctx.putImageData(base,0,0)
   if(!rect)return
   const weight=Math.max(factor*.093,2.2),pad=weight*.5
   const box=[factor*rect.x+pad,factor*rect.z+pad,rect.cols*factor-weight,rect.rows*factor-weight]
   ctx.save()
   ctx.fillStyle=warning?'#ff974e49':'#55ffd941';ctx.fillRect(...box)
   ctx.strokeStyle='#091223';ctx.lineWidth=weight*1.86;ctx.strokeRect(...box)
   ctx.strokeStyle=warning?'#ffb788':'#6affdf';ctx.lineWidth=weight;ctx.strokeRect(...box)
   ctx.restore()
  }
 }
 const stat=el('p');stat.id='mapCoord'
 const rest=()=>stat.textContent=world.columns+' 列 × '+world.rows+' 行　 ·　'+(tool==='block'?'拖动框选地块':'点击地图定位')
 rest()
 function coord(e){
  const rect=map.getBoundingClientRect(),r=Math.floor((e.clientY-rect.y)*world.rows/rect.height),c=Math.floor((e.clientX-rect.x)*world.columns/rect.width)
  return [Math.min(world.rows-1,Math.max(0,r)),Math.min(world.columns-1,Math.max(0,c))]
 }
 map.onpointerleave=rest
 map.onpointermove=e=>{
  const [r,c]=coord(e),n=world.tiles[c+world.columns*r]
  stat.textContent=makeTag(r,c)+'　'+label[n.id.slice(5)]+'　'+world.height(n.x,n.z).toFixed(2)+' m'
 }
 const idx=e=>{const [r,c]=coord(e);return r*world.columns+c}
 map.onpointerdown=e=>{if(tool==='block'&&e.button===0)rectStart(e,idx(e))}
 map.addEventListener('pointermove',e=>{if(tool==='block')rectMove(e,idx(e))})
 map.onpointerup=e=>{if(tool==='block')rectEnd(e,idx(e))}
 map.onpointercancel=()=>{blockDown=null}
 map.onclick=e=>{if(tool!=='block')select(idx(e))}
 p.append(mapFrame,stat)
 if(!terrainEdit){
  p.append(el('p','可选择地图中的格子查看标高，切换到地块编辑可修改地形。'))
  return
 }
 const expansion=btn(p,'扩展地图边界',openExtend);expansion.id='resizeMap'
 const b=el('section');p.append(b)
 title('地形基准',b)
 input(b,{label:'海平面 (m)',min:-12,max:12},plan.sea,v=>change(()=>w.apply(d=>d.sea=v)))
 input(b,{label:'随机种子',min:1,max:999,step:1},plan.seed,v=>change(()=>w.apply(d=>d.seed=v)))
 if(plan.generator?.name==='seeded-bay/1'&&plan.generator.settings){
  const initial=plan.generator.settings
  const button=btn(b,'查看初始配方',()=>{
   try{
    bayPlan(initial,true)
    setStarter(true,{...bayDefaults,...initial});$('#create').showModal()
   }catch(err){tell(err.message,true)}
  })
  button.title='查看这张地图生成时的参数。已进行的手工修改保留在当前蓝图中'
 }
 p.append(el('p','西北角 X '+plan.origin[0]+' m　Z '+plan.origin[1]+' m'))
 p.append(el('p','下载蓝图可再次编辑。GLB 保留各物件层级、材质与水面静帧。'))
}
let activeTerrace=-1,editAnchor=-1
function cellPanel(p){
 const n=w.node,{world}=w,[r,c]=w.coords,obj=w.entry
 const sw=el('i',null,'sample');sw.style.setProperty('--tint',colors[obj.material])
 line(p,catalog[n.id].name,makeTag(r,c)+'   2 × 2 m',sw)
 const y=world.height(n.x,n.z),sea=world.sea
 p.append(el('p','中心标高 '+y.toFixed(3)+' m　'+(y<sea?'水深 '+(sea-y).toFixed(2)+' m':'X '+round(n.x)+'　Z '+round(n.z))))
 const moves=el('nav',null,'seg');p.append(moves)
 for(let [symbol,dc,dr] of [['←',-1,0],['↑',0,-1],['↓',0,1],['→',1,0]]){
  const b=btn(moves,symbol,()=>select((r+dr)*world.columns+c+dc))
  b.disabled=c+dc<0||c+dc>=world.columns||r+dr<0||r+dr>=world.rows
 }
 if(!terrainEdit){
  title('地块只读',p)
  btn(p,'在地块编辑中打开',()=>setEditor(true),'aqua').id='unlockTile'
  return
 }
 const h=title('地形参数',p)
 btn(h,'恢复默认',()=>change(()=>w.patch(o=>{delete o.values;delete o.level;delete o.relief;delete o.terrace;delete o.facing})))
 input(p,{label:'基础标高 (m)',min:-64,max:64,reach:1.6},obj.level??plotDefaults(sea)[obj.material],v=>change(()=>w.patch(o=>o.level=v)))
 if(canRipple(obj.material))input(p,{label:'微地形起伏 (%)',min:0,max:200,step:1},round((obj.relief??1)*100,3),v=>change(()=>w.patch(o=>o.relief=v/100)))
 const field=el('details');field.className='terraceField'
 const summary=el('summary','台地 '+(obj.terrace??0)+'　·　'+['自动饰面','灰岩砌块','清水混凝土','夯土条带'][obj.facing??0])
 const near=[]
 for(const [dc,dr,side] of [[-1,0,'西'],[1,0,'东'],[0,-1,'北'],[0,1,'南']]){
  if(c+dc<0||c+dc>=world.columns||r+dr<0||r+dr>=world.rows)continue
  const other=world.tiles[(r+dr)*world.columns+c+dc]
  if(other.terrace===n.terrace)continue
  const x=n.x+dc,z=n.z+dr,delta=world.heightOn(n.cell,x,z)-world.heightOn(other.cell,x,z)
  near.push(side+' '+(delta>.0005?'+':'')+round(delta,3)+' m')
 }
 field.append(summary)
 if(near.length)field.append(el('p','边中点相对邻格高差　'+near.join('　')))
 input(field,{label:'本格台地编号',min:0,max:32,step:1},obj.terrace??0,v=>change(()=>w.patch(o=>{if(v)o.terrace=v;else delete o.terrace})))
 const face=$('#deckSkin').cloneNode(true);face.removeAttribute('id')
 face.value=obj.facing??0
 face.setAttribute('aria-label','本格立面材质')
 face.onchange=()=>change(()=>w.patch(o=>{if(+face.value)o.facing=Number(face.value);else delete o.facing}))
 const f=el('label','立面材质','brushSetting')
 f.append(face);field.append(f,el('p','同编号平滑衔接，跨编号由高侧生成挡墙。可用台地笔刷批量编辑。'))
 field.open=activeTerrace===w.cell
 field.ontoggle=()=>{if(field.isConnected)activeTerrace=field.open?n.cell:-1}
 p.append(field)
 const wets=['waves','tone','clarity']
 const mayFlood=touchesWaves(n,sea)
 const controls=catalog[n.id].controls.filter(q=>mayFlood||!wets.includes(q.key))
 for(const q of controls)input(p,q,n.params[q.key],v=>change(()=>w.patch(o=>{(o.values??={})[q.key]=v})))
}
function objectPanel(p,child){
 const obj=w.entry,n=w.node,model=catalog[obj.id],origin=w.plan.origin
 line(p,model.name,n.slot,thumbnail(obj.id))
 const tools=el('nav',null,'seg')
 if(!obj.supports){
  btn(tools,'移动',()=>mode('move'))
  btn(tools,'复制',()=>mode('place',obj))
 }
 btn(tools,obj.supports?'删除这跨钢索':'删除',removeCurrent,'danger')
 p.append(tools)
 const linked=railLinks(n)
 const jump=(label,key)=>btn(p,label+'  ›',()=>{mode('select');select(w.lookup.get(key).owner,true)},'support')
 if(obj.supports){
  title('钢索端点',p)
  obj.supports.forEach((slot,i)=>jump((i?'终柱 · ':'起柱 · ')+slot,'root.guard_post~'+slot))
  p.append(el('p','柱距 '+n.params.length.toFixed(3)+' m，随两根立柱的位置和高度变化。'))
 }else if(linked.length){
  title('相连钢索',p)
  for(const span of linked)jump('钢索 · '+span.slot,span.key)
  p.append(el('p','移动或调高立柱时钢索随动。删除本柱将同时移除 '+linked.length+' 跨钢索。'))
 }
 if(!obj.supports){
 title('落点与姿态',p)
 const options=el('nav',null,'seg'),attached=obj.anchor==='surface'
 const entries=dependents(n.key)
 for(const [value,name] of [['ground','随地形'],['water','随水位'],['surface',attached?'重贴表面':'贴表面']]){
  const b=btn(options,name,()=>{
   if(value==='surface'){mode('move',null,'surface');return}
   if(placing())mode('select')
   change(()=>w.patch(o=>{
    o.anchor=value;delete o.contact;delete o.datum
    if(value==='water'){delete o.foundation;delete o.anchorAt}
    if(attached)o.seat=true
   }))
  })
  pressed(b,(obj.anchor??'ground')===value)
 }
 p.append(options)
 if(attached){
  const target=w.lookup.get(obj.contact.key),owner=w.feature[target.owner]
  btn(p,'支撑 · '+catalog[target.id].name+'  ›',()=>{
   select(target.owner,true)
   if(target.localPath!=='root'){path=target.localPath;refresh()}
  },'support').title=catalog[owner.id].name+' · '+owner.slot
  for(const [k,label] of [['u','局部横向 (m)'],['v','局部纵向 (m)']]){
   input(p,{label,min:-32,max:32,step:.001,reach:.32},obj.contact[k],v=>change(()=>w.patch(o=>o.contact[k]=v)))
  }
 }
 if(entries.length){
  const list=el('div',null,'supported')
  const b=el('select');b.setAttribute('aria-label','选择支撑的物件')
  b.append(new Option('上面有 '+entries.length+' 件物品…',''))
  for(const o of entries)b.append(new Option(catalog[o.id].name+' · '+o.slot,o.owner))
  b.onchange=()=>{if(b.value!=='')select(+b.value,true)}
  list.append(b);p.append(list)
 }
 const fields=[...attached?[]:[['x','东西 X (m)',origin[0],origin[0]+w.world.columns*2-.001],['z','南北 Z (m)',origin[1],origin[1]+w.world.rows*2-.001]],['offset','垂直偏移 (m)',-3,3],['yaw',attached?'相对转角 (°)':'旋转角度 (°)',-180,180]]
 for(const [k,label,min,max] of fields){
  let v=k==='yaw'&&attached?obj.contact.angle:obj[k]||0
  if(k==='yaw')v=round(((v*180/Math.PI+540)%360+360)%360-180,1)
  input(p,{label,min,max,step:k==='yaw'?1:k==='offset'?.001:.01},v,value=>change(()=>w.patch(o=>{
   if(k==='yaw'&&attached)o.contact.angle=value*Math.PI/180
   else o[k]=k==='yaw'?value*Math.PI/180:value
  })))
 }
 const align=el('label','用模型底面贴合支点','check'),seat=el('input')
 seat.type='checkbox';seat.checked=obj.seat??attached
 seat.onchange=()=>change(()=>w.patch(o=>o.seat=seat.checked))
 align.prepend(seat);p.append(align)
 if(!attached&&obj.anchor!=='water'){
  const base=el('details');base.className='terraceField'
  base.append(el('summary',obj.anchorAt?'偏移支点 · '+obj.anchorAt.join(', ')+' m':'局部支点'))
  for(const [i,label] of ['支点横向 (m)','支点纵向 (m)'].entries()){
   input(base,{label,min:-32,max:32,step:.00001,reach:1.84},obj.anchorAt?.[i]??0,v=>change(()=>w.patch(o=>{
    const pair=o.anchorAt??[0,0]
    pair[i]=v
    if(pair.some(Boolean))o.anchorAt=pair
    else delete o.anchorAt
   })))
  }
  base.append(el('p','在模型的局部坐标中取地面标高。支点跟随旋转，适合把栈站的入口贴在岸边。'))
  base.open=editAnchor===w.object
  base.ontoggle=()=>{if(base.isConnected)editAnchor=base.open?w.object:-1}
  p.append(base)
  const check=el('label','平整模型下方的地基','check'),tick=el('input');tick.type='checkbox';tick.checked=!!obj.foundation
  tick.onchange=()=>change(()=>w.patch(o=>{if(tick.checked)o.foundation=defaultFooting(o.id);else delete o.foundation}))
  check.prepend(tick);p.append(check)
  if(obj.foundation){
   const fixed=el('label','锁定地基标高','check'),hold=el('input');hold.type='checkbox'
   hold.checked=obj.foundation.level!==undefined
   hold.onchange=()=>change(()=>w.patch(o=>{
    if(hold.checked)o.foundation.level=round(w.world.pads[w.plan.objects.slice(0,w.object).filter(m=>m.foundation).length].h,6)
    else delete o.foundation.level
   }))
   fixed.prepend(hold);p.append(fixed)
   if(hold.checked)input(p,{label:'地基标高 (m)',min:-12,max:16},obj.foundation.level,v=>change(()=>w.patch(o=>o.foundation.level=v)))
   for(let [k,label,max] of [['width','地基宽度 (m)',18],['depth','地基进深 (m)',18],['feather','坡面缓冲 (m)',5]]){
    input(p,{label,min:k==='feather'?.05:.1,max},obj.foundation[k]??.7,v=>change(()=>w.patch(o=>o.foundation[k]=v)))
   }
  }
 }
 }
 const section=el('section');p.append(section)
 const h=title('模型参数',section)
 btn(h,'重置本件',()=>change(()=>w.patch(o=>{
  if(path==='root')delete o.values
  if(o.edits)delete o.edits[path]
 })))
 const subtree=w.world.nodes.filter(q=>q.owner===w.object)
 if(subtree.length>1){
  const part=el('select');part.id='part';part.setAttribute('aria-label','组合中的具体模型')
  part.append(new Option('组合 · '+model.name,'root'))
  const nums=new Map()
  for(let q of subtree){
   if(q===n)continue
   nums.set(q.id,(nums.get(q.id)||0)+1)
   const d=q.localPath.split('.').length-2
   part.append(new Option('　'.repeat(d)+catalog[q.id].name+' '+nums.get(q.id),q.localPath))
  }
  part.value=path;part.onchange=()=>{path=part.value;refresh(false,true);if(checkedView()==='center')fit('center')}
  section.append(part)
 }
 for(let q of catalog[child.id].controls){
  if(child.bound?.includes(q.key))continue
  input(section,q,child.params[q.key],v=>change(()=>w.patch(o=>{
   const dest=path==='root'?(o.values??={}):((o.edits??={})[path]??={})
   dest[q.key]=v
  })))
 }
}

// A copied rectangle is a self-contained blueprint. It stays available
// while the user loads a different example or starts a blank map.
let selectedArea=null,fragment=null,stamping=false,stampTurn=0,stampAt=-1,blockDown=null
function clearBlock(){
 selectedArea=null;stamping=false;stampAt=-1;blockDown=null
 $('#map')?.outline?.(null)
 view.ink(null);dirty=true
}
function blockHint(){
 if(stamping)return stampAt<0?'点击目标区域的西北角　·　R 旋转　Esc 取消':'检查高亮范围后应用　·　再次点击可换位置'
 return selectedArea?'可复制或导出选区　·　拖动重新框选':'拖动框选一块矩形地形　·　Alt 旋转　Esc 退出'
}
function fragmentImage(){
 const c=$('#stampMap'),ctx=c.getContext('2d')
 const source=fragment.rows,W=source[0].length,H=source.length,[cols,rows]=rotatedSize(fragment,stampTurn)
 const pitch=Math.min((c.width-16)/cols,(c.height-16)/rows)
 ctx.clearRect(0,0,c.width,c.height)
 ctx.save()
 ctx.translate(c.width*.5,c.height*.5);ctx.rotate(-stampTurn*Math.PI*.5)
 ctx.translate(-W*pitch*.5,-H*pitch*.5)
 ctx.lineWidth=1.2;ctx.strokeStyle='#16273692'
 for(const [i,row] of source.entries())for(const [j,cell] of row.entries()){
  ctx.fillStyle=colors[toCell(cell).material]
  ctx.fillRect(j*pitch,i*pitch,pitch,pitch)
  if(pitch>5)ctx.strokeRect(j*pitch,i*pitch,pitch,pitch)
 }
 if($('#keepProps').checked)for(const o of fragment.objects){
  ctx.beginPath();ctx.fillStyle=o.contact?'#ffba74':'#fff2cc';ctx.strokeStyle='#0a1c2d'
  ctx.arc((o.x-fragment.origin[0])*pitch*.5,(o.z-fragment.origin[1])*pitch*.5,Math.min(5,Math.max(1,pitch*.074)),0,Math.PI*2)
  ctx.fill();ctx.stroke()
 }
 ctx.restore()
 const count=$('#keepProps').checked?fragment.objects.length:0
 $('#blockNote').textContent=cols+' × '+rows+' 格　·　'+(4*cols*rows)+' m²　·　'+count+' 件'
 $('#blockAngle').textContent=((stampTurn+2)%4-2)*90+'°'
}
function stampSettings(){
 return {turn:stampTurn,withProps:$('#keepProps').checked,datum:$('#stampDatum').value,offset:$('#deltaBlock').valueAsNumber}
}
function drawBlock(){
 const r=selectedArea,ready=!!fragment
 $('#areaNote').textContent=r?makeTag(r.z,r.x)+'　'+r.cols+' × '+r.rows+' 格 · '+r.items+' 件':'拖动框选，或点击右侧小地图选一格。'
 $('#copyArea').disabled=$('#saveArea').disabled=!r||stamping
 $('#blockAll').disabled=stamping
 $('#emptyBlock').hidden=ready;$('#prepared').hidden=!ready
 $('#pasteArea').hidden=stamping;$('#stampActions').hidden=!stamping
 if(ready)fragmentImage()
 if(stamping){
  const proj=stampAt<0?null:blockFootprint(w,fragment,stampAt,stampTurn),status=$('#stampNote')
  let warning=proj&&(!proj.fits||proj.items>0)
  status.classList.toggle('warn',!!warning)
  $('#applyStamp').disabled=!proj?.fits
  status.textContent=!proj?'点击地块定位。原有物件会保留。':!proj.fits?'超出边界，请换位置或旋转片段。':
   makeTag(proj.z,proj.x)+'　替换 '+proj.cells.size+' 格地形。'+(proj.items?'原位置有 '+proj.items+' 件物品会保留，请注意避让。':'原有物件保留。')
  if(proj?.fits){
   try{
    const {dy,from,to,edges,fallback,same,spread}=blockAlignment(w,fragment,stampAt,stampSettings())
    const join=from===to?'':'，台地 '+from+' → '+to
    const label=fallback?'没有可接的陆地，改按水位':edges?'按 '+edges+(same?' 个落点取高':' 段外沿取高')+join:''
    status.textContent+=(label?label+'。':'')+'整体'+(dy<-.00005?'下移 ':dy>.00005?'抬升 ':'平移 ')+Math.abs(dy).toFixed(3)+' m。'
    if(spread>.12){
     status.textContent+='边缘设计高差最大 '+spread.toFixed(2)+' m，请检查坡面。';warning=true
    }
   }catch(e){status.textContent=e.message;warning=true;$('#applyStamp').disabled=true}
   status.classList.toggle('warn',!!warning)
  }
  view.ink(proj?.cells,warning?'ff915f':'84e6ff')
  $('#map')?.outline?.(proj,warning)
 }else{
  view.ink(r?.cells,'70f6ce')
  $('#map')?.outline?.(r)
 }
 hint();dirty=true
}
function chooseRectangle(i,j){
 if(stamping)stampAt=j
 else selectedArea=selectionBox(w,i,j)
 drawBlock()
}
function rectStart(e,i){
 if(i==null||i<0)return
 blockDown={id:e.pointerId,cell:i,last:i}
 e.currentTarget.setPointerCapture(e.pointerId)
 chooseRectangle(i,i)
}
function rectMove(e,i){
 if(!blockDown||blockDown.id!==e.pointerId||i==null||i<0||blockDown.last===i)return
 blockDown.last=i;chooseRectangle(blockDown.cell,i)
}
function rectEnd(e,i){
 rectMove(e,i)
 blockDown=null
 if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)
}
function blockCell(e){
 const hit=ray(e,true)
 if(hit)return w.lookup.get(hit.key)?.cell
}
function stockBlock(plan,now=true){
 fragment=plan;stampTurn=0;stampAt=-1;stamping=now
 $('#deltaBlock').value=0;$('#stampDatum').value='sea'
 drawBlock()
}
function rotateBlock(step=1){
 if(!fragment)return
 stampTurn=(stampTurn+step+4)%4;drawBlock()
}
function cancelStamp(){stamping=false;stampAt=-1;drawBlock()}
$('#blockAll').onclick=()=>chooseRectangle(0,w.world.tiles.length-1)
$('#keepProps').onchange=drawBlock
$('#stampDatum').onchange=drawBlock
$('#deltaBlock').oninput=drawBlock
$('#copyArea').onclick=()=>{
 try{
  const plan=extractBlock(w,selectedArea,$('#keepProps').checked)
  stockBlock(plan)
  tell('已复制 '+(plan.rows.length*plan.rows[0].length)+' 格，可换地图后再粘贴。')
 }catch(e){tell(e.message,true)}
}
$('#saveArea').onclick=()=>{
 try{
  const plan=extractBlock(w,selectedArea,$('#keepProps').checked)
  // An exported cut must also open on its own with fresh surrounding edges.
  new PlotSession(plan)
  download(baseName()+'-'+makeTag(selectedArea.z,selectedArea.x)+'.json',packed(plan),'application/json')
 }catch(e){tell(e.message,true)}
}
$('#openArea').onclick=()=>$('#blockFile').click()
$('#blockFile').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 try{
  const {readBlueprint}=await import('./plot-glb.js')
  const plan=await readBlueprint(file)
  if(plan.schema!=='square-plot/1')throw Error('请选择搭建台导出的地块蓝图')
  if(plan.rows?.length>64||plan.rows?.[0]?.length>64)throw Error('请先导出不超过 64 × 64 格的选区')
  const clip=new PlotSession(plan)
  stockBlock(clip.plan)
  tell('已读入地块片段，当前地图保持原样。')
 }catch(err){tell(err.message,true)}
 finally{e.target.value=''}
}
$('#turnLeft').onclick=()=>rotateBlock()
$('#turnRight').onclick=()=>rotateBlock(-1)
$('#pasteArea').onclick=()=>{stamping=true;stampAt=-1;drawBlock()}
$('#resetStamp').onclick=cancelStamp
$('#applyStamp').onclick=()=>{
 const settings=stampSettings()
 const rect=blockFootprint(w,fragment,stampAt,stampTurn)
 if(!rect.fits)return
 if(!change(()=>stampBlock(w,fragment,stampAt,settings),false)){drawBlock();return}
 const count=settings.withProps?fragment.objects.length:0
 selectedArea=blockFootprint(w,fragment,stampAt,stampTurn)
 cancelStamp()
 tell('已铺设 '+rect.cells.size+' 格，新增 '+count+' 件。可整步撤销。')
}

let stroke=null,down=null,copy=null
let ghost=null,dock='ground',azimuth=0,hoverEvent=null,hoverFrame=0
const placing=()=>tool==='place'||tool==='move'
const railLinks=n=>n?.id==='guard_post'?w.feature.filter(o=>o.pose?.supports?.includes(n.slot)):[]
const dependents=key=>w.feature.filter(o=>o.pose?.contact?.key===key||o.pose?.contact?.key.startsWith(key+'.'))
const degree=Math.PI/180
function removeCurrent(){
 if(w.object<0)return
 const linked=railLinks(w.node)
 const count=[w.node,...linked].reduce((v,o)=>v+dependents(o.key).length,0)
 mode('select')
 if(!change(()=>w.remove(),false))return
 const notes=[]
 if(linked.length)notes.push('连同 '+linked.length+' 跨钢索一起删除')
 if(count)notes.push(count+' 件摆件保留在原地，已落到地形上')
 if(notes.length)tell(notes.join('。')+'。可撤销。')
}
function clearGhost(){
 if(hoverFrame)cancelAnimationFrame(hoverFrame)
 hoverFrame=0;hoverEvent=null
 if(ghost){view.previewModel(null);dirty=true}
 ghost=null
}
function makeGhost(on=null){
 clearGhost()
 const from=tool==='move'?w.entry:copy
 const nodes=build(prop,from?.values,new Map(),from?.edits??{},true)
 const isSea=['pier_buoy','harbor_boat','watch_station','berthed_launch','sea_window','reef_knuckle','cape_tidepool'].includes(prop)
 const handItem=['diner_plate','diner_burger','diner_shake','diner_fork','diner_meal','diner_napkin','diner_sauce_tray','diner_shaker','diner_napkin_box'].includes(prop)
 dock=on??from?.anchor??(from?'ground':isSea?'water':handItem?'surface':'ground')
 azimuth=from?.yaw??0
 ghost={bottom:modelBottom(nodes)}
 view.previewModel(nodes)
 $('#placingTitle').textContent=(tool==='move'?'移动 · ':copy?'复制 · ':'摆放 · ')+catalog[prop].name
 $('#placingTitle').title=$('#placingTitle').textContent
 refreshGhost()
}
function refreshGhost(){
 for(const b of all('#anchors button'))pressed(b,b.dataset.anchor===dock)
 $('#snap').disabled=dock==='surface'
 $('#rotated').textContent=round(azimuth/degree,1)+'°'
 if(hoverEvent)showDrop()
 else hint()
}
function rotateGhost(step){
 azimuth=Math.atan2(Math.sin(azimuth+step*degree),Math.cos(azimuth+step*degree))
 refreshGhost()
}
for(const b of all('#anchors button'))b.onclick=()=>{dock=b.dataset.anchor;refreshGhost()}
$('#rotateLess').onclick=()=>rotateGhost(-15)
$('#rotateMore').onclick=()=>rotateGhost(15)
$('#donePlacing').onclick=()=>{mode('select');refresh(false,true)}
function ray(e,only,ignore=null){
 const b=canvas.getBoundingClientRect()
 return view.hitPoint((e.clientX-b.x)/b.width*2-1,1-(e.clientY-b.y)/b.height*2,only,ignore)
}
// Non-destructive polyline sketch. Only Apply creates blueprint entries.
const routeSketch=(()=>{
 const choose=$('#lineKind'),host=$('#linePreview'),stats=$('#lineStats'),pitch=$('#linePitch')
 let raw=[],pts=[],trial=null,mouse=null,hover=0,lastEvent=null,error=''
 const getKind=()=>choose.value
 const previous=new Map()
 let paving
 function restrict(){
  if(paving===terrainEdit)return
  if(paving!==undefined)previous.set(paving,choose.value)
  paving=terrainEdit
  choose.replaceChildren()
  for(const [key,c] of Object.entries(routeKinds))if(!!c.pave===paving)choose.append(new Option(c.name,key))
  if(previous.has(paving))choose.value=previous.get(paving)
  settings()
 }
 function close(){
  raw=[];pts=[];trial=null;mouse=null;error='';lastEvent=null
  host.replaceChildren()
  if(hover)cancelAnimationFrame(hover)
  hover=0
 }
 function settings(){
  const type=routeKinds[getKind()],pave=!!type.pave
  $('#lineItems').hidden=pave;$('#lineRail').hidden=getKind()!=='rail';$('#linePave').hidden=!pave
  if(!pave){pitch.min=type.min;pitch.max=type.max;pitch.value=type.pitch}
  $('#lineExplain').textContent=pave?'点选起点和转角，路线自动贴合格心。默认保留原标高，重复经过同一格只铺一次。':getKind()==='rail'?'按段均分柱距，拐角共用同一根立柱。建成后每根立柱与钢索均可单选。':type.submerged?'在水深至少 13 cm 的海床上布置。每丛的高度会根据水深调整。':'按路线总长均匀分布，自动避开重复端点。每个物件都能单独选取。'
  update()
 }
 function opt(){
  return {kind:getKind(),snap:$('#lineSnap').checked,spacing:pitch.valueAsNumber,
   height:$('#lineHeight').valueAsNumber,sag:$('#lineSag').valueAsNumber/100,paint:+$('#linePaint').value,
   width:+$('#lineWidth').value,transplant:$('#lineReplant').checked,grade:$('#lineGrade').checked,existing:w.plan.objects,seed:w.plan.seed}
 }
 function caption(q){
  const info=q.indices?q.indices.size+' 格 · '+q.indices.size*4+' m²'+(q.slope!==null?' · 坡度 '+(100*q.slope).toFixed(1)+'%':''):
    q.posts!=null?q.posts+' 根新立柱 · '+q.samples+' 跨钢索':q.items.length+' 件 · 间距 '+q.spacing.toFixed(2)+' m'
  let result=q.distance.toFixed(2)+' m\n'+info
  if(q.replant?.length)result+='\n绿色圆环 · 移栽 '+q.replant.length+' 株'
  if(q.retained)result+='\n保留 '+q.retained+' 株植物在原处'
  if(q.fixed?.length)result+='\n请核对沿途 '+q.fixed.length+' 个固定物件'
  return result
 }
 function update(){
  if(tool!=='line'||!w)return
  const options=opt()
  pts=routePoints(w.world,raw,options.kind,options.snap);trial=null;error=''
  if(pts.length>1)try{
   for(const b of all('#lineShelf input[type=number]'))if(b.offsetParent&&!b.validity.valid)throw Error(b.parentNode.textContent+' 请输入 '+b.min+' 至 '+b.max)
   trial=draftRoute(w.world,raw,options)
  }catch(e){error=e.message}
  view.ink(trial?.indices,'6cf3c4')
  stats.textContent=error||(trial?caption(trial):pts.length?'请选择终点或下一转角':'在地面单击，标记第一个点')
  stats.classList.toggle('invalid',!!error);host.classList.toggle('invalid',!!error)
  $('#lineCount').textContent=pts.length?pts.length+' 个点':'起点待选'
  $('#lineUndo').disabled=$('#lineClear').disabled=!raw.length
  $('#lineApply').disabled=!trial
  dirty=true;hint()
 }
 function take(e){
  const hit=ray(e,true)
  if(!hit)return null
  const {x,z}=hit.point
  return w.cellAt(x,z)<0?null:[x,z]
 }
 function point(e){
  const q=take(e)
  if(!q){tell('请在地块内选点');return}
  if(raw.length>=128){tell('当前路线点位已满，请分段应用',true);return}
  const t=routePoints(w.world,[q],getKind(),$('#lineSnap').checked)[0]
  if(String(t)===String(pts.at(-1)))return
  raw.push(q);mouse=null;update()
 }
 function move(e){
  lastEvent=e
  if(!hover&&pts.length)hover=requestAnimationFrame(()=>{
   hover=0
   if(tool!=='line'||!lastEvent)return
   const hit=take(lastEvent)
   mouse=hit?routePoints(w.world,[hit],getKind(),$('#lineSnap').checked)[0]:null
   draw()
  })
 }
 function leave(){lastEvent=null;if(mouse){mouse=null;draw()}}
 function draw(){
  if(tool!=='line'||!w)return
  const {height,sea}=w.world,rect=canvas.getBoundingClientRect(),v=new Vector3()
  const pixel=([x,z])=>{
   v.set(x,Math.max(sea,height(x,z))+.058,z).project(cam)
   return v.z>1||v.z< -1?null:[Math.round(rect.x+(v.x+1)*rect.width/2),Math.round(rect.y+(1-v.y)*rect.height/2)]
  }
  const route=pts.map(pixel)
  let svg='',d='',start=true
  for(const p of route){
   if(!p){start=true;continue}
   d+=(start?'M':'L')+p;start=false
  }
  if(d)svg+='<path d="'+d+'"/>'
  const pin=([x,y],r,k='')=>'<circle class="'+k+'" cx="'+x+'" cy="'+y+'" r="'+r+'"/>'
  if(route.at(-1)&&mouse){
   const p=pixel(mouse)
   if(p){
    const [x,z]=pts.at(-1),m=Math.hypot(x-mouse[0],z-mouse[1])
    if(m>.06)svg+='<path class="last" d="M'+route.at(-1)+'L'+p+'"/>'+pin(p,3)+'<text x="'+(p[0]+12)+'" y="'+(p[1]-9)+'">'+m.toFixed(2)+' m</text>'
   }
  }
  if(trial)for(const item of trial.items){
   if(item.id==='guard_span')continue
   const p=pixel([item.x,item.z])
   if(p)svg+=pin(p,3.4)
  }
  for(const o of trial?.replant||[]){
   const p=pixel([o.x,o.z])
   if(p)svg+=pin(p,4,'leaf')
  }
  for(const id of trial?.fixed||[]){
   const {x,z}=w.plan.objects[id],p=pixel([x,z])
   if(p)svg+=pin(p,5,'hold')
  }
  for(const [i,p] of route.entries())if(p)svg+=pin(p,5.6,'pin')+'<text x="'+(p[0]+7)+'" y="'+(p[1]+16)+'">'+(i+1)+'</text>'
  host.innerHTML=svg
 }
 function back(){raw.pop();mouse=null;update()}
 function submit(){
  update()
  if(!trial){tell(error||'请选起点和终点',true);return}
  if(!!routeKinds[trial.kind].pave!==terrainEdit)return
  const data=trial
  try{
   if(!w.route(data)){tell('这些地块已经采用相同设置');return}
  }catch(e){tell(e.message,true);return}
  path='root';grid=false;mode('select');remember();refresh(true)
  tell('已应用 '+routeKinds[data.kind].name+'　·　'+(data.indices?data.indices.size+' 格':data.items.length+' 个物件')+'　·　可整体撤销')
 }
 for(const a of all('#lineShelf input,#lineShelf select'))a.oninput=update
 choose.oninput=null;choose.onchange=settings
 $('#lineUndo').onclick=back
 $('#lineClear').onclick=()=>{close();update()}
 $('#lineApply').onclick=submit
 restrict()
 return {restrict,draw,point,move,leave,back,submit,close,update,hasPoints:()=>!!raw.length}
})()
function dropPoint(e){
 const source=tool==='move'?w.entry:copy,attached=dock==='surface'
 const hit=ray(e,!attached,tool==='move'?w.node?.key:null)
 const n=hit&&w.lookup.get(hit.key)
 if(!n)return {error:'指向地块或模型'}
 if(attached&&(n.owner===undefined||hit.up<.38))return {error:'请选择桌面、台阶等朝上的模型表面'}
 const snap=!attached&&($('#snap').checked||e.shiftKey)
 const x=snap?n.x:round(hit.point.x,attached?6:3),z=snap?n.z:round(hit.point.z,attached?6:3)
 const cell=w.cellAt(x,z)
 if(cell<0)return {error:'落点在地图以外'}
 const opts={...source,x,z,yaw:azimuth,anchor:dock}
 delete opts.contact;delete opts.datum
 if(dock!=='ground'){delete opts.anchorAt;delete opts.foundation}
 let y=w.world.height(x,z),note=catalog[n.id].name,warn=''
 if(attached){
  if(tool==='move'){
   let item=w.feature[n.owner]
   while(item){
    if(item.key===w.node.key)return {error:'不能放在自己支撑的物件上'}
    if(!item.pose?.contact)break
    item=w.feature[w.lookup.get(item.pose.contact.key)?.owner]
   }
  }
  y=hit.point.y
  opts.contact=relativeContact(n,x,y,z,azimuth).contact
  opts.seat=source?.anchor==='surface'?(source.seat??true):true
  if(source?.anchor==='water')opts.offset=0
 }else if(dock==='water'){
  if(y>=w.world.sea-.01)warn='此处无水'
  y=w.world.sea
  if(!source&&prop==='watch_station')opts.offset=.84
 }else{
  if(opts.anchorAt){
   const [a,b]=opts.anchorAt,c=Math.cos(azimuth),s=Math.sin(azimuth)
   const u=x+a*c+b*s,v=z+b*c-a*s
   if(w.cellAt(u,v)<0)return {error:'支点超出地图'}
   y=w.world.height(u,v)
  }
  if(opts.foundation?.level!=null)y=opts.foundation.level
  if(!source&&['feather_palm','cape_pine','cape_oats','cape_yucca','sea_grape'].includes(prop))opts.offset=-.07
  if(!source&&['店铺陈设','生活杂物'].includes(catalog[prop].family))opts.seat=true
  if(y+(opts.offset??0)<w.world.sea-.054)warn='低于水面'
 }
 y+=(opts.offset??0)-(opts.seat?ghost.bottom:0)
 return {x,z,y,opts,warn,note}
}
function showDrop(){
 hoverFrame=0
 if(!placing()||!ghost||!hoverEvent)return
 const {x,y,z,note,warn,error}=dropPoint(hoverEvent)
 view.previewAt(error?null:{x,y,z,yaw:azimuth},!!warn)
 $('#hint').textContent=error||catalog[prop].name+'　·　'+(warn||note)+'　·　'+round(y,3)+' m　·　R 旋转　单击放下'
 dirty=true
}
function hideDrop(){
 hoverEvent=null
 if(!ghost)return
 view.previewAt(null);dirty=true;hint()
}
function finishDrop(e){
 const {x,z,opts,warn,error}=dropPoint(e)
 if(error){tell(error,true);return}
 if(tool==='move'){
  if(change(()=>w.patch(o=>{
   delete o.contact;delete o.datum;delete o.anchorAt;delete o.foundation
   Object.assign(o,opts)
  }))){mode('select');refresh(false,true);if(warn)tell(warn,true)}
  return
 }
 path='root'
 if(change(()=>w.place(prop,x,z,opts),false)){
  if(!e.ctrlKey){mode('select');refresh()}
  else{hideDrop();tell('已放置，继续单击可添加同类实例')}
  if(warn)tell(warn,true)
 }
}
function cellDatum(i){
 const r=Math.floor(i/w.world.columns),c=i%w.world.columns,n=toCell(w.plan.rows[r][c])
 return n.level??plotDefaults(w.plan.sea)[n.material]
}
function dab(e){
 if(!stroke)return
 const hit=ray(e,true),cell=hit&&w.lookup.get(hit.key)?.cell
 if(cell==null)return
 const {columns:W,rows:H}=w.world
 stroke.first??=cell
 const ramp=tool==='sculpt'&&sculptMode==='ramp'
 if(ramp)stroke.clear()
 const a=ramp?stroke.first:stroke.last??cell,x=a%W,y=Math.floor(a/W)
 const dx=cell%W-x,dy=Math.floor(cell/W)-y,steps=Math.max(1,Math.abs(dx),Math.abs(dy))
 for(let t=0;t<=steps;t++)for(let i=-radius;i<=radius;i++)for(let j=-radius;j<=radius;j++){
  const c=Math.round(x+dx*t/steps)+i,r=Math.round(y+dy*t/steps)+j
  if(c>=0&&r>=0&&c<W&&r<H)stroke.add(r*W+c)
 }
 stroke.last=cell
 const tip=w.world.tiles[cell]
 view.terrain(true,tip.x,tip.z)
 view.ink(stroke,tool==='paint'?colors[brush]:methods[sculptMode][2])
 const text=tool==='paint'?label[brush]:methods[sculptMode][0]
 let note='松开完成涂绘'
 if(ramp&&stroke.first!==cell){
  const len=Math.hypot(dx,dy)*2
  const a=w.world.tiles[stroke.first]
  const dy0=$('#connectGrades').checked?tip.params.rise+cellDatum(cell)-a.params.rise-cellDatum(stroke.first):+$('#gradeDelta').value
  note=len.toFixed(1)+' m　坡度 '+(100*dy0/len).toFixed(1)+'%'
 }
 $('#hint').textContent=text+'　·　'+stroke.size+' 格　·　'+note
 dirty=true
}
canvas.addEventListener('pointerdown',e=>{
 if(!w||e.button!==0)return
 if(tool==='block'&&!e.altKey){
  down=null;e.stopImmediatePropagation();rectStart(e,blockCell(e))
 }else if(drawTool()&&!e.altKey){
  e.stopImmediatePropagation();canvas.setPointerCapture(e.pointerId);stroke=new Set();dab(e)
 }else{if(placing())hideDrop();down=e.altKey?null:{x:e.clientX,y:e.clientY}}
},true)
canvas.addEventListener('pointermove',e=>{
 if(blockDown){e.stopImmediatePropagation();rectMove(e,blockCell(e))}
 else if(stroke){dab(e);e.stopImmediatePropagation()}
 else if(tool==='line'){if(!e.buttons)routeSketch.move(e);else routeSketch.leave()}
 else if(placing()&&!e.buttons&&!tour.active()){ 
  hoverEvent=e
  if(!hoverFrame)hoverFrame=requestAnimationFrame(showDrop)
 }
},true)
canvas.addEventListener('pointerleave',()=>{hideDrop();routeSketch.leave()})
canvas.addEventListener('pointercancel',()=>{if(blockDown){blockDown=null;drawBlock();return}stroke=null;down=null;view.ink(null);showGrid();hint();dirty=true})
canvas.addEventListener('pointerup',e=>{
 if(e.button!==0||!w)return
 if(blockDown){e.stopImmediatePropagation();rectEnd(e,blockCell(e));return}
 if(stroke){
  e.stopImmediatePropagation();dab(e)
  const marks=stroke;stroke=null;view.ink(null)
  if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId)
  if(marks.size){marks.delete(marks.last);marks.add(marks.last);if(tool==='sculpt')sculptStroke(marks);else paint(marks)}else hint()
  return
 }
 if(!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>5){down=null;return}
 down=null
 if(placing()){finishDrop(e);return}
 if(tool==='line'){routeSketch.point(e);return}
 const hit=ray(e,terrainEdit||tool!=='select'||e.shiftKey)
 if(!hit){if(tool==='select')select(-1);return}
 const n=w.lookup.get(hit.key)
 if(!n)return
 if(n.owner!==undefined){
  select(n.owner,true)
 }else if(n.cell!==undefined)select(n.cell)
},true)
canvas.ondblclick=()=>{if(w.node&&tool==='select')fit('center')}
canvas.oncontextmenu=e=>e.preventDefault()
for(const modeName of ['select','paint','sculpt','place','line','block'])$('#'+modeName+'Mode').onclick=()=>{
 copy=null;mode(modeName);refresh(false,true)
}
for(const b of all('#brushSize button'))b.onclick=()=>{
 radius=+b.dataset.radius
 for(const q of all('#brushSize button'))pressed(q,q===b)
}
$('#search').oninput=modelShelf;$('#kind').onchange=modelShelf
$('#toggleList').onclick=()=>{
 const list=$('#modelList')
 list.hidden=!list.hidden
 $('#toggleList').setAttribute('aria-expanded',String(!list.hidden))
 $('#toggleList').textContent=list.hidden?'展开':'收起'
 if(!list.hidden)modelList()
}
$('#world').onclick=()=>select(-1)
function historyStep(redo){
 const before=w.world
 if(!w.undo(redo))return
 path='root';mode('select');remember();refresh(true,true)
 if(w.world.rows!==before.rows||w.world.columns!==before.columns||String(before.origin)!==String(w.world.origin))fit()
}
$('#undo').onclick=()=>historyStep(false);$('#redo').onclick=()=>historyStep(true)
window.addEventListener('keydown',e=>{
 if(tour.active()||!w||$('#create').open||$('#extension').open||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return
 if(e.ctrlKey||e.metaKey){
  if(tool==='line'&&e.code==='KeyZ'&&!e.shiftKey&&routeSketch.hasPoints()){e.preventDefault();routeSketch.back();return}
  if(tool==='block'&&e.code==='KeyC'&&selectedArea&&!stamping){e.preventDefault();$('#copyArea').click();return}
  if(terrainEdit&&e.code==='KeyV'&&fragment){e.preventDefault();if(tool!=='block')mode('block');$('#pasteArea').click();return}
  if(e.code==='KeyS'){e.preventDefault();$('#save').click()}
  if(e.code==='KeyY'||e.code==='KeyZ'){
   e.preventDefault();historyStep(e.code==='KeyY'||e.shiftKey)
  }
  return
 }
 if(tool==='line'){
  if(e.code==='Backspace'){e.preventDefault();routeSketch.back();return}
  if(e.code==='Enter'){e.preventDefault();routeSketch.submit();return}
  if(e.code==='Delete'||e.code.startsWith('Arrow'))return
 }
 if(tool==='block'){
  if(e.key==='Escape'&&stamping){cancelStamp();return}
  if(e.code==='KeyR'){e.preventDefault();rotateBlock(e.shiftKey?-1:1);return}
  if(e.code==='Enter'&&stamping&&e.target.tagName!=='BUTTON'){e.preventDefault();$('#applyStamp').click();return}
  if(e.code==='Delete')return
  if(stamping&&stampAt>=0&&e.code.startsWith('Arrow')){
   const [x,z]=[stampAt%w.world.columns,Math.floor(stampAt/w.world.columns)]
   const c=x+Number(e.code==='ArrowRight')-Number(e.code==='ArrowLeft')
   const r=z+Number(e.code==='ArrowDown')-Number(e.code==='ArrowUp')
   if(c>=0&&c<w.world.columns&&r>=0&&r<w.world.rows){stampAt=c+w.world.columns*r;drawBlock()}
   e.preventDefault();return
  }
 }
 if(e.key==='Escape'){
  stroke=null;copy=null;view.ink(null)
  if(tool==='select')select(-1)
  else{mode('select');refresh(false,true)}
 }
 if(!terrainEdit&&e.key==='Delete'&&w.object>=0)removeCurrent()
 if(placing()&&e.code==='KeyR'){e.preventDefault();rotateGhost(e.shiftKey?-15:15)}
 if(e.key.toLowerCase()==='f'&&w.node)fit('center')
 if(e.key.toLowerCase()==='g')$('#grid').click()
 if(w.object<0&&w.cell>=0){
  const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
  if(!dir)return
  e.preventDefault()
  const [dc,dr]=dir,[r,c]=w.coords
  if(r+dr<0||r+dr>=w.world.rows||c+dc<0||c+dc>=w.world.columns)return
  select((r+dr)*w.world.columns+c+dc)
 }
})
for(const id of ['total','top','center'])$('#'+id).onclick=()=>fit(id)
$('#grid').onclick=()=>{
 grid=!grid
 if(!grid&&(drawTool()||tool==='block'||tool==='line')){mode('select');refresh(false,true)}
 showGrid();dirty=true
}
connectSky($('#sky'),view,()=>{dirty=true})
$('#tide').onclick=()=>{wave=!wave;pressed($('#tide'),wave)}
$('#rain').onclick=()=>{rain=!rain;pressed($('#rain'),rain);dirty=true}
cameraCard({view,canvas,button:$('#still'),notify:tell,invalidate:()=>dirty=true,enabled:()=>!tour.active()})
$('#collapse').onclick=()=>{
 const collapsed=document.body.classList.toggle('minimal')
 $('#collapse').textContent=collapsed?'展开面板':'收起面板'
 if(checkedView())fit(checkedView())
}
$('#open').onclick=()=>$('#file').click()
$('#file').onchange=async e=>{
 const file=e.target.files?.[0];if(!file)return
 try{
  const {readBlueprint}=await import('./plot-glb.js')
  const plan=await readBlueprint(file)
  if(plan.schema!=='square-plot/1')throw Error('街区方案与单件请在街区编辑器中导入')
  switchPlan(plan)
  tell('已载入 '+w.plan.name)
 }catch(err){tell(err.message,true)}
 e.target.value=''
}
$('#save').onclick=()=>download(baseName()+'.json',packed(w.plan),'application/json')
$('#glb').onclick=async()=>{
 const b=$('#glb');b.disabled=true;b.textContent='生成中…'
 try{
  await frame()
  const {plotGLB}=await import('./plot-glb.js')
  const data=await plotGLB(w.world.nodes,{name:w.plan.name,blueprint:w.plan})
  download(baseName()+'.glb',data,'model/gltf-binary')
  tell('已生成 GLB · '+(data.byteLength/1048576).toFixed(2)+' MB')
 }catch(e){tell(e.message,true)}finally{b.textContent='导出 GLB';b.disabled=false}
}
let makeBay=false,creating=false
const starterSizes=[[10,9],[bayDefaults.cols,bayDefaults.rows]]
function seedOptions(){
 return {cols:$('#columns').valueAsNumber,rows:$('#rows').valueAsNumber,
  sea:$('#sea').valueAsNumber,seed:$('#baySeed').valueAsNumber,
  bend:$('#bend').valueAsNumber,quay:$('#quayRise').valueAsNumber,dress:$('#populate').checked}
}
function drawPlan(plan){
 const c=$('#bayPlan'),g=c.getContext('2d')
 const H=plan.rows.length,W=plan.rows[0].length
 const side=Math.floor(Math.min((c.width-32)/W,(c.height-32)/H))
 const marginX=Math.floor((c.width-side*W)/2),marginZ=Math.floor((c.height-side*H)/2)
 const used=new Set()
 g.clearRect(0,0,c.width,c.height)
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const {material,level}=plan.rows[j][i],x=marginX+i*side,y=marginZ+j*side
  used.add(material)
  g.fillStyle=colors[material];g.fillRect(x,y,side-1,side-1)
  const slope=level-plan.rows[Math.max(0,j-1)][Math.max(0,i-1)].level
  const shade=Math.max(-.29,Math.min(.23,.047*(level-plan.sea)+.132*slope))
  g.fillStyle=shade<0?'rgba(0,22,48,'+(-shade)+')':'rgba(255,248,218,'+shade+')'
  g.fillRect(x,y,side-1,side-1)
  if(plan.rows[j][i].terrace){
   g.fillStyle='#ffe3b6'
   if(!plan.rows[j+1]?.[i]?.terrace)g.fillRect(x,y+side-4,side,3)
   if(!plan.rows[j][i+1]?.terrace&&plan.rows[j][i+1]?.material!=='path')g.fillRect(x+side-4,y,3,side)
  }
 }
 const z=$('#bayColors')
 z.replaceChildren()
 for(const [id,name,col] of legend)if(used.has(id)){
  const s=el('span',name),sw=el('i');sw.style.background=col;s.prepend(sw);z.append(s)
 }
 $('#bayScale').textContent=(2*W)+' × '+(2*H)+' m　·　'+used.size+' 种地表'
 $('#projectName').placeholder=plan.name
 $('#bayNote').textContent='岸顶标高 '+(plan.sea+plan.generator.settings.quay).toFixed(2)+' m。保存蓝图后，可从地形基准面板调回这组初始参数。'
}
function dimensions(){
 const options=seedOptions(),n=options.cols*options.rows
 $('#bendValue').value=options.bend+'%'
 $('#bend').style.setProperty('--fill',options.bend+'%')
 $('#newSubmit').disabled=creating
 if(!$('#dimensions').checkValidity()){
  $('#estimate').textContent=makeBay?'14–32 列　12–28 行　岸高 1.60–3.20 m':'支持 1 至 64 行或列'
  $('#bayPlan').style.opacity='.28'
  return
 }
 $('#bayPlan').style.opacity='1'
 if(makeBay)drawPlan(bayPlan(options,true))
 $('#estimate').textContent=n+' 格　·　'+n*4+' m²　·　每格边长 2 m'
}
function setStarter(bay,recall=null){
 if(makeBay!==bay||recall){
  starterSizes[+makeBay]=[$('#columns').value||10,$('#rows').value||9]
  const [cols,rows]=starterSizes[+bay]
  $('#columns').value=recall?.cols??cols;$('#rows').value=recall?.rows??rows
 }
 makeBay=bay
 if(recall){
  $('#sea').value=recall.sea;$('#quayRise').value=recall.quay
  $('#baySeed').value=recall.seed;$('#populate').checked=recall.dress;$('#bend').value=recall.bend
  $('#projectName').value=''
 }
 $('#columns').min=bay?14:1;$('#rows').min=bay?12:1
 $('#columns').max=bay?32:64;$('#rows').max=bay?28:64
 $('#quayRise').disabled=$('#coastConfig').disabled=$('#quayOnly').hidden=$('#coastConfig').hidden=$('#bayPaper').hidden=!bay
 $('#blankOnly').hidden=bay
 $('#create').classList.toggle('bay',bay)
 $('#plainMap').setAttribute('aria-pressed',String(!bay));$('#bayMap').setAttribute('aria-pressed',String(bay))
 if(!bay)$('#projectName').placeholder='未命名地形'
 dimensions()
}
$('#plainMap').onclick=()=>setStarter(false)
$('#bayMap').onclick=()=>setStarter(true)
$('#nextSeed').onclick=()=>{
 const n=$('#baySeed').valueAsNumber||1
 $('#baySeed').value=1+(n+Math.floor(998*Math.random()))%999
 dimensions()
}
$('#new').onclick=()=>{setStarter(makeBay);$('#create').showModal()}
$('#dimensions').oninput=dimensions
$('#cancel').onclick=()=>$('#create').close()
$('#create').oncancel=e=>{if(creating)e.preventDefault()}
$('#dimensions').onsubmit=async e=>{
 e.preventDefault()
 if(creating)return
 const opts=seedOptions(),name=$('#projectName').value.trim(),bay=makeBay
 creating=true
 $('#dimensions').inert=true;$('#newSubmit').textContent='正在搭建…'
 try{
  await frame();await frame()
  const plan=bay?bayPlan(opts):blankPlot(opts.cols,opts.rows,$('#fill').value,opts.sea)
  plan.name=name||plan.name
  switchPlan(plan)
  $('#create').close()
  tell('已创建 '+plan.name+'，可撤销回上一张地图')
 }catch(err){
  $('#estimate').textContent=err.message
 }finally{
  creating=false;$('#dimensions').inert=false;$('#newSubmit').textContent='创建地图';$('#newSubmit').disabled=false
 }
}
$('#examples').onchange=()=>sample($('#examples').value).catch(e=>tell(e.message,true))
addEventListener('resize',resize)
let savedPose=false
const tour=walker({button:$('#walk'),canvas,view,orbit,invalidate:()=>dirty=true,
 initial(){
  if(!w)return
  const {sea,origin,columns,rows,height}=w.world
  const midX=origin[0]+columns,midZ=origin[1]+rows
  const n=w.node
  let home=w.plan.inspection||{x:midX,z:origin[1]+Math.min(.29*rows,2),yaw:0,pitch:-15}
  if(n){
   if(w.object<0)home={x:n.x,z:n.z,yaw:Math.atan2(midX-n.x,midZ-n.z)/Math.PI*180,pitch:-19}
   else{
    const yaw=n.a+.37,r=2.56
    const x=Math.min(midX+columns-.09,Math.max(origin[0]+.09,n.x+Math.sin(yaw)*r)),z=Math.min(midZ+rows-.09,Math.max(origin[1]+.09,n.z+Math.cos(yaw)*r))
    home={x,z,yaw:Math.atan2(n.x-x,n.z-z)/Math.PI*180,pitch:-17}
   }
  }
  return {sea,origin,columns,rows,height,home,nodes:w.world.nodes}
 },
 begin(){savedPose=false;down=null;stroke=null;if(placing()||tool==='block'||tool==='line')mode('select')},
 save(pose){
  if(w.apply(p=>p.inspection=pose)){remember();savedPose=true}
  return true
 },
 finish(){refresh(savedPose,true)}
})
const sounding=sectionTool({
 button:$('#profileTool'),canvas,view,map:()=>$('#map'),
 read:()=>w&&{tiles:w.world.tiles,columns:w.world.columns,rows:w.world.rows,origin:w.world.origin,height:w.world.height,sea:w.world.sea,cell:w.cell},
 prepare(){if(placing()||tool==='block'||tool==='line'){mode('select');refresh(false,true)}},
 blocked:()=>!w||placing()||tool==='block'||tool==='line'||tour.active()||!!document.querySelector('dialog[open]'),
 focus:i=>select(i),
 refit(){if(w&&!tour.active()&&checkedView())fit(checkedView())}
})
function loop(ms){
 if(!document.hidden)tour.tick(ms)
 if(!document.hidden&&(dirty||view.pending()||wave&&ms-last>=50||rain&&ms-last>=44)){
  if(wave)t=ms*.001
  view.draw(t,dirty,rain&&!tour.indoors()?1:0,wave,wave)
  if(dirty&&tool==='line')routeSketch.draw()
  dirty=false;last=ms
 }
 requestAnimationFrame(loop)
}
async function boot(){
 resize();paintShelf()
 const prepared=view.precook()
 for(const k of ['常用','全部模型',...new Set(allProps.map(q=>q.family))])$('#kind').append(new Option(k,k))
 let hasDraft=false
 try{hasDraft=!!localStorage.getItem(draftKey)}catch{}
 const key=location.hash.slice(1)
 try{
  await prepared
  await sample(['ramp','inlet','quay','cafe','reef','bay'].includes(key)?key:hasDraft?'draft':'ramp')
 }catch(e){
  tell(e.message,true)
  await sample('ramp')
 }
 if(new URLSearchParams(location.search).has('section'))sounding.open()
 if(assets.standalone)$('#return').href=assets.returnTo||'./palm_bay.html#terrain'
 if(window.parent!==window){
  const back=el('button','返回街区')
  back.id='exitBench'
  back.onclick=()=>window.parent.postMessage('palm-bay:close-workbench','*')
  $('#return').onclick=e=>{e.preventDefault();back.click()}
  $('header').append(back)
 }
 loop(0)
}
boot().catch(e=>{$('#loading').textContent=e.message;console.error(e)})

