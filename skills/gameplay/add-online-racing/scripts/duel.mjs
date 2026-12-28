// Two players, one race. Each computer decides only about its own vehicle, so steering answers at once. The other vehicle is driven here as well,
// from the last word that came and with the inputs its player had, up to now: it is seen where it is and not where it was 60 ms ago.
//
// The method follows src/game/rival.ts, clock.ts and race.ts of RallyBench, https://github.com/matthewthedude/rallybench
// Copyright (c) 2026 @matthewabides, MIT licence, see LICENSE-rallybench.txt.

import { exactly } from './exact.mjs'; import { Run, between, checkRun } from './replay.mjs';

const WORD = 1, PING = 2, PONG = 3, HEAD = 4, wrap = ( a ) => a - 2 * Math.PI * Math.round( a / ( 2 * Math.PI ) ), split = ( t ) => [ Math.floor( t / 1000 ), t - 1000 * Math.floor( t / 1000 ) ]; //   in small numbers a time stays exact

/** What time it is over there. The quickest answers tell it best, because they have not waited anywhere. */
export class Clock {

	constructor() { this.list = []; this.open = new Map(); this.id = 0; this.at = - 1e9; this.offset = 0; this.rtt = Infinity; }
	get ready() { return this.list.length >= 6; }
	ask( now ) { if ( now - this.at < ( this.list.length < 12 ? 70 : 400 ) ) return null; this.at = now; this.id = ( this.id + 1 ) % 60000; this.open.set( this.id, now ); for ( const [ k, t ] of this.open ) if ( now - t > 3000 ) this.open.delete( k ); return Float32Array.of( PING, this.id, ...split( now ) ); }
	answer( m, now ) { return Float32Array.of( PONG, m[ 1 ], m[ 2 ], m[ 3 ], ...split( now ) ); }
	hear( m, now ) { const sent = this.open.get( m[ 1 ] ); if ( m.length !== 6 || sent === undefined ) return; this.open.delete( m[ 1 ] ); const rtt = now - sent, off = m[ 4 ] * 1000 + m[ 5 ] - ( sent + now ) / 2; if ( ! Number.isFinite( off ) ) return; this.list.push( { rtt, off } ); if ( this.list.length > 24 ) this.list.shift(); const best = this.list.reduce( ( a, b ) => b.rtt < a.rtt ? b : a ); this.offset = best.off; this.rtt = [ ...this.list ].sort( ( a, b ) => a.rtt - b.rtt )[ this.list.length >> 1 ].rtt; }

}

/** The other player's vehicle. */
export class Rival {

	/** ease = seconds in which a wrong guess is made up in the picture. far = metres from which on it jumps instead */
	constructor( sim, setup, { ease = .09, far = 4 } = {} ) { Object.assign( this, { sim, setup, ease, far } ); this.size = HEAD + sim.inputs.length + exactly( () => sim.save( sim.create( setup ) ) ).length; this.restart(); }
	restart() { this.state = exactly( () => this.sim.create( this.setup ) ); this.tick = 0; this.heard = - 1; this.words = []; this.jumps = 0; this.a = this.b = this.sim.pose( this.state ); this.off = {}; this.input = Object.fromEntries( this.sim.inputs.map( ( n ) => [ n, 0 ] ) ); this.miss = 0; this.done = false; }

	/** Can this be a word about a vehicle? Nothing that comes from outside is believed. */
	sound( m ) { if ( ! ( m instanceof Float32Array ) || m.length !== this.size || m[ 0 ] !== WORD ) return false; for ( const x of m ) if ( ! Number.isFinite( x ) || Math.abs( x ) > 1e7 ) return false; return Number.isInteger( m[ 1 ] ) && m[ 1 ] >= 0; }
	/** Words may overtake each other: what is older than the last one is of no use. */
	hear( m ) { if ( ! this.sound( m ) || m[ 1 ] <= ( this.words.at( - 1 )?.[ 1 ] ?? this.heard ) ) return false; this.words.push( m ); if ( this.words.length > 64 ) this.words.shift(); return true; }

	/** Goes on up to a step. Call it before drawing. */
	until( tick ) {

		const { sim, state } = this; let m = null; while ( this.words.length && this.words[ 0 ][ 1 ] <= tick ) m = this.words.shift(); //      the clock over there may be ahead: such a word waits
		exactly( () => {

			if ( m ) {

				const old = this.b; let k = HEAD; sim.inputs.forEach( ( n ) => { this.input[ n ] = m[ k ++ ]; } ); const before = this.tick; sim.load( state, Array.from( m.subarray( k ) ) ); this.heard = this.tick = m[ 1 ]; this.done = m[ 3 ] > 0; this.steps( Math.min( before, tick ) );
				// what was seen until now minus what is right: it is added to the picture and fades
				if ( this.tick === before ) { const now = sim.pose( state ), way = Math.hypot( ( old.x ?? 0 ) - ( now.x ?? 0 ), ( old.y ?? 0 ) - ( now.y ?? 0 ), ( old.z ?? 0 ) - ( now.z ?? 0 ) ); this.miss = way; if ( m[ 2 ] !== this.jumps || way > this.far ) this.off = {}; else for ( const n in now ) if ( typeof now[ n ] === 'number' ) { const d = old[ n ] - now[ n ]; this.off[ n ] = ( this.off[ n ] ?? 0 ) + ( sim.angles?.includes( n ) ? wrap( d ) : d ); } } else this.off = {}; this.jumps = m[ 2 ]; this.b = sim.pose( state );

			}
			if ( this.heard >= 0 ) this.steps( tick );

		} );

	}
	steps( tick ) { const { sim, state } = this, most = this.heard + sim.hz * 1.5; while ( this.tick < tick && this.tick < most && ! sim.finished( state ) ) { this.a = this.b; sim.step( state, this.input, this.setup ); this.tick ++; this.b = sim.pose( state ); } if ( this.tick < tick ) { this.a = this.b; } } //    after 1.5 s without a word it stands still
	/** Seconds since the last word, in steps of the race. */
	silence( tick ) { return this.heard < 0 ? 0 : ( tick - this.heard ) / this.sim.hz; }
	get progress() { return this.sim.progress( this.state ); }
	/** What to draw. dt = seconds since the last picture. */
	pose( k = 1, dt = 0 ) { const o = between( this.sim, this.a, this.b, Math.min( 1, Math.max( 0, k ) ) ), h = Math.exp( - dt / this.ease ); for ( const n in this.off ) { this.off[ n ] *= h; o[ n ] += this.off[ n ]; } return o; }

}

/** Own vehicle against another one, both as circles in a row: how far the own one has to move. Each computer moves only its own, by half. */
export function apart( own, other, { length = 4.2, width = 1.8 } = {} ) {

	const n = Math.max( 1, Math.round( length / width ) ), r = width / 2; let x = 0, z = 0; const at = ( p, i ) => { const d = ( ( i + .5 ) / n - .5 ) * ( length - width ) * ( n > 1 ? n / ( n - 1 ) : 1 ); return [ p.x + Math.sin( p.heading ) * d, p.z - Math.cos( p.heading ) * d ]; };
	for ( let i = 0; i < n; i ++ ) for ( let j = 0; j < n; j ++ ) { const [ a, b ] = at( own, i ), [ c, d ] = at( other, j ), way = Math.hypot( a - c, b - d ); if ( way < 2 * r && way > 1e-6 ) { const k = ( 2 * r - way ) / way / 2; if ( k * way > Math.hypot( x, z ) ) { x = ( a - c ) * k; z = ( b - d ) * k; } } } return x || z ? { x, z } : null;

}

/**
 * A whole race over a link (link.mjs): find each other, agree on the start, drive, compare.
 * phase: alone, meeting, lobby, countdown, race, finish
 */
export class Duel {

	constructor( { sim, setup, link, name = '', rate = 25, countdown = 3.5, now = () => performance.now() } ) {

		Object.assign( this, { sim, setup, link, name, now, countdown, gap: 1000 / rate, left: false, other: undefined } ); this.own = new Run( sim, setup ); this.rival = new Rival( sim, setup ); this.clock = new Clock(); this.phase = 'alone'; this.ready = [ false, false ]; this.them = ''; this.zero = Infinity; this.round = 0; this.sent = - 1e9; this.jumps = 0; this.result = { own: null, rival: null }; this.onchange = null;
		link.onjoin = () => { this.clock = new Clock(); this.ready = [ false, false ]; this.set( 'meeting' ); link.sure( { hello: String( name ).slice( 0, 24 ), print: this.own.print } ); };
		link.onleave = () => { this.ready = [ false, false ]; this.set( this.phase === 'race' || this.phase === 'finish' ? this.phase : 'alone' ); this.left = true; };
		link.onfast = ( m ) => { const t = this.now(); if ( m[ 0 ] === PING && m.length === 4 ) link.fast( this.clock.answer( m, t ) ); else if ( m[ 0 ] === PONG ) this.clock.hear( m, t ); else if ( this.phase === 'race' || this.phase === 'countdown' || this.phase === 'finish' ) this.rival.hear( m ); };
		link.onsure = ( o ) => { if ( typeof o.hello === 'string' ) { this.them = o.hello.replace( /[^\p{L}\p{N} ._-]/gu, '' ).slice( 0, 24 ); this.other = o.print !== this.own.print; this.left = false; this.onchange?.( this ); } else if ( o.ready !== undefined ) { this.ready[ 1 ] = !! o.ready; this.start(); this.onchange?.( this ); } else if ( Number.isFinite( o.go ) ) this.begin( o.go, o.round | 0 ); else if ( typeof o.done === 'string' ) this.theirs( o.done ); };

	}
	set( phase ) { if ( phase !== this.phase ) { this.phase = phase; this.onchange?.( this ); } }
	/** The player wants to start. Also for another race after the finish. */
	setReady( on = true ) { this.ready[ 0 ] = on; this.link.sure( { ready: on } ); this.start(); this.onchange?.( this ); }
	/** Side 0 gives the start, in the time of the other one's clock. */
	start() { if ( this.link.side !== 0 || ! this.ready[ 0 ] || ! this.ready[ 1 ] || this.other || ! this.clock.ready || this.phase === 'countdown' || this.phase === 'race' ) return; const t = this.now() + this.countdown * 1000 + Math.min( this.clock.rtt, 1000 ), round = this.round + 1; this.link.sure( { go: t + this.clock.offset, round } ); this.begin( t, round ); }
	begin( zero, round ) { this.zero = zero; this.round = round; this.own.restart(); this.rival.restart(); this.ready = [ false, false ]; this.result = { own: null, rival: null }; this.set( 'countdown' ); }
	/** The other one's time counts as soon as his run has been driven again here. */
	theirs( text ) { const r = checkRun( this.sim, this.setup, text ); this.result.rival = r.ok ? { seconds: r.seconds, text } : { seconds: null, why: r.why }; this.onchange?.( this ); }

	/** Seconds since the start, below 0 in the countdown. */
	get seconds() { return ( this.now() - this.zero ) / 1000; }
	/** Once for every picture. Returns what to draw. */
	update( input ) {

		const t = this.now(), dt = Math.min( .1, ( t - ( this.last ?? t ) ) / 1000 ), q = this.link.linked && this.clock.ask( t ); this.last = t; if ( q ) this.link.fast( q );
		if ( this.phase === 'meeting' && this.clock.ready && this.other !== undefined ) this.set( 'lobby' ); if ( this.phase === 'lobby' || this.phase === 'finish' ) this.start();
		const f = Math.max( 0, this.seconds * this.sim.hz ), tick = Number.isFinite( f ) ? Math.floor( f ) : 0, k = Number.isFinite( f ) ? f - tick : 0;
		if ( this.phase === 'countdown' && this.seconds >= 0 ) this.set( 'race' );
		if ( this.phase === 'race' ) { this.own.until( tick, input ); if ( this.own.finished ) { this.result.own = { seconds: this.own.seconds, text: this.own.text }; this.word( true ); this.link.sure( { done: this.own.text } ); this.set( 'finish' ); } else if ( t - this.sent >= this.gap ) this.word( false ); }
		if ( this.phase === 'race' || this.phase === 'finish' ) this.rival.until( tick );
		return { phase: this.phase, seconds: this.seconds, own: this.own.pose( this.own.finished ? 1 : k ), rival: this.left && this.rival.heard < 0 ? null : this.rival.pose( k, dt ) };

	}
	word( done ) { this.sent = this.now(); const { own, sim } = this; this.link.fast( Float32Array.from( [ WORD, own.tick, this.jumps, done ? 1 : 0, ...sim.inputs.map( ( n ) => own.input[ n ] ), ...sim.save( own.state ) ] ) ); }

}
