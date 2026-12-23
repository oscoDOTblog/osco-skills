// Tilt-to-steer for phones and tablets. No dependencies.
//
//   const tilt = new TiltSteering( { onFallback: ( reason ) => showDragPad( reason ) } );
//   startButton.addEventListener( 'click', () => tilt.start() ); // must be a tap on iOS
//   // each frame:
//   car.steer = tilt.update( dt ); // -1 = full left, +1 = full right

const DEG = Math.PI / 180;
const clamp = ( v, lo, hi ) => Math.min( hi, Math.max( lo, v ) );
const wrap180 = ( d ) => ( ( d + 180 ) % 360 + 360 ) % 360 - 180;

/**
 * How far the phone is turned like a steering wheel, in degrees. Clockwise is
 * positive, 0 is level. Uses the direction of gravity within the screen plane,
 * so leaning the phone back does not change the answer, and it works in either
 * landscape direction and in portrait. Returns null when the phone is lying so
 * flat that "level" has no meaning.
 */
export function screenRoll( beta, gamma, screenAngle = 0, minUpright = 0.2 ) {

	const b = beta * DEG, g = gamma * DEG, o = screenAngle * DEG;
	// "up" in device axes, from the spec's Z-X'-Y'' rotation order
	const ux = - Math.cos( b ) * Math.sin( g );
	const uy = Math.sin( b );
	// the same vector in the axes of the screen as it is displayed
	const sx = ux * Math.cos( o ) - uy * Math.sin( o );
	const sy = ux * Math.sin( o ) + uy * Math.cos( o );
	if ( Math.hypot( sx, sy ) < minUpright ) return null;
	return Math.atan2( - sx, sy ) / DEG;

}

/** Degrees away from centre -> -1..1, with a dead zone and a soft curve. */
export function shapeSteer( degrees, { deadZone = 2, fullLock = 30, curve = 1.3 } = {} ) {

	const past = Math.max( 0, Math.abs( degrees ) - deadZone );
	const t = clamp( past / Math.max( 1e-3, fullLock - deadZone ), 0, 1 );
	return t === 0 ? 0 : Math.sign( degrees ) * Math.pow( t, curve );

}

export class TiltSteering {

	/**
	 * @param {object} o
	 * @param {number} [o.deadZone=2]    degrees ignored around centre
	 * @param {number} [o.fullLock=30]   degrees for full steering
	 * @param {number} [o.curve=1.3]     1 = linear, higher = calmer near centre
	 * @param {number} [o.smoothing=0.06] seconds to cover about 63% of a change
	 * @param {number} [o.maxCentre=20]  furthest from level that recenter() accepts
	 * @param {(reason: 'denied'|'unsupported'|'no-data'|'error') => void} [o.onFallback]
	 *   Called when tilt cannot be used. Show another way to steer here.
	 */
	constructor( o = {} ) {

		this.options = { deadZone: 2, fullLock: 30, curve: 1.3, smoothing: 0.06, maxCentre: 20, noDataMs: 1500, ...o };
		this.value = 0;
		this.status = 'idle'; // idle | starting | active | failed
		this.centre = 0;
		this.roll = null;
		this._attempt = 0;
		this._centreNext = true;
		this._onOrient = ( e ) => this._read( e );
		this._onTurn = () => {

			this.centre = 0; // the screen flipped: level is the only safe centre

		};

	}

	/** Call directly from a tap. iOS refuses the permission prompt otherwise. */
	async start() {

		if ( this.status === 'active' || this.status === 'starting' ) return this.status;
		const attempt = ++ this._attempt;
		this.status = 'starting';
		const Ev = globalThis.DeviceOrientationEvent;
		if ( ! Ev ) return this._fail( 'unsupported' );
		if ( typeof Ev.requestPermission === 'function' ) {

			let answer;
			try {

				answer = await Ev.requestPermission();

			} catch {

				return attempt === this._attempt ? this._fail( 'error' ) : this.status; // not from a tap, or not https

			}

			if ( attempt !== this._attempt ) return this.status; // stopped while the prompt was open
			if ( answer !== 'granted' ) return this._fail( 'denied' );

		}

		this._centreNext = true;
		addEventListener( 'deviceorientation', this._onOrient );
		globalThis.screen?.orientation?.addEventListener?.( 'change', this._onTurn );
		addEventListener( 'orientationchange', this._onTurn );
		// Desktop browsers have the event but never send a real reading.
		return new Promise( ( resolve ) => {

			this._resolve = resolve;
			this._timer = setTimeout( () => resolve( this._fail( 'no-data' ) ), this.options.noDataMs );

		} );

	}

	stop() {

		this._attempt ++;
		this._cleanup();
		this.status = 'idle';
		this.value = 0;
		this._settle();

	}

	/** Use the way the phone is held right now as straight ahead. */
	recenter() {

		if ( this.roll == null ) this._centreNext = true;
		else this.centre = clamp( this.roll, - this.options.maxCentre, this.options.maxCentre );

	}

	/** Call once per frame. dt is in seconds. */
	update( dt ) {

		const o = this.options;
		let target = 0;
		if ( this.status === 'active' ) {

			const d = this.roll == null ? null : wrap180( this.roll - this.centre );
			// flat or flipped over: hold the last steering instead of jumping
			target = d == null || Math.abs( d ) > 75 ? this.value : shapeSteer( d, o );

		}

		this.value += ( target - this.value ) * ( 1 - Math.exp( - dt / Math.max( 1e-3, o.smoothing ) ) );
		return this.value;

	}

	_read( e ) {

		if ( e.beta == null || e.gamma == null ) return;
		const angle = globalThis.screen?.orientation?.angle ?? globalThis.orientation ?? 0;
		this.roll = screenRoll( e.beta, e.gamma, angle );
		if ( this._centreNext && this.roll != null ) {

			this._centreNext = false;
			this.recenter();

		}

		if ( this.status === 'starting' ) {

			clearTimeout( this._timer );
			this.status = 'active';
			this._settle();

		}

	}

	_fail( reason ) {

		this._cleanup();
		this.status = 'failed';
		this.value = 0;
		this.options.onFallback?.( reason );
		return this.status;

	}

	_settle() {

		this._resolve?.( this.status );
		this._resolve = null;

	}

	_cleanup() {

		clearTimeout( this._timer );
		globalThis.removeEventListener?.( 'deviceorientation', this._onOrient );
		globalThis.removeEventListener?.( 'orientationchange', this._onTurn );
		globalThis.screen?.orientation?.removeEventListener?.( 'change', this._onTurn );
		this.roll = null;

	}

}
