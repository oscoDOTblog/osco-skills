// Steps quality down when a headset or phone misses its frame rate, and back
// up when there is room. No dependencies and no renderer calls: you apply the
// level in onChange.
//
//   const governor = new FrameGovernor( {
//     levels: 4, targetHz: 72, start: 1,
//     onChange: ( level ) => applyQuality( LEVELS[ level ] ) // 0 = best looking
//   } );
//   governor.update( dt ); // once per rendered frame, dt in seconds

export class FrameGovernor {

	constructor( {
		levels, targetHz = 72, start = 0, onChange = () => {},
		windowSeconds = 1.5, dropBelow = 0.85, riseAbove = 0.95, goodWindows = 5
	} ) {

		if ( ! ( levels >= 1 ) ) throw new Error( 'FrameGovernor needs at least one level' );
		Object.assign( this, { levels, targetHz, onChange, windowSeconds, dropBelow, riseAbove, goodWindows } );
		this.level = Math.min( Math.max( 0, start ), levels - 1 );
		this.fps = targetHz;
		this._needed = goodWindows;
		this._sinceRise = Infinity;
		this.reset();

	}

	/** Forget recent frames. Call after loading, pausing or changing scene. */
	reset() {

		this._time = 0;
		this._frames = 0;
		this._good = 0;

	}

	update( dt ) {

		if ( ! ( dt > 0 ) ) return this.level;
		if ( dt > 0.5 ) { // tab hidden, headset off, or a load: not a rendering problem

			this.reset();
			return this.level;

		}

		this._time += dt;
		this._frames ++;
		if ( this._time < this.windowSeconds ) return this.level;
		this.fps = this._frames / this._time;
		this._time = 0;
		this._frames = 0;
		this._sinceRise ++;

		if ( this.fps < this.targetHz * this.dropBelow ) {

			this._good = 0;
			if ( this.level < this.levels - 1 ) {

				// The better level did not hold, so wait longer before trying again.
				// Without this, quality flips back and forth in front of the player.
				if ( this._sinceRise <= this.goodWindows ) this._needed = Math.min( this._needed * 2, 40 );
				this._set( this.level + 1 );

			}

		} else if ( this.fps > this.targetHz * this.riseAbove ) {

			if ( ++ this._good >= this._needed && this.level > 0 ) {

				this._good = 0;
				this._sinceRise = 0;
				this._set( this.level - 1 );

			}

		} else this._good = 0;

		return this.level;

	}

	_set( level ) {

		this.level = level;
		this.onChange( level, this.fps );

	}

}
