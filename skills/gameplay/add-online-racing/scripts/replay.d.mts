export type Input = Record<string, number>;
export type Pose = Record<string, number>;
export interface Sim<Setup = any, State = any> {
	hz: number; inputs: string[]; angles?: string[];
	create( setup: Setup ): State; step( state: State, input: Input, setup: Setup ): void; pose( state: State ): Pose;
	progress( state: State ): number; finished( state: State ): boolean; save( state: State ): number[]; load( state: State, numbers: number[] ): void;
}
export type Checked = { ok: true; ticks: number; seconds: number } | { ok: false; why: 'unreadable' | 'other physics' | 'no finish' };
export const FORMAT: number; export const LONGEST: number;
export function between( sim: Sim, a: Pose, b: Pose, k: number ): Pose;
export function fingerprint<Setup>( sim: Sim<Setup>, setup: Setup ): number;
export function read( sim: Sim, text: unknown, most?: number ): { print: number; steps: number; changes: { gap: number; values: number[] | null }[] } | null;
export function checkRun<Setup>( sim: Sim<Setup>, setup: Setup, text: unknown ): Checked;
export class Run<Setup = any, State = any> {
	constructor( sim: Sim<Setup, State>, setup: Setup );
	state: State; tick: number; rest: number; finished: boolean; input: Input; readonly print: number;
	readonly seconds: number; readonly progress: number; readonly text: string;
	restart(): void; update( dt: number, input: Input ): number; until( tick: number, input?: Input ): number; pose( k?: number ): Pose;
}
export class Ghost<Setup = any> {
	constructor( sim: Sim<Setup>, setup: Setup, text: string );
	seconds: number; finished: boolean; last: number; at( tick: number ): Pose; timeAt( progress: number ): number | null;
}
