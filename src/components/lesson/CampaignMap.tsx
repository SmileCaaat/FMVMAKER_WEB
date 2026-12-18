import { useMemo } from 'react';
import '../../vendor/mapstage/mapstage-story.js';
import type { MapStageRuntime, LngLat, Camera, StorySite } from '../../types/mapstage';
import type { CampaignLesson } from '../../types/lesson';

const ms = (globalThis as typeof globalThis & { MapStage: MapStageRuntime }).MapStage;
const W = 1180;
const H = 828;
// Match scripts/long-march/relief.py. Both layers use the same Mercator
// camera, so river bends, labels and route heads stay registered at all zooms.
const raster: Camera = { center: [107.4,28.1], zoom: Math.log2(384*360/512), bearing: 0, pitch: 0 };
const xy = (p: { x:number; y:number }) => p.x.toFixed(2) + ',' + p.y.toFixed(2);

function useAtlas(lesson: CampaignLesson) {
  return useMemo(() => {
    const { story } = lesson;
    ms.validateStory(story);
    const points = new Map(story.sites.map(s => [s.id, s.lngLat]));
    const shots = story.shots.map((shot,i) => ({
      ...shot, ...ms.fitCamera([
        ...shot.fit.map(id => points.get(id)!), ...story.routes[i].coords,
        ...lesson.stages[i].prediction?.options.map(o=>o.target) ?? [],
      ], {
        width: W, height: H, padding: { left: 172, top: 173, right: 176, bottom: 171 }, maxZoom: 9.35,
      }),
    }));
    const water = Object.entries(lesson.rivers).map(([name,lines]) => ({
      name, path: lines.map(line => 'M'+line.map(p => xy(ms.projectGround(p,raster,4096,3072))).join('L')).join(''),
    }));
    return { shots, water, routes: story.routes.map(r => ({ ...r, coords: ms.shapeRoute(r.coords,r.curve) })) };
  }, [lesson]);
}

function placeLabels(sites: StorySite[], states: Record<string,string>, project: (p: LngLat)=>{x:number;y:number},
    reserved:{x:number; y:number; w:number}[]) {
  const boxes = [...reserved];
  return sites.slice().sort((a,b) => Number(states[b.id] === 'active') - Number(states[a.id] === 'active')).map(site => {
    const { x, y } = project(site.lngLat);
    const [dx,dy] = site.offset;
    const active = states[site.id] === 'active';
    const size = active ? 39 : site.river ? 29 : 34;
    const w = site.name.length*size + 15;
    const side = Math.sign(dx);
    const candidates = [
      [dx+side*w/2,dy], [0,-65], [0,65], [42+w/2,0], [-42-w/2,0],
      [52+w/2,-49], [-52-w/2,-49], [52+w/2,49], [-52-w/2,49], [0,100],[0,-100],
    ];
    const offset = candidates.find(([u,v]) => {
      const cx=x+u,cy=y+v;
      return cx>w/2+10 && cx<W-w/2-10 && cy>53 && cy<H-65 &&
        !boxes.some(b => Math.abs(cx-b.x)<(w+b.w)/2 + 7 && Math.abs(cy-b.y)<(b.w>=226?81:57)) &&
        !sites.some(s => {
          const p = project(s.lngLat);
          return s.id !== site.id && Math.abs(p.x-cx)<w/2+14 && Math.abs(p.y-cy)<34;
        });
    }) ?? candidates[0];
    const [u,v] = offset;
    boxes.push({x:x+u,y:y+v,w});
    const fill = site.river ? '#22566a' : active ? '#a01f16' : states[site.id]==='dim' ? '#786047' : '#332317';
    return <g key={site.id} transform={`translate(${x} ${y})`}>
      {!site.river && <>
        <line x2={u} y2={v} stroke="#442e20" strokeWidth="2.3" />
        <circle r={active ? 12 : 8} fill={fill} stroke="#fff3ce" strokeWidth="4" />
        {active && <circle r="19" stroke={fill} fill="none" strokeWidth="2.8" />}
      </>}
      <text x={u} y={v+size*.34} textAnchor="middle" fill={fill} fontSize={size} fontWeight="900"
        stroke="#fff2d0" strokeWidth="9" strokeLinejoin="round" paintOrder="stroke">{site.name}</text>
    </g>;
  });
}

export function CampaignMap({ lesson, scene, from, elapsed, revealed, terrain, choice, predict }: {
  lesson: CampaignLesson; scene: number; from: number; elapsed: number; revealed: boolean; terrain: string;
  choice?:number; predict:(i:number)=>void;
}) {
  const { shots, routes, water } = useAtlas(lesson);
  const { story, stages } = lesson;
  const time = story.shots[scene].t + Math.min(elapsed, 5.999);
  const shot = shots[scene];
  const history = scene >= 3;
  const prediction = stages[scene].prediction;
  const picking = !!prediction && !revealed;
  const cam = ms.cameraAt([
    { ...shots[from], t:0, push:0 }, { ...shot, t:1.25, move:1.25 },
    { ...shot, t:6.25, move:.25, zoom:shot.zoom + (shot.push || 0), push:0 },
  ], picking ? 1.25 : elapsed);
  const project = (p: LngLat) => ms.projectGround(p,cam,W,H);
  const center = project(raster.center);
  const scale = 2 ** (cam.zoom-raster.zoom);
  const line = (path: LngLat[]) => path.map(p => xy(project(p))).join(' ');
  const route = routes[scene];
  const progress = ms.smoothstep((time-route.draw[0])/(route.draw[1]-route.draw[0]));
  const trace = ms.sliceRoute(route.coords, picking ? 0 : progress);
  const marker = project(trace.head);
  const situation = routes.find(r => r.role === 'reaction' && r.hold === (scene+1)*6);
  const danger = situation && ms.sliceRoute(situation.coords, revealed ? 1 : (time-situation.draw[0])/(situation.draw[1]-situation.draw[0])).line;
  const focus = project(stages[scene].focus);
  const sites = story.sites.filter(s => shot.fit.includes(s.id) ||
    (history && ['chishui','maotai','tucheng','taiping','erlang','pass'].includes(s.id)) ||
    (!history && scene===0 && s.id==='jiang') || (scene===2 && s.id==='chishui'));
  const states = picking ? {} : ms.labelStates(story, time);
  const red = ms.SIDE_COLORS.red;
  const start = prediction && project(prediction.origin);
  const pins = picking ? prediction.options.map(o=>({...project(o.target),w:246,label:o.label})) : [];
  const reserved = [...pins,{x:W-75,y:88,w:95},{x:145,y:74,w:270}];
  if (picking && start) reserved.push({...start,w:47});
  if (!picking && progress>.98) reserved.push({...marker,w:53});
  return (
    <svg className="campaign-atlas" viewBox={`0 0 ${W} ${H}`} data-story={story.shots[scene].t}
      aria-label={stages[scene].title+(picking?'方向推测':'行进示意')} role={picking?'group':'img'}>
      <g transform={`translate(${center.x} ${center.y}) scale(${scale}) translate(-2048 -1536)`}>
        {terrain && <image href={terrain} width="4096" height="3072" />}
        {water.map(w => (
          <path d={w.path} key={w.name} fill="none" strokeLinejoin="round" strokeLinecap="round"
            stroke={w.name==='赤水河' ? '#216880' : '#4d8490'}
            strokeWidth={(w.name==='赤水河' || w.name==='长江' ? 5.8 : 3.5) / scale} />
        ))}
      </g>
      {history && routes.slice(3,scene).map(r => <polyline key={r.id} points={line(r.coords)}
        fill="none" stroke="#875446" strokeWidth="5.5" strokeLinejoin="round" strokeDasharray="3 9" strokeLinecap="round" />)}
      {revealed && !history && <g>
        {danger && <>
          <polyline points={line(danger)} fill="none" stroke="#253744" strokeWidth="40" strokeOpacity=".22" strokeLinecap="round" />
          <polyline points={line(danger)} fill="none" stroke="#364f63" strokeWidth="17" strokeDasharray="8 5" />
        </>}
      </g>}
      {!picking && <>
        <polyline points={line(trace.line)} stroke="#fff2c9" strokeWidth="18" fill="none" strokeLinejoin="round" />
        <polyline points={line(trace.line)} stroke={red} strokeWidth="10" fill="none" strokeLinejoin="round" strokeDasharray={history ? undefined : '23 12'} />
      </>}
      {scene===2 && <ellipse cx={focus.x} cy={focus.y} rx={174*progress} ry={105*progress}
        fill="#8d431320" stroke={red} strokeWidth="5.5" strokeDasharray="16 8" />}
      {revealed && <g transform={`translate(${focus.x} ${focus.y})`}>
        <circle r="45" fill="none" stroke={history ? red : '#263d50'} strokeWidth="5.5" strokeDasharray="230 10 30 13" />
        <circle r="52" fill="none" stroke="#fff2cc" strokeWidth="2.5" />
      </g>}
      {picking && start && <>
        {scene===3 && <polyline points={line(route.coords.slice(0,5))} stroke="#875446" strokeDasharray="4 9"
          strokeWidth="5" strokeLinecap="round" fill="none"/>}
        {pins.map((p,i)=><line key={i} x1={start.x} y1={start.y} x2={p.x} y2={p.y}
          stroke={choice===i?'#9a271d':'#1c423d'} strokeWidth={choice===i?9:5} strokeDasharray="12 9" />)}
      </>}
      <g fontFamily="'SimSun','STSong',serif">{placeLabels(sites,states,project,reserved)}</g>
      {picking && start && <g transform={`translate(${start.x} ${start.y})`}>
        <circle r="29" fill="#1e493c" stroke="#fff1c9" strokeWidth="5"/>
        <path d="M -7 18 V-15L 15 -8L -6 0" stroke="#f9e7be" strokeWidth="4.5" fill="#f9e7be" strokeLinejoin="round"/>
      </g>}
      {pins.map(({x,y,label},i)=><g key={label} role="button" tabIndex={0} className="campaign-prediction"
        aria-label={label} aria-pressed={choice===i} transform={`translate(${x} ${y})`}
        onClick={()=>predict(i)} onKeyDown={e=>{
          if (e.key==='Enter'||e.key===' ') {e.preventDefault();predict(i);}
        }}>
        <rect x="-120" y="-40" rx="10" width="240" height="80" strokeWidth="4"/>
        <text x="0" y="13" fontSize="37" textAnchor="middle" fontWeight="700">{choice===i?'✓ ':i===0?'① ':'② '}{label}</text>
      </g>)}
      {!picking && progress>.005 && <path d="M0 -26 18 19 0 11 -18 19Z" fill={red} stroke="#fff2d3" strokeWidth="3"
        transform={`translate(${marker.x} ${marker.y}) rotate(${trace.bearing})`} />}
      <g transform="translate(1104 78)" fill="#42291a">
        <text textAnchor="middle" y="-17" fontWeight="bold" fontSize="28">北</text>
        <path d="M0 -8L-17 53 0 40 17 53Z"/><path d="M0 0V39L12 46Z" fill="#fff2d1"/>
      </g>
    </svg>
  );
}
