/**
 * All positions are in the projection frame of the baked Three.js camera.
 * Distances are arc lengths, so the packets keep the same speed on bends,
 * and the tail of a queue stops upstream of its head.
 */
export type Point = [number,number];
export type Stroke = {d:string; points:Point[]; lengths:number[]; size:number};
export const portals:Point[]=[[1062,552],[552,259],[521,348],[633,575]];
export const junction:Point=[807,374];
const channels:Point[][]=[
  [portals[0],[1048,520],[964,491],[834,463],[776,426],[774,390],junction],
  [portals[1],[611,283],[678,337],[730,364],junction],
  [portals[2],[583,365],[656,375],[725,378],junction],
  [portals[3],[663,558],[689,486],[729,413],[759,387],junction],
];

// Interpolate control points with a Catmull–Rom spline, sampled only once
// when a route changes. This also provides a cheap, shared distance lookup.
function path(knots:Point[]):Stroke {
  const points:Point[]=[knots[0]], lengths=[0];
  let size=0;
  for(let i=1;i<knots.length;i++){
    const a=knots[i-2]||knots[0],b=knots[i-1],c=knots[i],d=knots[i+1]||c;
    for(let n=1;n<=22;n++){
      const t=n/22;
      function axis(k:0|1){
        return b[k]+t*.5*(c[k]-a[k]+t*(2*a[k]-5*b[k]+4*c[k]-d[k]+t*(3*(b[k]-c[k])+d[k]-a[k])));
      }
      const x=axis(0), y=axis(1), prev=points[points.length-1];
      size+=Math.hypot(x-prev[0],y-prev[1]);
      lengths.push(size);
      points.push([x,y]);
    }
  }
  return {points,lengths,size,d:line(points)};
}

function line(points:Point[]) {
  return 'M'+points.map(([x,y])=>x.toFixed(1)+' '+y.toFixed(1)).join('L');
}

export function at(stroke:Stroke,dist:number) {
  const {points,lengths,size}=stroke;
  const s=Math.max(0,Math.min(size,dist));
  let lo=0,hi=lengths.length-1;
  while(lo+1<hi) {
    const m=(lo+hi)>>1;
    if(lengths[m]<s)lo=m;
    else hi=m;
  }
  const [x,y]=points[lo], dx=points[hi][0]-x, dy=points[hi][1]-y;
  const f=(s-lengths[lo])/(lengths[hi]-lengths[lo]||1);
  return {x:x+dx*f,y:y+dy*f,angle:Math.atan2(dy,dx)*180/Math.PI};
}

export function join(...strokes:Stroke[]):Stroke {
  const points:Point[]=[],lengths:number[]=[];
  let size=0;
  for(const s of strokes){
    const from=points.length?1:0;
    points.push(...s.points.slice(from));
    lengths.push(...s.lengths.slice(from).map(x=>size+x));
    size+=s.size;
  }
  return {size,points,lengths,d:line(points)};
}

export function entry(i:number,g:number):Stroke {
  const h=810*(.293+i*.113), first:Point=[197,h];
  // Keep each entry clear of the four geography labels. The first and
  // last knots keep a common tangent on either side of each landmark.
  const upper:Point=[255,h*.47+127], lower:Point=[248,h*.41+247];
  switch(g){
    case 0: return path([first,lower,[310,439],[424,460],[523,466],[614,511],[716,573],[889,599],[1028,579],portals[0]]);
    case 1: return path([first,upper,[317,235],[413,220],[484,232],portals[1]]);
    case 2: return path([first,upper,[314,283],[398,290],[456,307],portals[2]]);
    default:return path([first,lower,[310,435],[426,450],[524,464],[580,527],[609,565],portals[3]]);
  }
}

export const tributaries=channels.map(path);
// Locally provided inputs from the other two collaborating areas.
export const partners=[[1,2],[2,0],[1,0],[1,0]];
export const exits=[0,1,2,3].map(i=>{
  const y=810*(.309+i*.141);
  return path([junction,[877,363],[965,314+i*13],[1054,268+i*43],[1130,y*.83+46],[1194,y]]);
});

// Deliberately independent of the example. The overview describes a mix of
// inputs, not a fixed one-to-one assignment of factors to cities.
export const network:Stroke[]=[
  join(path([[197,237],[312,215],[441,223],portals[1]]),tributaries[1]),
  join(path([[197,329],[308,304],[428,311],portals[2]]),tributaries[2]),
  path([[197,420],[346,404],[515,431],[619,415],[728,389],junction]),
  path([[197,512],[349,483],[510,499],[603,488],[673,448],[740,393],junction]),
  join(path([[197,604],[328,570],[478,595],[564,596],portals[3]]),tributaries[3]),
  tributaries[0],
];

// Clear the title, the project name and the approaching queue. Choose a
// side of the barrier in camera coordinates, without any layout reads.
export function callout(s:Stroke,dist:number) {
  const lock=at(s,dist);
  const candidates:Point[]=[[0,-82],[0,82],[-52,-77],[52,-77],[60,74],[-60,74],
    [-64,-60],[64,-60],[104,-55],[-104,-55],[104,55],[-104,55],[38,-117],[-38,-117],[116,0],[-116,0]];
  const queue=Array.from({length:6},(_,i)=>at(s,dist-20-i*Math.min(20,dist/8.3)));
  let best=candidates[0],cost=Infinity;
  for(const offset of candidates){
    const x=lock.x+offset[0],y=lock.y+offset[1];
    if(x<266||x>1147||y<186||y>608) continue;
    if(x>517&&x<1018&&y<305) continue;
    if(queue.some(q=>Math.abs(q.x-x)<79&&Math.abs(q.y-y)<38)) continue;
    let hits=0;
    for(const [a,b] of s.points){
      if(Math.abs(a-x)<72&&Math.abs(b-y)<37) hits++;
    }
    if(hits<cost) {cost=hits;best=offset;}
    if(!hits)break;
  }
  return best;
}

export type Arrangement = {
  inlet:Stroke;
  inside:Stroke;
  outlet:Stroke;
  route:Stroke;
  support:Stroke[];
  gates:number[];
};
export function plan(marks:number[]):Arrangement {
  const [element,gate,market]=marks;
  const inlet=entry(element,gate),inside=tributaries[gate],outlet=exits[market];
  const before=inlet.size, after=before+inside.size;
  const route=join(inlet,inside,outlet);
  const peers=partners[gate];
  return {
    inlet,inside,outlet,route,support:peers.map(i=>tributaries[i]),
    gates:[before-Math.min(86,before*.23),before+inside.size*.47,after+outlet.size*.34,after+outlet.size*.72],
  };
}
