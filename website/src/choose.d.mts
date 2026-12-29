import type { Kind, Model } from './studies'
export function level(model: Model): string
export function sameCar(
  a: Pick<Model, 'branch' | 'version'>,
  b: Pick<Model, 'branch' | 'version'>,
): boolean
export function twin(models: Model[], model: Model): Model | undefined
export function shared(
  models: Model[],
  shown: Model[],
): { paint: Kind | 'both' | ''; detail: string; free: boolean; detailed: boolean }
export function pickCar(
  models: Model[],
  shown: Model[],
  side: number,
  branch: string,
  version: number,
): Model[] | undefined
export function pickPaint(models: Model[], shown: Model[], kind: Kind): Model[]
export function pickDetail(models: Model[], shown: Model[], detail: string): Model[]
export function pickBoth(models: Model[], shown: Model[]): Model[] | undefined
