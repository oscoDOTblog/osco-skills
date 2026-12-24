export interface Handling {
  topSpeed: number; accel: number; braking: number; coasting: number; grip: number; tightest: number;
  scrub: number; steerSpeed: number; centreSpeed: number; assist: number; draftBoost: number;
}
export const HANDLING: Handling;
export function tune(balance: number, base?: Handling): Handling;
export class ArcadeCar {
  constructor(options?: Partial<Handling>);
  options: Handling;
  x: number; z: number; heading: number; speed: number; steer: number; turnRate: number; lean: number; boost: number;
  onWall?: boolean;
  place(at: { x: number; z: number; heading: number }, speed?: number): void;
  maxBend(speed?: number): number;
  steerFor(bend: number, speed?: number): number;
  update(
    input: { steer: number; throttle: number; brake: number }, dt: number,
    o?: { road?: { heading: number; bend: number } | null; draft?: number },
  ): this;
}
interface Road {
  readonly width: number;
  at(s: number, side?: number): { x: number; z: number; heading: number };
  locate(x: number, z: number, near?: number | null): { s: number; side: number };
}
export function keepOnRoad(
  car: ArcadeCar, track: Road, dt: number,
  o?: { near?: number | null; carWidth?: number; edge?: number; minSpeed?: number },
): { s: number; side: number; touching: boolean; impact: number };
export function slipstream(others: { ahead: number; side: number }[], o?: { reach?: number; width?: number }): number;
export function bump(car: ArcadeCar, other: { ahead: number; side: number; speed: number }, o?: { length?: number; width?: number }): number;
