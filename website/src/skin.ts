import * as T from 'three'
/** A picture for a model without its own textures. */
export async function loadPicture(url: string, color = false) {
  const texture = await new T.TextureLoader().loadAsync(url)
  if (color) texture.colorSpace = T.SRGBColorSpace
  texture.flipY = false
  texture.anisotropy = 4
  return texture
}
/** Puts color, gloss and relief on every surface called "paint". */
export function wear(model: T.Object3D, map: T.Texture, gloss: T.Texture, bump: T.Texture | null) {
  model.traverse((o) => {
    if (!(o instanceof T.Mesh) || o.material.name !== 'paint') return
    Object.assign(o.material, { map, roughnessMap: gloss, metalnessMap: gloss })
    Object.assign(o.material, { normalMap: bump, roughness: 1, metalness: 1 })
    o.material.normalScale.set(1, -1)
    o.material.color.set(0xffffff)
    o.material.needsUpdate = true
  })
}
/** Loads a finish of a model and puts it on. Used outside the main viewer. */
export async function dress(model: T.Object3D, base: string, finish: string, relief = false) {
  const [map, gloss, bump] = await Promise.all([
    loadPicture(base + '-' + finish + '.webp', true),
    loadPicture(base + '-' + finish + '-gloss.webp'),
    relief ? loadPicture(base + '-relief.webp') : null,
  ])
  wear(model, map, gloss, bump)
}
