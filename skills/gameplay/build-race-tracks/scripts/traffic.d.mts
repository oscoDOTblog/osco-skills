import type { RaceTrack } from './race-track.mjs';
export interface TrafficOptions {
  lanes?: number | number[]; speed?: number; spacing?: number; density?: number; clearStart?: number; kinds?: number; seed?: number;
}
export interface TrafficCar { id: number; kind: number; lane: number; s: number; side: number; speed: number; ahead: number }
export class Traffic {
  constructor(track: RaceTrack, options?: TrafficOptions);
  readonly lanes: number[];
  near(progress: number, time: number, o?: { behind?: number; ahead?: number }): TrafficCar[];
}
