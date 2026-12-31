// Build plan-view water contact distances from immersed surfaces only. Each
// channel is a horizontal cut through the meshes at a different tide height.
// A tall pier cannot whiten the open water in the shadow of its deck.
export const foamSpan=.632, tideCut=.173
// Inputs use indexed world-space positions. The field has the same centred
// square projection and +X/-Z orientation as the bathymetric colour buffer.
export function waterSection(buffers,{x,z,span,sea,size=1536},reuse=null,emit=null){
 const length=4*size*size
 const pixels=emit?null:reuse?.length===length?reuse.fill(0):new Uint8Array(length)
 const scale=size/span,r=foamSpan*scale,r2=r*r
 let slices=0,count=0,inside=0
 function pencil(A,B,C,D,channel,weight){
  if(emit){
   if(Math.abs(C-A)+Math.abs(D-B)>.000003){
    emit(A,B,C,D,channel,weight/255)
    slices++
   }
   return
  }
  const dx=C-A,dz=D-B,dd=dx*dx+dz*dz
  if(dd<1e-11)return
  const xmin=Math.max(0,Math.ceil(Math.min(A,C)-r)),xmax=Math.min(size-1,Math.floor(Math.max(A,C)+r))
  const zmin=Math.max(0,Math.ceil(Math.min(B,D)-r)),zmax=Math.min(size-1,Math.floor(Math.max(B,D)+r))
  if(xmin>xmax||zmin>zmax)return
  slices++
  // Clamp to the segment ends. Adjacent triangle cuts then meet without seams.
  const inv=1/dd
  for(let j=zmin;j<=zmax;j++){
   const v=j-B
   let offset=4*(j*size+xmin)
   for(let i=xmin;i<=xmax;i++,offset+=4){
    const u=i-A
    const t=Math.min(1,Math.max(0,(u*dx+v*dz)*inv))
    const a=u-t*dx,b=v-t*dz
    const d=a*a+b*b
    if(d>=r2)continue
    const m=Math.round(255*(1-Math.sqrt(d)/r))
    if(m>pixels[offset+channel]){
     if(channel===1&&!pixels[offset+1])inside++
     pixels[offset+channel]=m
    }
    if(channel===1)pixels[offset+3]=Math.max(pixels[offset+3],Math.round(m*weight/255))
   }
  }
 }
 for(const {pos,idx} of buffers){
  const half=size*.5-.5
  for(let j=0;j<idx.length;j+=3){
   const a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3
   const ya=pos[a+1]-sea,yb=pos[b+1]-sea,yc=pos[c+1]-sea
   const low=Math.min(ya,yb,yc),high=Math.max(ya,yb,yc)
   if(low>tideCut||high< -tideCut||high-low<.000002)continue
   count++
   const u=pos[b]-pos[a],v=pos[b+2]-pos[a+2],w=pos[c]-pos[a],q=pos[c+2]-pos[a+2]
   const nx=(yb-ya)*q-(yc-ya)*v,ny=v*w-u*q,nz=u*(yc-ya)-w*(yb-ya)
   const steep=Math.sqrt((nx*nx+nz*nz)/Math.max(1e-20,nx*nx+ny*ny+nz*nz))
   // A gentle wading beach already uses its surveyed depth to draw swash.
   // Keep the contact map for steep banks, manmade edges, hulls and piles.
   if(steep<.29)continue
   const weight=Math.round(255*Math.min(1,(steep-.29)*1.75))
   for(let channel=0;channel<3;channel++){
    const level=(channel-1)*tideCut
    if(low>level||high<=level)continue
    // Equal-height vertices are consistently assigned to the lower half.
    const aa=ya>level,bb=yb>level,cc=yc>level
    const i=aa===bb?c:aa===cc?b:a,k=i===a?b:a,m=i===c?b:c
    const h=sea+level-pos[i+1],f=h/(pos[k+1]-pos[i+1]),g=h/(pos[m+1]-pos[i+1])
    const px=(pos[i]-x)*scale+half,pz=(z-pos[i+2])*scale+half
    pencil(px+f*(pos[k]-pos[i])*scale,pz-f*(pos[k+2]-pos[i+2])*scale,
           px+g*(pos[m]-pos[i])*scale,pz-g*(pos[m+2]-pos[i+2])*scale,channel,weight)
   }
  }
 }
 return {pixels,size,slices,count,inside}
}

// Reuse profiles of unchanged batches across edits and pack all three water
// levels into one instanced draw. The scalar rasterizer above is used as
// the offline reference, including checks on a dry deck and a sloping wall.
export function waterLines(geometries,view,cache=new WeakMap()){
 const strips=[]
 let length=0
 for(const g of geometries){
  let strip=cache.get(g)
  if(!strip){
   const a=[]
   waterSection([{pos:g.attributes.position.array,idx:g.index.array}],view,null,
     (x,y,u,v,level,weight)=>a.push(x+.5,y+.5,u+.5,v+.5,level,weight))
   strip=Float32Array.from(a);cache.set(g,strip)
  }
  strips.push(strip);length+=strip.length
 }
 const data=new Float32Array(length)
 let index=0
 for(const q of strips){data.set(q,index);index+=q.length}
 return data
}

