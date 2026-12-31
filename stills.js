// Both workspaces use the actual scene camera, never a screenshot of the DOM.
export function cameraCard({view,canvas,button,notify,invalidate,enabled=()=>true}){
 const card=document.createElement('dialog')
 card.id='photoCard'
 card.setAttribute('aria-label','高清照片')
 card.innerHTML='<div class="photoView"><img alt="场景照片"></div><div class="photoTools"><strong>高清照片</strong><span></span><button type="button" title="按实际像素检查局部">原大</button><button type="button">关闭</button><a>保存 PNG</a></div>'
 document.body.append(card)
 const img=card.querySelector('img'),link=card.querySelector('a'),info=card.querySelector('span')
 const [zoom,close]=card.querySelectorAll('button')
 const stage=card.querySelector('.photoView')
 let url='',busy=false
 function setZoom(on){
  stage.classList.toggle('actual',on);zoom.textContent=on?'适应窗口':'原大'
  stage.scrollLeft=(stage.scrollWidth-stage.clientWidth)/2
  stage.scrollTop=(stage.scrollHeight-stage.clientHeight)/2
 }
 zoom.onclick=()=>setZoom(!stage.classList.contains('actual'))
 img.onclick=()=>zoom.click()
 close.onclick=()=>card.close()
 card.onclose=()=>{
  img.removeAttribute('src');link.removeAttribute('href')
  if(url)URL.revokeObjectURL(url)
  url=''
 }
 async function snap(){
  if(busy||document.querySelector('dialog[open]')||!enabled())return
  busy=true;button.disabled=true
  try{
   const ratio=canvas.clientWidth/canvas.clientHeight
   const w=Math.floor(Math.min(3840,Math.sqrt(8294400*ratio),3840*ratio))
   const h=Math.round(w/ratio)
   if(!(w>0&&h>0))throw Error('请先打开预览窗口')
   const blob=await view.photo(w,h)
   if(!blob?.size)throw Error('当前设备未返回图像')
   url=URL.createObjectURL(blob);img.src=url
   await img.decode()
   if(img.naturalWidth!==w||img.naturalHeight!==h)throw Error('显卡未能输出目标分辨率')
   info.textContent=w+' × '+h+'　·　'+(blob.size/1048576).toFixed(1)+' MB'
   link.href=url;link.download='Palm-Bay-'+new Date().toISOString().replace(/[:.]/g,'-')+'.png'
   card.showModal();setZoom(false)
  }catch(err){
   if(url)URL.revokeObjectURL(url)
   url='';notify('出图未完成，'+err.message)
  }finally{busy=false;button.disabled=false;invalidate()}
 }
 button.onclick=snap
 addEventListener('keydown',e=>{
  if(card.open){if(e.code==='Escape'){e.preventDefault();card.close()}e.stopPropagation();return}
  if(e.code==='F8'&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey){e.preventDefault();snap()}
 },true)
}
