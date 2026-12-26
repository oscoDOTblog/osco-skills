#!/usr/bin/env node
// Drives a vehicle without a game and writes what it sounds like, as WAV files, spectrogram pictures and numbers. Node only, no packages.
//
//   node render.mjs out/sound                       every engine: a drive of 24 seconds, all checks
//   node render.mjs out/sound turbo4 muscleV8       only these
//   node render.mjs out/sound my-engine.json        an engine of your own ( { "name": "...", "fire": [ ... ], ... } )
//
// Exit code 1 when a check fails. The drive: idle, a blip, full throttle through the gears, lifting off, braking, a slide, a wall, a tunnel, rain, a rival going past.

import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { ENGINES, VehicleSynth } from './vehicle-synth.mjs'; import { Gearbox } from './gearbox.mjs';

const RATE = 48000, args = process.argv.slice( 2 ), out = args.shift();
if ( ! out || out.startsWith( '-' ) ) { console.error( `usage: node render.mjs <folder> [engine ...]\nengines: ${ Object.keys( ENGINES ).join( ', ' ) }` ); process.exit( 2 ); }
fs.mkdirSync( out, { recursive: true } );
const smooth = ( a, b, x ) => { const t = Math.min( 1, Math.max( 0, ( x - a ) / ( b - a ) ) ); return t * t * ( 3 - 2 * t ); };

/** Scenes of the drive: name, from, to. */
const SCENES = [ [ 'idle', 0, 1.5 ], [ 'blip', 1.5, 3 ], [ 'accelerate', 3, 12 ], [ 'lift', 12, 13.5 ], [ 'brake', 13.5, 16 ], [ 'slide', 16, 17.5 ], [ 'wall', 17.5, 18.5 ], [ 'tunnel', 18.5, 21 ], [ 'rain', 21, 24 ] ];

function drive( E, rate = RATE ) {

	const synth = new VehicleSynth( { engine: E, rate, seed: 3 } ), box = new Gearbox( { topSpeed: 80, idle: E.idle || 0, redline: E.redline, gears: E.fire.length ? 6 : 1 } ), sound = new Float32Array( 24 * rate ), log = []; let speed = 0, cost = 0, worst = 0;
	for ( let f = 0, at = 0; at < sound.length; f ++ ) {

		// pictures come unevenly in a real game, so they do here
		const dt = ( f % 7 === 3 ? 2 : 1 ) / 72, t = at / rate, throttle = t < 1.5 ? 0 : t < 3 ? ( t > 1.7 && t < 2 || t > 2.3 && t < 2.55 ? 1 : 0 ) : t < 12 ? 1 : t < 16 ? 0 : t < 17.5 ? .8 : .7, braking = t > 13.5 && t < 16;
		if ( t >= 3 ) speed = Math.max( 0, speed + ( throttle * 11 * ( 1 - ( speed / 80 ) ** 2 ) - ( braking ? 15 : 1.5 ) * ( speed > 0 ? 1 : 0 ) ) * dt );
		const g = box.update( speed, t < 3 ? 0 : throttle, dt ), rpm = t < 3 && t > 1.5 && E.fire.length ? E.idle + ( E.redline * .75 - E.idle ) * Math.max( smooth( 1.7, 1.95, t ) * smooth( 2.3, 2.0, t ), smooth( 2.3, 2.5, t ) * smooth( 2.95, 2.55, t ) ) : g.rpm;
		synth.set( { rpm: E.fire.length || t > 3 ? rpm : 0, throttle, gear: t < 3 ? 0 : g.gear, cut: g.cut, speed, slip: t > 16 && t < 17.5 ? .9 : 0, scrape: t > 17.5 && t < 18.5 ? .8 : 0, tunnel: t > 18.5 && t < 21 ? 1 : 0, rain: t > 21 ? 1 : 0, wet: t > 21 ? .8 : 0, inside: 1, load: 1 } );
		const n = Math.min( Math.round( dt * rate ), sound.length - at ), b = new Float32Array( n ), start = performance.now(); synth.render( b ); const ms = performance.now() - start; cost += ms; if ( t > 1 ) worst = Math.max( worst, ms / ( n / rate * 1000 ) ); sound.set( b, at ); log.push( { t, rpm, speed, gear: g.gear } ); at += n;

	}
	return { sound, log, cpu: cost / ( sound.length / rate * 1000 ), worst };

}

/** A steady state, for exact measurements. */
function steady( E, values, seconds = 3, far = false ) { const s = new VehicleSynth( { engine: E, seed: 5, far } ); s.jump( { gear: 4, load: 1, ...values } ); s.render( new Float32Array( RATE ) ); return s.render( new Float32Array( seconds * RATE ) ); }

// ---------------------------------------------------------------- instruments
function fft( re, im ) { const n = re.length; for ( let i = 1, j = 0; i < n; i ++ ) { let b = n >> 1; for ( ; j & b; b >>= 1 ) j ^= b; j ^= b; if ( i < j ) { [ re[ i ], re[ j ] ] = [ re[ j ], re[ i ] ]; [ im[ i ], im[ j ] ] = [ im[ j ], im[ i ] ]; } } for ( let l = 2; l <= n; l <<= 1 ) { const a = - 2 * Math.PI / l, c = Math.cos( a ), s = Math.sin( a ); for ( let i = 0; i < n; i += l ) { let x = 1, y = 0; for ( let k = i; k < i + l / 2; k ++ ) { const m = k + l / 2, p = re[ m ] * x - im[ m ] * y, q = re[ m ] * y + im[ m ] * x; re[ m ] = re[ k ] - p; im[ m ] = im[ k ] - q; re[ k ] += p; im[ k ] += q; const z = x * c - y * s; y = x * s + y * c; x = z; } } } }
function spectrum( x, from, n ) { const re = new Float64Array( n ), im = new Float64Array( n ); for ( let i = 0; i < n; i ++ ) re[ i ] = ( x[ from + i ] || 0 ) * ( .5 - .5 * Math.cos( 2 * Math.PI * i / n ) ); fft( re, im ); return Float64Array.from( { length: n / 2 }, ( _, i ) => ( re[ i ] ** 2 + im[ i ] ** 2 ) / n ); }
/** Mean spectrum of a steady sound. */
function mean( x, n = 32768 ) { const p = new Float64Array( n / 2 ); let k = 0; for ( let i = 0; i + n <= x.length; i += n / 2, k ++ ) spectrum( x, i, n ).forEach( ( v, j ) => { p[ j ] += v; } ); return p.map( ( v ) => v / k ); }
/** Loudness in LUFS (ITU-R BS.1770, one channel counted as two). */
function lufs( x ) { let y = x; for ( const [ b, a ] of [ [ [ 1.53512485958697, - 2.69169618940638, 1.19839281085285 ], [ - 1.69065929318241, .73248077421585 ] ], [ [ 1, - 2, 1 ], [ - 1.99004745483398, .99007225036621 ] ] ] ) { const z = new Float64Array( y.length ); let p = 0, q = 0; for ( let i = 0; i < y.length; i ++ ) { const o = b[ 0 ] * y[ i ] + p; p = b[ 1 ] * y[ i ] - a[ 0 ] * o + q; q = b[ 2 ] * y[ i ] - a[ 1 ] * o; z[ i ] = o; } y = z; } let s = 0; for ( const v of y ) s += v * v; return - .691 + 10 * Math.log10( 2 * s / y.length + 1e-12 ); }
/** Largest jump between two samples against what the sound around it does: a click stands out by far. */
function click( x ) { let worst = 0, at = 0, m = 0; for ( let i = 2; i < x.length; i ++ ) { const d = Math.abs( x[ i ] - 2 * x[ i - 1 ] + x[ i - 2 ] ); if ( i > RATE / 10 && d > .05 && d / ( m + .004 ) > worst ) { worst = d / ( m + .004 ); at = i / RATE; } m += ( d - m ) * .002; } return { worst, at }; }

function png( w, h, rgb ) { const raw = Buffer.alloc( ( w * 3 + 1 ) * h ); for ( let y = 0; y < h; y ++ ) rgb.copy( raw, y * ( w * 3 + 1 ) + 1, y * w * 3, ( y + 1 ) * w * 3 ); const crc = ( b ) => { let c = ~ 0; for ( const v of b ) { c ^= v; for ( let k = 0; k < 8; k ++ ) c = c >>> 1 ^ ( c & 1 ? 0xedb88320 : 0 ); } return ~ c >>> 0; }, chunk = ( t, d ) => { const b = Buffer.concat( [ Buffer.from( t ), d ] ), l = Buffer.alloc( 4 ), c = Buffer.alloc( 4 ); l.writeUInt32BE( d.length ); c.writeUInt32BE( crc( b ) ); return Buffer.concat( [ l, b, c ] ); }, head = Buffer.alloc( 13 ); head.writeUInt32BE( w ); head.writeUInt32BE( h, 4 ); head.set( [ 8, 2 ], 8 ); return Buffer.concat( [ Buffer.from( '89504e470d0a1a0a', 'hex' ), chunk( 'IHDR', head ), chunk( 'IDAT', zlib.deflateSync( raw ) ), chunk( 'IEND', Buffer.alloc( 0 ) ) ] ); }
/** Time to the right, pitch upwards (30 Hz to 16 kHz), bright = loud. White lines divide the scenes, the thin green curve is where the firing note has to be. */
function picture( x, log, E, w = 1400, h = 420 ) {

	const rgb = Buffer.alloc( w * h * 3 ), n = 4096, f = Array.from( { length: h }, ( _, y ) => 30 * Math.pow( 16000 / 30, 1 - y / h ) ), bin = RATE / n; let k = 0;
	for ( let i = 0; i < w; i ++ ) {

		const t = i / w * x.length / RATE, p = spectrum( x, Math.max( 0, Math.round( t * RATE ) - n / 2 ), n ); while ( k < log.length - 1 && log[ k + 1 ].t < t ) k ++; const fire = log[ k ].rpm / 120 * ( E.fire.length || 8 );
		for ( let y = 0; y < h; y ++ ) { const b = f[ y ] / bin, j = b | 0, v = p[ j ] + ( ( p[ j + 1 ] || 0 ) - p[ j ] ) * ( b - j ), d = Math.min( 1, Math.max( 0, ( 10 * Math.log10( v * Math.sqrt( f[ y ] / 200 ) + 1e-12 ) + 62 ) / 74 ) ), o = ( y * w + i ) * 3; rgb[ o ] = 255 * Math.min( 1, d * 1.7 ); rgb[ o + 1 ] = 255 * d ** 2; rgb[ o + 2 ] = 255 * Math.min( 1, .25 * Math.sin( d * Math.PI ) + d ** 6 ); }
		const y = Math.round( h * ( 1 - Math.log( Math.max( fire, 30 ) / 30 ) / Math.log( 16000 / 30 ) ) ); if ( y >= 0 && y < h && i % 6 < 3 ) rgb.set( [ 80, 255, 120 ], ( y * w + i ) * 3 );

	}
	for ( const [ , a ] of SCENES ) for ( let y = 0; y < h; y += 2 ) rgb.set( [ 255, 255, 255 ], ( y * w + Math.min( w - 1, Math.round( a / 24 * w ) ) ) * 3 );
	return png( w, h, rgb );

}
function wav( ch ) { const n = ch[ 0 ].length, b = Buffer.alloc( 44 + n * ch.length * 2 ); b.write( 'RIFF' ); b.writeUInt32LE( 36 + n * ch.length * 2, 4 ); b.write( 'WAVEfmt ', 8 ); b.writeUInt32LE( 16, 16 ); b.writeUInt16LE( 1, 20 ); b.writeUInt16LE( ch.length, 22 ); b.writeUInt32LE( RATE, 24 ); b.writeUInt32LE( RATE * ch.length * 2, 28 ); b.writeUInt16LE( ch.length * 2, 32 ); b.writeUInt16LE( 16, 34 ); b.write( 'data', 36 ); b.writeUInt32LE( n * ch.length * 2, 40 ); for ( let i = 0; i < n; i ++ ) ch.forEach( ( c, k ) => b.writeInt16LE( Math.round( Math.max( - 1, Math.min( 1, c[ i ] ) ) * 32767 ), 44 + ( i * ch.length + k ) * 2 ) ); return b; }

// ---------------------------------------------------------------- run
const list = args.length ? args : Object.keys( ENGINES ); let failed = 0;
for ( const a of list ) {

	const own = a.endsWith( '.json' ) ? JSON.parse( fs.readFileSync( a ) ) : null, name = own ? own.name || path.basename( a, '.json' ) : a, E = { ...ENGINES.turbo4, ...( own || ENGINES[ a ] ) }; if ( ! own && ! ENGINES[ a ] ) { console.error( `render: no engine "${ a }"` ); process.exit( 2 ); }
	const { sound, log, cpu } = drive( E ), again = drive( E ).sound, problems = [], n = E.fire.length;
	fs.writeFileSync( path.join( out, `${ name }.wav` ), wav( [ sound ] ) ); fs.writeFileSync( path.join( out, `${ name }.png` ), picture( sound, log, E ) );
	let peak = 0; for ( const v of sound ) { if ( ! Number.isFinite( v ) ) { problems.push( 'broken numbers in the sound' ); break; } peak = Math.max( peak, Math.abs( v ) ); } if ( peak > .99 ) problems.push( `overload: peak ${ peak.toFixed( 2 ) }` );
	if ( sound.some( ( v, i ) => v !== again[ i ] ) ) problems.push( 'the same drive does not sound the same twice' );
	const c = click( sound ); if ( c.worst > 60 ) problems.push( `click at ${ c.at.toFixed( 2 ) } s (${ c.worst.toFixed( 0 ) } times its surroundings)` );
	const scenes = Object.fromEntries( SCENES.map( ( [ s, x, y ] ) => [ s, lufs( sound.subarray( ( x + .1 ) * RATE, y * RATE ) ) ] ) );

	// pitch and character at full throttle
	const rpm = E.redline * .8, note = n ? rpm / 120 * n : rpm / 60 * E.motor.reduce( ( m, q ) => q[ 1 ] > m[ 1 ] ? q : m )[ 0 ], p = mean( steady( E, { rpm, throttle: 1, speed: 0, inside: 0 } ), 65536 ), hz = RATE / 65536, level = ( q, w = .012 ) => { let m = 0; for ( let j = Math.round( q * ( 1 - w ) / hz ); j <= Math.round( q * ( 1 + w ) / hz ); j ++ ) m = Math.max( m, p[ j ] || 0 ); return 10 * Math.log10( m + 1e-12 ); };
	const main = Math.max( level( note ), level( 2 * note ), level( 3 * note ) ), off = Math.max( ...( n ? [ 1 - .5 / n, 1 + .5 / n, 1 + 1.5 / n ] : [ .8, 1.25, 1.6 ] ).map( ( k ) => level( note * k, .004 ) ) ), growl = n > 1 ? Math.max( ...Array.from( { length: 2 * n - 1 }, ( _, i ) => ( i + 1 ) % n ? level( note / n * ( i + 1 ) ) : - 200 ) ) - main : NaN; if ( Math.max( main, main + ( growl || - 99 ) ) - off < 9 ) problems.push( `the firing note does not stand out (${ ( main - off ).toFixed( 0 ) } dB)` );
	// louder with throttle and with revs
	const loud = ( share, throttle ) => lufs( steady( E, { rpm: E.redline * share, throttle, speed: 0, inside: 0 }, 1.5 ) ), full = loud( .85, 1 ), lift = loud( .85, 0 ), low = loud( .35, 1 ); if ( full - lift < 4 ) problems.push( `lifting off changes only ${ ( full - lift ).toFixed( 1 ) } dB` ); if ( full < low + 1 ) problems.push( 'not louder with revs' ); if ( Math.abs( full + 18 ) > 1.5 ) problems.push( `not as loud as the others: multiply level (${ E.level }) by ${ ( 10 ** ( ( - 18 - full ) / 20 ) ).toFixed( 2 ) }` ); if ( n && scenes.idle < - 42 ) problems.push( 'idle can hardly be heard' );
	const farCpu = ( () => { const t = performance.now(); steady( E, { rpm, throttle: 1, speed: 50, distance: 20 }, 3, true ); return ( performance.now() - t ) / 4000; } )();

	console.log( `\n${ name }: ${ full.toFixed( 1 ) } LUFS at full power, ${ lift.toFixed( 1 ) } off the throttle, peak ${ peak.toFixed( 2 ) }, note ${ note.toFixed( 0 ) } Hz ${ ( main - off ).toFixed( 0 ) } dB above the rest${ n > 1 ? `, growl ${ growl.toFixed( 0 ) } dB` : '' }, click ${ c.worst.toFixed( 0 ) }, ${ ( cpu * 100 ).toFixed( 1 ) } % of one core here (rival ${ ( farCpu * 100 ).toFixed( 1 ) } %)` );
	console.log( '   from the seat: ' + Object.entries( scenes ).map( ( [ k, v ] ) => `${ k } ${ v.toFixed( 0 ) }` ).join( ', ' ) + ' LUFS' ); for ( const q of problems ) { console.log( `   PROBLEM ${ q }` ); failed ++; }

}

// ---- a rival going past at 55 m/s, 6 m away: the pitch has to fall by the right amount
{

	const E = ENGINES[ list.find( ( a ) => ENGINES[ a ] ) ] || ENGINES.turbo4, s = new VehicleSynth( { engine: E, far: true, seed: 9 } ), l = new Float32Array( 6 * RATE ), r = new Float32Array( 6 * RATE ), v = 55, rpm = E.redline * .85;
	for ( let i = 0; i < l.length; i += 480 ) { const x = ( i / RATE - 3 ) * v, d = Math.hypot( x, 6 ); i ? s.set( { distance: d } ) : s.jump( { rpm, throttle: 1, speed: v, gear: 5, load: 1, distance: d } ); const b = s.render( new Float32Array( 480 ) ), g = 6 / d, pan = ( 1 - x / d ) / 2; for ( let k = 0; k < 480; k ++ ) { l[ i + k ] = b[ k ] * g * Math.sqrt( pan ); r[ i + k ] = b[ k ] * g * Math.sqrt( 1 - pan ); } }
	const note = rpm / 120 * ( E.fire.length || 8 ), find = ( x, from ) => { const p = spectrum( x, Math.round( from ), 32768 ); let best = 0, at = 0; for ( let j = Math.round( note * .7 / RATE * 32768 ); j < note * 1.3 / RATE * 32768; j ++ ) if ( p[ j ] > best ) { best = p[ j ]; at = j; } return at * RATE / 32768; }, a = find( l, .6 * RATE ), b = find( r, 4.6 * RATE ), want = ( 343 + v ) / ( 343 - v );
	console.log( `\nrival going past: ${ a.toFixed( 0 ) } Hz coming, ${ b.toFixed( 0 ) } Hz going, ratio ${ ( a / b ).toFixed( 3 ) }, physics says ${ want.toFixed( 3 ) }` ); if ( Math.abs( a / b / want - 1 ) > .03 ) { console.log( '   PROBLEM wrong Doppler shift' ); failed ++; } fs.writeFileSync( path.join( out, 'rival-going-past.wav' ), wav( [ l, r ] ) );

}
console.log( failed ? `\n${ failed } problem(s)` : `\nall checks passed. Listen to the files in ${ out } before calling it done: numbers do not hear.` ); process.exit( failed ? 1 : 0 );
