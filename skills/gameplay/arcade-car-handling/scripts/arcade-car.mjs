// Forgiving arcade car. It cannot spin out: full steering always means "the
// tightest turn this car can hold at this speed", and mistakes cost speed
// instead of control. No dependencies and no renderer calls.
//
// Conventions: metres, seconds, radians. Heading 0 faces -Z and grows
// clockwise. Steering is -1 (left) to 1 (right).
//
//   const car = new ArcadeCar( { topSpeed: 80 } );
//   car.update( { steer, throttle, brake }, dt, { road, draft } );
//   const hit = keepOnRoad( car, track, dt );   // walls, optional

const clamp = ( v, lo, hi ) => Math.min( hi, Math.max( lo, v ) );
const wrapPi = ( a ) => Math.atan2( Math.sin( a ), Math.cos( a ) );
const ease = ( from, to, rate, dt ) => from + ( to - from ) * ( 1 - Math.exp( - rate * dt ) );

export const HANDLING = {
	topSpeed: 80, //       m/s (80 = 288 km/h)
	accel: 11, //          m/s² pulling away; fades to nothing at top speed
	braking: 17, //        m/s²
	coasting: 1.6, //      m/s² lost with no throttle
	grip: 1.7, //          sideways pull in g. Real tyres manage about 1
	tightest: 14, //       metres, turning circle at walking pace
	scrub: 0.32, //        share of the sideways pull that slows the car when turning
	steerSpeed: 5.5, //    how fast steering builds up. Lower feels heavier
	centreSpeed: 8, //     how fast it straightens when released
	assist: 0.35, //       0..1, how much the car helps itself follow the road
	draftBoost: 0.1 //     extra top speed in another car's slipstream
};

/** Trade straight-line speed against cornering. balance: -1 = all handling, 1 = all power. */
export function tune( balance, base = HANDLING ) {

	const b = clamp( balance, - 1, 1 );
	return { ...base, topSpeed: base.topSpeed * ( 1 + 0.07 * b ), accel: base.accel * ( 1 + 0.12 * b ), grip: base.grip * ( 1 - 0.14 * b ), scrub: base.scrub * ( 1 + 0.2 * b ) };

}

export class ArcadeCar {

	constructor( options = {} ) {

		this.options = { ...HANDLING, ...options };
		this.place( { x: 0, z: 0, heading: 0 } );

	}

	/** Put the car somewhere, standing still unless a speed is given. */
	place( { x, z, heading }, speed = 0 ) {

		this.x = x;
		this.z = z;
		this.heading = heading;
		this.speed = speed;
		this.steer = 0; //    smoothed steering actually in use
		this.turnRate = 0; // radians per second
		this.lean = 0; //     -1..1, for tilting the body and for sound
		this.boost = 0; //    0..1, slipstream in use

	}

	/** Tightest curve (1 / radius) available at a speed. */
	maxBend( speed = this.speed ) {

		const { grip, tightest } = this.options;
		return Math.min( 1 / tightest, grip * 9.81 / Math.max( 1, speed * speed ) );

	}

	/** Steering needed to follow a curve. Use this to drive computer cars. */
	steerFor( bend, speed = this.speed ) {

		return clamp( bend / this.maxBend( speed ), - 1, 1 );

	}

	/**
	 * @param {{steer: number, throttle: number, brake: number}} input
	 * @param {number} dt seconds
	 * @param {object} [o]
	 * @param {{heading: number, bend: number}} [o.road] road direction and curve here. Turns on the assist
	 * @param {number} [o.draft=0] 0..1, from slipstream()
	 */
	update( input, dt, { road = null, draft = 0 } = {} ) {

		const o = this.options;
		const want = clamp( input.steer || 0, - 1, 1 );
		const throttle = clamp( input.throttle || 0, 0, 1 ), brake = clamp( input.brake || 0, 0, 1 );
		const releasing = Math.abs( want ) < Math.abs( this.steer ) || want * this.steer < 0;
		this.steer = ease( this.steer, want, releasing ? o.centreSpeed : o.steerSpeed, dt );

		const limit = this.maxBend();
		let bend = this.steer * limit;
		if ( road && o.assist > 0 ) {

			// take part of the curve, and settle parallel to the road when hands are off
			const off = wrapPi( this.heading - road.heading );
			const free = 1 - Math.min( 1, Math.abs( this.steer ) * 2 );
			bend += o.assist * ( road.bend - clamp( off, - 0.3, 0.3 ) * free * 1.5 / Math.max( 12, this.speed ) );
			bend = clamp( bend, - limit, limit );

		}

		const sideways = this.speed * this.speed * Math.abs( bend ); // m/s²
		this.boost = ease( this.boost, clamp( draft, 0, 1 ), draft > this.boost ? 1.5 : 0.7, dt );
		const top = o.topSpeed * ( 1 + o.draftBoost * this.boost );
		const pull = this.speed < top ? o.accel * ( 1 - ( this.speed / top ) ** 2 ) * throttle : - 2;
		const steering = Math.min( 1, Math.abs( this.steer ) );
		const loss = brake * o.braking + ( 1 - throttle ) * o.coasting + sideways * o.scrub * steering;
		this.speed = Math.max( 0, this.speed + ( pull - loss ) * dt );

		this.turnRate = this.speed * bend;
		const mid = this.heading + this.turnRate * dt / 2;
		this.x += Math.sin( mid ) * this.speed * dt;
		this.z -= Math.cos( mid ) * this.speed * dt;
		this.heading = wrapPi( this.heading + this.turnRate * dt );
		this.lean = ease( this.lean, clamp( this.speed * this.turnRate / ( o.grip * 9.81 ), - 1, 1 ), 6, dt );
		return this;

	}

}

/**
 * Walls along both edges of a track from build-race-tracks. The car slides
 * along instead of bouncing or stopping. Its view is turned back quickly but
 * never in one jump, which matters in VR.
 * Returns { s, side, touching, impact }. impact is 0..1 on the frame of a hit.
 */
export function keepOnRoad( car, track, dt, { near = null, carWidth = 1.9, edge = track.width / 2, minSpeed = 18 } = {} ) {

	const here = track.locate( car.x, car.z, near );
	const limit = edge - carWidth / 2;
	let impact = 0;
	const touching = Math.abs( here.side ) >= limit;
	if ( touching ) {

		const wall = Math.sign( here.side );
		const p = track.at( here.s, wall * limit );
		car.x = p.x;
		car.z = p.z;
		here.side = wall * limit;
		const into = wrapPi( car.heading - p.heading ) * wall; // above 0 = pointing at the wall
		if ( into > 0 ) {

			if ( ! car.onWall ) {

				impact = clamp( Math.sin( Math.min( into, Math.PI / 2 ) ) * car.speed / 14, 0.05, 1 );
				if ( car.speed > minSpeed ) car.speed = Math.max( minSpeed, car.speed * ( 1 - 0.3 * impact ) );

			}

			car.heading = wrapPi( car.heading - wall * Math.min( into + 0.02, 1.4 * dt ) );
			car.steer = ease( car.steer, 0, 6, dt );

		}

		if ( car.speed > minSpeed ) car.speed = Math.max( minSpeed, car.speed - 7 * dt ); // scraping

	}

	car.onWall = touching;
	return { ...here, touching, impact };

}

/**
 * How much slipstream a car gets, 0..1. Each entry in others is
 * { ahead, side }: metres in front, and metres sideways from this car.
 */
export function slipstream( others, { reach = 45, width = 1.7 } = {} ) {

	let best = 0;
	for ( const { ahead, side } of others ) {

		if ( ahead < 4 || ahead > reach || Math.abs( side ) > width ) continue;
		best = Math.max( best, ( 1 - ( ahead - 4 ) / reach ) * ( 1 - ( Math.abs( side ) / width ) ** 2 ) );

	}

	return Math.min( 1, best * 1.5 );

}

/**
 * Contact between this car and one other. ahead and side are the other car's
 * position relative to this one. Pushes sideways and trades a little speed, so
 * a touch never throws anyone off the road.
 * Returns 0 for no contact, otherwise a strength up to 1.
 */
export function bump( car, { ahead, side, speed }, { length = 4.4, width = 1.9 } = {} ) {

	if ( Math.abs( ahead ) >= length || Math.abs( side ) >= width ) return 0;
	const closing = car.speed - speed;
	const fromBehind = ahead > 0 && Math.abs( side ) < width * 0.75;
	const away = side === 0 ? 1 : - Math.sign( side );
	const push = ( width - Math.abs( side ) ) * ( fromBehind ? 0.12 : 0.35 );
	car.x += Math.cos( car.heading ) * away * push;
	car.z += Math.sin( car.heading ) * away * push;
	if ( fromBehind && closing > 0 ) {

		// drop to a little under the other car's speed and step back out of it
		car.speed = Math.max( 0, speed - 1 );
		const back = Math.min( length - ahead, 1.2 );
		car.x -= Math.sin( car.heading ) * back;
		car.z += Math.cos( car.heading ) * back;
		return clamp( closing / 30, 0.15, 1 );

	}

	return 0.1;

}
