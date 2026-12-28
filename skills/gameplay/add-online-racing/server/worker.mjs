// Rooms for two players and a leaderboard that drives every run again before it believes it. A Cloudflare Worker with a Durable Object per room and a D1 database.
//
//   GET    /api/race?room=CODE&key=…          WebSocket of a room
//   GET    /api/scores?board=NAME[&player=TAG] the table
//   GET    /api/scores/run?board=NAME&tag=TAG  the record of a line, for its ghost
//   POST   /api/scores                        { player, board, name, record }
//   DELETE /api/scores                        { player }     everything of this player
//
// Change these two lines to the files of your game.
import { sim, setups } from '../assets/demo/sim.mjs';
import { LONGEST, checkRun, fingerprint } from '../scripts/replay.mjs';
import { tagOf } from '../scripts/scores.mjs';
import { DurableObject } from 'cloudflare:workers';

const TOP = 50, json = ( o, status = 200, more = {} ) => new Response( JSON.stringify( o ), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...more } } );
const cleanName = ( s ) => String( s ?? '' ).normalize( 'NFC' ).replace( /[^\p{L}\p{N} ._-]/gu, '' ).replace( /\s+/g, ' ' ).trim().slice( 0, 20 ) || 'Player';

export default {

	async fetch( request, env ) {

		const url = new URL( request.url ), origin = request.headers.get( 'origin' ), allowed = ! origin || origin === url.origin || ( env.ORIGINS ?? '' ).split( ',' ).map( ( s ) => s.trim() ).includes( origin );
		if ( ! url.pathname.startsWith( '/api/' ) ) return env.ASSETS ? env.ASSETS.fetch( request ) : json( { why: 'nothing here' }, 404 );
		const cors = origin && allowed ? { 'access-control-allow-origin': origin, vary: 'origin', 'access-control-allow-methods': 'GET, POST, DELETE', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } : {}; if ( ! allowed ) return json( { why: 'this page may not use the server' }, 403 ); if ( request.method === 'OPTIONS' ) return new Response( null, { status: 204, headers: cors } );

		if ( url.pathname === '/api/race' ) { const code = url.searchParams.get( 'room' ) ?? ''; if ( request.headers.get( 'upgrade' ) !== 'websocket' ) return json( { why: 'WebSocket only' }, 426, cors ); if ( ! /^[A-Z0-9]{4,12}$/.test( code ) || ! /^[a-f0-9]{16}$/.test( url.searchParams.get( 'key' ) ?? '' ) ) return json( { why: 'no such room' }, 400, cors ); return env.ROOMS.get( env.ROOMS.idFromName( code ) ).fetch( request ); }
		if ( url.pathname !== '/api/scores' && url.pathname !== '/api/scores/run' ) return json( { why: 'nothing here' }, 404, cors );
		try { return await scores( request, url, env, cors ); } catch ( e ) { console.error( e ); return json( { why: 'server' }, 500, cors ); }

	}

};

async function scores( request, url, env, cors ) {

	const table = async ( board, tag ) => {

		const print = fingerprint( sim, setups[ board ] ), [ top, count, mine ] = await env.DB.batch( [ env.DB.prepare( 'SELECT name, ticks, tag FROM runs WHERE board = ? AND print = ? ORDER BY ticks, at LIMIT ?' ).bind( board, print, TOP ), env.DB.prepare( 'SELECT COUNT( * ) AS n FROM runs WHERE board = ? AND print = ?' ).bind( board, print ), env.DB.prepare( 'SELECT name, ticks, ( SELECT COUNT( * ) FROM runs b WHERE b.board = a.board AND b.print = a.print AND ( b.ticks < a.ticks OR ( b.ticks = a.ticks AND b.at < a.at ) ) ) + 1 AS rank FROM runs a WHERE board = ? AND print = ? AND tag = ?' ).bind( board, print, tag ?? '' ) ] );
		const line = ( r, i ) => ( { rank: r.rank ?? i + 1, name: r.name, seconds: r.ticks / sim.hz, tag: r.tag } ); return { board, print, count: count.results[ 0 ].n, top: top.results.map( line ), you: mine.results[ 0 ] ? { ...line( mine.results[ 0 ] ), tag } : null };

	}, board = url.searchParams.get( 'board' ) ?? '', known = ( b ) => Object.hasOwn( setups, b );

	if ( request.method === 'GET' ) {

		if ( ! known( board ) ) return json( { why: 'no such board' }, 404, cors ); if ( url.pathname === '/api/scores' ) return json( await table( board, url.searchParams.get( 'player' ) ), 200, cors );
		const r = await env.DB.prepare( 'SELECT name, ticks, record FROM runs WHERE board = ? AND print = ? AND tag = ?' ).bind( board, fingerprint( sim, setups[ board ] ), url.searchParams.get( 'tag' ) ?? '' ).first(); return r ? json( { name: r.name, seconds: r.ticks / sim.hz, record: r.record }, 200, cors ) : json( { why: 'no such run' }, 404, cors );

	}
	const text = await request.text(); if ( text.length > LONGEST + 1000 ) return json( { why: 'too long' }, 413, cors ); let o; try { o = JSON.parse( text ); } catch { return json( { why: 'unreadable' }, 400, cors ); } if ( ! o || typeof o.player !== 'string' || ! /^[a-f0-9]{32}$/.test( o.player ) ) return json( { why: 'unreadable' }, 400, cors ); const tag = await tagOf( o.player );
	if ( request.method === 'DELETE' ) { await env.DB.prepare( 'DELETE FROM runs WHERE tag = ?' ).bind( tag ).run(); return json( { ok: true }, 200, cors ); }
	if ( request.method !== 'POST' || ! known( o.board ) ) return json( { why: 'no such board' }, 404, cors );

	const r = checkRun( sim, setups[ o.board ], o.record ); if ( ! r.ok ) return json( { why: r.why }, 400, cors ); //     the time is the one found here, whatever the sender says
	const hash = [ ...new Uint8Array( await crypto.subtle.digest( 'SHA-256', new TextEncoder().encode( o.record ) ) ) ].map( ( b ) => b.toString( 16 ).padStart( 2, '0' ) ).join( '' ), print = fingerprint( sim, setups[ o.board ] );
	if ( await env.DB.prepare( 'SELECT 1 FROM runs WHERE board = ? AND print = ? AND hash = ? AND tag <> ?' ).bind( o.board, print, hash, tag ).first() ) return json( { why: 'copied' }, 400, cors );
	await env.DB.prepare( 'INSERT INTO runs ( board, print, tag, name, ticks, record, hash, at ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ? ) ON CONFLICT ( board, print, tag ) DO UPDATE SET name = excluded.name, ticks = excluded.ticks, record = excluded.record, hash = excluded.hash, at = excluded.at WHERE excluded.ticks < runs.ticks' ).bind( o.board, print, tag, cleanName( o.name ), r.ticks, o.record, hash, Date.now() ).run();
	return json( { ...await table( o.board, tag ), seconds: r.seconds }, 200, cors );

}

/** A room: two seats. It only hands on what one says to the other, and sleeps in between. */
export class Room extends DurableObject {

	constructor( state, env ) { super( state, env ); state.setWebSocketAutoResponse( new WebSocketRequestResponsePair( 'ping', 'pong' ) ); this.many = new WeakMap(); }
	seated() { return this.ctx.getWebSockets().filter( ( w ) => w.readyState === 1 && w.deserializeAttachment() ); }
	async fetch( request ) {

		const key = new URL( request.url ).searchParams.get( 'key' ), pair = new WebSocketPair(), mine = pair[ 1 ], here = this.seated(), again = here.find( ( w ) => w.deserializeAttachment().key === key ), others = here.filter( ( w ) => w !== again ), tell = ( w, o ) => w.send( '!' + JSON.stringify( o ) );
		this.ctx.acceptWebSocket( mine ); if ( others.length >= 2 ) { tell( mine, { k: 'full' } ); mine.close( 4001, 'full' ); return new Response( null, { status: 101, webSocket: pair[ 0 ] } ); }
		const side = again ? again.deserializeAttachment().side : others[ 0 ]?.deserializeAttachment().side === 0 ? 1 : 0; if ( again ) { again.serializeAttachment( null ); again.close( 4000, 'again' ); } mine.serializeAttachment( { key, side } ); tell( mine, { k: 'room', side, there: others.length > 0 } ); for ( const w of others ) tell( w, { k: 'came' } ); return new Response( null, { status: 101, webSocket: pair[ 0 ] } );

	}
	webSocketMessage( ws, m ) {

		if ( ! ws.deserializeAttachment() ) return; if ( ( typeof m === 'string' ? m.length : m.byteLength ) > LONGEST + 1000 || ( typeof m === 'string' && m[ 0 ] === '!' ) ) return ws.close( 4009, 'too much' ); const t = Date.now(), q = this.many.get( ws ) ?? { t, n: 0 }; if ( t - q.t > 1000 ) { q.t = t; q.n = 0; } this.many.set( ws, q ); if ( ++ q.n > 200 ) return ws.close( 4009, 'too much' ); for ( const w of this.seated() ) if ( w !== ws ) w.send( m );

	}
	webSocketClose( ws, code = 1000 ) { try { ws.close( code === 1005 || code === 1006 ? 1000 : code ); } catch { /* closed already */ } if ( ! ws.deserializeAttachment() ) return; ws.serializeAttachment( null ); for ( const w of this.seated() ) if ( w !== ws ) w.send( '!{"k":"gone"}' ); }
	webSocketError( ws ) { this.webSocketClose( ws ); }

}
