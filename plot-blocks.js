// Reusable rectangles are ordinary square-plot/1 blueprints. The selection,
// clipboard, projected footprint and paste preview are transient UI state.
import {catalog,plotDefaults} from './recipe.js'
import {toCell} from './plot-state.js'

const clone=structuredClone
const idOf=o=>'root.'+o.id+'~'+o.slot
const stem=key=>key.split('.').slice(0,2).join('.')
const grid=(plan,x,z)=>{
 const [a,b]=plan.origin,w=plan.rows[0].length,h=plan.rows.length
 return [x===a+2*w?w-1:Math.floor((x-a)/2),z===b+2*h?h-1:Math.floor((z-b)/2)]
}
const inside=(rect,x,z)=>x>=rect.x&&z>=rect.z&&x<rect.x+rect.cols&&z<rect.z+rect.rows
const contains=(w,rect,o)=>inside(rect,...grid(w.plan,o.x,o.z))
const square=(w,i)=>[i%w.world.columns,Math.floor(i/w.world.columns)]
const valid=(w,i)=>Number.isInteger(i)&&i>=0&&i<w.world.tiles.length
function area(w,x,z,cols,rows){
 const {columns:W,rows:H}=w.world
 const fits=x>=0&&z>=0&&x+cols<=W&&z+rows<=H,cells=new Set()
 for(let j=Math.max(z,0);j<Math.min(H,z+rows);j++)
  for(let i=Math.max(x,0);i<Math.min(W,x+cols);i++)cells.add(i+j*W)
 const rect={x,z,cols,rows,cells,fits}
 rect.items=w.plan.objects.reduce((c,o)=>c+Number(contains(w,rect,o)),0)
 return rect
}
export function selectionBox(w,a,b=a){
 if(!valid(w,a)||!valid(w,b))throw Error('请在地图内拖动框选')
 const [x,z]=square(w,a),[u,v]=square(w,b)
 return area(w,Math.min(x,u),Math.min(z,v),1+Math.abs(u-x),1+Math.abs(v-z))
}
export function extractBlock(w,rect,withProps=true){
 const {x,z,cols,rows}=rect,p=w.plan,[ox,oz]=p.origin,[a,b]=p.seedOffset??[0,0]
 if(!rect.fits||!valid(w,x+z*w.world.columns)||cols<1||rows<1||x+cols>w.world.columns||z+rows>w.world.rows)throw Error('框选范围无效')
 const objects=withProps?p.objects.filter(o=>contains(w,rect,o)):[]
 if(withProps){
  const members=new Set(objects.map(idOf))
  for(const o of p.objects){
   const keep=members.has(idOf(o)),msg=catalog[o.id].name
   if(o.contact&&keep!==members.has(stem(o.contact.key)))throw Error('请把'+msg+'和支撑它的物件一起框选，或只复制地形。')
   if(keep&&o.supports?.some(k=>!members.has('root.guard_post~'+k)))throw Error('请框入所选钢索两端的立柱，或只复制地形。')
   if(keep&&o.anchorAt){
    const [i,j]=o.anchorAt,yaw=o.yaw??0,c=Math.cos(yaw),s=Math.sin(yaw)
    const u=o.x+i*c+j*s,v=o.z+j*c-i*s
    if(u<ox+x*2||v<oz+z*2||u>ox+(x+cols)*2||v>oz+(z+rows)*2)throw Error('请框入'+msg+'的取高支点，或只复制地形。')
   }
  }
 }
 const block={schema:'square-plot/1',name:(p.name||'地块')+' · '+cols+'×'+rows,sea:p.sea,seed:p.seed,
  origin:[ox+x*2,oz+z*2],seedOffset:[a+x,b+z],rows:clone(p.rows.slice(z,z+rows).map(row=>row.slice(x,x+cols))),objects:clone(objects)}
 // Preserve a saved eye position only when its footprint belongs to this cut.
 if(p.inspection&&contains(w,rect,p.inspection))block.inspection=clone(p.inspection)
 return block
}
function angle(q){
 if(!Number.isSafeInteger(q))throw Error('方向应为四分之一圈的整数倍')
 return (q%4+4)%4
}
// +90 degrees about +Y sends local east to north. Use integer transforms
// to retain exact edge coordinates through four successive turns.
function spin(x,z,q){
 if(q===1)return [z,-x]
 if(q===2)return [-x,-z]
 if(q===3)return [-z,x]
 return [x,z]
}
export function rotatedSize(block,q=0){
 const rows=block.rows.length,cols=block.rows[0].length
 return angle(q)%2?[rows,cols]:[cols,rows]
}
export function blockFootprint(w,block,index,q=0){
 if(!valid(w,index))throw Error('请选择左上角落点')
 return area(w,...square(w,index),...rotatedSize(block,q))
}
function localFrame(cols,rows,turn){
 const [A,B]=spin(cols,rows,turn)
 return (x,z)=>{
  const [u,v]=spin(x,z,turn)
  return [u+Math.max(0,-A*2),v+Math.max(0,-B*2)]
 }
}
// Convert one boundary section to its design elevation. The actual blend,
// wet relief and structural pads are still evaluated by buildPlot after
// placement. Never sample the pre-existing terrain inside the overwritten
// area when there is an unchanged exterior neighbour to use.
const designLevel=(o,levels,dx,dz)=>{
 const p=o.values
 return (o.level??levels[o.material])+(p?.rise??0)+.5*(dx*(p?.east??0)+dz*(p?.south??0))
}
function median(arr){
 const a=[...arr].sort((x,y)=>x-y),k=a.length>>1
 return a.length%2?a[k]:(a[k-1]+a[k])*.5
}
export function blockAlignment(w,block,index,{turn=0,relative=true,offset=0,datum=relative?'sea':'world'}={}){
 if(!['sea','world','land'].includes(datum))throw Error('请选择粘贴取高方式')
 if(!Number.isFinite(offset)||Math.abs(offset)>64)throw Error('额外高差应在 ±64 m 内')
 const q=angle(turn),rect=blockFootprint(w,block,index,q)
 if(!rect.fits)throw Error('选区超出地图边界，请重新定位或扩展地图')
 const ds=block.sea??-2.32,dt=w.plan.sea,d=dt-ds,shift=datum==='sea'?d:0
 if(datum!=='land')return {dy:shift+offset,from:0,to:0,edges:0,datum}
 const H=block.rows.length,W=block.rows[0].length,rotate=localFrame(W,H,q)
 const fromLevels=plotDefaults(ds),toLevels=plotDefaults(dt)
 const pairs=new Map()
 function compare(c,r,u,v,same=false){
  const [x,z]=rotate(2*c+1,2*r+1),[dx,dz]=spin(u,v,q)
  const tx=rect.x+(x-1)*.5+dx,tz=rect.z+(z-1)*.5+dz
  const row=w.plan.rows[tz]
  if(!row||row[tx]==null)return
  const a=toCell(block.rows[r][c]),b=toCell(row[tx])
  const raw=designLevel(a,fromLevels,u,v),dest=designLevel(b,toLevels,-dx,-dz)
  if(raw<ds+.0001||dest<dt+.0001)return
  const from=a.terrace??0,to=b.terrace??0,id=from*33+to
  if(!pairs.has(id))pairs.set(id,{from,to,gaps:[],same})
  pairs.get(id).gaps.push(dest-raw)
 }
 for(let c=0;c<W;c++){
  compare(c,0,0,-1);compare(c,H-1,0,1)
 }
 for(let r=0;r<H;r++){
  compare(0,r,-1,0);compare(W-1,r,1,0)
 }
 // A whole-map stamp, or an island entirely surrounded by water.
 if(!pairs.size){
  for(let c=0;c<W;c++){compare(c,0,0,0,true);if(H>1)compare(c,H-1,0,0,true)}
  for(let r=1;r<H-1;r++){compare(0,r,0,0,true);if(W>1)compare(W-1,r,0,0,true)}
 }
 if(!pairs.size)return {dy:d+offset,from:0,to:0,edges:0,datum:'sea',fallback:true}
 const {from,to,gaps,same}=[...pairs.values()].sort((a,b)=>b.gaps.length-a.gaps.length||a.from-b.from||a.to-b.to)[0]
 const dy=median(gaps)+offset,spread=Math.max(...gaps.map(y=>Math.abs(y-dy)))
 return {dy,from,to,edges:gaps.length,same,datum,spread}
}
export function stampBlock(w,block,index,settings={}){
 const {turn=0,withProps=true}=settings
 if(block?.schema!=='square-plot/1'||!Array.isArray(block.rows)||!block.rows[0]?.length)throw Error('需要方形地块蓝图')
 const {dy,from,to}=blockAlignment(w,block,index,settings)
 const q=angle(turn),rect=blockFootprint(w,block,index,q)
 if(!rect.fits)throw Error('选区超出地图边界，请重新定位或扩展地图')
 const H=block.rows.length,W=block.rows[0].length,rotate=localFrame(W,H,q)
 const defaults=plotDefaults(block.sea)
 const [ox,oz]=w.plan.origin,[a,b]=block.origin??[-W,-H]
 // Existing objects remain in place, including any overhanging attachments.
 // One state installation covers both terrain and every new placement.
 return w.apply((plan,state)=>{
  for(const [r,row] of block.rows.entries()){
   if(row.length!==W)throw Error('选区各行长度应一致')
   for(const [c,tile] of row.entries()){
    const [i,j]=rotate(2*c+1,2*r+1)
    const cell=clone(toCell(tile))
    cell.level=(cell.level??defaults[cell.material])+dy
    if(!Number.isFinite(cell.level)||Math.abs(cell.level)>64)throw Error('粘贴后地块标高超过 ±64 m')
    // Swap the pair bijectively. A shelf inside the source must remain a
    // separate terrace even if the destination already uses its number.
    if(from!==to){
     const t=cell.terrace??0
     if(t===from||t===to)cell.terrace=t===from?to:from
    }
    const keys=cell.values
    if(q&&keys&&(keys.east!==undefined||keys.south!==undefined)){
     const [x,z]=spin(keys.east??0,keys.south??0,q)
     delete keys.east;delete keys.south
     if(x)keys.east=x
     if(z)keys.south=z
    }
    plan.rows[rect.z+(j-1)/2][rect.x+(i-1)/2]=cell
   }
  }
  const objects=withProps?clone(block.objects??[]):[]
  const used=new Set(plan.objects.map(o=>String(o.slot))),remap=new Map()
  let next=0
  for(const o of objects){
   const src=idOf(o)
   do{o.slot='copy-'+(++next)}while(used.has(o.slot))
   used.add(o.slot)
   remap.set(src,idOf(o))
  }
  for(const o of objects){
   const [u,v]=rotate(o.x-a,o.z-b)
   o.x=ox+rect.x*2+u;o.z=oz+rect.z*2+v
   const yaw=(o.yaw??0)+q*Math.PI/2
   o.yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw))
   if(o.foundation?.level!==undefined)o.foundation.level+=dy
   if(o.supports)o.supports=o.supports.map(k=>{
    const key=remap.get('root.guard_post~'+k)
    if(!key)throw Error('缺少钢索端柱')
    return key.split('~')[1]
   })
   if(o.contact){
    const old=stem(o.contact.key),key=remap.get(old)
    if(!key)throw Error('选区缺少关联模型')
    o.contact.key=key+o.contact.key.slice(old.length)
    delete o.datum
   }
   plan.objects.push(o)
  }
  state.cell=index;state.object=-1
 })
}

