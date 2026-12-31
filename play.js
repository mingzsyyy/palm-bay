// Game-space collisions and moving entry leaves. All positions are metres,
// measured on the actual placed instances after survey and pose overrides.
const cos=Math.cos,sin=Math.sin
// Walkable shells retain their actual openings. Ordinary props opt into collision
// by geometry, so adding an asset does not require changing an allow-list.
const ids=s=>new Set(s.trim().split(/\s+/))
const shells=ids(`sun_cabana lifeguard_chair market_canopy shore_shop solana_diner tidal_records bay_market palm_inn inn_upper inn_bath inn_casement inn_portal
 coral_cinema surf_lofts loft_storey loft_studio loft_home loft_window loft_kitchen loft_balcony loft_bath
 service_garage garage_store garage_lift watch_room port_beacon north_hall diner_washroom
 market_stall market_window site_frame compact_excavator site_scaffold site_shores
 inn_stair inn_balcony cinema_staircase loft_stairs turn_edge fuel_canopy
 pier_steps pier_deck tide_walk watch_wharf watch_steps cape_trail cape_landing cape_lookout turn_stairs turn_lower
 diner_entry diner_exit inn_door garage_door bay_slider beacon_door beacon_gallery`)
const passable=ids(`boulevard_base court_kit_towel kerb_stone tactile_pad crosswalk reflective_divider curb_parking service_cover
 quay_walk west_plaza palm_court pier_float breakwater turn_quay garage_ramp fuel_island bay_service service_space parking_stop
 quay_masonry quay_parking marsh_deck north_lane cape_banks cape_sand cape_tidepool shell_bank
 site_cut crawler_marks site_ground bay_site water_reed marsh_reeds
 cape_oats cape_sage buttonwood dune_mat crown_spray fountain_grass coral_verbena paradise_bloom yucca_panicle gutter_leaves
 record_rug loft_awnings trace_detail_sleeve boat_fender tide_anemone ulva_frond sea_ribbon lagoon_fish
 inn_crest marsh_reserve record_marquee diner_neon record_type cinema_marquee
 loft_sign market_crown market_awning dispatch_arrow awning ground_splash`)
const poles=ids('corner_blades street_hoop signal_arm feather_palm sea_grape boulevard_lamp court_flood cape_pine fiesta_umbrella parking_pole')
const fences={site_fence:'length',court_fence:'width',sea_guard:'length',watch_rail:'length'}
const softRadius={street_hoop:.208,site_earth:.82,record_palm:.24,loft_planter:.232,garage_cone:.16,site_cone:.16,fuel_bollard:.115,turn_island:1.94,beach_bin:.24}
const doorsigns={
 'solana_diner':'索拉纳餐厅','tidal_records':'潮线唱片店','palm_inn':'棕榈之家旅馆','coral_cinema':'珊瑚湾影院','surf_lofts':'海风公寓','bay_market':'生鲜市场',
 'service_garage':'汽修站','garage_store':'汽修接待室','watch_room':'七号海巡站','port_beacon':'南堤灯塔','north_roast':'琥珀巷咖啡','north_surf':'白沫冲浪店','north_depot':'湿地访客中心'
}
const point=(n,u,v)=>[n.x+cos(n.a)*u+sin(n.a)*v,n.z-sin(n.a)*u+cos(n.a)*v]
const key=(x,z)=>Math.floor(x)*4096+Math.floor(z)
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const radius=.185
// Solid furniture needs a footprint even when the legs leave visual gaps.
// The oriented box is in the local basis, so moving an instance also moves it.
const closedBodies=ids('diner_bar taco_truck harbor_boat coast_convertible service_pickup city_bicycle steel_bin site_guardrail record_wall record_bin north_counter loft_table bloom_trough cinema_row')
const staircase=ids('inn_stair loft_stairs cinema_staircase')
const treadColors=new Set(['#a46a44','#edd4ae','#e6bf90','#5c3342'])
const polesAndRails=ids('site_scaffold site_shores mole_cable inn_balcony loft_balcony watch_rail pier_steps pier_deck watch_steps tide_walk cape_lookout cape_landing cape_trail fuel_canopy')
const boundsCache=new WeakMap()
function extent(n){
 if(boundsCache.has(n.model))return boundsCache.get(n.model)
 const p=n.model.pos,b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
 for(let i=0;i<p.length;i+=3)for(let a=0;a<3;a++){
  b[a]=Math.min(b[a],p[i+a]);b[a+3]=Math.max(b[a+3],p[i+a])
 }
 boundsCache.set(n.model,b)
 return b
}
const hash=new WeakMap()
function barriers(nodes){
 if(hash.has(nodes))return hash.get(nodes)
 const bins=new Map()
 let owner
 function wall(x,z,X,Z,low,high,gap=radius){
  const a=X-x,b=Z-z,L=a*a+b*b
  const line={x,z,a,b,L,low,high,r2:gap*gap,owner}
  for(let i=Math.floor(Math.min(x,X)-gap);i<=Math.floor(Math.max(x,X)+gap);i++)
   for(let j=Math.floor(Math.min(z,Z)-gap);j<=Math.floor(Math.max(z,Z)+gap);j++){
    const k=key(i,j)
    if(!bins.has(k))bins.set(k,[])
    bins.get(k).push(line)
   }
 }
 for(const n of nodes){
  owner=n
  const id=n.id
  if(id.startsWith('tile_')||passable.has(id))continue
  if(fences[id]){
   const length=n.params[fences[id]]
   wall(...point(n,-length/2,0),...point(n,length/2,0),n.y,n.y+n.params.height,radius+.038)
   continue
  }
  if(!n.model.pos.length)continue
  if(id==='riprap_stone'||id==='mole_armour'){
   const [l,b,t,r,h,u]=extent(n)
   if(h>.238)wall(n.x,n.z,n.x,n.z,n.y+b,n.y+h,radius+.39*Math.min(r-l,u-t))
   continue
  }
  if(id==='beacon_ladder'){
   wall(...point(n,-.244,0),...point(n,.244,0),n.y,n.y+6.3,.196);continue
  }
  if(poles.has(id)||softRadius[id]){
   const [l,b,t,r,h,u]=extent(n)
   const R=softRadius[id]??(id==='fiesta_umbrella'?.064:id==='sea_grape'||id==='cape_pine'||id==='feather_palm'?.202:.149)
   wall(n.x,n.z,n.x,n.z,n.y+b,n.y+Math.min(3.2,h),R+radius)
   continue
  }
  if(!shells.has(id)){
   const [l,b,t,r,h,u]=extent(n)
   // Ground paint, carpet and scattered leaves are step-over details. Also
   // keep a free passage under an arch even when it has several decorative parts.
   if(h-b<.105&&h<.166||h-b<.04)continue
   if(closedBodies.has(id)||Math.max(r-l,u-t)<4.9&&!n.model.parts.some(p=>p.leaf)){
    const [x,z]=point(n,(l+r)*.5,(t+u)*.5)
    const w=(r-l)*.5,d=(u-t)*.5,R=Math.hypot(w,d)+radius
    const rect={x,z,w,d,c:cos(n.a),s:sin(n.a),owner:n,low:n.y+b,high:n.y+h}
    for(let i=Math.floor(x-R);i<=Math.floor(x+R);i++)for(let j=Math.floor(z-R);j<=Math.floor(z+R);j++){
     const k=key(i,j)
     if(!bins.has(k))bins.set(k,[])
     bins.get(k).push(rect)
    }
    continue
   }
  }
  const tubular=polesAndRails.has(id)
  const stairs=staircase.has(id)
  const {parts,pos:p,indices}=n.model
  for(const part of parts){
   if(part.leaf)continue
   if(stairs&&treadColors.has(part.color))continue
   for(let t=part.start;t<part.start+part.count;t+=3){
    let a=indices[t]*3,b=indices[t+1]*3,c=indices[t+2]*3
    const low=Math.min(p[a+1],p[b+1],p[c+1]),high=Math.max(p[a+1],p[b+1],p[c+1])
    const dy=high-low
    if(high<.118||dy<(tubular?.012:.184))continue
    // The thin edge of a diagonal brace can span a whole bay. Subdivide
    // the segment vertically to preserve headroom under its high end.
    if(tubular&&dy<.184&&Math.max(Math.abs(p[a]-p[b]),Math.abs(p[b]-p[c]),Math.abs(p[a+2]-p[b+2]),Math.abs(p[b+2]-p[c+2]))<.115)continue
    // A vertical triangle projects to a segment. Discard horizontal
    // slabs, canopies and stair treads instead of filling their boxes.
    if(Math.abs((p[a]-p[c])*(p[b+2]-p[c+2])-(p[b]-p[c])*(p[a+2]-p[c+2]))>.015)continue
    const dist=(i,j)=>(p[i]-p[j])**2+(p[i+2]-p[j+2])**2
    const ab=dist(a,b),bc=dist(b,c),ac=dist(a,c)
    if(Math.max(ab,bc,ac)<.007)continue
    if(bc>ab&&bc>ac)a=c
    else if(ac>ab)b=c
    if(tubular&&dy>.55&&dist(a,b)>.22){
     const steps=Math.ceil(dy/.22),at=t=>point(n,p[a]+t*(p[b]-p[a]),p[a+2]+t*(p[b+2]-p[a+2]))
     for(let i=0;i<steps;i++){
      const lo=n.y+p[a+1]+(p[b+1]-p[a+1])*i/steps,hi=lo+(p[b+1]-p[a+1])/steps
      wall(...at(i/steps),...at((i+1)/steps),Math.min(lo,hi)-.02,Math.max(lo,hi)+.02)
     }
    }else wall(...point(n,p[a],p[a+2]),...point(n,p[b],p[b+2]),low+n.y,high+n.y)
   }
  }
 }
 function blocked(x,z,y,ignore=null,ray=false){
  for(const w of bins.get(key(x,z))||[]){
   // A cabinet and the products behind its glass are a single interaction target.
   if(ignore&&(ignore===w.owner||w.owner.key.startsWith(ignore.key+'.')))continue
   if(y+(ray?0:w.w!==undefined?.147:.234)>w.high||y+(ray?0:1.62)<w.low)continue
   if(w.w!==undefined){
    const u=x-w.x,v=z-w.z
    const a=Math.max(0,Math.abs(u*w.c-v*w.s)-w.w),b=Math.max(0,Math.abs(u*w.s+v*w.c)-w.d)
    if(a*a+b*b<(ray?.00025:radius*radius))return w.owner
    continue
   }
   const u=x-w.x,v=z-w.z,k=w.L?clamp((u*w.a+v*w.b)/w.L,0,1):0
   if((u-k*w.a)**2+(v-k*w.b)**2<(ray?.0004:w.r2))return w.owner
  }
  return false
 }
 hash.set(nodes,blocked)
 return blocked
}
export function playWorld(nodes,support,model){
 const wall=barriers(nodes),doors=new Map(),objects=[]
 const visited=new Set()
 for(const n of nodes)for(const p of n.model.parts){
  if(!p.leaf)continue
  const {entry}=p.leaf,[name,u,y,v,w,phi=0]=entry,k=n.key+'|'+name
  if(doors.has(k)){
   const d=doors.get(k)
   if(p.leaf.move[2]&&!d.swing.some(v=>v[2]===p.leaf.move[2]))d.swing.push(p.leaf.move)
   continue
  }
  const [x,z]=point(n,u,v),a=n.a+phi,cs=cos(a),sn=sin(a)
  let id=Object.keys(doorsigns).find(id=>n.key.includes('.'+id+'~'))||n.id
  if(n.id==='garage_store')id=n.id
  const title=name==='玻璃移门'?doorsigns[id]||name:name
  const d={id,k,name:title,x,z,y:n.y+y,w,a,cs,sn,open:false,f:0,progress:0,leaves:[],swing:p.leaf.move[2]?[p.leaf.move]:[],n}
  doors.set(k,d)
 }
 model?.traverse(o=>{
  const leaf=o.userData.hinge
  if(!leaf)return
  const d=doors.get(leaf.id)
  if(!d)return
  const [du,dv,yaw,hx,hz,retracted,shutter]=leaf.move
  const [x,z]=point(d.n,hx,hz),[dx,dz]=point(d.n,du,dv)
  d.leaves.push(f=>{
   const travel=f-(retracted||0),a=travel*yaw,C=cos(a),S=sin(a)
   const scale=shutter?1+(1-f)*(shutter-.019)/(3.025-shutter):1
   o.scale.y=scale
   o.rotation.y=a
   o.position.set((dx-d.n.x)*travel+x-C*x-S*z,(d.y+3.025)*(1-scale),(dz-d.n.z)*travel+z-C*z+S*x)
   o.updateMatrixWorld()
  })
  objects.push(o)
 })
 for(const d of doors.values())for(const apply of d.leaves)apply(0)
 const all=[...doors.values()]
 const stops=new Map()
 for(const d of all){
  if(d.n.id==='inn_door'||d.n.id==='loft_storey'||d.n.id==='diner_exit'||d.n.id==='garage_door'&&d.n.params.bay===1)continue
  if(!stops.has(d.id))stops.set(d.id,d)
 }
 function spawn(d){
  const step=d.n.id==='inn_door'||d.n.id==='loft_storey'?.65:d.n.id==='beacon_door'?.826:d.n.id==='watch_room'?.79:d.n.id==='garage_store'?1.496:1.902
  return {x:d.x+d.sn*step,z:d.z+d.cs*step,yaw:180+d.a*180/Math.PI,pitch:-8,eye:1.59,deckY:d.y}
 }
 function nearby(x,z,h,yaw){
  let target=null,best=Infinity
  for(const d of all){
   if(Math.abs(d.y-h)>.83)continue
   const u=x-d.x,v=z-d.z,along=u*d.cs-v*d.sn,normal=u*d.sn+v*d.cs
   const dist=Math.hypot(Math.max(0,Math.abs(along)-d.w*.73),normal)
   const score=dist+.25*(u*sin(yaw)+v*cos(yaw))+.14*Math.abs(along)
   if(dist<2.15&&score<best){best=score;target=d}
  }
  return target
 }
 function inside(d,x,z,margin){
  const u=x-d.x,v=z-d.z
  return Math.abs(u*d.cs-v*d.sn)<d.w+radius&&Math.abs(u*d.sn+v*d.cs)<margin
 }
 function occupied(d,x,z){return d?.open&&inside(d,x,z,.384)}
 function toggle(d,x,z){
  if(!d)return false
  if(occupied(d,x,z))return false
  d.blocked=false;d.open=!d.open
  return true
 }
 function tick(dt,player){
  let changed=false
  for(const d of all){
   const target=Number(d.open)
   if(d.progress===target)continue
   const stop=clamp(d.progress+(target?1:-1)*dt*2.18,0,1)
   // Test the swept arc in small increments even on a slow frame. Stop
   // before hitting the player, then continue when the arc clears.
   const old=d.progress,was=d.blocked
   d.blocked=false
   const steps=player&&d.swing.length?Math.max(1,Math.ceil(Math.abs(stop-old)*48)):1
   for(let j=1;j<=steps;j++){
    const t=old+(stop-old)*j/steps
    const last=d.f
    d.f=t*t*(3-2*t)
    if(player&&d.swing.length&&doorBlocks(d,player.x,player.z,player.y,false,true)){
     d.f=last;d.blocked=true;break
    }
    d.progress=j===steps?stop:t
   }
   if(d.progress!==old){
    for(const apply of d.leaves)apply(d.f)
    changed=true
   }
   if(was!==d.blocked)changed=true
  }
  return changed
 }
 // Project each swinging leaf onto its moving hinge line. A slid door
 // parks behind the adjacent wall, and roller shutters clear the whole bay.
 function doorBlocks(d,x,z,y,ray=false,arcOnly=false){
  if(Math.abs(d.y-y)>.81||Math.abs(x-d.x)>3||Math.abs(z-d.z)>3)return false
  if(!arcOnly&&d.f<.85&&inside(d,x,z,ray?.035:.213))return true
  if(!d.f)return false
  for(const [,,yaw,hx,hz] of d.swing){
   const [X,Z]=point(d.n,hx,hz)
   const side=Math.sign((d.x-X)*d.cs-(d.z-Z)*d.sn)
   const a=d.a+d.f*yaw,u=x-X,v=z-Z
   const k=clamp(side*(u*cos(a)-v*sin(a)),0,d.w*(d.swing.length>1?1:2))*side
   if((u-k*cos(a))**2+(v+k*sin(a))**2<(ray?.0016:.0412))return true
  }
  return false
 }
 function reachable(x,z,y,item){
  const steps=Math.ceil(Math.hypot(item.x-x,item.z-z)/.047)
  for(let i=1;i<steps;i++){
   const f=i/steps,u=x+(item.x-x)*f,v=z+(item.z-z)*f
   if(wall(u,v,y+1.41+(item.y+item.aim-y-1.41)*f,item.node,true))return false
   if(all.some(d=>doorBlocks(d,u,v,y,true)))return false
  }
  return true
 }
 function test(x,z,y){
  const next=support(x,z,y)
  if(next.kind==='水面'||next.y>y+.415||next.y<y-.55||wall(x,z,next.y))return
  for(const d of all)if(doorBlocks(d,x,z,next.y))return
  return next
 }
 function walk(position,foot,dx,dz){
  const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.068))
  for(let i=0;i<count;i++){
   for(const axis of [0,1]){
    const x=position.x+(axis===0?dx/count:0),z=position.z+(axis===1?dz/count:0)
    const next=test(x,z,foot.y)
    if(next){position.x=x;position.z=z;foot=next}
   }
  }
  return foot
 }
 function locate(x,z,h){
  for(const d of stops.values()){
   const dx=x-d.x,dz=z-d.z,depth=-dx*d.sn-dz*d.cs
   if(depth<.26||depth>4.5||Math.abs(d.y-h)>.72||Math.abs(dx*d.cs-dz*d.sn)>d.w+.75)continue
   visited.add(d.id)
   return doorsigns[d.id]
  }
 }
 function reset(){
  for(const o of objects){
   o.position.set(0,0,0);o.rotation.y=0;o.scale.y=1;o.updateMatrixWorld()
  }
 }
 return {blocksShot:(d,x,z)=>doorBlocks(d,x,z,d.y,true),all,visited,stops,spawn,nearby,occupied,toggle,tick,reachable,obstacle:wall,test,walk,locate,reset}
}
export const waypoints={
 sunset_fair:{title:'西湾餐车',x:-53.72,z:-12.35,yaw:91,pitch:-7},
 strand:{title:'落霞浅滩',x:-50,z:6.5,yaw:-92,pitch:-12},
 palm_court:{title:'球场',x:8,z:-13.709,yaw:180,pitch:-6},
 marsh_reserve:{title:'湿地栈道',x:1.29,z:-34,yaw:90,pitch:-6},
 palm_marina:{title:'渔港',x:10,z:24.729,yaw:0,pitch:-6}
}
