import * as T from 'three'
// Indexed, swept cross sections for anatomical forms, tailoring and machined edges.
// Units are local to the model. Merge only pieces belonging to the same bone.
export function sculpt(make){
 const pos=[],col=[],index=[],surface=[],up=new T.Vector3(0,1,0)
 const v=a=>new T.Vector3(...a)
 let m=new T.Matrix4()
 function pose(p,r,f){
  const prev=m
  m=m.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(...r)).setPosition(...p))
  f();m=prev
 }
 function loft(c,rows,mat=0){
  const base=pos.length/3,n=rows[0].length,color=new T.Color(c).convertLinearToSRGB()
  for(const points of rows)for(const p of points){
   pos.push(...p.applyMatrix4(m).toArray());col.push(color.r,color.g,color.b);surface.push(mat)
  }
  for(let i=0;i<rows.length-1;i++)for(let j=0;j<n;j++){
   const a=base+i*n+j,b=base+i*n+(j+1)%n
   index.push(a,b,a+n,b,b+n,a+n)
  }
  const end=base+(rows.length-1)*n
  for(let j=1;j<n-1;j++)index.push(base,base+j+1,base+j,end,end+j,end+j+1)
 }
 function pipe(c,P,R,mat=0,n=12,flat=1){
  const points=P.map(v)
  let x
  const rows=points.map((p,i)=>{
   let z=points[Math.min(i+1,points.length-1)].clone().sub(points[Math.max(0,i-1)]).normalize()
   if(!x)x=Math.abs(z.y)<.94?up.clone().cross(z).normalize():new T.Vector3(1,0,0)
   let y=z.clone().cross(x).normalize();x=y.clone().cross(z).normalize()
   const a=Array.isArray(R)?R[i]:R
   return Array.from({length:n},(_,j)=>p.clone().addScaledVector(x,Math.cos(j*6.283185/n)*a).addScaledVector(y,Math.sin(j*6.283185/n)*a*flat))
  })
  loft(c,[rows[0].map(p=>p.clone()),...rows,rows.at(-1).map(p=>p.clone())],mat)
 }
 // profile rows are height, lateral and sagittal radii, then depth and lateral offsets
 function body(c,profile,mat=0,n=20,square=1){
  const pow=t=>Math.sign(t)*Math.abs(t)**square
  const rows=profile.map(([y,w,d,z=0,x=0])=>Array.from({length:n},(_,i)=>{
   const a=i*2*Math.PI/n
   return new T.Vector3(x+w*pow(Math.cos(a)),y,z-d*pow(Math.sin(a)))
  }))
  loft(c,[rows[0].map(p=>p.clone()),...rows,rows.at(-1).map(p=>p.clone())],mat)
 }
 function oval(c,x,y,z,w,h,d,mat=0,rx=0,ry=0,rz=0,n=18){
  pose([x,y,z],[rx,ry,rz],()=>body(c,Array.from({length:Math.floor(n/2)+1},(_,i)=>{
   const a=(i/Math.floor(n/2)-.5)*3.136
   return [Math.sin(a)*h,Math.cos(a)*w,Math.cos(a)*d]
  }),mat,n))
 }
 function box(c,x,y,z,w,h,d,r=0,mat=0,rx=0,ry=0,rz=0){
  pose([x,y,z],[rx,ry,rz],()=>{
   r=Math.max(.00001,Math.min(r,w*.48,h*.48,d*.48))
   const a=w/2-r,b=h/2-r,l=d/2-r
   function row(z,f){
    const p=[]
    for(let i=0;i<4;i++)for(let j=0;j<=3;j++){
     const t=Math.PI*.5*(i+j/3)
     p.push(new T.Vector3((i===0||i===3?a:-a)+r*f*Math.cos(t),(i<2?b:-b)+r*f*Math.sin(t),z))
    }
    return p
   }
   loft(c,[row(-l-r,.001),row(-l-.707*r,.707),row(-l,1),row(l,1),row(l+.707*r,.707),row(l+r,.001)],mat)
  })
 }
 make({pose,pipe,oval,body,box,loft})
 const g=new T.BufferGeometry()
 for(const [a,b,size] of [['position',pos,3],['paint',col,3],['kind',surface,1]])g.setAttribute(a,new T.Float32BufferAttribute(b,size))
 g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere()
 return g
}
export function finish(view=false){
 return new T.ShaderMaterial({
  uniforms:{blast:{value:0},phase:{value:0}},
  defines:view?{HAND:1}:{},
  vertexShader:`attribute vec3 paint;attribute float kind;
  varying vec3 P,N,V,C;varying float K;
  void main(){
   vec4 p=modelViewMatrix*vec4(position,1.);
   gl_Position=projectionMatrix*p;
   C=paint;V=-p.xyz;N=normalMatrix*normal;P=position;K=kind;
  }`,
  fragmentShader:`varying vec3 P,N,V,C;varying float K;
  uniform float blast,phase;
  float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
  float noise(vec3 p){
   vec3 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
   vec2 o=vec2(0.,1.);
   return mix(mix(mix(hash(i),hash(i+o.yxx),u.x),mix(hash(i+o.xyx),hash(i+o.yyx),u.x),u.y),
    mix(mix(hash(i+o.xxy),hash(i+o.yxy),u.x),mix(hash(i+o.xyy),hash(i+o.yyy),u.x),u.y),u.z);
  }
  void main(){
   vec3 n=normalize(N),v=normalize(V);
   float metal=1.-step(.4,abs(K-1.)),skin=1.-step(.4,abs(K-2.)),hide=1.-step(.4,abs(K-3.));
   float grit=0.,shade=1.;
   #ifdef HAND
    float grain=noise(P*1.43)-.5;
    float brushed=noise(P*vec3(2.1,3.4,.034))-.5;
    grit=grain*(.048+.036*hide)+metal*brushed*.074;
    n=normalize(n+vec3(grain,brushed,grain*brushed)*(.023+hide*.077+skin*.025));
    shade*=.74+.26*smoothstep(-34.,16.,P.y);
    // Contact darkening below the frame and in the seams around the thumb.
    shade*=1.-.32*hide*exp(-abs(P.y+16.)*.055)*(1.-smoothstep(20.,44.,abs(P.x)));
    shade*=1.-.30*hide*exp(-length((P-vec3(-11.,-40.,98.))*vec3(.039,.081,.056)));
    float hatch=sin(P.z*3.+P.y*2.)*sin(P.y*3.-P.z*1.8);
    grit+=hide*.014*hatch;
    if(skin>.5){
     float patchiness=noise(P*.096)-.5;
     float pores=noise(P*2.25)-.5;
     n=normalize(n+vec3(grain,pores,patchiness)*.034);
     // Short asymmetric flexion creases at the thumb joints. Fade
     // before the palm so the skin never reads as a ridged cylinder.
     vec3 u=P-vec3(-35.,-35.,67.4);
     float across=u.z+.21*u.x+.38*u.y+.033*u.y*u.y+1.3*patchiness;
     float fold=abs(across+1.)-1.14;
     float web=1.-smoothstep(9.,15.,length(u));
     vec3 m=P-vec3(-21.,-33.,90.);
     float joint=m.z+.74*m.x-.24*m.y+.045*m.y*m.y+1.37*patchiness;
     float crease=web*(1.-smoothstep(.02,.94,abs(fold)));
     crease+=.57*(1.-smoothstep(8.,15.,length(m)))*(1.-smoothstep(.14,1.04,abs(joint)))*smoothstep(-8.,2.,-m.y);
     // Short folds across the support thumb and curved creases
     // behind each bent knuckle. Neither wraps around a whole digit.
     vec3 l=P-vec3(-24.9,-24.6,14.7);
     float line=l.z-.27*l.y-.08*l.x+.04*l.y*l.y+patchiness;
     crease+=.68*(1.-smoothstep(8.,13.,length(l)))*(1.-smoothstep(.13,1.05,abs(abs(line)-1.16)));
     float band=clamp(floor((-P.y-47.)/18.),0.,3.);
     float knuckleY=P.y+56.+band*17.7;
     float knuckleZ=P.z-36.-2.89*band*(band-1.)-.059*knuckleY*knuckleY+.82*patchiness;
     crease+=.44*(1.-smoothstep(4.,8.,abs(knuckleY)))*(1.-smoothstep(-46.,-39.,P.x))*
             (1.-smoothstep(.07,1.23,abs(abs(knuckleZ)-1.83)));
     grit=patchiness*.036+grain*.025+pores*.029-.061*crease;
     float flex=P.y+91.+.31*(P.z-142.)-.11*P.x+patchiness*1.8;
     grit-=.026*(1.-smoothstep(.1,1.,abs(abs(flex)-1.65)))*(1.-smoothstep(16.,43.,abs(P.z-134.)));
     shade=1.-.32*exp(-abs(P.y+15.)*.048)*(1.-smoothstep(16.,43.,abs(P.x)));
     shade*=.96+.04*smoothstep(-96.,-23.,P.y);
    }
   #endif
   vec3 r=reflect(-v,n);
   float edge=pow(1.-clamp(dot(n,v),0.,1.),3.);
   float sky=.5+.5*n.y;
   vec3 light=mix(vec3(.33,.33,.42),vec3(.88,.98,1.22),sky);
   light+=vec3(.68,.41,.23)*max(0.,dot(n,normalize(vec3(.89,.38,.35))));
   light+=vec3(.18,.4,.44)*max(0.,dot(n,normalize(vec3(-.86,.4,-.39))));
   vec3 c=C*light;
   c+=vec3(.13,.18,.23)*edge*(.48+.45*hide);
   c+=vec3(.81,.77,.69)*pow(max(0.,r.y),16.)*(.045+.08*hide);
   c+=skin*vec3(.12,.035,.015)*(1.-sky);
   vec3 env=vec3(.48,.68,.98)*pow(max(0.,r.y),4.);
   env+=vec3(.24,.94,1.)*smoothstep(.90,.99,dot(r,normalize(vec3(-.74,.55,-.35))));
   env+=vec3(1.,.54,.23)*smoothstep(.72,.98,r.x)*(.45+.55*smoothstep(.8,.95,sin(r.z*24.+phase)));
   env+=vec3(.67,.85,1.)*(1.-smoothstep(.02,.083,abs(r.y-.28)))*.72;
   c+=(.038+.056*hide+metal*(.18+edge*.47))*env;
   #ifdef HAND
   if(skin>.5){
    float wrap=clamp(.38+.41*n.y+.32*n.x+.16*n.z,.0,1.);
    vec3 flesh=C*mix(vec3(.47,.49,.64),vec3(1.10,1.07,1.05),wrap);
    flesh+=C*vec3(.08,.205,.28)*max(0.,-n.x);
    // Warm knuckles and a cool wet rim from the shopfront.
    float joint=1.-smoothstep(5.,22.,length(P-vec3(-33.,-34.,68.)));
    flesh+=vec3(.024,-.012,-.013)*joint;
    flesh+=vec3(.033,.051,.063)*smoothstep(.3,.94,dot(n,normalize(vec3(-.83,.11,.54))))*sky;
    flesh+=vec3(.097,.038,.024)*edge+vec3(.08,.071,.062)*pow(max(0.,r.y),14.);
    c=flesh+vec3(.86,.97,1.)*.095*edge;
   }
   #endif
   c=(c+grit)*shade;
   if(K>3.5)c=C*1.28;
   #ifdef HAND
   c+=blast*vec3(1.,.49,.14)*(.13+.63*pow(1.-smoothstep(-120.,110.,P.z),2.))*(.47+.53*abs(n.z));
   #else
   c=mix(c,vec3(.26,.34,.5),smoothstep(18.,80.,length(V))*.76);
   #endif
   gl_FragColor=vec4(c,1.);
  }`
 })
}
