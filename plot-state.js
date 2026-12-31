// Pure editing state for the standalone blueprint workbench. It never reads the district save.
import {buildPlot,plotDefaults,catalog} from './recipe.js'

const MAX_HISTORY=48
export function blankPlot(cols,rows,material='grass',sea=-2.32){
 if(!Number.isInteger(cols)||!Number.isInteger(rows)||Math.min(cols,rows)<1||Math.max(cols,rows)>128)throw Error('行列数应在 1 至 128 之间')
 if(!Number.isFinite(sea)||!Object.hasOwn(plotDefaults(sea),material))throw Error('请选择材质与水面基准')
 return {schema:'square-plot/1',name:'未命名地形',origin:[-cols,-rows],seed:48,sea,rows:Array.from({length:rows},()=>Array(cols).fill(material)),objects:[]}
}
export const toCell=s=>typeof s==='string'?{material:s}:s
export const packed=plan=>JSON.stringify(plan,null,2)+'\n'
export const makeTag=(r,c)=>'R'+String(r+1).padStart(2,'0')+'C'+String(c+1).padStart(2,'0')
export const canRipple=id=>['grass','sand','rock','water','shoal','soil'].includes(id)
const names={solana_diner:[10.66,8.46],tidal_records:[10.68,8.47],palm_inn:[11.42,8.03],bay_market:[12.37,7.76],coral_cinema:[13.27,8.69],surf_lofts:[12.56,8.57],service_garage:[14.42,5.92],slat_bench:[2.22,.968],cycle_stop:[2.78,1.68],fiesta_table:[2.42,2.41],soda_vendor:[1.02,.963],bloom_trough:[2.17,.808],coast_convertible:[2.21,5.08],service_pickup:[2.28,4.98]}
export function defaultFooting(id){
 const [width,depth]=names[id]||[1.51,1.5]
 return {width,depth,feather:.74}
}
// Local design review. Only flag things we can locate from the authored
// materials, water datum and actual model anchors. A path can meet a beach.
export function coastIssues(world,plan){
 const {columns:W,rows:H,tiles,height,sea}=world
 const problems=[],poles=new Map()
 const indexAt=(x,z)=>Math.max(0,Math.min(W-1,Math.floor((x-world.origin[0])/2)))+W*Math.max(0,Math.min(H-1,Math.floor((z-world.origin[1])/2)))
 for(const n of world.nodes)if(n.id==='dock_bollard'&&n.anchor==='ground'){
  const k=indexAt(n.x,n.z)
  if(!poles.has(k))poles.set(k,[])
  if(Math.abs(n.y-height(n.x,n.z))<.32)poles.get(k).push(n)
 }
 for(const n of tiles){
  if(!['tile_road','tile_drive'].includes(n.id))continue
  const i=n.cell,c=i%W,r=Math.floor(i/W)
  if(height(n.x,n.z)<sea+.025){
   problems.push({type:'flood',cell:i,label:'车道达到静水位'})
   continue
  }
  for(const [dx,dz,tag] of [[-1,0,'西'],[1,0,'东'],[0,-1,'北'],[0,1,'南']]){
   if(c+dx<0||c+dx>=W||r+dz<0||r+dz>=H)continue
   const shore=tiles[i+dx+dz*W]
   if(height(shore.x,shore.z)>sea+.02)continue
   const x=n.x+.784*dx,z=n.z+.784*dz
   const near=(poles.get(i)||[]).map(q=>[(q.x-x)*dx+(q.z-z)*dz,(q.x-x)*dz-(q.z-z)*dx])
    .filter(([a,b])=>Math.abs(a)<.194&&Math.abs(b)<.945).map(q=>q[1])
   if(near.some(t=>t<-.24)&&near.some(t=>t>.24))continue
   const clear=height(x-.54*dz,z+.54*dx)>sea+.089&&height(x+.54*dz,z-.54*dx)>sea+.089
   problems.push({type:'edge',cell:i,label:tag+'侧车道临水',x,z,yaw:Math.atan2(dx,dz),fillable:clear&&!near.length})
  }
 }
 for(const [j,o] of plan.objects.entries()){
  if(o.anchor==='surface')continue
  const h=height(o.x,o.z)
  const i=Math.min(W*H-1,Math.max(0,indexAt(o.x,o.z)))
  if(o.foundation){
   const a=o.yaw??0,cs=Math.cos(a),sn=Math.sin(a),zone=world.groupAt(o.x,o.z)
   const {width:W,depth:D}=o.foundation
   const grid=(a,len)=>Array.from({length:a+1},(_,i)=>.995*len*(i/a-.5))
   let crossing=false
   for(const dx of grid(Math.ceil(W/.5),W))for(const dz of grid(Math.ceil(D/.5),D)){
    const x=o.x+dx*cs+dz*sn,z=o.z+dz*cs-dx*sn
    if(zone!==world.groupAt(x,z)&&Math.abs(height(x,z)-h)>.04)crossing=true
   }
   if(crossing)problems.push({type:'span',owner:j,cell:i,label:catalog[o.id].name+' 基座跨越高差'})
  }
  if(o.anchor==='water'&&h>=sea-.01)problems.push({type:'dry',owner:j,cell:i,label:catalog[o.id].name+' 下方无水'})
  else if(o.anchor!=='water'&&names[o.id]&&h+(o.offset||0)<sea-.02)problems.push({type:'sunk',owner:j,cell:i,label:catalog[o.id].name+' 低于水面'})
 }
 return problems
}
const clone=x=>structuredClone(x)
export class PlotSession{
 constructor(plan){
  this.cache=new Map()
  this.undoStack=[];this.redoStack=[]
  this.reset(plan)
 }
 reset(input){
  if(input.schema!=='square-plot/1')throw Error('请载入 square-plot/1 蓝图。街区方案可在街区编辑器导入。')
  const plan=clone(input)
  plan.name=typeof plan.name==='string'?plan.name.slice(0,50):'自定义地形'
  plan.objects??=[];plan.sea??=-2.32;plan.seed??=48
  const source=new Map(),result=buildPlot(plan,source)
  this.cache=source
  plan.origin=result.origin
  plan.objects.forEach((o,i)=>{o.slot??='p'+(i+1)})
  this.install({plan,cell:-1,object:-1},result)
  this.undoStack=[];this.redoStack=[]
 }
 install(state,result=null){
  try{
   const world=result||buildPlot(state.plan,this.cache)
   this.world=world
   Object.assign(this,state)
   // Keep raw generated recipes only. Meshes deformed for terrain contact must never become new templates.
   this.cache=new Map(world.nodes.map(n=>[n.code,this.cache.get(n.code)??n.model]))
   this.lookup=new Map(world.nodes.map(n=>[n.key,n]))
   this.feature=world.nodes.filter(n=>n.localPath==='root')
   // Keep optional absolute coordinates current for map overlays, exports
   // and detaching. The local support frame is authoritative on rebuild.
   for(const item of this.feature){
    if(!item.pose)continue
    const {x,z,yaw}=item.pose
    const obj=state.plan.objects[item.owner]
    Object.assign(obj,{x,z,yaw})
    if(item.pose.supports){
     obj.values={...item.pose.values};delete obj.offset
    }
    if(this.object===item.owner)this.cell=this.cellAt(x,z)
   }
   this.issues=coastIssues(world,state.plan)
  }catch(e){
   if(e.message==='Foundations at different levels overlap')throw Error('两处基座高度冲突，请移动模型或缩小基座。')
   throw e
  }
 }
 snapshot(){return {plan:this.plan,cell:this.cell,object:this.object}}
 apply(fn){
  const before=this.snapshot(),after={...before,plan:clone(before.plan)}
  fn(after.plan,after)
  if(JSON.stringify(before.plan)===JSON.stringify(after.plan)){
   this.cell=after.cell;this.object=after.object
   return false
  }
  this.install(after)
  this.undoStack.push(before);if(this.undoStack.length>MAX_HISTORY)this.undoStack.shift()
  this.redoStack=[]
  return true
 }
 undo(reverse=false){
  const from=reverse?this.redoStack:this.undoStack,to=reverse?this.undoStack:this.redoStack
  if(!from.length)return false
  const prev=this.snapshot()
  this.install(from.at(-1));from.pop();to.push(prev);return true
 }
 cellAt(x,z){
  const [a,b]=this.plan.origin,{rows,columns}=this.world
  const c=x===a+2*columns?columns-1:Math.floor((x-a)*.5),r=z===b+2*rows?rows-1:Math.floor((z-b)*.5)
  return c<0||r<0||c>=columns||r>=rows?-1:r*columns+c
 }
 choose(index,prop=false){
  this.object=prop?index:-1
  const n=this.feature[this.object]
  this.cell=n?this.cellAt(n.x,n.z):index
 }
 get node(){return this.object>=0?this.feature[this.object]:this.world.tiles[this.cell]}
 get coords(){return [Math.floor(this.cell/this.world.columns),this.cell%this.world.columns]}
 get entry(){
  if(this.object>=0)return this.plan.objects[this.object]
  if(this.cell<0)return null
  const [r,c]=this.coords
  return toCell(this.plan.rows[r][c])
 }
 patch(fn){
  if(!this.entry)throw Error('请先拾取一个地块或物件')
  const [r,c]=this.coords
  return this.apply((p,state)=>{
   let n
   if(state.object>=0)n=p.objects[state.object]
   else n=p.rows[r][c]=toCell(p.rows[r][c])
   fn(n,p,state)
   if(n.values&&!Object.keys(n.values).length)delete n.values
   if(state.object>=0)state.cell=this.cellAt(n.x,n.z)
  })
 }
 paint(indices,material,keepLevel=false,grades=null,replant=[]){
  if(!Object.hasOwn(plotDefaults(),material))throw Error('未知地块材质')
  const W=this.world.columns,H=this.world.rows
  return this.apply((p,state)=>{
   for(const {index,slot,x,z} of replant){
    const o=p.objects[index]
    if(!o||o.slot!==slot)throw Error('对象有改动，请重新预览路线')
    o.x=x;o.z=z
   }
   const levels=plotDefaults(p.sea),allow=new Set(catalog['tile_'+material].controls.map(c=>c.key))
   for(const k of new Set(indices)){
    if(!Number.isInteger(k)||k<0||k>=W*H)continue
    const r=Math.floor(k/W),c=k%W,orig=toCell(p.rows[r][c])
    if(orig.material!==material){
     const next={material}
     for(const key of ['terrace','facing'])if(orig[key]!==undefined)next[key]=orig[key]
     if(keepLevel)next.level=orig.level??levels[orig.material]
     if(keepLevel&&canRipple(material)&&orig.relief!==undefined)next.relief=orig.relief
     const values=Object.fromEntries(Object.entries(orig.values??{}).filter(([key])=>allow.has(key)&&(keepLevel||!['rise','east','south'].includes(key))))
     for(const ctrl of catalog['tile_'+material].controls)if(Object.hasOwn(values,ctrl.key))values[ctrl.key]=Math.max(ctrl.min,Math.min(ctrl.max,values[ctrl.key]))
     if(Object.keys(values).length)next.values=values
     p.rows[r][c]=Object.keys(next).length===1?material:next
    }
    if(grades?.has(k)){
     const v=toCell(p.rows[r][c])
     v.level=grades.get(k)
     if(v.values){
      for(const key of ['rise','east','south'])delete v.values[key]
      if(!Object.keys(v.values).length)delete v.values
     }
     p.rows[r][c]=v
    }
    state.cell=k;state.object=-1
   }
  })
 }
 route(q){
  if(q.indices)return this.paint(q.indices,q.kind,true,q.levels,q.replant)
  if(!q.items?.length)return false
  return this.apply((plan,state)=>{
   plan.objects.push(...clone(q.items))
   state.cell=-1;state.object=-1
  })
 }
 // A stroke is one immutable transaction. Always sample the previous state
 // for smoothing, so dragging over the same cell twice cannot change its weight.
 sculpt(indices,op,options={}){
  const {columns:W,rows:H}=this.world
  const cells=[...new Set(indices)].filter(k=>Number.isInteger(k)&&k>=0&&k<W*H)
  if(!cells.length)return false
  const {from=cells[0],to=cells.at(-1),distance=.15,strength=.65,target=0,delta}=options
  const material=plotDefaults(this.plan.sea)
  const old=(i,j)=>toCell(this.plan.rows[j][i])
  const base=o=>(o.level??material[o.material])+(o.values?.rise??0)
  const Y=(c,r)=>base(old(c,r))
  const number=n=>Math.round(n*1e6)/1e6
  const inside=i=>Number.isInteger(i)&&i>=0&&i<W*H
  if(!inside(from)||!inside(to))throw Error('无法识别笔画端点')
  const x=from%W,y=Math.floor(from/W),dx=to%W-x,dy=Math.floor(to/W)-y
  const length=dx*dx+dy*dy,first=Y(x,y),fall=delta??Y(x+dx,y+dy)-first
  if(op==='terrace'){
   const {terrace=1,facing=0,flatten=false}=options
   if(!Number.isInteger(terrace)||terrace<0||terrace>32||!Number.isInteger(facing)||facing<0||facing>3)throw Error('台地编号可用 0 至 32 的整数，编号相同处保持连续')
   if(flatten&&(!Number.isFinite(target)||Math.abs(target)>64))throw Error('台面标高范围为 ±64 m')
   return this.apply((p,state)=>{
    for(const i of cells){
     const c=i%W,r=Math.floor(i/W),v=toCell(p.rows[r][c])
     if(terrace)v.terrace=terrace
     else delete v.terrace
     if(facing)v.facing=facing
     else delete v.facing
     if(flatten){
      v.level=target
      if(v.values){
       delete v.values.rise;delete v.values.east;delete v.values.south
       if(!Object.keys(v.values).length)delete v.values
      }
      if(canRipple(v.material))v.relief=0
     }
     p.rows[r][c]=Object.keys(v).length===1?v.material:v
    }
    state.cell=to;state.object=-1
   })
  }
  if(!['up','down','level','smooth','ramp'].includes(op))throw Error('请选择地形操作')
  if(![distance,strength,target,fall].every(Number.isFinite)||distance<.01||distance>3||strength<0||strength>1)throw Error('请检查笔刷数值')
  if(op==='ramp'){
   if(!length)throw Error('向另一格拖动，指定坡道终点')
   if(Math.max(Math.abs(fall*dx),Math.abs(fall*dy))>length*.6200001)
    throw Error('坡差超过每格 0.62 m，请拉长坡道或减小高差')
  }
  return this.apply((p,state)=>{
   for(const i of cells){
    const c=i%W,r=Math.floor(i/W),v=p.rows[r][c]=toCell(p.rows[r][c])
    const controls=v.values??={}
    const h=Y(c,r)
    if(op==='up'||op==='down'){
     v.level=number((v.level??material[v.material])+(op==='up'?distance:-distance))
    }else if(op==='smooth'){
     let sum=0,total=0
     for(let u=Math.max(0,c-1);u<=Math.min(W-1,c+1);u++)for(let j=Math.max(0,r-1);j<=Math.min(H-1,r+1);j++){
      if((old(u,j).terrace??0)!==(v.terrace??0))continue
      const k=(u===c?2:1)*(j===r?2:1)
      sum+=Y(u,j)*k;total+=k
     }
     v.level=number(h+(sum/total-h)*strength)
     delete controls.rise
     if(controls.east)controls.east=number(controls.east*(1-strength))
     if(controls.south)controls.south=number(controls.south*(1-strength))
     if(canRipple(v.material))v.relief=number((v.relief??1)*(1-strength*.64))
    }else{
     delete controls.rise;delete controls.east;delete controls.south
     if(canRipple(v.material))v.relief=0
     if(op==='level')v.level=number(target)
     else{
      const t=((c-x)*dx+(r-y)*dy)/length
      v.level=number(first+fall*Math.min(1,Math.max(0,t)))
      if(t>=0&&t<=1){
       if(dx)controls.east=number(fall*dx/length)
       if(dy)controls.south=number(fall*dy/length)
      }
     }
    }
    if(!Number.isFinite(v.level)||Math.abs(v.level)>64)throw Error('标高超出范围，请将基础标高设在 ±64 m 内')
    if(!Object.keys(controls).length)delete v.values
   }
   state.cell=to;state.object=-1
  })
 }
 // Grow the map without translating existing models, shuffling tile seeds or
 // losing camera bookmarks. Only the radius around the former edge is re-blended.
 extend({north=0,south=0,west=0,east=0,material='edge'}={}){
  const {columns:W,rows:H}=this.world,w=W+west+east,h=H+north+south
  if(![west,east,north,south].every(v=>Number.isInteger(v)&&v>=0)||w>128||h>128)throw Error('扩展后的行列上限为 128')
  if(material!=='edge'&&!Object.hasOwn(plotDefaults(),material))throw Error('请选择边缘材质')
  if(w===W&&h===H)return false
  return this.apply((p,state)=>{
   const [a,b]=p.seedOffset??[0,0]
   p.seedOffset=[a-west,b-north]
   p.origin=[p.origin[0]-2*west,p.origin[1]-2*north]
   if(state.cell>=0)state.cell=(Math.floor(state.cell/W)+north)*w+(state.cell%W+west)
   const old=p.rows
   p.rows=Array.from({length:h},(_,r)=>Array.from({length:w},(_,c)=>{
    const i=r-north,j=c-west
    if(i>=0&&i<H&&j>=0&&j<W)return old[i][j]
    if(material!=='edge')return material
    const I=Math.max(0,Math.min(H-1,i)),J=Math.max(0,Math.min(W-1,j))
    const ref=old[I][J]
    if(typeof ref==='string')return ref
    const q=clone(ref)
    if(q.values?.seed!==undefined)delete q.values.seed
    if(q.values&&(q.values.south||q.values.east)){
     q.level=(q.level??plotDefaults(p.sea)[q.material])+(q.values.east||0)*(j-J)+(q.values.south||0)*(i-I)
    }
    return q
   }))
  })
 }
 protectShore(){
  const rows=this.issues.filter(q=>q.type==='edge'&&q.fillable)
  if(!rows.length)return false
  const namesUsed=new Set(this.plan.objects.map(o=>o.slot))
  let k=0
  return this.apply((p,state)=>{
   for(const {x,z,yaw} of rows){
    do{k++}while(namesUsed.has('shore-'+k))
    p.objects.push({id:'bollard_row',slot:'shore-'+k,x,z,yaw,values:{length:1.06,count:2,height:.987}})
   }
   state.object=p.objects.length-1
   state.cell=rows.at(-1).cell
  })
 }
 place(id,x,z,opts={}){
  const k=this.cellAt(x,z)
  if(k<0)throw Error('请放在地块范围内')
  if(!Object.hasOwn(catalog,id))throw Error('未找到模型')
  let slot=1
  const namesUsed=new Set(this.plan.objects.map((obj,i)=>String(obj.slot??'p'+(i+1))))
  while(namesUsed.has('obj-'+slot))slot++
  const object={...clone(opts),id,x,z,slot:'obj-'+slot}
  if(!object.anchor&&['pier_buoy','harbor_boat','watch_station','sea_window','reef_knuckle','cape_tidepool'].includes(id)){
   object.anchor='water'
   if(id==='watch_station')object.offset??=.84
  }
  if((object.anchor??'ground')==='ground'&&names[id]&&opts.foundation===undefined)object.foundation=defaultFooting(id)
  return this.apply((p,state)=>{p.objects.push(object);state.cell=k;state.object=p.objects.length-1})
 }
 remove(){
  if(this.object<0)return
  const prefix=this.node.key
  const removed=new Set([prefix])
  if(this.node.id==='guard_post')for(const span of this.plan.objects)if(span.supports?.includes(this.node.slot))removed.add('root.guard_span~'+span.slot)
  return this.apply((p,s)=>{
   // A deleted support must not take independently authored props with it.
   // Only its direct children drop to the underlying terrain. Grandchildren
   // retain their own links and move along with those direct children.
   for(const o of p.objects){
    if(!o.contact||!removed.has(o.contact.key.split('.').slice(0,2).join('.')))continue
    o.anchor='ground';o.seat=true;o.offset=0
    delete o.contact;delete o.datum
   }
   p.objects=p.objects.filter(o=>!removed.has('root.'+o.id+'~'+o.slot));s.object=-1
  })
 }
}

