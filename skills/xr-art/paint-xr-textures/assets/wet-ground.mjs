// Rain on any ground texture made by paint.py: damp stones, puddles where the height map is low, and slow changes of tone that hide the tiling.
// Works on MeshStandardMaterial and MeshPhysicalMaterial with WebGLRenderer, as in IWSDK. No extra textures and no extra passes.
//
//   const ground = new MeshStandardMaterial( { map, normalMap, roughnessMap, metalnessMap, aoMap } );     // map alpha = height
//   const rain = makeWet( ground, { wetness: 0.8, puddles: 0.35 } );
//   rain.wetness.value = 0;      // dry again, at any time, without recompiling
//
// The idea comes from the road of RallyBench, https://github.com/matthewthedude/rallybench: water lies where the height says so. New code.

export function makeWet( material, { wetness = 0.7, puddles = 0.3, puddleSize = 3, variation = 0.25 } = {} ) {

	const rain = { wetness: { value: wetness }, puddles: { value: puddles }, puddleSize: { value: puddleSize }, variation: { value: variation } };
	const before = material.onBeforeCompile;

	material.onBeforeCompile = ( shader, renderer ) => {

		before?.call( material, shader, renderer );
		Object.assign( shader.uniforms, { uWet: rain.wetness, uPuddles: rain.puddles, uPuddleSize: rain.puddleSize, uVariation: rain.variation } );

		shader.vertexShader = shader.vertexShader
			.replace( '#include <common>', '#include <common>\nvarying vec2 vGround;' )
			.replace( '#include <project_vertex>', `#include <project_vertex>
				vec4 groundPosition = vec4( transformed, 1.0 );
				#ifdef USE_INSTANCING
					groundPosition = instanceMatrix * groundPosition;
				#endif
				vGround = ( modelMatrix * groundPosition ).xz;` );

		shader.fragmentShader = shader.fragmentShader
			.replace( '#include <common>', `#include <common>
				varying vec2 vGround;
				uniform float uWet, uPuddles, uPuddleSize, uVariation;
				float groundHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
				float groundNoise( vec2 p ) {
					vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
					return mix( mix( groundHash( i ), groundHash( i + vec2( 1, 0 ) ), f.x ), mix( groundHash( i + vec2( 0, 1 ) ), groundHash( i + vec2( 1, 1 ) ), f.x ), f.y );
				}` )
			.replace( '#include <map_fragment>', `#include <map_fragment>
				float groundTone = 0.65 * groundNoise( vGround / uPuddleSize ) + 0.35 * groundNoise( vGround / uPuddleSize * 2.7 + 7.3 );
				float groundHeight = 0.5;
				#ifdef USE_MAP
					groundHeight = sampledDiffuseColor.a;
				#endif
				// the water stands higher in the hollows of the large pattern; stones stick out of it last
				float waterLevel = ( groundTone - mix( 0.80, 0.20, uPuddles ) ) * 2.6 + 0.5;
				float underWater = uWet * smoothstep( - 0.12, 0.12, waterLevel - groundHeight );
				float damp = uWet * smoothstep( 1.2, 0.0, groundHeight - waterLevel );
				damp = max( damp, 0.6 * uWet );
				diffuseColor.rgb *= ( 1.0 + uVariation * ( groundTone - 0.5 ) * 2.0 ) * ( 1.0 - 0.5 * damp );` )
			.replace( '#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
				roughnessFactor = mix( roughnessFactor * ( 1.0 - 0.5 * damp ), 0.05, underWater );` )
			.replace( '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
				normal = normalize( mix( normal, nonPerturbedNormal, underWater ) );` );

	};

	const key = material.customProgramCacheKey;
	material.customProgramCacheKey = () => key.call( material ) + 'wet-ground';
	material.needsUpdate = true;
	return rain;

}
