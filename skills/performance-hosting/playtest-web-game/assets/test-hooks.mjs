// What a test robot may know about your game. Load it only in test runs:
//
//   if ( new URLSearchParams( location.search ).has( 'test' ) ) ( await import( './test-hooks.mjs' ) ).installTestHooks( { ... } );
//
// Everything is optional. Without `state` the robot can still press random keys and look for errors.

/**
 * @param {object} o
 * @param {import('three').WebGLRenderer} [o.renderer]  with scene and camera: other views, draw calls, cost of parts
 * @param {import('three').Scene} [o.scene]
 * @param {import('three').Camera} [o.camera]           the camera the game draws with
 * @param {() => object} [o.state]                      numbers and words about now. Known names: x y z heading speed progress finished phase
 * @param {Record<string, any>} [o.places]              names of places worth a picture
 * @param {( place: any, name: string ) => void} [o.go] puts the player there
 * @param {() => object} [o.want]                       what a good player would do now: { steer: - 1..1, throttle: 0..1, brake: 0..1, press: [ 'Space' ] }
 * @param {() => void} [o.restart]                      starts again from the beginning
 * @param {Record<string, any>} [o.parts]               objects ( or { off(), on() } ) whose cost is of interest
 * @param {number} [o.height]                           metres from state().y to the eyes, for the views around the player
 */
export function installTestHooks( { renderer, scene, camera, state = () => ( {} ), places = {}, go, want, restart, parts = {}, height = 1.4 } = {} ) {

	const test = window.__test = { renderer, scene, camera, state, places, go, want, restart, parts, canvas: renderer?.domElement, view: null, nudge: 0, pink: false, fresh: false, ready: true };
	if ( ! renderer || ! scene || ! camera ) return test;

	// Heading 0 looks along - Z and grows clockwise. up and back are metres from the player's eyes, turn (to the left) and tilt are degrees
	test.views = { player: null, left: { turn: 90 }, right: { turn: - 90 }, back: { turn: 180 }, down: { tilt: - 55 }, behind: { back: 7, up: 1.6, tilt: - 10 }, above: { back: 14, up: 28, tilt: - 60 } };
	const own = camera.clone( false ), draw = renderer.render, info = test.info = { calls: 0, triangles: 0, frame: - 1 }; let depth = 0;

	const place = () => {

		const v = test.view, s = state(), h = - ( s.heading || 0 );
		own.projectionMatrix.copy( camera.projectionMatrix ); own.projectionMatrixInverse.copy( camera.projectionMatrixInverse ); own.layers.mask = camera.layers.mask;
		if ( v && Number.isFinite( s.x ) && Number.isFinite( s.z ) ) { own.position.set( s.x + ( v.back || 0 ) * Math.sin( h ), ( s.y || 0 ) + height + ( v.up || 0 ), s.z + ( v.back || 0 ) * Math.cos( h ) ); own.rotation.set( ( v.tilt || 0 ) * Math.PI / 180, h + ( v.turn || 0 ) * Math.PI / 180, 0, 'YXZ' ); }
		else { camera.updateWorldMatrix( true, false ); own.position.setFromMatrixPosition( camera.matrixWorld ); own.quaternion.setFromRotationMatrix( camera.matrixWorld ); }
		own.translateX( test.nudge ); own.translateY( test.nudge ); own.updateMatrixWorld( true );

	};
	renderer.render = function ( s, c ) {

		const mine = c === camera && ( test.view || test.nudge ) && ! renderer.xr?.isPresenting, r = renderer.info.render; if ( mine ) place();
		if ( test.pink && s === scene && depth === 0 ) { const old = { copy( k ) { this.hex = k.getHex(); return this; } }, alpha = renderer.getClearAlpha(), { background, fog } = scene; renderer.getClearColor( old ); scene.background = scene.fog = null; renderer.setClearColor( 0xff00ff, 1 ); draw.call( renderer, s, mine ? own : c ); renderer.setClearColor( old.hex, alpha ); scene.background = background; scene.fog = fog; return; }
		depth ++; draw.call( renderer, s, mine ? own : c ); depth --;
		if ( depth === 0 ) { if ( test.fresh ) { info.calls = info.triangles = 0; test.fresh = false; } info.calls += r.calls; info.triangles += r.triangles; }

	};
	/** Height of the horizon in the picture, 0 = top, 1 = bottom, or null if the view is not level enough. */
	test.horizon = () => { const c = test.view || test.nudge ? own : camera, e = c.matrixWorld.elements, pitch = Math.asin( - e[ 9 ] ), half = Math.atan( 1 / c.projectionMatrix.elements[ 5 ] ), roll = Math.abs( e[ 1 ] ); return roll > .05 ? null : .5 + Math.tan( pitch ) / Math.tan( half ) / 2; };
	return test;

}
