// Shared projection for the shaded terrain and the direction diagram.
function projection(map) {
  const rad=Math.PI/180
  if(map.id==='west'){
    // Orthographic view across the Eurasian landmass.
    const b=43.6*rad,lon0=78,rx=484,ry=416,x0=map.w*.495,y0=map.h*.495
    return {
      project(lon,lat) {
        const c=(lon-lon0)*rad,t=lat*rad
        return [x0+rx*Math.cos(t)*Math.sin(c),y0-ry*(Math.cos(b)*Math.sin(t)-Math.sin(b)*Math.cos(t)*Math.cos(c))]
      },
      inverse(x,y) {
        const u=(x-x0)/rx,v=(y0-y)/ry,w=Math.sqrt(1-u*u-v*v)
        return [lon0+Math.atan2(u,w*Math.cos(b)-v*Math.sin(b))/rad,Math.asin(v*Math.cos(b)+w*Math.sin(b))/rad]
      }
    }
  }
  // Pacific-centred, with tapered meridians so both sides of the ocean remain visible.
  const lon0=154,x0=map.w*.5,y0=map.h*.54,ratio=map.w/331,sy=map.h/132
  const scale=lat=>ratio*(.84+.16*Math.cos(lat*rad*1.33))
  return {
    project(lon,lat){
      const delta=(lon-lon0+540)%360-180
      return [x0+delta*scale(lat),y0-lat*sy]
    },
    inverse(x,y){
      const lat=(y0-y)/sy
      return [lon0+(x-x0)/scale(lat),lat]
    }
  }
}
const maps=[
 // Destination, longitude/latitude, label centre, control point of the display arc.
 {id:'west',title:'新疆',w:822,h:414,origin:[86.9,43.3],caption:'向西开放',label:[461,113],destinations:[
   ['欧洲',19,48,74,77,314,54],
   ['中亚',62,42,255,198,369,157],
   ['西亚',47,30,132,278,299,216],
   ['南亚',77,20,337,368,381,263],
   ['华北',116.4,39.9,698,163,555,121],
   ['华东',121.47,31.23,751,230,579,164],
   ['华南',113.3,23.1,725,321,582,215]
 ]},
 {id:'sea',title:'粤港澳大湾区',w:978,h:414,origin:[113.65,22.47],caption:'向海开放',label:[371,49],destinations:[
   ['欧洲',8,50,49,67,208,37],
   ['西亚',53,25,144,149,272,112],
   ['非洲',25,-22,68,277,206,186],
   ['东南亚',104,1.35,303,251,344,180],
   ['东北亚',140,36,551,92,405,101],
   ['大洋洲',148,-31,513,358,446,233],
   ['北美洲',-118,34,817,98,569,102],
   ['南美洲',-55,-27,855,335,722,152]
 ]}
]
module.exports={maps,projection}
