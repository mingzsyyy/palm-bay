import {surfaceLabels} from './recipe.js'

// Local recipe geometry is immutable. Every mesh that has no UV data
// can read from the same zero-filled buffer. Terrain edits and mooring
// lines already take a private slice before writing coordinates.
export class ModelCache extends Map{
 #zero=new Float32Array(0)
 #buffers=new Map()
 // Repeated curve profiles and parametric variants often have identical
 // topology. Compare all bytes before sharing immutable local buffers.
 share(a){
  if(!a||a.byteLength<128)return a
  const view=new Uint8Array(a.buffer,a.byteOffset,a.byteLength)
  let h=2166136261
  const step=Math.max(1,Math.floor(view.length/41))
  for(let i=0;i<view.length;i+=step)h=Math.imul(h^view[i],16777619)
  const key=a.constructor.name+':'+view.length+':'+h
  const prev=this.#buffers.get(key)?.deref()
  if(prev){
   const b=new Uint8Array(prev.buffer,prev.byteOffset,prev.byteLength)
   for(let i=0;i<view.length;i++)if(view[i]!==b[i])return a
   return prev
  }
  this.#buffers.set(key,new WeakRef(a))
  return a
 }
 set(key,g){
  if(g?.pos&&g.indices instanceof Uint32Array&&g.pos.length<3*65535){
   g.indices=new Uint16Array(g.indices)
  }
  const uv=g?.uv
  if(uv?.length&&!uv.some(x=>x!==0)){
   if(this.#zero.length<uv.length)this.#zero=new Float32Array(2**Math.ceil(Math.log2(uv.length)))
   g.uv=this.#zero.subarray(0,uv.length)
  }
  if(g?.pos){
   g.indices=this.share(g.indices)
   g.normal=this.share(g.normal)
   if(uv===g.uv)g.uv=this.share(uv)
  }
  return super.set(key,g)
 }
}
export function distribute(plan,cores){
 const groups=Array.from({length:cores},()=>({rows:[],cost:0}))
 for(const row of plan){
  const g=groups.reduce((a,b)=>a.cost<=b.cost?a:b)
  g.rows.push(row)
  g.cost+=row[1]
 }
 return groups
}
export async function prepareDistrict(cache,progress){
 const max=Math.max(1,Math.min(6,Math.floor((navigator.hardwareConcurrency||2)/2)))
 if(!window.Worker||max<2||new URLSearchParams(location.search).has('serial'))return 0
 const workers=[]
 let src
 try{
  const {plan,thread}=window.resources??{}
  const tasks=plan??await fetch('./prefill-plan.json?v=29').then(r=>r.json())
  const list=distribute(tasks,max)
  src=thread?URL.createObjectURL(new Blob([thread],{type:'text/javascript'})):new URL('./prefill-worker.js?v=29',import.meta.url)
  const budget=list.reduce((s,a)=>s+a.cost,0)
  let done=0
  await Promise.all(list.map(({rows},j)=>new Promise((resolve,reject)=>{
   const w=new Worker(src,{type:'module',name:'palm-bay-'+j})
   workers.push(w)
   w.onmessage=({data})=>{
    if(data.type==='complete'){resolve();w.terminate();return}
    if(data.type==='chunk'){
     for(const [key,g] of data.staged)cache.set(key,g)
     Object.assign(surfaceLabels,data.labels)
     done+=data.cost
     progress(done/budget,cache.size,tasks.length)
    }
   }
   w.onerror=e=>{e.preventDefault();reject(new Error(e.message||'worker unavailable'))}
   w.onmessageerror=reject
   w.postMessage(rows)
  })))
  return workers.length
 }catch(error){
  // Missing optional queue or a file: worker restriction must never prevent
  // the same deterministic scene loading through the synchronous path.
  console.warn('后台预生成未完成，按需构建其余模型。',error)
  return 0
 }finally{
  for(const w of workers)w.terminate()
  if(typeof src==='string')URL.revokeObjectURL(src)
 }
}
