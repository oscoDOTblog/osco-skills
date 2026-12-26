// The way to the leaderboard (worker.mjs). Nothing here throws: without the server the game goes on, and the run is sent another time.
//
//   const scores = new Scores( { url: '/api/scores' } );
//   const table = await scores.send( 'ring', 'Mia', run.text );       // after a finish. { top: [ { rank, name, seconds, tag } ], count, you } or null
//   const table = await scores.load( 'ring' );
//   const { record } = await scores.run( 'ring', table.top[ 0 ].tag );     // for a Ghost of the best driver

const KEY = 'racing.scores', store = () => { try { return JSON.parse( localStorage.getItem( KEY ) ) || {}; } catch { return {}; } }, keep = ( o ) => { try { localStorage.setItem( KEY, JSON.stringify( o ) ); } catch { /* private window */ } };

export class Scores {

	constructor( { url = '/api/scores', patience = 6000 } = {} ) { this.url = url; this.patience = patience; const s = store(); if ( ! s.player ) keep( { ...s, player: [ ...crypto.getRandomValues( new Uint8Array( 16 ) ) ].map( ( b ) => b.toString( 16 ).padStart( 2, '0' ) ).join( '' ) } ); this.player = store().player ?? 'x'; }
	async ask( path, o = {} ) { try { const r = await fetch( this.url + path, { ...o, signal: AbortSignal.timeout( this.patience ), credentials: 'omit', headers: o.body ? { 'content-type': 'application/json' } : undefined } ); return { status: r.status, body: await r.json() }; } catch { return null; } }
	async load( board ) { await this.flush(); const r = await this.ask( `?board=${ encodeURIComponent( board ) }&player=${ await this.tag() }` ); return r?.status === 200 ? r.body : null; }
	async run( board, tag ) { const r = await this.ask( `/run?board=${ encodeURIComponent( board ) }&tag=${ encodeURIComponent( tag ) }` ); return r?.status === 200 ? r.body : null; }
	/** Sends a run. When the server cannot be reached it is kept and sent before the next request. */
	async send( board, name, record ) { const s = store(); keep( { ...s, wait: [ ...( s.wait ?? [] ).filter( ( w ) => w.board !== board ), { board, name, record } ].slice( - 4 ) } ); return this.flush(); }
	async flush() { let last = null; for ( const w of store().wait ?? [] ) { const r = await this.ask( '', { method: 'POST', body: JSON.stringify( { player: this.player, ...w } ) } ); if ( ! r || r.status >= 500 || r.status === 429 ) break; const s = store(); keep( { ...s, wait: ( s.wait ?? [] ).filter( ( x ) => x.record !== w.record ) } ); last = r.status === 200 ? r.body : { refused: r.body?.why ?? 'refused' }; } return last; }
	/** Takes everything of this player out of all tables. */
	async forget() { const r = await this.ask( '', { method: 'DELETE', body: JSON.stringify( { player: this.player } ) } ); if ( r?.status === 200 ) { keep( {} ); return true; } return false; }
	/** What others may see instead of the secret number of this player. */
	async tag() { return tagOf( this.player ); }

}
export async function tagOf( player ) { const h = new Uint8Array( await crypto.subtle.digest( 'SHA-256', new TextEncoder().encode( 'racer ' + player ) ) ); return [ ...h.subarray( 0, 8 ) ].map( ( b ) => b.toString( 16 ).padStart( 2, '0' ) ).join( '' ); }
