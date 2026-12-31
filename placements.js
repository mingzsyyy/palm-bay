// Free objects keep their own named slot. Existing district keys and all
// child overrides remain valid when one of their neighbours is removed.
import {catalog,cellAt,survey,placeModel,relativeContact,resolvePose,modelBottom,orderFor} from './recipe.js'
const disabled=new Set('palm_bay harbor_water boulevard_base basin_plinth cape_banks cape_sand wild_cape sand_key shell_bank quay_parking bay_turnaround bay_site palm_marina bay_service construction_cut site_cut'.split(' '))
export const canInsert=id=>Object.hasOwn(catalog,id)&&!id.startsWith('tile_')&&!disabled.has(id)
const movable=new Set('coast_convertible bloom_trough slat_bench steel_bin hydrant soda_vendor parking_clock menu_easel press_box recycle_cart cycle_stop curb_litter backdoor_sort vinyl_carrier street_board snack_wrapper gutter_leaves fishing_spot pier_buoy'.split(' '))
export const wetProp=id=>['pier_buoy','harbor_boat','berthed_launch','reef_knuckle','sea_window','pier_station','pier_deck','watch_station','rock_apron','rock_pool','cape_tidepool'].includes(id)
const ROOTKEY=/^root\.([a-z][a-z0-9_]*)~(free[1-9]\d{0,6}|[1-9]\d*)$/
const own=(key,p)=>key===p||key.startsWith(p+'.')
export function isAdded(key){
 const m=key.match(ROOTKEY)
 return !!m&&m[2].startsWith('free')
}
export const canMove=key=>isAdded(key)||!!key.match(ROOTKEY)&&movable.has(key.split('.')[1].split('~')[0])
export function readPose(key,v){
 const parts=key.match(ROOTKEY)
 if(!parts||!canMove(key)||!canInsert(parts[1])||!v||typeof v!=='object'||Array.isArray(v))throw Error('实例位置格式错误')
 const {x,z,yaw=0,offset=0,anchor='ground',seat=false}=v
 if(![x,z,yaw,offset].every(Number.isFinite)||Math.abs(offset)>65||Math.abs(yaw)>1e5||cellAt(x,z)<0||typeof seat!=='boolean'||!['water','ground','surface'].includes(anchor))throw Error('请检查摆放坐标与高度')
 const pose={x,z,yaw,offset,anchor,seat}
 if(anchor==='surface'){
  const {key:target,u,v:localZ,h,angle}=v.contact??{}
  if(typeof target!=='string'||!/^root(?:\.[a-z][a-z0-9_]*~[\w-]+){1,10}$/.test(target)||own(target,key)||![u,localZ,h,angle,v.datum].every(a=>Number.isFinite(a)&&Math.abs(a)<1e5))throw Error('贴合位置无效')
  pose.datum=v.datum
  pose.contact={key:target,u,v:localZ,h,angle}
 }
 return pose
}
export {relativeContact,resolvePose,modelBottom}
export function validatePlacements(edits){
 const positioned=new Map()
 for(const [key,q] of Object.entries(edits)){
  // Setting a key to undefined removes a local override in memory. The
  // JSON reader independently rejects non-object values on import.
  if(q===undefined)continue
  if(q.pose)positioned.set(key,readPose(key,q.pose))
  const branch=key.split('.').slice(0,2).join('.')
  if(isAdded(branch)&&!edits[branch]?.pose)throw Error('新增实例缺少落点')
 }
 orderFor(positioned)
 return positioned
}
export function layDistrict(world,edits,cache,height){
 const placed=validatePlacements(edits)
 if(!placed.size)return world
 const index=new Map(world.map(n=>[n.key,n]))
 const generated=new Map()
 for(const key of orderFor(placed)){
  const [id,slot]=key.split('.')[1].split('~')
  const current=index.get(key)
  if(!current&&!isAdded(key))continue
  const pose=resolvePose(placed.get(key),index)
  const overrides={}
  for(const k of Object.keys(edits)){
   if(own(k,key))overrides['root'+k.slice(key.length)]=edits[k]
  }
  const data=placeModel({id,slot,...pose,values:current?.inherited,edits:overrides},cache,height,survey.sea)
  const delta=pose.seat?data.at(-1).y-modelBottom(data):0
  if(current)for(const k of index.keys())if(own(k,key))index.delete(k)
  for(const n of data){
   n.y+=delta
   n.placement=key
   if(n.key===key)n.pose=pose
   index.set(n.key,n)
  }
  generated.set(key,data)
 }
 // Replacements occupy their original instance order. New slots follow the
 // built-in siblings and precede the district root.
 const out=[]
 for(const n of world){
  const k=n.key.split('.').slice(0,2).join('.')
  if(generated.has(k)){
   if(k===n.key)out.push(...generated.get(k))
  }else if(n.key!=='root')out.push(n)
 }
 for(const key of placed.keys())if(isAdded(key))out.push(...generated.get(key))
 out.push(world.at(-1))
 return out
}
export function planPlacement(state,edits,{id,source,move,pose}){
 if(!canInsert(id))throw Error('请在搭建台编辑这组地形')
 let key=move
 if(!key){
  let i=1
  while(state.index.has('root.'+id+'~free'+i)||edits['root.'+id+'~free'+i])i++
  key='root.'+id+'~free'+i
 }else if(state.index.get(key)?.id!==id||!canMove(key))throw Error('不可移动这个实例')
 const clean=readPose(key,pose),next={...edits}
 const values={...edits[key],pose:clean}
 if(!move&&source){
  const from=state.index.get(source)
  if(from?.id!==id)throw Error('复制来源无效')
  for(const p of catalog[id].controls)if(from.params[p.key]!==p.value)values[p.key]=from.params[p.key]
  for(const [path,q] of Object.entries(edits))if(path.startsWith(source+'.'))next[key+path.slice(source.length)]={...q}
 }
 next[key]=values
 validatePlacements(next)
 return {key,edits:next}
}
export function resetLocation(state,edits,key){
 if(!canMove(key))return edits
 const out={...edits}
 if(isAdded(key)){
  for(const [path,q] of Object.entries(out)){
   if(own(path,key)){delete out[path];continue}
   if(!q.pose?.contact||!own(q.pose.contact.key,key))continue
   // Leave any objects on the removed support at their last world position.
   const live=state.index.get(path)?.pose||q.pose
   const {x,z,yaw,offset,datum,seat}=live
   out[path]={...q,pose:{x,z,yaw,offset:Math.max(-65,Math.min(65,offset+datum-state.height(x,z))),anchor:'ground',seat}}
  }
 }else if(edits[key]?.pose){
  const {pose,...v}=edits[key]
  if(!Object.keys(v).length)delete out[key]
  else out[key]=v
 }
 return out
}

