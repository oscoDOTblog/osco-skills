// Turns speed and throttle into revs and gears, for cars whose physics has none (such as the one in arcade-car-handling).
//
//   const box = new Gearbox( { topSpeed: 80, gears: 6, idle: 900, redline: 8000 } );
//   const { rpm, gear, cut, shifted } = box.update( speed, throttle, dt );

const clamp = ( x, a, b ) => Math.min( b, Math.max( a, x ) );

export class Gearbox {

	/** spread = how much shorter each gear is than the next one. shiftTime = seconds without drive while the gear changes. manual = only shift( 1 ) and shift( - 1 ) change gears */
	constructor( { topSpeed = 80, gears = 6, idle = 900, redline = 8000, spread = 1.32, shiftTime = .09, manual = false } = {} ) {

		this.idle = idle; this.redline = redline; this.shiftTime = shiftTime; this.manual = manual;
		// speed at the redline in every gear. The top gear reaches it a little above top speed
		this.top = Array.from( { length: gears }, ( _, i ) => topSpeed * 1.04 / Math.pow( spread, gears - 1 - i ) );
		this.gear = 1; this.rpm = idle; this.wait = 0; this.hold = 0; this.from = idle;

	}

	/** Puts it into the right gear at once, for a start or a reset. */
	place( speed ) { this.gear = clamp( this.top.findIndex( ( t ) => speed < t * .82 ) + 1 || this.top.length, 1, this.top.length ); this.rpm = this.revs( speed ); this.wait = this.hold = 0; }
	revs( speed, gear = this.gear ) { return Math.max( this.idle, Math.abs( speed ) / this.top[ gear - 1 ] * this.redline ); }
	shift( by ) { const to = clamp( this.gear + by, 1, this.top.length ); if ( to === this.gear || this.wait > 0 ) return false; this.from = this.rpm; this.gear = to; this.wait = this.shiftTime * ( by > 0 ? 1 : 1.5 ); this.hold = .55; return true; }

	update( speed, throttle, dt ) {

		const before = this.gear; this.hold -= dt; this.wait = Math.max( 0, this.wait - dt );
		if ( ! this.manual && this.hold <= 0 ) {

			// with the foot down late changes, else early ones. The gap between up and down keeps it from hunting
			const share = this.revs( speed ) / this.redline, up = .62 + .34 * throttle, down = .30 + .28 * throttle;
			if ( share > up ) this.shift( 1 ); else if ( share < down && this.gear > 1 && this.revs( speed, this.gear - 1 ) < this.redline * ( up - .06 ) ) this.shift( - 1 );

		}
		const free = this.gear === 1 && speed < this.top[ 0 ] * .3 ? this.idle + throttle * ( this.redline * .45 - this.idle ) * ( 1 - speed / ( this.top[ 0 ] * .3 ) ) : 0; //   slipping clutch at the start
		const goal = Math.max( this.revs( speed ), free ), changing = this.wait > 0;
		this.rpm += ( goal - this.rpm ) * ( 1 - Math.exp( - dt / ( changing ? .045 : .030 ) ) );
		return { rpm: Math.min( this.rpm, this.redline * 1.02 ), gear: this.gear, cut: changing ? 1 : 0, shifted: this.gear - before };

	}

}
