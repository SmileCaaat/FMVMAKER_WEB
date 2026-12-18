// Type surface of the MapStage Story runtime used by this course.
// The vendored UMD build is identical to upstream. See vendor/mapstage/LICENSE.
export type LngLat = [number, number];
export interface Camera {
  center: LngLat;
  zoom: number;
  pitch: number;
  bearing: number;
}
interface StageShot {
  t: number;
  move?: number;
  push?: number;
  fit: string[];
}
export interface StorySite {
  id: string;
  lngLat: LngLat;
  name: string;
  offset: [number, number];
  river?: boolean;
}
export interface MapStory {
  duration: number;
  sites: StorySite[];
  routes: {
    id: string; side: 'red' | 'enemy'; role: 'primary' | 'reaction'; coords: LngLat[];
    draw: [number, number]; hold: number; curve: 'none' | 'auto';
  }[];
  shots: StageShot[];
  beats: { t: number; active: string[] }[];
}

export interface MapStageRuntime {
  validateStory: (story: MapStory) => { ok: boolean; errors: string[] };
  fitCamera: (points: LngLat[], opts: {
    width: number; height: number; maxZoom: number; padding: { top: number; bottom: number; left: number; right: number };
  }) => Camera;
  cameraAt: (shots: (StageShot & Camera)[], t: number) => Camera;
  projectGround: (coord: LngLat, cam: Camera, w: number, h: number) => {x: number; y: number};
  sliceRoute: (coords: LngLat[], t: number) => { line: LngLat[]; head: LngLat; bearing: number };
  shapeRoute: (coords: LngLat[], curve: 'none' | 'auto') => LngLat[];
  labelStates: (story: MapStory, t: number) => Record<string, 'active' | 'normal' | 'dim'>;
  smoothstep: (t: number) => number;
  SIDE_COLORS: { red: string; enemy: string };
}
