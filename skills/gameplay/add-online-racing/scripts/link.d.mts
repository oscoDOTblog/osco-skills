export type LinkState = 'opening' | 'alone' | 'linked' | 'full' | 'off';
export function roomCode( letters?: number ): string;
export class Link {
	constructor( code: string, options?: { url?: string; ways?: ( 'near' | 'straight' | 'none' )[]; ice?: RTCIceServer[] } );
	readonly code: string; state: LinkState; side: 0 | 1; linked: boolean; readonly way: 'near' | 'straight' | 'server';
	onstate: ( ( state: LinkState ) => void ) | null; onjoin: ( ( side: 0 | 1 ) => void ) | null; onleave: ( () => void ) | null; onfast: ( ( numbers: Float32Array ) => void ) | null; onsure: ( ( message: any ) => void ) | null;
	fast( numbers: Float32Array ): void; sure( message: object ): void; close(): void;
}
