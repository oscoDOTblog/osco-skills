import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { vehicleControls } from '../../skills/gameplay/interact-xr-vehicles/assets/vehicle-controls.mjs'
import { cockpitInput, seatOrigin } from './cockpit-input.mjs'

// Shadow DOM keeps the controls independent of the host gallery and the offline viewer.
import { applyParts, mountPanel } from './mechanics.mjs'
// title names the car. dress(scene) puts a swappable paint on it once it has loaded.
export async function openCockpit(
  source,
  finish,
  initial,
  revision = initial ? 4 : 3,
  { title = 'Challenger', dress } = {},
) {
  const host = document.createElement('div')
  document.body.append(host)
  const ui = host.attachShadow({ mode: 'open' })
  ui.innerHTML = `<style>
 *{box-sizing:border-box}
 dialog{width:min(1200px,97vw);max-width:none;max-height:97dvh;border:1px solid #46464b;background:#171719;color:#f9f7f1;border-radius:16px;padding:0;font:14px system-ui;overscroll-behavior:contain;color-scheme:dark}
 dialog::backdrop{background:#090910dc}
 header,footer,nav,label,.stats{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
 header,footer,.stats{padding:12px 18px;justify-content:space-between}
 b{font-size:16px}button{color:inherit;background:#28282b;border:1px solid #444448;font:600 13px system-ui;border-radius:9px;padding:10px 14px;cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none}
 button[aria-pressed=true],button:active{color:#131316;background:#ffbc53;border-color:#ffbc53}
 button:focus-visible,button:hover{border-color:#ffbc53}
 canvas{display:block;width:100%;height:clamp(270px,59dvh,690px);background:#ccd5df;touch-action:none;cursor:grab}
 canvas:active{cursor:grabbing}
 .stats{font:14px ui-monospace,monospace;letter-spacing:.04em;background:#0e0e11;color:#ffc267;min-height:44px}
 label,p{color:#c6c6cb;font-size:13px}input{accent-color:#ffbc53;width:108px}
 p{margin:0;padding:0 18px 14px;line-height:1.55}
 [hidden]{display:none}
 @media(max-width:760px){header,footer,.stats{padding:9px;gap:7px}nav{gap:4px}button{padding:9px 10px;font-size:12px}b{font-size:14px}canvas{height:43dvh;min-height:230px}.stats{font-size:12px}p{font-size:12px;padding:0 10px 10px}}
 </style>
 <dialog aria-label="${title} cockpit">
 <header><b>${title} / V${revision} · <span></span></b><nav aria-label="Cockpit view"><button data-view="0" aria-pressed="true">Driver</button><button data-view="1">Console</button><button data-view="2">Pedals</button></nav><nav><button id="vr" hidden>Enter VR</button><button id="reset">Reset</button><button id="close">Close</button></nav></header>
 <canvas aria-label="Drag the wheel to steer or swipe the gear lever"></canvas>
 <div class="stats"><output id="gear"></output><output id="speed"></output><output id="rpm"></output><output id="turn"></output></div>
 <footer><nav><button data-key="ArrowLeft" aria-label="Turn left">←</button><button data-key="ArrowRight" aria-label="Turn right">→</button><button id="down">Shift −</button><button id="up">Shift +</button></nav>
 <nav><button data-key="KeyC">Clutch</button><button data-key="ArrowDown">Brake</button><button data-key="ArrowUp">Throttle</button></nav>
 <label>Seat <input aria-label="Seat offset" type="range" min="-6" max="6" value="0"><output id="cm">0 cm</output></label></footer>
 <aside></aside><p role="status">Loading the cockpit…</p></dialog>`
  const $ = (s) => ui.querySelector(s)
  const dialog = $('dialog'),
    canvas = $('canvas'),
    help = $('p')
  $('header span').textContent = finish
  const events = new AbortController()
  const on = (o, k, fn) => o.addEventListener(k, fn, { signal: events.signal })
  let cleanup = () => {}
  dialog.addEventListener(
    'close',
    () => {
      events.abort()
      cleanup()
      host.remove()
    },
    { once: true },
  )
  $('#close').onclick = () => dialog.close()
  dialog.showModal()
  let renderer
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true })
    cleanup = () => renderer.dispose()
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const { scene: car } = await (typeof source === 'string'
      ? loader.loadAsync(source)
      : loader.parseAsync(source, ''))
    const free = () =>
      car.traverse((o) => {
        if (o.isMesh) {
          o.geometry.dispose()
          for (const v of Object.values(o.material)) if (v?.isTexture) v.dispose()
          o.material.dispose()
        }
      })
    if (!dialog.open) {
      free()
      return
    }
    await dress?.(car)
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(72, 1, 0.018, 80)
    const env = new RoomEnvironment(),
      pm = new T.PMREMGenerator(renderer),
      sky = pm.fromScene(env, 0.04)
    env.dispose()
    pm.dispose()
    scene.environment = sky.texture
    scene.environmentIntensity = 0.78
    scene.background = new T.Color(0xc4d0db)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7))
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.96
    const light = new T.DirectionalLight(0xffecd7, 1.2)
    light.position.set(1, 3, 1)
    scene.add(car, light, new T.HemisphereLight(0xf3f6ff, 0x887a70, 0.48))
    const find = (name) => car.getObjectByName(name)
    const eye = find('SOCKET_driver').position.clone(),
      wheel = find('NODE_SteeringWheel'),
      hand = Math.sign(eye.x) // 1 is left-hand drive
    const column = new T.Object3D()
    column.position.copy(wheel.position)
    column.quaternion.copy(wheel.quaternion)
    car.add(column)
    const sim = cockpitInput(),
      state = sim.state
    // [local axis, full travel in radians, rest angle before normalized input]
    const parts = {
      Throttle: ['x', -0.31, 0],
      Brake: ['x', -0.235, 0],
      Clutch: ['x', -0.35, 0],
      Tach: ['z', 4.46, -0.66],
      Speed: ['z', 4.46, -0.66],
      SteeringWheel: ['y', -3 * Math.PI, 1.5 * Math.PI],
      Steer_FL: ['y', -Math.PI / 3, Math.PI / 6],
      Steer_FR: ['y', -Math.PI / 3, Math.PI / 6],
      Shifter: ['x', 0.55, -0.275],
    }
    const spec = {}
    for (const [name, [axis, travel, zero]] of Object.entries(parts)) {
      const node = 'NODE_' + name
      find(node).rotateOnAxis(new T.Vector3().setComponent('xyz'.indexOf(axis), 1), zero)
      spec[name] = { node, kind: 'hinge', axis, travel }
    }
    const hinges = vehicleControls(spec)
    const applied = new Map()
    function setHinge(key, value) {
      if (applied.get(key) === value) return
      hinges.set(key, value)
      applied.set(key, value)
    }
    hinges.bind(car)
    let mode = 0,
      dirty = true,
      session = null,
      needsSeat = true
    const seat = () => eye.clone().add(new T.Vector3(0, 0, +$('input').value / 100))
    function frameView() {
      if (session) return
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.position.copy(seat())
      if (mode === 2) camera.position.set(hand * 0.385, 0.627, 0.045)
      const aim = [
        [hand * 0.18, 0.83, 0.39],
        [hand * 0.025, 0.721, 0.285],
        [hand * 0.366, 0.427, 0.67],
      ][mode]
      camera.lookAt(...aim)
      camera.fov = Math.min(
        113,
        Math.max(
          [71, 57, 44][mode],
          (2 * Math.atan([1.06, 0.7, 0.57][mode] / camera.aspect) * 180) / Math.PI,
        ),
      )
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      dirty = true
    }
    const observer = new ResizeObserver(frameView)
    observer.observe(canvas)
    const held = new Map(),
      pointers = new Map(),
      samples = new Map(),
      xrHands = new Map()
    function clear() {
      held.clear()
      pointers.clear()
      samples.clear()
      sim.move(samples)
      for (const hand of xrHands.values()) {
        hand.pressed = true
        hand.shifting = false
        hand.dot.visible = false
      }
    }
    const panel =
      initial &&
      mountPanel(
        $('aside'),
        (pose) => {
          applyParts(car, pose, true)
          dirty = true
        },
        initial,
        true,
      )
    function reset() {
      panel?.reset()
      clear()
      sim.reset()
      needsSeat = true
      dirty = true
      $('input').value = 0
      $('#cm').textContent = '0 cm'
      frameView()
    }
    $('#reset').onclick = reset
    $('input').oninput = () => {
      $('#cm').textContent = $('input').value + ' cm'
      needsSeat = true
      frameView()
    }
    for (const b of ui.querySelectorAll('[data-view]'))
      b.onclick = () => {
        clear()
        mode = Number(b.dataset.view)
        frameView()
        for (const other of ui.querySelectorAll('[data-view]'))
          other.setAttribute('aria-pressed', String(other === b))
      }
    $('#up').onclick = () => sim.shift(1)
    $('#down').onclick = () => sim.shift(-1)
    for (const btn of ui.querySelectorAll('[data-key]')) {
      btn.onpointerdown = (e) => {
        btn.setPointerCapture(e.pointerId)
        held.set(e.pointerId, btn.dataset.key)
      }
      btn.onlostpointercapture =
        btn.onpointerup =
        btn.onpointercancel =
          (e) => held.delete(e.pointerId)
    }
    on(window, 'blur', clear)
    on(document, 'visibilitychange', clear)
    on(window, 'keydown', (e) => {
      if (
        session ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        (ui.activeElement === $('input') && e.code.startsWith('Arrow'))
      )
        return
      if (
        !['KeyC', 'KeyE', 'KeyQ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(
          e.code,
        )
      )
        return
      e.preventDefault()
      if (!e.repeat && (e.code === 'KeyE' || e.code === 'KeyQ'))
        sim.shift(e.code === 'KeyE' ? 1 : -1)
      held.set(e.code, e.code)
    })
    on(window, 'keyup', (e) => held.delete(e.code))
    const ray = new T.Raycaster()
    function localPoint(p) {
      const v = column.worldToLocal(p.clone())
      return [v.x, -v.z, v.y]
    }
    function project(e) {
      const r = canvas.getBoundingClientRect()
      ray.setFromCamera(
        new T.Vector2(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          1 - ((e.clientY - r.top) / r.height) * 2,
        ),
        camera,
      )
      const plane = new T.Plane().setFromNormalAndCoplanarPoint(
        new T.Vector3(0, 1, 0).applyQuaternion(column.quaternion),
        column.position,
      )
      const p = ray.ray.intersectPlane(plane, new T.Vector3())
      return p ? localPoint(p) : null
    }
    canvas.onpointerdown = (e) => {
      const point = project(e),
        id = e.pointerId
      const knob = find('SOCKET_shift').getWorldPosition(new T.Vector3())
      if (ray.ray.distanceToPoint(knob) < 0.051) pointers.set(id, e.clientY)
      else if (point && sim.acquire(id, point)) samples.set(id, point)
      else return
      canvas.setPointerCapture(id)
    }
    canvas.onpointermove = (e) => {
      const id = e.pointerId
      if (pointers.has(id)) {
        const dy = e.clientY - pointers.get(id)
        if (Math.abs(dy) > 20) {
          sim.shift(Math.sign(dy))
          pointers.delete(id)
        }
      } else if (sim.holding(id)) {
        const point = project(e)
        if (point) samples.set(id, point)
        sim.move(samples)
      }
    }
    canvas.onlostpointercapture =
      canvas.onpointerup =
      canvas.onpointercancel =
        (e) => {
          const id = e.pointerId
          sim.release(id)
          samples.delete(id)
          pointers.delete(id)
        }
    const msg =
      'Drag the rim or use the arrow keys to steer, accelerate and brake. Hold C for clutch. Shift with Q / E or swipe the lever. This is a stationary control test.'
    help.textContent = msg
    frameView()
    const dotGeometry = new T.SphereGeometry(0.014, 12, 8)
    let space
    function exitVR() {
      clear()
      session = null
      space = null
      for (const h of xrHands.values()) {
        scene.remove(h.dot)
        h.dot.material.dispose()
      }
      xrHands.clear()
      car.position.set(0, 0, 0)
      car.rotation.set(0, 0, 0)
      car.updateMatrixWorld(true)
      renderer.xr.enabled = false
      if (dialog.open) {
        help.textContent = msg
        reset()
      }
    }
    const vr = $('#vr')
    const vrHelp = document.createElement('p')
    vrHelp.hidden = true
    vrHelp.textContent =
      'VR · Grip or pinch near the rim or lever. Use the left stick to steer and the triggers for brake and throttle. A and X shift, Y holds the clutch and B recenters.'
    help.after(vrHelp)
    if (navigator.xr)
      navigator.xr
        .isSessionSupported('immersive-vr')
        .then((ok) => (vr.hidden = vrHelp.hidden = !ok))
        .catch(() => {})
    vr.onclick = async () => {
      try {
        vr.disabled = true
        session = await navigator.xr.requestSession('immersive-vr', {
          optionalFeatures: ['hand-tracking'],
        })
        if (!dialog.open) {
          await session.end()
          return
        }
        clear()
        needsSeat = true
        camera.position.set(0, 0, 0)
        camera.quaternion.identity()
        camera.updateMatrixWorld()
        renderer.xr.enabled = true
        renderer.xr.setReferenceSpaceType('local')
        await renderer.xr.setSession(session)
        session.addEventListener('end', exitVR, { once: true })
        space = renderer.xr.getReferenceSpace()
        space.addEventListener('reset', () => {
          clear()
          needsSeat = true
        })
        session.addEventListener('visibilitychange', clear)
      } catch {
        if (session) await session.end().catch(() => {})
        exitVR()
        help.textContent = 'Unable to start VR. Use a compatible headset over HTTPS.'
      } finally {
        vr.disabled = false
      }
    }
    function track(frame, input) {
      const pose = space && frame.getViewerPose(space)
      if (!pose || session.visibilityState !== 'visible') {
        clear()
        return
      }
      if (needsSeat) {
        const q = pose.transform.orientation
        const dir = new T.Vector3(0, 0, -1).applyQuaternion(new T.Quaternion(q.x, q.y, q.z, q.w))
        const origin = seatOrigin(seat(), pose.transform.position, dir)
        car.rotation.y = origin.yaw
        car.position.set(origin.x, origin.y, origin.z)
        car.updateMatrixWorld(true)
        needsSeat = false
      }
      const seen = new Set()
      const knob = find('SOCKET_shift').getWorldPosition(new T.Vector3())
      for (const src of session.inputSources) {
        const gp = src.gamepad,
          right = src.handedness === 'right'
        let point, pressed
        if (src.hand) {
          const joint = (name) => frame.getJointPose(src.hand.get(name), space)?.transform.position
          const tip = joint('index-finger-tip'),
            thumb = joint('thumb-tip')
          if (tip && thumb) {
            point = new T.Vector3().copy(tip)
            pressed = point.distanceTo(thumb) < (xrHands.get(src)?.pressed ? 0.038 : 0.026)
            point.lerp(thumb, 0.5)
          }
        } else if (src.gripSpace && gp) {
          const grip = frame.getPose(src.gripSpace, space)
          if (grip) point = new T.Vector3().copy(grip.transform.position)
          pressed = !!gp.buttons[1]?.pressed
        }
        if (!point) continue
        seen.add(src)
        if (!xrHands.has(src)) {
          const dot = new T.Mesh(dotGeometry, new T.MeshBasicMaterial())
          scene.add(dot)
          xrHands.set(src, { dot, pressed: false })
        }
        const h = xrHands.get(src)
        h.dot.visible = true
        h.dot.position.copy(point)
        const local = localPoint(point),
          z = car.worldToLocal(point.clone()).z
        const nearLever = knob.distanceTo(point) < 0.082
        if (pressed && !h.pressed) {
          if (nearLever) {
            h.shifting = true
            h.z = z
          } else sim.acquire(src, local)
        }
        if (!pressed) {
          sim.release(src)
          h.shifting = false
        }
        if (h.shifting && Math.abs(z - h.z) > 0.042) {
          sim.shift(Math.sign(h.z - z))
          h.shifting = false
        }
        h.pressed = pressed
        if (sim.holding(src)) samples.set(src, local)
        else samples.delete(src)
        h.dot.material.color.setHex(
          h.shifting || sim.holding(src)
            ? 0xffa025
            : nearLever ||
                (Math.abs(local[2]) < 0.075 &&
                  Math.abs(Math.hypot(local[0], local[1]) - 0.171) < 0.055)
              ? 0x58ebec
              : 0xaaaaaa,
        )
        if (!gp || src.hand) continue
        input[right ? 'throttle' : 'brake'] = gp.buttons[0]?.value || 0
        if (!right && Math.abs(gp.axes[2] || 0) > 0.12) input.steer = gp.axes[2]
        const a = gp.buttons[4]?.pressed,
          b = gp.buttons[5]?.pressed
        if (a && !h.a) sim.shift(right ? 1 : -1)
        if (b && right && !h.b) {
          needsSeat = true
          clear()
        }
        if (b && !right) input.clutch = 1
        h.a = a
        h.b = b
      }
      for (const [src, h] of xrHands)
        if (!seen.has(src)) {
          h.dot.visible = false
          h.pressed = true
          h.shifting = false
          sim.release(src)
          samples.delete(src)
          if (!Array.from(session.inputSources).includes(src)) {
            scene.remove(h.dot)
            h.dot.material.dispose()
            xrHands.delete(src)
          }
        }
      sim.move(samples)
    }
    let last = 0,
      previous = ''
    renderer.setAnimationLoop((time, frame) => {
      const keys = new Set(held.values())
      const input = {
        steer: Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')),
        throttle: +keys.has('ArrowUp'),
        clutch: +keys.has('KeyC'),
        brake: +keys.has('ArrowDown'),
      }
      if (session && frame) track(frame, input)
      sim.step((time - last) / 1000, input)
      last = time
      const s = state
      const signature = [
        s.turn,
        s.gear,
        s.lever,
        s.throttle,
        s.brake,
        s.clutch,
        s.speed,
        s.rpm,
        ...keys,
      ]
        .map((v) => (typeof v === 'number' ? v.toFixed(4) : v))
        .join(',')
      if (!dirty && !session && signature === previous) return
      dirty = false
      previous = signature
      const turn = (1 + s.turn) / 2
      for (const name of ['SteeringWheel', 'Steer_FL', 'Steer_FR']) setHinge(name, turn)
      setHinge('Speed', s.speed / 240)
      setHinge('Tach', s.rpm / 8000)
      setHinge('Throttle', s.throttle)
      setHinge('Brake', s.brake)
      setHinge('Clutch', s.clutch)
      setHinge('Shifter', (1 - s.lever) / 2)
      if (!session) {
        $('#gear').textContent = 'GEAR ' + (s.gear || 'N')
        $('#speed').textContent = Math.round(s.speed) + ' km/h'
        $('#rpm').textContent = Math.round(s.rpm) + ' rpm'
        $('#turn').textContent = Math.round(s.turn * 30) + '° steer'
        for (const b of ui.querySelectorAll('[data-key]'))
          b.setAttribute('aria-pressed', String(keys.has(b.dataset.key)))
      }
      renderer.render(scene, camera)
    })
    cleanup = () => {
      panel?.dispose()
      renderer.setAnimationLoop(null)
      if (session) session.end().catch(() => {})
      observer.disconnect()
      hinges.unbind()
      dotGeometry.dispose()
      free()
      sky.dispose()
      renderer.dispose()
    }
  } catch (e) {
    help.textContent = 'Cockpit unavailable. Check WebGL support and the model file.'
    console.error(e)
  }
}
