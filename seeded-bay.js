// Same input produces a complete, editable square-plot/1 document.
// X points east. Z points seaward. All measurements are in metres.
import {buildPlot} from './recipe.js'
import {railPath} from './plot-layout.js'
const {cos,sin,hypot,PI,max,min,abs}=Math
const exact=n=>+n.toFixed(5)
const mix=(a,b,t)=>a+t*(b-a)
const clamp=(x,a,b)=>max(a,min(x,b))
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)}
const bell=(x,z,u,v,w,d)=>Math.exp(-(((x-u)/w)**2+((z-v)/d)**2))
function stream(key){
 let a=key>>>0
 return ()=>{
  let n=a=a+0x6d2b79f5>>>0
  n=Math.imul(n^n>>>15,n|1)
  n^=n+Math.imul(n^n>>>7,n|61)
  return ((n^n>>>14)>>>0)/4294967296
 }
}
export const bayDefaults=Object.freeze({cols:18,rows:14,seed:308,sea:-2.32,quay:2.12,bend:74,dress:true})
export function bayPlan(options={},preview=false){
 const {cols:W,rows:H,seed,sea,quay,bend,dress}={...bayDefaults,...options}
 if(!Number.isInteger(W)||W<14||W>32||!Number.isInteger(H)||H<12||H>28)throw Error('海湾尺寸支持 14 至 32 列、12 至 28 行')
 if(!Number.isInteger(seed)||seed<1||seed>999)throw Error('种子为 1 至 999 的整数')
 if(!Number.isFinite(sea)||abs(sea)>12||!Number.isFinite(quay)||quay<1.6||quay>3.2)throw Error('海平面为 ±12 m 以内，岸高为 1.60 至 3.20 m')
 if(!Number.isInteger(bend)||bend<0||bend>100||typeof dress!=='boolean')throw Error('请检查海岸弯曲度或布景设置')
 const settings={cols:W,rows:H,seed,sea,quay,bend,dress}
 const shape=stream(seed+1593),a=2*PI*shape(),b=2*PI*shape(),c=2*PI*shape()
 const amp=bend/100
 // Coordinates on cell edges. The west overlook belongs to a separate
 // hard terrace. Its eastern opening meets a path at exactly the same grade.
 const x0=-W+2,x1=x0+6,z0=-H+2,z1=H%2
 const deck=exact(sea+quay),turn=W-5,foot=z1-3
 const cape=mix(.52,.82,shape())*W,bar=mix(-.19,.49,shape())*W
 const island=H*mix(.565,.679,shape()),width=mix(2.48,3.44,shape()),tilt=mix(-.61,.61,shape())
 const coast=x=>amp*(.103*H*sin(5.7*x/W+a)+.66*sin(x*.63+b)+.31*cos(x*1.1-c))
 const bridge=(x,z)=>x>=x0&&x<x1&&z>=z0&&z<z1
 const path=(x,z)=>x>=x1&&x<turn+1&&z>=z0&&z<z0+2||x>=turn-1&&x<turn+1&&z>=z0&&z<foot+1
 const fall=(quay-.48)/(turn-x1+foot-z0-1)
 function top(x,z){
  if(bridge(x,z))return {material:x<x0+2||z<z1-4?'path':'plaza',level:deck,terrace:1,facing:1}
  if(path(x,z)){
   const across=x<turn,corner=x===turn&&z===z0+1
   const d=x-x1+z-z0-1
   return {material:'path',level:exact(deck-d*fall),values:{east:across||corner?exact(-2*fall):0,south:!across?exact(-2*fall):0}}
  }
  // A meandering tidal contour, an exposed headland and a detached islet.
  // Set the offshore bottom independently of map size so distant water
  // does not force artificial cliffs along a large map's perimeter.
  const distance=z-coast(x)
  let h=distance>0?-min(3.26,distance*(.19+.018*distance)):-distance*min(.235,quay/(H-2))
  h+=.113*sin(.79*x+.38*z+a)+.063*cos(.611*x-.949*z+c)
  h+=.81*bell(x,z,-W,-H*.42,3.26,H*.47)+.87*bell(x,z,W-1,-.365*H,3.46,H*.28)
  h-=1.93*bell(x,z,x0+3,z1+1.62,4.631,3.27)
  h+=1.427*bell(x,z,cape,1+amp*sin(b),3.04,.225*H)
  const ridgeX=bar+tilt*(z-island)+.344*sin(c+z)
  const main=bell(x,z,ridgeX,island,width,2.24+amp*.42)
  const spur=bell(x,z,bar+2.256,island+1.092,2.357,1.863)
  const islet=max(main+.159*spur,.79*spur)
  h=mix(h,1.11+.412*cos(a+x*.754+z*.42),min(1,1.24*islet))
  // A graded shelf on either side of the paved switchback.
  const u=clamp(x,x1,turn),v=clamp(z,z0+1,foot)
  const first=hypot(x-u,z-z0-1),second=hypot(x-turn,z-v)
  const station=first<=second?u-x1:turn-x1+v-z0-1
  h=mix(h,quay-station*fall,.88*smooth((5.82-min(first,second))/4.7))
  if(z<z0+1&&x<x1)h=mix(h,quay,.84)
  const stone=islet>.38||x< x0+1||x<x1&&z>=z1||abs(x-cape)<2.16&&z> -3
  const material=h<-.94?'water':stone?'rock':h<-.024?'shoal':h<.463?'sand':h<.664?'soil':'grass'
  const cell={material,level:exact(sea+h),relief:stone?.762:h<0?.462:.936}
  if(['rock','water','shoal','sand'].includes(material))cell.values={
   waves:exact(.71+.301*smooth((z+1)/(H*.52))+.117*cos(.284*x+.187*z+a)),
   clarity:exact(.924+.045*sin(.23*x-.396*z+b)),tone:1}
  return cell
 }
 const patch={schema:'square-plot/1',name:'礁湾 · '+String(seed).padStart(3,'0'),origin:[-W,-H],seed,sea,
  generator:{name:'seeded-bay/1',settings},
  rows:Array.from({length:H},(_,j)=>Array.from({length:W},(_,i)=>top(2*i-W+1,2*j-H+1))),objects:[],
  inspection:{x:x0+3.49,z:z1-1.87,yaw:55,pitch:-13,eye:1.613,deckY:deck}}
 if(preview||!dress)return patch
 const world=buildPlot(patch)
 const bed=(x,z)=>exact(world.height(x,z)-sea)
 const rand=stream(seed+7653),gen=()=>1+Math.floor(999*rand())
 const taken=[],counts=new Map()
 function add(id,x,z,values,yaw=0,offset=0,anchor='ground'){
  const num=(counts.get(id)||0)+1
  counts.set(id,num)
  const item={id,slot:id+'-'+num,x:exact(x),z:exact(z),yaw:exact(yaw),values}
  if(offset)item.offset=offset
  if(anchor!=='ground')item.anchor=anchor
  patch.objects.push(item)
 }
 // One opening at the head of the ramp. Shared corner posts get one slot.
 const rail=railPath([[x1-.27,z0+2.32],[x1-.27,z1-.27],[x0+.27,z1-.27],[x0+.27,z0+.27],[x1-.27,z0+.27]],
  {world,spacing:1.84,height:1.011,sag:.047})
 patch.objects.push(...rail.items)
 add('slat_bench',x0+3.62,z1-3.36,{width:1.876,finish:seed%3,belongings:2})
 add('pelican_sign',x0+.77,z0+1.438,{design:1},PI*.5)
 for(const [x,z] of [[x0+.816,z1-.856],[x1-.763,z1-.846],[x1-.84,z0+3.14]])
  add('quay_light',x,z,{tone:0,finish:2,bars:7,power:1.012})
 // Reject collisions, steep footprints and points above / below a plant's
 // habitat. Use the stitched bed, including per-cell micro relief.
 const space=(x,z,r)=>x-r> -W&&x+r<W&&z-r> -H&&z+r<H&&
  !(x>x0-r&&x<x1+r&&z>z0-r&&z<z1+r)&&
  !(x>x1-r&&x<turn+1+r&&z>z0-r&&z<z0+2+r)&&
  !(x>turn-1-r&&x<turn+1+r&&z>z0-r&&z<foot+1+r)&&
  taken.every(([u,v,d])=>(x-u)**2+(z-v)**2>(d+r)**2)
 const count=W*H/252
 function scatter(goal,r,lo,hi,grade,put,range=[-H,H]){
  let left=Math.max(1,Math.round(goal*count**.73))
  for(let i=0,limit=left*58;i<limit&&left;i++){
   const x=exact(mix(-W+r,W-r,rand())),z=exact(mix(range[0],range[1],rand()))
   if(!space(x,z,r))continue
   const h=bed(x,z)
   if(h<lo||h>hi)continue
   if(grade&&[[1,0],[-1,0],[0,1],[0,-1]].some(([u,v])=>abs(h-bed(x+u*r,z+v*r))>r*grade))continue
   taken.push([x,z,r]);put(x,z,h,rand()*PI*2);left--
  }
 }
 // Fractures follow the islet's structural axis. Set stones partly into the
 // actual bed, with the windward stack several times taller than the scree.
 const tangent=Math.atan2(tilt,1),spine=stream(seed+785)
 for(let i=0;i<42;i++){
  const t=i*2.39996+spine()*.3,span=i===0?0:Math.sqrt(i/41)*3.016
  const z=exact(island+span*sin(t)*.813),x=exact(bar+span*cos(t)+tilt*(z-island))
  const h=bed(x,z),r=i===0?1.021:i<11?.541:.264
  if(!space(x,z,r)||h<-.778)continue
  const yaw=tangent+spine()*.621
  if(h<-.105){
   add('reef_knuckle',x,z,{size:exact(.399+spine()*.396),rise:exact(.286+spine()*.416),seed:gen(),tone:1},yaw,-.044,'water')
  }else if(i<11||h<.217||spine()<.412){
   const size=i===0?1.342:i<11?.803:.489
   const rise=i===0?1.653:i<11?.87:.563
   add('cape_outcrop',x,z,{size,h:exact(rise*(.875+spine()*.347)),tone:1,seed:gen(),fracture:.848},yaw,exact(-rise*.366))
  }else if(i%3===0){
   add('cape_yucca',x,z,{width:.679,seed:gen(),bloom:0},t,-.093)
  }else add('cape_oats',x,z,{height:exact(.363+.205*spine()),seed:gen(),season:1},t,-.055)
  taken.push([x,z,r])
 }
 scatter(8,1.43,.759,4.3,.55,(x,z,h,angle)=>add('cape_pine',x,z,{height:exact(2.97+1.19*rand()),seed:gen(),tiers:9,spread:.921},angle,-.104),[-H,-1])
 scatter(12,.865,.216,1.78,.78,(x,z,h,a)=>add('cape_outcrop',x,z,{size:exact(.694+.59*rand()),h:exact(.416+.715*rand()),seed:gen(),tone:1},a,-.148))
 scatter(4,.93,-1.04,-.265,.664,(x,z,h,a)=>{
  const size=exact(.732+.672*rand()),rise=exact(.394+.79*rand())
  add('reef_knuckle',x,z,{size,rise,seed:gen(),tone:1},a,-.032,'water')
  for(let i=0;i<6;i++){
   const phase=a+rand()*2.2+.7*i,d=1.45+.746*rand()
   const u=exact(x+d*cos(phase)),v=exact(z+d*sin(phase))
   if(!space(u,v,.481)||bed(u,v)>-.094||bed(u,v)<-.891)continue
   add('reef_knuckle',u,v,{size:exact(.428+.253*rand()),rise:exact(.162+.265*rand()),seed:gen(),tone:1},a+.125*rand(),-.037,'water')
   taken.push([u,v,.481])
   if(i>1)break
  }
 })
 scatter(14,.633,.532,3.47,.51,(x,z,h,a)=>add('cape_sage',x,z,{width:exact(.914+.284*rand()),seed:gen(),flush:gen()%3},a,-.052))
 scatter(10,.526,.419,2.54,.52,(x,z,h,a)=>add('cape_yucca',x,z,{width:exact(.794+.215*rand()),seed:gen(),bloom:gen()%2},a,-.038))
 scatter(4,.304,.095,.396,.298,(x,z,h,a)=>add('cape_gull',x,z,{plumage:gen()%2,gaze:gen()%118-58},a))
 scatter(23,.282,.411,2.648,.469,(x,z,h,a)=>add('cape_oats',x,z,{height:exact(.361+.332*rand()),seed:gen(),season:gen()%3},a,-.031))
 scatter(14,.4,.132,.513,.46,(x,z,h,a)=>add('dune_mat',x,z,{width:exact(.54+.23*rand()),seed:gen(),flowers:gen()%5,tint:gen()%3},a))
 scatter(14,.36,-.16,.245,.431,(x,z,h,a)=>add('cape_shingle',x,z,{count:gen()%9+6,seed:gen()},a))
 scatter(32,.202,-1.016,-.23,.572,(x,z,h,a)=>add('sea_ribbon',x,z,{height:exact(min(-h-.031,.112+.247*rand())),seed:gen(),blades:16,tint:gen()%3},a,-.006))
 scatter(27,.098,-.218,.168,.379,(x,z,h,a)=>add('tide_scallop',x,z,{tone:gen()%3,flutes:10+gen()%8,width:exact(.073+.071*rand())},a,-.002))
 // Eelgrass and juvenile fish share the illuminated shelf. Check clearance
 // along each body, including both ends, before accepting a shoal member.
 scatter(2,1.08,-1.19,-.643,.29,(x,z,h,a)=>{
  const tint=gen()%4
  for(let j=0;j<7;j++){
   const angle=2.4*j+.163*rand(),d=.32*Math.sqrt(j)
   const u=exact(x+d*cos(angle)),v=exact(z+d*sin(angle)),depth=-bed(u,v)
   const yaw=a+.207*sin(j),clearance=exact(min(.406,.438*depth))
   if(depth<.485||[-.126,.126].some(k=>bed(u+sin(yaw)*k,v+cos(yaw)*k)>clearance-depth-.088))continue
   add('lagoon_fish',u,v,{seed:gen(),length:exact(.14+.061*rand()),clearance,tint},yaw)
  }
 })
 return patch
}
