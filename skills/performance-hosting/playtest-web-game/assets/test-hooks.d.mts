import type { Camera, Object3D, Scene, WebGLRenderer } from 'three';
export interface RobotWish { steer?: number; throttle?: number; brake?: number; press?: string[] }
export interface TestHooks<Place = unknown> {
	renderer?: WebGLRenderer; scene?: Scene; camera?: Camera;
	state?: () => { x?: number; y?: number; z?: number; heading?: number; speed?: number; progress?: number; finished?: boolean; [ more: string ]: unknown };
	places?: Record<string, Place>; go?: ( place: Place, name: string ) => void | Promise<void>;
	want?: () => RobotWish; restart?: () => void | Promise<void>;
	parts?: Record<string, Object3D | { off(): void; on(): void }>; height?: number;
}
export function installTestHooks<Place>( hooks?: TestHooks<Place> ): unknown;
