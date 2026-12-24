#!/usr/bin/env node
// Checks a layout and draws a map of it.
//   node check-track.mjs my-track.json [map.svg]
//   node check-track.mjs --seed 7 --length 3000 --style technical [map.svg]
// The JSON file is { "layout": [ ... ], "options": { ... } }.
// Exit code: 0 no problems found, 1 problems found, 2 bad input.
import { readFileSync, writeFileSync } from 'node:fs';
import { RaceTrack, generateLayout } from './race-track.mjs';

try {

	const args = process.argv.slice( 2 ), flags = {}, files = [];
	for ( let i = 0; i < args.length; i ++ ) args[ i ].startsWith( '--' ) ? flags[ args[ i ].slice( 2 ) ] = args[ ++ i ] : files.push( args[ i ] );
	let layout, options = {}, out;
	if ( flags.seed != null ) {

		layout = generateLayout( { seed: + flags.seed, length: + ( flags.length ?? 3000 ), style: flags.style ?? 'technical' } );
		out = files[ 0 ];

	} else {

		if ( ! files[ 0 ] ) throw new Error( 'Give a JSON file or --seed' );
		( { layout, options = {} } = JSON.parse( readFileSync( files[ 0 ], 'utf8' ) ) );
		out = files[ 1 ];

	}

	const t = new RaceTrack( layout, options ), problems = t.problems();
	const drop = Math.max( ...t.y ) - Math.min( ...t.y );
	console.log( `${( t.length / 1000 ).toFixed( 2 )} km, ${layout.filter( ( l ) => l.turn ).length} corners, ${Math.round( drop )} m height change${t.closed ? `, closed with a ${t.gap.toFixed( 1 )} m gap spread along the lap` : ''}` );
	console.log( `Speed on the racing line: ${Math.round( Math.min( ...t.speed ) * 3.6 )} to ${Math.round( Math.max( ...t.speed ) * 3.6 )} km/h, about ${Math.round( t.bestTime )} s` );
	for ( const p of problems ) console.log( `${p.type} at ${p.s} m: ${p.detail}` );
	if ( ! problems.length ) console.log( 'No problems found' );
	if ( out ) {

		writeFileSync( out, map( t, problems ) );
		console.log( `Map: ${out}` );

	}

	process.exitCode = problems.length ? 1 : 0;

} catch ( e ) {

	console.error( e.message );
	process.exitCode = 2;

}

function map( t, problems ) {

	const pad = 30, x0 = Math.min( ...t.x ) - pad, z0 = Math.min( ...t.z ) - pad;
	const w = Math.max( ...t.x ) - x0 + pad, h = Math.max( ...t.z ) - z0 + pad;
	const path = ( side ) => Array.from( { length: Math.floor( t.length / 3 ) + 1 }, ( _, i ) => {

		const p = t.at( i * 3, side ? t.sample( t.line, i * 3 ) : 0 );
		return `${i ? 'L' : 'M'}${( p.x - x0 ).toFixed( 1 )} ${( p.z - z0 ).toFixed( 1 )}`;

	} ).join( '' ) + ( t.closed ? 'Z' : '' );
	const dot = ( s, r, c ) => {

		const p = t.at( s );
		return `<circle cx="${( p.x - x0 ).toFixed( 1 )}" cy="${( p.z - z0 ).toFixed( 1 )}" r="${r}" fill="${c}"/>`;

	};

	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed( 0 )} ${h.toFixed( 0 )}"><rect width="100%" height="100%" fill="#f4f3f8"/><g fill="none" stroke-linejoin="round"><path d="${path( false )}" stroke="#3b3550" stroke-width="${t.width}"/><path d="${path( true )}" stroke="#ff9a1a" stroke-width="1.6"/></g>${dot( 0, 7, '#1f9d6b' )}${problems.map( ( p ) => dot( p.s, 9, '#e02f3f' ) ).join( '' )}</svg>\n`;

}
