import type { Controls, Engine, EngineName } from './vehicle-synth.mjs';
export interface Point { x: number; y: number; z: number }
export interface Voice { node: AudioWorkletNode; set( values: Partial<Controls> ): void; jump( values: Partial<Controls> ): void; backfire( strength?: number ): void }
export interface Rival extends Omit<Voice, 'set'> { panner: PannerNode; set( values: Partial<Controls>, position: Point, ears: Point ): void; moved(): void; remove(): void }
export interface VehicleSound {
	context: AudioContext; master: GainNode; player: Voice; volume: number;
	resume(): Promise<void>;
	addRival( options?: { engine?: EngineName | Partial<Engine>; near?: number; volume?: number; hrtf?: boolean } ): Rival;
	dispose(): void;
}
export function createVehicleSound( context: BaseAudioContext, options?: { engine?: EngineName | Partial<Engine>; out?: AudioNode; volume?: number; url?: string | URL } ): Promise<VehicleSound>;
export function fromDrive( box: { rpm: number; gear: number; cut: number }, drive?: { speed?: number; sideways?: number; lean?: number; throttle?: number; wall?: number; load?: number; wet?: number; loose?: number; rain?: number; tunnel?: number; inside?: number } ): Partial<Controls>;
