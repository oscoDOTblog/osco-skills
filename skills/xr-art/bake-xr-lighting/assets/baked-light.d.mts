import type { Color, Data3DTexture, DirectionalLight, Object3D, Texture, Vector3Like } from 'three';
export interface BakedLight {
	info: any; sun: DirectionalLight; volume: Data3DTexture; lightmap: Texture; strength: number;
	applyStatic<T extends Object3D>( root: T, options?: { glint?: boolean } ): T;
	applyMoving<T extends Object3D>( root: T ): T;
	at( place: Vector3Like, color?: Color ): { color: Color; sun: number };
	dispose(): void;
}
export function loadBakedLight( url: string, options?: { textures?: { loadAsync( url: string ): Promise<Texture> } } ): Promise<BakedLight>;
