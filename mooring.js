// Ocean coordinates are in metres. Keep this displacement in step with
// seaWave() in render.js. A hull follows the mean of its footprint, not
// the much steeper normal of one small capillary wave.
const {sin,cos,min,max,hypot}=Math
export function waveHeight(x,z,t){
 const u=x+.61*sin(.136*x+.176*z+t*.17)+.376*cos(.223*z-t*.113)
 const v=z+.493*cos(.131*x-.164*z-t*.112)+.34*sin(.211*x+.271*z+t*.178)
 const group=.66+.34*sin(.31*x+.164*z+t*.539)*cos(.12*x-.3*z-t*.157)
 const group2=.725+.245*sin(-.337*x+.261*z+t*.577)
 const a=.396*u+.826*v+t*1.923+.77*sin(.21*v+t*.201)
 const b=-1.129*u+1.743*v+t*2.914+.53*cos(.318*u-.418*t)
 return .106*group*(sin(a)-.147*cos(2*a))+.061*group2*sin(b)
  +.037*(1.2-.483*group)*sin(2.516*u+1.212*v+t*3.451)
  +.025*group*sin(.161*u+3.672*v+t*4.162)
  +.013*group2*sin(-3.593*u+3.17*v+t*4.942+.438*sin(.718*v+t*.8))
  +.009*group*sin(4.96*u-1.88*v-t*5.39)
  +.006*sin(1.53*u+6.93*v+t*6.245)
}
const parent=path=>path.slice(0,Math.max(0,path.lastIndexOf('.')))
const fixed=new Set(['palm_marina','watch_station','sea_window','reef_knuckle','skerry_chain','rock_apron','pier_station','pier_deck','pier_float','pier_steps','pier_pile','breakwater','tide_walk','cape_tidepool'])
export function mountList(nodes){
 // A nested launch is distinct from the quay and adjacent vessels.
 // A loose object inherits the actual supporting element (including
 // a table in a cabin), even when its own key belongs to another branch.
 const groups=[],tags=new Map(),links=new Map(),berths=new Set(),tied=new Set()
 for(const n of nodes){
  if(n.id==='berthed_launch')berths.add(n.key)
  if(n.id==='harbor_boat')tied.add(parent(n.key??''))
 }
 for(const n of nodes){
  const {id,key:k,anchor,pose}=n
  if(k==='root'||!k)continue
  if(pose?.contact){links.set(k,pose.contact.key);continue}
  const hull=id==='harbor_boat'
  const tether=id==='berthed_launch'
  if(!hull&&!tether&&id!=='pier_buoy'&&!(parent(k)==='root'&&(anchor||pose?.anchor)==='water'&&!fixed.has(id)))continue
  if(tether&&tied.has(k))continue
  const tag=-3-groups.length
  groups.push({x:n.x,z:n.z,a:n.a??0,hull:hull||tether,moored:tether||berths.has(parent(k)),tag,key:k})
  tags.set(k,tag)
  if(hull&&berths.has(parent(k)))tags.set(parent(k),tag)
 }
 const lookup=k=>{
  let q=k
  while(q){
   if(tags.has(q))return tags.get(q)
   if(links.has(q)){
    const next=links.get(q)
    links.delete(q)
    const tag=lookup(next)
    if(tag!=null)tags.set(q,tag)
    return tag
   }
   q=parent(q)
  }
 }
 for(const n of nodes){
  const tag=lookup(n.key)
  if(tag!=null)tags.set(n.key,tag)
 }
 return {groups,tags}
}
// Bind the five contact points once per layout, using the actual water
// triangles. The GPU displaces the three corners first and interpolates
// afterwards. Sampling the same weights here honours local edits, shallow
// coves and both sides of a tile seam without scanning the map each frame.
export function waterProbes(nodes){
 const cells=new Map()
 let x0,z0
 for(const n of nodes)if(n.id?.startsWith('tile_')){
  if(!cells.size){x0=n.x-1;z0=n.z-1}
  cells.set(Math.round((n.x-1-x0)*.5)+32768*Math.round((n.z-1-z0)*.5),n)
 }
 if(!cells.size)return null
 const dry=new Float64Array(0)
 return (x,z)=>{
  const c=(x-x0)*.5,r=(z-z0)*.5
  for(let j=Math.floor(r-1e-7);j<=Math.floor(r+1e-7);j++)for(let i=Math.floor(c-1e-7);i<=Math.floor(c+1e-7);i++){
   const tile=cells.get(i+32768*j)
   if(!tile)continue
   const g=tile.model,P=g.pos,I=g.indices,u=x-tile.x,v=z-tile.z
   for(const part of g.parts){
    if(part.surface!=='water')continue
    for(let k=part.start;k<part.start+part.count;k+=3){
     const a=I[k],b=I[k+1],d=I[k+2]
     const X=P[3*a],Z=P[3*a+2],B=P[3*b]-X,D=P[3*d]-X,F=P[3*b+2]-Z,H=P[3*d+2]-Z
     const area=B*H-D*F
     if(Math.abs(area)<1e-11)continue
     const f=((u-X)*H-(v-Z)*D)/area,h=(B*(v-Z)-F*(u-X))/area
     if(f<-.000001||h<-.000001||f+h>1.000001)continue
     const out=[]
     for(const [m,w] of [[a,1-f-h],[b,f],[d,h]]){
      const weight=-Math.min(g.sway?.[m]??-1,0)*w
      if(weight>1e-9)out.push(tile.x+P[3*m],tile.z+P[3*m+2],weight)
     }
     return new Float64Array(out)
    }
   }
  }
  return dry
 }
}
export function probeWave(probe,t){
 let y=0
 for(let i=0;i<probe.length;i+=3)y+=probe[i+2]*waveHeight(probe[i],probe[i+1],t)
 return y
}
function bindWater(groups,nodes){
 const at=waterProbes(nodes)
 if(!at)return
 for(const g of groups){
  const {x,z,a,hull}=g,c=cos(a),s=sin(a)
  const half=hull?2.13:.218,beam=hull?.86:.218
  g.water=[[0,0],[beam,0],[-beam,0],[0,half],[0,-half]].map(([u,v])=>at(x+u*c+v*s,z+v*c-u*s))
 }
}
function ease(x){x=min(1,max(0,x));return x*x*(3-2*x)}
// Return a row-major rigid 3x4 transform around the resting waterline.
export function vesselMatrix({x,z,a,hull,moored,water}, level,time,amount=1,out=new Float32Array(12),offset=0){
 const c=cos(a),s=sin(a)
 if(water&&!water[0].length)amount=0
 const at=(i,u,v)=>water?probeWave(water[i],time):waveHeight(x+u*c+v*s,z+v*c-u*s,time)
 const half=hull?2.13:.218,beam=hull?.86:.218
 const mid=at(0,0,0),port=at(1,beam,0),starboard=at(2,-beam,0)
 const bow=at(3,0,half),stern=at(4,0,-half)
 const rise=amount*(moored?.747:1)*(hull?.745*(mid*.282+.187*(port+starboard)+.172*(bow+stern)):.814*(.65*mid+.0875*(port+starboard+bow+stern)))
 const side=(port-starboard)/(2*beam)*(hull?(moored?.263:.474):.26)*amount
 const along=(bow-stern)/(2*half)*(hull?(moored?.585:.798):.26)*amount
 const X=-(side*c+along*s),Z=side*s-along*c
 const inv=1/hypot(X,1,Z),u=X*inv,w=Z*inv
 const k=1/(1+inv),xx=1-u*u*k,xz=-u*w*k,zz=1-w*w*k
 // Shortest rotation from +Y to the averaged normal. The columns remain
 // orthonormal for every sea state, keeping the vessel and fittings rigid.
 out[offset]=xx;out[offset+1]=u;out[offset+2]=xz;out[offset+3]=x-xx*x-u*level-xz*z
 out[offset+4]=-u;out[offset+5]=inv;out[offset+6]=-w;out[offset+7]=level+rise+u*x-inv*level+w*z
 out[offset+8]=xz;out[offset+9]=w;out[offset+10]=zz;out[offset+11]=z-xz*x-w*level-zz*z
 return out
}
const lineMasks=new WeakMap()
export function cableUV(model){
 if(lineMasks.has(model))return lineMasks.get(model)
 const uv=new Float32Array(model.uv)
 for(let i=0,j=0;i<model.pos.length;i+=3,j+=2){
  const x=Math.abs(model.pos[i]),lead=model.pos[i+2]>0?1.036:1.314
  // The first turn on the cleat never moves. Keep short spans rigid
  // over the gunwale and distribute the remainder over the catenary.
  uv[j]=-1-(1-ease((x-lead)/(1.831-lead)))
 }
 lineMasks.set(model,uv)
 return uv
}
// Only the rope deforms within one batch. A CPU-only copy lets picking
// follow the same interpolated line while preserving GPU buffers, vertex
// order and the original material spans.
export function cablePicking(T,geo,matrix){
 const p=geo.attributes.position,uv=geo.attributes.uv
 let proxy=queries.get(geo)
 if(!proxy){
  proxy=new T.BufferGeometry()
  proxy.setIndex(geo.index)
  proxy.setAttribute('position',new T.BufferAttribute(new Float32Array(p.array.length),3))
  queries.set(geo,proxy)
 }
 const moved=proxy.attributes.position,tmp=new T.Vector3(),source=new T.Vector3()
 for(let i=0;i<p.count;i++){
  source.fromBufferAttribute(p,i)
  tmp.copy(source).applyMatrix4(matrix).lerp(source,2+uv.getX(i))
  moved.setXYZ(i,tmp.x,tmp.y,tmp.z)
 }
 proxy.computeBoundingSphere()
 return proxy
}
const queries=new WeakMap()
export function createMoorings(T){
 const texture={value:null},table={texture,groups:[],tags:new Map(),matrices:[]}
 function allocate(count){
  const h=max(1,Math.ceil(count/256))
  if(texture.value?.image.height===h)return
  texture.value?.dispose()
  texture.value=new T.DataTexture(new Float32Array(h*256*12),768,h,T.RGBAFormat,T.FloatType)
  texture.value.needsUpdate=true
 }
 allocate(0)
 table.set=nodes=>{
  const {tags,groups}=mountList(nodes)
  if(groups.length)bindWater(groups,nodes)
  allocate(groups.length)
  table.groups=groups;table.tags=tags
  table.matrices=groups.map(()=>new T.Matrix4())
  return tags
 }
 table.update=(level,time,eye,selected)=>{
  if(!table.groups.length)return
  const data=texture.value.image.data
  for(let i=0;i<table.groups.length;i++){
   const g=table.groups[i]
   let gain=1
   // Keep a deck-level cabin view stable for detail inspection. Moving
   // back out toward the pier restores heave and roll continuously.
   if(g.hull){
    const dx=eye.x-g.x,dz=eye.z-g.z,c=cos(g.a),s=sin(g.a)
    const q=max(Math.abs(dx*c-dz*s)-1.273,Math.abs(dx*s+dz*c-.14)-3.79,eye.y-level-3.4)
    gain=ease(q/.95)
   }
   if(selected!=null&&table.tags.get(selected)===g.tag)gain=0
   vesselMatrix(g,level,time,gain,data,i*12)
   const o=i*12
   table.matrices[i].set(data[o],data[o+1],data[o+2],data[o+3],data[o+4],data[o+5],data[o+6],data[o+7],data[o+8],data[o+9],data[o+10],data[o+11],0,0,0,1)
  }
  texture.value.needsUpdate=true
 }
 return table
}
export const rigGLSL=`
uniform highp sampler2D hullTable;
vec3 onBoard(vec3 point,float weight,float tag,float translated){
 int k=int(-tag-3.);
 ivec2 ij=ivec2((k%256)*3,k/256);
 vec4 p=vec4(point,translated);
 vec3 moved=vec3(dot(texelFetch(hullTable,ij,0),p),
                 dot(texelFetch(hullTable,ij+ivec2(1,0),0),p),
                 dot(texelFetch(hullTable,ij+ivec2(2,0),0),p));
 return mix(point,moved,weight);
}
`

