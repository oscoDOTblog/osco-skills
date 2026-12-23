// Everyday traffic to weave through. Nothing is stored: where every vehicle is
// follows from the seed and the clock, so every player in a race sees the same
// cars and none are created or destroyed while driving.
//
// Vehicles sit in rows across the road. Each row always leaves a lane open, and
// all traffic moves at one speed, so rows never drift together into a wall.
//
//   const traffic = new Traffic( track, { lanes: 3, seed: 4 } );
//   for ( const v of traffic.near( progress, time ) ) draw( v );
//
// progress is the total distance a car has driven, counting every lap. Do not
// wrap it at the finish line.

import { seeded } from './race-track.mjs';

export class Traffic {

	/**
	 * @param {number|number[]} [o.lanes=3]  lane count, or lane positions from track.lanes()
	 * @param {number} [o.speed=25]          m/s, the same for every vehicle
	 * @param {number} [o.spacing=110]       metres between rows
	 * @param {number} [o.density=0.6]       0..1, chance that a row has anyone in it
	 * @param {number} [o.clearStart=250]    metres kept empty at the start of a race
	 * @param {number} [o.kinds=3]           how many vehicle looks to pick from
	 */
	constructor( track, o = {} ) {

		this.track = track;
		this.options = { lanes: 3, speed: 25, spacing: 110, density: 0.6, clearStart: 250, kinds: 3, seed: 1, ...o };
		this.lanes = Array.isArray( this.options.lanes ) ? this.options.lanes : track.lanes( this.options.lanes );
		this._rows = new Map();

	}

	_row( k ) {

		let row = this._rows.get( k );
		if ( row ) return row;
		const o = this.options, r = seeded( o.seed * 7919 + k * 104729 );
		row = [];
		if ( k * o.spacing >= o.clearStart && r() < o.density ) {

			const open = this.lanes.map( ( _, i ) => i );
			const count = Math.min( this.lanes.length - 1, r() < 0.7 ? 1 : 2 );
			for ( let n = 0; n < count; n ++ ) {

				const lane = open.splice( Math.floor( r() * open.length ), 1 )[ 0 ];
				row.push( { id: k * this.lanes.length + lane, lane, kind: Math.floor( r() * o.kinds ), shift: ( r() - 0.5 ) * 8 } );

			}

		}

		if ( this._rows.size > 200 ) this._rows.clear();
		this._rows.set( k, row );
		return row;

	}

	/** Vehicles from `behind` to `ahead` metres around a car: { id, kind, lane, s, side, speed, ahead } */
	near( progress, time, { behind = 40, ahead = 400 } = {} ) {

		const { spacing, speed } = this.options, moved = speed * time, out = [];
		const first = Math.floor( ( progress - behind - moved ) / spacing ), last = Math.ceil( ( progress + ahead - moved ) / spacing );
		for ( let k = first; k <= last; k ++ ) for ( const v of this._row( k ) ) {

			const at = k * spacing + moved + v.shift, gap = at - progress;
			if ( gap < - behind || gap > ahead ) continue;
			if ( ! this.track.closed && ( at < 0 || at > this.track.length ) ) continue;
			const s = this.track.closed ? ( ( at % this.track.length ) + this.track.length ) % this.track.length : at;
			out.push( { id: v.id, kind: v.kind, lane: v.lane, s, side: this.lanes[ v.lane ], speed, ahead: gap } );

		}

		return out;

	}

}
