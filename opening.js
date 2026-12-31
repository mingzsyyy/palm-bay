// Independent of the scene graph. The first frame and shower can be displayed
// while the modelling workers are still preparing the neighbourhood.
;(()=>{
 const gate=document.querySelector('#bayGate'),find=s=>gate.querySelector(s)
 const menu=find('.titleMenu')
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
 gate.phase=phase=>{
  gate.dataset.phase=phase
  menu.inert=phase!=='menu'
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
