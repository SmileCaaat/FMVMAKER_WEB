export type Trip = {
  type: 'flow' | 'transit';
  path: string;
  marks: number[];
  step: number;
  overview: boolean;
  replay: number;
  paused?: boolean;
  hub?: string;
  hideHubLabel?: boolean;
  bake?: boolean;
};

export interface MapAction {
  key: string;
  label: string;
  sub?: string;
  action?: string;
  style: 'place' | 'gate' | 'pin' | 'corridor' | 'waypoint' | 'hub';
  active?: boolean;
  tint?: string;
}

export type Control = 'home' | 'in' | 'out' | 'flat' | 'orbit' | 'fly' | 'seek' | 'focus';
export type Flight = { progress:number; playing:boolean };
export interface SpatialView {
  update(settings: Trip): void;
  control(action: Control,value?:number|string): void;
  destroy(): void;
}
export type ReliefFactory = (
  stage: HTMLElement, state: Trip, onMarks: (list: MapAction[]) => void, fallback: () => void,
  onFlight: (flight?:Flight) => void
) => Promise<SpatialView>;
