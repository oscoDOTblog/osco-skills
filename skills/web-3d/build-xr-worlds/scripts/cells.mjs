// Pure functions. Coordinates are absolute world meters on the XZ plane.
function mix(x) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return (x ^ (x >>> 16)) >>> 0
}
function sample(seed, x, z, lane) {
  return mix(mix(mix(mix(seed) ^ x) ^ z) ^ lane) / 4294967296
}
function distanceToSegment(x,z,[ax,az],[bx,bz]) {
  const dx=bx-ax, dz=bz-az
  const u=Math.min(1,Math.max(0,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz || 1)))
  return Math.hypot(x-ax-u*dx,z-az-u*dz)
}
export function cell(ix, iz, {
  seed=17, slots=8, spacing=4, radius=.6, density=.65, variants=1,
  corridors=[], heightAt=()=>0, accepts=()=>true
}={}) {
  if (![seed,ix,iz,slots,variants].every(Number.isSafeInteger) ||
      slots<1 || variants<1 || ![spacing,radius,density].every(Number.isFinite) ||
      spacing<=0 || radius<0 || spacing<2*radius || density<0 || density>1)
    throw new RangeError('Invalid grid, footprint or probability')
  for (const {points,halfWidth} of corridors) {
    if (!Array.isArray(points) || points.length<2 || !Number.isFinite(halfWidth) ||
        halfWidth<0 || points.some(p=>!Array.isArray(p) || p.length!==2 || !p.every(Number.isFinite)))
      throw new RangeError('Use world XZ polylines with a nonnegative halfWidth')
  }
  const out=[]
  for(let i=0;i<slots;i++) for(let j=0;j<slots;j++) {
    const gx=ix*slots+i, gz=iz*slots+j
    const r=k=>sample(seed,gx,gz,k)
    if (r(0)>=density) continue
    const x=gx*spacing+radius+r(1)*(spacing-2*radius)
    const z=gz*spacing+radius+r(2)*(spacing-2*radius)
    if(corridors.some(({points,halfWidth})=>points.some((p,k)=>
      k>0 && distanceToSegment(x,z,points[k-1],p)<=halfWidth+radius))) continue
    const y=heightAt(x,z)
    if(!Number.isFinite(y)) continue
    const item={id:seed+'/'+gx+'/'+gz,x,y,z,yaw:r(3)*Math.PI*2,variant:Math.floor(r(4)*variants)}
    if(accepts(item)) out.push(item)
  }
  return out
}

// Pass the previous visible level for hysteresis. Treat absence as a first lookup.
export function levelAt(distance, cuts, previous, margin=.1) {
  if(!Number.isFinite(distance) || distance<0 || !(margin>=0 && margin<1) ||
     cuts.some((c,i)=>!Number.isFinite(c) || c<=0 || (i && c<=cuts[i-1])))
    throw new RangeError('Require positive ascending distances and a margin in [0,1)')
  if(previous==null) return cuts.filter(c=>distance>=c).length
  let n=previous
  if(!Number.isInteger(n) || n<0 || n>cuts.length) throw new RangeError('Invalid previous level')
  while(n<cuts.length && distance>=cuts[n]*(1+margin)) n++
  while(n>0 && distance<cuts[n-1]*(1-margin)) n--
  return n
}
