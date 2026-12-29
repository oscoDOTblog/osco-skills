import type { Object3D } from 'three'
export type Parts = Record<string, number>
export function neutral(): Parts
export function applyParts(root: Object3D, values: Parts, stationary?: boolean): void
export function mountPanel(
  host: HTMLElement,
  changed: (value: Parts) => void,
  initial?: Parts,
  cabin?: boolean,
  doors?: number,
): { reset(): void; dispose(): void }
