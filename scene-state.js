import {build,catalog,surveyCells,survey,cellTag,heightAt,makeRelief,districtPalette} from './recipe.js'
import {layDistrict,readPose,validatePlacements,isAdded} from './placements.js'
export const ROOT='root'
export const parent=key=>key.slice(0,Math.max(0,key.lastIndexOf('.')))
export const inside=(key,ancestor)=>key===ancestor||key.startsWith(ancestor+'.')
export function lineage(key){
 const out=[]
 for(let k=key;k;k=parent(k))out.unshift(k)
 return out
}

// A path may identify a variant child that exists in only some of the
// matching parents. Keep all compatible parents until an explicit
// (one-based) ordinal is chosen, then scope every later step to it.
export function assetTarget(types,path){
 const list=Array.isArray(path)?path:String(path).replace(/^#/,'').split('/')
 let matches=[]
 for(let i=0;i<list.length&&i<64;i++){
  const key=list[i]
  if(/^\d+$/.test(key)&&matches.length){
   matches=[matches[Number(key)-1]??matches[0]];continue
  }
  let candidates=types.get(key)
  if(!candidates?.length)break
  if(matches.length){
   const scopes=new Set(matches.map(n=>n.key))
   candidates=candidates.filter(n=>{
    for(let q=parent(n.key);q;q=parent(q))if(scopes.has(q))return true
    return false
   })
  }
  if(!candidates.length)break
  matches=candidates
 }
 return matches[0]?.key
}

const schema='palm-bay.instances/6'
const prior={...survey,x:-36,z:-50,width:53,rows:65}
const oldSurvey={...prior,z:-26,width:42,rows:44}
// V24 and V25 share cell addresses. Only the default finish changed on
// the sand extension, seating terraces and the two northern exits.
const v24Types=new Map()
for(const [type,cells] of Object.entries({"water":[1,2,71,141,421,491,492,561,562,631,701,771,841,842,843,911,912,913,981,982,1051,1821,1822,1890,1891,1960,2101,2381,2451,2522,2592,2661,2662,2663,2731,2732,2801,2871,2957,2958,2959,2960,2961,2962,2963,2964,2965,2966,3011,3026,3027,3028,3029,3030,3031,3032,3033,3034,3035,3036,3096,3097,3098,3099,3100,3101,3102,3103,3165,3166,3167,3168,3169,3170,3171,3172,3235,3236,3237,3238,3304,3305,3306,3307,3374,3437,3438,3508,3509,3510],"shoal":[5,6,72,142,144,212,214,282,284,352,354,422,424,632,635,636,702,705,706,772,775,1052,1054,1122,1192,1194,1262,1753,1824,1962,1964,2032,2315,2384,2452,2525,2595,2596,2666,2802,2874,2944,2956,3015,3152,3223,3234,3294,3303],"grass":[8,78,147,217,287,357,358,427,428,429,498,499,568,638,708,777,778,779,848,918,988,1058,1059,1127,1128,1129,1197,1198,1265,1266,1334,1335,1336,1404,1405,1406,1474,1475,1476,1544,1545,1546,1615,1616,1685,1686,1755,1756,1757,1827,1828,1829,1898,1899,1967,1968,2037,2038,2107,2108,2178,2179,2248,2249,2318,2388,2389,2458,2459,2528,2529,2598,2668,2738,2739,2807,2808,2809,2877,2878,2947,2954,2955,3018,3023,3024,3025,3088,3089,3090,3091,3092,3093,3094,3160,3161,3162,3163],"path":[12,13,14,15,24,25,26]}))for(const cell of cells)v24Types.set(cell,type)
// Same square grid. Use the previous default at each modified coastal
// address to distinguish an explicit repaint from a generated finish.
const v25Types=new Map()
for(const [type,cells] of Object.entries({"shoal":[1,2,71,141,143,213,283,421,491,492,493,561,562,563,631,633,701,771,841,911,912,981,983,1051,1121,1191,1261,1542,1823,1890,1891,1894,1960,1961,2031,2101,2102,2172,2175,2242,2245,2314,2381,2451,2453,2524,2661,2662,2731,2801,2871,2872,2941,2942,3011,3012,3034,3035,3036,3082,3083,3103,3153,3154,3155,3169,3170,3171,3172,3224,3226,3295,3297,3298,3306,3307,3365,3366,3367,3368,3369,3370,3371,3372,3373,3374,3437,3438,3439,3440,3441,3442,3443,3508,3509,3510,3840,3841,3842,3843,3844,3845,3846,3909,3915,3916,3917,3979,3984,3985,4049,4053,4054,4119,4123,4189,4192,4260,4261,4262,4330,4331,4332,4401,4402],"sand":[72,142,212,282,352,422,494,632,702,772,982,1052,1054,1122,1124,1192,1262,1263,1332,1402,1682,1752,1829,1962,2032,2034,2452,2663,2732,2802,2944,2957,2959,2962,2963,3015,3025,3026,3027,3028,3029,3030,3031,3032,3033,3084,3094,3095,3096,3097,3098,3099,3100,3101,3102,3156,3157,3162,3163,3164,3165,3166,3167,3168,3225,3227,3228,3229,3232,3233,3234,3235,3236,3237,3238,3296,3299,3300,3301,3302,3303,3304,3305,3910,3911,3912,3913,3914,3980,3983,4050,4052,4120,4122,4190,4191],"grass":[148,218,709,849,1969,2879,2948,2952,2953,3019,3020,3021,3022,3981,3982,4051,4121],"water":[3786,3787,3788,3789,3790,3791,3792,3855,3856,3857,3858,3859,3860,3861,3862,3863,3925,3926,3927,3928,3929,3930,3931,3995,3996,3997,3998,3999,4000,4065,4066,4067,4068,4069,4135,4136,4137,4138,4206,4207,4208,4276,4277,4278,4347,4348]}))for(const cell of cells)v25Types.set(cell,type)
// V27 retains the survey grid. Recover the old finish by address before applying edits.
const v26Types=new Map()
for(const [type,cells] of Object.entries({"shoal":[2957,2959,2963,2964,2965,3025,3026,3028,3029,3031,3300,3301],"water":[3027,3032,3033,3034,3035,3097,3098,3099,3100,3101,3102,3103,3104,3105,3165,3166],"sand":[3086,3087,3158,3159,3160,3161,3230,3231]}))for(const i of cells)v26Types.set(i,type)
function coastFinish(cell,revision){
 if(revision==='8'&&v24Types.has(cell))return v24Types.get(cell)
 if(['8','9'].includes(revision)&&v25Types.has(cell))return v25Types.get(cell)
 if(['8','9','10'].includes(revision))return v26Types.get(cell)
}

function legacyTile(key,bounds=oldSurvey){
 const m=/^root\.(?:boulevard_base|harbor_water)~1\.tile_(\w+)~R(\d+)C(\d+)$/.exec(key)
 if(!m)return null
 const r=Number(m[2])-1,c=Number(m[3])-1
 if(c<0||c>=bounds.width||r<0||r>=bounds.rows)throw Error('旧地块地址错误')
 return surveyCells[(r+(bounds.z-survey.z)/2)*survey.width+c+(bounds.x-survey.x)/2]
}
// A painted road junction may still carry its original grouted finish.
// Preserve explicitly authored paving without restoring an entire default plaza.
function priorFinish(c){
 if(c.type!=='road')return coastFinish(c.cell,'8')??c.type
 if(c.z< -47.5)return 'path'
 if(c.x< -22.5&&c.z>=3&&c.z<10)return 'plaza'
 return c.type
}
const slotKey=c=>'root.'+c.region+'~1.'+c.id+'~'+c.address
const surveySlots=new Map(surveyCells.map(c=>[ROOT+'.'+c.region+'~1.'+c.id+'~'+c.address,c]))

// Preserve the fixed survey address while using the active material's controls.
export function replaceFinish(state,edits,key,material){
 const slot=surveySlots.get(key),tile=state.index.get(key)
 if(!tile||!slot||!districtPalette(slot.cell).includes(material))throw Error('不支持的地表材质')
 const active='tile_'+material
 if(tile.id===active)return edits
 const next={...edits},values=adaptFinish(slot,material,edits[key]||{})
 if(Object.keys(values).length)next[key]=values
 else delete next[key]
 return next
}
export function adaptFinish(slot,material,old){
 const controls=catalog['tile_'+material].controls,values={}
 if(material!==slot.type)values.material=material
 for(const q of controls){
  const val=old[q.key]
  if(val!==undefined)values[q.key]=Math.min(q.max,Math.max(q.min,val))
 }
 return values
}
export function serialize(edits){
 return JSON.stringify({schema,scene:'palm_bay',edits},null,2)
}
export function deserialize(json){
 let data=JSON.parse(json)
 if(data?.schema==='palm-bay.plot/1')data=planOverrides(data)
 if(['palm-bay.instances/1','palm-bay.instances/2','palm-bay.instances/3','palm-bay.instances/4','palm-bay.instances/5'].includes(data?.schema)&&data.edits&&typeof data.edits==='object'&&!Array.isArray(data.edits)){
  data={...data,schema,edits:Object.fromEntries(Object.entries(data.edits).map(([k,v])=>{
   const c=legacyTile(k,(data.schema.endsWith('/3')||data.schema.endsWith('/4')||data.schema.endsWith('/5'))?survey:data.schema.endsWith('/2')?prior:oldSurvey)
   if(c&&v&&typeof v==='object'&&!Array.isArray(v)&&!v.material&&priorFinish(c)!==c.type&&Object.hasOwn(v,'joint'))v={...v,material:priorFinish(c)}
   return [c?slotKey(c):k,v]
  }))}
 }
 const object=v=>v&&typeof v==='object'&&!Array.isArray(v)
 if(data?.schema!==schema||data.scene!=='palm_bay'||!object(data.edits))throw Error('方案格式不匹配')
 const edits={}
 const rows=Object.entries(data.edits)
 if(rows.length>18000)throw Error('实例数过多')
 for(const [key,values] of rows){
  if(!/^root(?:\.[a-z][a-z0-9_]*~[\w-]+){0,10}$/.test(key)||!object(values))throw Error('实例路径错误')
  let id=key===ROOT?'palm_bay':key.split('.').pop().split('~')[0]
  const params={}
  const slot=surveySlots.get(key)
  if(id.startsWith('tile_')&&!slot)throw Error('未知地块编号')
  if(Object.hasOwn(values,'material')){
   if(!slot||!districtPalette(slot.cell).includes(values.material))throw Error('地块材质与区域不符')
   if(values.material!==slot.type)params.material=values.material
   id='tile_'+values.material
  }
  for(const [k,v] of Object.entries(values)){
   if(k==='material')continue
   if(k==='pose'){params.pose=readPose(key,v);continue}
   const c=catalog[id]?.controls?.find(c=>c.key===k)
   if(!c||!Number.isFinite(v)||v<c.min||v>c.max||c.step===1&&!Number.isInteger(v))throw Error('实例参数错误')
   params[k]=v
  }
  if(Object.keys(params).length)edits[key]=params
 }
 validatePlacements(edits)
 return edits
}

// One entry per recipe. A nested use takes precedence over a loose placement
// of the same recipe. Physical keys, offsets and overrides always stay intact.
function makeDirectory(types,index,changed){
 const paths=new Map(),children=new Map(),owners=new Map(),edited=new Set()
 const root=index.get(ROOT).id
 for(const [id,items] of types){
  if(id===root)continue
  const exemplar=items.reduce((a,b)=>lineage(a.key).length>=lineage(b.key).length?a:b)
  const owner=index.get(parent(exemplar.key)).id
  owners.set(id,owner)
  if(!children.has(owner))children.set(owner,[])
  children.get(owner).push(id)
 }
 for(const [id,items] of types){
  const path=[]
  for(let p=id;p;p=owners.get(p)){
   if(path.includes(p))throw Error('Recursive asset '+p)
   path.unshift(p)
  }
  paths.set(id,path)
  // The first occurrence follows the branch visible in the directory.
  if(items.length>1){
   const score=n=>lineage(n.key).filter((k,i)=>index.get(k).id===path[i]).length
   const rank=new Map(items.map(n=>[n,score(n)]))
   items.sort((a,b)=>rank.get(b)-rank.get(a))
  }
  items.forEach((n,i)=>n.globalOrdinal=i+1)
  if(items.some(n=>changed.has(n.key)))for(const p of path)edited.add(p)
 }
 function target(id,selection,previous,subset=null){
  const items=subset||types.get(id),cur=index.get(selection)
  if(cur.id===id){
   const next=subset?items.indexOf(cur)+1:cur.globalOrdinal
   return items[next%items.length].key
  }
  // A new child follows the actual booth/meal just picked. If that copy
  // has no matching child, walk back up its physical ancestry.
  const last=items.find(n=>n.key===previous)
  for(let k=selection;k;k=parent(k)){
   if(last&&inside(last.key,k))return last.key
   const child=items.find(n=>inside(n.key,k))
   if(child)return child.key
  }
  return items[0].key
 }
 return {root,children,paths,edited,target}
}

// The directory shows a type only once. Text can refer to an ancestor
// outside its canonical folder. Filter by live scene paths, keeping the
// original instance order and the exact eligible keys for cycling.
export function matchingInstances(state,words,family='',edits={}){
 const {types,directory,index}=state
 const matches=new Set(),included=new Set(),subsets=new Map(),texts=new Map()
 const fullText=id=>{
  if(texts.has(id))return texts.get(id)
  const p=catalog[id],text=(p.id+' '+p.name+' '+p.desc).normalize('NFKC').toLowerCase()
  texts.set(id,text);return text
 }
 for(const [id,all] of types){
  if(id==='palm_bay'||family&&family!=='@edited'&&catalog[id].family!==family)continue
  const own=fullText(id),missing=words.filter(word=>!own.includes(word))
  if(words.length&&missing.length===words.length)continue
  let rows=family==='@edited'?all.filter(n=>edits[n.key]):all
  if(missing.length)rows=rows.filter(n=>{
   const branch=lineage(n.key).slice(1,-1).map(key=>fullText(index.get(key).id))
   return missing.every(term=>branch.some(text=>text.includes(term)))
  })
  if(!rows.length)continue
  matches.add(id)
  if(rows.length!==all.length)subsets.set(id,rows)
  for(const k of directory.paths.get(id))included.add(k)
 }
 return {matches,included,subsets}
}

export function compose(cache,edits){
 const original=build('palm_bay',{},cache,edits,true)
 const relief=makeRelief(original.filter(n=>n.id.startsWith('tile_')&&(n.params.rise||n.params.east||n.params.south)))
 const height=(x,z)=>heightAt(x,z)+relief.point(x,z)
 const world=layDistrict(original,edits,cache,height)
 const index=new Map(),groups=new Map(),types=new Map(),changed=new Set(),tiles=[]
 for(const n of world){
  index.set(n.key,n)
  if(n.id.startsWith('tile_'))tiles[n.params.cell]=n
  if(!types.has(n.id))types.set(n.id,[])
  types.get(n.id).push(n)
  if(edits[n.key])for(const k of lineage(n.key))changed.add(k)
  const parentKey=parent(n.key)
  if(!groups.has(parentKey))groups.set(parentKey,new Map())
  const group=groups.get(parentKey)
  if(!group.has(n.id))group.set(n.id,[])
  n.ordinal=group.get(n.id).push(n)
 }
 if(cache.size>480){
  const used=new Set(world.map(n=>n.code))
  for(const code of cache.keys())if(!used.has(code))cache.delete(code)
 }
 function siblings(key){return groups.get(parent(key)).get(index.get(key).id)}
 function local(key){
  if(key===ROOT)return world
  const p=index.get(key),c=Math.cos(p.a),s=Math.sin(p.a)
  return world.filter(n=>inside(n.key,key)).map(n=>{
   const dx=n.x-p.x,dz=n.z-p.z
   return {...n,x:dx*c-dz*s,y:n.y-p.y,z:dx*s+dz*c,a:n.a-p.a}
  })
 }
 // Preserve the selected sub-item when switching, e.g. second drink in another booth.
 function switchBranch(key,from,to){
  let next=to
  for(const step of lineage(key).slice(lineage(from).length)){
   const n=index.get(step),set=groups.get(next)?.get(n.id)
   if(!set)break
   const exact=next+step.slice(parent(step).length)
   next=index.has(exact)?exact:(set[n.ordinal-1]??set[0]).key
  }
  return next
 }
 return {world,index,groups,types,tiles,height,siblings,local,switchBranch,changed,directory:makeDirectory(types,index,changed)}
}



// An individual GLB only restores its surveyed branch. Other overrides and
// free placements survive. Keep the original slot even on a repainted tile.
export function branchPlan(state,edits,key){
 const n=state.index.get(key)
 if(!n||key===ROOT)throw Error('请选择一个实例')
 return {
  schema:'palm-bay.branch/1',scene:'palm_bay',survey,key,asset:n.id,parameters:{...n.params},
  edits:Object.fromEntries(Object.entries(edits).filter(([s])=>inside(s,key)).map(([s,v])=>['root'+s.slice(key.length),structuredClone(v)])),
  transform:[n.x,n.y,n.z,n.a]
 }
}
export function recoverBranch(state,edits,plan){
 if(plan&&typeof plan.key==='string'&&(!plan.survey||plan.survey.width===53||!state.index.has(plan.key))){
  const tile=legacyTile(plan.key,!plan.survey?oldSurvey:plan.survey.width===53?prior:survey)
  if(tile)plan={...plan,key:slotKey(tile),parameters:{...plan.parameters,cell:tile.cell}}
 }
 const {schema,scene,key,asset,edits:local,parameters:values}=plan??{}
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)
 if(schema!=='palm-bay.branch/1'||scene!=='palm_bay'||!obj(local)||!obj(values)||!Object.hasOwn(catalog,asset)||
    typeof key!=='string'||!/^root(?:\.[a-z][a-z0-9_]*~[\w-]+){1,10}$/.test(key))throw Error('单件蓝图格式无效')
 const n=state.index.get(key),slot=surveySlots.get(key)
 if(!n&&!(isAdded(key)&&local.root?.pose))throw Error('当前场景缺少该实例，请先载入完整组合或整景')
 if(slot){
  if(!asset.startsWith('tile_')||!districtPalette(slot.cell).includes(asset.slice(5))||slot.cell!==values.cell)throw Error('地块蓝图与原地址不匹配')
 }else if((n?.id??key.split('.')[1].split('~')[0])!==asset)throw Error('蓝图资产与实例不匹配')
 const next=Object.fromEntries(Object.entries(edits).filter(([k])=>!inside(k,key)))
 for(const [k,value] of Object.entries(local)){
  if(!inside(k,ROOT)||!obj(value))throw Error('局部路径错误')
  next[key+k.slice(4)]={...value}
 }
 const cur=next[key]??={}
 if(slot){
  if(asset===slot.id)delete cur.material
  else cur.material=asset.slice(5)
 }
 const spec=catalog[asset].controls
 for(const [k,value] of Object.entries(values)){
  if(k==='cell'&&slot)continue
  const c=spec.find(v=>v.key===k)
  if(!c||!Number.isFinite(value)||value<c.min||value>c.max||c.step===1&&!Number.isInteger(value))throw Error('参数超出该模型的有效范围')
  if(n?.bound?.includes(k)){
   if(n.params[k]!==value)throw Error('联动尺寸已变化，请导入上级组合')
   delete cur[k]
  }else if(!Object.hasOwn(cur,k)&&value!==(n?.inherited[k]??c.value))cur[k]=value
 }
 if(!Object.keys(cur).length)delete next[key]
 return deserialize(serialize(next))
}

// Reproducible district blueprint. Coordinates and heights are derived survey
// information. Only user overrides are replayed so that inheritance stays live.
export function serializePlot(state,edits){
 const sceneEdits={...edits}
 const cells=surveyCells.map(({cell,address,id,x,z})=>{
  const n=state.tiles[cell]
  delete sceneEdits[n.key]
  const values={...edits[n.key]}
  delete values.material
  return {address,id:n.id,x,z,level:+state.height(x,z).toFixed(4),values}
 })
 return JSON.stringify({schema:'palm-bay.plot/1',scene:'palm_bay',revision:'11',survey,cells,sceneEdits},null,2)
}
function planOverrides(plan){
 const old=plan.revision==='6',bounds=old?oldSurvey:plan.revision==='7'?prior:survey
 if(plan.scene!=='palm_bay'||(!old&&!['7','8','9','10','11'].includes(plan.revision))||!Array.isArray(plan.cells)||plan.cells.length!==bounds.width*bounds.rows||!plan.sceneEdits||Array.isArray(plan.sceneEdits)||typeof plan.sceneEdits!=='object')throw Error('地块版本不匹配')
 if(Object.entries(bounds).some(([k,v])=>plan.survey?.[k]!==v))throw Error('地块范围不匹配')
 const edits={...plan.sceneEdits}
 for(const [i,item] of plan.cells.entries()){
  if(bounds!==survey){
   const row=Math.floor(i/bounds.width),col=i%bounds.width
   const address='R'+String(row+1).padStart(2,'0')+'C'+String(col+1).padStart(2,'0')
   if(item?.address!==address||item?.x!==-35+col*2||item?.z!==bounds.z+1+row*2||!item.values||typeof item.values!=='object')throw Error('旧地块地址不匹配')
   const c=surveyCells[(row+(bounds.z-survey.z)/2)*survey.width+col+17]
   if(!districtPalette(c.cell).includes(item.id?.slice(5)))throw Error('旧地块材质不匹配')
   const changed=Object.keys(item.values).length>0
   const wasDefault=item.id==='tile_'+priorFinish(c)
   const repaint=!wasDefault&&(!old||c.region==='boulevard_base')
   if(changed||repaint)edits[slotKey(c)]=c.id===item.id||wasDefault&&!Object.hasOwn(item.values,'joint')?item.values:{...item.values,material:item.id.slice(5)}
   continue
  }
  const c=surveyCells[i]
  if(c.address!==item?.address||item.x!==c.x||item.z!==c.z||!districtPalette(i).some(t=>'tile_'+t===item.id)||!item.values||Array.isArray(item.values)||typeof item.values!=='object'||Object.hasOwn(item.values,'material'))throw Error('地块地址或材质错误')
  if(item.id==='tile_'+coastFinish(i,plan.revision)&&!Object.hasOwn(item.values,'joint')){
   if(Object.keys(item.values).length)edits[slotKey(c)]=item.values
   continue
  }
  if(c.id===item.id&&!Object.keys(item.values).length)continue
  let region=c.region
  const key=ROOT+'.'+region+'~1.'+c.id+'~'+cellTag(i)
  edits[key]=c.id===item.id?item.values:{material:item.id.slice(5),...item.values}
 }
 return {scene:'palm_bay',schema,edits}
}

