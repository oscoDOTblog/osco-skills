import type { RaceTrack } from './race-track.mjs';
export interface RivalOptions {
  skill?: number; catchUp?: number; carWidth?: number; wheelbase?: number; maxSteer?: number;
  steerFor?: ((bend: number, speed: number) => number) | null;
}
export class RivalDriver {
  constructor(track: RaceTrack, options?: RivalOptions);
  s: number | null; side: number;
  readonly stuck: boolean;
  reset(): void;
  update(
    car: { x: number; z: number; heading: number; speed: number }, dt: number,
    o?: { playerS?: number | null; others?: { s: number; side: number; speed?: number }[] },
  ): { steer: number; throttle: number; brake: number };
}
