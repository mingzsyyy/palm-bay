import * as T from 'three'
import {sunPass,solarUniforms,sunlightGLSL,sunSkyGLSL} from './sunlight.js'
import {roofDeck,roofs} from './roof-deck.js'
import {finishFor} from './finishes.js'
import {swimmer} from './shoal.js'
import {createMoorings,cableUV,cablePicking,rigGLSL,waterProbes,probeWave} from './mooring.js'
import {waterLines,foamSpan,tideCut} from './water-edge.js'
import {surface,survey} from './recipe.js'
const V=T.Vector3
const seaMotion=`
// Wave packets from several swells, fanning out in direction and group speed.
// The derivatives are carried to the fragment shader as a smooth guide normal.
vec3 seaWave(vec2 p,float t) {
 vec2 q=p+vec2(.61*sin(.136*p.x+.176*p.y+t*.17)+.376*cos(.223*p.y-t*.113),
               .493*cos(.131*p.x-.164*p.y-t*.112)+.34*sin(.211*p.x+.271*p.y+t*.178));
 vec3 wave=vec3(0.);
 float group=.66+.34*sin(dot(p,vec2(.31,.164))+t*.539)*cos(.12*p.x-.3*p.y-t*.157);
 float group2=.725+.245*sin(dot(p,vec2(-.337,.261))+t*.577);
 float a=dot(q,vec2(.396,.826))+t*1.923+.77*sin(.21*q.y+t*.201);
 float b=dot(q,vec2(-1.129,1.743))+t*2.914+.53*cos(.318*q.x-.418*t);
 float d=dot(q,vec2(2.516,1.212))+t*3.451;
 float f=dot(q,vec2(.161,3.672))+t*4.162;
 float l=dot(q,vec2(-3.593,3.17))+t*4.942+.438*sin(.718*q.y+t*.8);
 float j=dot(q,vec2(4.96,-1.88))-t*5.39;
 float k=dot(q,vec2(1.53,6.93))+t*6.245;
 wave+=.106*group*vec3(sin(a)-.147*cos(2.*a),vec2(.396,.826)*(cos(a)+.294*sin(2.*a)));
 wave+=.061*group2*vec3(sin(b),vec2(-1.129,1.743)*cos(b));
 wave+=.037*(1.2-.483*group)*vec3(sin(d),vec2(2.516,1.212)*cos(d));
 wave+=.025*group*vec3(sin(f),vec2(.161,3.672)*cos(f));
 wave+=.013*group2*vec3(sin(l),vec2(-3.593,3.17)*cos(l));
 wave+=.009*group*vec3(sin(j),vec2(4.96,-1.88)*cos(j));
 wave+=.006*vec3(sin(k),vec2(1.53,6.93)*cos(k));
 return wave;
}
`
// The water and the wet masonry share the exact same wave phases.
const windGLSL=`
${rigGLSL}
attribute float sway;
uniform float windTime;
uniform float seaTime,seaLevel;
uniform vec4 lightGrid;
${seaMotion}
vec3 swell(vec3 p,float gain){
 vec3 w=seaWave(p.xz,seaTime);
 p.y=seaLevel+gain*w.x;
 return p;
}
vec3 breeze(vec3 p){
 vec3 outPosition=p;
 // Every child uses its hull's matrix. The line shader additionally
 // tapers the displacement from the fairlead to a fixed cleat.
 if(sway<-2.){
  outPosition=onBoard(p,uv.x<-.5?-uv.x-1.:1.,sway,1.);
 }else if(sway<-.1)outPosition=swell(p,-sway);
 else if(sway>0.){
  // 3.1..3.4 is reserved for submerged ribbon blades. Keep the anchor
  // immobile. Submerged tips follow wave travel; a beached plant droops.
  if(uv.x>3.09&&uv.x<3.41){
   float u=uv.y,k=uv.x*22.21,t=seaTime;
   float wetWeight=1.-smoothstep(-.029,.059,p.y-seaLevel);
   float swellPhase=p.x*.396+p.z*.826+t*1.923;
   float first=sin(swellPhase+.29*sin(.197*t+p.z)-1.27*u);
   float second=sin(-1.129*p.x+1.743*p.z+t*2.914+.12*k-u*2.48);
   float flutter=.163*cos(k+4.51*t-u*3.76);
   float curl=sway*(.875*first+.413*second+flutter);
   vec3 surge=vec3(curl*.574+.317*sway*second,-.169*abs(curl),curl*1.05);
   return p+mix(vec3(.19*sway,-.511*sway,.093*sway),surge,wetWeight);
  }
  float gust=sin(windTime*1.35+p.x*.59+p.z*.31)+.35*sin(windTime*.87+p.z*.46);
  vec3 shift=vec3(gust,-.12*abs(gust),.38*gust)*sway;
  if(uv.x>1.5){
   float freq=uv.x>3.42?2.5:uv.x;
   float ripple=sin(windTime*(4.1+fract(freq)*1.8)+freq*29.+p.x*.67+p.y);
   shift+=vec3(.36,.85,-.46)*ripple*uv.y*min(.026,sway*.61);
  }
  outPosition=p+shift;
 }
 return outPosition;
}
`
const vert=`
${windGLSL}
attribute vec3 tint;attribute float glow;
#ifdef SHEET
 attribute vec4 pageInk;
 flat varying vec4 page;
#endif
uniform float reflectedStep;
varying vec3 wp,n,c;varying vec2 v;varying float e,finish;
void main(){
 #ifdef SHEET
 page=vec4(pageInk.rgb,pageInk.a*255.);
 #endif
 #ifdef WATER
 vec3 wave=seaWave(position.xz,seaTime);
 wp=position;wp.y=seaLevel-sway*wave.x;
 #ifdef OPEN_SEA
  // Keep the distant waterfront level. Trim only the outer vertices
  // so opaque buildings can still reject hidden sea fragments early.
  vec2 ray=wp.xz-cameraPosition.xz;
  wp.xz+=ray*(min(1.,215./max(.1,length(ray)))-1.);
 #endif
 n=normalize(vec3(sway*wave.y,1.,sway*wave.z));
 #else
 vec3 gridPosition=position;
 if(reflectedStep>0.&&mod(glow,2.)<.5){
  float phase=reflectedStep==64.||reflectedStep==16.?2./3.:1./3.;
  gridPosition=(floor(position*reflectedStep+phase)+(.5-phase))/reflectedStep;
 }
 #ifdef RIGID
 wp=gridPosition;n=normal;
 #else
 wp=breeze(gridPosition);n=sway<-2.?onBoard(normal,uv.x<-.5?-uv.x-1.:1.,sway,0.):normal;
 #endif
 #endif
 c=tint;
 #ifdef PLAIN
 v=vec2(0.);
 #else
 v=uv;
 #endif
 finish=floor(glow*.5);e=glow-2.*finish;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(wp,1.);
 #ifndef WATER
 if(reflectedStep>0.){
  // Restore subcell depth ordering on close coplanar trim. Everything
  // touching an edge still projects to the same pixel in x and y.
  vec4 sub=projectionMatrix*modelViewMatrix*vec4(wp+(position-gridPosition),1.);
  if(sub.w>.001&&gl_Position.w>.001)gl_Position.z=mix(gl_Position.z,sub.z*(gl_Position.w/sub.w),.45);
 }
 #endif
}`
const noise=`
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 x){
 vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fb(vec2 p){return noise(p)*.55+noise(p*2.1)*.26+noise(p*4.3)*.13+noise(p*9.)*.06;}
`
// A cylindrical strip shared by the sky and the sea. Bake once per page.
// Alpha carries the silhouette, so the same districts work in daylight.
let waterfront
function horizonAtlas(){
 if(waterfront)return waterfront
 const canvas=document.createElement('canvas'),W=canvas.width=6144,H=canvas.height=512
 const g=canvas.getContext('2d')
 let seed=291123
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,H-y-h,w,h)}
 function halo(x,y,r,c){
  const glow=g.createRadialGradient(x,H-y,0,x,H-y,r)
  glow.addColorStop(0,c+'b0');glow.addColorStop(.23,c+'38');glow.addColorStop(1,c+'00')
  rect(x-r,y-r,r*2,r*2,glow)
 }
 // Break the coastline into clusters with lower industrial stretches.
 for(let layer=0;layer<3;layer++){
  const pane=layer+3
  for(let x=0;x<W;){
   const w=(4+Math.floor(9*rnd()))*pane,a=x/W*6.2831853
   const rise=.48+.22*Math.cos(4*a-1.9)+.19*Math.sin(7*a)+.13*Math.sin(13*a+2)
   const h=Math.round((34+Math.max(.03,rise)*(100+343*rnd()**2))*(1-layer*.24))
   const tint=rnd(),cold=tint<.46
   const wall=['#354766','#1b304e','#0c1f38'][layer],accent=cold?'#67eaff':'#ffac76'
   const side=Math.round(w*(.17+.24*rnd())),roof=rnd()
   rect(x,0,w,h,wall);rect(x,0,side,h,'#030e284e')
   if(roof>.43){
    rect(x+w*.16,h,w*.68,6,wall)
    if(roof>.74){
     rect(x+w*.25,h+6,w*.5,8,wall)
     rect(x+w*.5,h+14,1,19,wall)
     halo(x+w*.5,h+33,12,'#ff653c');rect(x+w*.5-1,h+32,2,2,'#ffa27b')
    }
    rect(x,h-3,w,1.5,accent+'cb')
    if(roof>.83)rect(x+w-3,h*.35,1.4,h*.65,accent+'ab')
   }
   const lights=cold?['#c8fcff','#76dafa','#fbc792']:['#ffc07b','#ffebba','#9edaff']
   for(let y=h-9;y>0;y-=pane+2){
    if(roof<.31)rect(x,y-1,w,pane-1,'#83d2ff13')
    const occupied=rnd()>.31
    for(let u=2;u<w-2;u+=pane){
     if(!occupied||rnd()>.38)continue
     g.globalAlpha=(.24+.76*rnd())*(.58+.2*layer)
     rect(x+u,y,pane-1.5,2+layer*.33,lights[Math.floor(rnd()*3)])
    }
   }
   g.globalAlpha=1
   x+=w+Math.round(rnd()*18)-5
  }
  const mist=g.createLinearGradient(0,H-290,0,H)
  mist.addColorStop(0,'#627ebe00');mist.addColorStop(.76,'#758ccd44');mist.addColorStop(1,'#8a96bf92')
  g.globalCompositeOperation='source-atop';rect(0,0,W,290,mist);g.globalCompositeOperation='source-over'
 }
 rect(0,0,W,11,'#253852')
 for(let x=1;x<W;x+=5+Math.floor(rnd()*15)){
  const c=rnd()<.76?'#ffae63':'#64deff',y=7+Math.floor(13*rnd())
  halo(x,y,8+22*rnd(),c);rect(x,y,2+rnd()*3,2.6,c);rect(x,y,1.4,2,'#fffade')
 }
 waterfront=new T.CanvasTexture(canvas)
 waterfront.wrapS=T.RepeatWrapping
 return waterfront
}
const twilight=`
uniform sampler2D bayCity;
${solarUniforms}
${sunSkyGLSL}
// The same angular field supplies the sky and its broken reflection.
// Wrap the few skyline cells that cross the azimuth discontinuity.
float bayDensity(vec2 d){
 return .166+.834*smoothstep(-.518,.415,dot(d,vec2(-.815,-.472)));
}
vec3 skyline(vec3 dir,float height,float wetness){
 vec2 h=dir.xz/max(.0001,length(dir.xz));
 float angle=atan(h.y,h.x)*.15915494+.5;
 float horizon=dir.y/max(.4,length(dir.xz))+clamp(height/215.,-.012,.18);
 // A solid tower hides both headlands and the entire cloud layer.
 vec4 town=texture2D(bayCity,vec2(angle*2.,horizon*3.48));
 float opacity=town.a*(1.-smoothstep(.27,.286,horizon));
 vec3 lights=vec3(0.);
 if(opacity>.0){
  lights=town.rgb;
  float mist=(.16+.19*wetness)*exp(-abs(horizon-.045)*11.);
  if(day>.01){
   lights=mix(seaMist*.49,sunFill*.81,clamp(dot(lights,vec3(.5,.79,.38)),0.,1.));
   lights=mix(lights,seaMist,.32+mist);
  }else{
   lights=mix(lights,vec3(.25,.324,.472),mist*.76);
   lights+=max(town.rgb-.52,vec3(0.))*.47;
  }
  if(opacity>.999&&horizon>=.0)return lights;
 }
 float city=bayDensity(h);
 float sunset=pow(max(.0,dot(h,vec2(-.83,-.558))),4.);
 float haze=exp(-abs(horizon)*7.3);
 float clouds=fb(vec2(h.x*4.7+2.4*h.y,19.*dir.y+1.73*h.y)+.77*noise(2.*h));
 vec3 dusk=mix(vec3(.052,.078,.162),vec3(.257,.242,.348)+vec3(.148,.048,.008)*sunset,haze);
 dusk+=vec3(.092,.086,.125)*(clouds-.218)*(.616+.528*haze);
 if(day>.01)dusk=sunDome(dir,wetness);
 if(horizon>.19)return dusk;
 float cove=fb(h*4.85+vec2(-3.14,16.2));
 float gap=smoothstep(.231,.684,cove+.147*city);
 // The open side of the bay occasionally meets a flat horizon. Two
 // differently warped headlands break up the skyline on the inland side.
 float distantMass=smoothstep(.22,.91,fb(h*2.163+vec2(1.06,41.13))+.19*gap+.167*city);
 vec2 escarp=h+vec2(.017,-.011)*noise(23.4*h);
 float erode=fb(escarp*71.28+vec2(-5.1,9.3))-.5;
 float farRidge=(.008+.086*fb(escarp*6.812)+.037*fb(h*19.432)+.014*erode)*(.083+1.27*distantMass);
 float distant=1.-smoothstep(farRidge-.002,farRidge+.0023,horizon);
 vec3 ridgeTint=vec3(.183,.192,.282)+vec3(.108,.058,.017)*sunset;
 if(day>.01){
  float lightBend=.44+.178*noise(vec2(18.4*h.x+23.*h.y+6.8*horizon,2.3*horizon));
  ridgeTint=mix(seaMist,sunFill*.623,lightBend*smoothstep(-.016,.041,horizon));
  ridgeTint=mix(ridgeTint,seaMist,.123+.121*wetness);
 }
 dusk=mix(dusk,ridgeTint,distant*.833);
 float hazeRidge=fb(h*3.91+vec2(-3.07,18.29));
 float ridge=(.009+.042*fb(h*8.13)+.015*fb(h*19.86)+.009*(fb(h*97.62)-.5))*(.12+1.43*gap*smoothstep(.267,.717,hazeRidge));
 float land=1.-smoothstep(ridge-.001,ridge+.0019,horizon);
 vec3 coast=vec3(.123,.14,.207)+vec3(.08,.064,.052)*haze*sunset;
 if(day>.01){
  float spur=fb(vec2(dot(h,vec2(28.,-21.))+14.*horizon,9.*horizon+11.*h.y));
  coast=mix(seaMist*.859,sunFill*vec3(.382,.488,.567),.337+.326*spur);
  coast=mix(coast,seaMist,.182*(1.-smoothstep(.004,.043,horizon)));
 }
 coast*=.754+.37*smoothstep(0.,.029,horizon);
 dusk=mix(dusk,coast,land*.927);
 float shoreglow=exp(-abs(horizon-.017)*22.4);
 if(day<.01)dusk+=vec3(.109,.072,.039)*city*shoreglow*gap+vec3(.036,.042,.046)*shoreglow;
 dusk=mix(dusk,lights,opacity);
 dusk=mix(dusk,day>.01?seaMist*.792:vec3(.115,.166,.239),1.-smoothstep(-.022,.0,horizon));
 return dusk;
}
`
const plantCover=`// Needle sprays carry a transverse coordinate in u=5+offset and along-shoot position in v.
// Open the negative space between individual needles close up, filling it gradually in the distance.
float clusterCover(vec2 v){
 float w=abs(v.x-5.);
 float t=v.y;
 float curl=.288*w+.042*w*w+.037*sin(t*14.+v.x*1.3)*w;
 float row=(t-curl)*14.77+.076*sin(v.x*18.31);
 float across=abs(fract(row)-.5);
 float fade=smoothstep(.216,.714,fwidth(row));
 float mass=mix(-.089,.79,smoothstep(.0,.836,w));
 return smoothstep(mass+.042,mass+.116,1.-across*2.)+fade+1.-smoothstep(.0,.15,w);
}`
const frag=`
varying vec3 wp,n,c;varying float e,finish;
#ifdef PLAIN
 const vec2 v=vec2(0.);
#else
 varying vec2 v;
#endif
#ifdef SHEET
 flat varying vec4 page;
 uniform highp sampler2DArray art;
#else
 uniform sampler2D art;
#endif
uniform sampler2D mirrorTex,seaMirror,heights,shoals,shoreContact;
#ifdef ROOF_DECK
 uniform sampler2D roofMap;
 uniform vec2 roofLevel;
#endif
#ifdef INK
uniform vec3 paper,letter;
#endif
uniform float seaTime,passFloor,passCeiling,leafGain,seaLevel;
uniform vec3 region;
uniform vec2 altitude;
uniform vec4 lightGrid;
uniform sampler2D submerged,subDepth;
uniform mat4 projectionMatrix;
uniform vec2 clipZ;
 uniform bool district,districtLot;
uniform int mode;
uniform vec2 res;
uniform mat4 streetFrame,seaFrame,bedFrame;
uniform bool reuseBed;
uniform bool reuseStreet,reuseSea;
// The previous mirror is an image of a reflected world. Reproject the
// current point of incidence into its own camera, preserving the stationary
// 1:1 mapping, matrix changes and local waves. Rebuild on larger movements.
vec2 reflectedUV(){
 vec2 screen=gl_FragCoord.xy/res;
 #ifdef WATER
  if(!reuseSea)return screen;
  vec4 origin=seaFrame*vec4(wp,1.);
 #else
  if(!reuseStreet)return screen;
  vec4 origin=streetFrame*vec4(wp,1.);
 #endif
 if(origin.w<.00001)return screen;
 vec2 old=origin.xy/origin.w*.5+.5;
 return clamp(old,vec2(.001),vec2(.999));
}
uniform float wet;uniform vec3 studio;
uniform sampler2D lampTable;
uniform float windTime;
uniform sampler2D nearby;
uniform int lightLimit,groundFinish;
uniform bool traveling;
uniform bool localLights;
${noise}
${twilight}
${sunlightGLSL}
${plantCover}
void main(){
 #if !defined(PLAIN) && !defined(SOLID_LEAVES) && !defined(WATER)
 if(v.x>3.42&&clusterCover(v)<.46)discard;
 #endif
 #ifndef UNCLIPPED
 if(wp.y<passFloor||wp.y>passCeiling)discard;
 #endif
 vec3 base=c;
 #ifdef SHEET
 base=mix(base,page.rgb,texture(art,vec3(v,page.a),-.34).r);
 #elif defined(INK)
 base*=mix(paper,letter,texture2D(art,v,-.34).r);
 #elif defined(LETTER)
 base*=texture2D(art,v).rgb;
 #endif
 vec3 N=normalize(n),V=normalize(cameraPosition-wp);
 if(mode==2){
  float key=max(0.,dot(N,normalize(vec3(studio.x<0.?.48:-.48,.83,.73))));
  vec3 rgb=base*sqrt((studio.y+abs(studio.x)*key+e*.53)*exp2(studio.z));
  vec3 shoulder=max(rgb-.8,vec3(0.));
  gl_FragColor=vec4(min(rgb,vec3(.8))+.17*shoulder/(.17+shoulder),distance(base,vec3(.58,.839,.933))<.01?.14:1.);
  return;
 }
 #ifdef GLASS
 {
 // The sky ribbon rolls across curved glazing with its surface normal.
 // Fresnel is faint face-on so shelves and interiors remain readable.
 vec3 mirror=reflect(-V,N);
 float tangent=pow(max(0.,1.-abs(dot(V,N))),3.2);
 float dirt=fb(vec2(wp.x+wp.z,wp.y*.16)*62.)-.448;
 float streak=dot(mirror,normalize(vec3(-.112,.971,.208)))+.128;
 float broad=exp(-17.*streak*streak);
 float edge=exp(-363.*streak*streak);
 float split=exp(-511.*pow(abs(streak-.104),2.));
 float fill=pow(max(0.,dot(mirror,normalize(vec3(-.43,.727,.61)))),8.);
 float source=day*pow(max(0.,dot(mirror,sunRay)),64.);
 vec3 haze=mix(vec3(.162,.29,.38),mix(vec3(.367,.594,.688),seaMist,.44),day);
 vec3 shine=mix(haze,vec3(.85,.946,.97),clamp(.39*broad+.82*edge+.47*split+.34*fill+source,0.,1.));
 gl_FragColor=vec4(shine,.054+.071*dirt+.196*tangent+.049*broad+.059*edge+.034*split+.068*fill+.259*source);
 return;
 }
 #endif
 #ifdef WATER
 vec2 p=wp.xz;
 float t=seaTime;
 float clarity=clamp(v.x,.22,1.);
 float hue=v.y;
 vec2 co=(p-region.xy)*vec2(1.,-1.)/region.z+.5;
 vec2 rimDist=abs(p-lightGrid.xy-lightGrid.zw)-lightGrid.zw;
 float offshore=max(rimDist.x,rimDist.y);
 float beyond=smoothstep(0.,2.7,offshore);
 // The shoal buffer holds surveyed depth AND the colours of real submerged surfaces.
 vec4 bed=textureLod(shoals,co,0.);
 bed=mix(bed,vec4(0.),beyond);
 float ground=bed.r*altitude.y+altitude.x;
 float depth=max(.0,wp.y-ground);
 float sandBar=textureLod(shoals,co,4.52).r*altitude.y+altitude.x;
 float shelf=textureLod(shoals,co,6.06).r*altitude.y+altitude.x;
 float wash=smoothstep(-1.06,.144,sandBar-seaLevel);
 // Cut through every solid at three heights. Interpolate around the
 // actual displaced surface to make contours follow the wave front.
 vec4 slices=texture2D(shoreContact,co);
 float tide=clamp((wp.y-seaLevel)/${tideCut},-1.,1.);
 float proximity=mix(slices.g,tide<0.?slices.r:slices.b,abs(tide));
 float nearWall=max(wash*.784,proximity);
 wash*=1.-beyond;nearWall*=1.-beyond;
 shelf=mix(shelf,seaLevel-4.,beyond);
 float fetch=1.-.32*nearWall;
 // Wind ripples cross the swell, drifting at different speeds. Rotate octaves and
 // perturb the coordinate field in metres so the surface has no per-tile phase.
 vec2 current=p+vec2(.083,.269)*t;
 vec2 warp=vec2(noise(current*.531),noise(current.yx*.347-vec2(.11,.047)*t))-.5;
 vec2 q=p+warp*.543;
 vec2 w=mat2(.791,-.612,.612,.791)*q;
 float rip=fb(q*vec2(1.83,5.02)+vec2(.547,1.45)*t)-.5;
 float wind=fb(w*vec2(4.53,12.31)+vec2(-.422,2.29)*t)-.5;
 float eddy=fb((w+warp*.171)*vec2(10.02,4.867)+vec2(1.29,-.41)*t)-.5;
 vec2 slope=-N.xz/max(.41,N.y);
 slope+=vec2(.237*eddy-.097*rip+.132*wind,.225*rip+.137*wind+.097*eddy)*fetch;
 vec3 sn=normalize(vec3(-slope.x,1.,-slope.y));
 float incidence=clamp(dot(V,sn),.0,1.);
 vec3 R=reflect(-V,sn);
 float fres=.023+.908*pow(1.-incidence,4.65);
 float wave=wp.y-seaLevel;
 // Look into the bottom through the refracted ray. Reject rays that cross a dry bank.
 vec3 through=refract(-V,sn,.752);
 vec2 push=min(1.74,depth)*through.xz/max(.48,-through.y);
 vec2 under=co+(push+depth*vec2(eddy,rip)*.197)*vec2(1.,-1.)/region.z;
 vec4 bottom=textureLod(shoals,under,.3);
 float valid=smoothstep(.01,.154,wp.y-(bottom.r*altitude.y+altitude.x));
 bottom=mix(bed,bottom,valid*(1.-beyond));
 float path=max(.01,wp.y-(bottom.r*altitude.y+altitude.x))/max(.501,-through.y);
 float volume=fb(.17*p+.23*warp+vec2(.025,.036)*t);
 vec3 deep=mix(vec3(.023,.132,.226),vec3(.027,.213,.275),volume);
 deep=mix(deep,vec3(.025,.244,.223),clamp(hue,0.,1.)*.75);
 deep=mix(deep,vec3(.051,.145,.267),clamp(hue-1.,0.,1.));
 // Never refract a dry bank onto the water. The elevation pass recovers
 // the bottom in disocclusions and at the edge of the viewport.
 vec2 screen=gl_FragCoord.xy/res;
 float dCam=max(.2,-(viewMatrix*vec4(wp,1.)).z);
 vec2 drift=(mat3(viewMatrix)*vec3(slope.x,0.,slope.y)).xy;
 vec2 disp=(drift*-.128+vec2(wind,eddy)*.031)*min(depth,1.64)/(.78+.319*dCam);
 // For a pure turn, the old refracted depth and the water point must
 // be compared in the SAME view frame. Out-of-frame rays use the bed atlas.
 vec2 bedScreen=screen;
 float surfaceZ=dCam;
 if(reuseBed){
  vec4 q0=bedFrame*vec4(wp,1.);
  bedScreen=q0.xy/max(.00001,q0.w)*.5+.5;
  surfaceZ=q0.w;
 }
 vec2 seen=bedScreen+clamp(disp,vec2(-.045),vec2(.045));
 float zSample=texture2D(subDepth,seen).x;
 float eyeZ=clipZ.x*clipZ.y/(clipZ.y-zSample*(clipZ.y-clipZ.x));
 float insideView=smoothstep(0.,.031,min(min(seen.x,seen.y),min(1.-seen.x,1.-seen.y)));
 float reliable=smoothstep(.001,.029,eyeZ-surfaceZ)*(1.-smoothstep(clipZ.y*.958,clipZ.y*.999,eyeZ))*insideView;
 vec3 throughView=texture2D(submerged,seen).rgb;
 // The later screen-space pass only sees the top of the water. Recover
 // contact at the actual bottom, in metres, along the same refracted ray.
 vec2 bedPixel=1./vec2(textureSize(subDepth,0));
 float span=max(.000002,2.*eyeZ*bedPixel.y/projectionMatrix[1][1]);
 if(eyeZ<5.2&&reliable>.48){
  // Derivatives at a distorted screen coordinate alternate between whole
  // texels and repeated samples. Estimate a local tangent using a fixed
  // baseline in the undisplaced depth buffer instead.
  vec2 centre=(floor(seen/bedPixel)+.5)*bedPixel;
  vec4 neighbour=vec4(texture2D(subDepth,centre-vec2(3.,0.)*bedPixel).x,
                      texture2D(subDepth,centre-vec2(0.,3.)*bedPixel).x,
                      texture2D(subDepth,centre+vec2(3.,0.)*bedPixel).x,
                      texture2D(subDepth,centre+vec2(0.,3.)*bedPixel).x);
  vec4 rel=(clipZ.x*clipZ.y/(clipZ.y-neighbour*(clipZ.y-clipZ.x))-eyeZ)/(span*3.);
  vec2 gradient=clamp(mix(rel.zw,-rel.xy,lessThan(abs(rel.xy),abs(rel.zw))),vec2(-2.),vec2(2.));
  float contactShade=0.;
  vec2 dir=vec2(.962,.273);
  float reach=clamp(.061/span,6.,34.);
  for(int i=0;i<16;i++){
   float u=(float(i)+.68)/16.;
   float scale=1.27+reach*u*(.47+.53*u);
   float radius=scale*span;
   vec2 tap=round(dir*scale);
   float zi=texture2D(subDepth,centre+tap*bedPixel).x;
   float d=eyeZ-clipZ.x*clipZ.y/(clipZ.y-zi*(clipZ.y-clipZ.x));
   float lift=d+span*dot(gradient,tap);
   float cutoff=.044+2.6*radius;
   float weight=smoothstep(.0,radius*.52,d)*smoothstep(span*1.36+radius*.107,radius*1.144+span*1.624,lift);
   contactShade+=weight*(1.-smoothstep(cutoff*.41,cutoff,d));
   dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
  }
  throughView*=1.-min(.57,contactShade*.086)*(1.-smoothstep(2.2,5.2,eyeZ));
 }
 // Intersect two refracted, channelled wave fields. Their narrow ridges
 // drift across the bed in world metres without a repeating texture.
 vec2 pool=p+push+.248*warp;
 float l1=dot(pool,vec2(7.1,4.55))+.95*t+2.5*noise(pool*2.2-.411*t);
 float l2=dot(pool,vec2(-4.53,10.33))-.68*t+3.3*noise(pool*2.9+.474*t);
 float l3=dot(pool,vec2(11.62,-4.67))+.89*t+2.3*noise(pool*2.13+.28*t);
 float strings=min(abs(sin(l1)+.527*cos(l2)),abs(sin(l3)-.48*cos(l1+l2*.36)));
 float caustic=(1.-smoothstep(.0,.25,strings))*(.177+.417*volume)*(.5+wind)*smoothstep(.035,.38,depth)*(1.-smoothstep(13.,31.,dCam));
 vec3 substrate=bottom.gba*vec3(.665,.895,.978)*(.797+caustic+.113*volume+.075*eddy);
 // Near-normal rays in a shallow rock pool resolve its true bottom.
 // Fade only the diffuse veil. On glancing rays keep the reflected sky.
 float thickness=mix(path,min(path,max(.0,eyeZ-surfaceZ)),reliable*.78);
 float clearBed=(1.-smoothstep(.28,1.21,thickness))*smoothstep(.37,.88,clarity)*smoothstep(.24,.873,incidence);
 float vision=reliable*(1.-smoothstep(.51,2.54,thickness))*mix(.571+.4*clarity,1.,clearBed);
 substrate=mix(substrate,throughView*vec3(.891,1.363,1.484)*(.844+caustic+.086*volume),vision);
 path=mix(path,clamp(eyeZ-surfaceZ,.012,2.7),vision*.51);
 vec3 transmittance=exp(-vec3(2.111,1.055,.856)*path*(1.73-1.388*clarity));
 float oceanSun=.0;
 if(day>.01){
  oceanSun=waterLighting(wp,slope,fres);
  float clear=1.-clamp(wet*.322,.0,.67);
  float lit=clear*oceanSun*day;
  deep=mix(deep,vec3(.024,.32,.43)+volume*vec3(.024,.133,.146),day*.74);
  deep=mix(deep,vec3(.061,.417,.386),hue*.194);
  deep*=.79+.21*oceanSun;
  // The screen buffer is already lit. Only the plan-view fallback needs
  // an incident sky term. Keep the actual beach visible in shallow water.
  vec3 stoneColor=bottom.gba*vec3(.733,.838,.921)*(.695+.152*volume+.477*caustic);
  stoneColor*=.597+.456*sunFill+sunTint*.189*lit;
  vec3 litBed=throughView*vec3(.855,.934,1.021)*(.837+.095*volume+.431*caustic);
  vec3 daytime=mix(stoneColor,litBed,vision);
  substrate=mix(substrate,daytime,.58+.408*oceanSun);
  transmittance=pow(max(transmittance,vec3(.00001)),vec3(.897));
 }
 transmittance=pow(max(transmittance,vec3(.00001)),vec3(1.-.491*clearBed));
 vec3 sea=mix(deep,substrate,transmittance);
 float scatter=1.-.706*clearBed;
 sea+=scatter*vec3(.009,.085,.078)*exp(-.858*path)*smoothstep(.024,.343,depth);
 sea+=scatter*vec3(.014,.036,.045)*smoothstep(-1.44,.04,shelf-seaLevel);
 float faceLight=dot(sn,normalize(vec3(.37,.81,-.779)));
 sea*=.856+.187*faceLight+.438*wave+.16*rip+.125*wind;
 vec3 skyCol=mix(vec3(.088,.196,.302),vec3(.295,.375,.507),pow(1.-abs(R.y),2.));
 skyCol+=vec3(.017,.022,.028)*smoothstep(.05,.23,wind+rip);
 if(day>.01){
  float lowSky=pow(1.-min(1.,abs(R.y)),2.33);
  skyCol=mix(zenith,seaMist,lowSky);
  skyCol*=.814+.186*oceanSun;
 }
 vec2 shift=clamp(slope*vec2(.053,.142),vec2(-.047,-.069),vec2(.047,.069));
 vec2 proj=clamp(reflectedUV()+shift,vec2(.002),vec2(.998));
 vec3 mirrorColor=texture2D(seaMirror,proj,.63+abs(rip)).rgb;
 vec3 gleam=max(mirrorColor-.273,vec3(0.));
 float glancing=smoothstep(.06,.79,1.-incidence);
 // Narrow, broken ribbons from the bright lamps and illuminated signs.
 gleam+=max(texture2D(seaMirror,clamp(proj+vec2(.0023*wind,.058*eddy+.022*wind),vec2(.002),vec2(.998)),1.27).rgb-.37,vec3(.0))*.427;
 sea+=gleam*(.106*scatter+.742*glancing)*(.28+.812*smoothstep(-.29,.28,.776*eddy+.92*rip));
 float glitter=pow(clamp(dot(R,normalize(vec3(-.602,.81,-.44))),0.,1.),159.);
 sea=mix(sea,skyCol,clamp(.087-.066*clearBed+.804*fres,0.,.887));
 sea+=mirrorColor*(.189-.152*clearBed+.314*fres)+vec3(.201,.284,.418)*glitter*(.48+.78*wind);
 if(day>.01){
  float reflected=clamp(dot(R,sunRay),.0,1.);
  float sparkle=pow(reflected,501.)*(.46+.391*wind+.352*rip);
  float curtain=pow(reflected,29.)*fres;
  sea+=sunTint*(.096*pow(reflected,7.)+sparkle+.561*curtain)*oceanSun*(1.-min(.79,wet*.4));
  sea*=1.+.233*(oceanSun-.71)*(1.-fres);
 }
 // Foam only at the forward lip of an actual crest. Its leading edge
 // travels with the surface, the remnant stretches along the wind.
 float froth=0.;
 float heading=dot(-N.xz,vec2(.35,.937));
 float crest=smoothstep(.083,.146,wave+.026*rip+.018*eddy);
 if(nearWall>.013||depth<.716||crest>.005){
  vec2 lee=p+vec2(.044,.177)*t+warp*.316+slope*.137;
  float churn=fb(mat2(.842,-.53,.53,.842)*lee*4.742);
  float bubbles=fb(lee*vec2(13.67,11.17)+.106*t);
  float perforate=smoothstep(.417,.634,bubbles+.055*eddy);
  float strand=depth-.078*(churn-.472)-.034*wind;
  float runUp=smoothstep(-.064,.093,wave+.049*rip-.085*heading);
  float contact=(1.-smoothstep(.012,.113,strand))*(.24+.51*runUp)*(.53+.54*perforate);
  float rim=1.-smoothstep(.002,.033,abs(strand-.024-.067*runUp-.031*churn));
  float pulse=smoothstep(.453,.816,churn+1.41*wave+.235*rip+.066*slope.y);
  float shallow=1.-smoothstep(.096,.433,depth);
  float surge=wash*shallow*pulse*(.168+.62*perforate);
  float retreat=smoothstep(.437,.691,churn+wave)*wash*(1.-smoothstep(.043,.337,depth))*(.09+.38*perforate);
  float cap=0.;
  if(crest>.005){
   vec2 windward=vec2(.937*lee.x-.35*lee.y,.35*lee.x+.937*lee.y);
   float patchiness=noise(windward*vec2(.77,1.155)+vec2(.02,.469)*t);
   float lip=heading+.069*(bubbles-.5)-.083+.171*rip;
   float front=1.-smoothstep(.013,.072,abs(lip));
   float lace=smoothstep(.336,.657,churn+.154*eddy);
   float foam=front*(.53+.43*perforate)+.286*lace*perforate;
   cap=crest*smoothstep(.475,.721,patchiness+.126*wind)*foam;
   cap*=smoothstep(.15,.61,depth)*(1.-.78*proximity)*(1.-smoothstep(24.,75.,dCam));
  }
  // Deep masonry reflects the incoming surge. Break the crest into a
  // dense lip at impact, then send a thinner return arc back to sea.
  float run=0.;
  if(proximity>.011&&offshore<.0&&dCam<65.){
   float dist=(1.-proximity)*${foamSpan};
   float hard=smoothstep(.12,.71,depth);
   float rush=smoothstep(-.068,.124,wave+.047*rip-.079*heading+.078*(churn-.5));
   // A negative phase gradient means the crest has already passed.
   float retreating=smoothstep(-.061,.183,-heading+.048*wind);
   float front=(.054+(.259+.131*hard)*rush)*(.654+.567*churn+.264*rip);
   float broken=smoothstep(.298,.687,churn+.384*rip+.261*wind);
   float waviness=.081*eddy+.047*wind+.037*(bubbles-.5);
   float gap=dist+waviness-front;
   float lace=1.-smoothstep(.004,.032+.072*rush,abs(gap));
   float inner=1.-smoothstep(.011,.083+(.112+.106*hard)*rush,dist+waviness);
   float fringe=1.-smoothstep(-.035,.138,gap);
   float returning=.191+.236*retreating+.078*(churn-.5)+.043*rip;
   float rimBack=1.-smoothstep(.006,.117,abs(dist+waviness-returning));
   float fan=rimBack*retreating*(.195+.79*perforate)*(.47+.53*broken)*hard;
   float force=(.784+.216*slices.a)*smoothstep(.004,.079,depth)*(.28+1.1*rush);
   run=(inner*(.482+.48*perforate)+lace*broken*(.425+.515*perforate)
        +fringe*(.14+.531*perforate)*broken)*force+.748*fan;
   run*=(1.-smoothstep(34.,65.,dCam))*(.646+.487*hard)*smoothstep(.015,.157,proximity);
  }
  float speckle=noise(lee*32.81+vec2(-.15,.28)*t);
  float airy=mix(.662,1.,smoothstep(.405,.636,.55*bubbles+.45*speckle));
  float washFoam=contact*.602+rim*.415*perforate+(surge*.678+retreat*.432)*(1.-.392*clearBed);
  froth=(max(washFoam,run)+.29*min(washFoam,run))*airy+cap;
 }
 vec3 foamColor=mix(vec3(.746,.855,.921),vec3(.946,.987,.99),day*oceanSun);
 sea=mix(sea,foamColor,clamp(froth,0.,.956));
 // Break up patches of reflected bank light with streaks aligned to the
 // surface slope, so even a low, nearly vertical wall has a moving foot.
 vec2 look=normalize(p-cameraPosition.xz+vec2(.0001));
 float azimuth=atan(look.y,look.x)*.15915494+.5;
 vec3 ports=vec3(0.);
 float behind=smoothstep(6.,26.,dCam);
 if(day<.01&&behind>.0){
  float wobble=.0025*dot(slope,vec2(-look.y,look.x))+.0011*wind+.0012*rip;
  float elevation=(cameraPosition.y-seaLevel)/max(1.,length(p-cameraPosition.xz));
  float wave=dot(slope,look)+.21*wind+.15*rip;
  float y=clamp(abs(elevation*.79-.14*wave),.0,.26);
  float chop=sin(dCam*8.1+wind*18.+t*1.8)+sin(dCam*1.7+rip*20.-t);
  vec2 uv=vec2((azimuth+wobble+.00065*chop)*2.,y*3.48);
  vec3 windows=textureLod(bayCity,uv,1.5).rgb;
  vec3 quay=textureLod(bayCity,vec2(uv.x,.024+.013*wind),1.2).rgb;
  ports=max(windows-vec3(.115,.16,.245),vec3(0.))*.74;
  ports+=max(quay-vec3(.19,.217,.32),vec3(0.))*1.62*exp(-y*10.);
  ports*=behind*(.88+.34*chop)*(.31+.76*smoothstep(-.21,.32,wave));
 }
 sea+=ports*(.18+.81*fres);
 // Beyond the survey, blend into the rain haze before the view frustum.
 float haze=smoothstep(56.,183.,dCam)*smoothstep(.0,24.,offshore);
 sea=mix(sea,day>.01?seaMist*.792:vec3(.115,.166,.239)+ports*.43,haze);

 gl_FragColor=vec4(sea,1.);
 #else
 vec2 plane=wp.xz+wp.y*vec2(.351,1.);
 int matId=int(floor(finish+.5));
 bool exposed=matId<2||matId==9||matId==10;
 #ifndef GROUND
 // An emissive surface replaces its diffuse layer completely. Preserve
 // metal edge light and the original distance fog.
 if(e>.1&&matId!=6&&matId!=2&&matId!=10){
  vec3 litSign=base*(district?1.14-day*.19:1.14);
  if(day>.01&&district){
   float haze=smoothstep(13.,84.,length(wp-cameraPosition))*(1.-smoothstep(24.,71.,cameraPosition.y-seaLevel));
   litSign=mix(litSign,seaMist,haze*(.206+.124*clamp(wet*.37,.0,.74)));
  }
  gl_FragColor=vec4(litSign,1.);
  return;
 }
 #endif
 vec2 footprint=fwidth(plane);
 float scale=max(footprint.x,footprint.y);
 // Pitted calcareous stone. Reconstruct the relief in world metres so
 // grains cannot stretch along a slope or restart at a mesh boundary.
 #ifdef GROUND
 vec3 mineral=vec3(1.);
 if(groundFinish==1){
  vec2 bed=vec2(wp.x*.763+wp.z*.657+.088*wp.y,wp.y+.097*wp.x-.07*wp.z);
  vec2 seamMap=vec2(wp.x*.428-wp.z*.942+.181*wp.y,wp.y-.038*wp.x+.117*wp.z);
  float ferric=fb(seamMap*5.744+bed.x*.547);
  float vein=fb(bed*vec2(1.682,6.112)+ferric*.373);
  bed.y+=.047*ferric+.026*vein;
  float gritRock=fb(bed*vec2(19.74,63.37)+1.347*vein);
  float trace=fb(bed*vec2(9.34,97.147)+gritRock*.167);
  // The bedding axis collapses on a flat ledge. Project salt grains on
  // the best horizontal plane there to avoid elongated streaks.
  float salt=mix(fb(seamMap*145.91+.34*gritRock),fb(wp.xz*151.7+vec2(.263*trace,.33*gritRock)),smoothstep(.44,.93,abs(N.y)));
  float broken=abs(fract(3.015*bed.x+.785*wp.y+.455*vein+.106*ferric)-.5);
  float crack=(1.-smoothstep(.003,.027,broken))*smoothstep(.38,.61,gritRock)*(1.-.516*smoothstep(.51,.84,abs(N.y)));
  float pore=smoothstep(.617,.762,salt)*(1.-smoothstep(.39,.625,gritRock));
  float flake=smoothstep(.563,.723,vein)*(.39+.61*gritRock);
  float lip=1.-smoothstep(.005,.045,abs(vein-.557+.036*trace));
  float relief=.0123*vein+.00725*gritRock+.0033*trace+.00166*salt-.00442*crack-.00122*pore-.00131*lip;
  vec3 dX=dFdx(wp),dY=dFdy(wp);
  vec3 r1=cross(dY,N),r2=cross(N,dX);
  float det=dot(dX,r1);
  vec3 grad=(r1*dFdx(relief)+r2*dFdy(relief))*(sign(det)/max(.000000007,abs(det)));
  float micro=1.-smoothstep(.00113,.0086,max(length(dX),length(dY)));
  N=normalize(N-grad*(.608*micro/max(1.,length(grad)*.722)));
  float stain=smoothstep(.5,.76,ferric+.061*trace)*(1.-smoothstep(.364,.677,abs(N.y)));
  float saltLine=1.-smoothstep(.006,.053,abs(wp.y-seaLevel-.143-.191*vein-.061*gritRock));
  float weeds=smoothstep(.045,.213,wp.y-seaLevel)*(1.-smoothstep(.221,.59,wp.y-seaLevel));
  float green=smoothstep(.498,.694,.3*vein+.31*ferric+.39*gritRock)*weeds;
  mineral=vec3(1.+.133*flake-.313*crack-.121*lip+
               (.226*(gritRock-.48)+.165*(trace-.528)+.151*(salt-.46)-.384*pore)*micro);
  mineral*=vec3(1.)+vec3(.137,-.033,-.159)*stain+vec3(-.362,.074,-.193)*green+vec3(.145,.129,.119)*saltLine;
 }
 #endif

 float grit=hash(floor(plane*386.));
 float closeup=1.-smoothstep(.00054,.0036,scale);
 if(closeup>.0)grit=mix(grit,noise(plane*1134.),closeup);
 float grain=.5;
 if(v.x<=1.5&&(matId!=11&&matId!=13&&matId!=14||groundFinish>=3))grain=fb(plane*vec2(24.,73.));
 vec3 sky=vec3(.502,.578,.801)*(.68+.32*N.y+.18*dot(N,normalize(vec3(-.63,.61,.44))));
 vec3 illum=sky*sky;
 if(!district){
   vec3 neutralKey=vec3(.945,.84,.708)*(.18+.72*max(0.,dot(N,normalize(vec3(-.39,.81,.69)))));
   illum+=(neutralKey+.11*vec3(.65,.82,.95)*max(N.x,0.))*(lightLimit>5?.23:.72);
 }
 vec3 spec=vec3(0.);
 #ifdef GROUND
 vec3 wetSpec=vec3(0.);
 // Angular spread across the view is narrower than the spread down
 // the line of sight, matching the streaks of point lights in wet grit.
 vec2 towards=V.xz*inversesqrt(dot(V.xz,V.xz)+.00001);
 vec2 acrossView=vec2(-towards.y,towards.x);
 #endif
 float rim=pow(1.-max(0.,dot(V,N)),3.);
 float damp=exposed?wet*(.2+.8*max(N.y,0.)):.0;
 float exponent=matId==6?69.:matId==2||matId==10?51.:matId==5||matId==4?11.:28.;
 ivec3 cell=clamp(ivec3(floor((wp-vec3(lightGrid.x,-2.,lightGrid.y))/2.)),ivec3(0),ivec3(int(lightGrid.z)-1,6,int(lightGrid.w)-1));
 int cellId=cell.z+cell.y*int(lightGrid.w);
 // Neighbours in one cell are contiguous, with no dependent index
 // lookup. Only moving lights need a second indirection.
 int tile=cell.x*40;
 // Strongest local emitters are ordered by contribution at the cell centre.
 // Keep wet specular highlights intact for the street and the entire near field.
 int lamps=lightLimit;
 if(traveling&&localLights&&groundFinish<3){
  vec3 offset=wp-cameraPosition;
  lamps=dot(offset,offset)>225.?8:14;
 }
 for(int j=0;j<lamps;j++){
  vec4 lamp;vec3 bulb;
  if(localLights){
   lamp=texelFetch(nearby,ivec2(tile+2*j,cellId),0);
   if(lamp.w==0.)break;
   if(lamp.w<0.)lamp=texelFetch(lampTable,ivec2(0,int(-lamp.w)-1),0);
   bulb=texelFetch(nearby,ivec2(tile+2*j+1,cellId),0).rgb;
  }else{
   lamp=texelFetch(lampTable,ivec2(0,j),0);
   bulb=texelFetch(lampTable,ivec2(1,j),0).rgb;
  }
  vec3 d=lamp.xyz-wp;
  float r=lamp.w,ds=dot(d,d);
  if(ds>r*r*5.7)continue;
  float fall=1./(1.+ds*4.3/(r*r));
  vec3 L=d*inversesqrt(ds+.0001);
  vec3 le=bulb*fall*fall;
  #ifdef GROUND
  if(groundFinish>=3&&wet>.001&&d.y>.057){
   vec2 residual=L.xz+V.xz;
   float wide=dot(residual,acrossView);
   float along=dot(residual,towards);
   float spot=wide*wide*23.+along*along*3.2;
   float fade=fall*(1.-smoothstep(2.79,5.7,ds/(r*r)));
   wetSpec+=bulb*fade*(.102*exp(-spot*.392)+.36*exp(-spot*2.3));
  }
  #endif
  le*=1.+.162*(1.-day);
  illum+=le*(.177+max(0.,dot(N,L)));
  spec+=le*pow(max(dot(N,normalize(L+V)),0.),exponent)* .295;
 }
 float direct=0.;
 float overcast=clamp(wet*.37,.0,.74);
 float facing=max(dot(N,sunRay),.0);
 float leafSun=0.;
 if(day>.01&&district){
  float sunlightAt=0.;
  if(facing>.0||v.x>1.5)sunlightAt=sunlight(wp,N);
  float openSky=.52+.48*max(0.,N.y);
  vec3 lamp=max(illum-sky*sky,vec3(0.));
  sky=sunFill*(.711+.297*openSky+.023*dot(N,sunRay));
  sky*=1.-.084*overcast;
  direct=(1.-.68*overcast)*day*sunlightAt;
  leafSun=direct*(.29+.71*abs(dot(N,sunRay)));
  illum=sky*sky+sunTint*facing*direct+lamp*(1.-day*.491);
  float lit=max(.0,dot(N,normalize(V+sunRay)));
  spec=spec*(1.-.265*day)+direct*sunTint*pow(lit,exponent)*(.289+.258*damp)*facing;
 }
 float wash=.5;
 bool masonry=matId<=1||matId==8||matId>15;
 if(masonry||matId==3||matId==9||groundFinish==2)wash=fb(plane*.94);
 float grainFactor=1.;
 if(masonry&&v.x<=1.5){
  float streak=fb(plane*vec2(2.54,4.));
  float stucco=abs(N.y)<.12 ? fb(vec2((wp.x+wp.z)*12.,wp.y*.81)) : wash;
  grainFactor=.978+(wash-.5)*.062+(stucco-.5)*.121+(streak-.5)*.045+(grit-.5)*.056+(grain-.5)*.133;
 }
 // Reserve the coarse aggregate for masonry. Furnishings receive their
 // own grain size, sheen and weave in metres rather than per screen pixel.
 float coat=.3+damp,edge=.17;
 vec2 uvFiber=abs(N.y)>.5?wp.xz:abs(N.z)>.64?wp.xy:wp.zy;
 if(v.x<=1.5){
 if(matId==3||matId==9){
  vec2 q=uvFiber*vec2(.94,6.371);
  float vein=fb(q+vec2(.33,.787)*noise(uvFiber*2.31));
  float thread=.5+.5*sin((uvFiber.y+.0217*vein+.007*wash)*458.);
  float grain2=noise(uvFiber*vec2(6.1,146.)+.95*vein);
  grainFactor=.982+.132*(vein-.468)+.117*(grain2-.5)+.046*(thread-.5)*(1.-smoothstep(.002,.01,scale))+.079*(grit-.5);
  grainFactor-=.082*smoothstep(.7,.823,grain2)*smoothstep(.45,.62,vein);
  coat=.276+.269*damp;edge=.139;
 }else if(matId==4){
  vec2 uvThread=uvFiber*vec2(2304.,1881.);
  float weave=sin(uvThread.x)*sin(uvThread.y);
  grainFactor=.972+.15*(grain-.476)+.129*(grit-.529)+.079*weave*(1.-smoothstep(.00041,.00184,scale));
  coat=.047;edge=.222;
 }else if(matId==5){
  grainFactor=.988+.038*(grain-.511)+.067*(grit-.5);
  coat=.041;edge=.055;
 }else if(matId==6||matId==2||matId==10){
  grainFactor=.988+.042*(grain-.481)+.052*(grit-.5);
  coat=matId==6?.91:matId==2?.672:.772+.227*damp;edge=matId==6?.37:.221;
 }else if(matId==7){
  float leather=fb(uvFiber*vec2(269.,673.));
  grainFactor=.979+.058*(grain-.498)+.169*(leather-.5);
  coat=.297+.223*leather;edge=.221;
 }else if(matId==11){
  grainFactor=.97+.137*(grit-.5);coat=.093;edge=.114;
 }else if(matId==12){
  float feather=fb(vec2((wp.x+wp.z)*87.,(wp.y+.23*wp.z-.16*wp.x)*461.));
  grainFactor=.92+.064*(grain-.5)+.28*(feather-.5)*(1.-smoothstep(.00032,.0035,scale));
  coat=.059;edge=.177;
 }else if(matId==13){
  float rind=fb(uvFiber*473.);
  grainFactor=.968+.167*(rind-.5)+.186*(grit-.5);coat=.176;edge=.119;
 }else if(matId==14){
  vec2 shoal=uvFiber*vec2(268.,208.);
  shoal.x+=.5*mod(floor(shoal.y),2.);
  float curl=length(fract(shoal)-vec2(.5,.77));
  float iridescence=(smoothstep(.372,.49,curl)-smoothstep(.49,.6,curl))*(1.-smoothstep(.00052,.00294,scale));
  grainFactor=.969+.104*iridescence+.082*(grit-.51);
  coat=.84;edge=.275;
 }else if(matId==15){
  vec2 skin=uvFiber*vec2(414.,471.);
  float pit=noise(skin*.88);
  float pore=(.167*smoothstep(.713,.922,pit)-.157*smoothstep(.832,.996,pit))*(1.-smoothstep(.00043,.0028,scale));
  grainFactor=1.021-pore+.078*(grit-.55)+.088*(grain-.56);
  coat=.589-.367*pore;edge=.163;
 }
 }
 vec3 col=base*sqrt(illum)*grainFactor+spec*coat+rim*sky*edge;
 float film=0.;
 if(v.x>1.5){
  // Guide normals define three broad tones. Keep contributions from street lamps.
  vec3 keyLight=day>.01&&district?sunRay:normalize(vec3(-.52,.83,.44));
  float f=dot(N,keyLight);
  vec3 tone=mix(vec3(.58,.73,.87),vec3(.90,1.,.98),smoothstep(-.21,-.04,f));
  tone=mix(tone,vec3(1.26,1.20,1.02),smoothstep(.47,.64,f));
  vec3 lampGlow=sqrt(max(illum-sky*sky,vec3(0.)));
  // Diffuse foliage receives the sky tint and a capped, local lamp contribution.
  vec3 muted=mix(base,vec3(dot(base,vec3(.2126,.7152,.0722))),.127);
  vec3 diffuse=tone*vec3(.508,.509,.552)+min(vec3(.821),lampGlow)*.217;
  if(day>.01&&district){
   float translucent=pow(max(0.,dot(-V,sunRay)),3.4)*leafSun;
   diffuse=tone*(sunFill*.733+.048)+sunTint*(leafSun*.357+.142*translucent);
   diffuse+=min(vec3(.629),lampGlow)*.104;
  }
  if(v.x<3.42)muted*=.892+.195*clamp(v.y,0.,1.);
  if(v.x>3.42)muted*=.856+.314*v.y+.059*sin(112.*v.x+14.*v.y);
  col=leafGain*(muted*diffuse+sky*.019+.019*rim*vec3(.39,.615,.47)+.023*min(spec,vec3(.59)));
 }
 float lum=max(max(col.r,col.g),col.b);
 col/=1.+.88*max(lum-.82,0.);
 if (district && wp.y<1.78){
  float shade=0.;
  vec2 dir=vec2(-.55,-.835);
  int samples=traveling?8:16;
  float spacing=.288/float(samples);
  for(int j=0;j<samples;j++){
   float rad=.004+(float(j)+.5)*spacing;
   vec2 q=(wp.xz-region.xy+rad*dir)*vec2(1.,-1.)/region.z+.5;
   float blocker=textureLod(heights,q,0.).r*altitude.y+altitude.x;
   float delta=blocker-wp.y;
   shade+=smoothstep(.022,.055+rad*.53,delta)*(1.-rad*1.96);
   dir=mat2(-.737,.676,-.676,-.737)*dir;
  }
  col*=1.-shade*(.768/float(samples))*(1.-smoothstep(1.33,1.78,wp.y))*(.54+.46*abs(N.y));
 }
 
 if(district&&matId==1&&v.x<1.5&&N.y>.51&&groundFinish<3){
 float puddle=smoothstep(.36,.68,fb(plane*1.68)+.21*(grain-.5));
 col+=wet*(.27+puddle)*(.16+rim)*vec3(.122,.168,.238)*N.y;
 }
 if(matId==1&&v.x<1.5&&N.y>.0)col+=wet*vec3(.073,.097,.129)*N.y*pow(grit,3.);
 vec3 rv=reflect(-V,N);if(district&&v.x<1.5&&wp.x> -15.&&wp.x<15.&&wp.z>3.25&&wp.z<9.95&&wp.y>.215&&wp.y<1.6){
    float streaks=pow(max(0.,1.-abs(rv.y-.078)),22.);
    col+=vec3(.4,.48,.51)*streaks*(.55+rim);
 }
 if(e>.1)col=base*(district?1.14-day*.19:1.14);
 float chrome=1.-smoothstep(.01,.15,abs(base.r-base.b));
 float catchLight=pow(max(dot(rv,normalize(vec3(-.15,.44,-1.))),0.),35.);
 if(e<.1&&v.x<1.5&&(matId==6||matId==10||matId==2||(matId<2&&groundFinish==0)))col+=chrome*(vec3(.145,.194,.22)*catchLight+vec3(.22,.24,.26)*pow(max(0.,1.-abs(rv.y-.18)),33.))*(.38+rim);
 
 if(matId==6||matId==2||matId==10){
  float line=pow(max(.0,1.-abs(rv.y-.338)),41.);
  float hi=pow(max(.0,1.-abs(rv.y+.246)),23.);
  col+=(vec3(.175,.21,.298)*line+vec3(.232,.144,.076)*hi)*(.37+.636*rim)*(matId==6?1.42:.61);
 }
 #ifdef GROUND
 if(groundFinish==1){
 // Layered sediment, wet tide marks, shell grit and iron staining.
 vec2 uvRock=vec2(dot(wp.xz,vec2(.733,.57)),wp.y+.052*wp.x-.074*wp.z);
 float fault=fb(uvRock*vec2(.93,2.8));
 float seam=fb(vec2(uvRock.x*3.23,uvRock.y*23.+.95*fault));
 float crag=fb(plane*4.24+2.*fault);
 float rough=fb(plane*47.1);
 float mud=1.-smoothstep(.06,.55,wp.y-seaLevel+.132*crag+.086*seam);
 float band=1.-smoothstep(.01,.135,abs(fract(uvRock.y*3.12+fault*.935)-.63));
 float relief=mix(.7,1.18,crag)+.26*(seam-.5)+.24*(rough-.48)-.175*band*(1.-max(N.y,.0));
 col=col*(1.019-.163*mud)*relief*vec3(1.068,1.,.97)*mineral;
 col+=vec3(.087,.077,.06)*smoothstep(.649,.797,seam)*max(0.,1.-N.y);
 col+=vec3(.022,.063,.03)*smoothstep(.55,.813,crag)*max(N.y,0.);
 }else if(groundFinish==2){
 float inclination=1.-clamp(N.y,0.,1.);
 float bedrock=fb(vec2(wp.x*.884+wp.z*.731,wp.y*3.72+wp.z*.236));
 float grassBias=smoothstep(.005,.115,base.g-base.r);
 float stoneBias=smoothstep(.097,.63,inclination);
 float sandBias=(1.-grassBias)*(1.-stoneBias);
 float strata=fb(vec2(wp.x*2.31+wp.z,wp.y*17.9+wp.z*1.37+bedrock*1.96));
 float inclusions=fb(wp.xz*11.18);
 float mottling=1.+(.154+.24*grassBias)*(inclusions-.51)+.167*(bedrock-.511)+.129*(grit-.472);
 float waterline=1.-smoothstep(-.03,.227,wp.y-seaLevel+.041*wash);
 col=col*(1.-.24*waterline)*mottling;
 vec3 dunes=vec3(1.132,1.068,.884)+sandBias*vec3(.145,.038,-.058);
 col*=mix(dunes,vec3(1.04,.986,.992)+sandBias*vec3(.023,.004,.013),day);
 col+=vec3(.057,.069,.071)*.49*exp(-abs(wp.y-seaLevel-.067)*7.32)*inclusions;
 col*=1.+.48*(strata-.527)*stoneBias;
 float tufts=fb(wp.xz*vec2(28.3,49.73)+vec2(inclusions,bedrock)*3.);
 col*=mix(vec3(1.),vec3(.811,1.018,1.194)*(.807+.389*tufts),grassBias);
 col+=vec3(.017,.031,.011)*grassBias;
 }else if(groundFinish>=3&&N.y>.88&&wet>.001){
  // Paved areas share one depression field in metres, across mesh boundaries
  // and painted road markings. A kerb increases the chance of a low pocket.
  bool street=groundFinish==4;
  vec2 p=wp.xz;
  float rainLevel=min(wet,1.);
  float levelness=smoothstep(.995,.99972,N.y);
  float across=min(abs(p.y-3.04),abs(p.y-9.96));
  float side=min(abs(p.x+22.46),abs(p.x+15.04));
  float gutter=max(exp(-1.47*across)*smoothstep(-15.3,-14.5,p.x)*(1.-smoothstep(14.5,15.3,p.x)),
                   exp(-1.47*side)*(1.-smoothstep(-15.5,-14.7,p.x)));
  // A broad hollow sets the extent. Fine aggregate changes roughness and
  // only nudges the shoreline, so isolated flecks never turn into mirrors.
  vec2 warp=vec2(noise(p*.91+19.7),noise(p.yx*1.13-9.3))-.5;
  vec2 basinP=p+.326*warp;
  vec2 east=basinP*vec2(.361,.674)+vec2(3.135,10.042);
  vec2 north=basinP.yx*vec2(.361,.674)+vec2(7.321,17.742);
  float coarse=mix(noise(north),noise(east),districtLot?smoothstep(-16.6,-13.4,p.x):1.);
  float contour=noise(basinP*1.29+vec2(3.,7.));
  float split=fb(p*3.19+warp*.633);
  float gritEdge=noise(p*16.57+warp*2.22);
  float relief=.765*coarse+.192*contour+.043*split;
  float bias=street&&districtLot?.104*gutter:0.;
  float crown=street&&districtLot?(.103*(1.-smoothstep(.19,1.56,abs(p.y-6.638)))):0.;
  float fill=relief+bias-(street?.764:.782)+(wet-1.)*.048-crown;
  // The district has shallow tyre ruts at the crossings and the north
  // kerb. All other pools come solely from the continuous surface.
  if(street&&districtLot&&abs(p.x)<15.2&&p.y>2.95&&p.y<10.04){
   vec2 worn=p+.31*warp;
   vec2 a=(worn-vec2(-10.11,3.89))/vec2(2.18,.568);
   vec2 b=(worn-vec2(-3.049,4.161))/vec2(1.775,.589);
   vec2 d=(worn-vec2(1.526,3.64))/vec2(1.226,.451);
   vec2 e0=(worn-vec2(9.83,9.264))/vec2(1.741,.471);
   float wear=min(min(dot(a,a),dot(b,b)),min(dot(d,d),dot(e0,e0)));
   float pocket=.154*(1.-wear)+.089*(contour-.5)+.062*(split-.5)+.061*(coarse-.5);
   fill=max(fill,pocket+(wet-1.)*.042);
  }
  // Join the small hollows around each low point. The mask is continuous
  // across slabs and road markings, and independent of view and animation.
  #ifdef ROOF_DECK
   // The UVs here are the planar extents of the actual weathering skin.
   // Centre the hollows on the deck, clear of the fascia and mechanical trim.
   vec2 deckPos=v+.043*warp+.012*vec2(split-.5,contour-.5);
   float seed=hash(vec2(floor(wp.y*16.),floor(wp.y*3.7)));
   if(seed>.475)deckPos.x=1.-deckPos.x;
   vec2 pa=(deckPos-vec2(.343+.139*seed,.661))/vec2(.172,.089);
   vec2 pb=(deckPos-vec2(.454+.13*seed,.594))/vec2(.145,.12);
   vec2 pc=(deckPos-vec2(.741,.367-.068*seed))/vec2(.113,.133);
   vec2 pd=(deckPos-vec2(.221,.309+.056*seed))/vec2(.119,.063);
   float bowl=min(min(dot(pa,pa),dot(pb,pb)),min(dot(pc,pc),dot(pd,pd)));
   float edgeDist=min(min(v.x,1.-v.x),min(v.y,1.-v.y));
   fill=max(relief-.841,.161*(1.-bowl)+.121*(contour-.48)+.071*(split-.52));
   fill+=(wet-1.)*.057;
   fill=min(fill,(edgeDist-.083)*3.7);
   levelness*=smoothstep(.989,.9998,N.y);
  #else
   if(districtLot&&!street&&p.x> -11.&&p.x<6.&&p.y>.76&&p.y<3.03){
    vec2 worn=p+.167*warp;
    vec2 pa=(worn-vec2(-7.539,1.789))/vec2(1.051,.323);
    vec2 pb=(worn-vec2(-6.677,1.976))/vec2(.496,.236);
    vec2 pc=(worn-vec2(3.11,2.188))/vec2(.876,.353);
    float lowPoint=min(dot(pa,pa),min(dot(pb,pb),dot(pc,pc)));
    fill=max(fill,.126*(1.-lowPoint)+.083*(contour-.5)+.042*(split-.5)+.031*(wet-1.));
   }
   if(districtLot&&!street&&p.x> -7.&&p.x<3.&&p.y>23.7&&p.y<26.36){
    vec2 worn=p+.215*warp;
    vec2 pa=(worn-vec2(-2.721,24.93))/vec2(1.04,.416);
    vec2 pb=(worn-vec2(-1.899,25.009))/vec2(.735,.338);
    vec2 pc=(worn-vec2(.819,25.329))/vec2(.647,.289);
    float drain=min(dot(pa,pa),min(dot(pb,pb),dot(pc,pc)));
    fill=max(fill,.125*(1.-drain)+.096*(contour-.5)+.065*(split-.5)+.047*(wet-1.));
   }
  #endif
  float depthSignal=fill+.021*(gritEdge-.5);
  float width=clamp(.48*fwidth(depthSignal),.004,.041);
  float bank=levelness*smoothstep(-.16-width,.014,depthSignal);
  float water=levelness*smoothstep(-.027-width,.042+width,depthSignal);
  float deep=levelness*smoothstep(.004,.109+width,depthSignal);
  float rimWet=levelness*(1.-smoothstep(.001,.013+width,abs(depthSignal-.005)));
  float drying=bank*(1.-water);
  // A continuous layer of rain persists above the coarse grain outside
  // puddles. Reflection spread, contrast and absorption vary with depth.
  float moisture=clamp(.454+.114*(wet-1.)+.44*(split-.5)+.29*(contour-.5)+.37*bank,.2,1.);
  float grazing=pow(1.-clamp(dot(V,N),.0,1.),2.78);
  vec2 uv=reflectedUV();
  float longWave=fb(p*vec2(4.33,20.5)+.277*warp)-.49;
  float shortWave=fb(p*vec2(24.3,55.8))-.485;
  float rough=clamp(.99-.57*moisture-.31*water+.14*(grit-.5),.149,.997);
  vec2 wobble=vec2(.031*shortWave+.014*longWave,.074*shortWave+.109*longWave);
  vec3 cloud=mix(vec3(.106,.151,.253),sunFill*.647,day);
  #ifdef ROOF_DECK
   // Trace the reflected ray over the roof height map. The diner vents
   // and the parapet reflect at their own elevation, never at street level.
   vec3 dir=reflect(-V,N);
   dir.xz+=wobble*1.59;
   vec2 axisR=dir.xz*vec2(1.,-1.);
   vec2 originR=(wp.xz-region.xy)*vec2(1.,-1.)/region.z+.5;
   float veiling=fb(dir.xz*5.13+vec2(.172,8.455));
   float silver=smoothstep(.436,.722,veiling);
   vec3 night=mix(vec3(.126,.193,.283),vec3(.285,.389,.526),silver);
   vec3 light=mix(night,mix(zenith,sunFill,.193+.676*silver),day)*(.943+.253*grazing);
   if(water>.005||bank>.269){
    float travel=.061;
    for(int i=0;i<18;i++){
     vec2 lookup=originR+axisR*(travel/region.z);
     vec4 column=textureLod(roofMap,lookup,.18+.82*rough);
     float h=roofLevel.x+column.r*roofLevel.y;
     float hit=h-wp.y-travel*dir.y;
     if(hit>.061){
      vec3 body=column.gba*mix(vec3(.28,.339,.464),sunFill*.711,day);
      light=mix(light,body,smoothstep(.061,.163,hit)*.916);
      break;
     }
     travel=travel*1.147+.066;
    }
   }
  #else
  vec2 spot=uv+wobble*(.274+.84*rough);
  // Stretched specular lobes leave the light's colour on wet aggregate
  // without resolving a second, upside-down storefront on every slab.
  float lod=clamp(1.39+3.41*rough+.48*(grain-.5)+.56*smoothstep(.009,.061,scale)+log2(max(.72,res.y/1350.)),1.48,6.1);
  vec2 smear=vec2(.00071*(grit-.5),.0034+.031*rough*rough);
  vec3 raw=textureLod(mirrorTex,clamp(spot,.001,.999),lod).rgb;
  vec3 haze=(textureLod(mirrorTex,clamp(spot+smear,.001,.999),lod+.39).rgb
            +textureLod(mirrorTex,clamp(spot-smear,.001,.999),lod+.39).rgb)*.5;
  vec3 light=mix(raw,haze,.42+.19*rough);
  float fade=smoothstep(0.,.044,min(min(spot.x,spot.y),min(1.-spot.x,1.-spot.y)));
  light=mix(cloud*.58,max(light,cloud*(.489+.399*grazing)),fade);
  #endif
  float gritMask=clamp(1.+(.347*(grain-.5)+.33*(grit-.5)+.18*longWave+.145*(gritEdge-.5))*(1.-.59*water),.64,1.34);
  float dark=mix(street?.756:.769,street?.613:.621,water)-.093*moisture;
  vec3 substrate=col*(dark+.057*(split-.5));
  float fresnel=(street?.206:.168)+.178*moisture+.212*grazing+.094*water;
  float glints=clamp((.51*grain+.32*grit+.17*gritEdge-.49)*2.8,-.71,1.);
  float flecks=mix(1.+glints*.86,1.+glints*.23,water);
  vec3 wetLight=wetSpec*flecks*(.41+.52*moisture+.33*grazing)*(1.-day*.5);
  vec3 reflected=light*fresnel+spec*(.137+.168*moisture)+wetLight;
  vec3 sheen=cloud*(.087+.183*grazing+.159*moisture)*flecks;
  // A thin dark capillary band sits just outside the pool. A broken
  // specular lip and darker, quieter core separate it from the wet film.
  vec3 raincoat=substrate+(reflected+sheen)*gritMask*(1.-day*.235);
  float undulation=clamp(.773+.316*longWave+.24*(split-.5),.35,1.);
  float luminance=dot(light,vec3(.213,.715,.072));
  vec3 skyWash=mix(vec3(.116,.177,.279),vec3(.198,.292,.366),day);
  vec3 poolTint=skyWash*(.737+.31*undulation+.204*grazing);
  float strength=clamp(.22+.405*deep+.231*water,0.,1.)*water;
  vec3 pool=poolTint+light*(.147+.229*grazing+.258*smoothstep(.164,.711,luminance));
  float paint=smoothstep(.312,.539,max(base.r,max(base.g,base.b)));
  pool+=(street?.227+.243*paint:.236)*col+.381*wetLight+.104*spec;
  #ifdef ROOF_DECK
   // Compress bright highlights on exposed roofing, particularly at low angles.
   light*=min(1.,(.51+.235*day)/max(.01,max(light.r,max(light.g,light.b))));
   wetLight=wetLight/(1.+wetLight*2.6);
   pool=light*(.658+.126*grazing)+col*.177+.027*cloud+.145*wetLight;
   raincoat=col*(.741+.074*split)+.095*light+.132*wetLight;
  #endif
  raincoat=mix(raincoat,pool,strength);
  raincoat*=1.-.232*drying;
  raincoat+=rimWet*(.013+.065*smoothstep(.409,.67,split)+.019*gritEdge)
          *mix(vec3(.642,.797,1.),vec3(.921,.978,1.),day);
  col=mix(col,raincoat,rainLevel);
  // The post pass reuses this wetness mask for moving rain rings.
  film=rainLevel*(.136+.156*moisture+.105*bank+.568*water);
 }
 #endif
 if(day>.01&&district){
  float l=length(wp-cameraPosition);
  float haze=smoothstep(13.,84.,l)*(1.-smoothstep(24.,71.,cameraPosition.y-seaLevel));
  col=mix(col,seaMist,haze*(.206+.124*overcast));
 }
 gl_FragColor=vec4(col,1.-film);
 #endif
}`
const vpost='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}'
const fpost=`
varying vec2 v;
uniform bool cinematic;
uniform sampler2D source,depthMap,bloom,selection,shoreContact;
uniform vec3 region;
${seaMotion}
uniform bool highlighted,gridOverlay,showWalk;
uniform float legibility;
uniform bool motionAO;
uniform sampler2D walkMask;
uniform vec4 lightGrid;
uniform sampler2D parcelColor,parcelDepth;
uniform vec2 parcelAt;
uniform sampler2D brushMap;
uniform bool hasInk;
uniform vec3 brushTint;
uniform float px;
vec2 maskAt(vec2 uv){return texture2D(selection,uv).rg;}
uniform vec2 res;
uniform bool axon;
uniform float nearZ,farZ,amount,time,projectionSpan,seaLevel,immersion;
uniform vec3 eye;
uniform bool scene;
uniform mat4 inv;
float hash(vec2 p);
vec2 dropRing(vec2 pos,float pixel,float clock,float intensity){
 vec2 id=floor(pos);
 float seed=hash(id+vec2(93.,13.));
 float cycles=clock*(1.06+.57*seed)+seed*9.;
 float epoch=floor(cycles),age=fract(cycles);
 vec2 rnd=id+vec2(epoch*19.1,3.13*epoch);
 vec2 delta=fract(pos)-.242-.516*vec2(hash(rnd),hash(rnd+26.22));
 float d=length(delta);
 float driver=step(1.-.474*intensity,hash(rnd+16.97));
 float envelope=driver*(1.-smoothstep(.14,.95,age));
 float edge=d-.224*sqrt(age);
 float aa=clamp(.62*pixel,.002,.031);
 float ripple=1.-smoothstep(.001,.008+aa,abs(edge));
 float trough=1.-smoothstep(.0,.009+aa,abs(edge+.017));
 float secondary=1.-smoothstep(.0,.006+aa,abs(edge+.043));
 float centre=(1.-smoothstep(.0,.061,d))*(1.-smoothstep(.0,.16,age));
 float strength=(.448+.348*abs(delta.y)/(d+.012))*envelope/(1.+28.*aa);
 return vec2((ripple+.37*secondary+1.18*centre)*strength,(ripple-trough+.41*secondary)*strength);
}
${noise}
${twilight}
float depth(vec2 uv){float z=textureLod(depthMap,uv,0.).x;return axon?mix(nearZ,farZ,z):nearZ*farZ/(farZ-z*(farZ-nearZ));}
void main(){
 vec2 uv=v;
 vec4 surface=texture2D(source,uv);
 vec3 col=surface.rgb;
 float z=depth(uv);
 // A pixel's footprint in metres. The gradient avoids shading a single plane
 // against itself in close-up or when the camera grazes a sloping pavement.
 float metre=max(.000001,(axon?1.:z)*projectionSpan/res.y);
 vec2 slope=vec2(dFdx(z),dFdy(z))/metre;
 vec2 grad=clamp(slope,vec2(-2.6),vec2(2.6));
 vec2 realGrad=clamp(slope,vec2(-28.),vec2(28.));
 float normalZ=inversesqrt(1.+dot(realGrad,realGrad));
 float macro=1.-smoothstep(.00063,.0029,metre);
 vec2 coord=(uv-.5)*vec2(res.x/res.y,1.);
 float m=dot(coord,coord);
 vec3 bg=mix(vec3(.016,.027,.072),vec3(.158,.164,.325),exp(-m*3.9));
 if(scene&&day>.01)bg=mix(vec3(.043,.088,.132),mix(zenith,seaMist,.434)*.711,exp(-m*2.94));
 if(z>farZ*.98){
  col=bg;
  if(scene&&!axon&&!gridOverlay&&(cinematic||eye.y<seaLevel+13.)){
   vec4 farPt=inv*vec4(uv*2.-1.,1.,1.);
   vec3 dir=normalize(farPt.xyz/farPt.w-eye);
   vec3 dusk=skyline(dir,eye.y-seaLevel,amount);
   float horizon=cinematic?1.:1.-smoothstep(12.12,13.,eye.y-seaLevel);
   col=mix(bg,dusk,horizon*(1.-smoothstep(.47,.82,day>.01?-dir.y:abs(dir.y))));
  }
 }
 else{
  float ao=0.;
  vec2 dir=vec2(.844,.537);
  float span=clamp(.338/metre,7.5,18.5);
  // Span the same AO radius while turning, with a shorter golden-angle
  // spiral. The first stationary frame restores the full contact detail.
  float taps=motionAO?10.:18.;
  ${Array.from({length:18},(_,i)=>`  ${i===10?'if(!motionAO){':''}{
   float u=(float(${i})+.59)/taps;
   float s=1.03+span*(.33+.67*u)*u;
   float radius=metre*s;
   vec2 delta=dir*s;
   float d=z-depth(uv+delta/res);
   // In macro views a pixel can be a fraction of a millimetre.
   // Compare the normalised directions to the local tangent plane.
   // A steep surface seen edge-on should not occlude itself simply
   // because its depth decreases by several pixels per sample.
   float bias=metre*.59+radius*.064;
   float offplane=d+dot(grad,dir)*radius;
   float edge=smoothstep(bias,bias+radius*.97,offplane);
   float occ=smoothstep(.0,radius*.64,d)*edge;
   float cutoff=mix(.044,1.27,smoothstep(.0,.104,radius));
   float coarse=occ*(1.-smoothstep(cutoff*.14,cutoff+.04,d));
   if(macro<=0.){ao+=coarse;}else{
   float dz=d/radius;
   float elevation=(dz+dot(realGrad,dir))*normalZ*inversesqrt(1.+dz*dz);
   float fine=smoothstep(.068+(.36/s),.841,elevation)*smoothstep(.0,.644,dz);
   fine*=1.-smoothstep(.0028+radius*1.19,.024+radius*6.,d);
   ao+=mix(coarse,fine,macro);
   }
   dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
  }
`).join('')}
  }
  col*=max(.44,1.-ao*(1.305/taps));
 }
 col+=(textureLod(bloom,uv,1.).rgb*.28+textureLod(bloom,uv,2.5).rgb*.39+textureLod(bloom,uv,4.).rgb*.43+textureLod(bloom,uv,5.).rgb*.3)*(scene?1.-day*.648:1.)*(1.-.23*legibility);
 if(scene){
  vec4 hit=inv*vec4(uv*2.-1.,texture2D(depthMap,uv).x*2.-1.,1.);
  vec3 pos=hit.xyz/hit.w;
  if(immersion>.001){
   // Beer-Lambert absorption along the actual sightline. A very small
   // shallow-water subject keeps its colour, a distant bed tends to teal.
   vec3 dir=normalize(pos-eye);
   float distanceWet=clamp(length(pos-eye),.0,25.);
   float depth=clamp(seaLevel-eye.y,.0,6.);
   float open=smoothstep(-.51,.87,dir.y);
   float gate=smoothstep(.591,.807,dir.y+.036*sin(11.*dir.z+time*1.31));
   vec2 aim=dir.xz/max(.087,dir.y+.113)+eye.xz*.362;
   vec2 ripple=vec2(noise(aim*2.43-.214*time),noise(aim.yx*3.62+.191*time));
   float shaft=fb(aim*vec2(3.71,.977)+.39*ripple+.08*time);
   vec3 ambient=mix(vec3(.025,.089,.147),vec3(.022,.231,.299),open);
   vec3 waterSky=mix(vec3(.016,.235,.271),vec3(.062,.493,.544),open);
   waterSky+=mix(vec3(.021,.153,.159),.423*seaMist,gate)*(.316+.665*shaft);
   vec3 brine=mix(ambient,waterSky,day)*exp(-.103*depth);
   vec3 shade=exp(-vec3(.946,.573,.478)*distanceWet-.182*depth);
   vec2 point=pos.xz+pos.y*vec2(.51,-.31);
   vec2 ca=point*vec2(13.39,8.247)+3.7*vec2(noise(point*3.91+.221*time),noise(point.yx*2.133-.201*time));
   float beam=abs(sin(ca.x+1.063*time)+.638*cos(ca.y-.871*time));
   float light=(1.-smoothstep(.0,.237,beam))*(.027+.289*day)*(.239+.88*shaft);
   float veil=1.-smoothstep(.75,3.4,distanceWet);
   vec3 clear=col*vec3(.932,1.021,1.084)*(.997+light*veil);
   vec3 lit=mix(brine,clear,shade);
   if(dir.y>.0){
    float boundary=1.-smoothstep(.046,.196,seaLevel-pos.y);
    lit=mix(lit,mix(brine,vec3(.226,.839,.871),.127*day*shaft),boundary);
   }
   lit+=vec3(.025,.098,.097)*(shaft-.41)*(.57+.321*day)*(.67+.49*open);
   col=mix(col,lit,immersion);
  }
  // Only the above-water portions of real wall/rock faces receive spray.
  // Sample the same swell as the water vertices. A high front briefly
  // climbs the wall, leaving a thin wet band while the water falls away.
  vec3 face=cross(dFdx(pos),dFdy(pos));
  float vertical=1.-smoothstep(.46,.85,abs(face.y)/max(length(face),1.e-10));
  float hWall=pos.y-seaLevel;
  if(immersion<.001&&vertical>.01&&hWall>-.19&&hWall<.7&&z<45.){
   vec2 contactUV=(pos.xz-region.xy)*vec2(1.,-1.)/region.z+.5;
   vec3 shore=textureLod(shoreContact,contactUV,0.).rgb;
   float wall=max(shore.g,max(shore.r,shore.b));
   if(wall>.657){
    vec3 sea=seaWave(pos.xz,time);
    float h=hWall-sea.x;
    vec2 shoreP=pos.xz;
    float beating=smoothstep(-.017,.134,sea.x-.042*dot(sea.yz,vec2(.35,.937)));
    float jets=noise(shoreP*4.05+vec2(.23,-.36)*time);
    float fleck=noise(shoreP*vec2(19.2,17.3)+vec2(h*6.7,13.3*h-2.87*time));
    float mist=noise(shoreP*41.1+vec2(31.*h-4.7*time,17.9*h+2.13*time));
    float reach=.025+beating*(.063+.259*jets+.106*fleck);
    float streak=1.-smoothstep(.22*reach,.025+reach,h);
    float beads=smoothstep(.602,.773,.373*fleck+.627*mist)*(1.-smoothstep(.62*reach,reach+.116,h));
    float burst=beating*(streak*(.24+.441*fleck+.327*mist)+.574*beads);
    float cover=vertical*smoothstep(.657,.965,wall)*(1.-smoothstep(19.,45.,z))*smoothstep(-.051,.006,h);
    col*=1.-cover*(1.-smoothstep(.097,.42,hWall))*.149;
    col=mix(col,mix(vec3(.706,.843,.914),vec3(.943,.977,1.),day),min(.89,cover*burst));
   }
  }
  if(amount>.001&&surface.a<.965&&z<farZ*.98&&immersion<.001&&pos.y>seaLevel+.06){
   float film=1.-surface.a;
   float density=min(1.65,amount);
   float pxSize=metre*2.31;
   vec2 wavelets=dropRing(pos.xz*2.31,pxSize,time,density);
   if(film>.325){
    wavelets+=dropRing(mat2(.84,.543,-.543,.84)*pos.xz*1.86+3.5,pxSize,.741*time,density*.91);
    vec2 drift=vec2(noise(pos.xz*vec2(16.,27.)+vec2(.4,-1.96)*time),noise(pos.zx*vec2(21.,6.)+.895*time))-.5;
    vec2 bend=(drift*vec2(1.44,4.82)+wavelets.y*vec2(2.,12.))*px/res;
    vec4 neighbour=texture2D(source,uv+bend);
    float same=1.-smoothstep(.12,.36,abs(neighbour.a-surface.a));
    col+=(neighbour.rgb-surface.rgb)*(.665*same*film);
   }
   col+=vec3(.316,.389,.475)*wavelets.x*(.136+1.327*film*film)*(1.-smoothstep(.029,.081,metre));
  }
 }
 col*=1.-.145*min(m,1.);
 col+=(hash(gl_FragCoord.xy)-.5)*mix(.013,.004,legibility);
 // A gentle toe lift avoids clipping neon or flattening the night sky.
 if(z<farZ*.98)col+=(vec3(.142,.14,.13)+(scene?vec3(.052,.048,.043)*(1.-day*.76):vec3(0.)))*sqrt(max(col,vec3(0.)))*max(vec3(0.),1.-col);
 // A second depth layer is only drawn in the map. It lets the operator see
 // terrain below a roof, keeping all buildings and props as spatial landmarks.
 if(gridOverlay){
  float pd=texture2D(parcelDepth,uv).x;
  vec4 ph=inv*vec4(uv*2.-1.,pd*2.-1.,1.);
  vec3 P=ph.xyz/ph.w;
  vec2 c=(P.xz-lightGrid.xy)*.5;
  vec2 pix=max(fwidth(c),vec2(.0001));
  vec2 line=abs(fract(c-.5)-.5)/pix;
  float ink=1.-smoothstep(.063,.98,min(line.x,line.y));
  vec3 across=cross(dFdx(P),dFdy(P));
  if(pd<.999999&&abs(across.y)>.19*length(across)){
   vec2 local=abs(P.xz-parcelAt);
   float d=max(local.x,local.y);
   float zone=1.-smoothstep(.98,3.49,d);
   float inside=1.-smoothstep(.998,1.009,d);
   vec3 floorCol=texture2D(parcelColor,uv).rgb;
   col=mix(col,1.096*floorCol+vec3(.013,.024,.031),.274+.495*zone);
   col=mix(col,vec3(.175,.901,.77),.109*inside);
   if(hasInk&&all(greaterThanEqual(c,vec2(0.)))&&all(lessThan(c,lightGrid.zw))){
    ivec2 here=ivec2(floor(c));
    float marked=texelFetch(brushMap,here,0).r;
    if(marked>.01){
     vec2 f=fract(c);
     ivec2 signStep=ivec2(sign(f-.5));
     vec2 other=c+vec2(signStep);
     vec2 distanceToSide=min(f,1.-f)/pix;
     float adjacentX=other.x>=0.&&other.x<lightGrid.z?texelFetch(brushMap,here+ivec2(signStep.x,0),0).r:0.;
     float adjacentZ=other.y>=0.&&other.y<lightGrid.w?texelFetch(brushMap,here+ivec2(0,signStep.y),0).r:0.;
     vec2 cut=vec2(1.)-step(vec2(.07),vec2(adjacentX,adjacentZ));
     vec2 edge=cut*(1.-smoothstep(.42,1.91,distanceToSide));
     if(marked<.7){
      float stripe=smoothstep(.48,.54,fract((gl_FragCoord.x+gl_FragCoord.y)*.116));
      col=mix(col,vec3(.98,.758,.599),.10+stripe*.29);
     }else col=mix(col,brushTint,.415);
     col=mix(col,mix(brushTint,vec3(1.),.37),max(edge.x,edge.y));
    }
   }
   col=mix(col,mix(vec3(.61,.89,.9),vec3(.32,.987,.783),inside),ink*(.373+.397*inside));
  }
 }
 if(showWalk&&scene){
  float q=gridOverlay?texture2D(parcelDepth,uv).r:texture2D(depthMap,uv).r;
  vec4 hp=inv*vec4(uv*2.-1.,q*2.-1.,1.);
  vec3 P=hp.xyz/hp.w;
  vec2 tc=(P.xz-lightGrid.xy)*.5/lightGrid.zw;
  float k=texture2D(walkMask,tc).r;
  vec3 surfN=cross(dFdx(P),dFdy(P));
  if(q<.999999&&k>.002&&P.y<1.15&&P.y>-.86&&abs(surfN.y)>.23*length(surfN)&&min(tc.x,tc.y)>0.&&max(tc.x,tc.y)<1.){
   float edge=smoothstep(.46,.95,k);
   col=mix(col,mix(vec3(.076,.765,.662),vec3(.47,1.,.865),edge),.875*k);
  }
 }
 // Red stores the silhouette. Green distinguishes visible surfaces from occluded ones.
 if(highlighted){
  vec2 me=maskAt(uv),outer=me,inner=me;
  float halo=0.;
  for(int i=0;i<8;i++){
   float angle=float(i)*.785398163;
   vec2 d=vec2(cos(angle),sin(angle))*px/res;
   vec2 s=maskAt(uv+d*1.14);
   outer=max(outer,s);inner=min(inner,s);
   halo+=maskAt(uv+d*4.).r*.125;
  }
  vec3 mint=vec3(.32,1.,.813);
  float visible=me.g;
  float dash=step(.44,fract((gl_FragCoord.x+gl_FragCoord.y)/(10.*px)));
  // Keep every unselected fragment at its original contrast and colour.
  col*=1.+.053*visible;
  col=mix(col,mint,.079*visible+.119*(me.r-visible));
  col+=mint*(1.-me.r)*halo*.18;
  float edge=outer.r-inner.r;
  col=mix(col,mix(mint,vec3(.83,1.,.942),.29),edge*mix(.13+dash*.48,.83,outer.g));
 }
 gl_FragColor=vec4(col,1.);
}`
const vout=`varying vec2 v;uniform sampler2D source;
void main(){
 vec3 c=texture2D(source,v).rgb;
 gl_FragColor=vec4(max(vec3(0.),c-.55)*smoothstep(.6,.94,max(max(c.x,c.y),c.z)),1.);
}`
// Nested world-space cells. Each original triangle is sorted ONCE into
// a prefix index shared by five resolutions (7.8 mm through 125 mm).
// Coincident edges must collapse together even across material seams.
// At each coarser level floor(cell/2) matches the alternating 1/3, 2/3
// phase in the vertex shader. UVs, attributes and the original index
// are never touched by the secondary geometry.
function motionProxy(geo,linked,scratch={}){
 const ib=geo.index.array
 if(!linked&&ib.length<1200)return
 const p=geo.attributes.position.array,e=geo.attributes.glow.array
 // Reuse temporary classification buffers over the district build.
 // Only the final index order and its five draw counts leave this call.
 if(!scratch.cells||scratch.cells.length<p.length)scratch.cells=new Int32Array(Math.max(196608,p.length))
 if(!scratch.level||scratch.level.length<ib.length/3)scratch.level=new Uint8Array(Math.max(65536,ib.length/3))
 const {cells,level}=scratch
 for(let i=0;i<p.length;i++)cells[i]=Math.floor(Math.fround(p[i]*128+1/3))
 const starts=new Int32Array(6),sizes=new Int32Array(5)
 const highest=(a,b)=>(cells[a]^cells[b])|(cells[a+1]^cells[b+1])|(cells[a+2]^cells[b+2])
 for(let j=0,t=0;j<ib.length;j+=3,t++){
  const i=ib[j],a=i*3,b=ib[j+1]*3,c=ib[j+2]*3
  // The first shared grid cell of any pair makes the triangle empty.
  const n=(e[i]&1)?5:Math.min(5,32-Math.max(Math.clz32(highest(a,b)),Math.clz32(highest(b,c)),Math.clz32(highest(a,c))))
  level[t]=n;starts[n]+=3
 }
 let total=0
 for(let n=5;n>0;n--){
  const count=starts[n];starts[n]=total
  sizes[n-1]=(total+=count)
 }
 if(!linked&&sizes[4]>ib.length*.83)return
 const ordered=new ib.constructor(total)
 for(let j=0,t=0;j<ib.length;j+=3,t++){
  const n=level[t]
  if(!n)continue
  const out=starts[n];starts[n]+=3
  ordered[out]=ib[j];ordered[out+1]=ib[j+1];ordered[out+2]=ib[j+2]
 }
 const secondary=new T.BufferGeometry()
 for(const [k,a] of Object.entries(geo.attributes))secondary.setAttribute(k,a)
 secondary.setIndex(new T.BufferAttribute(ordered,1))
 if(!geo.boundingSphere)geo.computeBoundingSphere()
 if(!geo.boundingBox)geo.computeBoundingBox()
 secondary.boundingSphere=geo.boundingSphere
 secondary.boundingBox=geo.boundingBox
 secondary.userData.sizes=sizes
 geo.addEventListener('dispose',()=>secondary.dispose())
 return secondary
}
// Each page is a regular 512² mask array. Separate layers have their own
// mip levels and cannot bleed into another sign at a grazing angle. The
// vertex carries paper and ink so an edit never changes adjoining colours.
// Keep only the recipe after a successful upload. On context restoration
// Three reads image.data again and receives the same full resolution masks.
function recycleMasks(texture,names,side){
 texture.onUpdate=()=>{
  let restored
  Object.defineProperty(texture.image,'data',{configurable:true,enumerable:true,get(){
   if(!restored){
    restored=new Uint8Array(side*side*names.length)
    for(let i=0;i<names.length;i++)restored.set(surface(names[i],true).data,i*side*side)
   }
   return restored
  }})
 }
}
function printPage(parts){
 const inks=new Map(),edge=512
 for(const {part} of parts)inks.set(part.texture,null)
 const pixels=new Uint8Array(inks.size*edge*edge)
 let slot=0
 for(const id of inks.keys()){
  const {size,data,ink,paper}=surface(id,true)
  if(size!==edge||data.length!==edge*edge||!ink||!paper)throw Error('标签格式不匹配 '+id)
  pixels.set(data,slot*edge*edge)
  inks.set(id,{slot,ink:ink.map(n=>Math.round(n*255)),paper:paper.map(n=>Math.round(n*255))})
  slot++
 }
 const art=new T.DataArrayTexture(pixels,edge,edge,slot)
 recycleMasks(art,[...inks.keys()],edge)
 art.format=T.RedFormat
 art.generateMipmaps=true;art.minFilter=T.LinearMipmapLinearFilter;art.magFilter=T.LinearFilter;art.anisotropy=8;art.needsUpdate=true
 return {inks,art}
}
// Permanent per-label hash buckets keep the other pages intact when the
// first menu on a street is edited. Each batch owns and frees just one page.
function printGroup(books,prefix,name){
 let h=2166136261
 for(let i=0;i<name.length;i++)h=Math.imul(h^name.charCodeAt(i),16777619)
 const key=prefix+'book'+(h>>>28)
 if(!books.has(key))books.set(key,new Map())
 const slots=books.get(key)
 if(!slots.has(name))slots.set(name,slots.size)
 return key+':'+(slots.get(name)>>6)
}
// Extract genuinely solid upright quads from the uploaded mesh. Only
// accept two triangles with opposite corners on their common diagonal.
// In particular, never infer a solid wall from a building's outer bounds.
function wallPlanes(g){
 const p=g.attributes.position.array,t=g.index.array,out=[]
 for(let i=0;i+5<t.length;i+=3){
  const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3
  const y0=Math.min(p[a+1],p[b+1],p[c+1]),y1=Math.max(p[a+1],p[b+1],p[c+1])
  if(y1-y0<1.12)continue
  const axis=p[a]===p[b]&&p[b]===p[c]?0:p[a+2]===p[b+2]&&p[b+2]===p[c+2]?2:-1
  if(axis<0)continue
  const u=2-axis,h=p[a+axis],l=Math.min(p[a+u],p[b+u],p[c+u]),r=Math.max(p[a+u],p[b+u],p[c+u])
  if(r-l<1.1)continue
  let first=0,last=0
  for(let k=0;k<6;k++){
   const j=3*t[i+k],f=p[j+u],y=p[j+1]
   if(p[j+axis]!==h||(f!==l&&f!==r)||(y!==y0&&y!==y1))break
   const bit=1<<((f===r?1:0)+(y===y1?2:0))
   if(k<3)first|=bit;else last|=bit
  }
  const both=first&last
  if((first|last)!==15||both!==6&&both!==9)continue
  const sign=(p[b+u]-p[a+u])*(p[c+1]-p[a+1])-(p[c+u]-p[a+u])*(p[b+1]-p[a+1])
  const d=t[i+3]*3,e=t[i+4]*3,f=t[i+5]*3
  if(sign*((p[e+u]-p[d+u])*(p[f+1]-p[d+1])-(p[f+u]-p[d+u])*(p[e+1]-p[d+1]))<=0)continue
  out.push({axis,h,l:l+.06,r:r-.06,y0:y0+.06,y1:y1-.06,front:(axis===0?-sign:sign)>0?1:-1})
  i+=3
 }
 return out
}
function uploadParts(parts,count,inks){
 const geo=new T.BufferGeometry()
 const slots=parts.reduce((s,{part})=>s+(part.vertices??part.count),0)
 const pageInk=inks?new Uint8Array(4*slots):null
 const sway=new Float32Array(slots),pos=new Float32Array(3*slots),normal=new Int16Array(3*slots)
 const tint=new Uint8Array(3*slots),glow=new Uint8Array(slots),uv=new Float32Array(2*slots)
 const indices=slots<65535?new Uint16Array(count):new Uint32Array(count)
 let cursor=0,ii=0
 for(let {g,part,cs,sn,x,y,z,tag,staticWater,finish,line,deck} of parts){
  const coords=line?cableUV(g):g.uv
  const ink=inks?.get(part.texture)
  const rgb=parseInt(part.color.slice(1),16),r=rgb>>>16,h=(rgb>>>8)&255,b=rgb&255
  const start=part.vertexStart??0,raw=part.vertices==null
  // ForgeAX imports may not carry a vertex range. The web recipe always does.
  const end=raw?part.count:start+part.vertices,offset=cursor-start
  for(let f=start;f<end;f++){
   const k=raw?g.indices[f+part.start]:f
   const j=k*3,d=cursor*3
   pos[d]=x+cs*g.pos[j]+sn*g.pos[j+2];pos[d+1]=y+g.pos[j+1];pos[d+2]=z+cs*g.pos[j+2]-sn*g.pos[j]
   normal[d]=32767*(cs*g.normal[j]+sn*g.normal[j+2]);normal[d+1]=32767*g.normal[j+1];normal[d+2]=32767*(cs*g.normal[j+2]-sn*g.normal[j])
   uv[cursor*2]=coords[2*k];uv[cursor*2+1]=coords[2*k+1]
   if(deck){
    uv[cursor*2]=(g.pos[j]-deck.x0)/(deck.x1-deck.x0)
    uv[cursor*2+1]=(g.pos[j+2]-deck.z0)/(deck.z1-deck.z0)
   }
   if(tag)sway[cursor]=tag
   else if(g.sway&&!staticWater)sway[cursor]=g.sway[k]
   if(!staticWater&&!sway[cursor]&&g.uv[2*k]>1.5)sway[cursor]=(g.uv[2*k]>3.09&&g.uv[2*k]<3.41?.026:.016)*g.uv[2*k+1]**1.48
   if(ink){
    tint.set(ink.paper,d);pageInk.set(ink.ink,cursor*4);pageInk[cursor*4+3]=ink.slot
   }else if(g.vertexColor&&(part.surface==='stone'||part.role==='tint')){
    tint[d]=g.vertexColor[j];tint[d+1]=g.vertexColor[j+1];tint[d+2]=g.vertexColor[j+2]
   }else {tint[d]=r;tint[d+1]=h;tint[d+2]=b}
   glow[cursor]=(+part.lit||0)+2*(finish??0)
   if(raw)indices[ii++]=cursor
   cursor++
  }
  if(!raw)for(let i=part.start;i<part.start+part.count;i++)indices[ii++]=offset+g.indices[i]
 }
 for(const [key,buffer,width,normalized] of [['position',pos,3],['normal',normal,3,true],['tint',tint,3,true],['uv',uv,2],['glow',glow,1],['sway',sway,1]])geo.setAttribute(key,new T.BufferAttribute(buffer,width,!!normalized))
 // Only the foliage discriminator consumes UV on unprinted, non-deck
 // surfaces. Never drop the coordinates on moving lines or survey water.
 if(parts[0]?.part.surface!=='water'&&!sway.some(v=>v!==0))geo.deleteAttribute('sway')
 if(pageInk)geo.setAttribute('pageInk',new T.BufferAttribute(pageInk,4,true))
 geo.setIndex(new T.BufferAttribute(indices,1))
 return geo
}
// Partition index streams in recipe order. Bounds cover the actual
// triangles, even when a material spans several non-adjacent buildings.
// The coarse stream uses the same bounds expansion as its parent.
function segments(g,pad){
 const count=g.index.count
 if(count<7200)return
 const p=g.attributes.position.array,t=g.index.array,blocks=[]
 for(let start=0;start<count;start+=1536){
  const end=Math.min(start+1536,count)
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
  for(let j=start;j<end;j++){
   const k=3*t[j],x=p[k],y=p[k+1],z=p[k+2]
   x0=Math.min(x0,x);y0=Math.min(y0,y);z0=Math.min(z0,z)
   x1=Math.max(x1,x);y1=Math.max(y1,y);z1=Math.max(z1,z)
  }
  blocks.push(new T.Box3(new V(x0-pad,y0-pad,z0-pad),new V(x1+pad,y1+pad,z1+pad)))
 }
 g.userData.blocks=blocks
}
// Source parts remain immutable in the district. The GPU has its own copy
// after upload. Rebuild a CPU page only for a pick or context restore,
// retaining a short working set for consecutive edits in the same area.
function releaseUploadedPage(mesh,parts,count,linked){
 const g=mesh.geometry,proxy=mesh.userData.coarse
 if(g.index.count<3600||mesh.userData.fish||mesh.userData.cable)return
 if(!g.boundingSphere)g.computeBoundingSphere()
 const lit=parts.some(q=>q.part.lit)
 const streams={...g.attributes,index:g.index}
 if(lit){delete streams.glow;delete streams.tint}
 if(proxy)streams.lod=proxy.index
 const page={source:null,lod:null}
 function recover(key){
  if(!page.source){
   page.source=uploadParts(parts,count,null)
   setTimeout(()=>{page.source=page.lod=null},2300)
  }
  if(key==='lod'){
   page.lod??=motionProxy(page.source,linked)
   return page.lod.index.array
  }
  return (key==='index'?page.source.index:page.source.attributes[key]).array
 }
 for(const [key,a] of Object.entries(streams)){
  a.onUpload(function(){
   // Each uploadParts stream owns an independent staging buffer. Finish
   // the renderer's size bookkeeping before returning its storage. On
   // re-upload the getter owns any recovered working set, so leave it alone.
   const src=Object.getOwnPropertyDescriptor(this,'array')?.value
   if(!src)return
   Object.defineProperty(this,'array',{configurable:true,enumerable:true,get:()=>recover(key)})
   const buffer=src.buffer
   if(buffer.transfer&&buffer.byteLength===src.byteLength)queueMicrotask(()=>buffer.transfer(0))
  })
 }
}
// Restrict the refraction pass to triangles that can reach water.
function bedSlice(m,sea){
 const g=m.geometry,index=g.index.array,attr=g.attributes
 if(index.length<600||m.userData.fish||m.userData.cable)return
 const mount=m.userData.mount!=null,p=attr.position.array
 if(g.userData.bedSea===sea)return
 g.userData.bedSea=sea
 const margin=mount ? .98 : attr.sway ? .68 : .4
 if(g.boundingBox.max.y<sea+margin)return
 const h=sea+margin
 const ids=[]
 for(let i=0;i<index.length;i+=3){
  const a=index[i],b=index[i+1],c=index[i+2]
  if(p[3*a+1]<h||p[3*b+1]<h||p[3*c+1]<h)ids.push(a,b,c)
 }
 if(ids.length>index.length*.75)return
 const slice=new T.BufferGeometry()
 for(const [key,a] of Object.entries(attr))slice.setAttribute(key,a)
 slice.setIndex(new T.BufferAttribute(new index.constructor(ids),1))
 slice.boundingBox=g.boundingBox;slice.boundingSphere=g.boundingSphere
 g.userData.bed=slice
 g.addEventListener('dispose',()=>slice.dispose())
 if(mount){
  const cut=g.boundingBox.clone()
  cut.min.y=h
  g.userData.omitted=cut
 }
}
// Page large opaque batches at material boundaries. 16-bit indices can
// then address every vertex without quantising any positions or normals.
// Preserve the parent motion thresholds so a cut never opens an LOD seam.
function pageMeshes(source){
 const pages=new Map()
 for(const [name,b] of source){
  if((b.key!=='base'&&b.key!=='stone')||b.leafKey||b.fish||b.mount!=null||b.parts.length<2){
   pages.set(name,b)
   continue
  }
  let offset=0,used=0,index=0
  const linked={bounds:new T.Box3(),sizes:new Float64Array(5),count:b.count}
  function push(end){
   const parts=b.parts.slice(offset,end),spans=[]
   for(const row of b.spans){
    const right=Math.min(row[0],offsetCount+usedCount)
    if(right>offsetCount)spans.push([right-offsetCount,row[1]])
    if(right>=offsetCount+usedCount)break
   }
   pages.set(name+'#'+index++,{...b,parts,spans,count:usedCount,linked})
   offsetCount+=usedCount;usedCount=used=0;offset=end
  }
  let offsetCount=0,usedCount=0
  for(let i=0;i<b.parts.length;i++){
   const p=b.parts[i].part,n=p.vertices??p.count
   if(used&&used+n>65534)push(i)
   used+=n;usedCount+=p.count
  }
  if(index)push(b.parts.length)
  else pages.set(name,b)
 }
 return pages
}
function unchanged(a,b){
 if(!a||a.length!==b.length)return false
 for(let i=0;i<a.length;i++){
  const p=a[i],q=b[i]
  if(p.part!==q.part||p.g!==q.g||p.finish!==q.finish||p.tag!==q.tag||p.x!==q.x||p.y!==q.y||p.z!==q.z||p.sn!==q.sn||p.cs!==q.cs)return false
 }
 return true
}
// Distant ocean belongs to the sky, not the editable lot or its export.
// Stitch the first ring to the live boundary values, including inserted cuts,
// then expand the spacing with distance. This surface never participates in
// selection, the survey, the GLB, reflection passes or the overhead view.
// Integral mask of the actual wet tiles. A sea reflection can only
// contribute if the reflected rays cross a wet tile or the open ocean.
// Build once per district load, including after edits to the shore.
function waterCrossing(nodes,x0,z0,w,h){
 const stride=w+1,sum=new Uint32Array(stride*(h+1))
 for(const n of nodes)if(n.id.startsWith('tile_')&&n.model.parts.some(p=>p.surface==='water')){
  const x=Math.floor((n.x-x0)*.5),z=Math.floor((n.z-z0)*.5)
  if(x>=0&&x<w&&z>=0&&z<h)sum[(z+1)*stride+x+1]=1
 }
 for(let z=1;z<=h;z++)for(let x=1;x<=w;x++){
  const i=z*stride+x
  sum[i]+=sum[i-1]+sum[i-stride]-sum[i-stride-1]
 }
 return (b,eye,level)=>{
  const y=eye.y-level
  if(y<.55)return true
  const near=y/(y+Math.max(0,b.max.y-level))
  const far=y/(y+Math.max(0,b.min.y-level))
  const l=b.min.x-eye.x,r=b.max.x-eye.x,a=b.min.z-eye.z,d=b.max.z-eye.z
  // Leave space for wave normals, mip filtering and shifted highlights.
  const pad=1.4+.20*far*Math.max(Math.abs(l),Math.abs(r),Math.abs(a),Math.abs(d))
  const x1=Math.floor((eye.x-x0+l*(l<0?far:near)-pad)*.5)
  const x2=Math.ceil((eye.x-x0+r*(r>0?far:near)+pad)*.5)
  const z1=Math.floor((eye.z-z0+a*(a<0?far:near)-pad)*.5)
  const z2=Math.ceil((eye.z-z0+d*(d>0?far:near)+pad)*.5)
  if(x1<0||x2>w||z1<0||z2>h)return true
  return sum[z2*stride+x2]-sum[z1*stride+x2]-sum[z2*stride+x1]+sum[z1*stride+x1]>0
 }
}
function openWater(water,nodes,x0,z0,w,h,sea){
 const rim=new Map(),x1=x0+w,z1=z0+h,perimeter=2*(w+h),e=.00005
 const index=d=>Math.round((d>=perimeter-e?0:d)*1e5)
 for(let j=0;j<perimeter*4;j++)rim.set(index(j*.25),[-1,.81,0])
 for(const n of nodes){
  if(!n.id.startsWith('tile_')||Math.min(n.x-x0,x1-n.x,n.z-z0,z1-n.z)>1.001)continue
  const g=n.model
  for(const part of g.parts)if(part.surface==='water'){
   for(let k=part.vertexStart;k<part.vertexStart+part.vertices;k++){
    const x=n.x+g.pos[3*k],z=n.z+g.pos[3*k+2]
    const d=Math.abs(z-z0)<e?x-x0:Math.abs(x-x1)<e?w+z-z0:Math.abs(z-z1)<e?w+h+x1-x:Math.abs(x-x0)<e?w+w+h+z1-z:null
    if(d!==null)rim.set(index(d),[g.sway?.[k]??-1,g.uv[2*k],g.uv[2*k+1]])
   }
  }
 }
 const base=Array.from(rim).sort((p,q)=>p[0]-q[0]).map(([key,[a,b,c]])=>{
  const d=key/1e5
  const u=d<w?d:d<w+h?w:d<2*w+h?2*w+h-d:0
  const v=d<w?0:d<w+h?d-w:d<2*w+h?h:perimeter-d
  return [u,v,a,b,c]
 })
 const bands=[0,.25,.5,.75,1,1.25,1.5,1.75,2]
 for(let r=2.25;r<220;r+=Math.min(17,.125+r*.08))bands.push(r)
 const N=base.length,total=N*bands.length
 const geo=new T.BufferGeometry()
 const pos=new Float32Array(total*3),sway=new Float32Array(total),uv=new Float32Array(total*2)
 const indices=new Uint32Array(N*(bands.length-1)*6)
 let j=0,k=0
 for(const radius of bands){
  const fade=Math.min(1,radius/12),strength=1-.964*Math.min(1,Math.max(0,(radius-8)/76))
  for(let i=0;i<N;i++,j++){
   const [u,v,a,b,c]=base[i]
   pos[3*j]=x0+u+radius*(2*u/w-1)
   pos[3*j+1]=sea
   pos[3*j+2]=z0+v+radius*(2*v/h-1)
   sway[j]=(a-fade*(1+a))*strength
   uv[2*j]=b+(.81-b)*fade;uv[2*j+1]=c*(1-fade)
   if(radius){
    const l=i+1===N?j+1-N:j+1
    // Walk sectors along the coast, keeping all radial bands together.
    // The vertex buffer and triangles are unchanged.
    const sector=i>>5,first=sector*32,span=Math.min(32,N-first)
    k=6*(first*(bands.length-1)+(Math.floor(j/N)-1)*span+i-first)
    indices[k++]=j-N;indices[k++]=l-N;indices[k++]=l
    indices[k++]=j-N;indices[k++]=l;indices[k++]=j
   }
  }
 }
 for(const [key,buffer,width] of [['position',pos,3],['uv',uv,2],['sway',sway,1]])geo.setAttribute(key,new T.BufferAttribute(buffer,width))
 geo.setIndex(new T.BufferAttribute(indices,1))
 const sectors=[],pt=new V()
 for(let i=0;i<N;i+=32){
  const box=new T.Box3()
  for(let j=i;j<=Math.min(i+32,N);j++){
   const q=j%N
   box.expandByPoint(pt.fromArray(pos,3*q))
   box.expandByPoint(pt.fromArray(pos,3*(q+total-N)))
  }
  sectors.push(box.expandByScalar(.86))
 }
 geo.userData.cropSea=crop=>{
  let start=0,last=sectors.length-1
  while(start<=last&&!crop.intersectsBox(sectors[start]))start++
  while(last>=start&&!crop.intersectsBox(sectors[last]))last--
  if(start>last){geo.setDrawRange(0,0);return}
  geo.setDrawRange(192*start*(bands.length-1),6*(Math.min(N,32*(last+1))-32*start)*(bands.length-1))
 }
 const {uniforms,defines}=water.material
 const mat=new T.ShaderMaterial({vertexShader:vert,fragmentShader:frag,uniforms:{...uniforms,reflectedStep:{value:0}},defines:{...defines,OPEN_SEA:1}})
 mat.defaultAttributeValues={glow:[0],tint:[0,0,0],normal:[0,1,0]}
 const mesh=new T.Mesh(geo,mat)
 mesh.name='Sea horizon';mesh.raycast=()=>{};mesh.visible=false
 return mesh
}
// Expand each horizontal cut into a narrow footprint with rounded ends.
// Maximum blending gives the distance to the nearest obstruction in a
// single draw. Thin timber piles are not lost to an overhead raster.
function makeWaveContact(T,renderer,side){
 const out=new T.WebGLRenderTarget(side,side,{depthBuffer:false})
 const plane=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,2)
 const rad={value:1}
 const material=new T.ShaderMaterial({
  uniforms:{reach:rad,scale:{value:2/side}},
  vertexShader:`
   attribute vec4 trace;
   attribute vec2 cut;
   uniform float reach,scale;
   varying vec4 band;varying vec3 dist;
   void main(){
    vec2 d=trace.zw-trace.xy;
    float h=length(d)*.5;
    vec2 along=d/max(h*2.,.000001);
    vec2 left=vec2(-along.y,along.x);
    vec2 p=position.xy*vec2(h+reach,reach);
    vec2 pos=(trace.xy+trace.zw)*.5+p.x*along+p.y*left;
    dist=vec3(p,h);
    band=cut.x<.5?vec4(1.,0.,0.,.0):cut.x<1.5?vec4(.0,1.,.0,cut.y):vec4(.0,.0,1.,.0);
    gl_Position=vec4(pos*scale-1.,.0,1.);
   }
  `,fragmentShader:`
   uniform float reach;
   varying vec4 band;varying vec3 dist;
   void main(){
    float m=length(vec2(max(abs(dist.x)-dist.z,0.),dist.y));
    gl_FragColor=band*max(0.,1.-m/reach);
   }
  `,transparent:true,blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,
  depthWrite:false,depthTest:false,side:T.FrontSide
 })
 const mesh=new T.Mesh(new T.InstancedBufferGeometry(),material)
 mesh.frustumCulled=false
 plane.add(mesh)
 return {texture:out.texture,update(data,span){
  mesh.geometry.dispose()
  const g=mesh.geometry=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  g.setIndex([0,1,2,0,2,3])
  const lines=new T.InstancedInterleavedBuffer(data,6)
  g.setAttribute('trace',new T.InterleavedBufferAttribute(lines,4,0))
  g.setAttribute('cut',new T.InterleavedBufferAttribute(lines,2,4))
  g.instanceCount=data.length/6
  rad.value=foamSpan*side/span
  mesh.visible=g.instanceCount>0
  renderer.setClearColor(0x000000,0)
  renderer.setRenderTarget(out);renderer.render(plane,cam);renderer.setRenderTarget(null)
  renderer.setClearColor(0x000000,1)
 }}
}
export function viewer(canvas,neutral=false,{axon=false,alpha=false}={}){
 const renderer=new T.WebGLRenderer({canvas,alpha,powerPreference:'high-performance',antialias:neutral,preserveDrawingBuffer:neutral})
 renderer.autoClear=true
 renderer.info.autoReset=false
 let battle=null
 let cacheUsed=false,reflectionUpdates=0,fastFrames=0,lastMovingCost=0,lastMotion=-1e5,refine=-1
 const reflectionList=[],school=[]
 const moorings=createMoorings(T),hullTable=moorings.texture
 const mobile=[],rayLocation=new V()
 const sun=sunPass(T,renderer,plantCover,neutral)
 const cameraCrop=new T.Frustum(),viewProjection=new T.Matrix4()
 const pending=()=>refine>=0&&performance.now()>=refine
 const camera=axon?new T.OrthographicCamera(-25,25,20,-20,.1,150):new T.PerspectiveCamera(35,1,.1,140),scene=new T.Scene()
 const make=(samples=0,mip=false)=>new T.WebGLRenderTarget(1,1,{samples,generateMipmaps:mip,minFilter:mip?T.LinearMipmapLinearFilter:T.LinearFilter})
 const heights=make(0,true),shoals=make(0,true)
 // Static, top-down roof height and colour. Updated along with the model,
 // independent of the road reflection plane and the live wave simulation.
 const roofMap=make(0,true),roofLevel={value:new T.Vector2(0,1)}
 roofMap.setSize(neutral?1:1536,neutral?1:1536)
 // Only rebuild the contact image if a batch intersects the water surface.
 // Editing an inland prop leaves this buffer untouched.
 let cutSources=[],cutKey=''
 const coastSize=neutral?1:1536
 const waveMask=makeWaveContact(T,renderer,coastSize),shoreContact=waveMask.texture
 let waterMemo=new WeakMap()
 shoals.setSize(neutral?1:2048,neutral?1:2048)
 heights.setSize(neutral?1:3072,neutral?1:3072)
 const lightCam=new T.OrthographicCamera(-46,46,46,-46,.01,8.61)
 lightCam.position.set(6,3.01,18);lightCam.up.set(0,0,-1);lightCam.lookAt(6,0,18)
 const seaLevel={value:-2.32},region={value:new V(17,15,134)},altitude={value:new T.Vector2(-7.21,10.22)},lightGrid={value:new T.Vector4(survey.x,survey.z,survey.width,survey.rows)}
 const elev=new T.ShaderMaterial({uniforms:{altitude},
  vertexShader:'attribute vec3 tint;uniform vec2 altitude;varying vec4 h;void main(){h=vec4((position.y-altitude.x)/altitude.y,tint);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec4 h;void main(){gl_FragColor=h;}',side:T.DoubleSide})
 const deckCam=new T.OrthographicCamera()
 deckCam.up.set(0,0,-1);deckCam.layers.set(7)
 const deckElev=new T.ShaderMaterial({uniforms:{altitude:roofLevel},
  vertexShader:elev.vertexShader,fragmentShader:elev.fragmentShader,side:T.DoubleSide})
 const submerged=make(),clipZ={value:new T.Vector2(.01,500)}
 submerged.depthTexture=new T.DepthTexture(1,1)
 const target=make(4),mirror=make(0,true),seaMirror=make(0,true),bloom=make(0,true)
 target.depthTexture=new T.DepthTexture(1,1)
 const tracking=make(4),graded=new T.WebGLRenderTarget(1,1,{depthBuffer:true})
 // Resolve only the finished colour. The depth grid, material derivatives,
 // fine geometry and SSAO must all use the same sample positions.
 let screenPlan=null
 const stretch=new T.ShaderMaterial({uniforms:{imageMap:{value:graded.texture},outputStep:{value:new T.Vector2()},detail:{value:0}},vertexShader:vpost,fragmentShader:`
  uniform sampler2D imageMap;
  uniform vec2 outputStep;
  uniform float detail;
  varying vec2 v;
  void main(){
   vec3 center=texture2D(imageMap,v).rgb;
   if(detail<=0.){gl_FragColor=vec4(center,1.);return;}
   vec2 dx=vec2(outputStep.x,0.),dy=vec2(0.,outputStep.y);
   vec3 l=texture2D(imageMap,v-dx).rgb,r=texture2D(imageMap,v+dx).rgb;
   vec3 u=texture2D(imageMap,v+dy).rgb,d=texture2D(imageMap,v-dy).rgb;
   vec3 lo=min(center,min(min(l,r),min(u,d))),hi=max(center,max(max(l,r),max(u,d)));
   // Recover local contrast on grilles and small print. Suppress noise on
   // plain walls and limit overshoot on dark silhouettes and bright neon.
   vec3 diff=center-.25*(l+r+u+d);
   float contrast=dot(hi-lo,vec3(.24,.66,.10));
   float gain=detail*smoothstep(.009,.062,contrast)*(1.-.56*smoothstep(.22,.72,contrast));
   vec3 extra=min(vec3(.026),.105*(hi-lo));
   vec3 correction=clamp(diff*gain,vec3(-.068),vec3(.068));
   gl_FragColor=vec4(clamp(center+correction,lo-extra,hi+extra),1.);
  }
 `})
 tracking.depthTexture=new T.DepthTexture(1,1)
 const parcel=make()
 parcel.depthTexture=new T.DepthTexture(1,1)
 const mask=make(4),selected=new T.Scene()
 // Opaque buildings and street fixtures stay shaded at the exact display
 // resolution while the camera is at rest. Replay colour AND depth, so a
 // leaf, a boat, a glass pane or a placement ghost can pass in front of or
 // behind a stationary balustrade. Retain original MSAA for the opaque layer.
 const still=make(4)
 still.depthTexture=new T.DepthTexture(1,1)
 const copyOpaque=new T.ShaderMaterial({
  vertexShader:vpost,fragmentShader:`uniform sampler2D shaded,front;
   void main(){
    ivec2 p=ivec2(gl_FragCoord.xy);
    gl_FragColor=texelFetch(shaded,p,0);
    gl_FragDepth=texelFetch(front,p,0).r;
   }`,
  uniforms:{shaded:{value:still.texture},front:{value:still.depthTexture}},
  depthTest:true,depthWrite:true,depthFunc:T.AlwaysDepth
 })
 // A camera can remain still over a tide pool for several minutes.
 // Preserve its submerged colour+depth and redraw only the living canopy.
 const bedBuffer=make()
 bedBuffer.depthTexture=new T.DepthTexture(1,1)
 const restoreBed=new T.ShaderMaterial({
  vertexShader:vpost,fragmentShader:copyOpaque.fragmentShader,
  uniforms:{shaded:{value:bedBuffer.texture},front:{value:bedBuffer.depthTexture}},
  depthTest:true,depthWrite:true,depthFunc:T.AlwaysDepth
 })
 let belowWater=[],animatedBottom=false,bottomPasses=0
 function replayBed(){
  passCeiling.value=seaLevel.value+.396
  camera.layers.set(6)
  renderer.setRenderTarget(submerged)
  quad.material=restoreBed
  renderer.render(post,ortho)
  renderer.autoClear=false
  try{renderDistrict();bottomPasses++}
  finally{renderer.autoClear=true;camera.layers.set(0);passCeiling.value=1000}
 }
 const fixedView=new T.Matrix4(),fixedProjection=new T.Matrix4()
 let capture=true,ready=false
 const canCache=!neutral&&!axon&&!(typeof location!=='undefined'&&new URLSearchParams(location.search).get('cache')==='off')
 const usePages=!neutral&&!(typeof location!=='undefined'&&new URLSearchParams(location.search).get('labels')==='single')
 const motionMode=canCache&&!(typeof location!=='undefined'&&new URLSearchParams(location.search).get('quality')==='full')
 function mirroredView(interval,bed=false){
  const vp={value:new T.Matrix4()},repeat={value:false}
  const eye=new V(),orientation=new T.Quaternion()
  let age=0,zoom=0,valid=false,updates=0
  function refresh(visible,fast,y,lead=false){
   repeat.value=false
   if(!visible){valid=false;return false}
   const projection=camera.projectionMatrix.elements[5]
   const maxStep=bed?.005:Math.max(.155,Math.abs(camera.position.y-y)*.034)
   if(valid&&fast&&!lead&&age<interval&&Math.abs(1-projection/zoom)<.048&&
      eye.distanceToSquared(camera.position)<maxStep*maxStep&&
      Math.abs(orientation.dot(camera.quaternion))>(walk?.9976:.99956)){
    age++;repeat.value=true
    return false
   }
   eye.copy(camera.position);orientation.copy(camera.quaternion);zoom=projection
   vp.value.copy(viewProjection)
   age=0;valid=true;updates++
   return true
  }
  // Refresh a visible reflection a little early on a light frame.
  // Never extend the distance, time or angle allowed on a heavy frame.
  const advance=(fastPan=false)=>valid&&(fastPan||age>=interval||Math.abs(orientation.dot(camera.quaternion))<.99935)
  return {vp,repeat,refresh,advance,count:()=>updates,fresh:()=>valid&&age===0&&eye.distanceToSquared(camera.position)<1e-8}
 }
 const streetView=mirroredView(5),seaView=mirroredView(5),bedView=mirroredView(4,true)
 function drawMirrors(streetUpdate,seaUpdate,fast){
  road.visible=false;model.scale.y=-1
  if(fast)motionLevel(2)
  try{
   if(streetUpdate){
    passFloor.value=-.008;renderer.setRenderTarget(mirror);renderDistrict()
   }
   if(seaUpdate){
    passFloor.value=seaLevel.value-.005;model.position.y=seaLevel.value*2
    renderer.setRenderTarget(seaMirror);renderDistrict()
   }
  }finally{
   if(fast)motionLevel(0)
   passFloor.value=-1000;model.position.y=0
   road.visible=true;model.scale.y=1
  }
 }
 const motionMemo=new WeakMap()
 function hasWind(g,part){
  if(motionMemo.has(part))return motionMemo.get(part)
  const first=part.vertexStart??0,last=part.vertices!=null?first+part.vertices:g.uv.length/2
  let found=false
  for(let i=first;i<last;i++)if(g.uv[2*i]>1.5){found=true;break}
  motionMemo.set(part,found)
  return found
 }
 const motionMeshes=[]
 function motionLevel(mode){
  if(!mode){
   for(const m of motionMeshes){
    m.geometry=m.userData.fine
    m.material.uniforms.reflectedStep.value=0
   }
   motionMeshes.length=0
   return
  }
  const units=2/(camera.projectionMatrix.elements[5]*tracking.height)
  for(const m of reflectionList){
   const {fine,coarse,link}=m.userData
   const range=mode>0?(link?.bounds||fine.boundingBox).distanceToPoint(camera.position):0
   const focus=mode===1&&screenPlan&&screenPlan.preset!=='economy'
   const pixel=(focus&&range<(walk?7:12)?0:range)*units
   const rate=pixel*128*(mode===2?(walk?5.1:3.75):focus?(walk?1.04+1.39*Math.min(1,Math.max(0,(range-7)/15)):.48+.94*Math.min(1,Math.max(0,(range-12)/12))):.86)
   const i=mode===2?(rate>=13?4:rate>=6?3:2):rate>=16?4:rate>=8?3:rate>=4?2:rate>=2?1:rate>=1?0:-1
   const use=i>=0&&(link?link.sizes[4]<=link.count*.83&&link.sizes[i]<link.count*.87:coarse.userData.sizes[i]<fine.index.count*.87)
   if(!use)continue
   coarse.setDrawRange(0,coarse.userData.sizes[i])
   m.geometry=coarse
   m.material.uniforms.reflectedStep.value=128>>i
   motionMeshes.push(m)
  }
 }
 // The Three.js default sphere test admits whole 12 m blocks that are
 // below the eye or outside the sides of the viewport. Cull in district
 // coordinates, using the actual reflected projection for each mirror.
 const passCrop=new T.Frustum(),reflection=new T.Matrix4(),passVP=new T.Matrix4(),hidden=[]
 const clipped=[],hullCheck=new T.Box3(),pooled=[]
 // A phase keeps recipe order within a pipeline. Different levels still
 // receive independent uniforms, also when a coarse mesh shares vertices.
 const palettes=new Map()
 function sharedMaterial(m){
  const surface=m.material,params=surface.uniforms
  const box=m.userData.fixedBounds
  const opaque=(surface.defines.PLAIN||surface.defines.SOLID_LEAVES||surface.defines.WATER)&&box.min.y>=passFloor.value&&box.max.y<=passCeiling.value
  const key=m.userData.pipeline+params.reflectedStep.value+(opaque?'u':'')
  let item=palettes.get(key)
  if(!item){
   item=new T.ShaderMaterial({uniforms:{...params,reflectedStep:{value:params.reflectedStep.value}},defines:opaque?{...surface.defines,UNCLIPPED:1}:surface.defines,vertexShader:vert,fragmentShader:frag})
   palettes.set(key,item)
  }
  m.userData.original=surface;m.material=item
  m.userData.order=m.renderOrder
  m.renderOrder=m.userData.stage
  // At eye level draw the near street frontage before distant blocks.
  // Keep every page of a source batch in sequence, including sign trim.
  if(walk&&model.scale.y>0&&passCeiling.value>999){
   const b=m.userData.link?.bounds??m.userData.fixedBounds
   const dist=b.distanceToPoint(camera.position)
   m.renderOrder+=(dist<5?0:dist<15?1:dist<32?2:3)*120000
  }
  pooled.push(m)
 }
 // Intersect the angular extents of a box with the shadow of each
 // occluding plane. Only reject a box entirely behind one rectangle.
 const barriers=[]
 function findWalls(floor,ceiling,crop){
  barriers.length=0
  if(!walk||camera.layers.mask!==1)return
  const eye=camera.position,ey=model.scale.y<0?model.position.y-eye.y:eye.y
  for(const {object:m} of districtCache.batches.values()){
   const walls=m.userData.walls
   if(!walls?.length||!m.visible||!m.parent.visible||m.geometry!==m.userData.solid&&m.material.uniforms.reflectedStep.value<32||!crop.intersectsBox(m.userData.fixedBounds))continue
   for(const w of walls){
    const z=w.axis?eye.z:eye.x,x=w.axis?eye.x:eye.z,d=(z-w.h)*w.front
    if(d<.36||d>24||w.y0<floor||w.y1>ceiling)continue
    w.dist=d;w.lo=(w.l-x)/d;w.hi=(w.r-x)/d;w.down=(w.y0-ey)/d;w.up=(w.y1-ey)/d
    w.area=(w.hi-w.lo)*(w.up-w.down)
    if(w.area>.011)barriers.push(w)
   }
  }
  if(barriers.length>24){barriers.sort((a,b)=>b.area-a.area);barriers.length=24}
 }
 function behindWall(box){
  const eye=camera.position,ey=model.scale.y<0?model.position.y-eye.y:eye.y
  const a=box.min,b=box.max
  for(const w of barriers){
   const near=w.axis?a.z:a.x,far=w.axis?b.z:b.x
   const low=w.dist+(w.front>0?w.h-far:near-w.h)
   if(low<w.dist+.08)continue
   const high=low+far-near
   if(a.y-ey<w.down*(w.down>0?high:low)||b.y-ey>w.up*(w.up>0?low:high))continue
   if((w.axis?a.x-eye.x:a.z-eye.z)<w.lo*(w.lo>0?high:low))continue
   if((w.axis?b.x-eye.x:b.z-eye.z)<=w.hi*(w.hi>0?low:high))return true
  }
  return false
 }
 const crops=[]
 function tightRange(m,crop,floor,ceiling){
  const g=m.geometry,blocks=g.userData.blocks
  if(!blocks)return true
  const size=Math.min(g.index.count,g.drawRange.count)
  let first=0,last=Math.ceil(size/1536)-1
  // Trim just the leading/trailing hidden spans. This avoids extra
  // state changes or client-side index uploads during a mouse turn.
  while(first<=last){
   const b=blocks[first]
   if(b.max.y>=floor&&b.min.y<=ceiling&&crop.intersectsBox(b)&&(!barriers.length||!behindWall(b)))break
   first++
  }
  if(first>last)return false
  while(last>first){
   const b=blocks[last]
   if(b.max.y>=floor&&b.min.y<=ceiling&&crop.intersectsBox(b)&&(!barriers.length||!behindWall(b)))break
   last--
  }
  if(first!==0||(last+1)*1536<size){
   g.userData.fullCount=g.drawRange.count
   g.setDrawRange(first*1536,Math.min(size,(last+1)*1536)-first*1536)
   crops.push(g)
  }
  return true
 }
 const actorBox=new T.Box3()
 function renderDistrict(){
  if(!showingDistrict||!districtCache){renderer.render(scene,camera);return}
  let crop=cameraCrop
  if(model.scale.y<0){
   reflection.makeScale(1,-1,1).setPosition(0,model.position.y,0)
   crop=passCrop.setFromProjectionMatrix(passVP.multiplyMatrices(viewProjection,reflection))
  }
  const floor=passFloor.value,ceiling=passCeiling.value
  const wet=walk&&model.scale.y<0&&model.position.y!==0&&road.userData.wet
  findWalls(floor,ceiling,crop)
  // A fallen rig can extend a full body length in either direction.
  // Only reject whole rigs whose conservative bounds are hidden.
  if(battle?.field.parent===scene&&camera.layers.mask!==8){
   for(const rig of battle.field.children){
    if(!rig.visible||!rig.isGroup)continue
    const {x,y,z}=rig.position,r=1.52
    actorBox.min.set(x-r,y-r,z-r);actorBox.max.set(x+r,y+r,z+r)
    if(!crop.intersectsBox(actorBox)||barriers.length&&behindWall(actorBox)){
     rig.visible=false;hidden.push(rig)
    }
   }
  }
  for(const {object:m} of districtCache.batches.values()){
   const box=m.userData.fixedBounds
   if(!m.visible||!m.parent?.visible||!camera.layers.test(m.layers))continue
   if(ceiling<999&&m.geometry.userData.bed){
    const {bed,omitted}=m.geometry.userData
    // A rolled vessel can dip below the dry cut. If so, use its
    // complete hull on this frame rather than trusting the rest pose.
    if(!omitted||hullCheck.copy(omitted).applyMatrix4(moorings.matrices[m.userData.mount]).min.y>ceiling+.002){
     m.userData.restoreBed=m.geometry;m.geometry=bed
     clipped.push(m)
    }
   }
   if(!box)continue
   if(box.max.y<floor||box.min.y>ceiling||!crop.intersectsBox(box)||wet&&!wet(box,camera.position,seaLevel.value)||barriers.length&&behindWall(box)||walk&&!tightRange(m,crop,floor,ceiling)){
    m.visible=false
    hidden.push(m)
   }else if(m.userData.pipeline)sharedMaterial(m)
  }
  try{renderer.render(scene,camera)}
  finally{
   for(const g of crops)g.setDrawRange(0,g.userData.fullCount)
   crops.length=0
   for(let i=0;i<hidden.length;i++)hidden[i].visible=true
   hidden.length=0
   for(const m of pooled){m.material=m.userData.original;m.renderOrder=m.userData.order;m.userData.original=null}
   pooled.length=0
   for(const m of clipped){m.geometry=m.userData.restoreBed;m.userData.restoreBed=null}
   clipped.length=0
  }
 }
 // With no eye translation a ray into a rigid street is identical in
 // both views. Draw a guard band at the original pixel pitch, keep its depth,
 // and sample it for a short turn. Actors, impacts, rain, the gun, HUD and
 // postprocessing all stay on the live camera. Never chain warped images.
 const sweepScene=new T.Scene(),sweepVP=new T.Matrix4(),turnMap=new T.Matrix4()
 const sweepEye=new V(),sweepCorner=new V(),turnDir=new V()
 const sweepMaterial=new T.ShaderMaterial({
  depthFunc:T.AlwaysDepth,depthTest:true,depthWrite:true,vertexShader:vpost,
  uniforms:{shaded:{value:still.texture},front:{value:still.depthTexture},project:{value:turnMap},farBias:{value:0}},
  fragmentShader:`
  varying vec2 v;
  uniform sampler2D shaded,front;
  uniform mat4 project;
  uniform float farBias;
  void main(){
   vec4 q=project*vec4(v*2.-1.,1.,1.);
   vec2 st=.5+.5*q.xy/q.w;
   vec2 pixel=vec2(textureSize(front,0))*st-.5;
   ivec2 a=ivec2(floor(pixel));vec2 f=fract(pixel);
   vec4 d=vec4(texelFetch(front,a,0).x,texelFetch(front,a+ivec2(1,0),0).x,
               texelFetch(front,a+ivec2(0,1),0).x,texelFetch(front,a+ivec2(1,1),0).x);
   float nearest=texture2D(front,st).x;
   float diff=max(max(d.x,d.y),max(d.z,d.w))-min(min(d.x,d.y),min(d.z,d.w));
   float z=diff<max(.000001,(1.-nearest)*.035)?mix(mix(d.x,d.y,f.x),mix(d.z,d.w,f.x),f.y):nearest;
   gl_FragDepth=z>=1.?1.:1.-((1.-z)*q.w+farBias*(q.w-1.));
   // Interpolation softens subpixel strokes most at a half-texel
   // displacement. Limit contrast recovery to the RGB channels.
   vec4 color=texture2D(shaded,st);
   vec2 df=f*(1.-f)*.465;
   vec2 dx=vec2(1./float(textureSize(front,0).x),0.);
   vec2 dy=vec2(0.,1./float(textureSize(front,0).y));
   vec3 sx=texture2D(shaded,st+dx).rgb+texture2D(shaded,st-dx).rgb;
   vec3 sy=texture2D(shaded,st+dy).rgb+texture2D(shaded,st-dy).rgb;
   vec3 detail=(color.rgb*2.-sx)*df.x+(color.rgb*2.-sy)*df.y;
   gl_FragColor=vec4(color.rgb+clamp(detail,vec3(-.031),vec3(.031)),color.a);
  }`
 })
 const opaqueQuad=new T.Mesh(new T.PlaneGeometry(2,2),copyOpaque)
 opaqueQuad.layers.set(4);opaqueQuad.frustumCulled=false;opaqueQuad.renderOrder=-1e7
 const sweepQuad=new T.Mesh(new T.PlaneGeometry(2,2),sweepMaterial)
 sweepQuad.frustumCulled=false;sweepQuad.renderOrder=-1e7;sweepScene.add(sweepQuad)
 let sweepTime=-100,sweeps=0
 const originalAim=new T.Quaternion(),priorDir=new V()
 let widened=false,earlySea=false
 function stillSize(){
  // Both render paths use the same allocation. Never resize during a flick.
  const pad=walk&&battle&&screenPlan&&target.width*target.height<8500000
  still.setSize(target.width+(pad?2*Math.ceil(target.width*.135):0),target.height+(pad?2*Math.ceil(target.height*.091):0))
 }
 function lookupView(){
  turnMap.extractRotation(camera.matrixWorld).multiply(camera.projectionMatrixInverse).premultiply(sweepVP)
 }
 const forecast=new T.Matrix4()
 function insideView(next=0){
  if(next){
   turnMap.extractRotation(camera.matrixWorld).multiply(forecast.makeRotationY(-next))
    .multiply(camera.projectionMatrixInverse).premultiply(sweepVP)
  }else lookupView()
  // All four rays must lie on the front of the captured frustum.
  const m=turnMap.elements
  for(const x of [-1,1])for(const y of [-1,1]){
   if(m[3]*x+m[7]*y+m[11]+m[15]<=0)return false
   sweepCorner.set(x,y,1).applyMatrix4(turnMap)
   if(Math.abs(sweepCorner.x)>.997||Math.abs(sweepCorner.y)>.997)return false
  }
  return true
 }
 function restoreView(){
  if(!widened)return
  widened=false
  camera.projectionMatrix.copy(fixedProjection)
  camera.projectionMatrixInverse.copy(fixedProjection).invert()
  camera.quaternion.copy(originalAim)
  camera.updateMatrixWorld()
  un.res.value.set(target.width,target.height)
 }
 function widenView(t,pan,record=true,steps=1){
  stillSize()
  still.viewport.set(0,0,still.width,still.height)
  un.res.value.set(still.width,still.height)
  // Center the sampling frustum halfway into the turn. A one-sided
  // projection offset wasted most of the vertical margin on wide lenses.
  // Only the scenery camera leads. The player, rain, hit ray and iron
  // sights always use the actual orientation, even on refresh frames.
  const m=camera.projectionMatrix.elements
  const w=1/m[0],limit=Math.min(.107,.223/(w+1/w),.14/w)
  const lead=Math.max(-limit,Math.min(limit,pan*3.35))
  originalAim.copy(camera.quaternion)
  widened=true
  camera.rotateY(-lead-(record?0:steps*Math.asin(pan)))
  camera.updateMatrixWorld()
  m[0]*=target.width/still.width;m[5]*=target.height/still.height
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  if(!record)return
  sweepVP.extractRotation(camera.matrixWorldInverse).premultiply(camera.projectionMatrix)
  sweepTime=t;earlySea=false;sweepEye.copy(camera.position)
 }
 function liveForeground(reused){
  restoreView()
  if(reused)sweeps++
  lookupView()
  cacheUsed=reused
  un.source.value=target.texture;un.res.value.set(target.width,target.height)
  un.depthMap.value=marker.uniforms.depths.value=target.depthTexture
  sweepMaterial.uniforms.farBias.value=camera.near/(camera.far-camera.near)
  sweepScene.add(battle.field)
  renderer.setRenderTarget(target)
  try{renderer.render(sweepScene,camera)}finally{sweepScene.remove(battle.field)}
 }
 function mainLayer(stationary,fast){
  cacheUsed=false
  // Interactive display profiles keep the same four-sample grid while
  // walking or looking around. Legacy tool views may use a smaller target.
  const dest=fast&&(target.width>tracking.width||target.height>tracking.height)?tracking:target
  un.source.value=dest.texture
  un.depthMap.value=marker.uniforms.depths.value=dest.depthTexture
  if(!stationary){
   renderer.setRenderTarget(dest)
   if(fast)un.res.value.set(dest.width,dest.height)
   if(fast)motionLevel(1)
   try{renderDistrict()}finally{
    if(fast){motionLevel(0);un.res.value.set(target.width,target.height)}
   }
   return
  }
  if(!ready){
   stillSize()
   still.viewport.set(0,0,target.width,target.height)
   camera.layers.set(3)
   renderer.setRenderTarget(still)
   renderDistrict()
   ready=true
  }else cacheUsed=true
  camera.layers.set(4)
  renderer.setRenderTarget(target)
  // Send the depth restore and all live meshes as one MSAA pass.
  // A separate post draw would force a premature colour/depth resolve.
  scene.add(opaqueQuad)
  try{renderDistrict()}finally{scene.remove(opaqueQuad);camera.layers.set(0)}
 }
 const leafGain={value:1},windTime={value:0},seaTime={value:0},passFloor={value:-1000},passCeiling={value:1000}
 const marker=new T.ShaderMaterial({
  vertexShader:windGLSL+'varying vec2 leafUV;varying float worldY;void main(){leafUV=uv;vec3 w=breeze((modelMatrix*vec4(position,1.)).xyz);worldY=w.y;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
  fragmentShader:`${plantCover}
   uniform sampler2D depths,below;uniform vec2 resolution;varying vec2 leafUV;varying float worldY;
   uniform float seaLevel;
   uniform bool waterPlane;uniform mat4 unproject;
   void main(){
    if(leafUV.x>3.42&&clusterCover(leafUV)<.46)discard;
    float z=texture2D(depths,gl_FragCoord.xy/resolution).x;
    float front=step(gl_FragCoord.z,z+max(.00000048,.003*(1.-z)));
    // Water does not occlude a visible object in the selection mask.
    // Keep a dashed line behind a physical rock or another swimmer.
    if(waterPlane&&front<.5&&worldY<seaLevel+.282){
     vec2 v=gl_FragCoord.xy/resolution;
     vec4 frontWorld=unproject*vec4(v*2.-1.,z*2.-1.,1.);
     if(abs(frontWorld.y/frontWorld.w-seaLevel)<.28){
      float h=texture2D(below,v).x;
      front=step(gl_FragCoord.z,h+max(.00000048,.0096*(1.-h)));
     }
    }
    gl_FragColor=vec4(1.,front,0.,1.);
   }`,
  uniforms:{windTime,seaTime,seaLevel,lightGrid,hullTable,depths:{value:target.depthTexture},below:{value:submerged.depthTexture},unproject:{value:new T.Matrix4()},waterPlane:{value:false},resolution:{value:new T.Vector2()}}
 })
 let shown=[],highlight=null,layers,drift=new Map()
 function syncMask(){
  let visible=false
  for(const m of selected.children){
   m.visible=m.userData.layer.visible
   visible||=m.visible
  }
  un.highlighted.value=visible
 }
 function mark(key){
  if(key===highlight)return
  if(school.some(f=>key&&(f.key===key||f.key.startsWith(key+'.'))||highlight&&(f.key===highlight||f.key.startsWith(highlight+'.'))))capture=true
  for(const g of new Set(selected.children.map(m=>m.geometry)))g.dispose()
  selected.clear()
  highlight=key
  const shared=new Map()
  if(key)for(const n of shown){
   if(n.key!==key&&!n.key.startsWith(key+'.')||!n.model.indices.length)continue
   const moving=drift.get(n.key),tag=moving??0,meshCode=n.code+'@'+tag
   if(!shared.has(meshCode)){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.BufferAttribute(n.model.pos,3))
    geo.setAttribute('uv',new T.BufferAttribute(n.id==='berthed_launch'&&moving?cableUV(n.model):n.model.uv,2))
    geo.setAttribute('sway',new T.BufferAttribute(moving?new Float32Array(n.model.pos.length/3).fill(moving):n.id.startsWith("tile_")&&!showingDistrict?new Float32Array(n.model.pos.length/3):n.model.sway??new Float32Array(n.model.pos.length/3),1))
    geo.setIndex(new T.BufferAttribute(n.model.indices,1))
    shared.set(meshCode,geo)
   }
   const mesh=new T.Mesh(shared.get(meshCode),marker)
   mesh.userData.layer=layers.get(n.key)
   mesh.rotation.y=n.a;mesh.position.set(n.x,n.y,n.z)
   selected.add(mesh)
  }
  syncMask()
  dirty=true
 }
 const post=new T.Scene(),quad=new T.Mesh(new T.PlaneGeometry(2,2)),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2)
 post.add(quad);quad.frustumCulled=false
 // One byte per editable cell. The brush mask is a screen-space overlay.
 // Dabbing does not allocate scene meshes or regenerate the terrain.
 let paintBits=new T.DataTexture(new Uint8Array(1),1,1,T.RedFormat)
 paintBits.needsUpdate=true
 function ink(indices,color='60ebd2',matched=null){
  if(!indices||!indices.size){un.hasInk.value=false;return}
  const W=lightGrid.value.z,H=lightGrid.value.w
  if(paintBits.image.width!==W||paintBits.image.height!==H){
   paintBits.dispose()
   paintBits=new T.DataTexture(new Uint8Array(W*H),W,H,T.RedFormat)
   un.brushMap.value=paintBits
  }
  const data=paintBits.image.data
  data.fill(0)
  for(const i of indices)if(i>=0&&i<data.length)data[i]=matched&&!matched.has(i)?88:255
  paintBits.needsUpdate=true
  const a=parseInt(color.replace('#',''),16)
  un.brushTint.value.set((a>>16&255)/255,(a>>8&255)/255,(a&255)/255)
  un.hasInk.value=true
 }
 // The optional street clearance overlay uses surveyed world coordinates.
 // Rasterise the union first. A border is drawn only on the outside of the path.
 let pathTexture
 function paths(strips){
  if(strips&&!pathTexture){
   const {x,z,width,rows,span}=survey,dx=20,W=width*span*dx,H=rows*span*dx
   const data=new Uint8Array(W*H)
   for(const [,l,r,n,s] of strips){
    const a=Math.round(dx*(l-x)),b=Math.round(dx*(r-x))
    for(let j=Math.round(dx*(n-z));j<Math.round(dx*(s-z));j++)data.fill(117,j*W+a,j*W+b)
   }
   for(let j=0;j<data.length;j++){
    if(data[j]&&(!data[j-2]||!data[j+2]||!data[j-2*W]||!data[j+2*W]))data[j]=236
   }
   pathTexture=new T.DataTexture(data,W,H,T.RedFormat)
   pathTexture.magFilter=T.LinearFilter;pathTexture.minFilter=T.LinearMipmapLinearFilter
   pathTexture.generateMipmaps=true;pathTexture.needsUpdate=true
   un.walkMask.value=pathTexture
  }
  un.showWalk.value=!!strips
 }
 let surfaceAt=null,probeAt=null,shoalPoints=new Map()
 const bayCity={value:axon||neutral?null:horizonAtlas()}
 const un={...sun.uniforms,bayCity,cinematic:{value:false},motionAO:{value:false},legibility:{value:0},region,shoreContact:{value:shoreContact},immersion:{value:0},showWalk:{value:false},walkMask:{value:null},hasInk:{value:false},brushTint:{value:new V(.27,.91,.81)},brushMap:{value:paintBits},seaLevel,projectionSpan:{value:1},lightGrid,gridOverlay:{value:false},parcelColor:{value:parcel.texture},parcelDepth:{value:parcel.depthTexture},parcelAt:{value:new T.Vector2(999,999)},axon:{value:axon},selection:{value:mask.texture},highlighted:{value:false},px:{value:1},eye:{value:camera.position},inv:{value:new T.Matrix4()},res:{value:new T.Vector2()},source:{value:target.texture},depthMap:{value:target.depthTexture},bloom:{value:bloom.texture},nearZ:{value:0},farZ:{value:0},time:{value:0},amount:{value:1},scene:{value:true}}
 // Two nested world grids. A drop belongs to an integer ground cell, so a
 // camera translation only replaces cells at the far edge. Draw after the
 // opaque resolve, testing the actual scene depth at each covered pixel.
 const shower=new T.Scene(),streak=new T.InstancedBufferGeometry()
 streak.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3))
 streak.setIndex([0,1,2,0,2,3])
 const spray=new T.Mesh(streak,new T.ShaderMaterial({
  uniforms:{...un,roofMap:{value:roofMap.texture},heights:{value:heights.texture},roofLevel,altitude},
  transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  vertexShader:`
   uniform vec3 region;
   uniform vec2 res,altitude,roofLevel;
   uniform float time,amount,seaLevel;
   uniform sampler2D heights,roofMap;
   varying vec3 stroke;
   vec3 randomCell(vec2 cell){
    vec3 p=fract(cell.xyx*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.xxy+p.yzz)*p.zyx);
   }
   void main(){
    int id=gl_InstanceID;
    bool closeDrop=id<16384;
    float pitch=closeDrop?.184:.817;
    float period=closeDrop?11.:24.;
    float top=closeDrop?max(6.,cameraPosition.y+5.5):max(18.,cameraPosition.y+10.);
    vec2 cell=floor((cameraPosition.xz+cameraPosition.y*vec2(.097,-.042))/pitch)+vec2(id%128,(id/128)%128)-64.;
    vec3 r=randomCell(cell+(closeDrop?0.:118.));
    float speed=6.7+3.9*r.z;
    float cycle=(time*speed+top)/period+r.y;
    vec3 jitter=randomCell(cell+floor(cycle)*vec2(6.79,12.53));
    float fall=fract(cycle)*period;
    vec2 wind=vec2(.097+.042*sin(time*.83),-.042)+.027*(r.xy-.5);
    vec2 ground=(cell+jitter.xy)*pitch+(top-fall)*(-wind);
    vec3 head=vec3(ground.x,top-fall,ground.y);
    float dist=length(head-cameraPosition);
    float fade=closeDrop?smoothstep(.65,2.,dist)*(1.-smoothstep(6.,10.5,dist)):
      smoothstep(4.,10.,dist)*(1.-smoothstep(31.,49.,dist));
    vec2 tc=(ground-region.xy)*vec2(1.,-1.)/region.z+.5;
    float floorY=seaLevel;
    if(all(lessThan(abs(tc-.5),vec2(.5)))){
     floorY=max(floorY,textureLod(heights,tc,0.).r*altitude.y+altitude.x);
     float roof=textureLod(roofMap,tc,0.).r;
     if(roof>.001)floorY=max(floorY,roof*roofLevel.y+roofLevel.x);
    }
    fade*=smoothstep(0.,.13,head.y-floorY)*smoothstep(.0,1.4,fall);
    if(fade<.001||jitter.z>amount*.62){gl_Position=vec4(2.,2.,2.,1.);stroke=vec3(0.);return;}
    vec3 tail=head+vec3(-wind.x,1.,-wind.y)*speed*(.013+.016*r.x);
    vec4 p=projectionMatrix*viewMatrix*vec4(head,1.);
    vec4 q=projectionMatrix*viewMatrix*vec4(tail,1.);
    vec2 delta=(q.xy*p.w-p.xy*q.w)*res;
    vec2 side=vec2(-delta.y,delta.x)*inversesqrt(dot(delta,delta)+1.e-10);
    gl_Position=mix(p,q,position.y);
    float width=clamp(.0022*res.y/max(dist,.7),.68,1.85);
    gl_Position.xy+=side*position.x*(2.*width/res)*gl_Position.w;
    stroke=vec3(position.xy,fade*(.12+.24*r.z)*min(amount,1.28));
   }`,
  fragmentShader:`
   uniform sampler2D depthMap;
   uniform vec2 res;
   varying vec3 stroke;
   void main(){
    if(gl_FragCoord.z>=texture2D(depthMap,gl_FragCoord.xy/res).x)discard;
    float a=(1.-abs(stroke.x))*(1.-stroke.y*stroke.y)*smoothstep(0.,.1,stroke.y);
    gl_FragColor=vec4(.75,.855,1.,stroke.z*a);
   }`
 }))
 streak.instanceCount=32768
 spray.frustumCulled=false;shower.add(spray)
 bloom.depthBuffer=false
 const bright=new T.ShaderMaterial({vertexShader:vpost,fragmentShader:vout,uniforms:{source:un.source}}),final=new T.ShaderMaterial({vertexShader:vpost,fragmentShader:fpost,uniforms:un})
 let upperFX,roofFX,layerPoints,upper,roof,road,model,lights=[],colors=[],uniforms,dirty=true
 function size(w,h,screen=null){
 screenPlan=screen
 const ow=screen?.width??w,oh=screen?.height??h
 renderer.setSize(ow,oh,false);un.res.value.set(w,h);capture=true
 stretch.uniforms.outputStep.value.set(1/ow,1/oh)
 stretch.uniforms.detail.value=!screen?0:screen.preset==='ultra'?.78:screen.preset==='hd'?.71:.46
 un.legibility.value=screen?1:0
 if(w!==still.width||h!==still.height)still.setSize(1,1)
 if(motionMode){
  const k=screen?1:Math.min(1,Math.sqrt(1950000/(w*h)))
  tracking.setSize(Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k)))
  if(!screen)graded.setSize(tracking.width,tracking.height)
 }
 if(screen)graded.setSize(w,h)
 if(!neutral){
  if(un.gridOverlay.value)parcel.setSize(w,h)
  if(un.highlighted.value)mask.setSize(w,h);else mask.setSize(1,1)
  marker.uniforms.resolution.value.set(w,h)
  un.px.value=w/(canvas.clientWidth||w)
  target.setSize(w,h)
  // Reflections are sampled through roughness mipmaps. Keep these passes at
  // display density so supersampling the storefront doesn't multiply all three.
  const rw=screen?Math.min(w,Math.max(ow,Math.ceil(w*.66))):w
  const rh=screen?Math.min(h,Math.max(oh,Math.ceil(h*.66))):h
  submerged.setSize(Math.ceil(rw*.9),Math.ceil(rh*.9))
  mirror.setSize(Math.ceil(rw*.77),Math.ceil(rh*.77))
  seaMirror.setSize(Math.ceil(rw*.52),Math.ceil(rh*.52))
  bloom.setSize(Math.ceil(w/2),Math.ceil(h/2))
 }
 camera.aspect=w/h;camera.updateProjectionMatrix();dirty=true
 }
 let glows=new T.Group(),districtCache=null,showingDistrict=false,walk=false
 function glowTexture(){
 let a=new Uint8Array(128*128*4)
 for(let i=0;i<128**2;i++){
 let r=Math.hypot(i%128-63.5,Math.floor(i/128)-63.5)/64
 a.set([255,255,255,Math.round(245*Math.max(0,1-r)**3.6)],4*i)
 }
 const map=new T.DataTexture(a,128,128);map.needsUpdate=true;map.magFilter=T.LinearFilter;return map
 }
 const halo=glowTexture()
 const lampGain={value:1}
 // Black contact ovals can be composited together before the glass,
 // and additive bulbs after it. Keep separate sets for a hidden roof or
 // upper storey. Local floor shadows rotate with their object on the plot.
 function sprite(parent,x,y,z,w,d,color,power,flat,angle=0,mount=0){
  const tag=flat?'contact':'bulb'
  const group=parent.userData[tag]??={p:[],q:[],uv:[],rgba:[],indices:[],mount:[]}
  const n=group.p.length/3
  const cx=Math.cos(angle),sx=Math.sin(angle)
  const lamp=flat?null:new T.Color(color)
  for(let i=0;i<4;i++){
   const u=+(i===1||i===2),v=+(i>1),a=(u-.5)*w,b=(.5-v)*d
   group.uv.push(u,v)
   if(flat)group.p.push(x+a*cx+b*sx,y,z+b*cx-a*sx)
   else{
    group.p.push(x,y,z)
    group.q.push(a,-b)
    group.rgba.push(lamp.r,lamp.g,lamp.b,power*.31);group.mount.push(mount)
   }
  }
  group.indices.push(n,n+1,n+2,n,n+2,n+3)
 }
 function flushGlows(parent){
  for(const tag of ['contact','bulb']){
   const data=parent.userData[tag]
   if(!data)continue
   delete parent.userData[tag]
   const g=new T.BufferGeometry()
   g.setIndex(data.indices)
   g.setAttribute('position',new T.Float32BufferAttribute(data.p,3))
   g.setAttribute('uv',new T.Float32BufferAttribute(data.uv,2))
   const flat=tag==='contact'
   let m
   if(flat)m=new T.MeshBasicMaterial({map:halo,transparent:true,color:0,opacity:.94,depthWrite:false})
   else{
    g.setAttribute('corners',new T.Float32BufferAttribute(data.q,2))
    g.setAttribute('beam',new T.Float32BufferAttribute(data.rgba,4))
    g.setAttribute('mount',new T.Float32BufferAttribute(data.mount,1))
    m=new T.ShaderMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false,
     uniforms:{halo:{value:halo},lampGain,hullTable},
     vertexShader:`${rigGLSL}\nattribute float mount;attribute vec2 corners;attribute vec4 beam;varying vec2 tex;varying vec4 power;
      void main(){vec3 loc=mount<-2.?onBoard(position,1.,mount,1.):position;vec4 p=modelViewMatrix*vec4(loc,1.);p.xy+=corners;
       gl_Position=projectionMatrix*p;tex=uv;power=beam;}`,
     fragmentShader:`uniform sampler2D halo;uniform float lampGain;varying vec2 tex;varying vec4 power;
      void main(){gl_FragColor=vec4(power.rgb,texture2D(halo,tex).a*power.a*lampGain);}`})
   }
   const mesh=new T.Mesh(g,m)
   mesh.renderOrder=flat?-2:2;mesh.frustumCulled=flat;mesh.layers.enable(4)
   parent.add(mesh)
  }
 }
 function dispose(roots,params){
  params?.nearby.value?.dispose()
  params?.lampTable.value?.dispose()
  for(const root of roots)root?.traverse(o=>{
   if(!o.material)return
   if(!o.isSprite)o.geometry.dispose()
   o.material.uniforms?.art?.value?.dispose()
   o.material.dispose()
  })
 }
 function load(nodes,full=true,texture=surface,lighting=[1,.35,0],plot=null){
 // Reuse the assembled district and its GPU buffers when browsing small parts.
 if(full&&showingDistrict&&!neutral&&nodes===districtCache.nodes)return districtCache.bounds
 capture=true
 reflectionList.length=0;school.length=0;belowWater=[];animatedBottom=false
 mark(null)
 shown=nodes
 drift=moorings.set(full&&!neutral?nodes:[])
 surfaceAt=full&&!neutral?waterProbes(nodes):null;probeAt=null;shoalPoints.clear()
 mobile.length=0
 if(!showingDistrict)dispose(scene.children,uniforms)
 // Keep the previous GPU batches alive until unchanged regions have been reparented.
 let previous=null
 if(full&&districtCache&&districtCache.nodes!==nodes){
   previous=districtCache
   districtCache=null
 }
 scene.clear()
 showingDistrict=full&&!neutral
 un.scene.value=full
 if(showingDistrict&&districtCache){
   ;({model,roof,road,upper,glows,roofFX,upperFX,layerPoints,lights,colors,uniforms,layers}=districtCache)
   for(const {object:o} of districtCache.batches.values()){
    if(o.userData.coarse)reflectionList.push(o)
    if(o.layers.isEnabled(6))belowWater.push(o)
    if(o.userData.fish)school.push(o.userData.fish)
    if(o.userData.mount!=null)mobile.push(o)
   }
   scene.add(model,glows,road);dirty=true
   return districtCache.bounds
 }
 const cols=plot?.columns??survey.width,rows=plot?.rows??survey.rows,x0=plot?plot.tiles[0].x-1:survey.x,z0=plot?plot.tiles[0].z-1:survey.z
 seaLevel.value=plot?.sea??-2.32
 lightGrid.value.set(x0,z0,cols,rows)
 const span=Math.max(cols,rows)*2+4,horizon=Math.max(3.01,seaLevel.value+3.01),low=Math.min((plot?.base??-7)-.2,seaLevel.value-4.32)
 region.value.set(x0+cols,z0+rows,span)
 altitude.value.set(low,horizon-low)
 lightCam.left=lightCam.bottom=-span*.5;lightCam.right=lightCam.top=span*.5;lightCam.far=horizon-low
 lightCam.position.set(x0+cols,horizon,z0+rows);lightCam.lookAt(x0+cols,low,z0+rows);lightCam.updateProjectionMatrix()
 model=new T.Group();scene.add(model);roof=new T.Group();model.add(roof);upper=new T.Group();model.add(upper);glows=new T.Group();scene.add(glows);road=null
 upperFX=new T.Group();roofFX=new T.Group();glows.add(upperFX,roofFX)
 layerPoints=[]
 glows.userData.lamps=[]
 glows.userData.switches=[]
 lights=[];colors=[];un.scene.value=full
 function point(x,y,z,c,r,p){
 lights.push(new T.Vector4(x,y,z,r))
 colors.push(new T.Color('#'+c).multiplyScalar(p*1.92))
 }
 let batches=new Map()
 const books=full&&usePages&&texture===surface?new Map():null
 layers=new Map()
 const rootKey=nodes.at(-1)?.key
 const upperRoots=nodes.filter(n=>(n.id==='inn_upper'||n.id==='loft_storey'&&n.params?.level>1)&&n.key!==rootKey).map(n=>n.key)
 const roofRoots=nodes.filter(n=>n.key!==rootKey&&(roofs.has(n.id)||['deck_package','roof_spine','flue_vent','roof_door','junction_lines','fire_ladder'].includes(n.id))).map(n=>n.key)
 for(let {x,y,z,a,params,model:g,id,key:nodeKey} of nodes){
 if(!neutral&&!g.sway&&['feather_palm','sea_grape','fountain_grass','buttonwood','coral_verbena','paradise_bloom','cape_pine','cape_yucca','cape_sage','cape_oats','yucca_panicle','dune_mat','dune_flower','turn_rosette','loft_planter'].includes(id)){
  const factor=({feather_palm:.094,sea_grape:.057,buttonwood:.016,paradise_bloom:.021,coral_verbena:.014,fountain_grass:.044,cape_pine:.068,cape_yucca:.034,cape_sage:.032,cape_oats:.041,yucca_panicle:.034,dune_mat:.012,dune_flower:.034,turn_rosette:.033,loft_planter:.018})[id]
  const h=params.height||(params.width||params.size||.62)*.55
  g.sway=Float32Array.from({length:g.pos.length/3},(_,i)=>factor*Math.min(1.2,Math.max(0,g.pos[3*i+1]/h))**1.72)
 }
 const onRoof=roofRoots.some(k=>nodeKey===k||nodeKey?.startsWith(k+'.'))
 const onUpper=!onRoof&&upperRoots.some(k=>nodeKey===k||nodeKey?.startsWith(k+'.'))
 layers.set(nodeKey,onRoof?roof:onUpper?upper:model)
 const cs=Math.cos(a),sn=Math.sin(a)
 const place=(l)=>[x+l.x*cs+l.z*sn,y+l.y,z+l.z*cs-l.x*sn]

 if(!neutral){
 const playBulb=id==='garage_store'?[2.48,.23]:id==='loft_home_lamp'?[1.283,.33]:id==='inn_nightstand'?[.642,0]:id==='inn_sconce'?[.338,.235]:null
 const bulbs=playBulb&&full&&!g.lights.length?[{x:0,y:playBulb[0],z:playBulb[1],size:1.83,color:'ffce8e',power:.57}]:g.lights
 for(let l of bulbs){
 const fx=onUpper?upperFX:onRoof?roofFX:glows
 const first=lights.length,offset=fx.userData.bulb?.p.length/3||0
 let [i,j,k]=place(l);point(i,j,k,l.color,l.size,l.power)
 const tag=drift.get(nodeKey)
 if(tag!=null)glows.userData.lamps.push({source:new V(i,j,k),index:lights.length-1,mount:-tag-3})
 if(onUpper||onRoof)layerPoints.push([onRoof?roofFX:upperFX,colors.at(-1),colors.at(-1).clone()])
 sprite(onUpper?upperFX:onRoof?roofFX:glows,i,j,k,l.size,l.size,'#'+l.color,l.power,false,0,drift.get(nodeKey))
 if(id==='boulevard_lamp')point(i,1.096,k,l.color,4.06,.659)
 glows.userData.switches.push({key:nodeKey,parent:fx,offset,first,end:lights.length,power:l.power})
 }
 if(id==='feather_palm'&&x<19&&z<26.5)point(x+1,y+5.57,z+.91,'81afbc',3.85,.39)
 if(id==='coast_convertible'&&full){point(x-3.44,.375,z+.253,'ffce8b',2.42,1.14);point(x+.1,3.51,z+1.16,'ffecce',4.8,.73)}
 if(id==='palm_inn'){
  point(x-3.52,3.69,z-5.1,'ffad79',5.32,.78)
  point(x+3.38,4.67,z-5.25,'fee1ad',5.69,.76)
  point(x,7.65,z-4.965,'ff8a5e',4.87,.973)
  point(x-4.14,6.85,z+5.42,'75cae6',5.652,.934)
 }
 if(id==='bay_site'){point(x+3.492,y+6.892,z+1.846,'aacdff',7.44,1.18);point(x-4.125,4.423,z-1.7,'ffc384',5.643,.775)}
 if(id==='solana_diner'){point(x,5.3,z+5.86,'ff4530',6.05,.79);point(x-1.8,1.68,z+5.573,'ff4524',5.643,1.23);point(x+3,1.395,z+5.3,'ff8765',4.357,.836)}
 if(id==='tidal_records'){point(x,3.68,z+5.18,'36fbeb',6.05,.7);point(x-.767,1.56,z+5.766,'35fdf3',5.481,.875);point(x+4.5,2.01,z+4.23,'35ccff',4.21,.82)}
  for(let s of g.shadows)sprite(onUpper?upperFX:onRoof?roofFX:glows,...place(s),s.w*1.63,s.d*1.73,0,0,true,a)
 }
 const isGroundTile=id.startsWith('tile_')
 const deck=full&&!neutral&&onRoof?roofDeck(id,g):null
 for(let part of g.parts){
 let key=full&&(isGroundTile||part.role==='sediment')&&part.surface==='stone'&&g.vertexColor?'bank':full&&part.surface?part.surface:part.color==="#94d6ee"?"glass":full&&["reef_knuckle","sea_window","cape_outcrop","cape_tidepool","cape_banks","riprap_stone","rock_apron","mole_riprap","shell_bank","cape_sand"].includes(id)?"stone":full&&!part.texture&&['terrazzo_walk','quay_walk','west_plaza','palm_court','kerb_stone','tactile_pad'].includes(id)?"paving":part.texture||(full&&['boulevard_base','crosswalk','reflective_divider','curb_parking','lane_turn'].includes(id)?'road':'base')
 if(deck?.parts.has(part))key='roofDeck'
 // Use the same wet surface on both sides of the road joint.
 if(full&&id==='turn_quay'&&part.color==='#374257')key='road'
 const isTerrain=isGroundTile
 const cluster=full&&!neutral&&!part.texture?(Math.floor((x+36)/12)+'.'+Math.floor((z+26)/12)+':'):''
 const shoal=full&&!neutral&&id==='lagoon_fish'&&!drift.has(nodeKey)
 const live=full&&!neutral&&(shoal||key==='glass'||key==='water'||key==='waterline'||drift.has(nodeKey)||hasWind(g,part))
 const marine=live&&(id==='sea_ribbon'||id==='ulva_frond'||id==='lagoon_fish')
 const mount=drift.get(nodeKey),line=id==='berthed_launch'&&mount!=null
 const leafKey=full&&!neutral&&part.leaf?nodeKey+'|'+part.leaf.entry[0]:null
 const prefix=(leafKey?leafKey+'|'+part.leaf.move.join(',')+':':'')+(onRoof?'roof:':onUpper?'upper:':isTerrain?'terrain:':'')+cluster+(shoal?'fish:'+nodeKey+':':marine?'marine:':live?'live:':'')+(mount!=null?mount+(line?'line:':':'):'')
 let k=prefix+key
 if(books&&key.startsWith('print')){
  k=printGroup(books,prefix,key)
  key='inkPage'
 }
 if(!batches.has(k))batches.set(k,{key,leafKey,onRoof,onUpper,isTerrain,live,marine,fish:shoal?{key:nodeKey,x,y,z,a,...params}:null,mount,line,parts:[],count:0,spans:[]})
 const batch=batches.get(k)
 batch.parts.push({g,part,cs,sn,x,deck:key==='roofDeck'?deck:null,finish:finishFor(id,part,onRoof),y:key==='road'&&id==='turn_quay'?y+.0009:y,z,tag:mount,line,staticWater:!full&&id.startsWith("tile_")})
 batch.count+=part.count
 const tail=batch.spans.at(-1)
 if(tail&&tail[1]===nodeKey)tail[0]=batch.count
 else batch.spans.push([batch.count,nodeKey])
 }
 }
 if(full&&!neutral)batches=pageMeshes(batches)
 if(!neutral)for(const parent of [glows,roofFX,upperFX])flushGlows(parent)
  if(!full&&!neutral){const strength=lights.length>4?.27:1;point(2,5,4,'fff0df',6,.91*strength);point(-4,3,-2,'8abbff',6,.75*strength)}
 if(!lights.length){lights.push(new T.Vector4(2,4,3,7));colors.push(new T.Color(1,1,1))}
 // For each 2m cell retain the twenty strongest local lights at its centre.
 let local=null
 if(lights.length>24){
   // The grid covers the entire water and land footprint at two metre spacing.
   const grid=new Uint16Array(20*cols*rows*7)
   const weighted=lights.map((l,i)=>({l,i,gain:Math.max(colors[i].r,colors[i].g,colors[i].b),s:0}))
   const active=[]
   for(let cell=0;cell<cols*rows*7;cell++){
     const x=(cell%cols)*2+x0+1,z=(Math.floor(cell/cols)%rows)*2+z0+1,y=Math.floor(cell/(cols*rows))*2-1
     active.length=0
     for(const q of weighted){
       const l=q.l,d=(x-l.x)**2+(y-l.y)**2+(z-l.z)**2
       if(d>(l.w*2.39+1.74)**2)continue
       q.s=q.gain/(1+4.3*d/(l.w*l.w))**2
       active.push(q)
     }
     if(active.length>1)active.sort((a,b)=>b.s-a.s)
     for(let j=0;j<Math.min(20,active.length);j++)grid[cell*20+j]=active[j].i+1
   }
   const packed=new Float32Array(grid.length*8)
   const moving=new Set(glows.userData.lamps.map(l=>l.index))
   for(let k=0;k<grid.length;k++){
    const i=grid[k]-1
    if(i<0)continue
    lights[i].toArray(packed,k*8)
    if(moving.has(i))packed[k*8+3]=-1-i
    colors[i].toArray(packed,k*8+4)
   }
   local=new T.DataTexture(packed,cols*40,rows*7,T.RGBAFormat,T.FloatType);local.needsUpdate=true
   local.userData.refresh=table=>{
    for(let k=0;k<grid.length;k++){
     const j=grid[k]-1
     if(j<0)continue
     packed[k*8+4]=table[j*8+4]
     packed[k*8+5]=table[j*8+5]
     packed[k*8+6]=table[j*8+6]
    }
    local.needsUpdate=true
   }
 }
 const table=new Float32Array(8*lights.length)
 for(let i=0;i<lights.length;i++){lights[i].toArray(table,8*i);colors[i].toArray(table,8*i+4)}
 const lampTable=new T.DataTexture(table,2,lights.length,T.RGBAFormat,T.FloatType)
 lampTable.needsUpdate=true
 uniforms={...sun.uniforms,bayCity,windTime,seaTime,seaLevel,hullTable,region,altitude,lightGrid,roofLevel,roofMap:{value:roofMap.texture},shoreContact:{value:shoreContact},passFloor,passCeiling,leafGain,submerged:{value:submerged.texture},subDepth:{value:submerged.depthTexture},clipZ,bedFrame:bedView.vp,reuseBed:bedView.repeat,streetFrame:streetView.vp,seaFrame:seaView.vp,reuseStreet:streetView.repeat,reuseSea:seaView.repeat,seaMirror:{value:seaMirror.texture},lampTable:{value:lampTable},nearby:{value:local},localLights:{value:!!local},traveling:{value:false},lightLimit:{value:local?20:lights.length},shoals:{value:shoals.texture},heights:{value:heights.texture},district:{value:full},districtLot:{value:full&&!plot},studio:{value:new V(...lighting)},res:un.res,mode:{value:neutral?2:0},mirrorTex:{value:mirror.texture},wet:un.amount}
 const phases=new Map(),proxyScratch={}
 let replaced=0,reused=0,drawOrder=0,deckMin=Infinity,deckMax=-Infinity
 for(const [k,batch] of batches){
 const {key,onRoof,onUpper,isTerrain,parts,count,spans}=batch
 const old=previous?.batches?.get(k)
 let object
 if(old&&unchanged(old.parts,parts)){
  object=old.object
  Object.assign(object.material.uniforms,uniforms)
  reused++
 }else{
 const page=key==='inkPage'?printPage(parts):null
 const geo=uploadParts(parts,count,page?.inks)
 replaced++
 let defines={},art=null,printing=null
 if(page){art=page.art;defines.SHEET=1}
 if(key.startsWith('print')){
 // Every enamel sign has one background and one ink. Interpolate them using a
 // one-channel coverage texture. RGBA is still supported for imported artwork.
 const {size,data,ink,paper}=texture===surface?surface(key,true):texture(key)
 if(ink&&paper&&data.byteLength===size*size){
  art=new T.DataTexture(data,size,size,T.RedFormat)
  defines.INK=1;printing={letter:{value:new V(...ink)},paper:{value:new V(...paper)}}
 }else{
  art=new T.DataTexture(data,size,size)
  defines.LETTER=1
 }
 art.needsUpdate=true;art.generateMipmaps=true;art.minFilter=T.LinearMipmapLinearFilter;art.magFilter=T.LinearFilter;art.anisotropy=8
 }
 // A single turn can reveal several large sign arrays at once. Send
 // new pages and generate their mip chains during assembly, not on the
 // first frame that sees them. Reused district pages skip this branch.
 if(art&&showingDistrict&&motionMode)renderer.initTexture(art)
 const groundFinish=['stone','bank','paving','road','roofDeck'].indexOf(key)+1
 if(key==='roofDeck')defines.ROOF_DECK=1
 if(groundFinish)defines.GROUND=1
 if(key==='water')defines.WATER=1
 if(key==='glass')defines.GLASS=1
 if(!geo.attributes.sway&&key!=='water'){
  defines.RIGID=1
  if(!page&&!key.startsWith('print')&&key!=='roofDeck'&&!geo.attributes.uv.array.some((v,i)=>!(i&1)&&v>=1.5)){
   defines.PLAIN=1
   geo.deleteAttribute('uv')
  }
 }
 // A real cutout still needs alpha testing. Keep ordinary leaves on
 // the early depth path even though they carry wind UVs.
 if(full&&!neutral&&key==='base'&&geo.attributes.sway&&!geo.attributes.uv.array.some((v,i)=>!(i&1)&&v>3.42))defines.SOLID_LEAVES=1
 const coarse=motionMode&&full&&!isTerrain&&!onRoof&&!batch.leafKey&&!batch.fish&&(key==='base'||key==='stone')?motionProxy(geo,batch.linked,proxyScratch):null
 object=new T.Mesh(geo,new T.ShaderMaterial({transparent:key==='glass',depthWrite:key!=='glass',uniforms:{...uniforms,...printing,groundFinish:{value:groundFinish},reflectedStep:{value:0},art:{value:art}},defines,vertexShader:vert,fragmentShader:frag}))
 object.userData.street=groundFinish===3||groundFinish===4
 if(!art&&key!=='glass')object.userData.pipeline=Object.keys(defines).join('|')+':'+groundFinish+':'
 if(batch.fish)object.userData.fish=swimmer(object,batch.fish)
 if(coarse){object.userData.coarse=coarse;object.userData.fine=geo}
 }
 // Include displacement at the coarsest existing motion grid. Leave
 // hinged, skinned and floating objects to their own changing bounds.
 if(full&&!neutral&&!batch.leafKey&&!batch.fish&&batch.mount==null&&!object.userData.fixedBounds){
  const g=object.geometry
  if(!g.boundingBox)g.computeBoundingBox()
  if(key==='base'&&object.material.defines.PLAIN&&!onRoof&&!onUpper&&!isTerrain&&!batch.live&&g.boundingBox.max.y-g.boundingBox.min.y>1.12){
   object.userData.solid=g
   object.userData.walls=wallPlanes(g)
  }
  const pad=(batch.live||g.attributes.sway) ? .8 : .075
  object.userData.fixedBounds=g.boundingBox.clone().expandByScalar(pad)
  object.matrixAutoUpdate=false
  if(!plot){
   segments(g,pad)
   if(object.userData.coarse)segments(object.userData.coarse,pad)
  }
 }
 batch.object=object
 if(batch.leafKey)object.userData.hinge={id:batch.leafKey,move:parts[0].part.leaf.move}
 // An edited batch receives a new material ID. Preserve the recipe's
 // opaque ordering so moving it back and forth never changes which of
 // two coplanar surfaces wins the depth test. Keep glass depth-sorted.
 if(!object.material.transparent)object.renderOrder=++drawOrder
 if(object.userData.pipeline){
  const pipe=object.userData.pipeline
  if(!phases.has(pipe))phases.set(pipe,key==='water'?100000:drawOrder)
  object.userData.stage=phases.get(pipe)+drawOrder*.00001
 }
 if(object.userData.coarse){
  const link=object.userData.link=batch.linked
  if(link){
   link.bounds.union(object.geometry.boundingBox)
   for(let j=0;j<5;j++)link.sizes[j]+=object.userData.coarse.userData.sizes[j]
  }
  reflectionList.push(object)
 }
 if(batch.mount!=null){
  object.userData.mount=-batch.mount-3
  object.userData.cable=batch.line
  mobile.push(object)
 }
 if(object.userData.fish)school.push(object.userData.fish)
 object.userData.spans=spans
 object.layers.enable(batch.live?4:3)
 if(isTerrain)object.layers.enable(1)
 if(full&&!neutral&&onRoof&&key!=='glass'){
  object.layers.enable(7)
  if(!object.geometry.boundingBox)object.geometry.computeBoundingBox()
  const bounds=object.geometry.boundingBox
  deckMin=Math.min(deckMin,bounds.min.y);deckMax=Math.max(deckMax,bounds.max.y)
 }
 if(full&&!neutral&&key!=='water'&&key!=='waterline'&&key!=='glass')object.layers.enable(5)
 if(full&&!neutral&&key!=='water'&&key!=='waterline'&&key!=='glass'&&!onRoof&&!onUpper){
  if(!object.geometry.boundingBox)object.geometry.computeBoundingBox()
  object.layers.disable(2);object.layers.disable(6)
  if(object.geometry.boundingBox.min.y<seaLevel.value+.415){
   if(!plot&&key!=='waterline')bedSlice(object,seaLevel.value)
   object.layers.enable(batch.marine?6:2)
   if(batch.marine)belowWater.push(object)
  }
 }
 if(full&&!neutral&&!plot&&object!==old?.object&&key!=='inkPage'&&!key.startsWith('print')){
  releaseUploadedPage(object,parts,count,batch.linked)
 }
 if(key==='road'||key==='paving'||key==='water'){if(!road){road=new T.Group();scene.add(road)}road.add(object)}else (onRoof?roof:onUpper?upper:model).add(object)
 }
 if(full&&!neutral){
  sun.change()
  for(const m of palettes.values())m.dispose()
  palettes.clear()
 }
 if(previous)dispose([previous.model,previous.road,previous.glows],previous.uniforms)
 if(full&&!neutral){
 // The first drifting label and window use a different vertex layout
 // from fixed shop signs. Prime their actual driver pipelines before
 // play. Linking alone can still leave a long stall on the first draw.
 if(!previous&&motionMode&&mobile.length){
  const first=new Map()
  for(const m of mobile){
   const d=m.material.defines,key=d.SHEET?'ink':d.GLASS?'glass':null
   if(key&&(!first.has(key)||m.geometry.index.count<first.get(key).geometry.index.count))first.set(key,m)
  }
  if(first.size){
   const test=new T.Scene(),dst=new T.WebGLRenderTarget(2,2),out=renderer.getRenderTarget()
   for(const m of first.values()){
    const mesh=new T.Mesh(m.geometry,m.material)
    mesh.frustumCulled=false;test.add(mesh)
   }
   renderer.setRenderTarget(dst)
   try{renderer.render(test,camera)}
   finally{renderer.setRenderTarget(out);dst.dispose()}
  }
 }
 if(deckMax>deckMin){
  deckCam.left=deckCam.bottom=-span*.5;deckCam.top=deckCam.right=span*.5
  deckCam.near=.01;deckCam.far=deckMax-deckMin+2
  deckCam.position.set(region.value.x,deckMax+1,region.value.y)
  deckCam.lookAt(region.value.x,deckMin,region.value.y);deckCam.updateProjectionMatrix()
  roofLevel.value.set(deckMin-1,deckCam.far)
  scene.overrideMaterial=deckElev
  renderer.setClearColor(0x000000);renderer.setRenderTarget(roofMap)
  renderer.render(scene,deckCam)
 }
 glows.visible=false;roof.visible=upper.visible=false;scene.overrideMaterial=elev
 const tidalSurface=road?.children.filter(o=>o.material.defines.WATER)||[]
 if(tidalSurface.length){
  const cuts=[]
  for(const {object,key,onRoof,onUpper} of batches.values()){
   if(onRoof||onUpper||key==='waterline'||key==='water'||key==='glass')continue
   const g=object.geometry,b=g.boundingBox
   if(b&&b.min.y<seaLevel.value+tideCut&&b.max.y>seaLevel.value-tideCut)cuts.push(g)
  }
  const loc=[region.value.x,region.value.y,span,seaLevel.value].join('/')
  if(loc!==cutKey||cuts.length!==cutSources.length||cuts.some((g,i)=>g!==cutSources[i])){
   if(loc!==cutKey)waterMemo=new WeakMap()
   const data=waterLines(cuts,{x:region.value.x,z:region.value.y,span,sea:seaLevel.value,size:coastSize},waterMemo)
   waveMask.update(data,span)
   cutKey=loc;cutSources=cuts
  }
 }
 for(let o of tidalSurface)o.visible=false
 for(let mesh of model.children)if(mesh.material?.defines.GLASS)mesh.visible=false
 renderer.setClearColor(0x000000);renderer.setRenderTarget(heights);renderer.render(scene,lightCam)
 // Ignore overhanging decks, canopy and fishing lines when computing breaking surf.
 lightCam.near=horizon-seaLevel.value-.386;lightCam.updateProjectionMatrix()
 renderer.setRenderTarget(shoals);renderer.render(scene,lightCam);renderer.setRenderTarget(null)
 lightCam.near=.01;lightCam.updateProjectionMatrix()
 for(let mesh of model.children)mesh.visible=true
 for(let o of tidalSurface)o.visible=true
 roof.visible=upper.visible=glows.visible=true;scene.overrideMaterial=null
 if(tidalSurface.length&&!axon){
  road.userData.seascape=openWater(tidalSurface[0],nodes,x0,z0,cols*2,rows*2,seaLevel.value)
  road.userData.seascape.renderOrder=drawOrder+1
  road.userData.seascape.layers.enable(4)
  if(!plot)road.userData.wet=waterCrossing(nodes,x0,z0,cols,rows)
  road.userData.isPlot=!!plot
  road.add(road.userData.seascape)
 }
 }
 dirty=true
 const bounds=new T.Box3().setFromObject(model,!showingDistrict)
 // The distant water skirt is hidden in high aerial shots. Record the
 // highest point of the real world (including elevated free plots).
 let peak=Math.max(bounds.max.y,seaLevel.value)
 if(showingDistrict&&road)for(const m of road.children){
  if(!m.geometry.boundingBox)m.geometry.computeBoundingBox()
  peak=Math.max(peak,m.geometry.boundingBox.max.y)
 }
 if(showingDistrict)districtCache={peak,batches,reused,replaced,nodes,bounds,model,roof,road,upper,glows,roofFX,upperFX,layerPoints,lights,colors,uniforms,layers}
 return bounds
 }
 // Hover previews are drawn only on the main target. They never enter the
 // selectable tree, the water reflection captures or the saved model list.
 let preview=null
 const ghostTint={value:new V(.16,.884,.724)}
 function previewModel(nodes){
  if(preview){
   preview.traverse(t=>{t.geometry?.dispose();t.material?.dispose()})
   preview.removeFromParent();preview=null;dirty=true
  }
  if(!nodes?.length)return
  let size=0,count=0
  for(const {model:g} of nodes){size+=g.pos.length;count+=g.indices.length}
  const P=new Float32Array(size),I=new Uint32Array(count)
  let i=0,j=0,r=.126
  for(const {x,y,z,a,model:g} of nodes){
   const c=Math.cos(a),s=Math.sin(a),n=i/3
   for(let t=0;t<g.pos.length;t+=3){
    const X=x+g.pos[t]*c+g.pos[t+2]*s,Z=z+g.pos[t+2]*c-g.pos[t]*s
    r=Math.max(r,Math.abs(X),Math.abs(Z))
    P[i++]=X;P[i++]=y+g.pos[t+1];P[i++]=Z
   }
   for(const k of g.indices)I[j++]=n+k
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(P,3))
  geo.setIndex(new T.BufferAttribute(I,1))
  const mat=new T.ShaderMaterial({
   uniforms:{tint:ghostTint},
   vertexShader:'varying vec3 p;void main(){p=(modelViewMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*vec4(p,1.);}',
   fragmentShader:'uniform vec3 tint;varying vec3 p;void main(){vec3 N=normalize(cross(dFdx(p),dFdy(p)));float rim=pow(1.-min(1.,abs(dot(N,normalize(p)))),2.);float l=.61+.36*abs(dot(normalize(vec3(.35,.78,.45)),N));gl_FragColor=vec4(tint*(l+.43*rim),.49+.41*rim);}',
   transparent:true,depthWrite:true,side:T.FrontSide
  })
  preview=new T.Group();preview.visible=false
  const outline=new T.Mesh(geo,mat)
  outline.renderOrder=47
  preview.add(outline)
  const a=Math.min(1.74,Math.max(.1,r*.98))
  const pts=[],V3=(x,z)=>new V(x*a,.019,z*a)
  for(let i=0;i<=40;i++)pts.push(V3(Math.sin(i*Math.PI/20),Math.cos(i*Math.PI/20)))
  pts.push(V3(0,1.43),V3(-.164,1.181),V3(0,1.43),V3(.164,1.181))
  const loop=new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0x99ffe2,transparent:true,opacity:.95,depthTest:false,depthWrite:false}))
  loop.renderOrder=49;preview.add(loop)
  preview.traverse(m=>m.layers.enable(4))
 }
 function previewAt(pose,warn=false){
  if(!preview)return
  preview.visible=!!pose
  if(pose){
   preview.position.set(pose.x,pose.y,pose.z);preview.rotation.y=pose.yaw
   if(warn)ghostTint.value.set(1,.51,.24);else ghostTint.value.set(.173,.941,.782)
   preview.children[1].material.color.setHex(warn?0xffb26a:0x94ffde)
  }
  dirty=true
 }
 // Queue scene programs just once. The GPU can be linking while workers
 // generate recipes. These meshes never receive geometry from the district.
 let warm=null
 function precook(){
  if(warm)return warm
  if(neutral||axon||typeof renderer.compileAsync!=='function'||new URLSearchParams(location.search).get('warm')==='0')return Promise.resolve()
  const offscreen=new T.Scene(),screen=new T.Scene(),jobs=[]
  const request=(group,material)=>group.add(new T.Mesh(quad.geometry,material))
  request(screen,final);request(offscreen,sweepMaterial)
  for(const m of [bright,elev,marker,copyOpaque,stretch])request(offscreen,m)
  for(const defines of [{},{SOLID_LEAVES:1,UNCLIPPED:1},{WATER:1,UNCLIPPED:1},{RIGID:1,PLAIN:1,UNCLIPPED:1},{GROUND:1,RIGID:1,PLAIN:1,UNCLIPPED:1},{RIGID:1,PLAIN:1},{GROUND:1,RIGID:1,PLAIN:1},usePages?{SHEET:1}:{INK:1},
     usePages?{SHEET:1,RIGID:1}:{INK:1,RIGID:1},{GLASS:1},{GLASS:1,RIGID:1,PLAIN:1},
     {WATER:1},{ROOF_DECK:1,GROUND:1,RIGID:1}]){
   request(offscreen,new T.ShaderMaterial({defines,transparent:!!defines.GLASS,depthWrite:!defines.GLASS,vertexShader:vert,fragmentShader:frag}))
  }
  const out=renderer.getRenderTarget()
  try{
   renderer.setRenderTarget(heights)
   jobs.push(renderer.compileAsync(offscreen,camera))
   renderer.setRenderTarget(null)
   jobs.push(renderer.compileAsync(screen,ortho))
  }catch(e){console.warn('改为随场景加载材质',e)}
  finally{renderer.setRenderTarget(out)}
  warm=Promise.allSettled(jobs).then(()=>{})
  return warm
 }
 let lastFrame=null
 function photo(w,h){
  if(!lastFrame)throw Error('请等待首帧绘制')
  const cw=target.width,ch=target.height,screen=screenPlan
  const hidden=[un.gridOverlay,un.hasInk,un.highlighted,un.showWalk]
  const values=hidden.map(u=>u.value),ghost=preview?.visible
  const {t,rain,wind,tide}=lastFrame
  try{
   for(const u of hidden)u.value=false
   if(preview)preview.visible=false
   size(w,h);draw(t,true,rain,wind,tide)
   if(renderer.getContext().isContextLost())throw Error('显卡暂时不可用')
   // The bitmap is snapshotted synchronously before WebGL is resized.
   return new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  }finally{
   hidden.forEach((u,i)=>u.value=values[i])
   if(preview)preview.visible=ghost
   size(cw,ch,screen);draw(t,true,rain,wind,tide)
  }
 }
 function draw(t=0,update=false,rain=1,wind=false,tide=false){
 lastFrame={t,rain,wind,tide}
 // Sub-millimetre trims otherwise share one depth value when the
 // camera can see the whole bay. Tighten only the empty space above
 // the tallest object. Keep the caller's projection intact for input.
 const near=camera.near
 const gap=showingDistrict&&!axon&&!preview?.visible?camera.position.y-districtCache.peak-3:0
 const above=Math.min(gap*.12,12,camera.far*.08)
 if(above<=near)return drawFrame(t,update,rain,wind,tide)
 camera.near=above;camera.updateProjectionMatrix()
 try{return drawFrame(t,update,rain,wind,tide)}
 finally{camera.near=near;camera.updateProjectionMatrix()}
 }
 function drawFrame(t,update,rain,wind,tide){
 renderer.info.reset()
 if(neutral){renderer.setClearColor(alpha?0:0x515151,alpha?0:1);renderer.render(scene,camera);return}
 if(road?.userData.seascape){
  const h=camera.position.y-seaLevel.value
  road.userData.seascape.visible=showingDistrict&&!un.gridOverlay.value&&h>.075&&(un.cinematic.value||h<12.98)&&(!road.userData.isPlot||walk)
 }
 camera.updateMatrixWorld()
 const now=performance.now(),shifted=!fixedView.equals(camera.matrixWorld)||!fixedProjection.equals(camera.projectionMatrix)
 const fast=motionMode&&!capture&&shifted&&now-lastMotion<430&&reflectionList.length>0
 if(uniforms?.traveling)uniforms.traveling.value=fast&&walk
 if(shifted)lastMotion=now
 const stableEye=walk&&battle?.gun.scene.visible&&screenPlan&&target.width*target.height<8500000&&
   !capture&&fixedProjection.equals(camera.projectionMatrix)&&turnDir.setFromMatrixPosition(fixedView).equals(camera.position)&&
   rain===un.amount.value&&camera.position.y>seaLevel.value+.6&&!un.highlighted.value&&!un.gridOverlay.value&&!preview?.visible
 const pan=stableEye?-turnDir.setFromMatrixColumn(camera.matrixWorld,2).dot(sweepCorner.setFromMatrixColumn(fixedView,0)):0
 const drift=stableEye?turnDir.dot(priorDir.setFromMatrixColumn(fixedView,2)):0
 const reuseWindow=stableEye&&t>=sweepTime&&t-sweepTime<.099&&sweepEye.equals(camera.position)
 const replay=reuseWindow&&drift>.97&&insideView()
 // Skip the expanded render on turns too big to serve a second frame.
 // Idle input gaps are allowed to use the last valid frame, without
 // postponing the first full-resolution still after the window expires.
 const spin=replay||fast&&stableEye&&drift>.977&&Math.abs(turnDir.y-priorDir.y)<.065
 const moved=capture||shifted||rain!==un.amount.value||pending()||(!spin&&sweepTime>=0)
 if(!spin)sweepTime=-100
 if(moved)refine=fast?now+115:-1
 if(moved){
  fixedView.copy(camera.matrixWorld);fixedProjection.copy(camera.projectionMatrix)
  ready=false;capture=false
 }
 const changed=update||dirty||moved
 if(changed||wind||tide){
 if(replay){
  fastFrames++
  // Put the mirror refresh before the next full street pass. Use the
  // current eye and the same guard band as the background, so reflectedUV
  // can map to the real camera guaranteed by mirroredView.refresh.
  // Move the costly mirror passes onto the last reprojected frame.
  // Use the predicted next view only for those passes. The existing
  // angle, position and crop checks still reject a wrong prediction.
  if(road&&shifted&&Math.abs(pan)>.011&&drift>.977){
   // Spread the two mirrors across separate light frames when the
   // guard can serve more than one. On a flick the next move may
   // consume it entirely, even if the last lead was close to this eye.
   const last=t-sweepTime>.079||!insideView(Math.asin(pan))
   const flick=Math.abs(pan)>.094
   const street=last&&streetView.advance(flick)
   const sea=!earlySea&&(last||!insideView(2*Math.asin(pan)))&&seaView.advance(flick)
   if(street||sea){
    if(sea)earlySea=true
    widenView(t,pan,false,last?1:2)
    cameraCrop.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    if(street)streetView.refresh(true,true,0,true)
    if(sea)seaView.refresh(true,true,seaLevel.value,true)
    glows.visible=false
    try{drawMirrors(street,sea,true)}finally{glows.visible=true}
   }
  }
  liveForeground(true)
 }else{
 if(spin)widenView(t,pan)
 if(showingDistrict){
  sun.update(scene,region.value,seaLevel.value,lightGrid.value,!!road?.children.some(m=>m.material?.defines.WATER))
  lampGain.value=1.-sun.uniforms.day.value*.612
 }
 seaTime.value=t
 if((moved||tide)&&showingDistrict)for(const f of school){
  let probes=shoalPoints.get(f)
  if(!probes&&surfaceAt){
   const {x,z}=f
   probes=[[x,z],[x+.116,z],[x-.116,z],[x,z+.116],[x,z-.116]].map(([a,b])=>surfaceAt(a,b))
   shoalPoints.set(f,probes)
  }
  const surface=probes?.[0]?.length?Math.min(...probes.map(q=>probeWave(q,t))):0
  f.pose(t,seaLevel.value,camera.position,highlight,surface)
 }
 if(showingDistrict&&moorings.groups.length){
  moorings.update(seaLevel.value,t,camera.position,highlight)
  const lamps=glows.userData.lamps
  if(lamps.length){
   const tex=uniforms.lampTable.value
   for(const {source,index,mount} of lamps){
    const v=lights[index],xyz=rayLocation.copy(source).applyMatrix4(moorings.matrices[mount])
    v.set(xyz.x,xyz.y,xyz.z,v.w).toArray(tex.image.data,8*index)
   }
   tex.needsUpdate=true
  }
 }
 if(wind)windTime.value=t
 un.amount.value=rain
 renderer.setClearColor(0x000000)
 if((showingDistrict||road)&&moved)cameraCrop.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
 if(road&&moved){
 reflectionUpdates++
 const frustum=cameraCrop
 road.userData.seascape?.geometry.userData.cropSea(frustum)
 const seesWater=road.children.some(m=>m.visible&&m.material?.defines.WATER&&(m.userData.fixedBounds?frustum.intersectsBox(m.userData.fixedBounds):frustum.intersectsObject(m)))
 marker.uniforms.waterPlane.value=seesWater
 const seesStreet=rain>0&&road.children.some(m=>m.visible&&m.userData.street&&(m.userData.fixedBounds?frustum.intersectsBox(m.userData.fixedBounds):frustum.intersectsObject(m)))
 // Cache opaque surfaces actually seen through the water. Only submerged
 // batches render here. The beauty pass refracts them using its own depth.
 glows.visible=false
 animatedBottom=seesWater&&belowWater.some(m=>frustum.intersectsObject(m)&&m.geometry.boundingBox.distanceToPoint(camera.position)<12)
 // Reproject the submerged pass during an in-place turn. With less than
 // 5 mm eye travel, the original surface ray and depth remain aligned.
 const deepView=camera.position.y>seaLevel.value+2.9
 if(bedView.refresh(seesWater,walk&&!animatedBottom&&fast&&deepView,seaLevel.value)){
  camera.layers.set(2)
  passCeiling.value=seaLevel.value+.396;clipZ.value.set(camera.near,camera.far)
  if(animatedBottom){
   bedBuffer.setSize(submerged.width,submerged.height)
   renderer.setRenderTarget(bedBuffer);renderDistrict()
   replayBed()
  }else{
   camera.layers.enable(6)
   renderer.setRenderTarget(submerged);renderDistrict()
  }
  passCeiling.value=1000;camera.layers.set(0)
 }
 // When the player turns on the spot, both reflection cameras used to
 // expire together. The guarded turn schedules its own early refresh.
 // Never defer a due render or relax the original reprojection tests.
 const split=walk&&fast&&!spin&&seesWater&&seesStreet&&streetView.fresh()&&seaView.fresh()
 const streetUpdate=streetView.refresh(seesStreet,fast,0),seaUpdate=seaView.refresh(seesWater,fast,seaLevel.value,split&&!streetUpdate)
 if(fast)fastFrames++
 if(streetUpdate||seaUpdate)drawMirrors(streetUpdate,seaUpdate,fast)
 glows.visible=true
 }else if(animatedBottom&&tide)replayBed()
 if(un.gridOverlay.value){
  camera.layers.set(1);renderer.setRenderTarget(parcel);renderDistrict();camera.layers.set(0)
 }
 if(spin){
  renderer.setRenderTarget(still)
  motionLevel(1)
  try{renderDistrict()}finally{motionLevel(0)}
  liveForeground(false)
 }else{
 if(preview?.visible)scene.add(preview)
 if(battle)scene.add(battle.field)
 mainLayer(canCache&&(!moved||!shifted&&!fast)&&showingDistrict&&(wind||tide||ready||battle)&&target.width*target.height<(walk&&battle?8500000:5600000),fast)
 if(battle)scene.remove(battle.field)
 if(preview?.visible)scene.remove(preview)
 }
 }
 if(un.highlighted.value){marker.uniforms.unproject.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);mask.setSize(target.width,target.height);renderer.setRenderTarget(mask);renderer.render(selected,camera)}
 quad.material=bright;renderer.setRenderTarget(bloom);renderer.render(post,ortho)
 dirty=false
 }
 un.immersion.value=0
 if(!axon&&surfaceAt&&camera.position.y<seaLevel.value+.289){
  const {x,y,z}=camera.position
  if(!probeAt||probeAt.x!==x||probeAt.z!==z)probeAt={x,z,w:surfaceAt(x,z)}
  if(probeAt.w.length){
   const h=seaLevel.value+probeWave(probeAt.w,t)
   const a=Math.min(1,Math.max(0,(h-y+.041)*10.712))
   un.immersion.value=a*a*(3-2*a)
  }
 }
 un.projectionSpan.value=2/camera.projectionMatrix.elements[5];un.inv.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);un.time.value=t;un.nearZ.value=camera.near;un.farZ.value=camera.far
 // SSAO uses pixel neighbours and depth derivatives. Shading a resampled
 // depth map would introduce horizontal bands on sloping ground. Upscale
 // only the finished colour, keeping the depth and shading grids identical.
 const reduced=un.source.value===tracking.texture
 const px=un.px.value
 if(reduced){
  un.px.value=px*tracking.width/target.width
  un.res.value.set(tracking.width,tracking.height)
 }
 const resolve=reduced||screenPlan!==null
 un.motionAO.value=walk&&fast&&!!battle
 quad.material=final;renderer.setRenderTarget(resolve?graded:null);renderer.render(post,ortho)
 if(rain>0&&showingDistrict&&!un.gridOverlay.value&&!axon&&un.immersion.value<.5){
  renderer.autoClear=false
  try{renderer.render(shower,camera)}finally{renderer.autoClear=true}
 }
 if(reduced){un.px.value=px;un.res.value.set(target.width,target.height)}
 if(battle?.gun.scene.visible){
  renderer.autoClear=false
  try{renderer.clearDepth();renderer.render(battle.gun.scene,battle.gun.lens)}
  finally{renderer.autoClear=true}
 }
 if(resolve){
  quad.material=stretch;renderer.setRenderTarget(null);renderer.render(post,ortho)
 }
 if(fast)lastMovingCost=renderer.info.render.triangles
 }
 function hitPoint(x,y,terrainOnly=false,ignore=null){
 const ray=new T.Raycaster()
 if(terrainOnly)ray.layers.set(1)
 ray.setFromCamera({x,y},camera)
 // Intersect the full mesh at its current pose. Warm renders and
 // exporting still use immutable rest vertices and original indices.
 if(!terrainOnly)for(const m of mobile){
  const matrix=moorings.matrices[m.userData.mount]
  if(m.userData.cable){
   m.userData.rest=m.geometry
   m.geometry=cablePicking(T,m.geometry,matrix)
  }else m.matrixWorld.copy(matrix)
 }
 let hits
 try{hits=ray.intersectObjects(road?[model,road]:[model],true)}
 finally{if(!terrainOnly)for(const m of mobile){
  if(m.userData.cable)m.geometry=m.userData.rest
  else m.matrixWorld.identity()
 }}
 let surfaceHit
 for(const hit of hits){
  if(!hit.object.parent.visible||hit.object.material.defines.GLASS)continue
  const key=hit.object.userData.spans.find(([end])=>hit.faceIndex*3<end)?.[1]
  if(ignore&&key&&(key===ignore||key.startsWith(ignore+'.')))continue
  if(!key)continue
  const info={key,point:hit.point.clone(),distance:hit.distance,water:!!hit.object.material.defines.WATER,up:hit.face?.normal?.y??0}
  // Normal selection can reach a visible shell through the first layer of
  // water. Map tools, snapping, open water and a plain seabed keep their
  // actual surface. Never jump through rock to an object behind it.
  if(terrainOnly||ignore)return info
  if(info.water){surfaceHit??=info;continue}
  if(surfaceHit&&(hit.object.layers.isEnabled(1)||info.distance-surfaceHit.distance>1.52||surfaceHit.point.y-info.point.y>1.18))return surfaceHit
  return info
 }
 return surfaceHit
 }
 const pick=(x,y,terrainOnly=false)=>hitPoint(x,y,terrainOnly)?.key
 // Light, halo and luminous glass are batched independently. Save only the
 // affected vertex ranges, restoring exact original bytes when leaving play.
 const switched=new Map()
 function switchLamp(path,on){
  // The room switch owns ambient and fixed overhead lights. A bedside
  // or outdoor fixture keeps its own switch and saved vertex range.
  const room=path.startsWith('room:'),base=room?path.slice(5):path
  const matches=k=>k===base||k.startsWith(base+'.')&&(!room||/^(diner_pendant|record_pendant|cinema_sconce|beacon_lens)~/.test(k.slice(base.length+1)))
  if(on===!switched.has(path))return
  const table=uniforms.lampTable.value
  if(on){
   for(const restore of switched.get(path))restore()
   switched.delete(path)
  }else{
   const restore=[]
   switched.set(path,restore)
   for(const {key,parent,offset,first,end} of glows.userData.switches){
    if(!matches(key))continue
    const halo=parent.children.find(m=>m.geometry?.attributes.beam)?.geometry.attributes.beam
    if(halo){
     const powers=halo.array.slice(offset*4,offset*4+16)
     restore.push(()=>{halo.array.set(powers,offset*4);halo.needsUpdate=true})
     for(let i=offset;i<offset+4;i++)halo.setW(i,0)
     halo.needsUpdate=true
    }
    for(let i=first;i<end;i++){
     const start=i*8+4,was=table.image.data.slice(start,start+3)
     restore.push(()=>table.image.data.set(was,start))
     table.image.data.fill(0,start,start+3)
    }
   }
   for(const group of [model,roof,upper])for(const m of group.children){
    const geo=m.userData.fine||m.geometry,spans=m.userData.spans
    if(!spans||!geo?.attributes.glow)continue
    const {glow,tint}=geo.attributes
    let start=0
    for(const [end,key] of spans){
     if(matches(key)){
      const idx=geo.index.array,old=[]
      for(let i=start;i<end;i++){
       const v=idx[i]
       if(!(glow.array[v]&1))continue
       old.push([v,...tint.array.subarray(3*v,3*v+3)])
       glow.array[v]--;tint.array.set([49,59,64],3*v)
      }
      if(old.length){
       glow.needsUpdate=tint.needsUpdate=true
       restore.push(()=>{
        for(const [v,r,g,b] of old){glow.array[v]++;tint.array.set([r,g,b],3*v)}
        glow.needsUpdate=tint.needsUpdate=true
       })
      }
     }
     start=end
    }
   }
  }
  uniforms.nearby.value?.userData.refresh(table.image.data)
  table.needsUpdate=true;ready=false;capture=dirty=true
 }
 return {encounter(value){
  battle=value
  sweepTime=-100
  if(!battle)still.setSize(1,1)
  // Keep actors out of the cached opaque district while drawing them
  // against its recovered depth, along with flags and moving traffic.
  battle?.field.traverse(o=>o.layers.enable(4))
  capture=dirty=true;ready=false
 },cinematic(on){un.cinematic.value=on;capture=true},switchLamp,load,size,draw,photo,mark,pending,precook,light(value){sun.set(value);capture=dirty=true},camera,hitPoint,ink,paths,previewModel,previewAt,doorChanged(){ready=false;capture=dirty=true},walking(value){walk=value;capture=dirty=true},stats:()=>({sampleWidth:target.width,sampleHeight:target.height,shadows:sun.passes(),reused:districtCache?.reused,replaced:districtCache?.replaced,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,cached:cacheUsed,sweeps,passes:reflectionUpdates,roadPasses:streetView.count(),waterPasses:seaView.count(),bottomPasses,fastFrames,lastMovingCost,memory:renderer.info.memory}),terrain(show,x,z){
  if(show===un.gridOverlay.value&&x===un.parcelAt.value.x&&z===un.parcelAt.value.y)return
  un.gridOverlay.value=show;un.parcelAt.value.set(x,z)
  if(show)parcel.setSize(un.res.value.x,un.res.value.y)
  dirty=true
 },foliage(value){leafGain.value=value;capture=dirty=true},studio(arr){uniforms.studio.value.set(...arr);capture=dirty=true},model:()=>model,pick,cover(hidden,lower=false){if(roof.visible===hidden||upper.visible===lower){capture=true;sun.change()}roofFX.visible=roof.visible=!hidden;upperFX.visible=upper.visible=!lower
 syncMask()
 let refresh=false
 for(const [fx,c,value] of layerPoints){
  if(fx.visible===!!(c.r+c.g+c.b))continue
  fx.visible?c.copy(value):c.setRGB(0,0,0)
  c.toArray(uniforms.lampTable.value.image.data,colors.indexOf(c)*8+4)
  refresh=true
 }
 if(refresh){uniforms.nearby.value?.userData.refresh(uniforms.lampTable.value.image.data);uniforms.lampTable.value.needsUpdate=true}
 dirty=true}}
}
