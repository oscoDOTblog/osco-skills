<script setup lang="ts">
import heronUrl from './night-heron.webp'
import sampleUrl from '../../skills/xr-art/wrap-xr-liveries/assets/example/sedan.glb?url'
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const props = withDefaults(
  defineProps<{
    a: string
    b?: string
    hero?: boolean
    wire?: boolean
    dusk?: boolean
    turn?: number
    angle?: number
    split?: boolean
  }>(),
  { turn: 0, angle: 0 },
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
  shadow(0, 0, 3.6, 6.8)
  for (const x of [-0.77, 0.77]) for (const z of [-1.36, 1.29]) shadow(x, z, 0.8, 1.1)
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
          mat.map?.dispose()
          mat.dispose()
        }
      }
    })
  }
  async function get(id: string) {
    if (!cache.has(id)) {
      const source = id === 'sample' ? sampleUrl : '/studies/evo-x/' + id + '.glb'
      const url = (window as Window & { oscoModels?: Record<string, string> }).oscoModels?.[id] ?? source
      cache.set(
        id,
        loader
          .loadAsync(url)
          .then(async ({ scene: model }) => {
            if (id === 'sample') {
              const skin = await new T.TextureLoader().loadAsync(heronUrl)
              skin.colorSpace = T.SRGBColorSpace
              skin.flipY = false
              skin.anisotropy = 4
              model.traverse((o) => {
                if (o instanceof T.Mesh && o.material.name === 'paint') {
                  o.material.map = skin
                  o.material.color.set(0xffffff)
                  o.material.metalness = 0.3
                  o.material.roughness = 0.29
                }
              })
            }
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
    return Math.max(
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
      const loaded = await Promise.all([props.a, ...(props.b ? [props.b] : [])].map(get))
      if (disposed || ticket !== sequence) return
      models.forEach((o) => scene.remove(o))
      models = loaded
      models.forEach((o) => scene.add(o))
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
    watch(() => [props.a, props.b], reload),
    watch(() => [props.wire, props.turn, props.dusk], pose),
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
    free(scene)
    shadowMap.dispose()
    sky.dispose()
    renderer.dispose()
  }
})
</script>
<template>
  <canvas ref="canvas" aria-label="Vehicle study. Drag to rotate the view." />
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
