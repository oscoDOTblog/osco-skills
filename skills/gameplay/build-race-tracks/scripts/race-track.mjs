// Race tracks from a short list of straights and corners. Pure math with no
// dependencies, so physics, AI, minimap and road mesh all share one answer and
// it can be checked in Node.
//
// Conventions: metres, y up. Heading 0 faces -Z and grows clockwise. Right is
// positive everywhere: corner degrees, curvature, and `side` (metres from the
// centre line).
//
//   const track = new RaceTrack( [
//     { straight: 120, grade: - 0.02 },
//     { turn: 90, radius: 40, name: 'First right' },
//     { straight: 80 }
//   ], { width: 9 } );

const RAD = Math.PI / 180;
const clamp = ( v, lo, hi ) => Math.min( hi, Math.max( lo, v ) );
const lerp = ( a, b, t ) => a + ( b - a ) * t;
const wrapPi = ( a ) => Math.atan2( Math.sin( a ), Math.cos( a ) );

export class RaceTrack {

	/**
	 * @param {Array} layout  { straight: metres } or { turn: degrees, radius: metres },
	 *   each with optional grade (0.05 = climbs 5 m per 100 m) and name
	 * @param {object} [o]
	 * @param {boolean} [o.closed=false] join the end to the start
	 * @param {number} [o.width=9]       road width
	 * @param {number} [o.margin=1.6]    racing line keeps the car's middle this far from the edges
	 * @param {number} [o.easing=18]     metres over which a corner tightens
	 * @param {number} [o.maxBank=0.09]  radians of lean at the tightest corners
	 * @param {number} [o.grip=1]        cornering grip, in g
	 * @param {number} [o.topSpeed=55]   m/s
	 * @param {number} [o.accel=5]       m/s²
	 * @param {number} [o.braking=8]     m/s²
	 */
	constructor( layout, o = {} ) {

		this.options = { closed: false, width: 9, margin: 1.6, easing: 18, maxBank: 0.09, grip: 1, topSpeed: 55, accel: 5, braking: 8, startY: 0, ...o };
		this.closed = this.options.closed;
		this.width = this.options.width;
		this.layout = layout;
		this._centreLine();
		this._racingLine();
		this._speeds();

	}

	_centreLine() {

		const { closed, easing, maxBank, startY } = this.options;
		let curve = [], grade = [];
		this.sections = [];
		for ( const seg of this.layout ) {

			const isTurn = seg.turn != null;
			if ( isTurn && ! ( seg.radius > 0 ) ) throw new Error( 'A turn needs a radius above 0' );
			if ( ! isTurn && ! ( seg.straight > 0 ) ) throw new Error( 'Each section needs a straight length or a turn' );
			const metres = Math.max( 1, Math.round( isTurn ? seg.radius * Math.abs( seg.turn ) * RAD : seg.straight ) );
			const k = isTurn ? seg.turn * RAD / metres : 0; // exact total angle after rounding
			this.sections.push( { name: seg.name ?? null, from: curve.length, to: curve.length + metres, turn: seg.turn ?? 0, radius: seg.radius ?? Infinity } );
			for ( let i = 0; i < metres; i ++ ) {

				curve.push( k );
				grade.push( seg.grade ?? 0 );

			}

		}

		const n = curve.length;
		if ( n < 20 ) throw new Error( 'Track is too short' );
		// corners ease in and out; hills roll instead of kinking
		curve = blur( blur( curve, easing, closed ), easing, closed );
		grade = blur( blur( grade, 40, closed ), 40, closed );

		if ( closed ) {

			const total = curve.reduce( ( a, b ) => a + b, 0 );
			const want = Math.sign( total || 1 ) * Math.PI * 2;
			if ( Math.abs( total - want ) > 20 * RAD ) throw new Error( `Closed track turns ${Math.round( total / RAD )}° in total. It must be about 360° or -360°` );
			curve = curve.map( ( k ) => k + ( want - total ) / n );
			const climb = grade.reduce( ( a, b ) => a + b, 0 ) / n;
			grade = grade.map( ( g ) => g - climb );

		}

		// one sample per metre; an open track also keeps its end point
		const count = this.count = closed ? n : n + 1;
		this.length = n;
		for ( const key of [ 'x', 'y', 'z', 'heading', 'curvature', 'bank', 'grade' ] ) this[ key ] = new Float64Array( count );
		let x = 0, y = startY, z = 0, h = 0;
		for ( let i = 0; i < count; i ++ ) {

			const j = Math.min( i, n - 1 );
			this.x[ i ] = x; this.y[ i ] = y; this.z[ i ] = z;
			this.heading[ i ] = h;
			this.curvature[ i ] = curve[ j ];
			this.grade[ i ] = grade[ j ];
			const mid = h + curve[ j ] / 2;
			x += Math.sin( mid ); z -= Math.cos( mid ); y += grade[ j ];
			h += curve[ j ];

		}

		this.gap = 0;
		if ( closed ) {

			// spread whatever is left of the gap along the whole lap
			this.gap = Math.hypot( x, z );
			if ( this.gap > n * 0.08 ) throw new Error( `Closed track ends ${Math.round( Math.abs( z ) )} m ${z < 0 ? 'ahead of' : 'behind'} and ${Math.round( Math.abs( x ) )} m to the ${x > 0 ? 'right' : 'left'} of its start, facing down the first straight. Adjust the straights until it is within ${Math.round( n * 0.08 )} m` );
			for ( let i = 0; i < n; i ++ ) {

				this.x[ i ] -= x * i / n;
				this.z[ i ] -= z * i / n;

			}

			for ( let i = 0; i < n; i ++ ) {

				const a = this._i( i - 1 ), b = this._i( i + 1 );
				this.heading[ i ] = Math.atan2( this.x[ b ] - this.x[ a ], - ( this.z[ b ] - this.z[ a ] ) );

			}

			for ( let i = 0; i < n; i ++ ) this.curvature[ i ] = wrapPi( this.heading[ this._i( i + 1 ) ] - this.heading[ this._i( i - 1 ) ] ) / 2;

		}

		// lean into corners: the outside edge is higher
		for ( let i = 0; i < count; i ++ ) this.bank[ i ] = clamp( this.curvature[ i ] * 2, - maxBank, maxBank );

	}

	_i( i ) {

		return this.closed ? ( ( i % this.count ) + this.count ) % this.count : clamp( i, 0, this.count - 1 );

	}

	/** Smoothest path that stays on the road, found by relaxing coarse to fine. */
	_racingLine() {

		const n = this.count, limit = Math.max( 0, this.width / 2 - this.options.margin );
		const line = this.line = new Float64Array( n );
		const rx = this.heading.map( Math.cos ), rz = this.heading.map( Math.sin );
		const px = ( i ) => this.x[ i ] + rx[ i ] * line[ i ], pz = ( i ) => this.z[ i ] + rz[ i ] * line[ i ];
		for ( const [ step, rounds ] of [ [ 16, 160 ], [ 8, 120 ], [ 4, 100 ], [ 2, 60 ] ] ) {

			const nodes = [];
			for ( let i = 0; i < n; i += step ) nodes.push( i );
			if ( ! this.closed && nodes.at( - 1 ) !== n - 1 ) nodes.push( n - 1 );
			const m = nodes.length;
			const at = ( k ) => nodes[ this.closed ? ( k + m ) % m : clamp( k, 0, m - 1 ) ];
			for ( let r = 0; r < rounds; r ++ ) for ( let k = 0; k < m; k ++ ) {

				const i = nodes[ k ], a = at( k - 1 ), b = at( k + 1 ), a2 = at( k - 2 ), b2 = at( k + 2 );
				// pull toward the point that evens out bending over its neighbours
				const tx = ( 4 * ( px( a ) + px( b ) ) - px( a2 ) - px( b2 ) ) / 6 - this.x[ i ];
				const tz = ( 4 * ( pz( a ) + pz( b ) ) - pz( a2 ) - pz( b2 ) ) / 6 - this.z[ i ];
				line[ i ] = clamp( tx * rx[ i ] + tz * rz[ i ], - limit, limit );

			}

			for ( let k = 0; k < m; k ++ ) {

				const i = nodes[ k ], end = k + 1 < m ? nodes[ k + 1 ] : this.closed ? n : i;
				const next = line[ end % n ], from = line[ i ];
				for ( let j = i + 1; j < end; j ++ ) line[ j ] = lerp( from, next, ( j - i ) / ( end - i ) );

			}

		}

		const s = blur( Array.from( line ), 5, this.closed );
		for ( let i = 0; i < n; i ++ ) line[ i ] = clamp( s[ i ], - limit, limit );

	}

	/** Fastest speed at each metre, allowing room to brake and accelerate. */
	_speeds() {

		const { grip, topSpeed, accel, braking } = this.options, n = this.count, d = 4;
		const v = this.speed = new Float64Array( n );
		const lx = new Float64Array( n ), lz = new Float64Array( n );
		for ( let i = 0; i < n; i ++ ) {

			lx[ i ] = this.x[ i ] + Math.cos( this.heading[ i ] ) * this.line[ i ];
			lz[ i ] = this.z[ i ] + Math.sin( this.heading[ i ] ) * this.line[ i ];

		}

		for ( let i = 0; i < n; i ++ ) {

			const c = this.closed ? i : clamp( i, d, n - 1 - d ), a = this._i( c - d ), b = this._i( c + d );
			const ax = lx[ c ] - lx[ a ], az = lz[ c ] - lz[ a ], bx = lx[ b ] - lx[ c ], bz = lz[ b ] - lz[ c ];
			const turn = Math.abs( Math.atan2( ax * bz - az * bx, ax * bx + az * bz ) );
			const k = turn / ( ( Math.hypot( ax, az ) + Math.hypot( bx, bz ) ) / 2 );
			v[ i ] = Math.min( topSpeed, Math.sqrt( grip * 9.81 / Math.max( k, 1e-6 ) ) );

		}

		const laps = this.closed ? 2 : 1;
		for ( let i = 1; i < n * laps; i ++ ) {

			const a = this._i( i - 1 ), b = this._i( i );
			v[ b ] = Math.min( v[ b ], Math.sqrt( v[ a ] ** 2 + 2 * accel ) );

		}

		for ( let i = n * laps - 2; i >= 0; i -- ) {

			const a = this._i( i ), b = this._i( i + 1 );
			v[ a ] = Math.min( v[ a ], Math.sqrt( v[ b ] ** 2 + 2 * braking ) );

		}

		this.bestTime = v.reduce( ( t, s ) => t + 1 / s, 0 ); // rough, from a rolling start

	}

	/** Blend any per-metre array at distance s, for example track.sample( track.speed, s ). */
	sample( array, s ) {

		const c = this.closed ? ( ( s % this.length ) + this.length ) % this.length : clamp( s, 0, this.length );
		const i = Math.floor( c );
		return lerp( array[ this._i( i ) ], array[ this._i( i + 1 ) ], c - i );

	}

	/** World position and road direction at distance s, `side` metres right of centre. */
	at( s, side = 0 ) {

		const c = this.closed ? ( ( s % this.length ) + this.length ) % this.length : clamp( s, 0, this.length );
		const i = this._i( Math.floor( c ) ), j = this._i( i + 1 ), t = c - Math.floor( c );
		const heading = this.heading[ i ] + wrapPi( this.heading[ j ] - this.heading[ i ] ) * t;
		const bank = lerp( this.bank[ i ], this.bank[ j ], t );
		return {
			x: lerp( this.x[ i ], this.x[ j ], t ) + Math.cos( heading ) * side,
			y: lerp( this.y[ i ], this.y[ j ], t ) - Math.tan( bank ) * side,
			z: lerp( this.z[ i ], this.z[ j ], t ) + Math.sin( heading ) * side,
			heading, bank, grade: lerp( this.grade[ i ], this.grade[ j ], t )
		};

	}

	/**
	 * Where a world position is on the track: { s, side, onRoad }. Pass the last
	 * s as `near` every frame. It is faster, and it stops a car jumping to
	 * another part of the track that passes close by.
	 */
	locate( x, z, near = null, reach = 40 ) {

		let best = 0, bestD = Infinity;
		const look = ( i ) => {

			const d = ( x - this.x[ i ] ) ** 2 + ( z - this.z[ i ] ) ** 2;
			if ( d < bestD ) { bestD = d; best = i; }

		};

		if ( near == null ) for ( let i = 0; i < this.count; i ++ ) look( i );
		else for ( let i = Math.floor( near ) - reach; i <= near + reach; i ++ ) look( this._i( i ) );
		const h = this.heading[ best ], dx = x - this.x[ best ], dz = z - this.z[ best ];
		const along = clamp( dx * Math.sin( h ) - dz * Math.cos( h ), - 1, 1 );
		const s = this.closed ? ( best + along + this.length ) % this.length : clamp( best + along, 0, this.length );
		const p = this.at( s );
		const side = ( x - p.x ) * Math.cos( p.heading ) + ( z - p.z ) * Math.sin( p.heading );
		return { s, side, onRoad: Math.abs( side ) <= this.width / 2 };

	}

	/** Problems worth fixing before building on this track. Empty means none found. */
	problems( { clearance = this.width + 4, headroom = 6, maxGrade = 0.14 } = {} ) {

		const out = [];
		let tight = null, steep = null;
		for ( let i = 0; i < this.count; i ++ ) {

			const r = 1 / Math.max( 1e-9, Math.abs( this.curvature[ i ] ) );
			if ( r < this.width / 2 + 3 && ( ! tight || r < tight.r ) ) tight = { r, i };
			if ( Math.abs( this.grade[ i ] ) > maxGrade && ( ! steep || Math.abs( this.grade[ i ] ) > steep.g ) ) steep = { g: Math.abs( this.grade[ i ] ), i };

		}

		if ( tight ) out.push( { type: 'too-tight', s: tight.i, detail: `radius ${tight.r.toFixed( 1 )} m for a ${this.width} m road` } );
		if ( steep ) out.push( { type: 'too-steep', s: steep.i, detail: `${Math.round( steep.g * 100 )}% grade` } );

		// does the road run into itself? compare only nearby samples, using a grid
		const cells = new Map(), key = ( a, b ) => a + ',' + b, apart = clearance * Math.PI;
		let last = - Infinity;
		for ( let i = 0; i < this.count; i += 2 ) {

			const cx = Math.floor( this.x[ i ] / clearance ), cz = Math.floor( this.z[ i ] / clearance );
			let hit = null;
			for ( let a = - 1; a <= 1; a ++ ) for ( let b = - 1; b <= 1; b ++ ) for ( const j of cells.get( key( cx + a, cz + b ) ) ?? [] ) {

				const along = this.closed ? Math.min( i - j, this.length - ( i - j ) ) : i - j;
				if ( along < apart || Math.abs( this.y[ i ] - this.y[ j ] ) >= headroom ) continue;
				const d = Math.hypot( this.x[ i ] - this.x[ j ], this.z[ i ] - this.z[ j ] );
				if ( d < clearance && ( ! hit || d < hit.d ) ) hit = { d, j };

			}

			if ( hit && i - last > 60 ) out.push( { type: 'overlap', s: i, detail: `${hit.d.toFixed( 1 )} m from the road at ${hit.j} m` } );
			if ( hit ) last = i;
			const k = key( cx, cz );
			if ( ! cells.has( k ) ) cells.set( k, [] );
			cells.get( k ).push( i );

		}

		return out;

	}

	/**
	 * Triangles for a ribbon that follows the road: the surface, a painted line,
	 * a kerb or a verge. Edges are metres right of centre. Build long tracks in
	 * pieces with start and end, so off-screen parts can be skipped. For a wall,
	 * use the same left and right and a different liftRight.
	 */
	ribbon( { left = - this.width / 2, right = this.width / 2, lift = 0, liftRight = lift, start = 0, end = this.length, step = 2 } = {} ) {

		const rows = Math.max( 1, Math.ceil( ( end - start ) / step ) );
		const position = new Float32Array( ( rows + 1 ) * 6 ), uv = new Float32Array( ( rows + 1 ) * 4 ), index = new Uint32Array( rows * 6 );
		const across = Math.hypot( right - left, liftRight - lift ) || 1;
		for ( let r = 0; r <= rows; r ++ ) {

			const s = start + ( end - start ) * r / rows;
			for ( const [ c, side, up ] of [ [ 0, left, lift ], [ 1, right, liftRight ] ] ) {

				const p = this.at( s, side );
				position.set( [ p.x, p.y + up, p.z ], ( r * 2 + c ) * 3 );
				uv.set( [ c, s / across ], ( r * 2 + c ) * 2 );

			}

			if ( r < rows ) index.set( [ r * 2, r * 2 + 1, r * 2 + 2, r * 2 + 1, r * 2 + 3, r * 2 + 2 ], r * 6 );

		}

		return { position, uv, index };

	}

	/** Lane markings as one set of triangles, in the same form as ribbon(). */
	dashes( { side = 0, thickness = 0.15, dash = 6, gap = 10, lift = 0.02, start = 0, end = this.length } = {} ) {

		const position = [], uv = [], index = [];
		for ( let s = start; s + dash <= end; s += dash + gap ) {

			const r = this.ribbon( { left: side - thickness / 2, right: side + thickness / 2, lift, start: s, end: s + dash, step: 3 } );
			const base = position.length / 3;
			position.push( ...r.position );
			uv.push( ...r.uv );
			for ( const i of r.index ) index.push( base + i );

		}

		return { position: new Float32Array( position ), uv: new Float32Array( uv ), index: new Uint32Array( index ) };

	}

	/** Middle of each lane, in metres right of centre, left to right. */
	lanes( count, { shoulder = 1 } = {} ) {

		const wide = ( this.width - shoulder * 2 ) / count;
		return Array.from( { length: count }, ( _, i ) => ( i - ( count - 1 ) / 2 ) * wide );

	}

}

/** Seeded random numbers, so a course is the same on every device. */
export function seeded( seed ) {

	let a = seed >>> 0;
	return () => {

		a = ( a + 0x6d2b79f5 ) >>> 0;
		let t = Math.imul( a ^ ( a >>> 15 ), 1 | a );
		t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t ) ) ^ t;
		return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;

	};

}

export const STYLES = {
	technical: { straight: [ 40, 130 ], radius: [ 22, 70 ], turn: [ 35, 110 ], hairpins: 0.18, grade: [ - 0.08, - 0.03 ], spread: 80 },
	highway: { straight: [ 200, 600 ], radius: [ 260, 700 ], turn: [ 12, 42 ], hairpins: 0, grade: [ - 0.025, 0.025 ], spread: 60 },
	flowing: { straight: [ 90, 300 ], radius: [ 90, 320 ], turn: [ 15, 65 ], hairpins: 0, grade: [ - 0.04, 0.03 ], spread: 65 }
};

/**
 * Invents a point-to-point layout. The same seed always gives the same course.
 * Corners are turned back whenever the road would head too far off course, and
 * layouts that run into themselves are thrown away.
 */
export function generateLayout( { seed = 1, length = 3000, style = 'technical', track = {} } = {} ) {

	const S = typeof style === 'string' ? STYLES[ style ] : style;
	if ( ! S ) throw new Error( `Unknown style "${style}"` );
	for ( let attempt = 0; attempt < 60; attempt ++ ) {

		const r = seeded( seed * 1009 + attempt ), pick = ( [ a, b ] ) => lerp( a, b, r() );
		const layout = [ { straight: 100, grade: 0, name: 'Start' } ];
		let total = 100, heading = 0, dir = r() < 0.5 ? - 1 : 1;
		while ( total < length - 140 ) {

			const hairpin = r() < S.hairpins;
			const radius = Math.round( hairpin ? pick( [ 16, 21 ] ) : pick( S.radius ) );
			let turn = Math.round( hairpin ? pick( [ 150, 172 ] ) : pick( S.turn ) );
			if ( hairpin && Math.abs( heading ) > 20 ) dir = - Math.sign( heading ); // swing back across the hill
			else if ( ! hairpin && Math.abs( heading + turn * dir ) > S.spread ) dir = - dir;
			if ( ! hairpin && Math.abs( heading + turn * dir ) > S.spread ) turn = Math.max( 10, Math.round( S.spread - Math.abs( heading ) ) );
			layout.push( { turn: turn * dir, radius, grade: pick( S.grade ) } );
			heading += turn * dir;
			total += radius * turn * RAD;
			if ( hairpin || r() < 0.6 ) {

				const straight = Math.round( pick( S.straight ) );
				layout.push( { straight, grade: pick( S.grade ) } );
				total += straight;

			}

			if ( r() < 0.75 ) dir = - dir;

		}

		layout.push( { straight: 140, grade: 0, name: 'Finish' } );
		if ( new RaceTrack( layout, track ).problems().length === 0 ) return layout;

	}

	throw new Error( `No clean layout for seed ${seed}. Try another seed, a shorter length or fewer hairpins` );

}

// Moving average. Keeps the total, so corners still turn the angle you asked for.
function blur( a, size, wrap ) {

	const n = a.length, half = Math.min( Math.floor( size / 2 ), Math.floor( ( n - 1 ) / 2 ) );
	const get = ( i ) => a[ wrap ? ( i + n ) % n : clamp( i, 0, n - 1 ) ];
	const out = new Array( n );
	let sum = 0;
	for ( let i = - half; i <= half; i ++ ) sum += get( i );
	for ( let i = 0; i < n; i ++ ) {

		out[ i ] = sum / ( half * 2 + 1 );
		sum += get( i + half + 1 ) - get( i - half );

	}

	return out;

}
