// Detect the main exposed deck from model-space triangles. A roof can
// have several stacked skins or be split across materials by a skylight.
// Group coplanar faces first so covering two halves counts as one surface.
export const roofs=new Set(['diner_roof','record_roof','inn_roof','loft_roof',
 'north_roof','cinema_roof','service_roof','market_roof','watch_canopy','fuel_canopy'])
const cache=new WeakMap()
export function roofDeck(id,model){
 if(!roofs.has(id))return null
 if(cache.has(model))return cache.get(model)
 const {pos:p,normal:n,indices}=model,levels=new Map()
 let largest=0
 for(const part of model.parts){
  if(part.texture||part.lit)continue
  for(let i=part.start;i<part.start+part.count;i+=3){
   const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3
   if(n[a+1]<.999||n[b+1]<.999||n[c+1]<.999)continue
   const y=p[a+1]
   if(Math.abs(y-p[b+1])>.001||Math.abs(y-p[c+1])>.001)continue
   const area=.5*Math.abs((p[b]-p[a])*(p[c+2]-p[a+2])-(p[c]-p[a])*(p[b+2]-p[a+2]))
   if(area<.00001)continue
   const h=Math.round(1000*y)
   if(!levels.has(h))levels.set(h,{y,parts:new Set(),area:0,x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity})
   const deck=levels.get(h)
   deck.area+=area;largest=Math.max(largest,deck.area)
   deck.parts.add(part)
   deck.x0=Math.min(deck.x0,p[a],p[b],p[c]);deck.x1=Math.max(deck.x1,p[a],p[b],p[c])
   deck.z0=Math.min(deck.z0,p[a+2],p[b+2],p[c+2]);deck.z1=Math.max(deck.z1,p[a+2],p[b+2],p[c+2])
  }
 }
 // Reject parapet caps, machinery, flashings and the undersides of eaves.
 const deck=[...levels.values()].filter(d=>d.area>=Math.max(4,.65*largest)).sort((a,b)=>b.y-a.y)[0]??null
 cache.set(model,deck)
 return deck
}
