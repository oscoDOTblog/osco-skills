export interface Engine {
	fire: number[]; pipes: number[]; pipe: number; muffler: number; shake: [ number, number, number ];
	turbo: number; whine: number; intake: number; sharp?: number; idle: number; redline: number; level: number;
	motor?: [ order: number, strength: number ][];
}
export type EngineName = 'turbo4' | 'straight6' | 'flat6' | 'muscleV8' | 'rotary' | 'twin' | 'electric';
export const ENGINES: Record<EngineName, Engine>;
export interface Controls {
	rpm: number; throttle: number; gear: number; cut: number; speed: number; slip: number; load: number;
	wet: number; loose: number; scrape: number; rain: number; tunnel: number; inside: number; distance: number;
}
export const CONTROLS: ( keyof Controls )[];
export class VehicleSynth {
	constructor( options?: { engine?: EngineName | Partial<Engine>; rate?: number; seed?: number; far?: boolean } );
	set( values: Partial<Controls> ): void;
	jump( values: Partial<Controls> ): void;
	backfire( strength?: number ): void;
	render( out: Float32Array, n?: number ): Float32Array;
}
