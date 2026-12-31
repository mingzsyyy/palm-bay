// Separate the WebGL drawing buffer from the sampling grid. After the colour
// resolve a canvas pixel maps directly to a screen pixel, including at 125% DPI.
export function displayPlan(w,h,dpr,preset='hd',fullscreen=false){
 const area=w*h
 const limit=Math.min(5120/Math.max(w,h),Math.sqrt(8.4e6/area))
 const density=Math.min(limit,Math.max(.5,dpr||1))
 const width=Math.max(1,Math.round(w*density)),height=Math.max(1,Math.round(h*density))
 let scale
 if(preset==='economy')scale=Math.min(density,Math.sqrt(2.4e6/area))
 else{
  const high=preset==='ultra'||fullscreen
  const budget=high?8294400:4665600
  // Never discard native detail on the HD / Ultra profiles. Spend the
  // remaining budget on subpixel lines, railings and high-contrast signs.
  scale=Math.max(density,Math.min(limit,density*(high?2:1.6),Math.sqrt(budget/area)))
 }
 return {width,height,w:Math.max(1,Math.round(w*scale)),h:Math.max(1,Math.round(h*scale)),preset}
}
