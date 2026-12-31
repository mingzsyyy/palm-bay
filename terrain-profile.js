// Vertical section through the final ground triangles. Y is up, +X east,
// +Z south. Distances are horizontal metres from A, not pixel coordinates.
// Deliberately ignore caps, furniture, grout, tide animation and decorations.
const epsilon=1e-6
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
function interpolate(s,d){return s.a+(s.b-s.a)*clamp((d-s.lo)/(s.hi-s.lo),0,1)}
export function terrainSection(tiles,sea,A,B){
 const [x0,z0]=A,[x1,z1]=B
 const length=Math.hypot(x1-x0,z1-z0)
 if(![x0,z0,x1,z1,length,sea].every(Number.isFinite)||length<.002)throw Error('需要两个不同的地面坐标')
 const dx=(x1-x0)/length,dz=(z1-z0)/length
 const events=[]
 function cut(pos,indices,i,X,Y,Z,cell,id){
  // Signed distances to the vertical section plane.
  let lo=Infinity,hi=-Infinity,yl=0,yh=0,cx=0,cz=0
  for(let j=0;j<3;j++){
   const a=indices[i+j]*3,b=indices[i+(j+1)%3]*3
   const x=X+pos[a],z=Z+pos[a+2],p=X+pos[b],q=Z+pos[b+2]
   cx+=x;cz+=z
   const u=dx*z-dz*x,v=dx*q-dz*p
   let d,y
   if(Math.abs(u)<1e-8){d=dx*x+dz*z;y=pos[a+1]+Y}
   else if((u>0)===(v>0)||Math.abs(v)<1e-8)continue
   else {
    const t=u/(u-v)
    d=dx*(x+(p-x)*t)+dz*(z+(q-z)*t)
    y=Y+pos[a+1]+t*(pos[b+1]-pos[a+1])
   }
   if(d<lo){lo=d;yl=y}
   if(d>hi){hi=d;yh=y}
  }
  if(Math.min(length,hi)-Math.max(0,lo)<epsilon)return
  // On a common horizontal/vertical boundary, match the plan's south/east
  // tie break. A triangle diagonal has the same Y on both sides.
  const s={lo,hi,a:yl,b:yh,cell,id,priority:Math.abs(dx)>Math.abs(dz)?cz:cx}
  events.push({d:Math.max(0,lo),add:s},{d:Math.min(length,hi),remove:s})
 }
 const bound=Math.abs(dx)+Math.abs(dz)+epsilon
 for(let k=0;k<tiles.length;k++){
  const n=tiles[k]
  if(!n||!n.id.startsWith('tile_'))continue
  const X=n.x-x0,Z=n.z-z0,c=dx*X+dz*Z
  if(Math.abs(dx*Z-dz*X)>bound||c<-bound||c>length+bound)continue
  const {parts,pos,indices}=n.model
  for(const p of parts)if(p.role==='ground'){
   for(let j=p.start;j<p.start+p.count;j+=3)cut(pos,indices,j,X,n.y,Z,k,n.id)
  }
 }
 // Sorting vertices also handles one long edge meeting several shorter ones.
 const active=new Set(),segments=[],cells=new Set(),breaks=[]
 let maxSlope=0,rise=0,fall=0,wet=0,surface=0,low=Infinity,high=-Infinity,maxStep=0
 const add=h=>{rise+=Math.max(0,h);fall+=Math.max(0,-h)}
 events.sort((a,b)=>a.d-b.d)
 for(let start=0;start<events.length;){
  let lo=events[start].d,end=start
  while(end<events.length&&events[end].d-lo<epsilon){
   const e=events[end++]
   if(e.add)active.add(e.add)
   else active.delete(e.remove)
  }
  start=end
  if(end===events.length)break
  const hi=length-events[end].d<epsilon?length:events[end].d
  const prev=segments.at(-1)
  if(!active.size)continue
  let winner
  for(const s of active)if(!winner||s.priority>winner.priority)winner=s
  const {id,cell}=winner
  if(!prev&&lo<epsilon)lo=0
  if(prev&&Math.abs(lo-prev.hi)<epsilon)lo=prev.hi
  if(hi-lo<epsilon)continue
  const a=interpolate(winner,lo),b=interpolate(winner,hi),w=hi-lo,h=b-a
  if(prev){
   const step=a-prev.b
   if(Math.abs(step)>.0001){
    breaks.push({d:lo,h:step,cell,previous:prev.cell})
    add(step)
    maxStep=Math.max(maxStep,Math.abs(step))
   }
  }
  add(h)
  const grade=h/w
  maxSlope=Math.max(maxSlope,Math.abs(grade))
  low=Math.min(low,a,b);high=Math.max(high,a,b)
  let submerged=0
  if(Math.max(a,b)<sea)submerged=w
  else if(Math.min(a,b)<sea)submerged=w*(sea-Math.min(a,b))/Math.abs(h)
  wet+=submerged
  surface+=Math.hypot(w,h)
  segments.push({lo,hi,a,b,cell,id,grade,submerged})
  cells.add(cell)
 }
 if(!segments.length||segments[0].lo>epsilon||Math.abs(segments.at(-1).hi-length)>epsilon||
    segments.some((s,i)=>i&&s.lo-segments[i-1].hi>epsilon))throw Error('断面伸出了可测地块范围')
 return {A:[x0,z0],B:[x1,z1],dx,dz,sea,length,maxSlope,low,high,maxStep,rise,fall,wet,
  start:segments[0].a,end:segments.at(-1).b,depth:Math.max(0,sea-low),surface,segments,cells,breaks}
}
export function sectionPoint(profile,distance){
 const {segments,sea,A,dx,dz,length}=profile
 const d=clamp(distance,0,length)
 let l=0,r=segments.length-1
 while(l<r){
  const j=(l+r)>>1
  if(segments[j].hi>d)r=j
  else l=j+1
 }
 const s=segments[l],y=interpolate(s,d)
 return {x:A[0]+d*dx,z:A[1]+d*dz,d,y,depth:Math.max(0,sea-y),cell:s.cell,id:s.id,grade:s.grade}
}
export const plotCode=(i,columns)=>'R'+String(1+Math.floor(i/columns)).padStart(2,'0')+'C'+String(1+i%columns).padStart(2,'0')
export function sectionCSV(profile,columns){
 const text=['address,asset,from_m,to_m,x0_m,z0_m,x1_m,z1_m,y0_m,y1_m,slope_percent,step_before_m,sea_m,submerged_length_m']
 const {A,dx,dz,sea,segments}=profile
 let before=profile.start
 for(const s of segments){
  const p=[s.lo,s.hi,A[0]+s.lo*dx,A[1]+s.lo*dz,A[0]+s.hi*dx,A[1]+s.hi*dz,
   s.a,s.b,s.grade*100,s.a-before,sea,s.submerged].map(x=>Number(x.toFixed(7)))
  text.push([plotCode(s.cell,columns),s.id,...p].join(','))
  before=s.b
 }
 return text.join('\r\n')+'\r\n'
}

