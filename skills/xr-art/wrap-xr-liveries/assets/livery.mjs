/**
 * Puts a painted livery on one car and swaps it at runtime. Needs no imports, so it works with three and with @iwsdk/core.
 *
 *   const livery = createLivery( car );                       // car: the loaded GLB scene, or a clone of it
 *   livery.wear( await textures.loadAsync( 'heron_base.png' ) );
 *
 * material: the name of the paint, or a list or RegExp when a car has several, such as /^Paint_/.
 * Every car gets its own copy of the paint material, so a player and a rival can share one model and wear different paint.
 */
export function createLivery( car, { material = 'paint', anisotropy = 8 } = {} ) {

	const own = new Map(), meshes = [], isPaint = name => material instanceof RegExp ? material.test( name ) : [].concat( material ).includes( name );
	car.traverse( mesh => {

		if ( mesh.isMesh !== true || ! isPaint( mesh.material.name ) ) return;
		if ( ! own.has( mesh.material ) ) own.set( mesh.material, mesh.material.clone() );
		mesh.material = own.get( mesh.material );
		meshes.push( mesh );

	} );
	if ( meshes.length === 0 ) throw new Error( `createLivery: no mesh uses a material called "${ material }"` );

	const ready = ( texture, colour ) => {

		if ( ! texture ) return null;
		if ( ! texture.isCompressedTexture ) texture.flipY = false;      // glTF pictures start at the top
		texture.colorSpace = colour ? 'srgb' : '';
		texture.anisotropy = anisotropy;
		texture.needsUpdate = true;
		return texture;

	};

	return {
		meshes,
		/** @param base colour picture. @param orm optional gloss picture. Textures stay yours: dispose of them when no car wears them. */
		wear( base, orm = null ) {

			ready( base, true );
			ready( orm, false );
			for ( const paint of own.values() ) {

				paint.color.set( 0xffffff );
				paint.map = base;
				if ( 'roughnessMap' in paint && orm ) {

					paint.roughnessMap = paint.metalnessMap = orm;
					paint.roughness = paint.metalness = 1;

				}

				paint.needsUpdate = true;

			}

		},
	};

}
