import {materialAt} from './recipe.js'

// The map shares survey coordinates with navigation. Its only per-frame work
// is the camera transform and the symbols, never a second WebGL render.
const sea='#274854', shore='#42636b', asphalt='#dadcd8'
const palette={road:asphalt,walk:'#737879',plaza:'#717575',path:'#99988e',court:'#516f6b',soil:'#887560',drive:'#888988',rock:'#6a7168',sand:'#ad9d78',grass:'#586f51',shoal:shore,water:sea}
function chart(ctx){
 const surface=document.createElement('canvas'),g=surface.getContext('2d')
 const [l,t]=ctx.origin,w=ctx.columns*2,h=ctx.rows*2,res=12
 surface.width=w*res;surface.height=h*res
 g.scale(res,res);g.translate(-l,-t)
 // Quarter-metre sample lattice; edited terrace heights affect water coverage.
 for(let j=t;j<t+h;j+=.25)for(let i=l;i<l+w;i+=.25){
  const x=i+.125,z=j+.125
  let m=materialAt(x,z)
  if(['water','shoal','rock','grass','sand'].includes(m)){
   const y=ctx.height(x,z)-ctx.sea
   if(y<0)m=y<-.5?'water':'shoal'
   else if(m==='water'||m==='shoal')m='sand'
  }
  g.fillStyle=palette[m]||sea;g.fillRect(i,j,.25,.25)
 }
 function ring(x,z,r,col){g.fillStyle=col;g.beginPath();g.arc(x,z,r,0,Math.PI*2);g.fill()}
 ring(22.5,6.5,6.5,'#777c7a');ring(22.5,6.5,5.2,asphalt);ring(22.5,6.5,2.13,'#556157')
 const decks=new Set('marsh_deck watch_steps pier_steps pier_deck watch_wharf breakwater tide_walk pier_float cape_landing cape_trail cape_lookout'.split(' '))
 const buildings=new Set('solana_diner tidal_records bay_market palm_inn surf_lofts service_garage coral_cinema north_hall watch_room port_beacon garage_store'.split(' '))
 for(const set of [decks,buildings])for(const n of ctx.nodes){
  if(!set.has(n.id))continue
  const {pos}=n.model
  let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity
  for(let j=0;j<pos.length;j+=3){
   if(set===buildings&&pos[j+1]>1.15)continue
   a=Math.min(a,pos[j]);b=Math.min(b,pos[j+2]);c=Math.max(c,pos[j]);d=Math.max(d,pos[j+2])
  }
  if(!isFinite(a))continue
  g.save();g.translate(n.x,n.z);g.rotate(-n.a)
  g.fillStyle=set===buildings?'#272b30':'#b4aea2'
  g.strokeStyle=set===buildings?'#a1a5a4':'#262f30';g.lineWidth=.14
  g.fillRect(a,b,c-a,d-b);g.strokeRect(a,b,c-a,d-b);g.restore()
 }
 for(const n of ctx.nodes)if(n.id==='sea_grape'||n.id==='feather_palm')ring(n.x,n.z,.39,'#364f44')
 return {surface,l,t,w,h}
}
const signs={
 sunset_fair:'M-9 -5H2V-3H6L9 1V4H-9Z M4 -1V1H7L5 -1Z M-6 6a1.6 1.6 0 1 1 3 0a1.6 1.6 0 1 1 -3 0 M3 6a1.6 1.6 0 1 1 3 0a1.6 1.6 0 1 1 -3 0',
 strand:'M-8 2Q-5 -1 -2 1T4 1T8 1V3Q5 2 3 4T-3 3T-8 4Z M-6 -1A6 6 0 0 1 6 -1Z M-7 6Q-4 4 0 6T7 5V7Q3 9 0 8T-7 8Z',
 solana_diner:'M-6 -2 Q-6 -9 0 -9 Q6 -9 6 -2Z M-7 0H7V2H-7Z M-6 4H6Q6 8 3 8H-3Q-6 8 -6 4',
 tidal_records:'M-8 0a8 8 0 1 0 16 0a8 8 0 1 0 -16 0 M-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
 port_beacon:'M-4 8L-2 -2H2L4 8Z M-3 -3V-6L0 -9L3 -6V-3Z M5 -5L10 -7V-3Z M-5 -5L-10 -7V-3Z',
 coral_cinema:'M-8 -5H2V5H-8Z M3 -2L8 -5V5L3 2Z',
 palm_court:'M-8 -7H8V7H-8Z M-6 -5V5H-1V-5Z M1 -5V5H6V-5Z',
 marsh_reserve:'M-2 4Q-8 -7 8 -8Q8 8 -1 5L-6 9L-7 7L4 -4Z',
 palm_marina:'M-8 2H8L5 7H-5Z M-1 -9V0H-8Z M1 -8L8 0H1Z',
 house:'M-9 -1L0 -9L9 -1H6V7H2V1H-2V7H-6V-1Z',
 star:'M0 -9L2 -3L9 -3L4 1L6 8L0 4L-6 8L-4 1L-9 -3L-2 -3Z'
}
const icons=Object.fromEntries(Object.entries(signs).map(([k,v])=>[k,new Path2D(v)]))
export function radar(ctx,position,small,large,points,visited){
 const {surface,l,t,w,h}=chart(ctx)
 // The map stays north-up. The fan and heading rotate together on their
 // own composited layer. A stationary turn never redraws the chart.
 const needle=document.createElement('canvas')
 needle.width=small.width;needle.height=small.height
 needle.setAttribute('aria-hidden','true')
 needle.style.cssText='box-shadow:none;will-change:transform'
 small.after(needle)
 let yaw=0,prev='',choice=-1
 function draw(full){
  const canvas=full?large:small,g=canvas.getContext('2d')
  const W=canvas.width,H=canvas.height,cx=W/2,cy=H/2
  const k=full?Math.min(W/(w+3),H/(h+3)):W/38
  const x=full?l+w/2:position.x,z=full?t+h/2:position.z
  g.fillStyle=sea;g.fillRect(0,0,W,H)
  g.save();g.translate(cx,cy);g.scale(k,k);g.translate(-x,-z)
  g.drawImage(surface,l,t,w,h)
  g.restore()
  function project(x1,z1){
   const dx=(x1-x)*k,dz=(z1-z)*k
   return [cx+dx,cy+dz]
  }
  const [px,py]=project(position.x,position.z)
  function icon(i){
   const {p,id}=points[i],[u,v]=project(p.x,p.z)
   const active=full&&i===choice
   if(!full&&(Math.hypot(u-cx,v-cy)>cx-30||Math.hypot(u-px,v-py)<45||!id))return
   g.save();g.translate(u,v);const s=active?2.16:full?1.32:1.83;g.scale(s,s)
   g.lineWidth=1.6;g.strokeStyle='#161d23'
   g.fillStyle=active?'#ffdb80':visited.has(id)?'#67e7ba':id?'#f2f5f0':'#ffbe66'
   g.beginPath();g.arc(0,0,11,0,Math.PI*2);g.fill();g.stroke()
   g.fillStyle='#172229';g.fill(icons[id]||(id?icons.house:icons.star),'evenodd')
   g.restore()
  }
  points.forEach((_,i)=>{if(!full||choice!==i)icon(i)})
  if(full&&choice>=0)icon(choice)
  for(const enemy of ctx.hostiles||[]){
   if(!enemy.hp)continue
   let [u,v]=project(enemy.x,enemy.z)
   const d=Math.hypot(u-cx,v-cy),r=full?6:10
   if(!full&&d>cx-21){u=cx+(u-cx)*(cx-21)/d;v=cy+(v-cy)*(cx-21)/d}
   g.beginPath();g.arc(u,v,r,0,7);g.fillStyle=enemy.wind>0?'#ffbf57':'#ff4640'
   g.strokeStyle='#431220';g.lineWidth=full?2:4;g.fill();g.stroke()
  }
  if(full)drawArrow(g,px,py,true)
  drawNorth(g,full,cx,cy,W)
 }
 function drawArrow(g,px,py,full){
  g.save();g.translate(px,py);if(full)g.rotate(Math.PI-yaw)
  if(!full){
   g.scale(1.24,1.24)
   const fan=g.createRadialGradient(0,0,7,0,0,122)
   fan.addColorStop(0,'#d0fffba1');fan.addColorStop(1,'#c3fcff00')
   g.fillStyle=fan;g.beginPath();g.moveTo(0,0);g.arc(0,0,122,-2.24,-.902);g.fill()
  }
  g.fillStyle='#fff';g.lineWidth=5;g.strokeStyle='#12181d';g.lineJoin='round'
  g.beginPath();g.moveTo(0,-19);g.lineTo(14,16);g.lineTo(0,10);g.lineTo(-14,16);g.closePath();g.stroke();g.fill()
  g.restore()
 }
 drawArrow(needle.getContext('2d'),needle.width/2,needle.height/2,false)
 function drawNorth(g,full,cx,cy,W){
  // World -Z is north. Only the player and the field of view turn.
  const nx=full?W-45:cx,ny=full?45:30
  g.fillStyle='#10161ef5';g.beginPath();g.arc(nx,ny,full?17:26,0,7);g.fill()
  g.textAlign='center';g.fillStyle='white';g.font=full?'bold 23px Arial':'900 36px Arial';g.fillText('N',nx,ny+(full?8:12))
  if(!full){
   g.fillStyle='#ff775f';g.beginPath();g.moveTo(cx,0);g.lineTo(cx-12,11);g.lineTo(cx+12,11);g.fill()
   for(let i=1;i<16;i++){
    const a=i*Math.PI/8
    g.save();g.translate(cx,cy);g.rotate(a)
    g.fillStyle=i%4?'#fcffff96':'#fff'
    g.fillRect(-2,-cy,4,i%4?9:16);g.restore()
   }
  }
 }
 return {turn(a){
  if(!prev||yaw!==a)needle.style.transform='rotate('+(Math.PI-a)+'rad)'
  yaw=a
  const key=Math.round(position.x*48)+','+Math.round(position.z*48)+','+visited.size+','+(ctx.hostiles?Math.floor(performance.now()/155):0)
  if(prev===key)return
  prev=key;draw(false)
 },map(i=-1){choice=i;draw(true)}}
}
