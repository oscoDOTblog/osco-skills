// The physics of the demo, and the example of what a sim has to offer. No graphics, no clock, no random numbers.
// A closed track whose distance from the middle changes with the angle; the car slows down beside it.

export const setups = { ring: { laps: 1, wave: 9 }, 'ring-long': { laps: 3, wave: 14 } }; //    plain data by name of the table

const HALF = 6, radius = ( a, setup ) => 70 + setup.wave * Math.sin( 3 * a ) + 5 * Math.cos( 5 * a );
/** Middle of the road at an angle. Angle 0 is on the + X side and it goes on towards + Z. */
export const road = ( a, setup ) => ( { x: radius( a, setup ) * Math.cos( a ), z: radius( a, setup ) * Math.sin( a ), half: HALF } );

export const sim = {

	hz: 60, inputs: [ 'steer', 'throttle', 'brake' ], angles: [ 'heading' ],

	create( setup ) { const p = road( 0, setup ), q = road( .02, setup ); return { x: p.x, z: p.z, heading: Math.atan2( q.x - p.x, p.z - q.z ), speed: 0, slide: 0, angle: 0, turned: 0, laps: setup.laps }; },
	step( s, input, setup ) {

		const dt = 1 / 60, off = Math.abs( Math.hypot( s.x, s.z ) - radius( s.angle, setup ) ) > HALF, top = off ? 14 : 42;
		s.speed += ( input.throttle * 13 * ( 1 - s.speed / top ) - Math.max( 0, input.brake ) * 20 - .4 - ( off ? .8 * s.speed / 14 : 0 ) ) * dt; if ( s.speed < 0 ) s.speed = 0;
		const grip = 15 / Math.max( s.speed, 7 ); s.heading += input.steer * grip * Math.min( 1, s.speed / 5 ) * dt; s.slide += ( input.steer * s.speed * .055 - s.slide ) * ( 1 - Math.exp( - 5 * dt ) );
		const way = s.heading - s.slide * .12; s.x += Math.sin( way ) * s.speed * dt; s.z -= Math.cos( way ) * s.speed * dt;
		const a = Math.atan2( s.z, s.x ); let d = a - s.angle; if ( d > Math.PI ) d -= 2 * Math.PI; if ( d < - Math.PI ) d += 2 * Math.PI; s.turned += d; s.angle = a;

	},
	pose: ( s ) => ( { x: s.x, z: s.z, heading: s.heading, speed: s.speed, slide: s.slide } ),
	progress: ( s ) => s.turned * 70, finished: ( s ) => s.turned >= 2 * Math.PI * s.laps,
	save: ( s ) => [ s.x, s.z, s.heading, s.speed, s.slide, s.angle, s.turned, s.laps ], load( s, n ) { [ s.x, s.z, s.heading, s.speed, s.slide, s.angle, s.turned, s.laps ] = n; }

};
/** A driver for tests and for the demo. skill 0..1 */
export function robot( s, setup, skill = .8 ) { const a = s.angle + .10 + s.speed * .0075, p = road( a, setup ), want = Math.atan2( p.x - s.x, s.z - p.z ), e = Math.atan2( Math.sin( want - s.heading ), Math.cos( want - s.heading ) ), goal = 16 + 18 * skill; return { steer: Math.max( - 1, Math.min( 1, e * 2.6 ) ), throttle: s.speed < goal ? 1 : 0, brake: s.speed > goal + 4 ? 1 : 0 }; }
