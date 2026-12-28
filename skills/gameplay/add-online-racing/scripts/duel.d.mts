import type { Input, Pose, Run, Sim } from './replay.mjs'; import type { Link } from './link.mjs';
export type Phase = 'alone' | 'meeting' | 'lobby' | 'countdown' | 'race' | 'finish';
export class Clock { offset: number; rtt: number; readonly ready: boolean; ask( now: number ): Float32Array | null; answer( m: Float32Array, now: number ): Float32Array; hear( m: Float32Array, now: number ): void }
export class Rival { constructor( sim: Sim, setup: any, options?: { ease?: number; far?: number } ); heard: number; miss: number; readonly progress: number; restart(): void; sound( m: unknown ): boolean; hear( m: Float32Array ): boolean; until( tick: number ): void; silence( tick: number ): number; pose( k?: number, dt?: number ): Pose }
export function apart( own: { x: number; z: number; heading: number }, other: { x: number; z: number; heading: number }, size?: { length?: number; width?: number } ): { x: number; z: number } | null;
export class Duel {
	constructor( options: { sim: Sim; setup: any; link: Link; name?: string; rate?: number; countdown?: number; now?: () => number } );
	phase: Phase; own: Run; rival: Rival; clock: Clock; them: string; round: number; left: boolean; other: boolean | undefined; ready: [ boolean, boolean ]; readonly seconds: number;
	result: { own: { seconds: number; text: string } | null; rival: { seconds: number | null; text?: string; why?: string } | null };
	onchange: ( ( duel: Duel ) => void ) | null; setReady( on?: boolean ): void;
	update( input: Input ): { phase: Phase; seconds: number; own: Pose; rival: Pose | null };
}
