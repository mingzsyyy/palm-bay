// Static glTF 2.0 in memory. No WebGL context, DOM, filesystem or remote resources.
import {finishFor,finishes} from './finishes.js'
import {catalog,surface} from './recipe.js'

const align=n=>Math.ceil(n/4)*4
const rgb=Array.from({length:256},(_,i)=>{
 const s=i/255
 return s<=.04045?s/12.92:((s+.055)/1.055)**2.4
})
function linear(color){
 if(!/^#[0-9a-f]{6}$/i.test(color))throw Error('无效的材质颜色 '+color)
 const v=Number.parseInt(color.slice(1),16)
 return [rgb[v>>>16],rgb[(v>>>8)&255],rgb[v&255]]
}
const crcTable=Uint32Array.from({length:256},(_,n)=>{
 for(let i=0;i<8;i++)n=(n&1)?(n>>>1)^0xedb88320:n>>>1
 return n
})
function cat(pieces){
 const out=new Uint8Array(pieces.reduce((s,p)=>s+p.length,0))
 let pos=0
 for(const p of pieces){out.set(p,pos);pos+=p.length}
 return out
}
function pngChunk(type,bytes){
 const data=new Uint8Array(bytes.length+12),v=new DataView(data.buffer)
 v.setUint32(0,bytes.length)
 data.set(new TextEncoder().encode(type),4)
 data.set(bytes,8)
 let crc=0xffffffff
 for(let i=4;i<data.length-4;i++)crc=(crc>>>8)^crcTable[(crc^data[i])&255]
 v.setUint32(data.length-4,crc^0xffffffff)
 return data
}
async function deflate(bytes){
 if(typeof CompressionStream==='function'&&typeof Response==='function'){
  const stream=new Response(bytes).body.pipeThrough(new CompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
 }
 // Stored DEFLATE blocks for engines without CompressionStream.
 const blocks=[new Uint8Array([120,1])]
 let a=1,b=0
 for(let k=0;k<bytes.length;k+=65535){
  const p=bytes.subarray(k,k+65535),n=p.length
  blocks.push(new Uint8Array([Number(k+n===bytes.length),n,n>>>8,~n,(~n)>>>8]),p)
  for(const x of p){a=(a+x)%65521;b=(b+a)%65521}
 }
 blocks.push(new Uint8Array([b>>>8,b,a>>>8,a]))
 return cat(blocks)
}
// Generated labels use exactly two opaque inks. Store a 1-bit indexed PNG.
// The recipe already addresses the top of every sign with V=0, as in glTF.
async function labelPNG(id){
 const {size,data}=surface(id),head=new Uint8Array(13),v=new DataView(head.buffer)
 v.setUint32(0,size);v.setUint32(4,size);head[8]=1;head[9]=3
 const stride=1+Math.ceil(size/8),rows=new Uint8Array(size*stride)
 const palette=new Uint8Array(6),pix=new Uint32Array(data.buffer,data.byteOffset,size*size)
 palette.set(data.subarray(0,3),0)
 let fg
 for(let y=0;y<size;y++){
  const pos=y*stride+1
  for(let x=0;x<size;x++){
   const idx=y*size+x
   if(pix[idx]===pix[0])continue
   if(fg===undefined){fg=pix[idx];palette.set(data.subarray(4*idx,4*idx+3),3)}
   if(pix[idx]!==fg)throw Error('标签超出双色色板 '+id)
   rows[pos+(x>>>3)]|=128>>>(x&7)
  }
 }
 return cat([new Uint8Array([137,80,78,71,13,10,26,10]),pngChunk('IHDR',head),
  pngChunk('PLTE',palette),pngChunk('IDAT',await deflate(rows)),pngChunk('IEND',new Uint8Array())])
}

function coordinates(n,p){
 let {x,y,z,a}=n
 if(p){
  const c=Math.cos(p.a),s=Math.sin(p.a),dx=x-p.x,dz=z-p.z
  x=dx*c-dz*s;z=dz*c+dx*s;y-=p.y;a-=p.a
 }
 return {translation:[x,y,z],rotation:[0,Math.sin(a/2),0,Math.cos(a/2)]}
}
function hierarchy(scene,nodes){
 const keys=new Map()
 for(const [i,n] of nodes.entries()){
  if(!n||typeof n.id!=='string'||typeof n.key!=='string'||!n.key||!n.model||
    ![n.x,n.y,n.z,n.a].every(Number.isFinite))throw Error('无效实例或姿态 '+(n?.key??i))
  if(keys.has(n.key))throw Error('重复的实例路径 '+n.key)
  keys.set(n.key,i)
 }
 const out=nodes.map(n=>{
  const title=n.name||catalog[n.id]?.name||n.id
  const extras={id:n.id,key:n.key,params:n.params??{},inherited:n.inherited??{}}
  for(const f of ['name','owner','slot','cell','localPath','anchor','ordinal','globalOrdinal'])
   if(n[f]!==undefined)extras[f]=n[f]
  if(n.pose?.contact)extras.contact=n.pose.contact
  return {name:title+' ['+n.key+']',extras}
 })
 nodes.forEach((n,i)=>{
  // A custom rectangle has no synthetic 'root'. A selected branch may also
  // begin below the original root. Keep such roots in the supplied frame.
  // Preserve dependencies in standard glTF as well as the blueprint. A
  // separately exported cup still opens at its own root without the table.
  let key=n.key,k=keys.get(n.pose?.contact?.key)
  while(k===undefined&&key.includes('.')){
   key=key.slice(0,key.lastIndexOf('.'))
   if(keys.has(key)){k=keys.get(key);break}
  }
  Object.assign(out[i],coordinates(n,k===undefined?null:nodes[k]))
  if(k===undefined)scene.nodes.push(i)
  else (out[k].children??=[]).push(i)
 })
 return out
}
function binaryWriter(doc){
 let length=0
 const pieces=[]
 function view(bytes,target){
  if(!bytes.byteLength)throw Error('空数据段')
  const descriptor={buffer:0,byteLength:bytes.byteLength,byteOffset:length}
  if(target)descriptor.target=target
  pieces.push([length,new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength)])
  length+=align(bytes.byteLength)
  return (doc.bufferViews??=[]).push(descriptor)-1
 }
 function accessor(data,width,range={}){
  const componentType=data instanceof Float32Array?5126:data instanceof Uint16Array?5123:5125
  return (doc.accessors??=[]).push({
   bufferView:view(data,width===1?34963:34962),componentType,
   count:data.length/width,type:width===1?'SCALAR':'VEC'+width,...range
  })-1
 }
 function finish(){
  if(length)doc.buffers=[{byteLength:length}]
  const header=new TextEncoder().encode(JSON.stringify(doc)),limit=align(header.length)
  const total=20+limit+(length?8+length:0)
  if(total>0xffffffff)throw Error('GLB 超过 4 GiB，请缩小地块')
  const bytes=new Uint8Array(total),v=new DataView(bytes.buffer)
  const u=(at,n)=>v.setUint32(at,n,true)
  u(0,0x46546c67);u(4,2);u(8,total);u(12,limit);u(16,0x4e4f534a)
  bytes.set(header,20)
  bytes.fill(32,20+header.length,20+limit)
  if(length){
   u(20+limit,length);u(24+limit,0x004e4942)
   for(const [at,part] of pieces)bytes.set(part,28+limit+at)
  }
  return bytes
 }
 return {view,accessor,finish}
}
function surfaces(doc,images){
 const materials=new Map()
 const roughness={stone:.92,paving:.79,road:.89,water:.16,waterline:.22,glass:.12,base:.81}
 return (part,g,id)=>{
  const {lit,texture,color}=part
  const [finish,matte,metal]=finishes[finishFor(id,part)]
  const kind=texture?'print':color==='#94d6ee'?'glass':part.surface||finish
  const water=kind==='water'||kind==='waterline',blend=water||kind==='glass'
  // The renderer encodes clarity in the water UVs. A stationary PBR surface
  // keeps the authored stillSea mesh and approximates transmission with alpha.
  let opacity=kind==='glass'?.19:1
  if(water){
   const clarity=g.sway?g.uv[2*part.vertexStart]:.81
   opacity=kind==='waterline'?.68:Math.min(.83,Math.max(.38,.84-.45*clarity))
  }
  const vertex=!lit&&!texture&&!blend
  const key=[kind,vertex?'tint':color,texture,lit,opacity].join('/')
  let index=materials.get(key)
  if(index===undefined){
   const base=vertex?[1,1,1]:linear(color)
   const pbr={baseColorFactor:[...base,opacity],metallicFactor:metal,roughnessFactor:roughness[kind]??(lit?.36:matte)}
   const material={name:kind+' '+(vertex?'tint':color)+(lit?' glow':''),pbrMetallicRoughness:pbr,extras:{kind}}
   if(blend){material.alphaMode='BLEND';material.doubleSided=true}
   if(texture){
    const tex=images.get(texture)
    material.name='print '+tex
    material.extras.label=texture
    pbr.baseColorTexture={index:tex}
    if(lit)material.emissiveTexture={index:tex}
   }
   if(lit)material.emissiveFactor=base
   index=(doc.materials??=[]).push(material)-1
   materials.set(key,index)
  }
  return {index,vertex,texture:!!texture}
 }
}

// Combine opaque pigments that share a shader. The generator packs disjoint
// vertex intervals per part. Compacting those intervals keeps primitive bounds
// tight and avoids duplicating an entire mesh for each sign or glass pane.
function primitive(g,group,accessor,id){
 const {parts,index,vertex,texture}=group
 const vertices=parts.reduce((s,p)=>s+p.vertices,0),count=parts.reduce((s,p)=>s+p.count,0)
 if(!Number.isSafeInteger(vertices)||!Number.isSafeInteger(count)||count%3)throw Error('无效的网格范围 '+id)
 const pos=new Float32Array(vertices*3),normal=new Float32Array(vertices*3)
 const color=vertex?new Uint16Array(vertices*4):null
 const uv=texture?new Float32Array(vertices*2):null
 const indices=vertices<65536?new Uint16Array(count):new Uint32Array(count)
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
 let j=0,offset=0
 for(const part of parts){
  const first=part.vertexStart,last=first+part.vertices
  if(first<0||3*last>g.pos.length||part.start<0||part.start+part.count>g.indices.length)throw Error('网格越界 '+id)
  const pigment=linear(part.color).map(x=>Math.round(x*65535))
  const graded=(part.surface==='stone'||part.role==='tint')&&g.vertexColor
  pos.set(g.pos.subarray(first*3,last*3),offset*3)
  normal.set(g.normal.subarray(first*3,last*3),offset*3)
  for(let i=first;i<last;i++){
   const v=offset+i-first,k=3*v
   for(let d=0;d<3;d++){
    const x=pos[k+d]
    if(!Number.isFinite(x)||!Number.isFinite(normal[k+d]))throw Error('顶点或法线非有限值 '+id)
    if(x<min[d])min[d]=x
    if(x>max[d])max[d]=x
    if(color)color[4*v+d]=graded?Math.round(65535*rgb[g.vertexColor[3*i+d]]):pigment[d]
   }
   if(color)color[4*v+3]=65535
   if(uv){
    uv[v*2]=g.uv[i*2];uv[v*2+1]=g.uv[i*2+1]
    if(!Number.isFinite(uv[v*2]+uv[v*2+1]))throw Error('标签 UV 无效 '+id)
   }
  }
  for(let i=part.start;i<part.start+part.count;i++){
   const v=g.indices[i]
   if(v<first||v>=last)throw Error('三角形越界 '+id)
   indices[j++]=v-first+offset
  }
  offset+=part.vertices
 }
 const attributes={POSITION:accessor(pos,3,{min,max}),NORMAL:accessor(normal,3)}
 if(color)attributes.COLOR_0=accessor(color,4,{normalized:true})
 if(uv)attributes.TEXCOORD_0=accessor(uv,2)
 return {attributes,indices:accessor(indices,1),material:index}
}


// Recover only the embedded recipe. No glTF mesh data, scripts or external
// resources are loaded. For a full district this avoids reading the large BIN.
export async function readBlueprint(file){
 if(!file||!Number.isSafeInteger(file.size)||!file.slice||file.size<2)throw Error('文件为空或无法读取')
 const first=new DataView(await file.slice(0,20).arrayBuffer())
 const gltf=first.byteLength>=4&&first.getUint32(0,true)===0x46546c67
 let start=0,size=file.size
 if(gltf){
  if(first.byteLength<20||first.getUint32(4,true)!==2||first.getUint32(8,true)!==file.size||first.getUint32(16,true)!==0x4e4f534a)throw Error('GLB 文件头或长度无效')
  start=20;size=first.getUint32(12,true)
  if(!size||size%4||start+size>file.size)throw Error('GLB 描述段不完整')
 }
 // Guard JSON parsing in the UI independently of the size of binary geometry.
 if(size>128*1024*1024)throw Error('蓝图描述过大')
 let data
 try{data=JSON.parse((await file.slice(start,start+size).text()).replace(/^\uFEFF/,''))}
 catch{throw Error('无法读取蓝图。请使用棕榈湾导出的 JSON 或 GLB。')}
 if(gltf){
  if(data?.asset?.version!=='2.0'||!data.extras?.blueprint)throw Error('这个 GLB 没有可恢复的棕榈湾蓝图')
  data=data.extras.blueprint
 }
 if(!['palm-bay.plot/1','palm-bay.instances/1','palm-bay.branch/1','square-plot/1'].includes(data?.schema))throw Error('未识别的棕榈湾蓝图版本')
 return data
}

/** Export generated instances in meters, right-handed, +Y up. */
export async function plotGLB(nodes,{name='Palm Bay',blueprint}={}){
 if(!Array.isArray(nodes)||nodes.length===0)throw Error('导出需要至少一个实例')
 const scene={name,nodes:[]}
 const doc={asset:{version:'2.0',generator:'Palm Bay procedural plot'},scene:0,scenes:[scene],
  extras:{units:'m',up:'Y',blueprint},nodes:hierarchy(scene,nodes)}
 const {view,accessor,finish}=binaryWriter(doc)
 const images=new Map(),models=new Map()
 for(const n of nodes){
  if(models.has(n.model))continue
  models.set(n.model,undefined)
  for(const p of n.model.parts)if(p.texture)images.set(p.texture,null)
 }
 if(images.size){
  doc.samplers=[{wrapS:33071,wrapT:33071,magFilter:9729,minFilter:9987}]
  doc.images=[];doc.textures=[]
  for(const id of images.keys()){
   const bufferView=view(await labelPNG(id))
   const source=doc.images.push({name:'label '+doc.images.length,bufferView,mimeType:'image/png'})-1
   images.set(id,doc.textures.push({sampler:0,source})-1)
  }
 }
 const material=surfaces(doc,images)
 let since=Date.now()
 for(let i=0;i<nodes.length;i++){
  const {id,model:g}=nodes[i]
  if(!g.indices.length)continue
  let mesh=models.get(g)
  if(mesh===undefined){
   const buckets=new Map()
   for(const part of g.parts){
    if(!part.count)continue
    const spec=material(part,g,id)
    if(!buckets.has(spec.index))buckets.set(spec.index,{...spec,parts:[]})
    buckets.get(spec.index).parts.push(part)
   }
   const primitives=Array.from(buckets.values(),group=>primitive(g,group,accessor,id))
   mesh=(doc.meshes??=[]).push({name:id,primitives})-1
   models.set(g,mesh)
   if(typeof window!=='undefined'&&Date.now()-since>60){
    await new Promise(resolve=>setTimeout(resolve,0))
    since=Date.now()
   }
  }
  doc.nodes[i].mesh=mesh
 }
 return finish()
}
