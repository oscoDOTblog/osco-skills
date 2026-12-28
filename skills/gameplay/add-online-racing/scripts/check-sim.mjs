#!/usr/bin/env node
// Is a sim fit for ghosts, checked times and rivals over the network? Node only, no packages.
//
//   node check-sim.mjs path/to/sim.mjs [setup name]
//
// The file exports sim and setups. If it also exports robot( state, setup, skill ), that one drives, else a wild test drive does.

import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
import { exactly } from './exact.mjs'; import { Ghost, Run, checkRun, fingerprint } from './replay.mjs'; import { Rival } from './duel.mjs';

const [ file, only ] = process.argv.slice( 2 ); if ( ! file ) { console.log( 'usage: node check-sim.mjs path/to/sim.mjs [setup name]' ); process.exit( 2 ); }
const { sim, setups, robot } = await import( pathToFileURL( path.resolve( file ) ).href ); let bad = 0; const say = ( ok, name, more = '' ) => { console.log( `${ ok ? 'ok  ' : 'FAIL' } ${ name }${ more ? '   ' + more : '' }` ); if ( ! ok ) bad ++; };
const missing = [ 'hz', 'inputs', 'create', 'step', 'pose', 'progress', 'finished', 'save', 'load' ].filter( ( k ) => sim?.[ k ] === undefined ); if ( missing.length || ! setups ) { console.log( `FAIL the file must export sim and setups. Missing in sim: ${ missing.join( ', ' ) || 'nothing' }` ); process.exit( 1 ); }

// ---- things in the text that give other numbers elsewhere, also in the files that it imports
const files = new Set(), scan = ( f ) => { if ( files.has( f ) || ! fs.existsSync( f ) ) return; files.add( f ); const code = fs.readFileSync( f, 'utf8' ); for ( const [ , m ] of code.matchAll( /(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g ) ) scan( path.resolve( path.dirname( f ), m ) ); if ( /exact\.mjs$|replay\.mjs$/.test( f ) ) return; code.replace( /\/\*[\s\S]*?\*\//g, ( c ) => c.replace( /[^\n]/g, ' ' ) ).split( '\n' ).forEach( ( l, i ) => { const t = l.replace( /\/\/.*$/, '' ).replace( /(['"`]).*?\1/g, '' ), why = /Math\.random|crypto\./.test( t ) ? 'random numbers' : /Date\.now|performance\.now|new Date/.test( t ) ? 'reads the clock' : /\*\*/.test( t ) ? '** may differ between browsers, use x * x or Math.pow' : /\{[^}]*\b(sin|cos|tan|atan2?|exp|log|pow|hypot)\b[^}]*\}\s*=\s*Math\b|=\s*Math\.(sin|cos|tan|atan2?|exp|log|pow|hypot)\s*[;,]/.test( t ) ? 'keeps the function of the browser, write Math.sin( … ) where it is used' : ''; if ( why ) say( false, `${ path.basename( f ) }:${ i + 1 }`, why ); } ); }; scan( path.resolve( file ) ); if ( ! bad ) say( true, 'nothing in the text that differs between browsers', `${ files.size } file${ files.size > 1 ? 's' : '' }` );

for ( const [ name, setup ] of Object.entries( setups ) ) {

	if ( only && only !== name ) continue; console.log( `\n${ name }, fingerprint ${ fingerprint( sim, setup ) }` );
	let q = 7; const rnd = () => ( q = Math.imul( q ^ q >>> 15, 0x2c1b3c6d ) + 0x9e3779b9 | 0, ( q >>> 0 ) / 4294967296 ), wild = {}, input = ( s, i, skill ) => { if ( robot ) { const r = robot( s, setup, skill ); if ( rnd() < .1 ) r.steer += rnd() - .5; return r; } if ( i % 9 === 0 ) sim.inputs.forEach( ( n, k ) => { wild[ n ] = k === 1 ? 1 : k === 2 ? 0 : rnd() * 1.2 - .6; } ); return { ...wild }; };
	/** pictures of uneven length, as in a real game */
	const drive = ( seed, skill = .8, most = 600 ) => { q = seed; const r = new Run( sim, setup ); for ( let i = 0; ! r.finished && r.seconds < most; i ++ ) r.update( ( .4 + rnd() * 2 ) / 72, input( r.state, i, skill ) ); return r; };
	const run = drive( 7, .8, robot ? 900 : 60 ), text = run.text, same = ( a, b ) => a.length === b.length && a.every( ( x, i ) => Object.is( x, b[ i ] ) ), end = sim.save( run.state );
	say( end.every( Number.isFinite ), 'all numbers are sound after the drive', `${ run.seconds.toFixed( 2 ) } s, ${ run.finished ? 'finished' : 'not finished' }, record of ${ text.length } characters` );
	const g = new Ghost( sim, setup, text ), at = g.at( run.tick ), last = sim.pose( run.state ); say( Object.keys( at ).every( ( k ) => Math.abs( at[ k ] - last[ k ] ) < 1e-3 * ( 1 + Math.abs( last[ k ] ) ) ), 'driving the record again ends at the same place' );
	if ( robot ) { say( run.finished, 'the robot reaches the finish' ); const t0 = performance.now(); let c, n = 0; while ( performance.now() - t0 < 300 ) { c = checkRun( sim, setup, text ); n ++; } say( c.ok && c.ticks === run.tick, 'the checked time is the driven time', c.ok ? `${ c.seconds.toFixed( 3 ) } s` : c.why ); console.log( `     checking takes ${ ( ( performance.now() - t0 ) / n ).toFixed( 1 ) } ms here` ); }

	// ---- another browser: its sine is off in the last digit. With exactly() nothing may change
	const keep = [ 'sin', 'cos', 'atan2', 'exp', 'hypot', 'pow' ].map( ( k ) => [ k, Math[ k ] ] ); for ( const [ k, f ] of keep ) Math[ k ] = ( ...a ) => f( ...a ) * ( 1 + 2.3e-16 ); const other = drive( 7, .8, robot ? 900 : 60 ); for ( const [ k, f ] of keep ) Math[ k ] = f; if ( ! robot ) say( same( sim.save( other.state ), end ), 'a browser with other mathematics gets the same drive' ); else { const foreign = ( () => { for ( const [ k, f ] of keep ) Math[ k ] = ( ...a ) => f( ...a ) * ( 1 + 2.3e-16 ); try { return checkRun( { ...sim }, setup, text ); } finally { for ( const [ k, f ] of keep ) Math[ k ] = f; } } )(); say( foreign.ok && foreign.ticks === run.tick, 'a browser with other mathematics gets the same time', foreign.ok ? '' : foreign.why ); }

	// ---- save and load in the middle of the drive must not change what follows
	{ const a = exactly( () => sim.create( setup ) ), b = exactly( () => sim.create( setup ) ); let ok = true; exactly( () => { for ( let i = 0; i < sim.hz * 6; i ++ ) { const u = input( a, i, .7 ); if ( i === sim.hz * 3 ) sim.load( b, sim.save( a ) ); sim.step( a, u, setup ); if ( i >= sim.hz * 3 ) { sim.step( b, u, setup ); ok &&= same( sim.save( a ), sim.save( b ) ) && JSON.stringify( sim.pose( a ) ) === JSON.stringify( sim.pose( b ) ); } } } ); say( ok, 'save() and load() keep everything that matters', `${ sim.save( a ).length } numbers, a word of ${ ( 4 + sim.inputs.length + sim.save( a ).length ) * 4 } bytes` ); }

	// ---- a rival over a bad connection: 25 words a second, 60 ms on the way ± 25, 3 % lost
	{ q = 11; const own = new Run( sim, setup ), rival = new Rival( sim, setup ), way = [], off = [], late = [], poses = []; let next = 0, t = 0; while ( ! own.finished && t < 90 ) { t += 1 / 72; const tick = Math.floor( t * sim.hz ); const u = input( own.state, tick, .9 ); if ( robot ) for ( const n of sim.inputs ) u[ n ] = Math.abs( u[ n ] ) > .3 ? Math.sign( u[ n ] ) : 0; /* a player who taps keys is the hardest to guess */ own.until( tick, u ); poses[ own.tick ] = sim.pose( own.state ); if ( t >= next ) { next += .04; if ( rnd() > .03 ) way.push( [ t + .06 + ( rnd() - .5 ) * .05, Float32Array.from( [ 1, own.tick, 0, own.finished ? 1 : 0, ...sim.inputs.map( ( n ) => own.input[ n ] ), ...sim.save( own.state ) ] ) ] ); } for ( let i = way.length; i --; ) if ( way[ i ][ 0 ] <= t ) rival.hear( way.splice( i, 1 )[ 0 ][ 1 ] ); rival.until( tick ); if ( rival.heard > 0 && ! own.finished ) { const p = rival.pose( 1, 1 / 72 ), o = sim.pose( own.state ), old = poses[ rival.heard ] ?? o; off.push( Math.hypot( p.x - o.x, p.z - o.z ) ); late.push( Math.hypot( old.x - o.x, old.z - o.z ) ); } }
		const mean = ( a ) => a.reduce( ( x, y ) => x + y, 0 ) / a.length, high = [ ...off ].sort( ( x, y ) => x - y )[ Math.floor( off.length * .99 ) ]; if ( off.length ) say( mean( off ) < mean( late ) / 2, 'the rival is drawn where he is, 60 ms away', `${ mean( off ).toFixed( 2 ) } m off on average, ${ high.toFixed( 2 ) } m at worst (99 of 100). Without driving on it would be ${ mean( late ).toFixed( 2 ) } m` ); }

}
console.log( bad ? `\n${ bad } failed` : '\nall good' ); process.exit( bad ? 1 : 0 );
