// A fish holds station in the surge. Its caudal wave travels aft. Both
// geometry and normals stay in the buffer used for picking and refraction.
// Only the uploaded mesh is deformed. A recipe / GLB is always a rest pose.
const {sin,cos,max,min,hypot}=Math
export function swimmer(mesh,{key,x,y,z,a,length,clearance,seed}){
 const g=mesh.geometry,P=g.attributes.position,N=g.attributes.normal
 const rest=P.array.slice(),unit=N.array.slice()
 const c=cos(a),s=sin(a),phase=2.4*seed-.44*x+.79*z
 const factors=new Float32Array(P.count*4)
 for(let i=0,j=0;i<rest.length;i+=3,j+=4){
  const v=(rest[i]-x)*s+(rest[i+2]-z)*c
  const q=max(0,.5-v/length)
  const w=.103*length*q*q,d=-.206*q
  const f=cos(5.61*q),h=sin(5.61*q)
  factors[j]=w*f;factors[j+1]=-w*h
  factors[j+2]=d*f-w*5.61*h/length;factors[j+3]=-d*h-w*5.61*f/length
 }
 if(!g.boundingBox)g.computeBoundingBox()
 if(!g.boundingSphere)g.computeBoundingSphere()
 const back=g.boundingBox.max.y,room=max(0,g.boundingBox.min.y-y-.031)
 g.boundingBox.expandByScalar(length*.77);g.boundingBox.min.y-=room;g.boundingSphere.radius+=length*.77+room
 let active=false,stamp=-1
 const bound=.33*length
 function pose(time,level,camera,selection,tide=0){
  const still=selection&&(selection===key||key.startsWith(selection+'.'))
  const allow=level-y-clearance
  const distance=hypot(camera.x-x,camera.y-y,camera.z-z)
  const amplitude=still?0:min(1,max(0,allow/bound))*min(1,max(0,(17-distance)*.143))
  if(!amplitude){
   if(!active)return
   P.array.set(rest);N.array.set(unit);stamp=-1
   P.needsUpdate=N.needsUpdate=true
   active=false
   return
  }
  if(time===stamp)return
  stamp=time;active=true
  const wave=.396*x+.826*z+1.923*time
  const burst=sin(1.433*time+.643*phase)
  const theta=(9.211+1.263*sin(phase))*time+phase+.61*sin(2.1*time+phase)
  const t=sin(theta)*amplitude*(.69+.24*burst),u=cos(theta)*amplitude*(.69+.24*burst)
  const drift=amplitude*length*(.18*sin(wave)+.102*sin(.743*time+phase))
  const turn=amplitude*(.078*sin(.973*time+phase)+.019*cos(theta))
  const lift=amplitude*min(.016,.052*length)*(.6*sin(wave+.58)+.39*burst)
  // Duck just before a trough reaches the dorsal fin. This differentiable
  // soft limit avoids a pop at the transition. Keep room above the bed.
  const space=level+tide-back-lift-.077
  const heave=lift-max(0,min(room,.5*(Math.sqrt(space*space+.000697)-space)))*amplitude
  const sweep=amplitude*length*(.11*cos(wave-.236)+.037*sin(phase+time*1.447))
  const slideX=drift*s+sweep*c,slideZ=drift*c-sweep*s
  for(let i=0,j=0;i<rest.length;i+=3,j+=4){
   const v=(rest[i]-x)*s+(rest[i+2]-z)*c
   const dx=turn*v+t*factors[j]+u*factors[j+1]
   P.array[i]=rest[i]+c*dx+slideX
   P.array[i+1]=rest[i+1]+heave
   P.array[i+2]=rest[i+2]-s*dx+slideZ
   // Inverse transpose of the local axial shear, then normalise.
   const slope=turn+t*factors[j+2]+u*factors[j+3]
   const n=(unit[i]*c-unit[i+2]*s)*slope,X=unit[i]-n*s,Y=unit[i+1],Z=unit[i+2]-n*c
   const q=32767/Math.sqrt(X*X+Y*Y+Z*Z)
   N.array[i]=X*q;N.array[i+1]=Y*q;N.array[i+2]=Z*q
  }
  P.needsUpdate=N.needsUpdate=true
 }
 return {pose,key,x,z}
}
