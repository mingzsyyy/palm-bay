// Interaction positions are derived from the same placed instances as the meshes.
const DEG=Math.PI/180
const seats={
 slat_bench:['长椅',.46],diner_stool:['餐厅吧凳',.75],diner_banquette:['餐厅卡座',.465],inn_settee:['大堂沙发',.47],
 loft_sofa:['公寓沙发',.46],record_booth:['试听沙发',.48],fiesta_chair:['露天餐椅',.455],cinema_seat:['影院座椅',.47],
 turn_settee:['观海座椅',.46],watch_stool:['值守椅',.57],loft_deckchair:['阳台椅',.41],dock_chair:['钓鱼椅',.47],cape_seat:['木长凳',.46]
}
const lamps={quay_light:'岸灯',boulevard_lamp:'双臂路灯',turn_lantern:'观海灯',loading_lamp:'后门灯',trail_lantern:'步道灯',site_tower:'施工灯',loft_home_lamp:'落地灯',inn_nightstand:'床头灯',inn_sconce:'壁灯'}
export const flavors=[['海盐青柠','#35cdad'],['血橙苏打','#ff8352'],['蓝湾气泡','#65adee']]
export function activities(nodes,game,support){
 const items=[],off=new Set(),goals=new Set()
 let tower,ladder,gallery,vendor,bench,lamp
 for(const node of nodes){
  const {x,z,y,a,id,key}=node
  if(id==='port_beacon')tower=node
  if(id==='beacon_gallery')gallery=node
  if(!seats[id]&&!lamps[id]&&!['soda_vendor','beacon_ladder'].includes(id))continue
  const q={node,x,y,z,a,key,s:Math.sin(a),c:Math.cos(a),aim:.62,reach:1.64}
  if(seats[id]){
   const [name,h]=seats[id]
   Object.assign(q,{name,h,type:'seat',reach:id==='diner_banquette'?1.78:1.51})
   if(id==='slat_bench'&&key.includes('marsh_reserve'))bench=q
  }else if(lamps[id]){
   Object.assign(q,{name:lamps[id],type:'light',aim:1.19,reach:1.95})
   if(id==='quay_light'&&key.includes('marsh_reserve')&&!lamp)lamp=q
  }else if(id==='soda_vendor'){
   Object.assign(q,{name:'红礁汽水机',type:'vend',aim:1.09,reach:2.2})
   vendor=q
  }else{
   Object.assign(q,{name:'灯塔外梯',type:'ladder',aim:1.14,reach:1.36})
   ladder=q
  }
  items.push(q)
 }
 const foot=(x,z,y)=>game.test(x,z,y)
 const place=(q,dist,side=0)=>({x:q.x+dist*q.s+side*q.c,z:q.z+dist*q.c-side*q.s})
 function approach(q,back=0){
  for(const a of [back,back+.45,back-.45,back+1,back-1,back+Math.PI]){
   for(const r of [1.31,1.02,.78,1.49]){
    const {x,z}=place(q,r*Math.cos(a),r*Math.sin(a))
    const f=foot(x,z,q.y)
    if(f&&game.reachable(x,z,f.y,q))return {x,z,yaw:(q.a+a)/DEG+180,deckY:f.y,pitch:q.type==='seat'?-31:q.type==='vend'?-22:-38}
   }
  }
 }
 const outdoor=new Map()
 function add(name,p){if(p)outdoor.set(name,p)}
 if(bench)add('观潮长椅',approach(bench))
 if(lamp)add('栈道岸灯',approach(lamp))
 if(vendor)add('红礁汽水机',approach(vendor))
 let climb
 if(ladder&&gallery&&tower){
  const bottom={...place(ladder,.322),pitch:25,yaw:180+ladder.a/DEG,deckY:ladder.y}
  if(foot(bottom.x,bottom.z,bottom.deckY))add('灯塔外梯',bottom)
  const height=gallery.y+.012-ladder.y
  const level=gallery.y+.012
  const step=height/ladder.node.params.rungs
  const above=(pos,y)=>Math.hypot(pos.x-gallery.x,pos.z-gallery.z)<1.35&&Math.abs(y-level)<.1
  function ledge(pos,dx,dz){
   // A continuous annulus between the lantern glazing and the outer guard.
   const a=Math.atan2(pos.x+dx-gallery.x,pos.z+dz-gallery.z)
   pos.x=gallery.x+Math.sin(a)*1.006
   pos.z=gallery.z+Math.cos(a)*1.006
   return {y:level,kind:'灯塔环廊',id:'beacon_gallery',indoors:false}
  }
  function sample(pos,t){
   const transfer=Math.min(1,Math.max(0,(t-.931)/.069)),s=transfer*transfer*(3-2*transfer)
   const head=place(ladder,.261)
   pos.x=head.x+(gallery.x+ladder.s*1.006-head.x)*s
   pos.z=head.z+(gallery.z+ladder.c*1.006-head.z)*s
   return {y:ladder.y+height*Math.min(1,t/.931),id:'beacon_ladder',kind:'灯塔外梯',indoors:false}
  }
  climb={bottom,above,ledge,sample,level,height,step,ladder,gallery}
 }
 function choose(pos,y,yaw,pitch){
  const top=climb?.above(pos,y)
  if(top){
   if(Math.hypot(pos.x-ladder.x,pos.z-ladder.z)<.72)return {...ladder,type:'descend'}
   return null
  }
  let best=Infinity,found
  const d=game.nearby(pos.x,pos.z,y,yaw)
  if(d){
   const x=d.x-pos.x,z=d.z-pos.z,distance=Math.hypot(x,z),dir=(x*Math.sin(yaw)+z*Math.cos(yaw))/(distance||1)
   best=Math.max(0,distance-d.w*.45)+1.19*(1-dir)
   if(dir>-.14||distance<.85)found={type:'door',name:d.name,d}
   else best=Infinity
  }
  for(const q of items){
   const x=q.x-pos.x,z=q.z-pos.z
   if(Math.abs(x)>q.reach||Math.abs(z)>q.reach||Math.abs(y-q.y)>(q.type==='light'?1.75:.82))continue
   const dist=Math.hypot(x,z)
   if(dist>q.reach)continue
   const dot=(x*Math.sin(yaw)+z*Math.cos(yaw))/(dist||1)
   if(q.type==='vend'&&x*q.s+z*q.c>-.44)continue
   if(q.type==='ladder'&&x*q.s+z*q.c>.015)continue
   if(dot<.37&&dist>.52&&q.type!=='ladder')continue
   const slope=Math.atan2(q.y+q.aim-y-1.59,dist)
   const score=dist+(1-dot)*1.83+.37*Math.abs(slope-pitch)-(q.type==='ladder'?3:q.type==='vend'?.32:0)
   if(score>=best||!game.reachable(pos.x,pos.z,y,q))continue
   found=q;best=score
  }
  return found
 }
 function seat(q,pos){
  const shift=q.node.id==='slat_bench'&&q.node.params.belongings?-.215:0
  const {x,z}=place(q,.039,shift)
  const f=support(x,z,q.y)
  return {x,z,eye:q.y+q.h+.756-f.y,deckY:q.y,yaw:q.a/DEG,pitch:-8}
 }
 return {items,choose,off,goals,seat,outdoor,climb}
}
