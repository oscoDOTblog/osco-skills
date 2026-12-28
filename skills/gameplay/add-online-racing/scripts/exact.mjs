// The same numbers in every browser. The language only promises exact results for + - * / and Math.sqrt: sin, cos, exp and the others may differ
// in the last digit between Chrome, Safari and Firefox, and after a minute of driving two cars are then in different places.
// These versions use only the exact operations. Import them, or run existing code unchanged inside exactly( () => … ).
//
// The formulas are those of fdlibm. Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved. Developed at SunPro, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this software is freely granted, provided that this notice is preserved.

const f64 = new Float64Array( 1 ), i32 = new Int32Array( f64.buffer ), LOW = ( f64[ 0 ] = 1, i32[ 1 ] ? 0 : 1 ), HIGH = 1 - LOW; //   which half of a number holds its size

const kSin = ( x, y ) => { const z = x * x, v = z * x, r = 8.33333333332248946124e-3 + z * ( - 1.98412698298579493134e-4 + z * ( 2.75573137070700676789e-6 + z * ( - 2.50507602534068634195e-8 + z * 1.58969099521155010221e-10 ) ) ); return x - ( ( z * ( .5 * y - v * r ) - y ) - v * - 1.66666666666666324348e-1 ); };
const kCos = ( x, y ) => { const z = x * x, r = z * ( 4.16666666666666019037e-2 + z * ( - 1.38888888888741095749e-3 + z * ( 2.48015872894767294178e-5 + z * ( - 2.75573143513906633035e-7 + z * ( 2.08757232129817482790e-9 + z * - 1.13596475577881948265e-11 ) ) ) ) ), h = .5 * z, w = 1 - h; return w + ( ( ( 1 - w ) - h ) + ( z * r - x * y ) ); };
/** Turns an angle into quarter turns and a rest. Good up to about a million. */
function turn( x, quarter ) { const n = Math.round( x * 6.36619772367581382433e-1 ), r = x - n * 1.57079632673412561417, w = n * 6.07710050650619224932e-11, a = r - w, b = ( r - a ) - w, q = ( ( n + quarter ) % 4 + 4 ) % 4; return q === 0 ? kSin( a, b ) : q === 1 ? kCos( a, b ) : q === 2 ? - kSin( a, b ) : - kCos( a, b ); }

export const sin = ( x ) => Number.isFinite( x ) ? x === 0 ? x : turn( x, 0 ) : NaN;
export const cos = ( x ) => Number.isFinite( x ) ? turn( x, 1 ) : NaN;
export const tan = ( x ) => sin( x ) / cos( x );

const A = [ 3.33333333333329318027e-1, - 1.99999999998764832476e-1, 1.42857142725034663711e-1, - 1.11111104054623557880e-1, 9.09088713343650656196e-2, - 7.69187620504482999495e-2, 6.66107313738753120669e-2, - 5.83357013379057348645e-2, 4.97687799461593236017e-2, - 3.65315727442169155270e-2, 1.62858201153657823623e-2 ];
const HI = [ 4.63647609000806093515e-1, 7.85398163397448278999e-1, 9.82793723247329054082e-1, 1.57079632679489655800 ], LO = [ 2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17 ];
export function atan( x ) {

	if ( x !== x ) return NaN; let a = x < 0 ? - x : x, i = - 1; if ( a > 1e19 ) return x < 0 ? - HI[ 3 ] : HI[ 3 ]; if ( a < 1e-9 ) return x;
	if ( a >= .4375 ) { if ( a < .6875 ) { i = 0; a = ( 2 * a - 1 ) / ( 2 + a ); } else if ( a < 1.1875 ) { i = 1; a = ( a - 1 ) / ( a + 1 ); } else if ( a < 2.4375 ) { i = 2; a = ( a - 1.5 ) / ( 1 + 1.5 * a ); } else { i = 3; a = - 1 / a; } }
	const z = a * a, w = z * z, s = z * ( A[ 0 ] + w * ( A[ 2 ] + w * ( A[ 4 ] + w * ( A[ 6 ] + w * ( A[ 8 ] + w * A[ 10 ] ) ) ) ) ) + w * ( A[ 1 ] + w * ( A[ 3 ] + w * ( A[ 5 ] + w * ( A[ 7 ] + w * A[ 9 ] ) ) ) ), r = i < 0 ? a - a * s : HI[ i ] - ( ( a * s - LO[ i ] ) - a ); return x < 0 ? - r : r;

}
export function atan2( y, x ) {

	if ( x !== x || y !== y ) return NaN; const back = x < 0 || Object.is( x, - 0 ), down = y < 0 || Object.is( y, - 0 ); if ( y === 0 ) return back ? ( down ? - Math.PI : Math.PI ) : y; if ( x === 0 ) return down ? - HI[ 3 ] : HI[ 3 ];
	if ( ! Number.isFinite( x ) ) { const r = Number.isFinite( y ) ? ( back ? Math.PI : 0 ) : ( back ? 3 : 1 ) * HI[ 1 ]; return down ? - r : r; }
	const r = atan( Math.abs( y / x ) ), q = back ? Math.PI - ( r - 1.22464679914735317720e-16 ) : r; return down ? - q : q;

}
export const asin = ( x ) => x < - 1 || x > 1 ? NaN : atan2( x, Math.sqrt( ( 1 - x ) * ( 1 + x ) ) );
export const acos = ( x ) => x < - 1 || x > 1 ? NaN : atan2( Math.sqrt( ( 1 - x ) * ( 1 + x ) ), x );

const two = ( k ) => { f64[ 0 ] = 1; i32[ HIGH ] = 1023 + k << 20; return f64[ 0 ]; }; //    2 to the power of k
export function exp( x ) {

	if ( x !== x ) return NaN; if ( x > 709.782712893384 ) return Infinity; if ( x < - 745.1332191019411 ) return 0; const k = Math.round( x * 1.44269504088896338700 ), hi = x - k * 6.93147180369123816490e-1, lo = k * 1.90821492927058770002e-10, r = hi - lo, t = r * r;
	const c = r - t * ( 1.66666666666666019037e-1 + t * ( - 2.77777777770155933842e-3 + t * ( 6.61375632143793436117e-5 + t * ( - 1.65339022054652515390e-6 + t * 4.13813679705723846039e-8 ) ) ) ), y = 1 - ( ( lo - r * c / ( 2 - c ) ) - hi ); return k < - 1021 ? y * two( k + 1000 ) * two( - 1000 ) : k > 1023 ? y * 2 * two( k - 1 ) : y * two( k );

}
export function log( x ) {

	if ( ! ( x > 0 ) ) return x === 0 ? - Infinity : NaN; if ( x === Infinity ) return x; let k = 0; if ( x < 2.2250738585072014e-308 ) { x *= 18014398509481984; k = - 54; }
	f64[ 0 ] = x; let h = i32[ HIGH ]; k += ( h >> 20 ) - 1023; h &= 0xfffff; const i = h + 0x95f64 & 0x100000; i32[ HIGH ] = h | i ^ 0x3ff00000; k += i >> 20; const f = f64[ 0 ] - 1, s = f / ( 2 + f ), z = s * s, w = z * z, half = .5 * f * f;
	const R = w * ( 3.999999999940941908e-1 + w * ( 2.222219843214978396e-1 + w * 1.531383769920937332e-1 ) ) + z * ( 6.666666666666735130e-1 + w * ( 2.857142874366239149e-1 + w * ( 1.818357216161805012e-1 + w * 1.479819860511658591e-1 ) ) ); return k * 6.93147180369123816490e-1 - ( ( half - ( s * ( half + R ) + k * 1.90821492927058770002e-10 ) ) - f );

}
/** Whole powers up to 64 by multiplying, all others over the logarithm (the last two digits may differ from Math.pow, but always in the same way). */
export function pow( x, y ) { if ( y === .5 ) return Math.sqrt( x ); if ( Number.isInteger( y ) && y > - 65 && y < 65 ) { let r = 1, b = x, n = y < 0 ? - y : y; while ( n ) { if ( n & 1 ) r *= b; b *= b; n >>= 1; } return y < 0 ? 1 / r : r; } return x === 0 ? ( y > 0 ? 0 : y < 0 ? Infinity : NaN ) : exp( y * log( x ) ); }
export const hypot = ( ...a ) => { let s = 0; for ( const x of a ) s += x * x; return Math.sqrt( s ); };
export const sinh = ( x ) => ( exp( x ) - exp( - x ) ) / 2, cosh = ( x ) => ( exp( x ) + exp( - x ) ) / 2, tanh = ( x ) => { if ( x > 20 ) return 1; if ( x < - 20 ) return - 1; const a = exp( 2 * x ); return ( a - 1 ) / ( a + 1 ); };
export const cbrt = ( x ) => x < 0 ? - pow( - x, 1 / 3 ) : pow( x, 1 / 3 ), log2 = ( x ) => log( x ) * 1.44269504088896338700, log10 = ( x ) => log( x ) * 4.34294481903251816668e-1, expm1 = ( x ) => exp( x ) - 1, log1p = ( x ) => log( 1 + x );
const banned = ( name ) => () => { throw new Error( `${ name } gives other numbers every time, so a run could not be repeated. Take a seeded generator in the state instead` ); };

const EXACT = { sin, cos, tan, asin, acos, atan, atan2, exp, expm1, log, log1p, log2, log10, pow, hypot, sinh, cosh, tanh, cbrt, random: banned( 'Math.random' ) }, NAMES = Object.keys( EXACT ), OWN = Object.fromEntries( NAMES.map( ( k ) => [ k, Math[ k ] ] ) ); let depth = 0;
/** Runs code in which Math.sin and all the others are the exact ones. It must finish at once: nothing may wait inside. */
export function exactly( run ) { if ( depth ++ === 0 ) for ( const k of NAMES ) Math[ k ] = EXACT[ k ]; try { return run(); } finally { if ( -- depth === 0 ) for ( const k of NAMES ) Math[ k ] = OWN[ k ]; } }
