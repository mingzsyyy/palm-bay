// Encounter anchors in district coordinates. Keep the player's entrance clear.
const posts=[
 [-18.75,-29.5,0],[-10.9,-15.3,1],[-24.1,-6,3],
 [-18.5,7,2],[-41.6,-32,1],[-50,-7,3],[-46,16,0],
 [1.4,-44.4,1],[8,-15.3,2],[17,-34,3],
 [6,6,0],[21.8,6.65,1],[1.7,19,2],
 [-27,24,0],[11,24.7,3],[-14,36,1]
]
export function deployment(game,support){
 const out=[]
 for(const [X,Z,type] of posts){
  let found=false
  for(let i=0;i<160&&!found;i++){
   const r=i===0?0:.37*Math.sqrt(i),a=i*2.39996
   const x=X+Math.sin(a)*r,z=Z+Math.cos(a)*r,foot=support(x,z,0)
   if(foot.kind==='水面'||foot.indoors||!game.test(x,z,foot.y))continue
   const w=type===3?.52:.32
   if(![[0,w],[0,-w],[w,0],[-w,0]].every(([dx,dz])=>game.test(x+dx,z+dz,foot.y)))continue
   out.push({x,z,y:foot.y,type});found=true
  }
 }
 return out
}
export function trace(game,start,end){
 const dx=end.x-start.x,dy=end.y-start.y,dz=end.z-start.z
 const n=Math.ceil(Math.hypot(dx,dy,dz)/.032)
 for(let j=1;j<n;j++){
  const f=j/n,x=start.x+dx*f,y=start.y+dy*f,z=start.z+dz*f
  if(game.obstacle(x,z,y,null,true))return f
 }
 for(const d of game.all){
  if(d.f>=.85&&!d.swing.length)continue
  const a=(start.x-d.x)*d.sn+(start.z-d.z)*d.cs
  const speed=dx*d.sn+dz*d.cs
  // Sample the actual door, including a partially opened swinging leaf.
  const k=speed?-a/speed:0
  if(!d.f&&(k<0||k>1||Math.abs(a)>Math.abs(speed)))continue
  const center=d.f?((d.x-start.x)*dx+(d.z-start.z)*dz)/Math.max(.001,dx*dx+dz*dz):k
  if(Math.abs(dx*center+start.x-d.x)>4||Math.abs(dz*center+start.z-d.z)>4)continue
  const span=d.f?105:4
  for(let j=Math.max(0,Math.floor(center*n)-span);j<Math.min(n,Math.ceil(center*n)+span);j++){
   const f=j/n,h=start.y+dy*f-d.y
   if(h>0&&h<2.65&&game.blocksShot(d,start.x+dx*f,start.z+dz*f))return f
  }
 }
 return 1
}
