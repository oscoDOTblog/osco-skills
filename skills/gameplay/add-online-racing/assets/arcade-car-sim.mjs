// A sim made from two other skills: the car of arcade-car-handling on a track of build-race-tracks. Put arcade-car.mjs and race-track.mjs beside it.
// Take it as the pattern for physics that already exist: wrap them, name everything that changes in FIELDS, and let check-sim.mjs look for what was forgotten.

import { ArcadeCar, keepOnRoad } from './arcade-car.mjs'; import { RaceTrack } from './race-track.mjs';

export const setups = { circuit: { laps: 2, start: 10, car: { topSpeed: 80 }, options: { closed: true, width: 10 }, layout: [
	{ straight: 230 }, { turn: 90, radius: 42 }, { straight: 91, grade: .05 }, { turn: 70, radius: 34 }, { turn: - 70, radius: 34, grade: .03 }, { straight: 60 }, { turn: 178, radius: 24, grade: - .03 }, { straight: 120, grade: - .05 }, { turn: - 88, radius: 40 }, { straight: 172 }, { turn: 90, radius: 60 }, { turn: 90, radius: 40 }, { straight: 60 } ] } };

const FIELDS = [ 'x', 'z', 'heading', 'speed', 'steer', 'turnRate', 'lean', 'boost' ], tracks = new WeakMap();
/** Built once, and inside create(), so that it gets the same numbers everywhere as well. */
export const trackOf = ( setup ) => { let t = tracks.get( setup ); if ( ! t ) tracks.set( setup, t = new RaceTrack( setup.layout, setup.options ) ); return t; };

export const sim = {

	hz: 60, inputs: [ 'steer', 'throttle', 'brake' ], angles: [ 'heading' ],
	create( setup ) { const track = trackOf( setup ), car = new ArcadeCar( setup.car ), p = track.at( setup.start ); car.place( p ); car.onWall = false; return { car, s: setup.start, way: 0, goal: setup.laps * track.length }; },
	step( q, input, setup ) {

		const track = trackOf( setup ), road = { heading: track.at( q.s ).heading, bend: track.sample( track.curvature, q.s ) }; q.car.update( input, 1 / 60, { road } ); const s = keepOnRoad( q.car, track, 1 / 60, { near: q.s } ).s;
		let d = s - q.s; if ( d > track.length / 2 ) d -= track.length; if ( d < - track.length / 2 ) d += track.length; q.way += d; q.s = s;

	},
	pose: ( { car } ) => ( { x: car.x, z: car.z, heading: car.heading, speed: car.speed, lean: car.lean, steer: car.steer } ),
	progress: ( q ) => q.way, finished: ( q ) => q.way >= q.goal,
	save: ( q ) => [ ...FIELDS.map( ( k ) => q.car[ k ] ), q.car.onWall ? 1 : 0, q.s, q.way ], load( q, n ) { FIELDS.forEach( ( k, i ) => { q.car[ k ] = n[ i ]; } ); [ , q.s, q.way ] = n.slice( FIELDS.length ); q.car.onWall = n[ FIELDS.length ] > 0; }

};
/** Drives the middle of the road. */
export function robot( q, setup, skill = .8 ) { const track = trackOf( setup ), { car } = q, a = track.at( q.s + 8 + car.speed * .35 ), e = Math.atan2( a.x - car.x, car.z - a.z ) - car.heading, goal = 18 + 14 * skill; return { steer: Math.max( - 1, Math.min( 1, Math.atan2( Math.sin( e ), Math.cos( e ) ) * 3 ) ), throttle: car.speed < goal ? 1 : 0, brake: car.speed > goal + 3 ? 1 : 0 }; }
