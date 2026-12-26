// A run written down as what the player did, and driven again from that. The same file runs in the game, in Node and on the server.
//
// The idea follows src/game/record.ts and check.ts of RallyBench, https://github.com/matthewthedude/rallybench
// Copyright (c) 2026 @matthewabides, MIT licence, see LICENSE-rallybench.txt.
//
// Your game describes its physics once, in a file without graphics:
//
//   export const sim = {
//     hz: 60,                                        // steps per second, always the same
//     inputs: [ 'steer', 'throttle', 'brake' ],      // numbers from - 1 to 1. Everything that can change the drive has to be here
//     create( setup ) { return state; },             // setup: track, vehicle … as plain data
//     step( state, input, setup ) {},                // one step. No clock, no random numbers, no drawing
//     pose( state ) { return { x, z, heading } },    // what is drawn: only numbers
//     angles: [ 'heading' ],                         // those of them that go round
//     progress( state ) { return metres; }, finished( state ) { return true or false; },
//     save( state ) { return [ … ]; }, load( state, numbers ) {}      // everything that changes, for the rival over the network
//   };

import { exactly } from './exact.mjs';

export const FORMAT = 1, LONGEST = 120000; //   characters that a server has to read at most
const HOLD = 127, wrap = ( a ) => a - 2 * Math.PI * Math.round( a / ( 2 * Math.PI ) );
/** Inputs as they are written down, so that the first drive and the repeat get the same numbers. */
const round = ( v ) => Math.max( - HOLD, Math.min( HOLD, Math.round( ( + v || 0 ) * HOLD ) ) );

/** Blends two poses. */
export function between( sim, a, b, k ) { const o = {}; for ( const n in b ) o[ n ] = typeof b[ n ] !== 'number' || typeof a[ n ] !== 'number' ? b[ n ] : sim.angles?.includes( n ) ? a[ n ] + wrap( b[ n ] - a[ n ] ) * k : a[ n ] + ( b[ n ] - a[ n ] ) * k; return o; }

const seen = new WeakMap();
/** A number that changes when the physics or the setup change: the end of a short wild drive. Runs with different numbers belong in different tables. */
export function fingerprint( sim, setup ) {

	let all = seen.get( sim ); if ( ! all ) seen.set( sim, all = new Map() ); const key = JSON.stringify( setup ) ?? ''; if ( all.has( key ) ) return all.get( key );
	const f = new Float64Array( 1 ), u = new Uint32Array( f.buffer ); let h = 0x811c9dc5; const add = ( x ) => { f[ 0 ] = x; for ( const q of u ) h = Math.imul( h ^ q ^ h >>> 15, 0x01000193 ); };
	exactly( () => { const s = sim.create( setup ); for ( let i = 0; i < sim.hz * 8; i ++ ) { const t = i / sim.hz, input = {}; sim.inputs.forEach( ( n, k ) => { input[ n ] = round( k === 1 ? ( t % 3 < 2.4 ? 1 : 0 ) : k === 2 ? ( t % 3 > 2.5 ? 1 : 0 ) : Math.abs( ( t * ( 1.3 + k ) ) % 4 - 2 ) - 1 ) / HOLD; } ); sim.step( s, input, setup ); if ( i % 60 === 59 ) for ( const x of sim.save( s ) ) add( x ); } } ); h = ( h ^ h >>> 13 ) >>> 0; all.set( key, h ); return h;

}

/** The player's own vehicle. Makes steps of equal length whatever the frame rate, and writes down what the player does. */
export class Run {

	constructor( sim, setup ) { this.sim = sim; this.setup = setup; this.print = fingerprint( sim, setup ); this.restart(); }
	restart() { this.state = exactly( () => this.sim.create( this.setup ) ); this.tick = 0; this.rest = 0; this.finished = false; this.a = this.b = this.sim.pose( this.state ); this.held = this.sim.inputs.map( () => 0 ); this.log = []; this.gap = 0; this.input = Object.fromEntries( this.sim.inputs.map( ( n ) => [ n, 0 ] ) ); }

	/** Goes on by dt seconds. A long pause counts as at most a quarter of a second. */
	update( dt, input ) { this.rest += Math.min( dt, .25 ) * this.sim.hz; const n = Math.floor( this.rest + 1e-9 ); this.rest = Math.max( 0, this.rest - n ); return this.until( this.tick + n, input ); }
	/** Goes on up to a step, for races in which a shared clock counts. Returns the number of steps made. */
	until( tick, input = {} ) {

		if ( tick <= this.tick || this.finished ) return 0; const { sim } = this, from = this.tick, now = sim.inputs.map( ( n ) => round( input[ n ] ) );
		if ( now.some( ( v, i ) => v !== this.held[ i ] ) ) { this.log.push( [ this.gap, this.held, now ] ); this.held = now; this.gap = 0; sim.inputs.forEach( ( n, i ) => { this.input[ n ] = now[ i ] / HOLD; } ); }
		exactly( () => { while ( this.tick < tick && ! this.finished ) { this.a = this.b; sim.step( this.state, this.input, this.setup ); this.tick ++; this.gap ++; this.b = sim.pose( this.state ); this.finished = !! sim.finished( this.state ); } } ); return this.tick - from;

	}
	get seconds() { return this.tick / this.sim.hz; }
	get progress() { return this.sim.progress( this.state ); }
	/** What to draw: between the last two steps, else the picture trembles. */
	pose( k = this.rest ) { return between( this.sim, this.a, this.b, Math.min( 1, Math.max( 0, k ) ) ); }
	/** The record so far, about 1 to 4 kB a minute. */
	get text() {

		const b = [ FORMAT, this.print & 255, this.print >>> 8 & 255, this.print >>> 16 & 255, this.print >>> 24, this.sim.inputs.length ], count = ( n ) => { while ( n > 127 ) { b.push( n & 127 | 128 ); n = Math.floor( n / 128 ); } b.push( n ); };
		for ( const [ gap, old, now ] of this.log ) { count( gap ); let mask = 0; now.forEach( ( v, i ) => { if ( v !== old[ i ] ) mask |= 1 << i; } ); count( mask ); now.forEach( ( v, i ) => { if ( mask >> i & 1 ) b.push( v & 255 ); } ); } count( this.gap ); count( 0 );
		let t = ''; for ( let i = 0; i < b.length; i += 4096 ) t += String.fromCharCode( ...b.slice( i, i + 4096 ) ); return btoa( t ).replace( /\+/g, '-' ).replace( /\//g, '_' ).replace( /=+$/, '' );

	}

}

/** Reads a record: { print, changes: [ { gap, values } ], steps } or null when it is none. */
export function read( sim, text, most = sim.hz * 1800 ) {

	if ( typeof text !== 'string' || text.length < 8 || text.length > LONGEST || ! /^[\w-]+$/.test( text ) ) return null; let t; try { t = atob( text.replace( /-/g, '+' ).replace( /_/g, '/' ) ); } catch { return null; }
	let i = 0, bad = false, steps = 0; const byte = () => { if ( i >= t.length ) { bad = true; return 0; } return t.charCodeAt( i ++ ); }, count = () => { let x = 0, k = 1; for ( let q = 0; q < 4; q ++ ) { const b = byte(); x += ( b & 127 ) * k; if ( b < 128 ) return x; k *= 128; } bad = true; return 0; };
	if ( byte() !== FORMAT ) return null; const print = ( byte() | byte() << 8 | byte() << 16 | byte() << 24 ) >>> 0, n = byte(), values = sim.inputs.map( () => 0 ), changes = []; if ( n !== values.length ) return null;
	for ( ;; ) { const gap = count(), mask = count(); steps += gap; if ( bad || steps > most || mask >> n ) return null; if ( mask === 0 ) return i === t.length ? { print, changes: [ ...changes, { gap, values: null } ], steps } : null; for ( let k = 0; k < n; k ++ ) if ( mask >> k & 1 ) { const b = byte(); values[ k ] = b > 127 ? b - 256 : b; if ( values[ k ] < - HOLD ) return null; } changes.push( { gap, values: [ ...values ] } ); }

}

/** Drives a record from the start. each( state, tick ) is called after every step. */
function again( sim, setup, r, each ) { return exactly( () => { const s = sim.create( setup ), input = Object.fromEntries( sim.inputs.map( ( n ) => [ n, 0 ] ) ); let tick = 0; for ( const c of r.changes ) { for ( let k = 0; k < c.gap; k ++ ) { sim.step( s, input, setup ); tick ++; each?.( s, tick ); if ( sim.finished( s ) ) return { state: s, tick, finished: true }; } if ( c.values ) sim.inputs.forEach( ( n, i ) => { input[ n ] = c.values[ i ] / HOLD; } ); } return { state: s, tick, finished: false }; } ); }

/** What a record is worth. The time comes from driving it again, so nobody has to believe the sender. */
export function checkRun( sim, setup, text ) {

	const r = read( sim, text ); if ( ! r ) return { ok: false, why: 'unreadable' }; if ( r.print !== fingerprint( sim, setup ) ) return { ok: false, why: 'other physics' };
	const q = again( sim, setup, r ); return q.finished ? { ok: true, ticks: q.tick, seconds: q.tick / sim.hz } : { ok: false, why: 'no finish' };

}

/** A run to race against. It is driven once when it is loaded, after that it can be asked for any moment. */
export class Ghost {

	constructor( sim, setup, text ) {

		const r = read( sim, text ); if ( ! r ) throw new Error( 'Ghost: this is not a record' ); if ( r.print !== fingerprint( sim, setup ) ) throw new Error( 'Ghost: recorded with other physics or another setup' );
		this.sim = sim; const first = sim.pose( exactly( () => sim.create( setup ) ) ); this.names = Object.keys( first ).filter( ( n ) => typeof first[ n ] === 'number' ); const w = this.names.length, d = new Float32Array( ( r.steps + 1 ) * w ), p = new Float32Array( r.steps + 1 ), put = ( pose, k ) => this.names.forEach( ( n, i ) => { d[ k * w + i ] = pose[ n ]; } );
		put( first, 0 ); const q = again( sim, setup, r, ( s, k ) => { put( sim.pose( s ), k ); p[ k ] = sim.progress( s ); } ); this.d = d; this.p = p; this.last = q.tick; this.finished = q.finished; this.seconds = q.tick / sim.hz;

	}
	at( tick ) { const f = Math.min( Math.max( tick, 0 ), this.last ), i = Math.floor( f ), j = Math.min( i + 1, this.last ), w = this.names.length, get = ( k ) => Object.fromEntries( this.names.map( ( n, q ) => [ n, this.d[ k * w + q ] ] ) ); return between( this.sim, get( i ), get( j ), f - i ); }
	/** Seconds after which the ghost was here, for "0.42 behind". null = it never came here. */
	timeAt( progress ) { if ( progress > this.p[ this.last ] ) return null; let a = 0, b = this.last; while ( b - a > 1 ) { const c = a + b >> 1; if ( this.p[ c ] < progress ) a = c; else b = c; } return ( a + Math.min( 1, Math.max( 0, ( progress - this.p[ a ] ) / Math.max( this.p[ b ] - this.p[ a ], 1e-9 ) ) ) ) / this.sim.hz; }

}
