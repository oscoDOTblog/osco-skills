// Shows light that bake_light.py has worked out. The scene that stands still gets its lightmap. Everything that moves gets its light from the grid:
// it is dark under a roof, red beside a red wall, and out of the sun where the sun is hidden.
//
//   const light = await loadBakedLight( 'light/light.json' );
//   const { scene: yard } = await gltf.loadAsync( 'light/static.glb' );
//   light.applyStatic( yard ); scene.add( yard );
//   light.applyMoving( car );                                  // also hands, players, instanced plants
//   scene.add( light.sun );                                    // shines only on what moves
//
// Do not add other lights for the same sun and sky: the light would count twice.

import { ClampToEdgeWrapping, Color, Data3DTexture, DirectionalLight, HalfFloatType, LinearFilter, MeshBasicMaterial, RGBAFormat, ShaderChunk, SRGBColorSpace, TextureLoader, Vector3 } from 'three';

const half = ( h ) => { const s = h & 0x8000 ? - 1 : 1, e = h >> 10 & 31, f = h & 1023; return e === 0 ? s * f * 2 ** - 24 : e === 31 ? NaN : s * ( 1 + f / 1024 ) * 2 ** ( e - 15 ); };

/** Works in the vertex shader: seven reads per corner, none per pixel. */
const VERTEX = /* glsl */`
	uniform highp sampler3D bakedVolume; uniform vec3 bakedOrigin, bakedStep, bakedSize; uniform float bakedStrength; varying vec4 vBaked;
	vec4 bakedSide( vec3 g, float side ) { return textureLod( bakedVolume, vec3( ( g.x + .5 ) / bakedSize.x, ( g.z + .5 ) / bakedSize.z, ( g.y + .5 + side * bakedSize.y ) / ( 6. * bakedSize.y ) ), 0. ); }
	vec4 bakedLight( vec3 p, vec3 n ) {
		vec3 g = clamp( ( p - bakedOrigin ) / bakedStep, vec3( 0. ), bakedSize - 1. ), q = n * n;
		vec4 x = bakedSide( g, n.x > 0. ? 0. : 1. ), y = bakedSide( g, n.y > 0. ? 2. : 3. ), z = bakedSide( g, n.z > 0. ? 4. : 5. );
		return vec4( ( x.rgb * q.x + y.rgb * q.y + z.rgb * q.z ) * bakedStrength, y.a );
	}
`;
const PLACE = /* glsl */`
	{
		vec4 bakedP = vec4( transformed, 1. );
		#ifdef USE_BATCHING
			bakedP = batchingMatrix * bakedP;
		#endif
		#ifdef USE_INSTANCING
			bakedP = instanceMatrix * bakedP;
		#endif
		vBaked = bakedLight( ( modelMatrix * bakedP ).xyz, normalize( inverseTransformDirection( transformedNormal, viewMatrix ) ) );
	}
`;
const each = ( root, run ) => root.traverse( ( o ) => { if ( o.isMesh ) o.material = Array.isArray( o.material ) ? o.material.map( ( m ) => run( m, o ) ) : run( o.material, o ); } );

export async function loadBakedLight( url, { textures = new TextureLoader() } = {} ) {

	const base = new URL( url, globalThis.location?.href ), get = ( f ) => new URL( f, base ).href, info = await ( await fetch( base ) ).json(); const { size, origin, step, file } = info.volume;
	const [ map, raw ] = await Promise.all( [ textures.loadAsync( get( info.lightmap.file ) ), fetch( get( file ) ).then( ( r ) => { if ( ! r.ok ) throw new Error( `loadBakedLight: ${ file } is missing` ); return r.arrayBuffer(); } ) ] ); map.colorSpace = SRGBColorSpace; map.flipY = false; map.channel = 1; map.needsUpdate = true;
	const data = new Uint16Array( raw ); if ( data.length !== size[ 0 ] * size[ 1 ] * size[ 2 ] * 24 ) throw new Error( `loadBakedLight: ${ file } does not belong to this light.json` );
	const volume = new Data3DTexture( data, size[ 0 ], size[ 2 ], size[ 1 ] * 6 ); Object.assign( volume, { format: RGBAFormat, type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, wrapR: ClampToEdgeWrapping, unpackAlignment: 1, needsUpdate: true } );
	const uniforms = { bakedVolume: { value: volume }, bakedOrigin: { value: new Vector3( ...origin ) }, bakedStep: { value: new Vector3( ...step ) }, bakedSize: { value: new Vector3( ...size ) }, bakedStrength: { value: Math.PI } }, done = new WeakMap(), still = new WeakMap();
	const sun = new DirectionalLight(); if ( info.sun ) { sun.color.setRGB( ...info.sun.color ); sun.intensity = info.sun.intensity; sun.position.set( ...info.sun.direction ).multiplyScalar( 50 ); } else sun.intensity = 0;

	function patch( m, moves ) {

		const known = moves ? done : still; if ( known.has( m ) ) return known.get( m ); if ( ! m.isMeshStandardMaterial && ! m.isMeshLambertMaterial && ! m.isMeshPhongMaterial && ! m.isMeshToonMaterial ) return m;
		const c = m.clone(), before = m.onBeforeCompile, key = m.customProgramCacheKey; known.set( m, c ); known.set( c, c );
		c.onBeforeCompile = function ( s, r ) {

			before.call( this, s, r ); Object.assign( s.uniforms, uniforms ); s.vertexShader = s.vertexShader.replace( '#include <common>', '#include <common>\n' + VERTEX ).replace( '#include <fog_vertex>', PLACE + '#include <fog_vertex>' );
			// the sun reaches a moving thing as far as the grid says. On what stands still only its glint is left, its light is in the lightmap
			const begin = ShaderChunk.lights_fragment_begin.replace( 'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= vBaked.a;' );
			s.fragmentShader = s.fragmentShader.replace( '#include <common>', '#include <common>\nvarying vec4 vBaked;' ).replace( '#include <lights_fragment_begin>', begin + ( moves ? '\n#if defined( RE_IndirectDiffuse )\n\tirradiance += vBaked.rgb;\n#endif\n' : '\nreflectedLight.directDiffuse = vec3( 0. );\n' ) );

		};
		c.customProgramCacheKey = () => ( key.call( m ) ?? '' ) + ( moves ? ' baked grid' : ' baked map' ); return c;

	}
	const light = {

		info, sun, volume, lightmap: map,
		/** The scene from static.glb. glint = true keeps the materials and the glint of the sun on them, false (default) is the cheapest way: no light is computed at all. */
		applyStatic( root, { glint = false } = {} ) {

			each( root, ( m, o ) => {

				if ( ! o.geometry.attributes.uv1 ) { console.warn( `applyStatic: "${ o.name }" has no second UVs. Use the static.glb of the bake` ); return m; } if ( still.has( m ) ) return still.get( m );
				const glows = m.emissive && m.emissiveIntensity > 0 && ( m.emissive.r + m.emissive.g + m.emissive.b > 0 ); let c;
				if ( glint || glows ) c = patch( m, false ); else { c = new MeshBasicMaterial( { name: m.name, color: m.color, map: m.map ?? null, alphaMap: m.alphaMap ?? null, alphaTest: m.alphaTest, transparent: m.transparent, opacity: m.opacity, side: m.side, vertexColors: m.vertexColors, depthWrite: m.depthWrite, fog: m.fog } ); still.set( m, c ); still.set( c, c ); }
				c.lightMap = map; c.lightMapIntensity = info.lightmap.scale * Math.PI; return c;

			} ); return root;

		},
		/** Everything that moves, and plants. Works for instances and skinned figures too. */
		applyMoving( root ) { each( root, ( m ) => patch( m, true ) ); return root; },
		/** Light at a place, for sounds, sprites or brightness of a screen: { color (from above), sun 0..1 } */
		at( p, color = new Color() ) {

			const [ nx, ny, nz ] = size, g = [ 'x', 'y', 'z' ].map( ( k, i ) => Math.min( Math.max( ( p[ k ] - origin[ i ] ) / step[ i ], 0 ), size[ i ] - 1 ) ), lo = g.map( ( v, i ) => Math.min( Math.floor( v ), size[ i ] - 2 ) ), f = g.map( ( v, i ) => v - lo[ i ] ), sum = [ 0, 0, 0, 0 ];
			for ( let c = 0; c < 8; c ++ ) { const x = c & 1, y = c >> 1 & 1, z = c >> 2, w = ( x ? f[ 0 ] : 1 - f[ 0 ] ) * ( y ? f[ 1 ] : 1 - f[ 1 ] ) * ( z ? f[ 2 ] : 1 - f[ 2 ] ), i = ( ( 2 * ny + lo[ 1 ] + y ) * nz + lo[ 2 ] + z ) * nx + lo[ 0 ] + x; for ( let k = 0; k < 4; k ++ ) sum[ k ] += w * half( data[ i * 4 + k ] ); } color.setRGB( sum[ 0 ], sum[ 1 ], sum[ 2 ] ); return { color, sun: sum[ 3 ] };

		},
		/** For a change of the time of day with one bake: 1 = as baked */
		set strength( k ) { uniforms.bakedStrength.value = Math.PI * k; }, get strength() { return uniforms.bakedStrength.value / Math.PI; },
		dispose() { volume.dispose(); map.dispose(); }

	};
	return light;

}
