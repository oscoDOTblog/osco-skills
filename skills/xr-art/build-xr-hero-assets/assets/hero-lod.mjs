// Shows the right level of a model made by bake_hero.py. All levels sit in one GLB and share one material, so switching loads nothing.
//
//   const gltf = await new GLTFLoader().loadAsync( 'helmet.glb' );
//   const hero = createHeroLevels( gltf.scene );
//   each frame: hero.update( headPosition );          // world position of the head, one call for both eyes
//   gltf.scene.getObjectByName( 'visor' ).rotation.x  // moving parts keep one node for all levels

import { Box3, Sphere, Vector3 } from 'three';

export function createHeroLevels( root, { distances, margin = 0.1 } = {} ) {

	const levels = [];
	let from = distances;

	root.traverse( ( object ) => {

		const match = /_LOD(\d+)$/.exec( object.name );
		if ( match ) ( levels[ Number( match[ 1 ] ) ] ??= [] ).push( object );
		from ??= object.userData.lodDistances;

	} );

	if ( ! levels.length ) throw new Error( 'createHeroLevels: no nodes ending in _LOD0, _LOD1 ...' );
	from ??= levels.map( ( _, i ) => i * 2 );

	const sphere = new Box3().setFromObject( root ).getBoundingSphere( new Sphere() );
	const center = root.worldToLocal( sphere.center.clone() );
	const scale = root.getWorldScale( new Vector3() ).x;
	const world = new Vector3();
	let current = - 1;

	function show( level ) {

		levels.forEach( ( objects, i ) => objects.forEach( ( object ) => { object.visible = i === level; } ) );
		current = level;

	}

	show( 0 );

	return {
		get level() { return current; },
		show,
		update( headPosition ) {

			// distance to the surface, in units of the original size
			const size = root.getWorldScale( world ).x / scale;
			const distance = ( root.localToWorld( world.copy( center ) ).distanceTo( headPosition ) - sphere.radius * size ) / size;
			let level = current;
			while ( level + 1 < levels.length && distance > from[ level + 1 ] * ( 1 + margin ) ) level ++;
			while ( level > 0 && distance < from[ level ] * ( 1 - margin ) ) level --;
			if ( level !== current ) show( level );
			return level;

		}
	};

}
