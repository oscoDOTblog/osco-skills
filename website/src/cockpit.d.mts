import type { Object3D } from 'three'
export function openCockpit(
  source: string | ArrayBuffer,
  finish: string,
  initial?: Record<string, number>,
  revision?: number,
  options?: { title?: string; dress?: (car: Object3D) => Promise<void> },
): Promise<void>
