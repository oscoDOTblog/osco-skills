// Draws thousands of plants made by grow.py: one draw call per level, wind, and fewer but larger plants in the distance.
// For three.js with WebGLRenderer, as in IWSDK.
//
//   const gltf = await new GLTFLoader().loadAsync( 'birch.glb' );
//   const birches = createPlantField( gltf.scene, [ { x: 3, y: 0, z: - 8, yaw: 1.2, scale: 1.1 }, ... ] );
//   scene.add( birches.object );
//   each frame: birches.update( headPosition, headDirection, seconds );       // world space, one call for both eyes
//
// Method (levels by distance, thinning that keeps the covered area) from RallyBench, https://github.com/matthewthedude/rallybench, new code.

import { Color, DoubleSide, Group, InstancedMesh, MeshLambertMaterial, Vector2, Vector3 } from 'three';

/** Lambert is enough for leaves and much cheaper than the standard material. Both sides of a leaf keep the same soft normal. */
export function plantMaterial( { wind = 0.12, windDirection = [ 1, 0.4 ], light = 1 } = {} ) {

	const material = new MeshLambertMaterial( { vertexColors: true, side: DoubleSide } );
	material.color.setScalar( light );
	const uniforms = material.userData.wind = { uTime: { value: 0 }, uWind: { value: new Vector2( ...windDirection ).normalize().multiplyScalar( wind ) } };

	material.onBeforeCompile = ( shader ) => {

		Object.assign( shader.uniforms, uniforms );
		shader.vertexShader = shader.vertexShader
			.replace( '#include <common>', '#include <common>\nuniform float uTime;\nuniform vec2 uWind;' )
			.replace( '#include <begin_vertex>', `#include <begin_vertex>
				#ifdef USE_INSTANCING
					// alpha of the vertex colour = how far this point gives way: 0 at the foot, most at the outer leaves
					vec3 foot = instanceMatrix[ 3 ].xyz;
					float gust = 0.5 + 0.5 * sin( uTime * 0.9 - dot( foot.xz, normalize( uWind + 1e-5 ) ) * 0.25 );
					float flutter = sin( uTime * 3.1 + foot.x * 1.7 + foot.z * 2.3 + position.y * 1.1 + position.x * 0.9 );
					vec2 sway = uWind * color.a * color.a * ( 0.35 + gust + 0.12 * flutter ) * min( 1.0 + 0.3 * position.y, 3.0 );
					// back into the turned plant, so that all of them lean the same way
					transformed.xz += vec2( dot( normalize( instanceMatrix[ 0 ].xz ), sway ), dot( normalize( instanceMatrix[ 2 ].xz ), sway ) );
				#endif` );
		shader.fragmentShader = shader.fragmentShader
			.replace( '#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;' );

	};

	return material;

}

export function createPlantField( root, plants, { material = plantMaterial(), distances, thinFrom, far, tint = 0.18, halfAngle = 65, seed = 1 } = {} ) {

	const levels = [];
	root.traverse( ( object ) => {

		const match = /_LOD(\d+)$/.exec( object.name );
		if ( match && object.isMesh ) levels[ Number( match[ 1 ] ) ] = object.geometry;
		distances ??= object.userData.lodDistances;
		thinFrom ??= object.userData.thinFrom;
		far ??= object.userData.far;

	} );
	if ( ! levels.length ) throw new Error( 'createPlantField: no meshes ending in _LOD0, _LOD1 ...' );

	const count = plants.length, object = new Group(), radius = root.children[ 0 ]?.userData.radius ?? 1;
	let s = seed >>> 0 || 1;
	const random = () => { s = Math.imul( s ^ s >>> 15, 2246822519 ) + 0x9e3779b9 >>> 0; return ( ( s ^ s >>> 13 ) >>> 0 ) / 4294967296; };

	// everything about a plant in flat arrays, so that the loop below makes no garbage
	const place = new Float32Array( count * 6 ), color = new Float32Array( count * 3 ), c = new Color();
	plants.forEach( ( p, i ) => {

		const yaw = p.yaw ?? random() * 6.2832, scale = p.scale ?? 0.8 + 0.4 * random();
		place.set( [ p.x, p.y ?? 0, p.z, Math.cos( yaw ) * scale, Math.sin( yaw ) * scale, scale ], i * 6 );
		c.setHSL( 0.17 + ( random() - 0.5 ) * tint * 0.6, tint, 0.5 ).multiplyScalar( ( 1 + ( random() - 0.5 ) * tint * 2 ) / 0.5 );
		color.set( p.color ? new Color( p.color ).toArray() : c.toArray(), i * 3 );

	} );
	const rank = Float32Array.from( { length: count }, random );

	const meshes = levels.map( ( geometry, l ) => {

		const mesh = new InstancedMesh( geometry, material, count );
		mesh.setColorAt( 0, c );
		mesh.name = `level ${ l }`;
		mesh.frustumCulled = false;
		mesh.count = 0;
		object.add( mesh );
		return mesh;

	} );

	const lastPosition = new Vector3( Infinity, 0, 0 ), lastDirection = new Vector3(), used = new Int32Array( levels.length ), cosine = Math.cos( halfAngle * Math.PI / 180 );

	function sort( head, direction ) {

		used.fill( 0 );
		const length = direction ? Math.hypot( direction.x, direction.z ) : 0, looking = length > 0.35, dx = looking ? direction.x / length : 0, dz = looking ? direction.z / length : 0;

		for ( let i = 0, o = 0; i < count; i ++, o += 6 ) {

			const x = place[ o ] - head.x, y = place[ o + 1 ] - head.y, z = place[ o + 2 ] - head.z, scale = place[ o + 5 ];
			const distance = Math.sqrt( x * x + y * y + z * z ), d = distance / scale;
			if ( d > far ) continue;

			// beside and behind the player: the margin grows with the plant and shrinks with the distance
			const r = radius * scale + 1.5;
			if ( looking && distance > r * 2 && ( x * dx + z * dz ) < Math.hypot( x, z ) * cosine - r ) continue;

			// far away only a share of the plants is drawn, each so much larger that together they cover the same area
			let grow = 1;
			if ( d > thinFrom ) { const share = thinFrom / d; if ( rank[ i ] > share ) continue; grow = Math.min( 1 / Math.sqrt( share ), 1.8 ); }

			let l = levels.length - 1;
			while ( l > 0 && d < distances[ l ] ) l --;

			const n = used[ l ] ++, m = meshes[ l ].instanceMatrix.array, a = n * 16, cos = place[ o + 3 ] * grow, sin = place[ o + 4 ] * grow;
			m[ a ] = cos; m[ a + 1 ] = 0; m[ a + 2 ] = - sin; m[ a + 3 ] = 0;
			m[ a + 4 ] = 0; m[ a + 5 ] = scale * Math.sqrt( grow ); m[ a + 6 ] = 0; m[ a + 7 ] = 0;
			m[ a + 8 ] = sin; m[ a + 9 ] = 0; m[ a + 10 ] = cos; m[ a + 11 ] = 0;
			m[ a + 12 ] = place[ o ]; m[ a + 13 ] = place[ o + 1 ]; m[ a + 14 ] = place[ o + 2 ]; m[ a + 15 ] = 1;
			const q = meshes[ l ].instanceColor.array;
			q[ n * 3 ] = color[ i * 3 ]; q[ n * 3 + 1 ] = color[ i * 3 + 1 ]; q[ n * 3 + 2 ] = color[ i * 3 + 2 ];

		}

		meshes.forEach( ( mesh, l ) => {

			mesh.count = used[ l ];
			mesh.visible = used[ l ] > 0;
			for ( const [ attribute, size ] of [ [ mesh.instanceMatrix, 16 ], [ mesh.instanceColor, 3 ] ] ) {

				attribute.clearUpdateRanges();
				attribute.addUpdateRange( 0, used[ l ] * size );
				attribute.needsUpdate = true;

			}

		} );

	}

	return {
		object, material,
		get drawn() { return [ ...used ]; },
		get triangles() { return used.reduce( ( sum, n, l ) => sum + n * levels[ l ].index.count / 3, 0 ); },
		update( head, direction, seconds ) {

			if ( seconds !== undefined ) material.userData.wind.uTime.value = seconds;
			// sorting again is only needed after a step or a turn of the head
			if ( lastPosition.distanceToSquared( head ) < 0.09 && ( ! direction || lastDirection.dot( direction ) > 0.995 ) ) return false;
			lastPosition.copy( head );
			if ( direction ) lastDirection.copy( direction );
			sort( head, direction );
			return true;

		}
	};

}
