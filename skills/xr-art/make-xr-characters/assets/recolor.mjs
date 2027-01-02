// Gives every copy of a character its own colors, without extra textures or masks. Three.js and IWSDK.
// It works because the body was ordered with marker colors: strong colors that appear only on the clothes to be changed.
// Each pixel whose hue matches a marker takes the new color and keeps its light and dark. All copies share one shader program.
//
//   import { recolor } from './recolor.mjs';
//   body.material = body.material.clone();                       // once per character
//   recolor( body.material, [ { from: '#00a0a0', to: '#b03a2e' }, { from: '#c000c0', to: '#3b3b3b' } ] );
//   recolor( body.material, [ … ] );                             // again at any time, without a new shader

const linear = hex => [ 1, 3, 5 ].map( i => parseInt( hex.slice( i, i + 2 ), 16 ) / 255 ).map( c => c <= .04045 ? c / 12.92 : ( ( c + .055 ) / 1.055 ) ** 2.4 );
const MAX = 4, known = new WeakMap();

const HEAD = /* glsl */`
uniform vec3 swapFrom[${ MAX }];
uniform vec3 swapTo[${ MAX }];
uniform float swapOn[${ MAX }];
`;
const BODY = /* glsl */`
#include <map_fragment>
{
	vec3 texel = diffuseColor.rgb;
	float peak = max( max( texel.r, texel.g ), texel.b );
	vec3 chroma = texel - dot( texel, vec3( 1. / 3. ) );
	float strength = length( chroma );
	for ( int i = 0; i < ${ MAX }; i ++ ) {
		vec3 marker = swapFrom[ i ] - dot( swapFrom[ i ], vec3( 1. / 3. ) );
		float alike = dot( chroma, marker ) / max( strength * length( marker ), 1e-5 );
		float hit = swapOn[ i ] * smoothstep( .88, .96, alike ) * smoothstep( .15, .3, strength / max( peak, 1e-4 ) );
		float light = dot( texel, vec3( .2126, .7152, .0722 ) ) / max( dot( swapFrom[ i ], vec3( .2126, .7152, .0722 ) ), 1e-4 );
		diffuseColor.rgb = mix( diffuseColor.rgb, swapTo[ i ] * clamp( light, 0., 2. ), hit );
	}
}
`;

/** `swaps` is a list of up to 4 { from, to } hex colors. Colors left out stay as painted. */
export function recolor( material, swaps ) {

	if ( swaps.length > MAX ) throw new Error( `At most ${ MAX } colors per body` );
	if ( ! material.map ) throw new Error( 'The body has no color texture yet' );
	// Not in userData, because cloning a material copies that as plain text.
	const old = known.get( material ), uniforms = old ?? { swapFrom: { value: new Float32Array( MAX * 3 ) }, swapTo: { value: new Float32Array( MAX * 3 ) }, swapOn: { value: new Float32Array( MAX ) } };
	for ( let i = 0; i < MAX; i ++ ) {

		uniforms.swapOn.value[ i ] = swaps[ i ] ? 1 : 0;
		if ( swaps[ i ] ) uniforms.swapFrom.value.set( linear( swaps[ i ].from ), i * 3 ), uniforms.swapTo.value.set( linear( swaps[ i ].to ), i * 3 );

	}

	if ( old ) return;
	known.set( material, uniforms );
	material.onBeforeCompile = shader => {

		Object.assign( shader.uniforms, uniforms );
		shader.fragmentShader = shader.fragmentShader.replace( '#include <common>', '#include <common>\n' + HEAD ).replace( '#include <map_fragment>', BODY );

	};
	material.customProgramCacheKey = () => 'recolor';
	material.needsUpdate = true;

}

/** The same look for the same name, every time: pick( 'Elowen', [ '#b03a2e', … ] ). */
export function pick( name, options, salt = '' ) {

	let hash = 2166136261;
	for ( const c of name + '|' + salt ) hash = Math.imul( hash ^ c.codePointAt( 0 ), 16777619 );
	return options[ ( hash >>> 0 ) % options.length ];

}
