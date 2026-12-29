import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { applyParts } from './mechanics.mjs'
import { course, createRun, detail, levels } from './quest-run.mjs'

export async function openQuestTest(finish, sources) {
  const host = document.createElement('div')
  document.body.append(host)
  const ui = host.attachShadow({ mode: 'open' })
  ui.innerHTML = `<style>
 *{box-sizing:border-box}
 dialog{color-scheme:dark;background:#161619;color:#eeeae2;padding:0;border:1px solid #454549;border-radius:16px;width:min(940px,96vw);max-width:none;max-height:96dvh;overflow:auto;overscroll-behavior:contain;font:14px/1.45 system-ui}
 dialog::backdrop{background:#080810cc}
 header,section,footer{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:13px 18px}
 header{justify-content:space-between}header b{font-size:18px;letter-spacing:-.5px}
 button,select,input{background:#26262b;border:1px solid #48484c;padding:9px 12px;border-radius:8px;font:600 13px system-ui;color:inherit}
 input{width:138px}label{display:flex;align-items:center;gap:6px}button,select{cursor:pointer}button:hover{border-color:#ffbf61}button:disabled{opacity:.46;cursor:default}
 #start,#save{background:#ffbc58;color:#17171a}
 #stage{position:relative;background:#282a30}canvas{display:block;width:100%;height:clamp(190px,38vh,450px)}
 output{position:absolute;bottom:10px;left:14px;font:12px monospace;border-radius:6px;background:#151519dc;padding:8px 10px;color:#ffce81}
 p{margin:0 18px 12px;color:#d6d6dc}footer{border-top:1px solid #303039}
 details{padding:0 18px 14px}summary{cursor:pointer;color:#ffca77}
 #notes{display:grid;grid-template-columns:repeat(auto-fit,minmax(248px,1fr));gap:8px;margin-top:12px}
 #notes label{justify-content:space-between}#notes select{padding:6px}
 [hidden]{display:none}
 @media(max-width:600px){header,section,footer{padding:10px;gap:7px}header b{font-size:15px}button,select,input{font-size:12px;padding:8px}p{margin:0 10px 10px}input{width:112px}}
 </style>
 <dialog aria-label="Challenger V6 validation">
 <header><b>Challenger V6 · <span></span></b><button id="close">Close</button></header>
 <div id="stage"><canvas></canvas><output>Loading three detail levels…</output></div>
 <section><label>Cars <select id="cars"><option value="1">1</option><option value="4">4</option></select></label>
 <label>Headset <input maxlength="50" placeholder="Quest model"></label>
 <button id="preview" disabled>Preview 15 s</button><button id="start" disabled>Start VR test</button><button id="stop" hidden>Stop</button></section>
 <p id="status" role="status">Loading…</p>
 <p id="help">Stay in place as the cars move away and return. VR includes a 10 s warm-up and a 2 min run. Exit VR at any time to stop.</p>
 <details><summary>Record observations</summary><div id="notes"></div></details>
 <footer><button id="save" disabled>Save JSON</button><small>Local only. Browser previews cannot verify headset performance.</small></footer>
 </dialog>`
  const $ = (s) => ui.querySelector(s),
    dialog = $('dialog'),
    canvas = $('canvas'),
    out = $('output'),
    status = $('#status'),
    device = $('input'),
    cars = $('#cars')
  $('header span').textContent = finish
  for (const name of [
    'Wheel continuity',
    'Window transitions',
    'Livery clarity',
    'Cockpit reach',
    'Grip and release',
    'Recenter',
    'Seated comfort',
    'Input tracking',
  ]) {
    const label = document.createElement('label'),
      field = document.createElement('select')
    label.textContent = name
    field.name = name
    for (const item of ['Untested', 'Pass', 'Issue']) field.add(new Option(item))
    label.append(field)
    $('#notes').append(label)
  }
  let renderer,
    sky,
    scene,
    session,
    disposed = false,
    capable = false,
    run,
    report,
    space,
    anchored = false,
    lastSample = -Infinity
  const view = new T.PerspectiveCamera(56, 1, 0.04, 110),
    root = new T.Group(),
    eye = new T.Vector3(),
    localEye = new T.Vector3()
  const assets = [],
    fleet = []
  function release(obj) {
    obj.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose()
        for (const mat of [o.material].flat()) {
          mat.map?.dispose()
          mat.dispose()
        }
      }
    })
  }
  function close() {
    if (disposed) return
    disposed = true
    renderer?.setAnimationLoop(null)
    session?.end().catch(() => {})
    window.removeEventListener('resize', resize)
    document.removeEventListener('visibilitychange', pause)
    if (scene) release(scene)
    for (const car of assets) release(car)
    sky?.dispose()
    renderer?.dispose()
    host.remove()
  }
  function pause() {
    run?.pause()
  }
  $('#close').onclick = () => dialog.close()
  dialog.addEventListener('close', close, { once: true })
  dialog.showModal()
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.xr.enabled = true
    scene = new T.Scene()
    scene.background = new T.Color(0xc5cddd)
    scene.fog = new T.Fog(0xc5cddd, 25, 82)
    const pmrem = new T.PMREMGenerator(renderer),
      room = new RoomEnvironment()
    sky = pmrem.fromScene(room, 0.04)
    scene.environment = sky.texture
    room.dispose()
    pmrem.dispose()
    const sun = new T.DirectionalLight(0xfff5e1, 1.7)
    sun.position.set(-5, 9, 5)
    scene.add(root, sun, new T.HemisphereLight(0xffffff, 0x858495, 0.7))
    function plane(w, h, color, x, y, z) {
      const mesh = new T.Mesh(
        new T.PlaneGeometry(w, h),
        new T.MeshStandardMaterial({ color, roughness: 0.88 }),
      )
      mesh.rotation.x = -Math.PI / 2
      mesh.position.set(x, y, z)
      root.add(mesh)
      return mesh
    }
    plane(170, 160, 0x505764, 0, -0.01, -28)
    for (const side of [-1, 1]) plane(0.115, 94, 0xe4ba74, side * 5.9, -0.004, -36)
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    await Promise.all(
      sources.map(async (source, i) => {
        const gltf =
          typeof source === 'string'
            ? await loader.loadAsync(source)
            : await loader.parseAsync(source, '')
        if (disposed) {
          release(gltf.scene)
          return
        }
        assets[i] = gltf.scene
      }),
    )
    if (disposed) return
    for (const [x, gap] of [
      [-1.32, 0],
      [1.32, 0],
      [-4.65, 2.35],
      [4.65, 2.35],
    ]) {
      const group = new T.Group()
      root.add(group)
      const shade = plane(2.05, 4.9, 0x21242a, 0, 0, 0)
      group.add(shade)
      const models = assets.map((asset) => {
        const model = asset.clone(true)
        applyParts(model, { lamps: 1 })
        const wheels = ['FL', 'FR', 'RL', 'RR'].map((k) => model.getObjectByName('NODE_Wheel_' + k))
        if (wheels.some((w) => !w)) throw Error('Missing wheel pivot')
        group.add(model)
        return { model, wheels }
      })
      fleet.push({ group, x, gap, models, index: -1 })
    }
    capable = !!(await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false))
    if (disposed) return
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', pause)
    resize()
    cars.onchange = resize
    $('#preview').disabled = false
    $('#start').disabled = !capable
    status.textContent = capable
      ? 'Ready. Enter the headset model to start VR.'
      : 'WebXR unavailable here. Use a compatible headset over HTTPS for the VR test.'
  } catch (e) {
    status.textContent = 'Unable to load the test. ' + e.message
    out.textContent = 'Test unavailable'
    return
  }
  function resize() {
    if (disposed || session) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    view.aspect = w / h
    view.fov = Math.max(56, (2 * Math.atan(0.77 / view.aspect) * 180) / Math.PI)
    view.updateProjectionMatrix()
    renderer.setSize(w, h, false)
    view.position.set(0, 1.65, 0)
    view.lookAt(0, 0.85, -6)
    if (!run) render(0, false)
  }
  function render(ms, record) {
    const count = Number(cars.value),
      position = session
        ? ms < run.warmup
          ? course(ms / 1000, run.warmup / 1000)
          : course((ms - run.warmup) / 1000)
        : course(ms / 1000, 15)
    localEye.copy(session ? eye : view.position)
    root.worldToLocal(localEye)
    fleet.forEach((car, i) => {
      car.group.visible = i < count
      if (!car.group.visible) return
      const x = count === 1 ? 0 : car.x
      car.group.position.set(x, 0, -position.distance - car.gap)
      const distance = Math.hypot(
        localEye.x - x,
        localEye.y - 0.74,
        localEye.z - car.group.position.z,
      )
      const index = detail(distance, car.index)
      if (record && car.index !== -1 && index !== car.index)
        run.changes.push({
          car: i,
          ms,
          from: levels[car.index],
          to: levels[index],
          meters: +distance.toFixed(3),
        })
      car.index = index
      car.models.forEach(({ model }, j) => (model.visible = j === index))
      for (const wheel of car.models[index].wheels) wheel.rotation.x = position.angle
    })
    renderer.render(scene, view)
    if (!session)
      out.textContent =
        levels[fleet[0].index] +
        ' · ' +
        position.distance.toFixed(1) +
        ' m · ' +
        count +
        (count === 1 ? ' car' : ' cars') +
        (record ? ' · ' + Math.floor(ms / 1000) + ' s' : '')
    if (record && ms - lastSample >= 1000) {
      run.loads.push({
        ms,
        levels: fleet.slice(0, count).map((car) => levels[car.index]),
        draws: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      })
      lastSample = ms
    }
  }
  function controls(running) {
    $('#start').disabled = running || !capable
    $('#preview').disabled = device.disabled = cars.disabled = running
    $('#stop').hidden = !running
    $('#save').disabled = running || !report
  }
  function done() {
    if (!run || disposed) return
    renderer.setAnimationLoop(null)
    report = run.snapshot()
    const s = report.summary
    const label =
      report.mode === 'browser-preview'
        ? 'Browser preview'
        : report.sustained
          ? 'VR run'
          : 'VR run · repeat required'
    status.textContent =
      label +
      ' · ' +
      (report.complete ? 'finished' : 'stopped') +
      ' · ' +
      report.transitions.length +
      ' switches' +
      (s
        ? ' · median ' + s.medianMs.toFixed(2) + ' ms · p95 ' + s.p95Ms.toFixed(2) + ' ms'
        : ' · no samples')
    run = null
    session = null
    space = null
    controls(false)
    root.position.set(0, 0, 0)
    root.rotation.y = 0
    view.quaternion.identity()
    resize()
  }
  function stop() {
    if (session) {
      renderer.setAnimationLoop(null)
      session.end().catch(done)
    } else done()
  }
  function frame(time, xrFrame) {
    if (!run || disposed) return
    if (session) {
      const pose = xrFrame?.getViewerPose(space)
      if (!pose || session.visibilityState !== 'visible') {
        pause()
        return
      }
      const { position, orientation } = pose.transform
      eye.copy(position)
      if (!anchored) {
        const forward = new T.Vector3(0, 0, -1).applyQuaternion(orientation)
        root.position.set(eye.x, 0, eye.z)
        root.rotation.y = Math.atan2(-forward.x, -forward.z)
        anchored = true
      }
    } else if (document.hidden) {
      pause()
      return
    }
    const t = run.step(time, session?.frameRate)
    // A slow final frame must land on the end of the route, without trimming its timing.
    render(Math.min(t, run.duration + run.warmup), true)
    if (t >= run.duration + run.warmup) stop()
  }
  async function start(immersive) {
    if (run) return
    if (immersive && !device.value.trim()) {
      status.textContent = 'Enter the headset model before starting.'
      device.focus()
      return
    }
    controls(true)
    try {
      if (immersive) {
        session = await navigator.xr.requestSession('immersive-vr', {
          requiredFeatures: ['local-floor'],
        })
        if (disposed) {
          await session.end()
          return
        }
        renderer.xr.setReferenceSpaceType('local-floor')
        view.position.set(0, 0, 0)
        view.quaternion.identity()
        await renderer.xr.setSession(session)
        space = renderer.xr.getReferenceSpace()
        if (!space) throw Error('No floor reference space.')
        session.addEventListener('end', done, { once: true })
        session.addEventListener('visibilitychange', pause)
        space.addEventListener('reset', () => {
          anchored = false
          pause()
        })
      }
      anchored = false
      lastSample = -Infinity
      for (const field of ui.querySelectorAll('#notes select')) field.selectedIndex = 0
      for (const car of fleet) car.index = -1
      run = createRun({
        immersive,
        cars: Number(cars.value),
        finish,
        hz: session?.frameRate,
        device: device.value.trim(),
        source: typeof sources[0] === 'string' ? 'website' : 'offline',
      })
      status.textContent = immersive
        ? 'VR test in progress.'
        : 'Browser preview running. These timings describe this browser only.'
      renderer.setAnimationLoop(frame)
    } catch (e) {
      await session?.end().catch(() => {})
      session = null
      controls(false)
      resize()
      status.textContent = 'Unable to start the test. ' + e.message
    }
  }
  $('#preview').onclick = () => start(false)
  $('#start').onclick = () => start(true)
  $('#stop').onclick = stop
  $('#save').onclick = () => {
    if (!report) return
    const notes = Object.fromEntries(
      Array.from(ui.querySelectorAll('#notes select'), (f) => [f.name, f.value]),
    )
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ ...report, observations: notes }, null, 2)], {
        type: 'application/json',
      }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = 'Challenger-V6-' + report.mode + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
}
