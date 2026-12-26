export interface Line { rank: number; name: string; seconds: number; tag: string }
export interface Table { board: string; print: number; count: number; top: Line[]; you: Line | null; seconds?: number }
export class Scores {
	constructor( options?: { url?: string; patience?: number } );
	load( board: string ): Promise<Table | null>; run( board: string, tag: string ): Promise<{ name: string; seconds: number; record: string } | null>;
	send( board: string, name: string, record: string ): Promise<Table | { refused: string } | null>; forget(): Promise<boolean>; tag(): Promise<string>;
}
export function tagOf( player: string ): Promise<string>;
