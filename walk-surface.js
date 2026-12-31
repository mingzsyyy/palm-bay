// Camera supports, in model space. The height bands reject handrails, windows,
// ledges, roofs and soffits. Stair counts are read from geometry, not recreated.
// Outdoor decks can also be entered by flying in from the water.
const supports=new Map()
const region=(ids,type,lo,hi,interior=false,min=.008,filter=null)=>{
 for(const id of ids.split(' '))supports.set(id,{type,lo,hi,interior,min,filter})
}
region('north_hall','北街店内',.095,.126,true,.026)
region('service_garage','汽修工位',.146,.155,true,.07)
region('garage_store','接待室',.031,.043,true,.06)
region('marsh_deck','观潮栈道',-.723,.002,false,.1)
region('port_beacon','灯塔',.593,.938,true,.024)
region('pier_deck','浮桥',.469,.477)
region('pier_steps','登船梯',.469,2.529,false,.13,part=>['#947052','#a47854'].includes(part.color))
region('watch_wharf','瞭望平台',-.002,.002,false,.18)
region('watch_steps','海巡梯',.105,1.509,false,.19,part=>part.color==='#a67349'||part.color==='#c89a6a')
region('watch_room','值守室',.073,.09,true,.038)
region('tide_walk','联络桥',-1.687,.001,false,.15)
region('cape_landing','栈道',.838,.845)
region('cape_trail','枕木路',-.004,4.325,false,.067,part=>part.color!=='#74573e')
region('cape_lookout','观景台',-.002,.004)
region('breakwater','防波堤',2.523,4.01,false,.065,part=>['#b8ad97','#c6baa1','#cabb9f','#a39e8d'].includes(part.color))
region('turn_quay','回车场',-.004,.214)
region('turn_lower','观海台',-.02,.016)
region('turn_stairs','平台阶梯',-.68,.009,false,.13,part=>part.color!=='#807772')
region('garage_ramp','车道',-.04,.4)
region('palm_inn bay_market tidal_records solana_diner','店内',.091,.146,true,.024)
region('surf_lofts','公寓',.042,.15,true,.061)
region('inn_upper','客房层',-.022,.013,true,.031)
region('coral_cinema','影院',.082,3.958,true,.087,(_,h)=>h<.145||h>3.92)
region('loft_storey','公寓',-.035,.015,true,.013)
region('loft_balcony','阳台',-.003,.015,true,.045)
region('inn_stair loft_stairs cinema_staircase','楼梯',.11,3.84,true,.17,part=>['#a46a44','#edd4ae','#e6bf90','#5c3342'].includes(part.color))

const spatialCache=new WeakMap()
function triangles(model,rule){
 if(spatialCache.has(model))return spatialCache.get(model)
 const {pos,indices}=model,out=[]
 for(const p of model.parts){
  for(let i=p.start;i<p.start+p.count;i+=3){
   const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2]
   const h=(pos[a+1]+pos[b+1]+pos[c+1])/3
   if(h<rule.lo||h>rule.hi||rule.filter&&!rule.filter(p,h))continue
   const x=pos[a],z=pos[a+2],u=pos[b]-x,v=pos[b+2]-z,m=pos[c]-x,n=pos[c+2]-z
   const A=m*v-n*u
   if(A<rule.min)continue
   const dy=pos[b+1]-pos[a+1],hy=pos[c+1]-pos[a+1]
   const du=(v*hy-n*dy)/A,dv=(m*dy-u*hy)/A
   if(du*du+dv*dv>.83)continue
   out.push([x,z,pos[a+1],u,v,m,n,A,du,dv])
  }
 }
 spatialCache.set(model,out)
 return out
}
const buckets=new WeakMap()
function meshSupports(nodes){
 if(buckets.has(nodes))return buckets.get(nodes)
 const bins=new Map()
 // A small horizontal tolerance bridges the open saw joints between planks.
 // No interpolated height is accepted outside that strip.
 const e=.017
 for(const node of nodes){
  const rule=supports.get(node.id)
  if(!rule)continue
  const C=Math.cos(node.a),S=Math.sin(node.a)
  const X=(x,z)=>x*C+z*S,Z=(x,z)=>z*C-x*S
  for(const [a,b,h,p,q,r,t,d,du,dv] of triangles(node.model,rule)){
   const x=node.x+X(a,b),y=node.y+h,z=node.z+Z(a,b)
   const u=X(p,q),v=Z(p,q),m=X(r,t),n=Z(r,t)
   const lowX=Math.floor(Math.min(x,x+u,x+m)-e),highX=Math.floor(Math.max(x,x+u,x+m)+e)
   const lowZ=Math.floor(Math.min(z,z+v,z+n)-e),highZ=Math.floor(Math.max(z,z+v,z+n)+e)
   const tri={x,z,y,key:node.key,hLocal:h,u,v,m,n,d,du:X(du,dv),dv:Z(du,dv),rule,id:node.id,E:e*Math.hypot(m,n),F:e*Math.hypot(u,v),G:e*Math.hypot(u-m,v-n)}
   for(let i=lowX;i<=highX;i++)for(let j=lowZ;j<=highZ;j++){
    const key=i+'_'+j
    if(!bins.has(key))bins.set(key,[])
    bins.get(key).push(tri)
   }
  }
 }
 buckets.set(nodes,bins)
 return bins
}
export function walkSurface(nodes,height,sea){
 const bins=meshSupports(nodes)
 return (x,z,level,terrainOnly=false)=>{
  const raw=height(x,z)
  const wading=(x< -47&&z<35||x< -15&&z>=26.5&&z<41)&&raw<=sea&&raw>=sea-.39
  let y=wading?raw:Math.max(sea,raw),best
  const candidates=bins.get(Math.floor(x)+'_'+Math.floor(z))
  if(!terrainOnly&&candidates){
   // A floor directly overhead should never pull the camera upstairs.
   const limit=(Number.isFinite(level)?level:y)+.467
   for(const t of candidates){
    const a=x-t.x,b=z-t.z
    const A=t.m*b-t.n*a,B=t.v*a-t.u*b
    if(A< -t.E||B< -t.F||A+B>t.d+t.G)continue
    const floor=t.y+a*t.du+b*t.dv
    if(floor<y-.00001||t.rule.interior&&floor>limit)continue
    y=floor;best=t
   }
  }
  const plinth=best?.id==='port_beacon'&&best.rule.interior&&best.hLocal<.915
  return {y,key:best?.key,id:best?.id,kind:plinth?'灯塔基座':best?.rule.type??(wading?'浅滩':raw<=sea?'水面':'地表'),indoors:!!best?.rule.interior&&!plinth&&best.id!=='loft_balcony'}
 }
}

