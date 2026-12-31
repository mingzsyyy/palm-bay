import * as T from 'three'

// In the same millimetre coordinates as the PB-9. Sweep changing radii
// through the wrist, thumb saddle, palm arches and phalanges. Polygonise
// each hand separately so even touching fingers keep a contact crease.
const wrists=[[-63,-102,144],[51,-99,151]]
function volume(side){
 const pitch=1.55, X=side<0?-120:-56,Y=-154,Z=-12
 const W=111,H=106,D=137,B=W*H
 const field=new Float32Array(B*D).fill(48)
 const ax=[1,W,B],corners=[0,1,W,W+1,B,B+1,B+W,B+W+1]
 const creases=[]
 function piece(a,b=a,blend=5,scale=[1,1,1]){
  const [x,y,z,r]=a,[u,v,w,s]=b,[sx,sy,sz]=scale
  const dx=(u-x)/sx,dy=(v-y)/sy,dz=(w-z)/sz,dd=1/(dx*dx+dy*dy+dz*dz||1)
  const t=Math.max(r,s)+blend+6
  const lo=(min,q)=>Math.max(0,Math.floor((min-q)/pitch))
  const hi=(max,q,n)=>Math.min(n,Math.ceil((max-q)/pitch)+1)
  const x0=lo(Math.min(x,u)-t*sx,X),x1=hi(Math.max(x,u)+t*sx,X,W)
  const y0=lo(Math.min(y,v)-t*sy,Y),y1=hi(Math.max(y,v)+t*sy,Y,H)
  const z0=lo(Math.min(z,w)-t*sz,Z),z1=hi(Math.max(z,w)+t*sz,Z,D)
  for(let k=z0;k<z1;k++)for(let j=y0;j<y1;j++){
   const py=(Y+j*pitch-y)/sy,pz=(Z+k*pitch-z)/sz
   let idx=k*B+j*W+x0
   for(let i=x0;i<x1;i++,idx++){
    const px=(X+i*pitch-x)/sx
    const f=Math.min(1,Math.max(0,(px*dx+py*dy+pz*dz)*dd))
    const d=Math.sqrt((px-dx*f)**2+(py-dy*f)**2+(pz-dz*f)**2)-(r+(s-r)*f)
    const old=field[idx],h=Math.max(0,blend-Math.abs(old-d))
    field[idx]=Math.min(old,d)-h*h*.25/blend
   }
  }
 }
 function finger(points){
  for(let j=1;j<points.length;j++){
   const a=points[j-1],b=points[j]
   piece(a,b,j===1?4.1:j===2?2:1.05)
  }
  const last=points.length-1
  for(const i of [last-3,last-1]){
   const p=points[i],u=new T.Vector3(...points[i+1]).sub(new T.Vector3(...points[i-1])).normalize()
   creases.push([...p,...u.toArray()])
  }
 }
 const left=side<0
 if(left){
  // Support hand. The wrist narrows at the watch before the four
  // metacarpals fan forward. The heel rolls onto the little-finger side.
  piece([-68,-108,153,25],[-54,-91,117,21.4],7,[1.05,1.14,1])
  piece([-54,-90,117,20.3],[-47,-80,94,17.9],6,[1.06,1.37,1.08])
  piece([-52,-98,107,14.5],[-37,-98,77,11.1],7,[1.04,1.28,1.18])
  piece([-46,-77,84,14],[-37,-72,58,14],8,[.87,1.46,1.18])
  piece([-31,-81,97,13.7],[-28,-68,79,11.8],7,[1.21,1.28,1.29])
  piece([-48,-87,114,15.6],[-28,-78,98,11.8],8,[1.13,1.25,1.03])
  // A shallow transverse arch across the knuckles. The shorter ring
  // and little fingers turn in toward the opposite palm as they curl.
  const arc=[
   [-56, -42.3, 37, 9.14, 0],
   [-74.5,-42.5, 35, 9.47, 1.4],
   [-92,-40,42, 8.63, 1.1],
   [-107.7,-36,54, 7.44, 1.65]
  ]
  for(let j=0;j<4;j++){
   const [y,x,z,r,lift]=arc[j],v=[0,4.4,10,19.7][j]
   // A narrower neck behind each head leaves visible interdigital folds.
   const root=[-58+j*2,-75-j*8.7,114+j,7.55-j*.23]
   const mid=[-52+j*2.2,y+(j-1.4)*4.6,72+j*3.3,8.86-j*.37]
   const joint=[x,y,z,r+.66]
   piece(root,mid,5.6)
   piece(mid,[x-2,y+.55,z+11,r-.24],4.1)
   piece([x-2,y+.55,z+11,r-.24],joint,3)
   finger([joint,[x+4.4,y-.8,z-8.4,r-.6],[-30+j*.9,y-1.8+lift,19+v,r-.28],
    [-22,y-2+lift,13+v,r-.18],[-7,y-2.7+lift,9+v,r-1.23],[7-j,y-1.7+lift,11+v,r-.49],
    [17-j*1.47,y-.2+lift,17+v,r-1.17],[23-j*2.83,y+lift,27+v,r-1.68]])
  }
  // Web under the right thumb, saddle, raised first joint and distal pad.
  piece([-51,-71,98,12.8],[-41,-54,68,11.6],5.6,[1.01,1.09,1.21])
  piece([-31,-64,86,12.7],[-33,-52,56,10.6],6,[1.08,1.08,1.25])
  piece([-43,-61,62,8.6],[-36,-52,41,7.4],4.9)
  finger([[-44,-58,78,10.4],[-39,-49,59,10.2],[-32,-39.3,46,9.55],[-27,-33.8,35,10.39],
    [-25,-28.8,23,8.69],[-24.9,-24.6,14.7,9.37],[-23.8,-22.8,2.2,8.33]])
 }else{
  // A flattened carpal arch runs under the heel of the thumb. Keep
  // its long axis in line with the sleeve, narrower above the cuff.
  piece([56,-104,162,25],[35,-80,122,19.2],7,[1.08,1.08,.91])
  piece([35,-83,124,18],[21,-72,111,14.2],8,[.96,1.29,.92])
  piece([26,-89,123,13],[9,-85,117,10.8],6,[1.04,1.32,.91])
  // Metacarpals fan out from the wrist. The index knuckle lies farther
  // forward than the base of the thumb, with a shallow hollow between.
  piece([32,-72,110,15.8],[31,-46,68,14.3],7,[.91,1.53,1.13])
  piece([31,-79,94,15],[32,-38,70,12.2],5,[.86,1,1.24])
  piece([26,-69,114,14.5],[25,-39,86,12.5],6,[1.12,1.19,1.03])
  piece([20,-64,107,15],[13,-39,96,12],6,[1.07,1.24,.92])
  // Thenar pad follows the slant of the backstrap down into the
  // palm. The long axis crosses the grip, not the depth of the wrist.
  piece([16,-76,116,12.2],[1,-57,105,11.5],7,[1.26,1.15,.9])
  piece([2,-78,112,10.5],[-8,-59,105,9.4],6,[1,1.43,.95])
  // Index bends independently inside the trigger guard.
  finger([[31,-40,70,12],[32,-33,51,10.4],[27,-31,36,9.46],[25,-31,23,9.7],[21,-31,14,8.33],[12,-32,7,8.75],[1,-32,6,7.2]])
  for(let j=0;j<3;j++){
   const y=-54-j*18.5,z=j*5.5,r=[9.6,9.12,7.95][j]
   piece([35-j,-73-j*5,109,8.8],[34,y,72+z,9.9-j*.65],5)
   finger([[31,y,71+z,r+1],[29,y,47+z,r],[22,y,34+z,r],[10,y,27+z,r-.5],
    [0,y,26+z,r-1.5],[-10,y,29+z,r-1],[-18,y-1,39+z,r-2],[-23,y-3,48+z,r-2.25]])
  }
  // The web cradles the backstrap. Keep the thumb below the moving slide.
  piece([13,-32,96,10],[-14,-32,88,9.5],6,[1,1.04,1.17])
  piece([17,-64,116,10.5],[-15,-38,98,9.7],6,[1,1.04,1.06])
  finger([[11,-57,113,10.3],[-6,-46,105,10.1],[-17,-37,97,9.56],[-25,-32,86,10.65],[-31,-34,76,8.76],[-35,-35,67.4,9.8],[-37.5,-39.1,54,8.76]])
 }
 // Articulation creases displace the surface as well as shading it.
 for(const [x,y,z,r,dx,dy,dz] of creases){
  const t=r+2.8
  for(let k=Math.ceil((z-Z-t)/pitch);k<=(z-Z+t)/pitch;k++)
   for(let j=Math.ceil((y-Y-t)/pitch);j<=(y-Y+t)/pitch;j++)
    for(let i=Math.ceil((x-X-t)/pitch);i<=(x-X+t)/pitch;i++){
     const idx=k*B+j*W+i
     const a=X+i*pitch-x,b=Y+j*pitch-y,c=Z+k*pitch-z
     if(Math.abs(field[idx])>3||a*a+b*b+c*c>t*t)continue
     const q=a*dx+b*dy+c*dz+.62*Math.sin((a+c)*.32)
     field[idx]+=.65*Math.exp(-q*q*.85)+.38*Math.exp(-((q-2.6)**2))
    }
 }
 const positions=[],indices=[],surface=new Int32Array(B*D)
 // One surface vertex per crossing cell, averaged over its twelve edges.
 for(let k=1;k<D-1;k++)for(let j=1;j<H-1;j++)for(let i=1;i<W-1;i++){
  const idx=k*B+j*W+i,f=field[idx]
  if(Math.abs(f)>4.5)continue
  let x=0,y=0,z=0,n=0
  for(let a=0;a<7;a++){
   const v=field[idx+corners[a]]
   for(let d=0;d<3;d++){
    if(a&(1<<d))continue
    const w=field[idx+corners[a]+ax[d]]
    if((v<0)===(w<0))continue
    const t=v/(v-w)
    x+=d===0?t:a&1;y+=d===1?t:(a>>1)&1;z+=d===2?t:a>>2;n++
   }
  }
  if(!n)continue
  const a=surface[idx]=positions.length/3
  positions.push(X+(i+x/n)*pitch,Y+(j+y/n)*pitch,Z+(k+z/n)*pitch)
  for(let d=0;d<3;d++){
   if((field[idx+ax[d]]<0)===(f<0))continue
   const m=ax[(d+1)%3],l=ax[(d+2)%3]
   const b=surface[idx-m],c=surface[idx-l-m],e=surface[idx-l]
   if(f<0)indices.push(a,b,c,a,c,e)
   else indices.push(a,e,c,a,c,b)
  }
 }
 const geo=new T.BufferGeometry(),p=new T.Float32BufferAttribute(positions,3)
 geo.setAttribute('position',p);geo.setIndex(indices)
 const color=new Float32Array(p.count*3),kind=new Uint8Array(p.count).fill(2)
 // Smooth the voxel trace, then restore the continuous field normals.
 const tmp=new Float32Array(p.count*3),count=new Uint8Array(p.count)
 for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
  const a=indices[i+j],b=indices[i+(j+1)%3]
  count[a]++
  for(let k=0;k<3;k++)tmp[a*3+k]+=p.array[b*3+k]
 }
 for(let j=0;j<p.count;j++)if(count[j])for(let k=0;k<3;k++)p.array[j*3+k]=.35*p.array[j*3+k]+.65*tmp[j*3+k]/count[j]
 geo.computeVertexNormals()
 geo.setAttribute('paint',new T.BufferAttribute(color,3));geo.setAttribute('kind',new T.BufferAttribute(kind,1))
 function sample(x,y,z){
  const i=Math.round((x-X)/pitch),j=Math.round((y-Y)/pitch),k=Math.round((z-Z)/pitch)
  if(i<0||i>=W||j<0||j>=H||k<0||k>=D)return 30
  return field[i+j*W+k*B]
 }
 return {geo,sample}
}
// Occlusion from the opposite palm, the finger valleys and the backstrap
// is baked into linear vertex ramps once. No per-frame contact pass.
export function hands(){
 const L=volume(-1),R=volume(1)
 const fade=(v,w)=>Math.exp(-v*v/(w*w))
 for(const {geo} of [L,R]){
  const {position:p,normal:n,paint:c}=geo.attributes
  for(let j=0;j<p.count;j++){
   const x=p.getX(j),y=p.getY(j),z=p.getZ(j)
   let occ=0
   for(const t of [4,10,21]){
    const a=x+t*n.getX(j),b=y+t*n.getY(j),d=z+t*n.getZ(j)
    const grip=Math.max(Math.abs(a)-18,Math.abs(d-69+(b+60)*.24)-32,b+14,-120-b)
    const dist=Math.min(L.sample(a,b,d),R.sample(a,b,d),grip)
    occ+=Math.max(0,Math.min(1,1-dist/t))*.221
   }
   const flush=.5+.5*Math.cos(y*.32+z*.046)
   // The paired extensor ridges converge toward the wrist.
   const Lside=geo===L.geo
   // The two thumb tendons separate near the saddle, leaving a
   // triangular hollow, then join the forearm at the radial styloid.
   const ext=Lside?Math.max(0,-n.getX(j)+.24*n.getY(j)):Math.max(0,n.getZ(j)-.32*n.getX(j))
   const zone=ext*Math.max(0,Math.min(1,(z-44)/30,(158-z)/22,(-y-27)/17))
   const dist=Lside?y+.403*z+32:x+.88*(y+43)+8+.0018*(y+62)**2
   const vein=dist-12.3+2.7*Math.sin(.151*y+.07*x)+.95*Math.sin(.31*z)
   const branch=Lside?vein+.38*(z-93):vein+.49*(y+74)
   const blue=zone*(fade(vein,2.06)+.73*fade(branch,1.87)*fade(y+58,13))
   const tendon=zone*fade(dist,3.51)
   const fan=zone*fade(dist-.33*(y+78)-1.5,3.86)
   const pocket=zone*fade(y+49,13)*fade(dist-5.9,5.1)
   const web=Lside?0:ext*fade(x+11,12)*fade(y+43,12)*fade(z-110,19)
   const saddle=Lside?0:zone*fade(y+66,14)*fade(dist+9.8,4.25)
   const hollow=Lside?ext*fade(y+55,6.6)*fade(z-68,15):0
   const dorsal=Lside?ext*fade(z-78,38)*(
    .8*fade(y+55+.255*(z-37),3.5)+.84*fade(y+74+.093*(z-35),3.7)+
    .69*fade(y+93-.063*(z-41),3.1)+.56*fade(y+108-.154*(z-56),2.96)):0
   const leftRadial=Lside?ext*fade(y+.438*z+23.6,3.5)*fade(z-82,36):0
   const ridge=Lside?dorsal+.44*blue-1.46*hollow+.81*leftRadial:
    1.02*tendon+.76*fan-1.16*pocket+.38*blue-.67*saddle+.56*web
   p.setXYZ(j,x+ridge*n.getX(j),y+ridge*n.getY(j),z+ridge*n.getZ(j))
   const weight=(1-occ)*(.90+.1*Math.min(1,Math.abs(x)/38))*(1-.096*pocket+.029*tendon-.067*saddle-.094*hollow+.026*dorsal)
   c.setXYZ(j,weight*(.708+.034*flush-.084*blue),weight*(.463-.017*flush-.014*blue),weight*(.364-.017*flush+.012*blue))
  }
  geo.computeVertexNormals()
 }
 return [L.geo,R.geo]
}
export function cuffs({pose,body,box,pipe,loft}){
 for(let j=0;j<2;j++){
  const side=j*2-1
  pose(wrists[j],[-.87,0,side*.64],()=>{
   body(0x153441,[[-155,51,51],[-99,45,44],[-78,47,46],[-65,44,42],[-58,45,44],[-51,39,39],[-36,38,36],[-25,35,34]],3,36,.87)
   body(0x10212d,[[-44,38,37],[-40,39,38],[-23,36,35],[-12,34,33],[-7,34,32],[-5,33,31],[-6,25,23]],3,44)
   for(let i=0;i<44;i++){
    const a=i*Math.PI/22,c=Math.cos(a),s=Math.sin(a)
    pipe(0x243c43,[[37*c,-33,36*s],[34*c,-16,33*s],[33*c,-9,32*s]],.72,3,6)
   }
   body(0x885431,[[-28,39,38],[-26,39,38],[-23,38,37],[-22,36,36]],3,44)
   if(j===0){
    body(0x25262a,[[-9,35,33],[-7,36,34],[8,34,32],[11,33,31],[10,25,25]],3,42)
    box(0x945f32,-7,1,33,25,15,5,2,1,0,-.19)
    box(0x202329,-7,1,35,19,10,4,1.3,3,0,-.19)
   }
  })
 }
 // The nail bed follows the oval pad and sinks into the cuticle on
 // three sides. The free edge turns down with the tip of the thumb.
 for(const [p,axis,dir,w,r] of [
  [[-37.5,-39.1,54],[-2.5,-4.1,-13.4],[-.83,.56,.05],5.55,8.76],
  [[-23.8,-22.8,2.2],[1.1,1.8,-12.5],[-.9,.45,0],5.36,8.33]
 ]){
  const along=new T.Vector3(...axis).normalize()
  const across=new T.Vector3(...dir).cross(along).normalize()
  const out=along.clone().cross(across)
  function row(t,width,lift){
   return Array.from({length:24},(_,i)=>{
    const a=i*Math.PI/12,h=Math.cos(a),d=w*width*h
    const depth=Math.sqrt(Math.max(0,r*r-d*d-Math.max(t,0)**2))
    return new T.Vector3(...p).addScaledVector(along,t).addScaledVector(across,d)
     .addScaledVector(out,depth+lift+.12-.084*Math.min(t,0)-.28*h*h+Math.sin(a)*.54)
   })
  }
  loft(0xd19581,[row(-9,.23,-.34),row(-8,.71,-.03),row(-6,.94,.15),row(-4,1,.26),row(-1,1,.2),row(1,.98,.24),row(3,.86,.22),row(4,.54,.1)],2)
  loft(0xdbab91,[row(2.48,.9,.28),row(3.41,.81,.31),row(4.22,.49,.24)],2)
 }
}
