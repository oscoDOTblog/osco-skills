#!/usr/bin/env node
// A robot that plays a browser game and looks at it. Works on a running dev server.
//
//   node playtest.mjs tour    <url> <folder>   pictures of every place from every view, contact sheets, list of suspicious ones
//   node playtest.mjs drive   <url> <folder>   plays to the finish with real key presses
//   node playtest.mjs chaos   <url> <folder>   random keys, window sizes, hidden tab, lost graphics, restarts
//   node playtest.mjs cost    <url>            how long the picture takes without each part
//   node playtest.mjs compare <before> <after> <folder>   two tours: what has changed
//
// Options are written name=value, see `node playtest.mjs help`. Needs Chrome and playwright-core (npm i -D playwright-core). Exit code 1 when something is wrong.
// The idea of a robot that plays, looks and leaves out one part at a time follows the tools of RallyBench, https://github.com/matthewthedude/rallybench
// Copyright (c) 2026 @matthewabides, MIT licence, see LICENSE-rallybench.txt.

import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';

const HELP = `options for all        w=1280 h=720   chrome=<path>   on=http://localhost:9222 (a running browser, such as the one on a headset)   wait=60 (seconds to load)   ignore=<words in console messages that are fine, separated by |>
tour                   places=start,bridge (default all)   views=player,left,right,back,down,behind (default player,down,behind)   frames=20 (played before the picture)   calls=200 triangles=750000 (limits per picture)   cols=4
drive                  seconds=300 (of game time)   every=5 (a picture)   hz=60   keys=wasd|arrows|left:KeyA,right:KeyD,up:KeyW,down:KeyS   input=keys|pad   stuck=6   real=1 (real time instead of steps)
chaos                  seconds=20   seed=1   only=keys,sizes,away,hidden,lost,restart
cost                   place=<name>   n=60 (pictures per measurement)   size=1920x1080`;
const [ command, ...rest ] = process.argv.slice( 2 ), o = {}, words = []; for ( const a of rest ) { const i = a.indexOf( '=' ); if ( i > 0 && ! /^(https?:|\/|\.)/.test( a ) ) o[ a.slice( 0, i ) ] = a.slice( i + 1 ); else words.push( a ); }
if ( ! [ 'tour', 'drive', 'chaos', 'cost', 'compare' ].includes( command ) || words.length < { compare: 3, cost: 1 }[ command ] || ( ! [ 'compare', 'cost' ].includes( command ) && words.length < 2 ) ) { console.log( fs.readFileSync( new URL( import.meta.url ), 'utf8' ).split( '\n' ).slice( 3, 8 ).map( ( l ) => l.slice( 5 ) ).join( '\n' ) + '\n\n' + HELP ); process.exit( command === 'help' ? 0 : 2 ); }
const w = + ( o.w || 1280 ), h = + ( o.h || 720 ), url = words[ 0 ], out = command === 'compare' ? words[ 2 ] : words[ 1 ]; if ( out ) fs.mkdirSync( out, { recursive: true } );
let bad = 0; const say = ( ok, name, more = '' ) => { console.log( `${ ok ? 'ok  ' : 'FAIL' } ${ name }${ more !== '' ? '   ' + more : '' }` ); if ( ! ok ) bad ++; return ok; }, sleep = ( ms ) => new Promise( ( r ) => setTimeout( r, ms ) ), file = ( name ) => String( name ).replace( /[^\w.-]+/g, '-' );
const save = ( name, base64 ) => { const f = path.join( out, name ); fs.writeFileSync( f, Buffer.from( base64, 'base64' ) ); return f; };

// ---------------------------------------------------------------- the browser
async function open() {

	let chromium; for ( const from of [ path.join( process.cwd(), 'x' ), new URL( import.meta.url ).pathname ] ) try { const m = await import( pathToFileURL( createRequire( from ).resolve( 'playwright-core' ) ).href ); chromium = ( m.default ?? m ).chromium; break; } catch { /* try the next place */ }
	if ( ! chromium ) throw new Error( 'playwright-core is missing. In the project: npm i -D playwright-core' );
	if ( o.on ) { const b = await chromium.connectOverCDP( o.on ), c = b.contexts()[ 0 ] ?? await b.newContext(); return { page: async () => c.newPage(), close: () => b.close() }; }
	const places = { darwin: [ '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' ], win32: [ 'ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA' ].map( ( k ) => ( process.env[ k ] ?? '' ) + '\\Google\\Chrome\\Application\\chrome.exe' ), linux: [ '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser' ] }[ process.platform ] ?? [], executablePath = o.chrome || process.env.CHROME || places.find( ( f ) => fs.existsSync( f ) );
	if ( ! executablePath ) throw new Error( 'no Chrome found. Give its place with chrome=/path/to/chrome' );
	const b = await chromium.launch( { executablePath, args: [ '--enable-gpu', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required', ...( command === 'cost' ? [ '--disable-gpu-vsync', '--disable-frame-rate-limit' ] : [] ) ] } );
	return { page: () => b.newPage( { viewport: { width: w, height: h }, ignoreHTTPSErrors: true } ), close: () => b.close() };

}

/** Runs in the page before the game: a clock that can be held and moved by hand. Pictures and timers follow it, so a slow computer plays the same game as a fast one. */
function clock() {

	const raf = window.requestAnimationFrame.bind( window ), real = performance.now.bind( performance ), day = Date.now(), start = real(), timeout = window.setTimeout.bind( window ); let t = start, last = start, held = false, id = 1, frames = new Map(); const timers = new Map();
	const tick = ( draw ) => { for ( const [ k, q ] of [ ...timers ].sort( ( a, b ) => a[ 1 ].at - b[ 1 ].at ) ) if ( q.at <= t && timers.has( k ) ) { if ( q.every === null ) timers.delete( k ); else q.at = Math.max( q.at + q.every, t - q.every ); q.run(); } if ( ! draw ) return; const now = frames; frames = new Map(); C.frames ++; for ( const run of now.values() ) try { run( t ); } catch ( e ) { C.errors.push( String( e.stack || e ) ); timeout( () => { throw e; } ); } };
	const C = window.__clock = { frames: 0, errors: [], hold() { held = true; }, go() { held = false; last = real(); }, real, rest: ( ms ) => new Promise( ( r ) => timeout( r, ms ) ), step( ms = 1000 / 60, n = 1 ) { for ( let i = 0; i < n; i ++ ) { t += ms; tick( true ); } return t; } };
	performance.now = () => held ? t : t + ( real() - last ); Date.now = () => Math.round( day + performance.now() - start );
	window.requestAnimationFrame = ( run ) => { frames.set( id, run ); return id ++; }; window.cancelAnimationFrame = ( k ) => { frames.delete( k ); };
	const later = ( every ) => ( run, ms = 0, ...a ) => { const f = typeof run === 'function' ? () => run( ...a ) : () => ( 0, eval )( run ); timers.set( id, { at: performance.now() + Math.max( ms, 1 ), every: every ? Math.max( ms, 1 ) : null, run: f } ); return id ++; }, stop = ( k ) => { timers.delete( k ); };
	window.setTimeout = later( false ); window.setInterval = later( true ); window.clearTimeout = window.clearInterval = stop;
	const move = ( draw ) => { if ( held ) return; const now = real(); t += now - last; last = now; tick( draw ); }; ( function loop() { raf( loop ); move( true ); } )(); ( function pump() { timeout( pump, 8 ); move( false ); } )();
	try { if ( ! sessionStorage.getItem( '__test' ) ) { localStorage.clear(); sessionStorage.setItem( '__test', '1' ); } } catch { /* no storage on this page */ } //   no run depends on what an earlier one has saved

}

/** Runs in the page: small tools for looking at the canvas. */
function eyes() {

	const E = window.__eyes = {}, T = window.__test ?? {}; T.views ??= { player: null }; const canvas = () => T.canvas ?? [ ...document.querySelectorAll( 'canvas' ) ].sort( ( a, b ) => b.width * b.height - a.width * a.height )[ 0 ], b64 = async ( c, quality = .9 ) => { const B = new Uint8Array( await ( await c.convertToBlob( { type: 'image/jpeg', quality } ) ).arrayBuffer() ); let s = ''; for ( let i = 0; i < B.length; i += 0x6000 ) s += String.fromCharCode.apply( null, B.subarray( i, i + 0x6000 ) ); return btoa( s ); };
	/** Draws one picture and copies it before the browser throws it away. */
	E.take = ( ms = 0 ) => { T.fresh = true; __clock.step( ms ); const c = canvas(); if ( ! c ) return null; const s = Math.min( 1, 1280 / c.width ), k = new OffscreenCanvas( Math.max( 1, Math.round( c.width * s ) ), Math.max( 1, Math.round( c.height * s ) ) ), g = k.getContext( '2d', { willReadFrequently: true } ); g.drawImage( c, 0, 0, k.width, k.height ); return k; };
	const pixels = ( k ) => k.getContext( '2d' ).getImageData( 0, 0, k.width, k.height ).data;
	E.look = async ( view, thumb = 480 ) => {

		const T = window.__test ?? {}; T.view = T.views?.[ view ] ?? null; const k = E.take( 0 ); if ( ! k ) return { problem: 'no canvas' }; const W = k.width, H = k.height, D = pixels( k ), light = new Uint8Array( W * H ); let black = 0, white = 0, specks = 0, sum = 0, code = 0; const kinds = new Map();
		for ( let i = 0, j = 0; i < W * H; i ++, j += 4 ) { const m = light[ i ] = Math.max( D[ j ], D[ j + 1 ], D[ j + 2 ] ); sum += m; if ( m < 4 ) black ++; if ( Math.min( D[ j ], D[ j + 1 ], D[ j + 2 ] ) > 251 ) white ++; if ( i % 7 === 0 ) { const c = D[ j ] >> 3 << 10 | D[ j + 1 ] >> 3 << 5 | D[ j + 2 ] >> 3; kinds.set( c, ( kinds.get( c ) || 0 ) + 1 ); code = Math.imul( code ^ c, 0x01000193 ); } }
		for ( let y = 2; y < H - 2; y ++ ) for ( let x = 2; x < W - 2; x ++ ) { const i = y * W + x, v = light[ i ]; if ( v < 110 ) continue; let m = 0; for ( let q = - 2; q <= 2 && m < v - 70; q ++ ) m = Math.max( m, light[ i + q - 2 * W ], light[ i + q + 2 * W ], light[ i + q * W - 2 ], light[ i + q * W + 2 ] ); if ( v > m + 70 ) specks ++; } //      single pixels far brighter than their surroundings
		const r = { black: black / ( W * H ), white: white / ( W * H ), specks, mean: sum / ( W * H ), flat: Math.max( ...kinds.values() ) / Math.ceil( W * H / 7 ), code, calls: T.info?.calls, triangles: T.info?.triangles, state: T.state?.() };
		if ( T.info ) {

			// half a millimetre to the side changes nothing, except where two surfaces lie in the same place and fight
			T.nudge = 5e-4; const n = pixels( E.take( 0 ) ); T.nudge = 0; let fight = 0; const at = new Uint8Array( W * H ); for ( let i = 0, j = 0; i < W * H; i ++, j += 4 ) if ( Math.abs( D[ j ] - n[ j ] ) + Math.abs( D[ j + 1 ] - n[ j + 1 ] ) + Math.abs( D[ j + 2 ] - n[ j + 2 ] ) > 60 ) at[ i ] = 1; for ( let y = 1; y < H - 1; y ++ ) for ( let x = 1; x < W - 1; x ++ ) { const i = y * W + x; if ( at[ i ] && at[ i - 1 ] + at[ i + 1 ] + at[ i - W ] + at[ i + W ] + at[ i - W - 1 ] + at[ i - W + 1 ] + at[ i + W - 1 ] + at[ i + W + 1 ] > 2 ) fight ++; } r.fighting = fight / ( W * H );
			// everything behind the world pink: pink below the horizon is a hole or the end of the world
			const y0 = T.horizon(); if ( y0 !== null ) { T.pink = true; const p = pixels( E.take( 0 ) ); T.pink = false; let hole = 0, all = 0; for ( let y = Math.max( 0, Math.ceil( ( y0 + .03 ) * H ) ); y < H; y ++ ) for ( let x = 0; x < W; x ++ ) { const j = ( y * W + x ) * 4; all ++; if ( p[ j ] > 200 && p[ j + 1 ] < 60 && p[ j + 2 ] > 200 ) hole ++; } r.holes = all ? hole / all : 0; }

		}
		T.view = null; r.jpg = await b64( k ); ( E.thumbs ??= [] ).push( await createImageBitmap( k, { resizeWidth: thumb, resizeHeight: Math.round( thumb * H / W ), resizeQuality: 'medium' } ) ); return r;

	};
	/** All small pictures since the last call side by side. names: [ text, suspicious ] */
	E.sheets = async ( names, cols, per = cols * 6 ) => { const all = E.thumbs ?? [], result = []; E.thumbs = []; for ( let a = 0; a < all.length; a += per ) { const part = all.slice( a, a + per ), tw = part[ 0 ].width + 6, th = Math.max( ...part.map( ( b ) => b.height ) ) + 26, c = new OffscreenCanvas( Math.min( cols, part.length ) * tw, Math.ceil( part.length / cols ) * th ), g = c.getContext( '2d' ); g.fillStyle = '#15171b'; g.fillRect( 0, 0, c.width, c.height ); g.font = '14px sans-serif'; g.textBaseline = 'middle'; part.forEach( ( b, i ) => { const x = i % cols * tw, y = Math.floor( i / cols ) * th, [ text, wrong ] = names[ a + i ] ?? [ '' ]; if ( wrong ) { g.fillStyle = '#b3261e'; g.fillRect( x, y, tw - 2, th - 2 ); } g.drawImage( b, x + 2, y + 22 ); b.close?.(); g.fillStyle = wrong ? '#fff' : '#d9d5cc'; g.fillText( text, x + 6, y + 11, tw - 10 ); } ); result.push( await b64( c, .86 ) ); } return result; };

}

let B; const ignore = o.ignore ? new RegExp( o.ignore ) : null;
/** Opens the game, waits until it can be played, stops its clock. */
async function start( { hold = true, hooks = true } = {} ) {

	const p = await B.page(), log = []; p.on( 'console', ( m ) => { const t = m.text(); if ( m.type() === 'error' && ! /favicon/.test( t + m.location().url ) && ! ignore?.test( t ) ) log.push( t.slice( 0, 400 ) ); } ); p.on( 'pageerror', ( e ) => { if ( ! ignore?.test( e.message ) ) log.push( 'page error: ' + ( e.stack || e.message ).slice( 0, 400 ) ); } );
	await p.addInitScript( clock ); await p.goto( url, { waitUntil: 'load', timeout: 60000 } ); const limit = + ( o.wait || 60 ) * 1000;
	const found = await p.waitForFunction( 'window.__test && window.__test.ready', null, { timeout: hooks ? limit : 4000, polling: 100 } ).then( () => true, () => false );
	if ( ! found ) { if ( hooks ) throw new Error( `window.__test did not appear within ${ limit / 1000 } s. Install the hooks (assets/test-hooks.mjs) and open the page with ?test${ log.length ? '\nThe page says: ' + log[ 0 ] : '' }` ); console.log( '     the page has no test hooks: only errors, pictures and sizes are checked' ); }
	await p.evaluate( eyes ); if ( hold ) await p.evaluate( () => { __clock.hold(); __clock.step( 1000 / 60, 3 ); } ); return { p, log };

}
const KEYS = { wasd: 'left:KeyA,right:KeyD,up:KeyW,down:KeyS', arrows: 'left:ArrowLeft,right:ArrowRight,up:ArrowUp,down:ArrowDown' }, keys = Object.fromEntries( ( KEYS[ o.keys || 'arrows' ] ?? o.keys ).split( ',' ).map( ( x ) => x.split( ':' ) ) );
const numbers = ( s ) => Object.entries( s ?? {} ).filter( ( [ , v ] ) => typeof v === 'number' && ! Number.isFinite( v ) ).map( ( [ k ] ) => k );
async function sheets( p, names, name ) { const all = await p.evaluate( ( [ n, c ] ) => __eyes.sheets( n, c ), [ names, + ( o.cols || 4 ) ] ); return all.map( ( b, i ) => save( `${ name }${ all.length > 1 ? '-' + ( i + 1 ) : '' }.jpg`, b ) ); }

// ---------------------------------------------------------------- the jobs
const jobs = {

	async tour() {

		const { p, log } = await start(), all = await p.evaluate( () => ( { places: Object.keys( __test.places ), views: Object.keys( __test.views ), go: !! __test.go } ) ), places = o.places ? o.places.split( ',' ) : all.places.length ? all.places : [ 'start' ], views = ( o.views || 'player,down,behind' ).split( ',' ).filter( ( v ) => all.views.includes( v ) || ( o.views && ( () => { throw new Error( `no view "${ v }". There are ${ all.views.join( ', ' ) }` ); } )() ) );
		const limits = { calls: + ( o.calls || 200 ), triangles: + ( o.triangles || 750000 ) }, list = {}, names = [], seen = new Map(); let wrong = 0, first = null;
		for ( const place of places ) {

			if ( all.places.length && ! all.places.includes( place ) ) throw new Error( `no place "${ place }". There are ${ all.places.join( ', ' ) }` );
			await p.evaluate( async ( [ name, frames ] ) => { if ( __test.go && name in __test.places ) await __test.go( __test.places[ name ], name ); for ( let i = 0; i < frames; i ++ ) { __clock.step( 1000 / 60 ); if ( i % 10 === 9 ) await __clock.rest( 0 ); } }, [ place, + ( o.frames || 20 ) ] );
			for ( const view of views ) {

				const r = await p.evaluate( ( v ) => __eyes.look( v ), view ), name = `${ file( place ) }_${ view }`, why = []; if ( r.problem ) throw new Error( r.problem ); save( name + '.jpg', r.jpg ); delete r.jpg; first ??= r;
				if ( r.flat > .985 ) why.push( r.mean < 8 ? 'black' : 'one single color' ); else if ( r.black > .5 ) why.push( `${ Math.round( r.black * 100 ) } % black` ); if ( r.white > .4 ) why.push( `${ Math.round( r.white * 100 ) } % white` ); if ( r.specks > 60 ) why.push( `${ r.specks } bright specks` ); if ( r.fighting > 5e-4 ) why.push( `surfaces fighting on ${ ( r.fighting * 100 ).toFixed( 1 ) } % of the picture` ); if ( r.holes > .002 ) why.push( `sky below the horizon on ${ ( r.holes * 100 ).toFixed( 1 ) } %` ); if ( r.calls > limits.calls ) why.push( `${ r.calls } draw calls` ); if ( r.triangles > limits.triangles ) why.push( `${ r.triangles.toLocaleString( 'en' ) } triangles` ); const nan = numbers( r.state ); if ( nan.length ) why.push( `broken numbers: ${ nan.join( ', ' ) }` ); const twin = seen.get( r.code ); if ( twin && places.length > 1 && twin.view === view ) why.push( `same picture as ${ twin.place }` ); seen.set( r.code, { place, view } );
				list[ name ] = { ...r, why }; names.push( [ `${ place } · ${ view }${ why.length ? ': ' + why.join( ', ' ) : '' }`, why.length > 0 ] ); if ( why.length ) { wrong ++; console.log( `LOOK ${ name }: ${ why.join( ', ' ) }` ); }

			}

		}
		const files = await sheets( p, names, 'sheet' ), rows = Object.entries( list ), top = ( k ) => rows.filter( ( r ) => r[ 1 ][ k ] ).sort( ( a, b ) => b[ 1 ][ k ] - a[ 1 ][ k ] ).slice( 0, 3 ).map( ( [ n, r ] ) => `${ n } ${ r[ k ].toLocaleString( 'en' ) }` ).join( ', ' ); fs.writeFileSync( path.join( out, 'list.json' ), JSON.stringify( list, null, '\t' ) );
		if ( top( 'triangles' ) ) console.log( `     most triangles: ${ top( 'triangles' ) }\n     most draw calls: ${ top( 'calls' ) }` ); say( ! wrong, `${ rows.length } pictures`, `${ wrong } to look at. ${ files.join( ', ' ) }` ); say( ! log.length, 'no errors in the console', log.slice( 0, 3 ).join( '\n' ) );

	},

	async drive() {

		const { p, log } = await start(), can = await p.evaluate( () => ( { want: !! __test.want, state: __test.state?.() } ) ); if ( ! can.want ) throw new Error( 'the hooks have no want(): the robot does not know where to go' );
		const hz = + ( o.hz || 60 ), limit = + ( o.seconds || 300 ), every = + ( o.every || 5 ), held = new Set(), names = [];
		const set = async ( k, on ) => { if ( ! k || held.has( k ) === on ) return; if ( on ) { held.add( k ); await p.keyboard.down( k ); } else { held.delete( k ); await p.keyboard.up( k ); } };
		if ( o.input === 'pad' ) await p.evaluate( () => { const g = window.__pad = { id: 'test', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [ 0, 0, 0, 0 ], buttons: Array.from( { length: 17 }, () => ( { pressed: false, touched: false, value: 0 } ) ) }; navigator.getGamepads = () => [ g, null, null, null ]; const e = new Event( 'gamepadconnected' ); e.gamepad = g; dispatchEvent( e ); } );
		const frames = 3; let t = 0, next = 0, top = 0, best = - 1e9, since = 0, wasStuck = 0, jumps = 0, back = 0, q = can.state, last = null, broken = null; const track = [];
		while ( t < limit ) {

			const r = await p.evaluate( ( [ n, ms ] ) => { __clock.step( ms, n ); return { state: __test.state?.() ?? {}, want: __test.want() ?? {} }; }, [ frames, 1000 / hz ] ), W = r.want; q = r.state; t += frames / hz;
			if ( o.input === 'pad' ) await p.evaluate( ( W ) => { const g = window.__pad, b = ( i, v ) => { g.buttons[ i ] = { pressed: v > .3, touched: v > 0, value: v }; }; g.timestamp = performance.now(); g.axes[ 0 ] = Math.max( - 1, Math.min( 1, W.steer || 0 ) ); b( 7, W.throttle || 0 ); b( 6, W.brake || 0 ); }, W );
			else { const on = ( v, k ) => ( v || 0 ) > ( held.has( k ) ? .10 : .22 ); /* a finger that taps */ await set( keys.right, on( W.steer, keys.right ) ); await set( keys.left, on( - ( W.steer || 0 ), keys.left ) ); await set( keys.up, on( W.throttle, keys.up ) ); await set( keys.down, on( W.brake, keys.down ) ); }
			for ( const k of W.press ?? [] ) await p.keyboard.press( k );
			const nan = numbers( q ); if ( nan.length ) { broken = `${ nan.join( ', ' ) } after ${ t.toFixed( 1 ) } s`; break; }
			if ( last && Number.isFinite( q.x ) ) { const way = Math.hypot( q.x - last.x, ( q.y || 0 ) - ( last.y || 0 ), q.z - last.z ), fair = Math.max( Math.abs( q.speed || 0 ), Math.abs( last.speed || 0 ), 2 ) * frames / hz * 3 + 1; if ( way > fair ) { jumps ++; if ( jumps < 4 ) console.log( `     jumped ${ way.toFixed( 1 ) } m at ${ t.toFixed( 1 ) } s` ); } } last = q; top = Math.max( top, q.speed || 0 );
			if ( Number.isFinite( q.progress ) ) { if ( q.progress > best + 1 ) { best = q.progress; since = t; } else if ( q.progress < best - 5 ) back ++; track.push( [ + t.toFixed( 2 ), + q.progress.toFixed( 2 ) ] ); if ( t - since > + ( o.stuck || 6 ) ) { if ( ! wasStuck ++ ) { const r = await p.evaluate( () => __eyes.look( 'player' ) ); save( 'stuck.jpg', r.jpg ); names.push( [ `stuck at ${ q.progress.toFixed( 0 ) }`, true ] ); } console.log( `     stuck at ${ q.progress.toFixed( 1 ) } (x ${ q.x?.toFixed( 1 ) }, z ${ q.z?.toFixed( 1 ) }) after ${ t.toFixed( 1 ) } s` ); break; } }
			if ( t >= next ) { next += every; const r = await p.evaluate( () => __eyes.look( 'player' ) ); names.push( [ `${ t.toFixed( 0 ) } s${ Number.isFinite( q.progress ) ? ` · ${ q.progress.toFixed( 0 ) }` : '' }${ Number.isFinite( q.speed ) ? ` · ${ ( q.speed * 3.6 ).toFixed( 0 ) } km/h` : '' }`, r.flat > .985 ] ); }
			if ( q.finished || log.length > 20 ) break;

		}
		for ( const k of [ ...held ] ) await set( k, false ); const end = await p.evaluate( () => __eyes.look( 'player' ) ); save( 'end.jpg', end.jpg ); names.push( [ `end, ${ t.toFixed( 1 ) } s`, ! q.finished ] ); const files = await sheets( p, names, 'drive' ); fs.writeFileSync( path.join( out, 'drive.json' ), JSON.stringify( { seconds: t, top, end: q, track } ) );
		say( !! q.finished, 'reached the finish', `${ t.toFixed( 1 ) } s of game time, fastest ${ ( top * 3.6 ).toFixed( 0 ) } km/h. ${ files.join( ', ' ) }` ); say( ! wasStuck, 'never stuck' ); say( ! broken, 'all numbers sound', broken ?? '' ); say( ! jumps, 'no jumps', jumps ? `${ jumps }` : '' ); say( ! log.length, 'no errors in the console', log.slice( 0, 3 ).join( '\n' ) );

	},

	async chaos() {

		const only = o.only?.split( ',' ), { p, log } = await start( { hooks: false } ), has = await p.evaluate( () => ( { state: !! window.__test?.state, restart: !! window.__test?.restart } ) ), state = () => p.evaluate( () => window.__test?.state?.() ?? {} ), fine = async ( name, more = '', good = true ) => { const n = numbers( await state() ), drew = await p.evaluate( () => { const a = __clock.frames; __clock.step( 1000 / 60, 5 ); return { frames: __clock.frames - a, errors: __clock.errors.splice( 0 ) }; } ), e = [ ...log.splice( 0 ), ...drew.errors ]; return say( good && ! n.length && ! e.length && drew.frames > 0, name, [ more, n.length ? 'broken numbers: ' + n.join( ', ' ) : '', e.slice( 0, 2 ).join( '\n' ) ].filter( Boolean ).join( '. ' ) ); }, shot = async ( n ) => { const r = await p.evaluate( () => __eyes.look( 'player' ) ); if ( r.jpg ) save( n + '.jpg', r.jpg ); return r; };
		let seed = + ( o.seed || 1 ); const rnd = () => ( seed = Math.imul( seed ^ seed >>> 15, 0x2c1b3c6d ) + 0x9e3779b9 | 0, ( seed ^ seed >>> 13 ) >>> 0 ) / 4294967296, pick = ( a ) => a[ Math.floor( rnd() * a.length ) ], wants = ( n ) => ! only || only.includes( n );
		if ( wants( 'keys' ) ) { const all = [ 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'Escape', 'Tab', 'Backspace', 'ShiftLeft', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split( '' ).map( ( c ) => 'Key' + c ), 'Digit1', 'Digit2', 'Digit3', 'Home', 'End', 'F2' ], down = new Set(), n = Math.round( + ( o.seconds || 20 ) * 10 ), pressed = []; for ( let i = 0; i < n && ! log.length; i ++ ) { const k = pick( all ); pressed.push( k ); if ( down.has( k ) ) { down.delete( k ); await p.keyboard.up( k ); } else if ( rnd() < .4 ) { down.add( k ); await p.keyboard.down( k ); } else await p.keyboard.press( k ); if ( rnd() < .15 ) { await p.mouse.click( rnd() * w, rnd() * h, { button: rnd() < .8 ? 'left' : 'right' } ); } await p.evaluate( () => __clock.step( 1000 / 60, 6 ) ); } for ( const k of down ) await p.keyboard.up( k ); const more = log.length ? `last keys: ${ pressed.slice( - 6 ).join( ' ' ) }` : `${ n } keys`; await fine( 'random keys and clicks', more ); await shot( 'chaos-keys' ); }
		if ( wants( 'sizes' ) && ! o.on ) { for ( const [ a, b ] of [ [ 1920, 1080 ], [ 2560, 720 ], [ 900, 1000 ], [ 390, 760 ], [ 420, 240 ], [ w, h ] ] ) { await p.setViewportSize( { width: a, height: b } ); await p.evaluate( async () => { await __clock.rest( 150 ); __clock.step( 1000 / 60, 10 ); } ); const q = await p.evaluate( () => { const c = window.__test?.canvas ?? document.querySelector( 'canvas' ), r = c.getBoundingClientRect(); return { cw: Math.round( r.width ), ch: Math.round( r.height ), w: c.width, h: c.height, wide: Math.max( document.documentElement.scrollWidth - innerWidth, 0 ) }; } ), ok = Math.abs( q.w / q.h - q.cw / q.ch ) < .03 && q.cw <= a && q.cw >= a * .5 && ! q.wide; await fine( `window ${ a } x ${ b }`, ok ? '' : `canvas ${ q.w } x ${ q.h } shown at ${ q.cw } x ${ q.ch }${ q.wide ? ', page wider than the window' : '' }`, ok ); await shot( `size-${ a }x${ b }` ); } }
		if ( wants( 'away' ) ) { await p.evaluate( async () => { await window.__test?.restart?.(); } ); await p.keyboard.down( keys.up ); await p.evaluate( () => __clock.step( 1000 / 60, 180 ) ); const a = await state(); await p.evaluate( () => { __clock.step( 30000 ); __clock.step( 1000 / 60, 30 ); } ); const b = await state(), way = Math.hypot( ( b.x || 0 ) - ( a.x || 0 ), ( b.y || 0 ) - ( a.y || 0 ), ( b.z || 0 ) - ( a.z || 0 ) ), ok = ! ( way > 10 + 3 * Math.abs( a.speed || 0 ) ); await p.keyboard.up( keys.up ); await fine( 'thirty seconds without a picture', has.state ? `moved ${ way.toFixed( 0 ) } m at ${ ( a.speed || 0 ).toFixed( 0 ) } m/s${ ok ? '' : ': cap the time step, for example at 0.1 s' }` : '', ok ); }
		if ( wants( 'hidden' ) ) { await p.evaluate( () => { const set = ( v ) => { Object.defineProperty( document, 'hidden', { value: v === 'hidden', configurable: true } ); Object.defineProperty( document, 'visibilityState', { value: v, configurable: true } ); document.dispatchEvent( new Event( 'visibilitychange' ) ); }; set( 'hidden' ); dispatchEvent( new Event( 'blur' ) ); __clock.step( 5000 ); set( 'visible' ); dispatchEvent( new Event( 'focus' ) ); __clock.step( 1000 / 60, 10 ); } ); await fine( 'another tab and back' ); }
		if ( wants( 'restart' ) && has.restart ) { const cdp = await p.context().newCDPSession( p ), heap = async () => { await cdp.send( 'HeapProfiler.collectGarbage' ); return ( await cdp.send( 'Runtime.getHeapUsage' ) ).usedSize / 1e6; }, gpu = () => p.evaluate( () => { const m = window.__test.renderer?.info?.memory; return m ? m.geometries + m.textures : 0; } ), a = [], g = []; for ( let i = 0; i < 6; i ++ ) { await p.evaluate( async () => { await __test.restart(); __clock.step( 1000 / 60, 60 ); } ); a.push( await heap() ); g.push( await gpu() ); } const grows = a[ 5 ] - a[ 1 ] > 3 || g[ 5 ] > g[ 1 ]; await fine( 'six restarts', `memory ${ a.map( ( x ) => x.toFixed( 1 ) ).join( ', ' ) } MB, geometries and textures ${ g.join( ', ' ) }${ grows ? ': something of the last round is not disposed' : '' }`, ! grows ); }
		if ( wants( 'lost' ) ) { const r = await p.evaluate( async () => { const c = window.__test?.canvas ?? document.querySelector( 'canvas' ), g = c?.getContext( 'webgl2' ) ?? c?.getContext( 'webgl' ), x = g?.getExtension( 'WEBGL_lose_context' ); if ( ! x ) return null; x.loseContext(); await __clock.rest( 100 ); __clock.step( 1000 / 60, 5 ); x.restoreContext(); await __clock.rest( 300 ); __clock.step( 1000 / 60, 10 ); return ! g.isContextLost(); } ); if ( r === null ) console.log( '     no WebGL canvas, lost graphics not tested' ); else { for ( let i = log.length; i --; ) if ( /context lost/i.test( log[ i ] ) ) log.splice( i, 1 ); const s = await shot( 'after-lost-graphics' ); await fine( 'graphics lost and restored', r && s.flat < .985 ? '' : 'the picture stays empty', r && s.flat < .985 ); } }

	},

	async cost() {

		if ( o.size ) o.size = o.size.split( 'x' ).map( Number ); const { p, log } = await start(); if ( o.size ) await p.setViewportSize( { width: o.size[ 0 ], height: o.size[ 1 ] } );
		const r = await p.evaluate( async ( { place, n } ) => {

			const T = __test, now = __clock.real; if ( ! T.renderer ) return null; if ( place && T.go ) await T.go( T.places[ place ], place ); __clock.step( 1000 / 60, 10 ); const gl = T.renderer.getContext(), px = new Uint8Array( 4 ), done = () => gl.readPixels( 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px );
			const draw = T.renderer.render.bind( T.renderer ), S = T.scene, C = T.camera;
			const run = async () => { let best = 1e9; T.fresh = true; draw( S, C ); const { calls, triangles } = T.info; for ( let k = 0; k < 3; k ++ ) { for ( let i = 0; i < 4; i ++ ) draw( S, C ); done(); const t = now(); for ( let i = 0; i < n; i ++ ) { draw( S, C ); if ( i % 8 === 7 ) done(); } done(); best = Math.min( best, ( now() - t ) / n ); await __clock.rest( 60 ); } return [ best, calls, triangles ]; };
			const rows = [ [ 'everything', ...await run() ] ]; for ( const [ name, q ] of Object.entries( T.parts ) ) { const off = q.off ? () => q.off() : () => { q.visible = false; }, on = q.on ? () => q.on() : () => { q.visible = true; }; off(); rows.push( [ name, ...await run() ] ); on(); } rows.push( [ 'everything again', ...await run() ] ); const x = gl.getExtension( 'WEBGL_debug_renderer_info' ); return { rows, gpu: x ? gl.getParameter( x.UNMASKED_RENDERER_WEBGL ) : '' };

		}, { place: o.place, n: + ( o.n || 60 ) } );
		if ( ! r ) throw new Error( 'cost needs hooks with renderer, scene and camera, and the objects to test in parts' ); const { rows, gpu } = r, all = ( rows[ 0 ][ 1 ] + rows.at( - 1 )[ 1 ] ) / 2, unsure = Math.abs( rows[ 0 ][ 1 ] - rows.at( - 1 )[ 1 ] );
		console.log( `${ gpu }\n${ all.toFixed( 2 ) } ms per picture (± ${ unsure.toFixed( 2 ) })${ /swiftshader|llvmpipe/i.test( gpu ) ? '. No graphics card: these times say nothing about a headset, the counts do' : '' }\n${ 'without'.padEnd( 24 ) }     ms  saves ms     calls   triangles` ); for ( const [ name, t, c, k ] of rows ) console.log( `${ name.padEnd( 24 ) }${ t.toFixed( 2 ).padStart( 7 ) }${ ( all - t ).toFixed( 2 ).padStart( 10 ) }${ String( c ).padStart( 10 ) }${ k.toLocaleString( 'en' ).padStart( 12 ) }` ); say( ! log.length, 'no errors in the console', log.slice( 0, 3 ).join( '\n' ) );

	},

	async compare() {

		const [ a, b ] = words, names = fs.readdirSync( b ).filter( ( f ) => /\.jpg$/.test( f ) && ! /^(sheet|drive)/.test( f ) ), old = new Set( fs.readdirSync( a ) ), p = await B.page(); await p.goto( 'about:blank' ); await p.evaluate( eyes ); const rows = [], text = ( f ) => 'data:image/jpeg;base64,' + fs.readFileSync( f, 'base64' );
		for ( const f of names ) { if ( ! old.has( f ) ) { console.log( `     new: ${ f }` ); continue; } rows.push( [ f, ...await p.evaluate( async ( [ x, y ] ) => { const load = async ( u ) => createImageBitmap( await ( await fetch( u ) ).blob() ), A = await load( x ), B = await load( y ), W = A.width, H = A.height, get = ( i ) => { const c = new OffscreenCanvas( W, H ), g = c.getContext( '2d' ); g.filter = 'blur(1px)'; g.drawImage( i, 0, 0, W, H ); return g.getImageData( 0, 0, W, H ); }, p = get( A ), q = get( B ); let sum = 0, many = 0; const D = new ImageData( W, H ); for ( let i = 0; i < p.data.length; i += 4 ) { const d = Math.max( Math.abs( p.data[ i ] - q.data[ i ] ), Math.abs( p.data[ i + 1 ] - q.data[ i + 1 ] ), Math.abs( p.data[ i + 2 ] - q.data[ i + 2 ] ) ); sum += d; if ( d > 16 ) many ++; const g = ( q.data[ i ] + q.data[ i + 1 ] + q.data[ i + 2 ] ) / 9, k = Math.min( 1, d / 50 ); D.data[ i ] = g + ( 255 - g ) * k; D.data[ i + 1 ] = g + 60 * k; D.data[ i + 2 ] = g; D.data[ i + 3 ] = 255; } window.__last = [ A, B, await createImageBitmap( D ) ]; return [ many / ( W * H ), sum / ( W * H ) ]; }, [ text( path.join( a, f ) ), text( path.join( b, f ) ) ] ) ] );
			const r = rows.at( - 1 ); if ( r[ 1 ] > .002 ) { await p.evaluate( async () => { __eyes.thumbs = await Promise.all( __last.map( ( i ) => createImageBitmap( i, { resizeWidth: 640, resizeHeight: Math.round( 640 * i.height / i.width ), resizeQuality: 'medium' } ) ) ); } ); save( f.replace( '.jpg', '_diff.jpg' ), ( await p.evaluate( ( n ) => __eyes.sheets( n, 3 ), [ [ 'before' ], [ 'after' ], [ `changed: ${ ( r[ 1 ] * 100 ).toFixed( 1 ) } %` ] ] ) )[ 0 ] ); } }
		for ( const f of old ) if ( /\.jpg$/.test( f ) && ! /^(sheet|drive)/.test( f ) && ! names.includes( f ) ) console.log( `     gone: ${ f }` ); rows.sort( ( x, y ) => y[ 1 ] - x[ 1 ] ); const changed = rows.filter( ( r ) => r[ 1 ] > .002 ); for ( const [ f, m, s ] of changed ) console.log( `     ${ ( m * 100 ).toFixed( 1 ).padStart( 5 ) } % of the pixels, ${ s.toFixed( 1 ) } levels on average   ${ f }` ); console.log( `${ changed.length } of ${ rows.length } pictures changed${ changed.length ? `. Side by side in ${ out }` : '' }` );

	}

};
try { B = await open(); await jobs[ command ](); } catch ( e ) { console.log( `ERROR ${ e.message.split( '\n' ).slice( 0, 4 ).join( '\n' ) }` ); bad ++; } finally { await B?.close().catch( () => {} ); }
if ( command !== 'compare' ) console.log( bad ? `${ bad } failed` : 'all good' ); process.exit( bad ? 1 : 0 );
