// Conservative object spacing, shared by the street and the workbench.
// One oriented horizontal rectangle per actual component, plus its height
// interval. A warning is a prompt for visual review, not a rigid-body solver.
const localBounds=new WeakMap(),indices=new WeakMap()
const flat=new Set('boulevard_base harbor_water basin_plinth crosswalk curb_parking reflective_divider lane_turn terrazzo_walk quay_walk west_plaza quay_parking turn_quay bay_site bay_service cape_banks cape_sand shell_bank site_cut'.split(' '))
function bounds(n){
 const g=n.model
 if(!g.pos.length)return
 let b=localBounds.get(g)
 if(!b){
  b={l:Infinity,r:-Infinity,f:Infinity,b:-Infinity,lo:Infinity,hi:-Infinity}
  for(let i=0;i<g.pos.length;i+=3){
   b.l=Math.min(b.l,g.pos[i]);b.r=Math.max(b.r,g.pos[i])
   b.f=Math.min(b.f,g.pos[i+2]);b.b=Math.max(b.b,g.pos[i+2])
   b.lo=Math.min(b.lo,g.pos[i+1]);b.hi=Math.max(b.hi,g.pos[i+1])
  }
  localBounds.set(g,b)
 }
 const c=Math.cos(n.a),s=Math.sin(n.a),u=(b.l+b.r)*.5,v=(b.f+b.b)*.5
 return {x:n.x+c*u+s*v,z:n.z+c*v-s*u,c,s,w:(b.r-b.l)*.5,d:(b.b-b.f)*.5,lo:n.y+b.lo,hi:n.y+b.hi,owner:n.key,id:n.id}
}
function indexOf(nodes){
 if(indices.has(nodes))return indices.get(nodes)
 const bins=new Map()
 for(const n of nodes){
  if(flat.has(n.id)||n.id.startsWith('tile_'))continue
  const a=bounds(n)
  if(!a||a.hi-a.lo<.014||a.d+a.w<.017)continue
  const w=Math.abs(a.c)*a.w+Math.abs(a.s)*a.d,d=Math.abs(a.s)*a.w+Math.abs(a.c)*a.d
  for(let x=Math.floor((a.x-w)/2);x<=Math.floor((a.x+w)/2);x++){
   for(let z=Math.floor((a.z-d)/2);z<=Math.floor((a.z+d)/2);z++){
    const k=x+'_'+z
    if(!bins.has(k))bins.set(k,[])
    bins.get(k).push(a)
   }
  }
 }
 indices.set(nodes,bins)
 return bins
}
function contact(a,b,gap){
 if(Math.min(a.hi,b.hi)-Math.max(a.lo,b.lo)<.006)return false
 const C=Math.abs(a.c*b.c+a.s*b.s),S=Math.abs(a.s*b.c-a.c*b.s)
 const X=a.x-b.x,Z=a.z-b.z
 return Math.abs(X*a.c-Z*a.s)<a.w+C*b.w+S*b.d+gap&&Math.abs(X*a.s+Z*a.c)<a.d+S*b.w+C*b.d+gap&&
   Math.abs(X*b.c-Z*b.s)<b.w+C*a.w+S*a.d+gap&&Math.abs(X*b.s+Z*b.c)<b.d+S*a.w+C*a.d+gap
}
export function spacing(nodes,local,ignore){
 const bins=indexOf(nodes),boxes=local.map(bounds).filter(Boolean)
 const rows=[]
 let a0=NaN,w=0,d=0
 return (x,y,z,yaw,hit=null,gap=.012)=>{
  if(a0!==yaw){
   a0=yaw
   rows.length=0;w=d=0
   const C=Math.cos(yaw),S=Math.sin(yaw)
   for(const t of boxes){
    const r={...t,X:C*t.x+S*t.z,Z:C*t.z-S*t.x,c:C*t.c-S*t.s,s:C*t.s+S*t.c,y0:t.lo,y1:t.hi}
    w=Math.max(w,Math.abs(r.X)+Math.abs(r.c)*t.w+Math.abs(r.s)*t.d)
    d=Math.max(d,Math.abs(r.Z)+Math.abs(r.s)*t.w+Math.abs(r.c)*t.d)
    rows.push(r)
   }
  }
  const h=w+gap,l=d+gap
  for(const r of rows){r.x=x+r.X;r.z=z+r.Z;r.lo=y+r.y0;r.hi=y+r.y1}
  const seen=new Set()
  for(let i=Math.floor((x-h)/2);i<=Math.floor((x+h)/2);i++){
   for(let j=Math.floor((z-l)/2);j<=Math.floor((z+l)/2);j++){
    const items=bins.get(i+'_'+j)
    if(!items)continue
    for(const t of items){
     if(seen.has(t))continue
     seen.add(t)
     if(ignore&&(t.owner===ignore||t.owner.startsWith(ignore+'.'))||hit&&(hit===t.owner||hit.startsWith(t.owner+'.')))continue
     for(const r of rows)if(contact(r,t,gap))return t
    }
   }
  }
  return null
 }
}
// Search in ascending move distance. Keep the same engineered finish,
// avoid new slopes and prevent moving furniture to the road or sea.
export function findSpot({x,z,yaw,yOffset=0,width,depth},{test,material,height,inBounds,sea,reserve}){
 const C=Math.cos(yaw),S=Math.sin(yaw),type=material(x,z)
 const Xspan=Math.abs(width*C)+Math.abs(depth*S),Zspan=Math.abs(width*S)+Math.abs(depth*C)
 for(let ring=1;ring<=22;ring++){
  const r=.1765*ring,n=Math.ceil(6.4*ring)
  let best,bestScore=Infinity
  for(let i=0;i<n;i++){
   const X=Number((x+r*Math.cos(i*Math.PI*2/n)).toFixed(3)),Z=Number((z+r*Math.sin(i*Math.PI*2/n)).toFixed(3))
   if(!inBounds(X,Z)||material(X,Z)!==type||reserve?.(X,Z,Xspan,Zspan))continue
   const h=height(X,Z)
   if(h<sea+.08||test(X,h+yOffset,Z,yaw,null,.123))continue
   let score=0
   for(let u of [-width,width])for(let v of [-depth,depth]){
    const px=X+u*C+v*S,pz=Z+v*C-u*S
    if(!inBounds(px,pz)){score=Infinity;break}
    const q=height(px,pz),s=material(px,pz)
    if(Math.abs(q-h)>.085||q<sea+.04||s!==type&&['road','water','shoal'].includes(s)){score=Infinity;break}
    score+=Math.abs(q-h)
   }
   if(score<bestScore){bestScore=score;best={x:X,z:Z}}
   if(score<=.001)return best
  }
  if(best)return best
 }
}


// The same measured paths feed the in-editor suggestions and check-street.mjs.
export const walkStrips=[
 ['市场人行道',-25.463,-23.963,12.192,23.23],
 ['影院人行道',-25.493,-23.993,-11.58,1.18],
 ['夜市通道',-25.51,-24.01,1.105,12.243],
 ['东侧通道',15.488,17.014,-10.71,3.462],
 ['工地外侧',15.586,17.012,11.113,20.32],
 ['二号浮桥入口',-17.238,-16.062,23.179,26.384],
 ['旅馆人行道',-12.99,-1.2,11.06,12.56],
 ['大堂门前',-7.75,-5.45,10.16,12.81],
 ['人行横道',-12.95,-10.35,10.16,12.56],
 ['市场南廊',-35.274,-24.199,24.852,26.065],
 ['南廊转角',-25.48,-24.199,22.83,26.065],
 ['南岸步道',-25.48,17.01,24.117,25.291],
 ['一号浮桥入口',-31.45,-29.55,24.853,26.399],
 ['三号浮桥入口',-4.196,-2.27,24.756,26.399],
 ['四号浮桥入口',8.267,10.193,24.756,26.399],
 ['灯塔堤道入口',15.644,17.464,24.756,26.399],
 ['海岬联络桥',16,18.33,-15.368,-13.432],
 ['东北段通道',15.336,16.706,-25.866,-10.272],
 ['东南段通道',15.36,16.706,20.3,24.373],
 ['餐厅外侧',-11.997,-1.997,.766,1.981],
 ['唱片店外侧',-.571,12.691,.622,1.821],
 ['售货机前',-2.1,-.359,.99,2.239],
 ['东堤过街',15.53,16.926,2.671,11.947],
 ['工地门前',-1.74,16.24,11.17,12.245],
 ['东堤路口',12.422,16.88,.72,1.991],
 ['影院过街',-24.63,-11.889,.749,2.121],
 ['市场过街',-24.58,-12.632,11.207,12.211],
 ['餐厅过街',-12.608,-10.572,1.447,10.341],
 ['公寓外侧',-25.319,-24.046,-25.61,-11.386]
]
export function walkway(x,z,w,d){
 for(const [label,l,r,n,s] of walkStrips){
  if(x+w>l&&x-w<r&&z+d>n&&z-d<s)return label
 }
}

