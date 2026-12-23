// Anime dusk look for three.js WebGLRenderer (also what IWSDK uses).
// Everything here is unlit: no scene lights, shadow maps or post-processing.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const srgb = ( hex ) => {

	const c = new THREE.Color( hex ).convertLinearToSRGB();
	return new THREE.Vector3( c.r, c.g, c.b );

};

export const DUSK = {
	// sky
	zenith: 0x0d0a29, upper: 0x402b75, coolHorizon: 0x6b4294, warmHorizon: 0xff8f78,
	cloudCool: 0x8c5ca8, cloudWarm: 0xffb3bf, moon: 0xfff7e0,
	// air: the fog, the scene background and the far hills all share this
	mist: 0x4d3a78,
	// light on surfaces
	shade: 0x8378c8, mid: 0xb3a8e6, lit: 0xf6f0ff, rim: 0xffc8e8,
	// ink and warm practical lights
	ink: 0x140c1c, lamp: 0xffb35a
};

/** Shared by every material, so one change restyles the whole scene. */
export const dusk = {
	keyDir: { value: new THREE.Vector3( - 0.35, 0.42, - 0.8 ).normalize() }, // toward the moon, world space
	sunsetDir: { value: new THREE.Vector3( 0.55, 0, 0.83 ).normalize() }, // horizontal
	shade: { value: new THREE.Color( DUSK.shade ) },
	mid: { value: new THREE.Color( DUSK.mid ) },
	lit: { value: new THREE.Color( DUSK.lit ) },
	rim: { value: new THREE.Color( DUSK.rim ) },
	time: { value: 0 }
};

/** Fog and background in one colour, so distant geometry melts into the sky. */
export function applyDuskAir( scene, { visibility = 420 } = {} ) {

	// about 90% mist at `visibility` metres
	scene.fog = new THREE.FogExp2( DUSK.mist, Math.sqrt( Math.log( 10 ) ) / visibility );
	scene.background = new THREE.Color( DUSK.mist );

}

/**
 * Cel-shaded surface: three hard bands from one fixed key light plus a pink
 * back-light on upward-facing edges. Takes normal material options (color,
 * map, vertexColors, emissive, side...). Scene lights are ignored.
 */
export function celMaterial( { rim = 0.35, ...options } = {} ) {

	const mat = new THREE.MeshLambertMaterial( options );
	const uRim = { value: rim };
	mat.userData.rimStrength = uRim;
	mat.onBeforeCompile = ( shader ) => {

		Object.assign( shader.uniforms, {
			uKeyDir: dusk.keyDir, uShade: dusk.shade, uMid: dusk.mid, uLit: dusk.lit, uRimColor: dusk.rim, uRim
		} );
		let f = shader.fragmentShader;
		const swap = ( from, to ) => {

			if ( ! f.includes( from ) ) throw new Error( `celMaterial: this three.js version has no "${from}"` );
			f = f.replace( from, to );

		};

		for ( const chunk of [ 'lights_lambert_fragment', 'lights_fragment_begin', 'lights_fragment_maps', 'lights_fragment_end' ] ) swap( `#include <${chunk}>`, '' );
		swap( '#include <common>', `#include <common>
			uniform vec3 uKeyDir, uShade, uMid, uLit, uRimColor;
			uniform float uRim;` );
		swap( '#include <opaque_fragment>', `{
			vec3 key = normalize( ( viewMatrix * vec4( uKeyDir, 0.0 ) ).xyz );
			vec3 up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
			float facing = dot( normal, key );
			vec3 band = facing > 0.55 ? uLit : ( facing > 0.05 ? uMid : uShade );
			float edge = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
			float glow = smoothstep( 0.70, 0.76, edge ) * ( dot( normal, up ) * 0.5 + 0.5 ) * uRim;
			outgoingLight = diffuseColor.rgb * band + uRimColor * glow + totalEmissiveRadiance;
		}
		#include <opaque_fragment>` );
		shader.fragmentShader = f;

	};

	mat.customProgramCacheKey = () => 'anime-dusk-cel-1';
	return mat;

}

/** Flat, self-lit colour for lamps, signs and tail-lights. Keeps its colour through mist. */
export function glowMaterial( color = DUSK.lamp, options = {} ) {

	return new THREE.MeshBasicMaterial( { color, fog: false, ...options } );

}

/**
 * Ink line around a mesh, drawn as a slightly larger inside-out copy. It adds a
 * draw call per mesh, so keep it for hero objects. thickness is in the mesh's
 * own units. Hard-edged geometry is welded first so the line has no gaps.
 */
export function addInk( mesh, thickness = 0.02, color = DUSK.ink ) {

	const geo = new THREE.BufferGeometry();
	geo.setAttribute( 'position', mesh.geometry.getAttribute( 'position' ).clone() );
	if ( mesh.geometry.index ) geo.setIndex( mesh.geometry.index.clone() );
	const welded = mergeVertices( geo, 1e-4 );
	welded.computeVertexNormals();
	const mat = new THREE.MeshBasicMaterial( { color, side: THREE.BackSide } );
	mat.onBeforeCompile = ( shader ) => {

		shader.uniforms.uInk = { value: thickness };
		shader.vertexShader = shader.vertexShader
			.replace( '#include <common>', '#include <common>\nuniform float uInk;' )
			.replace( '#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize( normal ) * uInk;' );

	};

	mat.customProgramCacheKey = () => 'anime-dusk-ink-1';
	const ink = new THREE.Mesh( welded, mat );
	ink.name = 'ink';
	ink.raycast = () => {}; // decoration: never catch pointers or grabs
	mesh.add( ink );
	return ink;

}

/** Painted pool of light on the ground. Far cheaper than a spotlight. */
export function lightPool( { width = 6, length = 6, color = DUSK.lamp, strength = 0.5 } = {} ) {

	const mat = new THREE.ShaderMaterial( {
		transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
		polygonOffset: true, polygonOffsetFactor: - 2, polygonOffsetUnits: - 2,
		uniforms: { uColor: { value: new THREE.Color( color ) }, uStrength: { value: strength } },
		vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
		fragmentShader: `uniform vec3 uColor; uniform float uStrength; varying vec2 vUv;
			void main() {
				float d = length( vUv );
				float a = smoothstep( 1.0, 0.55, d ) * 0.55 + smoothstep( 0.62, 0.5, d ) * 0.45; // soft edge, stepped core
				gl_FragColor = vec4( uColor * a * uStrength, 1.0 );
				#include <colorspace_fragment>
			}`
	} );
	const mesh = new THREE.Mesh( new THREE.PlaneGeometry( width, length ).rotateX( - Math.PI / 2 ), mat );
	mesh.renderOrder = 2;
	return mesh;

}

/**
 * Sky, moon, stars, streaky clouds and two rows of hills in one draw call with
 * no textures. It has no position, only direction, so it never needs to follow
 * the camera and sits at infinity for both eyes.
 */
export function createDuskSky() {

	const u = ( hex ) => ( { value: srgb( hex ) } );
	const mat = new THREE.ShaderMaterial( {
		side: THREE.BackSide, depthWrite: false,
		uniforms: {
			uKeyDir: dusk.keyDir, uSunset: dusk.sunsetDir, uTime: dusk.time,
			uZenith: u( DUSK.zenith ), uUpper: u( DUSK.upper ), uCool: u( DUSK.coolHorizon ), uWarm: u( DUSK.warmHorizon ),
			uCloudCool: u( DUSK.cloudCool ), uCloudWarm: u( DUSK.cloudWarm ), uMoon: u( DUSK.moon ), uMist: u( DUSK.mist )
		},
		vertexShader: `varying vec3 vDir;
			void main() {
				vDir = mat3( modelMatrix ) * position;
				gl_Position = projectionMatrix * vec4( mat3( modelViewMatrix ) * position, 1.0 );
				gl_Position.z = gl_Position.w * 0.99999; // behind everything
			}`,
		fragmentShader: `varying vec3 vDir;
			uniform vec3 uKeyDir, uSunset, uZenith, uUpper, uCool, uWarm, uCloudCool, uCloudWarm, uMoon, uMist;
			uniform float uTime;
			float hash( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
			// whole-number frequencies, so the hills join up behind the viewer
			float hills( float a, float s ) { return sin( a * 3.0 + s ) * 0.5 + sin( a * 8.0 + s * 2.7 ) * 0.3 + sin( a * 21.0 + s * 5.1 ) * 0.1; }
			void main() {
				vec3 d = normalize( vDir );
				float a = atan( d.z, d.x );
				float warm = smoothstep( -0.3, 1.0, dot( normalize( d.xz + 1e-5 ), uSunset.xz ) );
				vec3 low = mix( uCool, uWarm, warm );
				vec3 c = mix( low, mix( uUpper, uCool, warm * 0.5 ), smoothstep( 0.0, 0.24, d.y ) );
				c = mix( c, uZenith, smoothstep( 0.2, 0.85, d.y ) );
				// the last hot sliver of sunset
				c += uWarm * exp( -abs( d.y - 0.02 ) * 22.0 ) * warm * 0.35;
				// long horizontal cloud streaks
				float streak = smoothstep( 0.5, 0.85, sin( a * 3.0 + d.y * 40.0 + sin( a * 7.0 ) * 0.9 ) );
				float cloud = streak * smoothstep( 0.06, 0.13, d.y ) * smoothstep( 0.36, 0.2, d.y ) * 0.4;
				c = mix( c, mix( uCloudCool, uCloudWarm, warm ), cloud );
				// stars
				vec2 g = vec2( a / 6.2831853 * 640.0, d.y * 180.0 ), cell = floor( g );
				float h = hash( cell );
				float star = step( 0.988, h ) * smoothstep( 0.24, 0.05, length( fract( g ) - 0.5 ) );
				star *= smoothstep( 0.12, 0.45, d.y ) * smoothstep( 0.93, 0.8, d.y ) * ( 0.7 + 0.3 * sin( uTime * ( 1.0 + h * 2.0 ) + h * 90.0 ) );
				c += star * 0.85;
				// oversized moon with a stepped halo
				float m = max( dot( d, normalize( uKeyDir ) ), 0.0 );
				c += vec3( 0.42, 0.38, 0.6 ) * ( step( 0.9945, m ) * 0.22 + step( 0.985, m ) * 0.12 + pow( m, 40.0 ) * 0.25 );
				c = mix( c, uMoon, smoothstep( 0.99858, 0.99876, m ) );
				// two rows of hills, the near one almost the colour of the mist
				float farRow = step( d.y, 0.05 + hills( a, 1.1 ) * 0.045 ), nearRow = step( d.y, 0.018 + hills( a, 4.0 ) * 0.032 );
				c = mix( c, mix( uMist * 1.18, low, 0.18 ), farRow );
				c = mix( c, uMist * 0.94, nearRow );
				c = mix( c, uMist, smoothstep( 0.0, -0.07, d.y ) );
				// blended by eye in display colour, so convert back before output
				c = mix( c / 12.92, pow( ( max( c, 0.0 ) + 0.055 ) / 1.055, vec3( 2.4 ) ), step( 0.04045, c ) );
				gl_FragColor = vec4( c, 1.0 );
				#include <colorspace_fragment>
			}`
	} );
	const sky = new THREE.Mesh( new THREE.SphereGeometry( 1, 48, 24 ), mat );
	sky.name = 'dusk-sky';
	sky.frustumCulled = false;
	sky.renderOrder = 1; // after solid objects, so covered sky costs nothing
	sky.raycast = () => {};
	return sky;

}
