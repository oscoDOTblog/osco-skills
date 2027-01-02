// Matches a walk loop to how fast a character really moves, so nobody slides, skates or walks backwards facing forwards. No dependencies.
// Measure the speed from the character's position each frame. Then arrivals, queues and patrols need no animation code of their own.
//
//   const walk = new WalkBlend( { clipSeconds: clip.duration, stride: 0.45, height: 0.8 } );
//   const { weight, rate } = walk.update( movedMeters, seconds, forward );   // forward: 1 along its facing, -1 against it
//   action.setEffectiveWeight( weight ); action.setEffectiveTimeScale( rate );

export class WalkBlend {

	/** `stride`: meters one loop covers at this height. Measure it: a foot on the floor must not slide. */
	constructor( { clipSeconds, stride, height = 1, maxSpeed = 5 } ) {

		Object.assign( this, { clipSeconds, stride, height, maxSpeed, speed: 0, weight: 0, rate: 1 } );

	}
	update( moved, seconds, forward = 1 ) {

		if ( ! ( seconds > 0 ) ) return this;
		const now = moved / seconds / this.height; // In body heights per second, so a small goblin takes more steps than a tall guard.
		// Faster than any walk means thrown or teleported. Then the legs don't walk.
		const real = now > this.maxSpeed ? 0 : now;
		this.speed += ( real - this.speed ) * ( 1 - Math.exp( - 10 * seconds ) );
		const target = Math.min( 1, Math.max( 0, ( this.speed - .06 ) / .14 ) );
		this.weight += ( target - this.weight ) * ( 1 - Math.exp( - ( target > this.weight ? 8 : 5 ) * seconds ) );
		const natural = this.stride / this.height / this.clipSeconds;
		this.rate = Math.min( 2.8, Math.max( .6, this.speed / natural ) ) * ( forward < - .35 ? - 1 : 1 );
		return this;

	}

}
