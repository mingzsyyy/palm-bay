import * as T from 'three'
import {sculpt,finish} from './model-kit.js'
import {sidearm} from './sidearm.js'

// Each outfit has a different cut, accessories and silhouette.
// All dimensions in centimetres, centre at the belt line, facing +Z.
const black=0x13151c,steel=0x4c575d,gold=0xe7b860,ivory=0xeee1bf,sole=0x25232a
const outfits=[
 [0xb84536,0x2d4753,0x95352f,0x156f73],
 [0x147f7d,0x3c678b,0xdd8639,0x8e414e,0x244d62],
 [0x273944,0x56553c,0x413742,0x2b4b49],
 [0xc5802a,0xc44d37,0x286885,0xd4964d]
]
function complexion(type,variant){return [0xc37b52,0x905034,0xd49366,0xab6744][(variant+type)%4]}
function jacket(type,variant,section){
 const skin=complexion(type,variant)
 const hair=[0x291e1b,0x241c18,0x4b3225,0x533c31,0x211f27][variant]
 const coat=outfits[type][variant],trim=type===2?0x151f27:ivory
 const heavy=type===2,rolled=type===0||type===1
 return ({pipe:t,box:b,oval:s,body,pose})=>{
  const w=[20,17,22,21][type]
  if(section==="shirt"){
  body([0x524637,0x1a2735,0x34373a,0x2c3542][type],[[-17,12,10],[-13,18,13],[-7,20,14],[-1,18,13]],0,16,.77)
  body(coat,[[-3,18,13],[1,w-2,12],[5,w,13],[8,w-1,12],[27,w+1,14],[36,w+2,13.7],[41,w,11],[45,10,8],[46,6,6]],0,24,.78)
  // Open collars, resort shirts, racing singlets, dock vests and rain slickers
  if(type===0){
   b(ivory,0,24,13.15,12,34,2,1)
   for(let k of [-1,1]){
    b(coat,k*6,23,14.1,4,36,2,1,0,0,0,-k*.087)
    b(0xf08057,k*7,39,14,7,14,2,1,0,0,k*.15,-k*.48)
    for(let i=0;i<6;i++){
     const x=k*(8+(i*5)%9),y=4+i*6,z=13.65-Math.pow(x/20,3)*k*3
     for(let j=0;j<5;j++){
      const a=j*1.257+i
      s(i%2?0xf6bc70:0xe39466,x+1.3*Math.cos(a),y+1.4*Math.sin(a),z,1.48,.69,.68,0,0,0,a,8)
     }
     s(0x713221,x,y,z+.37,1,1,.69,0,0,0,0,8)
    }
   }
  }else if(type===1){
   for(const k of [-1,1]){
    b(trim,k*11,38,10,4,14,4,1.8,0,-.27,0,.1*k)
    t(trim,[[k*18,24,7],[k*14,24,11],[k*8,24,13],[0,24,14]],1.92)
   }
   for(let i=0;i<2;i++)b(ivory,0,30-i*3.6,14,9-i*2,1.75,1,.4)
  }else if(heavy){
   body(0x22282a,[[3,21,15],[8,22,16],[28,24,17],[37,21,15],[40,16,12]],3,20,.66)
   for(const k of [-1,1]){
    b(coat,k*13,38,12,8,16,6,2,0,-.4)
    b(coat,k*9,26,16,17,18,4,2)
    for(let j=0;j<3;j++)b(0x31373c,k*9,21+4*j,18.3,15,2.3,2,.6)
    b(0x6a5740,k*13,12,16,9,13,7,1.3)
    b(coat,k*13,15,19,10,6,3,.8)
   }
   b(0xc65b39,0,32,18,14,4,1.3,.42)
  }else{
   s(coat,0,43,-6,19,11,14)
   b(trim,0,21,14,1.5,40,1.45,.6)
   for(const k of [-1,1]){
    t(trim,[[k*20,27,6],[k*16,27,11],[k*11,27,13],[0,27,14]],1.61)
    b(0x263947,k*11,16,12,10,13,4,1.7,0,0,k*.14)
    b(coat,k*11,21,14,12,5,3,1)
   }
  }
  body(0x473527,[[-5,20.5,14.7],[0,19,14.1]],3,20,.8)
  b(gold,0,-2,14.7,6,4.5,1.7,.6,1)
  b(0x523227,0,-2,15.5,4,2.6,.8,.25,1)
  for(const k of [-1,1]){
   b(0x2b2926,k*12,-2,12.3,2.55,6.56,2.37,.52,3,0,k*.44)
   b(gold,k*12,-1,13.7,.93,1,.8,.37,1)
   if(type!==1){
    b(0x30271e,k*19,-5,6,6,10,8,1.62,3)
    b(0x625141,k*19,-2,9,6.3,4,3.1,.84,3)
   }
   if(type===0||type===3){
    const seam=type===0?0x792a20:0x5b482c
    for(const j of [3,7,10])t(seam,[[k*18,j+4,4],[k*16,j+1,8],[k*12,j,11.68],[k*8,j-.6,12.5]],.32)
   }
  }
  t(skin,[[0,39,1],[0,52,2]],6.8,2)
  if(!heavy)t(gold,[[-8,43,8],[-7,40,13],[0,34,15],[7,40,13],[8,43,8]],.48,1)
  }else if(section==="head"){
  // Jaw, ears, brow, cheek plane, lips and a recessed hairline.
  pose([0,0,2],[0,0,0],()=>{
   body(skin,[[47,3,3.9,5.6],[48,5.1,6.6,3],[51,7.6,8.1,1],[55,8,9.2,0],[58,8.45,9.64,-.4],[60,8.25,9,-.4],[62,8.4,9.45],[66,8,9],[69,6,7],[70,3,4]],2,24,.86)
   for(let k of [-1,1]){
    s(skin,8.28*k,56.5,.1,1.47,2.85,1.76,2)
    s(0x77412d,8.94*k,56.8,.59,.81,1.46,1.1,2)
    s(hair,7.7*k,61,0,1.17,4,3.6)
    s(hair,k*3.56,61.1,8.36,2.83,.66,.92,0,0,.24*k,k*.17)
    s(0x3e221c,k*3.49,59.36,8.38,1.99,.665,.61,0,0,.21*k)
    s(0xedd8ba,k*3.49,59.35,8.79,1.46,.414,.398,0,0,.21*k)
    s(black,k*3.4,59.36,9.12,.58,.57,.28)
    if(type===0||heavy||variant===2){
     b(black,k*3.95,59.44,9.54,7.25,4.9,1.33,.62,1,0,.27*k)
     s(0x123039,k*3.9,59.2,9.99,3.15,2.14,.61,1,0,.27*k)
     t(steel,[[k*7,60,9],[k*8.5,60,5],[k*8.75,58.7,0]],.34,1)
     b(0x9bc8bc,k*4,60.54,10.36,4.7,.34,.38,.13,1,0,.27*k)
    }
   }
   s(skin,0,57,9.4,1.38,3.28,1.4,2,-.28)
   s(skin,0,55.34,10.22,1.76,1.22,1.83,2)
   if(type===0||heavy||variant===2)b(steel,0,60,10.2,2,.65,.65,.21,1)
   if(variant===0||variant===3||heavy){
    body(hair,[[46.2,3.7,3.9,5],[47.8,5.78,6.35,3.6],[51,7.68,8.5,1.16],[53,7.93,8,.78],[56,8.3,5,.6]],3,22)
    for(const k of [-1,1])s(hair,k*1.78,53.34,9.55,2.4,.91,.79,0,0,k*.1,-k*.19)
   }
   s(0x733c30,0,52.03,9.69,2.73,.48,.46)
   s(hair,0,65,-2,8.75,6.91,10.48,3)
   if(type===0||type===3||variant===4){
    const cap=type===0?coat:0x343439
    body(cap,[[63,9.37,10.72],[66,9.3,10.52],[70,7.38,8.13],[71.8,2.3,3]],3)
    s(cap,0,63.51,10.07,9.5,.75,7.49,0,.15)
    s(ivory,0,66.66,10.13,2.58,2.42,.72)
    s(coat,0,66.6,10.75,1.5,1.36,.47)
   }else if(heavy){
    body(coat,[[61.8,9.1,10.67],[63,9.7,11.17],[66.5,9.37,11.28],[70.9,7.3,8.57],[72.8,3,4]],3)
    body(black,[[62,9.79,11.49],[64.89,9.79,11.49]],3)
   }else for(let j=0;j<23;j++)s(hair,Math.cos(j*2.4)*7,66+3*Math.sin(1.38*j),Math.sin(j*2.4)*8,2.5,3.66,3.22,3,.23,0,j*.73,12)
  })
  }else{
  // Arms converge onto a common grip, one arm bent further to support it.
  for(let k of [-1,1]){
   const shoulder=[k*(w-1.5),36,1],elbow=[k*(k<0?22:17),20,k<0?23:27],wrist=[k*4,29,46]
   const interp=(a,b,p)=>a.map((v,i)=>v+(b[i]-v)*p)
   t(rolled?skin:coat,[shoulder,interp(shoulder,elbow,.32),interp(shoulder,elbow,.69),elbow],
    [6.85,7.42,6.54,4.86],rolled?2:0,18)
   t(rolled?skin:coat,[elbow,interp(elbow,wrist,.27),interp(elbow,wrist,.72),wrist],[5.21,5.93,4.07,3.58],rolled?2:0,18)
   const sleeve=shoulder.map((x,i)=>x*.44+elbow[i]*.56)
   if(type!==1){
    t(coat,[shoulder,interp(shoulder,elbow,.29),sleeve],[8.14,8.74,7.32],0,18)
    t(type===0?0xf3af7a:trim,[interp(shoulder,elbow,.51),sleeve],[7.96,7.78],0,18)
   }
   s(type===1?skin:coat,...shoulder,8.21,7.7,8.4)
   s(rolled?skin:coat,...elbow,5.44,5.4,5.71)
   if(k===-1)t(black,[[-9,26,39],[-7,27.5,42]],5.45)
   s(heavy?black:skin,k*2.66,30,49,4.33,5.3,6.1,2)
   for(let j=0;j<4;j++)s(heavy?sole:skin,k*1.82,26.75+j*1.98,54,2.51,1.19,1.94,2,0,0,k*.12,12)
   s(heavy?sole:skin,k*4,33,51,1.54,1.6,4,2,-.12,0,0,12)
  }
  b(black,0,32,49,4.4,13,6,1,0,-.19)
  b(bluedGun,0,36,55,4.3,5,21,1,1)
  b(black,0,39,62,1.6,1.44,2,.5)
  t(black,[[0,36.4,65],[0,36.4,66]],1.31)
  }
 }
}
const bluedGun=0x343941
function leg(type,k,variant,lower){
 const shorts=type===1,pants=[0x524637,0x1a2735,0x34373a,0x2c3542][type]
 return ({body,box:b,oval:s,pipe:t})=>{
  if(!lower){
  body(pants,[[-46,8.5,9.3,2],[-44,8.83,9.45,2],[-42,8.24,8.83,2],[-38,8.67,8.94,2],[-30,9.13,9.78,1],[-20,10,11,0],[-9,10.58,12,0],[1,9.28,11,0]],0,16,.83)
  if(type===2||type===3)b(0x232a2e,k*9,-24,0,6,17,15,1.65)
  const line=shorts?0x96b9c4:0x312d2c
  t(line,[[k*8,-6,6],[k*9,-13,6],[k*9.58,-24,2],[k*8.58,-37,2]],shorts?1.36:.42)
  t(line,[[k*7,-9,10.1],[k*5,-13,11.3],[k*2,-15,12.16]],.56)
  if(shorts)body(ivory,[[-45.32,8.96,9.77,2],[-43,8.97,9.82,2]],0,16,.83)
  }else{
  body(shorts?complexion(type,variant):pants,[[-83,5.5,6],[-74,6.3,6.1],[-69,7.4,7.4,-1],[-61,8,8,-1],[-51,7.35,7.7,1],[-43,7.9,8.4,2],[-38,7.45,8,1]],0,16)
  if(type===2)b(black,0,-46,10.36,13,15,6,2)
  s(shorts?complexion(type,variant):pants,0,-43,1.4,7.65,7.91,7.68)
  if(!shorts)body(pants,[[-81,6.88,7,1],[-79,7,7,1],[-76,6.46,6.12],[-74,6.84,6.26]])

 }
}
}
function shoeMesh(type){
 return ({box:b,oval:s})=>{
  const shoe=type===1?ivory:sole
  b(sole,0,-93,4,14,4,27,1.8)
  b(shoe,0,-88.5,4,14.1,8,26,3.9)
  s(shoe,0,-84,0,7,8,9)
  for(let j=0;j<3;j++)b(steel,0,-84-j*.3,8+2*j,10,.94,1.27,.38)
 }
}
export function workshop(){
 const assets=new Map(),mat=finish()
 function part(name,build){
  if(!assets.has(name))assets.set(name,sculpt(build))
  return new T.Mesh(assets.get(name),mat)
 }
 function enemy(type,id=0){
  const root=new T.Group(),variant=id%outfits[type].length
  function joint(key,fn,origin){
   const bone=part(key,fn)
   if(!bone.geometry.userData.joint){
    bone.geometry.scale(.01,.01,.01);bone.geometry.translate(0,-origin,0)
    bone.geometry.userData.joint=true
   }
   bone.position.y=origin
   return bone
  }
  const bone=(section,y)=>joint(section+type+':'+variant,jacket(type,variant,section),y)
  const torso=bone('shirt',0),head=bone('head',.47),arms=bone('arms',.36)
  torso.add(head,arms)
  const knees=[],feet=[]
  const legs=[-1,1].map(k=>{
   const key=type+':'+k+(type===1?variant:'')
   const o=joint('leg'+key,leg(type,k,variant,false),0)
   const calf=joint('shin'+key,leg(type,k,variant,true),-.435)
   const foot=joint('shoe'+type,shoeMesh(type),-.872)
   foot.position.y+=.435
   calf.add(foot);feet.push(foot);o.add(calf);knees.push(calf)
   o.position.set(k*.096,-.07,0)
   return o
  })
  const signal=part('armLight',({oval})=>oval(0xff9947,0,0,0,.032,.032,.032,4))
  signal.position.set(0,.364,.677)
  root.rotation.order='YXZ';root.add(torso,...legs,signal)
  const size=[1,.963,1.063,1.02][type]+variant*.009
  root.scale.setScalar(size)
  return {root,torso,head,arms,legs,knees,feet,signal,size}
 }
 return {enemy,handgun:sidearm,
  tracer:()=>part('tracer',({box})=>box(0xffb937,0,0,0,.012,.012,1,.001,4)),
  dispose(){for(const g of assets.values())g.dispose();mat.dispose()}}
}
