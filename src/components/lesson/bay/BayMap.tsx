import { useId } from 'react';
import type { LessonAsset } from '../../../types/lesson';
import LessonPicture from '../LessonPicture';
import { cities, overviewRoutes, project, routes } from './estuary';

interface MapProps {
  trace: string;
  art: string;
  resolve: LessonAsset;
  overview: boolean;
  follow: (name: string) => void;
  replay: number;
}

export default function BayMap({ trace, art, resolve, overview, follow, replay }: MapProps) {
  const id = useId().replace(/[^a-z0-9]/gi,'');
  const route = routes[trace] || routes.bridge;
  const [zoom, cx, cy] = overview ? [1,540,480] : route.view;
  const dx = Math.max(1080*(1-zoom), Math.min(0,540-cx*zoom));
  const dy = Math.max(960*(1-zoom), Math.min(0,480-cy*zoom));
  function pixel(point: [number,number]) {
    const [x,y] = project(point);
    return [x*zoom+dx, y*zoom+dy];
  }
  const pins = (overview ? [] : route.pins).map(([name,coord,ox,oy]) => {
    const [x,y] = pixel(coord);
    return { name, x, y, tx: x+ox, ty: y+oy };
  });
  const paths = [...new Set(overview ? overviewRoutes : [...overviewRoutes.filter(name => routes[name].color !== route.color), trace])];
  const filtered: number[][] = [];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return <section className="bay-map" aria-label="珠江口交通示意图">
    <div className="bay-terrain" style={{transform: `translate(${dx/10.8}%,${dy/9.6}%) scale(${zoom})`}}>
      <LessonPicture resolve={resolve} path={art}/>
    </div>
    <svg viewBox="0 0 1080 960" aria-label={overview ? '四条通道总览' : route.name}>
      <defs>
        <pattern id={'survey'+id} width="108" height="108" patternUnits="userSpaceOnUse">
          <path d="M0 4V0H4M104 0H108V4M104 108H108V104M0 104V108H4" fill="none" stroke="#164d4d" opacity=".23" strokeWidth="1.5"/>
        </pattern>
      </defs>
      <rect width="1080" height="960" fill={`url(#survey${id})`}/>
      {paths.map(name => {
        const track = routes[name];
        if (!track?.line.length) return null;
        const selected = !overview && name === trace;
        const path = 'M' + track.line.map(p => pixel(p).join(',')).join('L');
        return <g key={name + (selected ? replay : '')} fill="none" strokeLinejoin="round" strokeLinecap="round"
          opacity={overview || selected ? 1 : .26}>
          <path d={path} stroke="#fffdf4" strokeWidth={selected ? 19 : 12}/>
          <path d={path} stroke={track.color} strokeWidth={selected ? 11 : 8}
            pathLength="1" className={selected ? 'bay-run-line' : ''}/>
          {selected && !reduced && <circle r="11" fill="#ffdf93" stroke="#79351e" strokeWidth="4">
            <animateMotion dur="3.5s" repeatCount="indefinite" path={path}/>
          </circle>}
        </g>;
      })}
      {cities.map(([name,lng,lat]) => {
        const [x,y] = pixel([lng,lat]);
        const shift = name === '澳门' && zoom < 1.2 ? 52 : 0;
        if (x<55 || x>1020 || y<70 || y>865 ||
          pins.some(p => (Math.abs(p.tx-x) < 80+p.name.length*16 && Math.abs(p.ty-y) < 59) ||
            (Math.abs(p.x-x)<68 && Math.abs(p.y-y)<46)) ||
          filtered.some(([a,b]) => Math.abs(x-a)<102 && Math.abs(y+shift-b)<46)) return null;
        filtered.push([x,y+shift]);
        return <g key={name} transform={`translate(${x} ${y})`} pointerEvents="none">
          <circle r="5" stroke="#fffcef" strokeWidth="3" fill="#37696b"/>
          <text y={shift-14} textAnchor="middle" fill="#294e4e" fontSize="32" fontWeight="700" stroke="#fffef1"
            strokeWidth="7" paintOrder="stroke">{name}</text>
        </g>;
      })}
      {pins.map(({x,y,name,tx,ty}) => {
        const w = 31*name.length+30;
        return <g key={name + replay} fill={route.color}>
          <path d={`M${x} ${y} L${tx} ${ty}`} fill="none" stroke={route.color} strokeWidth="3"/>
          <circle cx={x} cy={y} r="19" fill={route.color} opacity=".22"/>
          {!route.line.length && !reduced && <circle cx={x} cy={y} r="16" fill="none" stroke={route.color} strokeWidth="5">
            <animate attributeName="r" from="15" to="48" dur="1.4s" repeatCount="2"/>
            <animate attributeName="opacity" from="1" to="0" dur="1.4s" repeatCount="2"/>
          </circle>}
          <circle cx={x} cy={y} r="10" stroke="white" strokeWidth="4" />
          <rect x={tx-w/2} y={ty-23} width={w} height="46" rx="6"/>
          <text x={tx} y={ty+11} textAnchor="middle" fontSize="30" fontWeight="700" fill="white">{name}</text>
        </g>;
      })}
      <g fill="#164f4c" transform="translate(1005 69)" textAnchor="middle">
        <text y="-9" fontSize="23" fontWeight="bold">N</text>
        <path d="M0 0L-13 43L0 35L13 43Z"/><path fill="#fffbe4" d="M0 8V32L9 38Z"/>
      </g>
    </svg>
    {overview && <div className="bay-legend">
      {overviewRoutes.map(name => <button key={name} onClick={() => follow(name)}>
        <i style={{background: routes[name].color}}/>{routes[name].name}
      </button>)}
    </div>}
  </section>;
}
