// Directions point from the lot towards the sun. Colours are chosen for the
// scene's display-referred material shader. The survey never depends on a sky.
export const skies={
 night:{name:'夜景',ray:[-.52,.8,.44],tint:[.65,.75,1],fill:[.42,.54,.75],zenith:[.11,.15,.235],haze:[.285,.25,.36],day:0},
 morning:{name:'晨光',ray:[.665,.513,.546],tint:[1.13,.876,.623],fill:[.696,.778,.901],zenith:[.195,.489,.742],haze:[.945,.846,.745],day:.95},
 noon:{name:'日照',ray:[-.335,.958,.295],tint:[1.11,1.064,.956],fill:[.747,.83,.907],zenith:[.095,.411,.717],haze:[.754,.885,.98],day:1},
 dusk:{name:'晚霞',ray:[-.553,.208,-.827],tint:[1.36,.672,.314],fill:[.618,.647,.8],zenith:[.159,.238,.498],haze:[.936,.523,.394],day:.71}
}
export function connectSky(el,view,redraw){
 for(const [k,{name}] of Object.entries(skies))el.add(new Option(name,k))
 const value=new URLSearchParams(location.search).get('sky')
 el.value=Object.hasOwn(skies,value)?value:'night'
 function set(){view.light(el.value);redraw()}
 el.onchange=()=>{
  set()
  if(location.protocol.startsWith('http')){
   const u=new URL(location.href)
   if(el.value==='night')u.searchParams.delete('sky')
   else u.searchParams.set('sky',el.value)
   history.replaceState(null,'',u)
  }
 }
 set()
}
export const solarUniforms=`
uniform vec3 sunRay,sunTint,sunFill,zenith,seaMist;
uniform float day;
`
// Keep the neighbourhood in a single stable light projection while the
// camera moves. Rebuild the depth buffer only on changes to occluding solids,
// roof cuts, the survey bounds or the sun direction.
export function sunPass(T,renderer,cover,neutral){
 const uniform=(...v)=>({value:new T.Vector3(...v)})
 const uniforms={sunRay:uniform(),sunTint:uniform(),sunFill:uniform(),zenith:uniform(),seaMist:uniform(),
  day:{value:0},sunMap:{value:null},sunMatrix:{value:new T.Matrix4()},sunStep:{value:new T.Vector2(.00025,.03)}}
 const camera=new T.OrthographicCamera(-1,1,1,-1,.1,400)
 camera.layers.set(5)
 const caster=new T.ShaderMaterial({
  vertexShader:'varying vec2 leafUV;void main(){leafUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:cover+'\nvarying vec2 leafUV;void main(){if(leafUV.x>3.42&&clusterCover(leafUV)<.46)discard;gl_FragColor=vec4(0.);}',
  side:T.DoubleSide,colorWrite:false,depthTest:true,depthWrite:true
 })
 // Horizontal irradiance at the still-water datum. Four comparisons down
 // the same orthographic ray identify how far the shadow travelled. At a
 // low sun angle a palm far inland produces a much softer shadow than a
 // mooring cleat. This map is rebuilt only when the sun map changes.
 const waterPlane=new T.Scene()
 const waterFrame={value:new T.Vector4()},sunDepth={value:1}
 const receiving=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  depthTest:false,depthWrite:false,uniforms:{...uniforms,waterFrame,sunDepth},
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 v;
   uniform highp sampler2DShadow sunMap;
   uniform mat4 sunMatrix;
   uniform vec4 waterFrame;
   uniform vec2 sunStep;
   uniform float sunDepth;
   void main(){
    vec2 p=waterFrame.xy+(v-.5)*waterFrame.w*vec2(1.,-1.);
    vec3 q=(sunMatrix*vec4(p.x,waterFrame.z+1.2*sunStep.y,p.y,1.)).xyz*.5+.5;
    if(any(lessThan(q,vec3(.0)))||any(greaterThan(q,vec3(1.)))){gl_FragColor=vec4(0.);return;}
    float a=texture(sunMap,q);
    float b=texture(sunMap,q-vec3(0.,0.,1.8*sunDepth));
    float c=texture(sunMap,q-vec3(0.,0.,6.5*sunDepth));
    float d=texture(sunMap,q-vec3(0.,0.,16.5*sunDepth));
    gl_FragColor=vec4(b-a,c-b,d-c,1.-d);
   }`
 }))
 receiving.frustumCulled=false;waterPlane.add(receiving)
 const illumination=new T.WebGLRenderTarget(1,1,{depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 uniforms.waterFrame=waterFrame
 uniforms.waterShade={value:illumination.texture}
 function shadeSea(region,level){
  const span=region.z*1.25+6
  const size=Math.min(renderer.capabilities.maxTextureSize,span>72?2048:span>38?1024:512)
  illumination.setSize(size,size)
  waterFrame.value.set(region.x,region.y,level,span)
  sunDepth.value=1/(camera.far-camera.near)
  renderer.setRenderTarget(illumination)
  renderer.render(waterPlane,camera)
 }
 let sky='',target,stale=true,passes=0
 function allocate(size){
  if(target?.width===size)return
  target?.dispose()
  const depthTexture=new T.DepthTexture(size,size,T.UnsignedIntType)
  depthTexture.compareFunction=T.LessEqualCompare
  depthTexture.magFilter=depthTexture.minFilter=T.LinearFilter
  target=new T.WebGLRenderTarget(size,size,{format:T.RedFormat,depthTexture,depthBuffer:true})
  uniforms.sunMap.value=depthTexture
  if(size===1){
   renderer.setRenderTarget(target);renderer.clear();renderer.setRenderTarget(null)
  }
 }
 function set(id){
  if(sky===id)return
  const s=skies[id]||skies.night
  sky=id
  uniforms.sunRay.value.set(...s.ray).normalize()
  uniforms.sunTint.value.set(...s.tint)
  uniforms.sunFill.value.set(...s.fill)
  uniforms.zenith.value.set(...s.zenith)
  uniforms.seaMist.value.set(...s.haze)
  uniforms.day.value=neutral?0:s.day
  stale=true
 }
 set('night')
 allocate(1)
 function update(scene,region,level,grid,water=true){
  if(!stale||!uniforms.day.value)return
  const {x,y:z,z:span}=region
  const limit=renderer.capabilities.maxTextureSize
  const size=Math.min(limit,span>=72?3584:span>=38?2560:1792)
  allocate(size)
  const mid=new T.Vector3(x,level+3,z),sun=uniforms.sunRay.value
  camera.position.copy(mid).addScaledVector(sun,span*1.67+88)
  camera.lookAt(mid);camera.updateMatrixWorld(true)
  // Fit to actual plot bounds, including terrain under the sea and upper
  // floors. Leave room for structures overhanging the extreme grid cells.
  const bounds=new T.Box3()
  for(const a of [-1,1])for(const b of [-1,1])for(const h of [level-8,level+23]){
   bounds.expandByPoint(new T.Vector3(x+a*(grid.z+2.5),h,z+b*(grid.w+2.5)).applyMatrix4(camera.matrixWorldInverse))
  }
  const ext=bounds.getSize(new T.Vector3()),ctr=bounds.getCenter(new T.Vector3())
  const width=Math.max(ext.x,ext.y)
  camera.left=ctr.x-width*.5;camera.right=ctr.x+width*.5
  camera.bottom=ctr.y-width*.5;camera.top=ctr.y+width*.5
  camera.near=Math.max(.1,-bounds.max.z-8);camera.far=-bounds.min.z+12
  camera.updateProjectionMatrix()
  uniforms.sunMatrix.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  uniforms.sunStep.value.set(1/size,width/size)
  const save=scene.overrideMaterial
  scene.overrideMaterial=caster
  try{
   renderer.setRenderTarget(target);renderer.render(scene,camera)
   if(water)shadeSea(region,level)
  }finally{renderer.setRenderTarget(null);scene.overrideMaterial=save}
  stale=false;passes++
 }
 return {uniforms,set,update,change(){stale=true},passes:()=>passes}
}

export const sunlightGLSL=`
uniform highp sampler2DShadow sunMap;
uniform mat4 sunMatrix;
uniform vec2 sunStep;
#ifdef WATER
uniform vec4 waterFrame;
uniform sampler2D waterShade;
float waterLighting(vec3 p,vec2 slope,float fres){
 // Trace back down the sun ray to the map's reference height. A displaced
 // wave shifts the shadow boundary without dragging it with the camera.
 float lowSun=1.-smoothstep(.21,.57,sunRay.y);
 vec2 hit=p.xz-sunRay.xz*(p.y-waterFrame.z)/max(.16,sunRay.y);
 vec2 q=(hit-waterFrame.xy)*vec2(1.,-1.)/waterFrame.w+.5;
 float rim=min(min(q.x,q.y),min(1.-q.x,1.-q.y));
 if(rim<=.0)return 1.;
 float a=textureLod(waterShade,q,.0).r;
 vec2 diffuse=q+slope*vec2(.05,-.05)/waterFrame.w;
 float b=textureLod(waterShade,diffuse,1.12+.35*lowSun).g;
 float c=textureLod(waterShade,diffuse,2.04+.76*lowSun).b;
 float d=textureLod(waterShade,diffuse,3.05+.87*lowSun).a;
 float drift=clamp(wet*.277,.0,.47);
 float shade=clamp(a+.964*b+.85*c+.716*d,.0,1.);
 return 1.-shade*smoothstep(.0,.072,rim)*(1.-drift)*(.96-.137*fres);
}
#endif
float sunlight(vec3 position,vec3 normal){
 float cosA=clamp(dot(normal,sunRay),.0,1.);
 vec3 bias=(.31+.93*(1.-cosA))*normal+.193*sunRay;
 vec3 t=(sunMatrix*vec4(position+sunStep.y*bias,1.)).xyz*.5+.5;
 if(t.x<.0||t.x>1.||t.y<.0||t.y>1.||t.z<.0||t.z>1.)return 1.;
 float a=texture(sunMap,t)*.224;
 // Nine hardware-filtered comparisons, weighted at the contact.
 for(int j=0;j<8;j++){
  float theta=float(j)*2.399963;
  vec2 q=vec2(cos(theta),sin(theta))*(.49+float(j)*.113);
  a+=.097*texture(sunMap,t+vec3(sunStep.x*q,0.));
 }
 return a;
}
`
// The two cloud layers live on the celestial dome. Directional coordinates
// avoid a seam where azimuth wraps, including in the sea reflection.
export const sunSkyGLSL=`
vec3 sunDome(vec3 d,float wetness){
 float sun=clamp(dot(d,sunRay),0.,1.);
 float h=max(d.y,0.);
 float haze=exp(-h*5.26);
 float dawn=1.-smoothstep(.19,.54,sunRay.y);
 vec3 c=mix(zenith,seaMist,haze);
 c+=sunTint*(.087*pow(sun,4.)+.31*pow(sun,65.)+.37*pow(sun,708.));
 vec2 layer=d.xz/(h+.127);
 float spread=fb(layer*vec2(.558,1.237)+d.y*.266);
 float billow=fb(layer*vec2(1.793,2.478)+vec2(73.1,15.23)+.651*spread);
 float tuft=spread*.64+billow*.36;
 float edge=smoothstep(.429,.654,tuft);
 float top=smoothstep(.32,.74,billow);
 vec3 lit=mix(vec3(.866,.899,.956),vec3(1.,.694,.56),dawn);
 vec3 shaded=mix(vec3(.562,.652,.751),vec3(.477,.358,.437),dawn);
 vec3 clouds=mix(shaded,lit,clamp(.227+.935*top-.253*spread+.297*sun,.0,1.));
 clouds+=sunTint*.114*pow(sun,23.)*(1.-smoothstep(.451,.718,tuft));
 float veil=smoothstep(.0,.132,h);
 c=mix(c,clouds,edge*veil*.834);
 c+=sunTint*(.846+.27*dawn)*smoothstep(.99982,.99994,sun)*(1.-.86*edge);
 float grey=dot(c,vec3(.213,.715,.072));
 return mix(c,vec3(.861,.959,1.039)*(.632*grey+.152),min(.78,.38*wetness));
}
`
