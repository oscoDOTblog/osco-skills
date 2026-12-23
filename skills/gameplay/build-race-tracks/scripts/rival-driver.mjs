// Computer driver for a RaceTrack. It returns the same controls a player has,
// so rivals use the player's physics instead of sliding along a rail.
//
//   const rival = new RivalDriver( track, { skill: 0.8, wheelbase: 2.5, maxSteer: 0.6 } );
//   const { steer, throttle, brake } = rival.update( car, dt, { playerS, others } );
//
// car: { x, z, heading, speed } in the RaceTrack conventions (metres, m/s,
// heading 0 = -Z, clockwise positive). steer is -1 (left) to 1 (right).
// The driver avoids other cars but can still be hit, so the game needs its own
// collisions.

const clamp = ( v, lo, hi ) => Math.min( hi, Math.max( lo, v ) );

export class RivalDriver {

	/**
	 * @param {object} [o]
	 * @param {number} [o.skill=0.8]     0..1, how close to the ideal speed it drives
	 * @param {number} [o.catchUp=0.08]  most it speeds up or slows down to stay near the player. 0 = off
	 * @param {number} [o.carWidth=1.8]
	 * @param {number} [o.wheelbase=2.5] with maxSteer (radians), turns a curve into steering
	 * @param {(bend: number, speed: number) => number} [o.steerFor] use this instead for a
	 *   car whose steering changes with speed, such as ArcadeCar from arcade-car-handling
	 */
	constructor( track, o = {} ) {

		this.track = track;
		this.options = { skill: 0.8, catchUp: 0.08, wheelbase: 2.5, maxSteer: 0.6, carWidth: 1.8, steerFor: null, ...o };
		this.reset();

	}

	reset() {

		this.s = null;
		this.side = 0;
		this.dodge = 0;
		this.lane = null;
		this.stuckFor = 0;

	}

	/** True after three seconds without moving. Put the car back at track.at( rival.s ). */
	get stuck() {

		return this.stuckFor > 3;

	}

	update( car, dt, { playerS = null, others = [] } = {} ) {

		const t = this.track, o = this.options;
		const here = t.locate( car.x, car.z, this.s );
		this.s = here.s;
		this.side = here.side;
		this.stuckFor = car.speed < 1 ? this.stuckFor + dt : 0;

		// aim at a point down the racing line, farther away at speed
		const look = clamp( 5 + car.speed * 0.4, 7, 28 );
		const edge = Math.max( 0, t.width / 2 - o.carWidth / 2 - 0.3 );
		const line = t.sample( t.line, here.s + look );

		// others: [ { s, side, speed } ]. Try the racing line and both sides of every
		// car ahead, and take the clearest that isn't far away.
		const space = o.carWidth + 0.8;
		const seen = [];
		let ceiling = Infinity;
		for ( const c of others ) {

			const ahead = this._gap( c.s, here.s ), closing = car.speed - ( c.speed ?? car.speed );
			if ( ahead < - 6 || ahead > 14 + car.speed * 0.6 + Math.max( 0, closing ) * 2.5 ) continue;
			seen.push( { ahead, side: c.side, closing } );
			// slow down behind a car until there is room beside it
			if ( ahead > 0 && c.speed != null && Math.abs( here.side - c.side ) < o.carWidth + 0.2 ) {

				const room = Math.max( 0, ahead - 7 );
				ceiling = Math.min( ceiling, c.speed + Math.max( Math.sqrt( 2 * 5 * room ), room * 0.7 ) - ( ahead < 7 ? 3 : 0 ) );

			}

		}

		let choice = line, lowest = Infinity;
		if ( seen.length ) for ( const lane of [ line, here.side, ...seen.flatMap( ( c ) => [ c.side - space, c.side + space ] ) ] ) {

			if ( Math.abs( lane ) > edge ) continue;
			let cost = Math.abs( lane - here.side ) * 0.25 + Math.abs( lane - line ) * 0.12 + ( this.lane != null ? Math.abs( lane - this.lane ) * 0.2 : 0 );
			for ( const c of seen ) {

				if ( Math.abs( lane - c.side ) < space - 0.05 ) cost += c.ahead < 6 ? 12 : 9 / ( 0.4 + c.ahead / Math.max( 8, c.closing * 2 ) );
				// moving there would cut across a car alongside
				if ( Math.abs( c.ahead ) < 6 && ( c.side - here.side ) * ( c.side - lane ) < 0 ) cost += 20;

			}

			if ( cost < lowest ) { lowest = cost; choice = lane; }

		}

		this.lane = seen.length ? choice : null;
		this.dodge += ( choice - line - this.dodge ) * ( 1 - Math.exp( - dt * 2.5 ) );
		const aim = t.at( here.s + look, clamp( line + this.dodge, - edge, edge ) );
		const dx = aim.x - car.x, dz = aim.z - car.z;
		const forward = dx * Math.sin( car.heading ) - dz * Math.cos( car.heading );
		const right = dx * Math.cos( car.heading ) + dz * Math.sin( car.heading );
		const bend = 2 * right / Math.max( 1, dx * dx + dz * dz );
		const steer = forward < 0 ? Math.sign( right || 1 )
			: clamp( o.steerFor ? o.steerFor( bend, car.speed ) : Math.atan( bend * o.wheelbase ) / o.maxSteer, - 1, 1 );

		// speed for the next moment of road
		let target = Infinity;
		for ( let a = 0; a <= car.speed * 0.5; a += 3 ) target = Math.min( target, t.sample( t.speed, here.s + a ) );
		target *= 0.78 + 0.2 * clamp( o.skill, 0, 1 );
		target *= 1 - 0.15 * Math.min( 1, Math.abs( this.dodge ) / 3 ); // off the ideal line, corners are tighter
		if ( playerS != null ) target *= 1 + clamp( this._gap( playerS, here.s ) / 400, - o.catchUp, o.catchUp );

		target = Math.min( target, ceiling );
		if ( ! t.closed ) target = Math.min( target, Math.sqrt( 10 * Math.max( 0, t.length - 6 - here.s ) ) ); // stop before the road ends

		const over = car.speed - target;
		return {
			steer,
			throttle: over < 0 ? clamp( 0.3 - over * 0.35, 0, 1 ) : 0,
			brake: over > 0.5 ? clamp( over * 0.18, 0, 1 ) : 0
		};

	}

	_gap( a, b ) {

		const d = a - b, l = this.track.length;
		return this.track.closed ? d - Math.round( d / l ) * l : d;

	}

}
