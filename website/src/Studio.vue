<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { applyParts, type Parts } from './mechanics.mjs'
import { studies, finishesOf } from './studies'

const props = withDefaults(
  defineProps<{
    study?: string
    finish?: string
    a: string
    b?: string
    hero?: boolean
    wire?: boolean
    parts?: Parts
    dusk?: boolean
    turn?: number
    angle?: number
    split?: boolean
  }>(),
  { study: 'evo-x', turn: 0, angle: 0 },
)
const canvas = ref<HTMLCanvasElement>()
const status = ref('Loading model…'),
  failed = ref(false),
  cut = ref(50)
let cleanup = () => {},
  reset = () => {},
  reload = () => {}
defineExpose({ reset: () => reset() })
onBeforeUnmount(() => cleanup())
onMounted(() => {
  const el = canvas.value!
  let renderer: T.WebGLRenderer
  try {
    renderer = new T.WebGLRenderer({ canvas: el, alpha: true, antialias: true })
  } catch {
    status.value = '3D preview needs WebGL 2. The revision notes are available below.'
    return
  }
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(27, 1, 0.03, 120)
  const controls = new OrbitControls(camera, el)
  controls.enablePan = false
  controls.enableZoom = !props.hero
  controls.maxPolarAngle = Math.PI / 2 - 0.01
  controls.minDistance = 2
  controls.maxDistance = 28
  const study = studies.find((s) => s.id === props.study)!
  controls.target.set(0, 0.73, 0)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.94
  const env = new RoomEnvironment(),
    pmrem = new T.PMREMGenerator(renderer)
  const sky = pmrem.fromScene(env, 0.035)
  scene.environment = sky.texture
  pmrem.dispose()
  env.dispose()
  const key = new T.DirectionalLight(0xfff1da, 1.75),
    rim = new T.DirectionalLight(0xc8ddff, 1.7)
  key.position.set(3, 6, 4)
  rim.position.set(-2, 3, -5)
  scene.add(key, rim, new T.HemisphereLight(0xffffff, 0x706555, 0.68))
  const shade = document.createElement('canvas')
  shade.width = shade.height = 128
  const ctx = shade.getContext('2d')!,
    gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#000f')
  gradient.addColorStop(0.57, '#0009')
  gradient.addColorStop(1, '#0000')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const shadowMap = new T.CanvasTexture(shade)
  const shadowMat = new T.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false })
  function shadow(x: number, z: number, w: number, h: number) {
    const plane = new T.Mesh(new T.PlaneGeometry(w, h), shadowMat)
    plane.position.set(x, -0.003, z)
    plane.rotation.x = -Math.PI / 2
    scene.add(plane)
  }
  if (study.vehicle) {
    shadow(0, 0, 3.6, 6.8)
    for (const x of [-0.77, 0.77]) for (const z of [-1.36, 1.29]) shadow(x, z, 0.8, 1.1)
  } else shadow(0, 0, 3.4, 3.4)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const cache = new Map<string, Promise<T.Group>>()
  let disposed = false,
    sequence = 0,
    models: T.Group[] = []
  function free(root: T.Object3D) {
    root.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose()
        for (const mat of [o.material].flat()) {
          for (const value of Object.values(mat)) if (value instanceof T.Texture) value.dispose()
          mat.dispose()
        }
      }
    })
  }
  const folder = '/studies/' + study.id + '/'
  // Objects of any size fill the same space and stand on the ground.
  function fit(model: T.Group, id: string) {
    model.rotation.y = ((study.models.find((m) => m.id === id)?.turn ?? 0) * Math.PI) / 180
    const box = new T.Box3().setFromObject(model),
      size = box.getSize(new T.Vector3()),
      middle = box.getCenter(new T.Vector3())
    const scale = 2.5 / Math.max(size.y, Math.hypot(size.x, size.z))
    model.scale.multiplyScalar(scale)
    model.position.set(-middle.x * scale, -box.min.y * scale, -middle.z * scale)
    model.userData.height = size.y * scale
  }
  const pictures = new Map<string, Promise<T.Texture>>()
  function picture(name: string, color = false) {
    if (!pictures.has(name))
      pictures.set(
        name,
        new T.TextureLoader().loadAsync(folder + name + '.webp').then((texture) => {
          if (color) texture.colorSpace = T.SRGBColorSpace
          texture.flipY = false
          texture.anisotropy = 4
          return texture
        }),
      )
    return pictures.get(name)!
  }
  async function dress(model: T.Group, id: string) {
    const entry = study.models.find((m) => m.id === id),
      finishes = finishesOf(study, entry),
      relief = entry?.relief
    if (!finishes) return
    const skin = id + '-' + (props.finish || finishes[0].id)
    const [map, gloss, bump] = await Promise.all([
      picture(skin, true),
      picture(skin + '-gloss'),
      relief ? picture(id + '-relief') : null,
    ])
    return () =>
      model.traverse((o) => {
        if (!(o instanceof T.Mesh) || o.material.name !== 'paint') return
        Object.assign(o.material, { map, roughnessMap: gloss, metalnessMap: gloss })
        Object.assign(o.material, { normalMap: bump, roughness: 1, metalness: 1 })
        o.material.normalScale.set(1, -1)
        o.material.color.set(0xffffff)
        o.material.needsUpdate = true
      })
  }
  async function get(id: string) {
    if (!cache.has(id)) {
      const own = (window as Window & { oscoModels?: Record<string, string> }).oscoModels
      const url = (study.id === 'evo-x' && own?.[id]) || folder + id + '.glb'
      cache.set(
        id,
        loader
          .loadAsync(url)
          .then(({ scene: model }) => {
            if (!study.vehicle) fit(model, id)
            if (disposed) free(model)
            return model
          })
          .catch((error) => {
            cache.delete(id)
            throw error
          }),
      )
    }
    return cache.get(id)!
  }
  function shape() {
    const w = el.clientWidth,
      h = el.clientHeight,
      dual = !!props.b && !props.split
    const stacked = dual && w < h
    return {
      w,
      h,
      stacked,
      width: dual && !stacked ? Math.floor(w / 2) : w,
      height: stacked ? Math.floor(h / 2) : h,
    }
  }
  function draw() {
    if (disposed) return
    const { w, h, stacked, width, height } = shape()
    if (!width || !height) return
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    scene.environmentIntensity = props.dusk ? 0.35 : 0.9
    key.color.setHex(props.dusk ? 0xff8a46 : 0xfff1da)
    rim.color.setHex(props.dusk ? 0x8284ff : 0xc8ddff)
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.setScissorTest(true)
    models.forEach((model, i) => {
      const overlay = models.length > 1 && props.split
      const x = stacked || overlay ? 0 : i * width,
        y = stacked && !i ? h - height : 0
      renderer.setViewport(x, y, width, height)
      const edge = Math.floor((w * cut.value) / 100)
      if (overlay) renderer.setScissor(i ? edge : 0, 0, i ? w - edge : edge, h)
      else renderer.setScissor(x, y, width, height)
      for (const other of models) other.visible = other === model
      renderer.render(scene, camera)
    })
    renderer.setScissorTest(false)
  }
  function pose() {
    for (const model of models) {
      if (props.parts) applyParts(model, props.parts)
      for (const s of ['FL', 'FR']) {
        const pivot = model.getObjectByName('NODE_Steer_' + s)
        if (pivot) pivot.rotation.y = (-props.turn * Math.PI) / 180
      }
      const wheel = model.getObjectByName('NODE_SteeringWheel')
      if (wheel) {
        wheel.userData.home ??= wheel.quaternion.clone()
        wheel.quaternion.copy(wheel.userData.home)
        wheel.rotateY((-props.turn * Math.PI) / 20)
      }
      model.traverse((o) => {
        if (o instanceof T.Mesh) for (const mat of [o.material].flat()) mat.wireframe = !!props.wire
      })
    }
    draw()
  }
  let fitted = 1
  function distance() {
    const { width, height } = shape()
    if (!study.vehicle) return Math.max(6.4, (6.4 * height) / Math.max(1, width))
    return (props.parts ? 1.19 : 1) * (study.frameScale ?? 1) * Math.max(
      props.angle === 4 ? 11.5 : props.hero ? 6.25 : 6.7,
      ((props.hero ? 10.9 : 11.5) * height) / Math.max(1, width),
    )
  }
  reset = () => {
    const vector = [
      [1.04, 0.41, 1],
      [1, 0.06, 0],
      [0, 0.08, 1],
      [-1, 0.4, -1],
      [0, 1, 0.00001],
    ][props.angle]
    fitted = distance()
    camera.position
      .set(vector[0], vector[1], vector[2])
      .normalize()
      .multiplyScalar(fitted)
      .add(controls.target)
    controls.update()
    draw()
  }
  function resize() {
    const { w, h } = shape()
    if (!w || !h) return
    renderer.setSize(w, h, false)
    const next = distance()
    camera.position
      .sub(controls.target)
      .multiplyScalar(next / fitted)
      .add(controls.target)
    fitted = next
    controls.update()
    draw()
  }
  reload = async () => {
    const ticket = ++sequence
    status.value = 'Loading model…'
    failed.value = false
    try {
      const ids = [props.a, ...(props.b ? [props.b] : [])]
      const loaded = await Promise.all(ids.map(get))
      const paint = await Promise.all(loaded.map((model, i) => dress(model, ids[i])))
      if (disposed || ticket !== sequence) return
      paint.forEach((apply) => apply?.())
      models.forEach((o) => scene.remove(o))
      models = loaded
      models.forEach((o) => scene.add(o))
      if (!study.vehicle) {
        const middle = Math.max(...models.map((o) => o.userData.height)) / 2
        camera.position.y += middle - controls.target.y
        controls.target.y = middle
      }
      resize()
      pose()
      status.value = ''
    } catch {
      if (ticket === sequence && !disposed) {
        models.forEach((o) => scene.remove(o))
        models = []
        draw()
        failed.value = true
        status.value = 'Model unavailable.'
      }
    }
  }
  controls.addEventListener('change', draw)
  const observer = new ResizeObserver(resize)
  observer.observe(el)
  reset()
  reload()
  const stops = [
    watch(() => [props.a, props.b, props.finish], reload),
    watch(() => [props.wire, props.turn, props.dusk, props.parts], pose),
    watch(() => props.angle, reset),
    watch(() => props.split, resize),
    watch(cut, draw),
  ]
  cleanup = () => {
    disposed = true
    observer.disconnect()
    controls.dispose()
    stops.forEach((stop) => stop())
    models.forEach((o) => scene.remove(o))
    cache.forEach((p) => p.then(free).catch(() => {}))
    cache.clear()
    pictures.forEach((p) => p.then((texture) => texture.dispose()).catch(() => {}))
    free(scene)
    shadowMap.dispose()
    sky.dispose()
    renderer.dispose()
  }
})
</script>
<template>
  <canvas ref="canvas" aria-label="3D model. Drag to rotate the view." />
  <div v-if="status" class="loading">
    {{ status }} <button v-if="failed" @click="reload">Retry</button>
  </div>
  <template v-if="split && b">
    <i class="seam" :style="{ left: cut + '%' }"></i>
    <input
      type="range"
      v-model.number="cut"
      class="wipe"
      aria-label="Comparison split"
      min="0"
      max="100"
    />
  </template>
</template>
