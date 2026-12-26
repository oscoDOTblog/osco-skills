// The sound of a vehicle, computed sample by sample: engine, gears, turbo, tyres, wind, rain, scrapes, tunnel echo.
// One class without Web Audio, so it gives the same result in the audio thread and in Node. The page side is vehicle-sound.mjs.
// This file must stay free of imports, because the browser loads it into the audio thread as it is.
//
// The model of the engine follows src/audio/engine.ts in RallyBench, https://github.com/matthewthedude/rallybench
// Copyright (c) 2026 @matthewabides, MIT licence, see LICENSE-rallybench.txt. Rewritten for any number of cylinders, with pipes as delay lines
// instead of measured responses, so that no data file is needed.

const TAU = 2 * Math.PI;
const clamp = ( x, a, b ) => x < a ? a : x > b ? b : x;
const step = ( a, b, x ) => { const t = clamp( ( x - a ) / ( b - a ), 0, 1 ); return t * t * ( 3 - 2 * t ); };

/** Even firing for n cylinders over the 720 degrees of a cycle. */
const even = ( n ) => Array.from( { length: n }, ( _, i ) => 720 / n * i );

/**
 * fire    crank angle of every firing in a cycle of 720 degrees. Uneven gaps make a rumble
 * pipes   metres from each cylinder to the point where the pipes meet. Unequal lengths make the growl, equal ones a clean howl
 * pipe    metres from there to the tail, muffler 0..1 = how much of the sharpness it takes away
 * shake   strength of the vibration at once, twice and half the engine speed
 * level   set by measured loudness, so that all engines are equally loud at full power
 */
export const ENGINES = {
	turbo4: { fire: even( 4 ), pipes: [ .34, .46, .40, .52 ], pipe: 2.4, muffler: .35, shake: [ .2, 1, .1 ], turbo: .9, whine: .10, intake: .8, idle: 900, redline: 8000, level: .74 },
	straight6: { fire: even( 6 ), pipes: [ .42, .45, .43, .46, .44, .47 ], pipe: 2.7, muffler: .30, shake: [ .1, .1, .05 ], turbo: .5, whine: .08, intake: .8, idle: 800, redline: 8000, level: .53 },
	flat6: { fire: even( 6 ), pipes: [ .30, .52, .34, .58, .28, .50 ], pipe: 1.6, muffler: .25, shake: [ .2, .2, .2 ], turbo: 0, whine: .14, intake: 1, idle: 900, redline: 8800, level: .64 },
	muscleV8: { fire: [ 0, 90, 180, 270, 360, 450, 540, 630 ], pipes: [ .30, .95, .36, .42, 1.05, .38, .98, .34 ], pipe: 2.6, muffler: .45, shake: [ .4, .2, .5 ], turbo: 0, whine: .04, intake: .9, idle: 700, redline: 6600, level: .34 },
	rotary: { fire: even( 4 ), pipes: [ .30, .30, .33, .33 ], pipe: 2.0, muffler: .08, shake: [ .1, .1, .05 ], turbo: .7, whine: .08, intake: .6, sharp: 1.7, idle: 1100, redline: 9000, level: .75 },
	twin: { fire: [ 0, 270 ], pipes: [ .55, .70 ], pipe: 1.2, muffler: .3, shake: [ 1, .4, .5 ], turbo: 0, whine: .12, intake: .9, idle: 1200, redline: 10500, level: .70 },
	electric: { fire: [], motor: [ [ 4, .7 ], [ 8, 1 ], [ 24, .30 ], [ 48, .16 ] ], pipes: [], pipe: 1, muffler: 0, shake: [ 0, 0, 0 ], turbo: 0, whine: .5, intake: 0, idle: 0, redline: 14000, level: .10 }
};

/** What the page sends, in this order. Everything not given stays 0. */
export const CONTROLS = [
	'rpm', 'throttle', 'gear', 'speed', //      revolutions per minute, 0..1, number, metres per second
	'cut', //                                   1 while the ignition is off during a gear change
	'slip', 'load', //                          0..1 sliding tyres, 0..2 weight on the tyres
	'wet', 'loose', //                          0..1 water on the road, 0..1 gravel
	'scrape', 'rain', 'tunnel', //              0..1 along a wall, 0..1, 0..1 echo
	'inside', //                                1 from the driver's seat, 0 from outside
	'distance' //                               metres to the listener. Changes of it bend the pitch (Doppler)
];
const C = Object.fromEntries( CONTROLS.map( ( k, i ) => [ k, i ] ) );
const JUMPS = new Set( [ C.gear, C.cut ] ); //  values that must not glide

// ---------------------------------------------------------------- small tools

const SINE = new Float32Array( 4097 ).map( ( _, i ) => Math.sin( TAU * i / 4096 ) ), sine = ( turns ) => SINE[ turns * 4096 & 4095 ]; //   for phases counted in turns, never below 0
const POWER = new Float32Array( 1026 ).map( ( _, i ) => Math.pow( i / 128, 1.7 ) ), power = ( x ) => POWER[ x >= 8 ? 1024 : x * 128 | 0 ]; //      x to the power of 1.7, up to 8

class Random {

	constructor( seed ) { this.s = Math.imul( seed + 1, 0x9e3779b1 ) | 1; for ( let i = 0; i < 8; i ++ ) this.next(); }
	next() { let x = this.s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.s = x; return ( x >>> 0 ) * 2.3283064365386963e-10; }
	normal() { return ( this.next() + this.next() + this.next() + this.next() - 2 ) * 1.732; }

}

/** Second-order filter. */
class Filter {

	constructor( rate, kind, f, q = .707, gain = 0 ) { this.rate = rate; this.p = this.r = 0; this.set( kind, f, q, gain ); }
	set( kind, f, q = .707, gain = 0 ) {

		const w = TAU * Math.min( f, this.rate * .45 ) / this.rate, c = Math.cos( w ), a = Math.sin( w ) / ( 2 * q ), A = 10 ** ( gain / 40 );
		let b0, b1, b2, a0 = 1 + a, a1 = - 2 * c, a2 = 1 - a;
		if ( kind === 'low' ) { b1 = 1 - c; b0 = b2 = b1 / 2; } else if ( kind === 'high' ) { b1 = - 1 - c; b0 = b2 = - b1 / 2; } else if ( kind === 'band' ) { b0 = a; b1 = 0; b2 = - a; } else { b0 = 1 + a * A; b1 = a1; b2 = 1 - a * A; a0 = 1 + a / A; a2 = 1 - a / A; }
		this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;

	}
	run( x ) { const y = this.b0 * x + this.p; this.p = this.b1 * x - this.a1 * y + this.r + 1e-20; this.r = this.b2 * x - this.a2 * y; return y; }

}

/** Delay line, read at any fraction of a sample. */
class Delay {

	constructor( samples ) { let n = 16; while ( n < samples + 4 ) n *= 2; this.d = new Float32Array( n ); this.m = n - 1; this.w = 0; }
	put( x ) { this.d[ this.w = this.w + 1 & this.m ] = x; }
	get( late ) { const p = this.w - late + this.m + 1, i = Math.floor( p ), f = p - i, a = this.d[ i & this.m ]; return a + ( this.d[ i + 1 & this.m ] - a ) * f; }

}

/** Pressure that a cylinder lets out: a sharp blow when the valve opens, then the slower push of the piston. */
const BLOW = 512, blow = new Float32Array( BLOW + 2 ).map( ( _, i ) => { const u = i / BLOW * 10; return u * u * Math.exp( 2 * ( 1 - u ) ); } );

export class VehicleSynth {

	/** @param {{ engine?: string | object, rate?: number, seed?: number, far?: boolean }} o far = a rival: engine and tyres only, about half the work */
	constructor( { engine = 'turbo4', rate = 48000, seed = 1, far = false } = {} ) {

		const E = this.E = { ...ENGINES.turbo4, ...( typeof engine === 'string' ? ENGINES[ engine ] : engine ) };
		if ( typeof engine === 'string' && ! ENGINES[ engine ] ) throw new Error( `VehicleSynth: no engine "${ engine }". There are ${ Object.keys( ENGINES ).join( ', ' ) }` );
		this.rate = rate; this.far = far; this.r = new Random( seed ); this.goal = new Float64Array( CONTROLS.length ); this.now = new Float64Array( CONTROLS.length ); this.slow = new Float64Array( CONTROLS.length );
		this.goal[ C.rpm ] = E.idle; this.goal[ C.load ] = 1; this.goal[ C.inside ] = far ? 0 : 1; this.now.set( this.goal ); this.slow.set( this.goal );
		const f = ( kind, hz, q, g ) => new Filter( rate, kind, hz, q, g ), n = E.fire.length, sound = 600; //           sound runs at about 600 m/s in hot gas

		// engine
		this.cylinders = E.fire.map( ( at, i ) => ( { at: at / 720, trim: 1 + .09 * Math.sin( i * 2.4 + 1 ), a: 0, push: 0, late: 0, last: 1, pipe: new Delay( rate * .012 ), length: E.pipes[ i % E.pipes.length ] / sound * rate } ) );
		this.cycle = 0; this.tail = new Delay( rate * .03 ); this.tailLength = E.pipe / 560 * rate; this.back = 0; this.steep = new Delay( 256 ); this.jet = f( 'band', 2600, .5 ); this.flow = 0; this.muffler = f( 'low', 9000 * ( 1 - .85 * E.muffler ) + 300, .7 ); this.box = f( 'bell', 95 + 30 * E.pipe, 1.1, 5 ); this.dc = f( 'high', 28, .7 );
		this.intake = [ f( 'band', 420, .8 ), f( 'bell', 610, 1.6, 6 ), f( 'bell', 1180, 1.8, 5 ) ]; this.shell = [ f( 'band', 74, 5 ), f( 'band', 141, 5 ), f( 'band', 226, 4 ) ]; this.tin = f( 'low', 750, .6 ); this.tinRing = f( 'bell', 190, 1.2, 4 );
		this.load = 0; this.boost = 0; this.spin = .3; this.gear = 0; this.surge = { on: false, t: 0, a: 0, q: 0 }; this.whistle = 0; this.air = f( 'band', 7000, .7 ); this.flutter = f( 'band', 1300, .7 ); this.crack = { a: 0, x: 0, t: 1 }; this.crackLow = f( 'band', 320, .7 ); this.torque = 0; this.teeth = [ 0, 0, 0 ]; this.motorPhase = ( E.motor || [] ).map( () => 0 );
		this.jitter = new Float64Array( 6 ); this.wander = new Float64Array( 6 );

		// everything else
		this.roar = [ f( 'band', 130, .5 ), f( 'bell', 850, 1.2, 5 ) ]; this.hiss = f( 'band', 3800, .5 ); this.squeal = [ f( 'band', 820, 14 ), f( 'band', 1190, 16 ), f( 'band', 1900, 10 ) ]; this.squealPitch = 0; this.windLow = f( 'low', 240, .6 ); this.windHigh = f( 'band', 1100, .5 ); this.wash = f( 'band', 1700, .5 ); this.metal = [ f( 'band', 640, 5 ), f( 'band', 1720, 7 ), f( 'band', 3100, 6 ) ]; this.drops = f( 'band', 900, .8 ); this.dropsHigh = f( 'band', 3400, 1 ); this.stone = 0; this.stones = f( 'band', 1500, 1.5 );
		this.way = new Delay( far ? rate * 1.1 : 64 ); this.wayLate = - 1; this.echo = far ? null : [ 1423, 1787, 2137, 2521 ].map( ( k ) => ( { d: new Delay( k * rate / 48000 + 8 ), k: k * rate / 48000, lp: 0 } ) ); this.early = far ? null : new Delay( rate * .1 );
		this.gain = 0; this.clip = 0; this.fired = 0; this.cylindersPerCycle = n;

	}

	/** New goals from the page. Values glide there within a few hundredths of a second. */
	set( values ) { for ( const k in values ) if ( k in C && Number.isFinite( values[ k ] ) ) this.goal[ C[ k ] ] = values[ k ]; }

	/** The vehicle was put somewhere else, or starts: no gliding. */
	jump( values ) { this.set( values ); this.now.set( this.goal ); this.slow.set( this.goal ); this.wayLate = - 1; }

	/** A bang in the exhaust, 0..1. */
	backfire( strength = .6 ) { this.crack.a = Math.max( this.crack.a, .5 + 1.4 * strength ); this.crack.t = 0; }

	/** The next samples, added up from all sources. Stereo comes from the caller (panner or cabin). */
	render( out, n = out.length ) { for ( let i = 0; i < n; i += 64 ) this.block( out, i, Math.min( 64, n - i ) ); return out; }

	block( out, from, n ) {

		const E = this.E, rate = this.rate, dt = n / rate, now = this.now, slow = this.slow, goal = this.goal, r = this.r, far = this.far;
		const was = { rpm: now[ C.rpm ], inside: now[ C.inside ], tunnel: now[ C.tunnel ] }, k = 1 - Math.exp( - dt / .012 );
		for ( let i = 0; i < goal.length; i ++ ) { if ( JUMPS.has( i ) ) { now[ i ] = goal[ i ]; continue; } slow[ i ] += ( goal[ i ] - slow[ i ] ) * k; now[ i ] += ( slow[ i ] - now[ i ] ) * k; } //     two steps, so that neither value nor slope jumps when a picture arrives
		for ( let i = 0; i < 6; i ++ ) { this.jitter[ i ] += ( r.normal() - this.jitter[ i ] ) * ( 1 - Math.exp( - TAU * [ 3, 14, 9, 7, 5, 1.2 ][ i ] * dt ) ); this.wander[ i ] = this.jitter[ i ] * [ 7, 3.4, 4.2, 4.8, 5.5, 11 ][ i ]; }

		const v = Math.max( 0, now[ C.speed ] ), fast = v / 28, throttle = clamp( now[ C.throttle ], 0, 1 ), spark = now[ C.cut ] < .5 ? 1 : 0, inside = now[ C.inside ], wet = clamp( now[ C.wet ], 0, 1 ), loose = clamp( now[ C.loose ], 0, 1 ), J = this.wander;

		// ---- engine: how hard it works, how fast it turns
		const share = clamp( now[ C.rpm ] / E.redline, 0, 1.15 ), load0 = this.load, idling = E.idle ? .30 * ( 1 - step( E.idle * 1.15, E.idle * 2, now[ C.rpm ] ) ) : 0, load1 = this.load = Math.max( idling, throttle * spark * ( .5 + .5 * step( .2, .6, share ) ) * ( E.turbo ? .7 + .3 * clamp( this.boost, 0, 1 ) : 1 ) ), limited = E.fire.length && share > 1.003, rpm1 = now[ C.rpm ] + step( 0, 2000, now[ C.rpm ] ) * ( 9 * J[ 0 ] + 7 * J[ 1 ] );
		const target = .3 + .7 * throttle * Math.min( share, 1.05 ); this.spin += ( target - this.spin ) * dt / ( target > this.spin ? .35 : .8 ); const press = E.turbo * step( .42, .85, this.spin ) * throttle; this.boost += ( press - this.boost ) * dt / ( press > this.boost ? .12 : .05 );
		if ( E.turbo && ! far && this.held > .35 && throttle < .3 && ! this.surge.on ) Object.assign( this.surge, { on: true, t: 0, a: this.held, q: 0 } ); this.held = Math.max( this.boost, ( this.held || 0 ) * Math.exp( - dt / .15 ) );
		const tq = Math.abs( load1 * 1.1 - .15 ) * ( now[ C.gear ] === 0 ? 0 : 1 ); this.torque += ( tq - this.torque ) * ( 1 - Math.exp( - TAU * 30 * dt ) );
		const turn0 = ( this.rpm ?? rpm1 ) / 120 / rate, turn = ( rpm1 / 120 / rate - turn0 ) / n; this.rpm = rpm1; const running = rpm1 > 50 ? 1 : 0, sharp = ( E.sharp || 1 ) * Math.max( .75, Math.pow( Math.max( share, .1 ) / .85, .35 ) ), wheel = v / ( TAU * .32 ), strength = .55 + .45 * step( .1, .9, share ), fires = E.fire.length || 1, sharpest = sharp * 720 / 24 / 10 * BLOW, jetGain = 1 - .6 * E.muffler;

		// ---- levels for this block; the gliding of the inputs is slow enough that they only need straight lines
		const L = {
			roar: Math.pow( fast, 1.5 ) * ( .7 + .3 * now[ C.load ] ) * ( 1 + .9 * loose ) * ( 1 + .14 * J[ 2 ] ) * .060, hiss: fast * fast * ( .10 + .90 * wet ) * ( 1 + .12 * J[ 3 ] ) * .016, wash: wet * Math.pow( fast, 1.4 ) * .055 * Math.max( 0, 1 + .25 * J[ 4 ] ),
			squeal: Math.pow( clamp( now[ C.slip ], 0, 1 ), 1.5 ) * ( 1 - .92 * wet ) * ( 1 - loose ) * step( 2, 9, v ) * .34, scrub: clamp( now[ C.slip ], 0, 1 ) * ( .35 + .65 * Math.max( wet, loose ) ) * step( 1, 10, v ) * .08, wind: Math.pow( fast, 1.9 ) * .016 * Math.exp( .22 * J[ 5 ] ), scrape: clamp( now[ C.scrape ], 0, 1 ) * ( .35 + .65 * step( 2, 20, v ) ) * Math.max( .2, 1 + .5 * J[ 1 ] ) * .20, rain: clamp( now[ C.rain ], 0, 1 ) * .035
		};
		const P = this.L || L, N = this.N ||= {}; this.L = L; for ( const key in L ) N[ key ] = ( L[ key ] - P[ key ] ) / n; let { roar, hiss, wash, squeal, scrub, wind, scrape, rain } = P; this.squealPitch += ( ( .94 + .12 * now[ C.slip ] + .02 * J[ 2 ] ) - this.squealPitch ) * .1; if ( ! far && L.squeal > 0 ) this.squeal.forEach( ( q, i ) => q.set( 'band', [ 820, 1190, 1900 ][ i ] * this.squealPitch * ( .9 + .1 * step( 5, 30, v ) ), [ 14, 16, 10 ][ i ] ) );
		const stoneChance = ( loose * 260 + 1.5 ) * Math.pow( fast, 1.3 ) / rate, late1 = far ? clamp( now[ C.distance ] / 343 * rate, 1, rate ) : 1; if ( this.wayLate < 0 ) this.wayLate = late1; const lateStep = ( late1 - this.wayLate ) / n;
		const inletGain = E.intake * throttle * Math.pow( share, 1.2 ) * .20, gearGain = E.whine * ( .12 + .88 * this.torque ) * Math.pow( clamp( fast, 0, 2 ), 1.1 ) * .16, whistleGain = Math.pow( clamp( this.spin - .35, 0, 1 ), 1.6 ) * E.turbo * .022, airGain = clamp( this.spin - .4, 0, 1 ) ** 2 * ( .3 + this.boost ) * E.turbo * .06, motorGain = ( .10 + .65 * this.torque + .25 * load1 ) * step( .004, .06, share ) * ( .4 + .6 * share );
		let cyc = this.cycle, w = turn0;

		for ( let i = 0; i < n; i ++ ) {

			roar += N.roar; hiss += N.hiss; wash += N.wash; squeal += N.squeal; scrub += N.scrub; wind += N.wind; scrape += N.scrape; rain += N.rain;
			const u = i / n, load = load0 + ( load1 - load0 ) * u, white = r.next() * 2 - 1; w += turn; cyc += w; if ( cyc >= 1 ) cyc -= 1;

			// ---- exhaust: each cylinder lets its gas out, the waves meet, run down the pipe and partly come back
			let col = 0, flow = 0;
			for ( const c of this.cylinders ) {

				let x = cyc - c.at; if ( x < 0 ) x += 1;
				if ( x < c.last ) { //                                                                                    a new firing
					const uneven = ( .05 + .17 * Math.pow( 1 - load, 1.4 ) ) * r.normal(), skip = r.next() < .03 * ( 1 - load ) ? .3 : 1, cut = limited && ( ++ this.fired % 3 ) ? .1 : 1; c.a = c.trim * Math.max( .15, 1 + uneven ) * skip * strength * ( .12 + .88 * load * cut ); c.push = c.trim * strength * ( .15 + .85 * load ); c.late = Math.abs( r.normal() ) * ( .001 + .005 * ( 1 - load ) );
					if ( ! far && ( ( load < .12 && share > .55 && r.next() < .016 ) || ( ! spark && r.next() < .22 ) ) ) { this.crack.a = Math.max( this.crack.a, .15 + .5 * r.next() * r.next() ); this.crack.t = 0; } //      unburnt mixture goes off on the overrun
				}
				c.last = x; x -= c.late; let q = 0;
				if ( x > 0 && x < .37 ) { const m = x * sharpest; if ( m < BLOW ) { const j = m | 0; q = c.a * ( blow[ j ] + ( blow[ j + 1 ] - blow[ j ] ) * ( m - j ) ); } if ( x > .035 ) q += .16 * c.push * sine( ( x - .035 ) / .670 ) ** 2; }
				flow += q; const wave = q * running - .42 * c.pipe.get( 2 * c.length ); c.pipe.put( wave ); col += c.pipe.get( c.length );

			}
			const K = this.crack; if ( K.a > 1e-4 ) { K.t += 1 / rate; const e = Math.exp( - K.t / .011 ) * K.a; col += 2.4 * e * ( K.t < .0015 ? 1 : 0 ) + this.crackLow.run( white ) * e * 5; if ( e < 1e-3 ) K.a = 0; }
			this.back += ( this.tail.get( 2 * this.tailLength ) - this.back ) * .38; const wave = col - .55 * this.back; this.tail.put( wave ); let ex = this.tail.get( this.tailLength );
			// loud waves run faster at their crests, which makes the fronts steep: that is the rasp of an open exhaust
			this.steep.put( ex ); ex = this.steep.get( 90 - clamp( 22 * this.steep.get( 90 ), - 60, 80 ) );
			this.flow += ( flow - this.flow ) * .22; ex += this.jet.run( white ) * power( Math.max( this.flow, 0 ) ) * ( .10 + .30 * load ) * jetGain;
			ex = this.dc.run( this.box.run( this.muffler.run( ex ) ) ); let engine = ex * .42, body = 0, rest = 0;

			for ( let m = 0; m < this.motorPhase.length; m ++ ) { const [ order, g ] = E.motor[ m ]; this.motorPhase[ m ] = ( this.motorPhase[ m ] + w * 2 * order ) % 1; engine += sine( this.motorPhase[ m ] ) * g * motorGain; }

			// ---- tyres
			let road = this.roar[ 1 ].run( this.roar[ 0 ].run( white ) ) * roar * 3 + this.hiss.run( white ) * ( hiss + scrub );
			if ( ! far ) {

				// ---- intake, shaking of the block, gears, turbo: heard mostly from the seat
				const pull = sine( cyc * fires ) * .6 + sine( cyc * fires * .5 + .16 ) * .25; body += this.intake[ 2 ].run( this.intake[ 1 ].run( this.intake[ 0 ].run( Math.tanh( pull * 1.8 ) * .5 + white * .4 * Math.max( 0, pull ) ) ) ) * inletGain;
				const s = ( E.shake[ 0 ] * sine( 2 * cyc ) + E.shake[ 1 ] * sine( 4 * cyc + .3 ) + E.shake[ 2 ] * sine( cyc + .1 ) + .5 * ( flow - .4 ) * running ) * ( .3 + .7 * load ) * ( .3 + .7 * share ); body += ( this.shell[ 0 ].run( s ) + this.shell[ 1 ].run( s ) + .7 * this.shell[ 2 ].run( s ) ) * .22 * ( inside * .8 + .2 );
				const T = this.teeth, mesh = wheel * 4.2 / rate; T[ 0 ] = ( T[ 0 ] + mesh * ( 40 - 2.6 * clamp( now[ C.gear ], 0, 7 ) ) ) % 1; T[ 1 ] = ( T[ 1 ] + mesh * 33 ) % 1; T[ 2 ] = ( T[ 2 ] + mesh * 11 ) % 1; body += ( ( sine( T[ 0 ] ) + .35 * sine( 2 * T[ 0 ] ) ) * ( now[ C.gear ] ? 1 : 0 ) + .5 * sine( T[ 1 ] ) + .5 * sine( T[ 2 ] ) ) * gearGain;
				if ( E.turbo ) {

					this.whistle = ( this.whistle + 8600 * this.spin * ( 1 + .004 * J[ 1 ] ) / rate ) % 1; body += sine( this.whistle ) * whistleGain + this.air.run( white ) * airGain;
					const S = this.surge; if ( S.on ) { S.t += 1 / rate; S.q += 36 * Math.exp( - S.t / 1.2 ) / rate; body += this.flutter.run( white ) * ( .5 - .5 * sine( S.q + .25 ) ) ** 2 * Math.exp( - S.t / ( .10 + .16 * S.a ) ) * S.a * E.turbo * .45; if ( S.t > .9 ) S.on = false; }

				}

				// ---- sliding rubber, water, wind, stones, metal on a wall, rain on the roof
				if ( L.squeal + P.squeal > 1e-5 ) { road += Math.tanh( 3 * ( this.squeal[ 0 ].run( white ) + .7 * this.squeal[ 1 ].run( white ) + .3 * this.squeal[ 2 ].run( white ) ) ) * squeal * .55; }
				if ( L.wash + P.wash > 1e-5 ) road += this.wash.run( white ) * wash;
				if ( r.next() < stoneChance ) this.stone = ( .2 + .8 * r.next() ** 3 ) * ( r.next() < .5 ? - 1 : 1 ); road += this.stones.run( this.stone ) * .9 * Math.min( fast, 1.5 ) * .35; this.stone *= .6;
				rest += this.windLow.run( white ) * wind * 9 + this.windHigh.run( white ) * wind * 1.1;
				if ( L.scrape + P.scrape > 1e-5 ) { const x = white * ( .4 + .6 * r.next() ); rest += ( this.metal[ 0 ].run( x ) + .8 * this.metal[ 1 ].run( x ) + .5 * this.metal[ 2 ].run( x ) ) * scrape * 1.3; }
				if ( L.rain + P.rain > 1e-5 ) { const hit = r.next() < 900 / rate ? r.normal() * 6 : 0; rest += ( this.drops.run( hit ) * 2.2 + this.dropsHigh.run( hit + .2 * white ) ) * rain; }

			}

			// ---- from the seat the exhaust comes through sheet metal, and what is under the bonnet is close
			const h = was.inside + ( inside - was.inside ) * u, muffled = this.tinRing.run( this.tin.run( engine ) ) * 1.25 + engine * .16; let y = ( muffled * h + engine * ( 1 - h ) ) * E.level + body * ( .35 + .65 * h ) + road * ( .62 + .38 * ( 1 - h ) ) + rest * ( .5 + .5 * h );

			if ( far ) { this.way.put( y ); this.wayLate += lateStep; y = this.way.get( this.wayLate ); } else {

				// ---- tunnel: a first slap from the walls, then four crossed delay lines
				const t = was.tunnel + ( now[ C.tunnel ] - was.tunnel ) * u; this.early.put( y ); let sum = 0; for ( const e of this.echo ) sum += e.lp; sum *= .5; const input = y * t; for ( const e of this.echo ) { const z = e.d.get( e.k ); e.lp += ( z - e.lp ) * .42; e.d.put( input + ( e.lp - sum ) * .86 ); } if ( t > 1e-4 ) y = y * ( 1 - .15 * t ) + ( this.early.get( .021 * rate ) * .35 + this.early.get( .034 * rate ) * .25 ) * t + sum * .40;

			}

			// ---- fade in at the start; soft ceiling instead of hard clipping
			if ( this.gain < 1 ) this.gain = Math.min( 1, this.gain + 1 / ( .05 * rate ) ); y *= this.gain; const m = Math.abs( y ); if ( m > .6 ) y = Math.sign( y ) * ( .6 + .38 * Math.tanh( ( m - .6 ) / .38 ) ); out[ from + i ] += y;

		}
		this.cycle = cyc; this.wayLate = late1;

	}

}

// ---------------------------------------------------------------- the audio thread
if ( typeof registerProcessor === 'function' ) {

	registerProcessor( 'vehicle-synth', class extends AudioWorkletProcessor {

		constructor( { processorOptions = {} } = {} ) {

			super(); this.synth = new VehicleSynth( { ...processorOptions, rate: sampleRate } ); this.heard = currentTime; this.level = 0; this.buffer = new Float32Array( 128 ); this.alive = true;
			this.port.onmessage = ( { data } ) => { this.heard = currentTime; if ( data.end ) this.alive = false; else if ( data.backfire ) this.synth.backfire( data.backfire ); else if ( data.jump ) this.synth.jump( data.jump ); else this.synth.set( data ); };

		}
		process( _, [ output ] ) {

			// silent when the page has stopped sending (hidden tab, pause)
			const goal = currentTime - this.heard < .4 ? 1 : 0, b = this.buffer.fill( 0 ), from = this.level; this.level += clamp( goal - this.level, - .06, .06 );
			if ( from > 0 || this.level > 0 ) this.synth.render( b );
			for ( let i = 0; i < b.length; i ++ ) b[ i ] *= from + ( this.level - from ) * i / b.length;
			for ( const channel of output ) channel.set( b.length === channel.length ? b : b.subarray( 0, channel.length ) );
			return this.alive;

		}

	} );

}
