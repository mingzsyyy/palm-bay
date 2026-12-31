// Author a path as separate reusable models. Rotations follow the same +Y
// convention as buildPlot. A corner is one support for both adjoining spans.
const u=x=>+x.toFixed(7)
export function railPath(points,{height=.992,sag=.053,paint=1,finish=0,spacing=2.26,existing=[],world=null,prefix='cable'}={}){
 if(!Array.isArray(points)||points.length<2||points.some(p=>!Array.isArray(p)||p.length!==2||p.some(n=>!Number.isFinite(n))))throw Error('请先在地图上标记至少两个点')
 if(!Number.isInteger(paint)||paint<0||paint>2||!Number.isInteger(finish)||finish<0||finish>2||!(height>=.65&&height<=1.14)||!(sag>=.012&&sag<=.139)||!(spacing>=1.1&&spacing<=2.41))throw Error('请检查护栏间距、配色和高度')
 const names=new Set(existing.map((q,i)=>String(q.slot??'p'+(i+1))))
 let no=0
 const publish=(id,x,z,yaw,values)=>{
  let slot
  do{slot=prefix+'-'+ ++no}while(names.has(slot))
  names.add(slot)
  const item={id,x:u(x),z:u(z),yaw:u(yaw),values,slot}
  items.push(item)
  return item
 }
 const items=[],same=(x,z,o)=>Math.hypot(o.x-x,o.z-z)<.001
 const posts=existing.flatMap((p,i)=>p.id==='guard_post'?[{...p,slot:String(p.slot??'p'+(i+1))}]:[])
 const used=new Set()
 function support(x,z,yaw){
  const p=posts.find(p=>same(x,z,p))
  if(p){
   if((p.anchor||'ground')!=='ground')throw Error('连接立柱须落在地形上')
   return p
  }
  if(posts.some(o=>Math.hypot(o.x-x,o.z-z)<.251))throw Error('两根立柱过近，请移动拐点或调整柱距')
  if(world){
   const [X,Z]=world.origin
   const flag=x<X+.128||x>X+2*world.columns-.128||z<Z+.128||z>Z+2*world.rows-.128
   if(flag)throw Error('立柱底盘超出地图，请离外缘至少 0.13 m')
   const y=world.height(x,z)
   if(y<world.sea+.015)throw Error('立柱落在水中，请移到岸上')
   for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    if(Math.abs(world.height(x+.126*Math.cos(a),z+.126*Math.sin(a))-y)>.143)throw Error('立柱底盘跨越陡坎，请向台地内侧移动')
   }
  }
  const q=publish('guard_post',x,z,yaw,{height,paint})
  posts.push(q)
  return q
 }
 let distance=0
 for(let j=1;j<points.length;j++){
  const [x,z]=points[j-1],dx=points[j][0]-x,dz=points[j][1]-z,L=Math.hypot(dx,dz)
  if(L<1.1||L>410)throw Error('第 '+j+' 段长度应在 1.10 至 410 m 之间')
  const min=Math.ceil(L/2.41-1e-9),max=Math.floor(L/1.1+1e-9)
  const count=Math.max(min,Math.min(max,Math.round(L/spacing)))
  const length=u(L/count),yaw=Math.atan2(-dz,dx)
  distance+=L
  let root=support(x,z,yaw)
  for(let i=1;i<=count;i++){
   const t=i/count,a=x+t*dx,b=z+t*dz
   const end=support(a,b,yaw)
   const pair=[root.slot,end.slot].sort().join('/')
   if(used.has(pair)||existing.some(o=>o.id==='guard_span'&&same(.5*(root.x+a),.5*(root.z+b),o)))throw Error('路径上已有钢索')
   if(world){
    const h=world.height(root.x,root.z),d=world.height(a,b)-h
    for(let q=1;q<10;q++){
     const f=.1*q,level=world.height(root.x+(a-root.x)*f,root.z+(b-root.z)*f)
     if(Math.abs(level-h-d*f)>.298)throw Error('钢索跨越较大高差，请在坡折处增加路径点')
    }
   }
   used.add(pair)
   const span=publish('guard_span',a-.5*dx/count,b-.5*dz/count,yaw,{height,sag,length,finish})
   span.supports=[root.slot,end.slot]
   root=end
  }
 }
 return {items,distance:u(distance),samples:used.size,posts:items.length-used.size}
}

// All route generators return normal square-plot data. No private spline or
// rendering state is required by the consumer. Distances are in metres.
const clamp=(v,l,h)=>Math.min(h,Math.max(l,v))
export const routeKinds={
 rail:{name:'临水钢索护栏',pitch:2.16,min:1.1,max:2.41},
 path:{name:'石板小道',pave:true},walk:{name:'人行铺装',pave:true},
 road:{name:'沥青车道',pave:true},plaza:{name:'广场铺装',pave:true},
 dock_bollard:{name:'止车柱',pitch:1.48,min:.55,max:8,gap:.31},
 quay_light:{name:'船埠低柱灯',pitch:4.5,min:1,max:16,gap:.39},
 feather_palm:{name:'行道椰树',pitch:6.25,min:3.5,max:20,gap:1.5},
 cape_oats:{name:'海燕麦草带',pitch:.62,min:.32,max:2.5,gap:.24},
 sea_ribbon:{name:'浅滩鳗草带',pitch:.47,min:.24,max:1.6,gap:.17,submerged:true}
}
const tag=(w,i)=>'R'+String(1+Math.floor(i/w.columns)).padStart(2,'0')+'C'+String(1+i%w.columns).padStart(2,'0')
const cell=(w,x,z)=>{
 const i=(x-w.origin[0])*.5,j=(z-w.origin[1])*.5
 if(i<0||j<0||i>w.columns||j>w.rows||!Number.isFinite(i+j))throw Error('点位超出地图')
 return Math.min(w.columns-1,Math.floor(i))+w.columns*Math.min(w.rows-1,Math.floor(j))
}
function onPad(list,x,z,r=0){
 for(const o of list){
  const d=o.foundation
  if(!d)continue
  const c=Math.cos(o.yaw||0),s=Math.sin(o.yaw||0),a=x-o.x,b=z-o.z
  if(Math.abs(c*a-s*b)<r+d.width*.5&&Math.abs(s*a+c*b)<r+d.depth*.5)return true
 }
 return false
}
export function routePoints(w,points,kind,snap=true){
 const type=routeKinds[kind]
 if(!type)throw Error('请选择路线类型')
 const result=[]
 for(const [x,z] of points){
  const n=w.tiles[cell(w,x,z)]
  const flat=v=>snap?Math.round(v*4)/4:u(v)
  const next=type.pave?[n.x,n.z]:[flat(x),flat(z)]
  if(!result.length||String(next)!==String(result.at(-1)))result.push(next)
 }
 return result
}
function legs(points){
 let distance=0
 const parts=[]
 for(let i=1;i<points.length;i++){
  const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z,d=Math.hypot(dx,dz)
  if(d<.01||!Number.isFinite(d))throw Error('请移开重合的点')
  parts.push({x,z,dx,dz,d,at:distance});distance+=d
 }
 if(!parts.length)throw Error('请点选不同的起点和终点')
 return {parts,distance}
}
// Cross grid lines in distance order. At an exact corner use the lower
// of the two possible connector indices, independent of drawing direction.
// This makes a cardinally connected mask even on thin diagonal paths.
// Replant loose shrubs only. An authored anchor, a foundation or a
// support relationship is never moved silently. Keep slots, yaw and seed.
const herbs={cape_oats:.22,cape_sage:.51,cape_yucca:.38,dune_mat:.36,buttonwood:.59,fountain_grass:.31,coral_verbena:.28,paradise_bloom:.32,dune_flower:.14,turn_rosette:.26}
function clearPavement(w,existing,indices,move){
 const replant=[],pending=[],fixed=[],occupied=[]
 const radius=o=>herbs[o.id]?(o.values?.width||0)*.472||herbs[o.id]:
  o.id==='cape_outcrop'?(o.values?.size||1)*.868:
  o.id==='guard_span'?.161:o.id==='cape_pine'||o.id==='feather_palm'?.39:.213
 function siteId(x,z){return cell(w,x,z)}
 function writable(x,z){
  if(x<w.origin[0]+.18||x>w.origin[0]+2*w.columns-.18||z<w.origin[1]+.18||z>w.origin[1]+2*w.rows-.18)return false
  const k=siteId(x,z)
  return !indices.has(k)&&['tile_grass','tile_soil','tile_sand'].includes(w.tiles[k].id)
 }
 function intersects(x,z,r){
  const i=siteId(x,z),col=i%w.columns,row=Math.floor(i/w.columns)
  for(let j=Math.max(0,row-1);j<=Math.min(w.rows-1,row+1);j++)for(let c=Math.max(0,col-1);c<=Math.min(w.columns-1,col+1);c++){
   const k=j*w.columns+c
   if(!indices.has(k))continue
   const q=w.tiles[k]
   if(Math.hypot(Math.max(Math.abs(q.x-x)-1,0),Math.max(Math.abs(q.z-z)-1,0))<r)return true
  }
  return false
 }
 for(const [i,o] of existing.entries()){
  if(o.anchor==='water'||o.anchor==='surface')continue
  const {x,z}=o,r=radius(o)
  if(!o.foundation&&!o.anchorAt&&Object.hasOwn(herbs,o.id)&&intersects(x,z,r*.85)){
   pending.push({x,z,r,i,slot:o.slot});continue
  }
  if(indices.has(siteId(x,z)))fixed.push(i)
  occupied.push({x,z,r})
 }
 if(!move||!pending.length)return {replant,fixed,retained:pending.length}
 const pads=existing.filter(o=>o.foundation)
 const sample=Array.from({length:8},(_,j)=>[Math.cos(j*Math.PI/4),Math.sin(j*Math.PI/4)])
 for(const o of pending.sort((a,b)=>b.r-a.r||a.i-b.i)){
  let found=null
  for(let step=1;step<=760;step++){
   const a=step*2.39996323+o.i*1.179,r=Math.sqrt(step)*.269
   const x=u(o.x+Math.cos(a)*r),z=u(o.z+Math.sin(a)*r)
   if(!writable(x,z)||intersects(x,z,o.r+.037))continue
   if(onPad(pads,x,z,o.r)||occupied.some(p=>(p.x-x)**2+(p.z-z)**2<((p.r+o.r)*.917)**2))continue
   const h=w.height(x,z)
   if(h<w.sea+.136)continue
   const r0=o.r*.63
   if(sample.some(([c,s])=>{
    const a=x+r0*c,b=z+r0*s
    return !writable(a,b)||Math.abs(w.height(a,b)-h)>.218||w.height(a,b)<w.sea+.064
   }))continue
   found={x,z,r:o.r};break
  }
  if(!found)throw Error(tag(w,siteId(o.x,o.z))+' 附近没有移栽空间，请缩小路宽或取消移栽')
  occupied.push(found)
  replant.push({index:o.i,slot:o.slot,x:found.x,z:found.z})
 }
 return {replant,fixed,retained:0}
}
function pavement(w,points,{kind,width=1,grade=false,existing=[],transplant=false}){
 if(![1,3,5].includes(width))throw Error('请选择 1、3 或 5 格宽')
 const {parts,distance}=legs(points),W=w.columns,H=w.rows
 const pad=existing.filter(o=>o.foundation)
 const indices=new Set(),radius=width>>1,levels=new Map(),spine=[]
 const center=(x,z)=>{
  const k=cell(w,x,z)
  if(spine.at(-1)===k)return
  spine.push(k)
  for(let v=-radius;v<=radius;v++)for(let h=-radius;h<=radius;h++){
   const a=k%W+h,b=Math.floor(k/W)+v
   if(a>=0&&b>=0&&a<W&&b<H)indices.add(a+b*W)
  }
 }
 for(const seg of parts){
  let {x,z,dx,dz}=seg
  center(x,z)
  const a=Math.abs(dx)/2,b=Math.abs(dz)/2,sx=2*Math.sign(dx),sz=2*Math.sign(dz)
  let i=0,j=0
  while(i<a||j<b){
   const m=(2*i+1)*b-(2*j+1)*a
   if(i<a&&(j===b||m<0||(m===0&&sx<sz*W))){i++;x+=sx}
   else{j++;z+=sz}
   center(x,z)
  }
 }
 // Square expansion alone would overshoot both terminals. Clip to the
 // normal planes at the ends. Keep a rounded turn only at interior joints.
 if(radius){
  const closed=String(points[0])===String(points.at(-1))
  for(const k of indices){
   const {x,z}=w.tiles[k]
   const included=parts.some((p,i)=>{
    const dx=x-p.x,dz=z-p.z,along=(dx*p.dx+dz*p.dz)/p.d
    if(!closed&&((i===0&&along< -1e-6)||(i===parts.length-1&&along>p.d+1e-6)))return false
    const t=clamp(along/p.d,0,1)
    return Math.hypot(dx-t*p.dx,dz-t*p.dz)<width-1e-6
   })
   if(!included)indices.delete(k)
  }
 }
 const ends=points.map(([x,z])=>w.height(x,z)),ya=ends[0],yb=ends.at(-1)
 const slope=(yb-ya)/distance
 if(grade&&Math.abs(slope)>(kind==='road'?.18:.48))throw Error('端点坡度 '+(Math.abs(slope)*100).toFixed(1)+'% 过大，请延长路线或移动端点')
 const groups=new Set()
 for(const k of indices){
  const {x,z,terrace}=w.tiles[k]
  groups.add(terrace)
  if(onPad(pad,x,z,.93))throw Error(tag(w,k)+' 经过模型基座，请绕行')
  let level=w.height(x,z)
  if(level<w.sea+.025)throw Error(tag(w,k)+' 有积水，请先抬高地面或改线')
  if(grade){
   let best=Infinity,along=0
   for(const p of parts){
    const dx=x-p.x,dz=z-p.z,t=clamp((dx*p.dx+dz*p.dz)/(p.d*p.d),0,1)
    const r=(dx-p.dx*t)**2+(dz-p.dz*t)**2
    if(r<best-1e-8){best=r;along=p.at+t*p.d}
   }
   level=u(ya+slope*along)
   if(Math.abs(level)>64)throw Error('基础标高超出 ±64 m')
   levels.set(k,level)
  }
 }
 if(groups.size>1)throw Error('路线跨越台地边界，请先统一台地编号或分段铺设')
 if(kind==='road'){
  for(const k of indices){
   const i=k%W,j=Math.floor(k/W)
   for(const n of [i?k-1:-1,i+1<W?k+1:-1,j?k-W:-1,j+1<H?k+W:-1]){
    if(n<0||indices.has(n))continue
    const q=w.tiles[n]
    if(w.height(q.x,q.z)<=w.sea+.025)throw Error(tag(w,k)+' 车道紧邻水面，至少留一格干岸')
   }
  }
 }
 if(grade)for(const [k,h] of levels){
  for(const i of [k%W+1<W?k+1:-1,k+W])if(levels.has(i)&&Math.abs(levels.get(i)-h)>2*(kind==='road'?.23:.51))throw Error(tag(w,k)+' 弯道两侧高差过大，请增大转弯间距')
 }
 return {indices,spine,levels,distance:u(distance),slope:grade?slope:null,items:[],samples:indices.size,...clearPavement(w,existing,indices,transplant)}
}
// A single stationing across the entire polyline prevents short gaps at
// bends. Plant shape depends on seed and world position, not camera time.
function avenue(w,points,{kind,spacing,existing=[],seed=48}){
 const rule=routeKinds[kind]
 if(!Number.isFinite(spacing)||spacing<rule.min||spacing>rule.max)throw Error('间距应在 '+rule.min+' 至 '+rule.max+' m 之间')
 const {parts,distance}=legs(points),closed=String(points[0])===String(points.at(-1))
 if(distance<rule.min)throw Error('请延长路线至 '+rule.min+' m 以上')
 const n=clamp(Math.round(distance/spacing),1,Math.floor(distance/rule.min)),step=distance/n
 if(n>(kind==='feather_palm'?48:kind==='quay_light'?72:320))throw Error('一次生成的模型过多，请增大间距或分段')
 const keys=new Set(existing.map((o,i)=>String(o.slot??'p'+(i+1))))
 const items=[],pads=existing.filter(o=>o.foundation),occupied=existing.filter(o=>o.anchor!=='surface'&&o.anchor!=='water')
 let j=0,cnt=0
 for(let a=0;a<(closed?n:n+1);a++){
  const d=step*a
  while(j+1<parts.length&&parts[j].at+parts[j].d<d)j++
  const p=parts[j],t=(d-p.at)/p.d
  const x=u(p.x+t*p.dx),z=u(p.z+t*p.dz),k=cell(w,x,z),h=w.height(x,z)
  const r=kind==='feather_palm'?.29:Math.min(.132,rule.gap*.49)
  if(x<w.origin[0]+r||z<w.origin[1]+r||x>w.origin[0]+2*w.columns-r||z>w.origin[1]+2*w.rows-r)throw Error(tag(w,k)+' 靠近地图边缘，请向内移动')
  if(onPad(pads,x,z,r))throw Error(tag(w,k)+' 落在基座上，请绕行')
  if(rule.submerged?h>w.sea-.13:h<w.sea+.04)throw Error(tag(w,k)+(rule.submerged?' 水深不足 13 cm':' 点位接近或低于水面'))
  if(occupied.some(o=>Math.hypot(x-o.x,z-o.z)<Math.max(rule.gap,routeKinds[o.id]?.gap||.14)))throw Error(tag(w,k)+' 与其他物件过近，请调整点位')
  let hash=(Math.imul(Math.round(x*1e3),747796405)^Math.imul(Math.round(z*1e3),2891336453)^seed*34561)>>>0
  function random(){hash=(Math.imul(1664525,hash)+1013904223)>>>0;return hash/4294967296}
  let yaw=Math.atan2(-p.dz,p.dx),slot
  const values={}
  if(['cape_oats','feather_palm','sea_ribbon'].includes(kind)){
   values.seed=1+Math.floor(random()*999)
   yaw+=(random()-.5)*2*Math.PI
   if(kind==='cape_oats')Object.assign(values,{height:u(.39+random()*.344),blades:22+Math.floor(random()*16)})
   if(kind==='sea_ribbon')Object.assign(values,{height:u(Math.min(.109+random()*.298,w.sea-h-.035)),tint:Math.floor(random()*3)})
   if(kind==='feather_palm')Object.assign(values,{height:u(5.64+random()*2.31),lean:u(.22+random()*.59)})
  }
  do{slot='row-'+kind+'-'+ ++cnt}while(keys.has(slot))
  keys.add(slot)
  const o={id:kind,x,z,yaw:u(yaw),values,slot}
  items.push(o);occupied.push(o)
 }
 return {distance:u(distance),items,samples:items.length,spacing:step}
}
export function draftRoute(world,raw,options={}){
 const {kind='rail',snap=true,existing=[]}=options,type=routeKinds[kind]
 if(!type||!Object.hasOwn(routeKinds,kind))throw Error('未知沿线工具')
 if(!Array.isArray(raw)||raw.length>128)throw Error('每条路线至多 128 个转角点')
 const points=routePoints(world,raw,kind,snap),params={spacing:type.pitch,...options,kind,world}
 if(points.length<2)throw Error('请再选一个不同的点')
 let result
 if(type.pave)result=pavement(world,points,params)
 else if(kind==='rail'){
  if(legs(points).distance/params.spacing>250)throw Error('护栏较长，请分段铺设')
  result=railPath(points,params)
  const pads=existing.filter(o=>o.foundation)
  for(const o of result.items){
   if(onPad(pads,o.x,o.z,.12))throw Error(tag(world,cell(world,o.x,o.z))+' 路径穿过基座，请绕行')
  }
 }else result=avenue(world,points,params)
 return {kind,points,...result}
}

