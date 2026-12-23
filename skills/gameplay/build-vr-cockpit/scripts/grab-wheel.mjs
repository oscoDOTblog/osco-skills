// Steering wheel state for one or two grabbing hands. No dependencies.
//
// Feed each hand's position in the wheel's own, non-spinning space: origin at
// the hub, +x to the driver's right, +y toward the top of the rim, +z toward
// the driver. Angles are radians, clockwise (right turn) positive.
//
//   const wheel = new GrabWheel( { radius: 0.18 } );
//   if ( gripPressed && wheel.canGrab( p ) ) wheel.grab( 'left', p );
//   wheel.move( 'left', p );            // every frame while held
//   wheel.update( dt, { selfAlign } );  // once per frame, after the moves
//   car.steer = wheel.steer;            // -1..1

const clamp = ( v, lo, hi ) => Math.min( hi, Math.max( lo, v ) );
const wrapPi = ( a ) => Math.atan2( Math.sin( a ), Math.cos( a ) );
const around = ( p ) => Math.atan2( p.x, p.y ); // clockwise from the top of the rim

export class GrabWheel {

	constructor( { radius = 0.18, range = Math.PI * 1.5, reach = 0.1, depth = 0.13, maxSpeed = 18, returnRate = 4 } = {} ) {

		Object.assign( this, { radius, range, reach, depth, maxSpeed, returnRate } );
		this.angle = 0;
		this.hands = new Map();

	}

	get held() {

		return this.hands.size > 0;

	}

	get steer() {

		return clamp( this.angle / this.range, - 1, 1 );

	}

	canGrab( p ) {

		return Math.abs( Math.hypot( p.x, p.y ) - this.radius ) < this.reach && Math.abs( p.z ) < this.depth;

	}

	grab( hand, p ) {

		this.hands.set( hand, { at: around( p ), turned: 0 } );

	}

	release( hand ) {

		this.hands.delete( hand );

	}

	/** Adds up the turn since the last frame, so hand-over-hand steering works. */
	move( hand, p ) {

		const h = this.hands.get( hand );
		if ( ! h ) return;
		if ( Math.hypot( p.x, p.y ) < this.radius * 0.25 ) return; // too near the hub to have a direction
		const at = around( p );
		h.turned += wrapPi( at - h.at );
		h.at = at;

	}

	/**
	 * @param {number} dt seconds
	 * @param {object} [o]
	 * @param {number} [o.selfAlign=0] -1..1 position the free wheel settles to
	 */
	update( dt, { selfAlign = 0 } = {} ) {

		if ( this.held ) {

			let sum = 0;
			for ( const h of this.hands.values() ) {

				sum += h.turned;
				h.turned = 0;

			}

			// both hands on the rim move it together, so they share one turn
			const step = this.maxSpeed * dt;
			this.angle += clamp( sum / this.hands.size, - step, step );

		} else {

			const target = clamp( selfAlign, - 1, 1 ) * this.range;
			this.angle += ( target - this.angle ) * ( 1 - Math.exp( - dt * this.returnRate ) );

		}

		this.angle = clamp( this.angle, - this.range, this.range );
		return this.steer;

	}

}
