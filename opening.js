// Independent of the scene graph. The first frame and shower can be displayed
// while the modelling workers are still preparing the neighbourhood.
;(()=>{
 const gate=document.querySelector('#bayGate'),find=s=>gate.querySelector(s)
 const canvas=find('canvas'),photo=find('img'),menu=find('.titleMenu')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 gate.addEventListener('cancel',e=>e.preventDefault())
 gate.showModal()
 let s=322
 const rand=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
 function sheet(w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')
 }
 const shower=sheet(1360,640)
 for(let j=0;j<98;j++){
  const x=rand()*1360,y=rand()*640,h=11+rand()*49
  shower.strokeStyle='rgba(191,224,255,'+(.16+rand()*.48)+')';shower.lineWidth=.48+rand()*1.2
  for(const v of [y,y-640]){
   shower.beginPath();shower.moveTo(x,v);shower.lineTo(x+h*.103,v+h);shower.stroke()
  }
 }
 find('.shower').style.background='url('+shower.canvas.toDataURL()+') 0 0/680px 320px repeat'
 // Three waterfront districts in perspective, with randomly lit offices,
 // parapets, setbacks and two-tone glazed corners. Render once per visit.
 function city(){
  s=6583
  const c=sheet(3072,960),W=c.canvas.width
  function rect(x,y,w,h,tone){c.fillStyle=tone;c.fillRect(x,y,w,h)}
  function glow(x,y,r,colour){
   const g=c.createRadialGradient(x,y,0,x,y,r)
   g.addColorStop(0,colour);g.addColorStop(1,colour.slice(0,7)+'00')
   rect(x-r,y-r,r*2,r*2,g)
  }
  const sky=c.createLinearGradient(0,0,0,740)
  ;['#050c22','#132344','#3c4f77','#9e747e','#50749a'].forEach((v,i)=>sky.addColorStop(i*.25,v))
  rect(0,0,W,960,sky)
  for(let i=0;i<140;i++){
   c.save();c.scale(1,.23)
   glow(rand()*W,rand()*1950,90+rand()*510,rand()<.6?'#040c1f62':'#557eac23')
   c.restore()
  }
  glow(1980,400,520,'#f6a0b64a');glow(810,410,530,'#7fa9cd50')
  const tops=['#7ad4e6','#ff9577','#ffd487','#97beff']
  for(let row=0;row<3;row++){
   c.globalAlpha=[.47,.72,1][row]
   const unit=[.49,.74,1][row],base=525+row*43
   for(let x=-64;x<W;){
    const w=(24+rand()*65)*unit
    const peak=Math.max(0,1-Math.abs(x-1040)/355,1-Math.abs(x-2050)/390,1-Math.abs(x-2715)/225,1-Math.abs(x-351)/300)
    const h=Math.min(base-128,(80+rand()*142+peak*(170+rand()*136))*(row===2?.61:.86)*(row===0?.81:1))
    const y=base-h,floor=6.7*unit,pane=5.6*unit,side=Math.floor(w*(.16+.24*rand()))
    const accent=tops[Math.floor(rand()*4)],tint=rand(),kind=rand()
    const dark=['#293652','#172744','#101e37'][row],light=['#465473','#2b4161','#203351'][row]
    const cap=rand()*14+2
    rect(x+side*.63,y-cap,w*.66,cap,dark)
    rect(x,y,w,h,light);rect(x,y,side,h,dark)
    if(kind>.68){
     rect(x+side,y+1,w-side,1.7,accent)
     if(kind>.88)rect(x+side+1,y,1.6,h,accent+'94')
     glow(x+w*.54,y,w*.94,accent+'45')
    }
    if(kind<.32){
     const top=y-cap-14-rand()*34
     rect(x+w*.42,top,1.1,y-top,dark)
     glow(x+w*.42,top,7,'#ff5a58bf');rect(x+w*.42-1,top,2.7,2.2,'#ff876d')
    }
    for(let v=y+floor;v<base;v+=floor){
     const lit=rand()>.19,band=kind>.52&&rand()>.94
     if(kind>.73)rect(x,v-1,w,1,dark)
     for(let u=x+pane*.5;u<x+w-pane;u+=pane){
      if(Math.abs(u-x-side)<1.5||!lit||!band&&rand()>.48)continue
      const warm=rand()*.67+tint*.43>.61
      rect(u,v,pane*(band?.94:.60),floor*(.26+rand()*.28),warm?rand()<.3?'#ffe2a3d9':'#efa27779':rand()<.22?'#bdeefdd9':'#8bbce375')
     }
    }
    if(kind<.16)for(let u=x+4;u<x+w;u+=pane*2)rect(u,y,1,h,'#a2c8f343')
    x+=w+rand()*8-3
   }
   const fog=c.createLinearGradient(0,base-264,0,base)
   fog.addColorStop(0,'#577db000');fog.addColorStop(1,row===2?'#31547ab8':'#7985aadc')
   rect(0,base-264,W,264,fog)
  }
  c.globalAlpha=1
  for(let i=0;i<450;i++){
   const x=rand()*W,y=521+rand()*96,r=rand()*7
   rect(x,y,2+r,2,'#ffc78b');glow(x,y,r*4,'#ff974c50')
  }
  const sea=c.createLinearGradient(0,607,0,900)
  sea.addColorStop(0,'#172f49');sea.addColorStop(1,'#245365')
  rect(0,608,W,352,sea)
  for(let j=0;j<176;j++){
   const x=rand()*W,l=rand()*128,col=tops[j%4]
   for(let k=0;k<45;k++)rect(x+(rand()-.5)*(k*.54+2),608+rand()*l,rand()*8+1,1,col+'39')
  }
  return c.canvas
 }
 const fragment=`#version 300 es
 precision highp float;
 uniform sampler2D bay,city;
 uniform float t;
 uniform vec2 screen;
 out vec4 pixel;
 float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
 float drops(vec2 q,float layer){
  vec2 r=vec2(q.x-.093*q.y,q.y-t*(.48+.23*layer))*vec2(36.,6.)/layer;
  vec2 id=floor(r);
  float a=hash(id);
  vec2 f=fract(r)-vec2(.08+.84*a,.22+.56*hash(id+12.));
  return (1.-smoothstep(.002,.028*layer,abs(f.x)))*(1.-smoothstep(0.,.07+.13*a,abs(f.y)))*a*a;
 }
 void main(){
  vec2 uv=vec2(gl_FragCoord.x,screen.y-gl_FragCoord.y)/screen;
  float ratio=screen.x/screen.y;
  vec2 scale=min(vec2(1.),vec2(ratio/1.78776,1.78776/ratio));
  vec2 shift=vec2(.018*sin(t*.29),.011*cos(t*.34));
  vec2 p=(uv-.5)*scale*(.942+.016*cos(t*.24))+.5+shift;
  p.x+=.08*(1.-scale.x);
  vec3 c=texture(bay,p).rgb;
  vec2 dx=vec2(1./2628.,0.),dy=vec2(0.,1./1470.);
  c+=clamp(.15*(4.*c-texture(bay,p+dx).rgb-texture(bay,p-dx).rgb-texture(bay,p+dy).rgb-texture(bay,p-dy).rgb),-.048,.048);
  // The plate's original dark violet sky is isolated in chroma space.
  // Preserve green palm fronds, antennae, dark water and lit buildings.
  if(p.y<.495){
   float blue=c.b-max(c.r,c.g);
   float mask=smoothstep(.012,.039,blue)*(1.-smoothstep(.25,.32,c.b))*(1.-smoothstep(.014,.043,abs(c.r-c.g)));
   mask*=smoothstep(.009,.043,c.b*.51-abs(c.b*.48-c.g));
   float limit=p.x<.24?.409:p.x>.865?.493:.357;
   mask*=1.-smoothstep(limit-.015,limit,p.y);
   vec2 distant=(p-shift*.76)*vec2(.968,1.638)+vec2(.016,.058);
   vec3 farCity=texture(city,distant).rgb;
   farCity+=vec3(.023,.019,.008)*sin(t*1.3+42.*p.x)*smoothstep(.53,.9,farCity.r);
   c=mix(c,farCity,mask*.9);
  }
  // Moving specular highlights are confined to teal water.
  if(p.y>.39){
   float sea=smoothstep(.042,.135,c.g-c.r)*smoothstep(-.012,.05,c.b-c.g)*(1.-smoothstep(.38,.58,c.g));
   sea*=smoothstep(.39,.65,p.y)+.53*(1.-smoothstep(.13,.33,p.x));
   float h=sin(p.y*656.+3.1*sin(75.*p.x+3.*sin(p.y*58.+t))+1.41*t+2.3*sin(156.*p.x-t*.4+134.*p.y));
   float g=sin(p.y*419.-2.18*t+3.*sin(123.*p.x+69.*p.y)+4.*sin(45.*p.x+t*.59));
   c+=sea*(.008*(h+g)+.063*smoothstep(1.76,2.,h+g))*vec3(.63,1.06,1.28);
  }
  vec2 v=(p-vec2(.194,.54))*vec2(1.788,1.);
  float a=sin(t*.55)*1.21-.19;
  vec2 d=vec2(cos(a),sin(a));
  float beam=exp(-abs(dot(v,vec2(-d.y,d.x)))*12./(.02+length(v)))*smoothstep(0.,.046,dot(v,d))*exp(-length(v)*6.);
  c+=vec3(1.,.79,.41)*(.144*beam+(.17+.18*pow(max(0.,cos(t*1.1)),8.))*exp(-length(v)*34.));
  vec2 q=uv*vec2(ratio,1.);
  c+=vec3(.64,.85,1.)*(.23*drops(q,1.)+.105*drops(q+27.,.59));
  pixel=vec4(c,1.);
 }`
 let film=null,frame=0,last=-100,active=true,failed=false
 function prepare(){
  const gl=canvas.getContext('webgl2',{alpha:false,depth:false,antialias:false,powerPreference:'low-power'})
  if(!gl)throw Error('Panorama unavailable')
  const program=gl.createProgram()
  function add(kind,src){
   const sh=gl.createShader(kind);gl.shaderSource(sh,src);gl.compileShader(sh)
   if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
   gl.attachShader(program,sh);gl.deleteShader(sh)
  }
  add(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}')
  add(gl.FRAGMENT_SHADER,fragment);gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const textures=[photo,city()].map((img,i)=>{
   const tex=gl.createTexture()
   gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
   gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
   gl.uniform1i(gl.getUniformLocation(program,i?'city':'bay'),i);return tex
  })
  const time=gl.getUniformLocation(program,'t'),size=gl.getUniformLocation(program,'screen')
  return {
   draw(ms){
    const d=Math.min(devicePixelRatio,3840/innerWidth,2400/innerHeight)
    const w=Math.round(innerWidth*d),h=Math.round(innerHeight*d)
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}
    gl.uniform2f(size,w,h);gl.uniform1f(time,ms*.001);gl.drawArrays(gl.TRIANGLES,0,3)
   },
   dispose(){textures.forEach(t=>gl.deleteTexture(t));gl.deleteProgram(program);canvas.width=canvas.height=1}
  }
 }
 function animate(ms){
  if(!active||failed||!photo.naturalWidth)return
  try{
   film??=prepare()
   if(ms-last>=32||reduced.matches){film.draw(reduced.matches?0:ms);canvas.hidden=false;last=ms}
   if(!reduced.matches)frame=requestAnimationFrame(animate)
  }catch(e){failed=true;canvas.hidden=true;console.warn(e)}
 }
 function refresh(){cancelAnimationFrame(frame);last=-100;frame=requestAnimationFrame(animate)}
 canvas.hidden=true
 photo.addEventListener('load',refresh)
 if(photo.complete)refresh()
 addEventListener('resize',()=>{if(active)refresh()})
 reduced.addEventListener('change',refresh)
 gate.phase=phase=>{
  gate.dataset.phase=phase
  active=phase==='load'
  menu.inert=phase!=='menu'
  if(active)refresh()
  else {cancelAnimationFrame(frame);film?.dispose();film=null;canvas.hidden=true}
  if(phase==='off'){gate.close();return}
  if(!gate.open)gate.showModal()
  if(phase==='menu')find('#bayStart').focus({preventScroll:true})
 }
 find('#bayQuit').onclick=()=>{
  gate.phase('exit')
  find('#reopenBay').focus()
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
  if(window.opener||history.length<=1)window.close()
 }
 find('#reopenBay').onclick=()=>gate.phase('menu')
 gate.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();return}
  if(gate.dataset.phase==='menu'&&['ArrowDown','ArrowUp'].includes(e.key)){
   const options=[...menu.querySelectorAll('button')]
   const i=options.indexOf(document.activeElement)
   options[(i+(e.key==='ArrowUp'?2:1))%3].focus()
   e.preventDefault()
  }
  e.stopPropagation()
 })
})()
