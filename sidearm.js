import {hands,cuffs} from './grip.js'
import * as T from 'three'
import {sculpt,finish} from './model-kit.js'
const carbon=0x151d27,black=0x080e16,blued=0x2b3848,steel=0x536172,nickel=0x94a4ae,
 brass=0xcf9153,amber=0xf78d48,ice=0x5effcc,rubber=0x21272b
function upper({box:b,pipe:t,body,pose}){
 // Satin slide, chamfered shoulders, inset rear plate and dovetails
 b(blued,0,17,0,34,32,196,4,1)
 b(0x384555,0,29,-1,28,12,191,3.4,1)
 b(steel,0,34.35,-3,22,2,186,.83,1)
 b(carbon,0,35,-3,17,1.24,179,.46,1)
 for(let k=-3;k<=3;k++)b(0x35404c,k*2,35.61,-6,.91,.26,158,.1,1)
 for(let k of [-1,1]){
  b(black,k*16.94,6,0,.54,1.4,186,.23,1)
  b(steel,k*16.93,7,0,.46,.45,185,.18,1)
  for(const [a,N] of [[51,9],[-91,5]])for(let i=0;i<N;i++){
   const z=a+i*4.83
   b(black,k*17.03,19,z,1.1,22,3.04,.49,1,-.275)
   b(steel,k*17.58,19,z+.93,.33,21,.63,.15,1,-.275)
   b(0x253042,k*17.55,19,z-.6,.35,21,1.27,.1,1,-.275)
  }
  b(0x18212c,k*17,19,-9,.41,10,73,.18)
  for(let i=0;i<2;i++)b(0xaf8555,k*17.22,13+i*12,-9,.31,.59,75,.12,1)
 }
 // Engraved maker's mark on the left flank. Small individual strokes catch light.
 const font={P:'66356544',B:'65356536',9:'75571117','-':'00070000',S:'74471117',A:'25575555',Y:'55522222',0:'75555557',3:'71171117',1:'26222227'}
 for(const [i,ch] of [...'PB-9  BAY  031'].entries()){
  if(!font[ch])continue
  for(const [j,row] of [...font[ch]].entries())for(let k=0;k<3;k++)if(+row&(4>>k))
   b(i<4?0xf4d39f:0x9dadb6,-17.31,22.5-j*.94,-39+i*4.61+k*.99,.16,.97,1,.04)
 }
 // Recessed medallion and pinstripe along the shoulder
 for(const k of [-1,1]){
  t(black,[[k*16.9,19,37],[k*17.6,19,37]],6.95,1,32)
  t(brass,[[k*17.4,19,37],[k*17.77,19,37]],5.73,1,32)
  t(carbon,[[k*17.7,19,37],[k*17.92,19,37]],4.82,0,32)
  b(brass,k*18,19,37,.31,6,1,.13,1,.31)
  for(let i=-1;i<2;i++)b(brass,k*18.05,20.68,36+i*1.79,.34,1.1,3.65,.12,1,.58*i)
  b(0x827158,k*16.65,31.05,1,.56,.67,177,.23,1)
 }
 // Extractor, exposed polished breech, retaining pins
 b(black,2,35,7,24,3.2,35,1.52)
 b(steel,2,36.6,6,21,2.3,30,1,1)
 b(nickel,2,37.7,6,16,.41,28,.19,1)
 for(const z of [-5,16])b(blued,2,38,z,13,.2,.61,.08)
 b(black,0,18,97.7,25,25,3,1.48)
 b(0x36404a,0,17,99.1,21,22,2.8,1.33,1)
 for(let i=0;i<8;i++)b(carbon,0,10+i*1.88,100.5,18,.96,.68,.3)
 t(black,[[0,21,100],[0,21,101.3]],3.7,1,26)
 t(steel,[[0,21,101],[0,21,102]],2.47,1,20)
 b(black,0,21,102,3.1,.59,.3,.1,0,0,0,-.64)
 b(carbon,0,37,81,31,5,18,1.3,1)
 b(black,0,39,82,28,2.6,14,1,1)
 for(let k of [-1,1]){
  b(carbon,k*10,43,83,10.5,11,13,1.7,1)
  b(steel,k*10,48.3,83,8,.49,10,.22,1)
  t(black,[[k*10,43,89],[k*10,43,90]],3.9,0,24)
  t(nickel,[[k*10,43,89.9],[k*10,43,90.35]],2.7,1,24)
  t(ice,[[k*10,43,90],[k*10,43,90.6]],2.08,4,22)
 }
 b(black,0,40,-86,6.1,10.3,13,1.5,1)
 t(amber,[[0,42,-88],[0,42,-79]],1.91,4)
}
function lower({box:b,pipe:t,body,pose}){
 t(carbon,[[0,20,-104],[0,20,35]],10.1,1,36)
 t(steel,[[0,20,-104],[0,20,-101]],10.4,1,36)
 t(black,[[0,20,-104.4],[0,20,-104]],6.51,0,36)
 b(black,0,.9,0,33,3.5,189,1.34)
 b(0x303332,0,-10,-2,35,20,185,4.1)
 b(rubber,0,-21,-65,30,8,65,2)
 for(let i=0;i<5;i++)b(black,0,-25,-93+i*11,31,4,5,1.3)
 for(let k of [-1,1]){
  for(const [z,y,r] of [[-22,-9,2.9],[21,-9,3.6],[73,-8,2.8]]){
   t(black,[[k*17,y,z],[k*18,y,z]],r+.67,0,22)
   t(steel,[[k*17.7,y,z],[k*18.5,y,z]],r,1,22)
   b(carbon,k*18.6,y,z,.32,.84,1.47*r,.14,0,.95)
  }
  b(carbon,k*17,-7,48,5,10,32,2,1)
  for(let j=0;j<6;j++)b(steel,k*19.51,-7,48+2.7*j,.91,7,1,.4,1,-.3)
  b(carbon,k*17.8,-15,-55,2.4,4,63,1)
 }
 b(carbon,0,-12,88,31,11,41,4,0,-.19)
 t(rubber,[[0,-15,-18],[0,-43,-17],[0,-49,-11],[0,-50,18],[0,-43,32],[0,-24,34]],3.3,0,12,2.38)
 t(black,[[0,-15,17],[0,-27,16],[0,-36,12],[0,-40,6]],3.5,1)
 t(amber,[[0,-26,13],[0,-36,9]],1.6)
 body(carbon,[[-109,19,33,83],[-102,19,33,81],[-65,18,32,68],[-44,17,30,62],[-29,16,30,58],[-15,18,34,58]],3,24,.64)
 b(black,0,-110,83,41,11,70,3,0,-.08)
}
// Soft edged gas, sparks and smoke. The flash is anchored to the barrel,
// while the case follows its own trajectory after leaving the moving slide.
function gas(smoke){
 return new T.ShaderMaterial({transparent:true,depthWrite:false,
  blending:smoke?T.NormalBlending:T.AdditiveBlending,
  uniforms:{age:{value:0},seed:{value:0}},
  vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 p;uniform float age,seed;
   float H(vec2 p){vec3 v=fract(p.xyx*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
   float noise(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);
    return mix(mix(H(i),H(i+vec2(1,0)),a.x),mix(H(i+vec2(0,1)),H(i+1.),a.x),a.y);}
   void main(){
    float r=length(p),a=atan(p.y,p.x);
    vec2 q=p*3.+vec2(seed,-age*2.);
    float f=noise(q)*.52+noise(q*2.4)*.27+noise(q*6.4)*.15+noise(q*15.)*.06;
    ${smoke?`float w=1.-smoothstep(.05,.94,r);
     gl_FragColor=vec4(mix(vec3(.45,.56,.65),vec3(1.,.77,.49),exp(-age*11.)),w*smoothstep(.34,.77,f)*.32*(1.-age));`:
    `float petal=pow(max(0.,sin(a*5.+seed+f*4.)),5.);
     float size=.165+.23*petal+.1*sin(a*3.+seed)+.71*(f-.41);
     float flame=1.-smoothstep(.05,.29,r-size+.17);
     float core=exp(-r*r*32.);
     vec3 c=vec3(1.,.29,.04)*exp(-r*3.5)+vec3(1.,.38,.037)*flame+vec3(1.,.96,.6)*core*1.7;
     c+=vec3(1.,.55,.13)*smoothstep(.949,.995,noise(vec2(a*32.,seed))+.06)*(1.-smoothstep(.32,.87,r));
     gl_FragColor=vec4(c,(1.-age)*(1.-smoothstep(.77,1.,r)));`}
   }`})
}
export function sidearm(){
 const scene=new T.Scene(),lens=new T.PerspectiveCamera(55,1,.008,3)
 const root=new T.Group(),mat=finish(true)
 scene.add(root);root.scale.setScalar(.001)
 const add=fn=>{const mesh=new T.Mesh(sculpt(fn),mat);root.add(mesh);return mesh}
 const slide=add(upper);add(lower);add(cuffs)
 for(const geo of hands())root.add(new T.Mesh(geo,mat))
 const shell=add(({pipe:t})=>{
  t(brass,[[0,-10,0],[0,10,0]],5,1,22);t(black,[[0,10,0],[0,10.1,0]],4,0,20)
  t(0x76502a,[[0,-10,0],[0,-8,0]],5.2,1,20);t(0xfcc574,[[0,-11,0],[0,-10,0]],5.3,1,20)
 })
 const flare=new T.Mesh(new T.PlaneGeometry(318,318),gas(false))
 const smoke=new T.Mesh(new T.PlaneGeometry(200,200),gas(true))
 root.add(flare,smoke)
 let age=2,fresh=false,seed=0,sway=0,nod=0,tracked=false
 const prev=new T.Vector3(),dir=new T.Vector3()
 function fire(){age=0;fresh=true;seed=Math.random()*43}
 function update(aspect,time,dt,bob,paused=false,camera,ads=0){
  if(camera){
   camera.getWorldDirection(dir)
   if(!paused&&tracked&&dir.dot(prev)>.91){
    const decay=Math.exp(-dt*13)
    sway=T.MathUtils.clamp((sway+(dir.x*prev.z-dir.z*prev.x)*.27)*decay,-.033,.033)
    nod=T.MathUtils.clamp((nod+(dir.y-prev.y)*.21)*decay,-.022,.022)
   }else sway=nod=0
   prev.copy(dir);tracked=!paused
  }
  if(!fresh&&!paused)age+=dt
  fresh=false
  if(lens.aspect!==aspect){lens.aspect=aspect;lens.updateProjectionMatrix()}
  const k=age<.5?Math.exp(-age*12):0,shock=k*(.34+1.28*Math.sin(Math.min(1,age/.085)*Math.PI*.87))
  const dip=Math.exp(-age*9)*Math.sin(age*31)
  // The front bead (42,-79) and rear notch (43,90.6) lie on
  // the same camera ray at full extension, independent of aspect.
  const hip=1-ads,angle=Math.atan(1/169.6)
  const lift=(42*Math.cos(angle)+79*Math.sin(angle))*.001
  const recoil=shock*(1-.45*ads)
  root.position.set(hip*(.148*Math.min(aspect/1.25,1)+.007*Math.sin(time*9)*bob+sway*.32)+.004*recoil,
   hip*(-.113-nod*.32+.002*Math.sin(2.4*time)+.007*bob*Math.sin(18*time))-ads*lift+.011*recoil,
   -.538+.063*ads+.038*recoil)
  root.rotation.set(hip*(.097-nod-.09*bob)+ads*angle+.191*recoil+.026*dip,hip*(.253-sway)+.018*recoil,
   hip*(-.052-sway*.76+.035*Math.sin(time*9)*bob)-.078*recoil)
  slide.position.z=34*Math.max(0,1-age/.106)
  mat.uniforms.phase.value=Math.sin(time*1.5)*.9
  mat.uniforms.blast.value=Math.max(0,1-age/.09)
  flare.visible=age<.064
  flare.position.set(0,20,-137)
  smoke.visible=age<.52
  smoke.position.set(-age*130,25+age*223,-136-age*90)
  smoke.scale.setScalar(.44+age*1.77)
  for(const o of [flare,smoke]){
   o.quaternion.copy(root.quaternion).invert()
   o.material.uniforms.age.value=age/(o===flare?.064:.52)
   o.material.uniforms.seed.value=seed
  }
  shell.visible=age<.29
  shell.position.set(16+age*1530,48+age*1090-4900*age*age,23+age*734)
  shell.rotation.set(age*22+.61,age*6,age*33)
 }
 return {scene,lens,update,fire,reset(){age=2;fresh=false;tracked=false},dispose(){
  root.children.forEach(o=>o.geometry.dispose())
  mat.dispose();flare.material.dispose();smoke.material.dispose()
 }}
}
