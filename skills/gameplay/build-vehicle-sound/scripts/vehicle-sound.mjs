// The page side of the vehicle sound: starts the audio thread and feeds it once per picture.
//
//   const sound = await createVehicleSound( listener.context, { engine: 'turbo4', out: listener.getInput() } );
//   sound.player.set( { rpm, throttle, gear, cut, speed, slip, load } );        // every picture
//   const rival = sound.addRival( { engine: 'muscleV8' } );                     // another car, at a place in the world
//   rival.set( { rpm, throttle, speed }, position, ears );                      // every picture, world positions
//
// `ears` is where the listener is: camera.getWorldPosition( … ). With three.js, keep an AudioListener on the camera, so that panners know where it looks.

import { ENGINES } from './vehicle-synth.mjs';

const MODULE = new URL( './vehicle-synth.mjs', import.meta.url ), ready = new WeakMap();

function check( engine ) { if ( typeof engine === 'string' && ! ENGINES[ engine ] ) throw new Error( `createVehicleSound: no engine "${ engine }". There are ${ Object.keys( ENGINES ).join( ', ' ) }` ); return engine; }

/**
 * @param {AudioContext} context the game's own one: a page needs only one
 * @param {{ engine?: string | object, out?: AudioNode, volume?: number, url?: string | URL }} options url = where vehicle-synth.mjs lies, if the bundler has moved it
 */
export async function createVehicleSound( context, { engine = 'turbo4', out = context.destination, volume = 1, url = MODULE } = {} ) {

	check( engine ); if ( ! context.audioWorklet ) throw new Error( 'createVehicleSound: audio worklets need https or localhost' );
	if ( ! ready.has( context ) ) ready.set( context, context.audioWorklet.addModule( url ).catch( ( e ) => { ready.delete( context ); throw new Error( `createVehicleSound: ${ url } could not be loaded into the audio thread (${ e.message }). Copy vehicle-synth.mjs to the public folder and pass its address as url` ); } ) );
	await ready.get( context );

	const master = new GainNode( context, { gain: volume } ); master.connect( out ); const rivals = new Set();
	const start = ( options, channels ) => new AudioWorkletNode( context, 'vehicle-synth', { numberOfInputs: 0, outputChannelCount: [ channels ], processorOptions: options } );
	const voice = ( node, extra = {} ) => ( { node, set( values ) { node.port.postMessage( values ); }, jump( values ) { node.port.postMessage( { jump: values } ); }, backfire( strength = .6 ) { node.port.postMessage( { backfire: strength } ); }, ...extra } );
	const own = start( { engine, seed: 1 }, 2 ); own.connect( master ); const player = voice( own );

	return {

		context, master, player,
		/** Browsers keep sound off until the first press. Call this from one (a click, a key, a controller button that WebXR reports as `select`). */
		resume: () => context.resume(),
		set volume( v ) { master.gain.setTargetAtTime( v, context.currentTime, .03 ); }, get volume() { return master.gain.value; },

		/** Another vehicle. near = metres up to which it is at full strength. Every rival costs audio time: keep the closest three or four. */
		addRival( { engine: kind = 'turbo4', near = 5, volume: v = .8, hrtf = true } = {} ) {

			const node = start( { engine: check( kind ), seed: 7 + rivals.size * 13, far: true }, 1 ), panner = new PannerNode( context, { panningModel: hrtf ? 'HRTF' : 'equalpower', distanceModel: 'inverse', refDistance: near, rolloffFactor: 1.1, maxDistance: 400 } ), gain = new GainNode( context, { gain: v } ), air = new BiquadFilterNode( context, { type: 'lowpass', frequency: 18000, Q: .4 } ); let first = true;
			node.connect( air ).connect( panner ).connect( gain ).connect( master );
			const rival = voice( node, {

				panner,
				set( values, position, ears ) {

					const now = context.currentTime, distance = Math.hypot( position.x - ears.x, position.y - ears.y, position.z - ears.z );
					if ( first ) { panner.positionX.value = position.x; panner.positionY.value = position.y; panner.positionZ.value = position.z; node.port.postMessage( { jump: { ...values, distance } } ); first = false; return; }
					panner.positionX.setTargetAtTime( position.x, now, .02 ); panner.positionY.setTargetAtTime( position.y, now, .02 ); panner.positionZ.setTargetAtTime( position.z, now, .02 ); air.frequency.setTargetAtTime( 18000 / ( 1 + distance / 60 ), now, .05 ); node.port.postMessage( { ...values, distance } );

				},
				/** After a jump of the car or of the listener, else the pitch squeals once. */
				moved() { first = true; },
				remove() { node.port.postMessage( { end: true } ); node.disconnect(); panner.disconnect(); gain.disconnect(); rivals.delete( rival ); }

			} );
			rivals.add( rival ); return rival;

		},

		dispose() { for ( const r of [ ...rivals ] ) r.remove(); own.port.postMessage( { end: true } ); own.disconnect(); master.disconnect(); }

	};

}

/**
 * Turns what a car's physics knows into the values the sound wants.
 *   const { gear, rpm, cut } = box.update( car.speed, input.throttle, dt );
 *   sound.player.set( fromDrive( { gear, rpm, cut }, { speed: car.speed, lean: car.lean, throttle: input.throttle } ) );
 *
 * sideways = metres per second across the car's own direction, for physics that can slide. lean = -1..1, for arcade cars that only
 * know how near the limit they are ( `car.lean` of arcade-car-handling ). wall = 0..1 while touching one.
 */
export function fromDrive( { rpm, gear, cut }, { speed = 0, sideways = 0, lean = 0, throttle = 0, wall = 0, load = 1, wet = 0, loose = 0, rain = 0, tunnel = 0, inside = 1 } = {} ) {

	const slide = ( Math.abs( sideways ) - .8 ) / 7, limit = ( Math.abs( lean ) - .72 ) * 2; //     0.8 m/s sideways is a normal bend
	return { rpm, gear, cut, throttle, speed: Math.abs( speed ), slip: Math.min( 1, Math.max( 0, slide, limit ) ), load, wet, loose, rain, tunnel, inside, scrape: wall };

}
