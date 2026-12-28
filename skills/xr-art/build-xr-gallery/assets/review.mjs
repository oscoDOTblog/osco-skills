import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const byId = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const renderer = new T.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = T.ACESFilmicToneMapping;
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(38, 1, .01, 500);
const controls = new OrbitControls(camera, canvas);
const room = new RoomEnvironment();
const pmrem = new T.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(room).texture;
room.dispose();
pmrem.dispose();
const light = new T.DirectionalLight(0xffeed9, 2);
light.position.set(3, 5, 4);
scene.add(light);
const files = byId('files'), left = byId('left'), right = byId('right');
const status = byId('status'), angle = byId('angle'), dusk = byId('dusk');
const models = [];
const manager = new T.LoadingManager();
manager.setURLModifier(url => {
  if (!/^(blob:|data:)/i.test(url)) throw Error('External resources disabled');
  return url;
});
const loader = new GLTFLoader(manager);

function draw() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const split = right.value !== '';
  const stacked = split && w < h;
  const width = split && !stacked ? Math.floor(w / 2) : w;
  const height = stacked ? Math.floor(h / 2) : h;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  const night = dusk.checked;
  scene.background = new T.Color(night ? 0x252237 : 0x414548);
  light.color.setHex(night ? 0xff925f : 0xffeed9);
  scene.environmentIntensity = night ? .38 : 1;
  const selected = split ? [left.value, right.value] : [left.value];
  renderer.setScissorTest(true);
  selected.forEach((id, i) => {
    const x = stacked ? 0 : i * width, y = stacked && !i ? h - height : 0;
    renderer.setViewport(x, y, width, height);
    renderer.setScissor(x, y, width, height);
    models.forEach((m, j) => { m.visible = String(j) === id; });
    renderer.render(scene, camera);
  });
  renderer.setScissorTest(false);
}

function fit() {
  if (!models.length) return;
  const bounds = new T.Box3();
  for (const m of models) bounds.expandByObject(m);
  const { center, radius } = bounds.getBoundingSphere(new T.Sphere());
  const direction = [[1,.46,1], [1,0,0], [-1,0,0], [0,0,-1], [0,1,.0001]][angle.selectedIndex];
  const half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.min(1, camera.aspect));
  const distance = Math.max(.01, radius) * 1.1 / Math.sin(half);
  camera.near = distance / 2000;
  camera.far = distance * 100;
  camera.position.set(...direction).normalize().multiplyScalar(distance).add(center);
  controls.target.copy(center);
  controls.update();
  draw();
}

function clear() {
  for (const model of models) {
    scene.remove(model);
    model.traverse(o => {
      o.geometry?.dispose();
      for (const mat of [o.material].flat().filter(Boolean)) {
        for (const value of Object.values(mat)) if (value?.isTexture) value.dispose();
        mat.dispose();
      }
    });
  }
  models.length = left.length = 0;
  right.length = 1;
}

files.onchange = async () => {
  if (!files.files.length) return;
  files.disabled = true;
  clear();
  const failed = [];
  for (const file of Array.from(files.files)) {
    status.textContent = 'Loading ' + file.name;
    try {
      const {scene: model} = await loader.parseAsync(await file.arrayBuffer(), '');
      const id = String(models.length);
      models.push(model);
      scene.add(model);
      for (const select of [left, right]) select.add(new Option(file.name, id));
    } catch (error) {
      failed.push(file.name);
      console.error(error);
    }
  }
  if (models.length > 1) right.value = '1';
  status.textContent = failed.length ? 'Could not open ' + failed.join(', ') :
    models.length + ' loaded · drag to orbit · scroll to zoom';
  files.disabled = false;
  files.value = '';
  draw();
  fit();
};
controls.addEventListener('change', draw);
left.onchange = right.onchange = dusk.onchange = draw;
angle.onchange = byId('fit').onclick = fit;
new ResizeObserver(() => {
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  draw();
}).observe(canvas.parentNode);
