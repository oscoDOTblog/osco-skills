export interface GearboxOptions { topSpeed?: number; gears?: number; idle?: number; redline?: number; spread?: number; shiftTime?: number; manual?: boolean }
export class Gearbox {
	constructor( options?: GearboxOptions );
	gear: number; rpm: number; readonly top: number[];
	place( speed: number ): void;
	shift( by: 1 | - 1 ): boolean;
	update( speed: number, throttle: number, dt: number ): { rpm: number; gear: number; cut: 0 | 1; shifted: number };
}
