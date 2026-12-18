import { useState } from 'react';
import type { MapLesson, MapPin, MapRoute } from '../../types/lesson';

// Measure distance along the track. A curved path with short segments still
// needs direction arrows, but a turn or a place marker should stay unobscured.
function directions(path: MapRoute['path'], pins: MapPin[]) {
  let distance = 0;
  let next = 65;
  const arrows: { x: number; y: number; angle: number }[] = [];
  for (let i = 1; i < path.length; i++) {
    const [x0, y0] = path[i-1];
    const [x1, y1] = path[i];
    const length = Math.hypot(x1-x0, y1-y0);
    for (let d = Math.max(next-distance, 15); d <= length-15; d+=12) {
      const x = x0 + (x1-x0)*d/length;
      const y = y0 + (y1-y0)*d/length;
      if (pins.some(p => Math.hypot(x-p.x,y-p.y) < 40)) continue;
      if (arrows.some(a => Math.hypot(x-a.x,y-a.y) < 82)) continue;
      arrows.push({ x, y, angle: Math.atan2(y1-y0, x1-x0)*180/Math.PI });
      next = distance + d + 165;
      break;
    }
    distance += length;
  }
  return arrows;
}

function Route({ route, active, dim, pins }: { route: MapRoute; active: boolean; dim: boolean; pins: MapPin[] }) {
  const points = route.path.map(([x, y]) => x + ',' + y).join(' ');
  const color = dim ? '#826f57' : route.color;
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={dim ? 0.54 : 1}>
      <polyline points={points} stroke="#fffae4" strokeWidth={dim ? 9 : 15} />
      <polyline points={points} stroke={color} strokeOpacity=".26" strokeWidth="8" />
      <polyline points={points} pathLength="1" className={active ? 'route-trace' : ''}
        stroke={color} strokeWidth={dim ? 4 : 9} />
      {!dim && directions(route.path, pins).map(({x,y,angle}, i) => (
          <g key={i} transform={`translate(${x} ${y}) rotate(${angle})`}>
            <path className={active ? 'route-direction' : ''} d="M-13 -13 L15 0 -13 13 -7 0Z"
              fill={color} stroke="#fffaea" strokeWidth="2" />
          </g>
      ))}
    </g>
  );
}

export default function RouteMap({ lesson, step, select }: {
  lesson: MapLesson; step: number; select: (index: number) => void;
}) {
  const [replay, setReplay] = useState(0);
  const current = lesson.routes[step];
  const all = !current;
  const pins = lesson.pins.filter(p => all ? p.overview : p.routes.includes(step));
  const order = lesson.routes.map((_,i) => i).filter(i => i !== step && (all || i < step));
  if (current) order.push(step);
  return (
    <>
      <svg className="lesson-map" viewBox="0 0 1920 1080" aria-label={lesson.title + '行进示意图'}>
        <g transform="translate(1810 110)" fill="#532f18" textAnchor="middle">
          <text y="-38" fontSize="26">北</text>
          <path d="M0 -25 L-16 30 0 17 16 30Z" />
          <path fill="#fcf1d2" d="M0 -18 V14 L11 23Z" />
        </g>
        <g key={step + '-' + replay}>
          {order.map(i => <Route key={i} pins={pins} route={lesson.routes[i]} active={i === step} dim={!all && i !== step} />)}
        </g>
        {pins.map((p) => {
          const ink = all ? '#48281f' : current.color;
          return (
            <g key={p.name} transform={`translate(${p.x} ${p.y})`}>
              <path d={`M0 0 L${p.dx} ${p.dy}`} stroke="#fff1d0" strokeWidth="6" />
              <path d={`M0 0 L${p.dx} ${p.dy}`} stroke="#512718" strokeWidth="2" />
              <circle r="11" fill="#fff7da" stroke={ink} strokeWidth="6" />
              <text x={p.dx + Math.sign(p.dx)*6} y={p.dy+10}
                textAnchor={p.dx === 0 ? 'middle' : p.dx > 0 ? 'start' : 'end'}
                fill="#351e14" fontSize="33" fontWeight="800" paintOrder="stroke"
                stroke="#ffefd4" strokeLinejoin="round" strokeWidth="8">{p.name}</text>
            </g>
          );
        })}
      </svg>
      <div className="lesson-map-panel">
        <h2>{lesson.title}</h2>
        <div className="lesson-map-list">
          {lesson.routes.map((route, i) => (
            <button type="button" key={i} aria-pressed={i === step} title={i === step ? '重播这条路线' : route.title}
              onClick={() => i === step ? setReplay(replay+1) : select(i)}>
              <span style={{ background: route.color }}>{i+1}</span>
              <span>{route.title}<small>{route.caption}</small></span>
            </button>
          ))}
          <button type="button" aria-pressed={all} onClick={() => select(lesson.routes.length)}>
            <span><svg viewBox="0 0 24 24" width="65%" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M2 8 12 3 22 8 12 13Z M2 12 12 17 22 12 M2 16 12 21 22 16"/>
            </svg></span>{lesson.overview}
          </button>
        </div>
        <p key={step}>{current?.detail ?? lesson.summary}</p>
      </div>
      <span className="lesson-credit">{lesson.credit}</span>
    </>
  );
}
