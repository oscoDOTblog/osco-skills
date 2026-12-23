export type Section = ({ straight: number } | { turn: number; radius: number }) & { grade?: number; name?: string };
export interface TrackOptions {
  closed?: boolean; width?: number; margin?: number; easing?: number; maxBank?: number;
  grip?: number; topSpeed?: number; accel?: number; braking?: number; startY?: number;
}
export interface TrackPoint { x: number; y: number; z: number; heading: number; bank: number; grade: number }
export interface TrackPlace { s: number; side: number; onRoad: boolean }
export interface TrackMesh { position: Float32Array; uv: Float32Array; index: Uint32Array }
export interface TrackProblem { type: 'too-tight' | 'too-steep' | 'overlap'; s: number; detail: string }
export class RaceTrack {
  constructor(layout: Section[], options?: TrackOptions);
  readonly closed: boolean; readonly width: number; readonly length: number; readonly count: number;
  readonly gap: number; readonly bestTime: number; readonly layout: Section[];
  readonly sections: { name: string | null; from: number; to: number; turn: number; radius: number }[];
  readonly x: Float64Array; readonly y: Float64Array; readonly z: Float64Array;
  readonly heading: Float64Array; readonly curvature: Float64Array; readonly bank: Float64Array; readonly grade: Float64Array;
  readonly line: Float64Array; readonly speed: Float64Array;
  sample(array: ArrayLike<number>, s: number): number;
  at(s: number, side?: number): TrackPoint;
  locate(x: number, z: number, near?: number | null, reach?: number): TrackPlace;
  problems(limits?: { clearance?: number; headroom?: number; maxGrade?: number }): TrackProblem[];
  ribbon(o?: { left?: number; right?: number; lift?: number; liftRight?: number; start?: number; end?: number; step?: number }): TrackMesh;
  dashes(o?: { side?: number; thickness?: number; dash?: number; gap?: number; lift?: number; start?: number; end?: number }): TrackMesh;
  lanes(count: number, o?: { shoulder?: number }): number[];
}
export interface TrackStyle { straight: [number, number]; radius: [number, number]; turn: [number, number]; hairpins: number; grade: [number, number]; spread: number }
export const STYLES: Record<'technical' | 'flowing' | 'highway', TrackStyle>;
export function generateLayout(o?: { seed?: number; length?: number; style?: keyof typeof STYLES | TrackStyle; track?: TrackOptions }): Section[];
export function seeded(seed: number): () => number;
