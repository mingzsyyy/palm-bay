import {catalog,prepareModel,surfaceLabels} from './recipe.js?v=34'
// No renderer or transient placement state. Transfer only the local buffers
// from recipes that have serializable placement instructions. All placement,
// linking, terrain edges and current overrides are resolved on the main thread.
export function createBatch(rows,post){
 const arena={}
 let staged=[],transfer=[],cost=0,bytes=0
 function send(){
  if(!staged.length)return
  post({type:'chunk',cost,staged,labels:{...surfaceLabels}},transfer)
  staged=[];transfer=[];cost=bytes=0
 }
 for(const [key,amount] of rows){
  const b=key.indexOf('{'),id=key.slice(0,b),params=JSON.parse(key.slice(b))
  if(!Object.hasOwn(catalog,id)||catalog[id].controls.some(p=>!Object.hasOwn(params,p.key)))continue
  const m=prepareModel(id,params,null,catalog[id].draw,arena)
  // A developer may change a parent to use callbacks without refreshing the
  // optional queue. Rebuild that parent on the main thread in that case.
  if(m.composite){
   try{structuredClone(m.children)}catch{continue}
  }
  staged.push([key,m])
  cost+=amount
  for(const a of [m.pos,m.uv,m.normal,m.indices,m.vertexColor,m.sway]){
   if(!a)continue
   transfer.push(a.buffer);bytes+=a.byteLength
  }
  if(bytes>=5*1024*1024||staged.length>160)send()
 }
 send()
 post({type:'complete'})
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 self.onmessage=event=>createBatch(event.data,(result,transfer)=>self.postMessage(result,transfer))
}
