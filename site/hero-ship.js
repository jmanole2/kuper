// Scroll-driven 3D hero: the procedural container ship sails in at sunset, the camera
// climbs to the top-down view of the reference photo while a wireframe "digital twin"
// lights up at night. Progress comes from window.__heroP (set by main.js).
import * as THREE from './ship/vendor/three.module.min.js';
import { createContainerShipModel, SHIP } from './ship/ship.js';

const canvas = document.getElementById('heroShip');
const heroEl = document.getElementById('hero');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (err) {
  canvas.remove();               // no WebGL: the 2D sky and the headlines still work
  throw err;
}
renderer.setPixelRatio(Math.min(1.75, devicePixelRatio));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 1, 3000);

// ---- lights (day -> night) ----
const hemi = new THREE.HemisphereLight(0xdfeeff, 0x223038, 1.3);
const sun = new THREE.DirectionalLight(0xffe2bc, 2.8);
sun.position.set(90, 60, -120);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 500 });
sun.shadow.bias = -0.0004;
scene.add(hemi, sun, sun.target);

// ---- sea: large plane, fades out at the edges into the 2D sky behind ----
function canvasTexture(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); return t;
}
const waterNormal = (() => {
  const S = 256, h = new Float32Array(S * S);
  const waves = Array.from({ length: 14 }, (_, i) => ({ kx: Math.round(Math.cos(i * 2.39) * (2 + i)), ky: Math.round(Math.sin(i * 2.39) * (2 + i)), a: 1 / (1 + i * 0.6), ph: i * 1.7 }));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0; for (const w of waves) v += w.a * Math.sin(((w.kx * x + w.ky * y) / S) * Math.PI * 2 + w.ph);
    h[y * S + x] = v;
  }
  return canvasTexture(S, (ctx) => {
    const img = ctx.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = h[y * S + (x + 1) % S] - h[y * S + (x - 1 + S) % S], dy = h[((y + 1) % S) * S + x] - h[((y - 1 + S) % S) * S + x];
      const n = new THREE.Vector3(-dx, -dy, 2.2).normalize(), i = (y * S + x) * 4;
      img.data[i] = (n.x * 0.5 + 0.5) * 255; img.data[i + 1] = (n.y * 0.5 + 0.5) * 255; img.data[i + 2] = (n.z * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  });
})();
waterNormal.wrapS = waterNormal.wrapT = THREE.RepeatWrapping;
waterNormal.repeat.set(60, 60);
const seaFade = canvasTexture(256, (ctx, s) => {
  const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.18, s / 2, s / 2, s / 2);
  g.addColorStop(0, '#fff'); g.addColorStop(1, '#000');
  ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
});
const seaMat = new THREE.MeshStandardMaterial({ color: 0x0f4d66, roughness: 0.32, metalness: 0.15, normalMap: waterNormal, normalScale: new THREE.Vector2(0.35, 0.35), alphaMap: seaFade, transparent: true, depthWrite: true });
const sea = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), seaMat);
sea.rotation.x = -Math.PI / 2; sea.position.y = SHIP.waterY; sea.receiveShadow = true;
scene.add(sea);

// ---- ship + wake ----
const ship = createContainerShipModel();
scene.add(ship);

const wakeTex = canvasTexture(256, (ctx, s) => {
  // V-shaped foam trail: bright near the stern, breaking up and spreading aft
  ctx.clearRect(0, 0, s, s);
  let seed = 3; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) {
    const v = r(), spread = 0.1 + v * 0.42, side = r() < 0.5 ? -1 : 1;
    const centre = r() < 0.35;                               // churned water straight behind the propeller
    const x = s / 2 + (centre ? (r() - 0.5) * s * (0.06 + v * 0.12) : side * spread * s * (0.85 + r() * 0.3) * 0.5);
    const y = v * s, a = (1 - v) * (centre ? 0.5 : 0.35) * r();
    ctx.fillStyle = `rgba(235,248,255,${a})`;
    ctx.beginPath(); ctx.arc(x, y, 1 + r() * 3.5 * (1 - v * 0.5), 0, 6.28); ctx.fill();
  }
});
const wake = new THREE.Mesh(new THREE.PlaneGeometry(70, 150), new THREE.MeshBasicMaterial({ map: wakeTex, transparent: true, depthWrite: false, opacity: 0.85 }));
wake.rotation.x = -Math.PI / 2; wake.position.set(0, SHIP.waterY + 0.08, SHIP.sternZ + 73);
ship.add(wake);
const bowWave = new THREE.Mesh(new THREE.PlaneGeometry(40, 90), new THREE.MeshBasicMaterial({ map: wakeTex, transparent: true, depthWrite: false, opacity: 0.55 }));
bowWave.rotation.x = -Math.PI / 2; bowWave.position.set(0, SHIP.waterY + 0.06, SHIP.bowZ + 40);
ship.add(bowWave);

// ---- wireframe "digital twin": every edge of the model as one LineSegments ----
function buildTwin(root) {
  root.updateMatrixWorld(true);
  const pos = [], m = new THREE.Matrix4(), v = new THREE.Vector3();
  const push = (geo, matrix) => {
    const a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(matrix); pos.push(v.x, v.y, v.z); }
  };
  root.traverse(o => {
    if (!o.isMesh || o === wake || o === bowWave) return;
    const edges = new THREE.EdgesGeometry(o.geometry, 24);
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); push(edges, m.premultiply(o.matrixWorld)); }
    } else push(edges, o.matrixWorld);
    edges.dispose();
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, depthTest: false, blending: THREE.AdditiveBlending }));
  // sparkle points on a subset of the vertices
  const pts = []; for (let i = 0; i < pos.length; i += 3 * 7) pts.push(pos[i], pos[i + 1], pos[i + 2]);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const points = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthTest: false, blending: THREE.AdditiveBlending }));
  lines.renderOrder = points.renderOrder = 10;
  const group = new THREE.Group(); group.add(lines, points);
  return { group, lines, points };
}
const twin = buildTwin(ship);
ship.add(twin.group);

// ---- camera path (progress -> camera) ----
const UP_Y = new THREE.Vector3(0, 1, 0), UP_TOP = new THREE.Vector3(0, 0, -1);
const KEYS = [
  { p: 0.00, pos: [150, 3.5, 24], target: [0, 7, 0], up: 0 },   // low side view at the waterline
  { p: 0.22, pos: [128, 12, -6], target: [0, 6, 0], up: 0 },
  { p: 0.42, pos: [96, 92, -78], target: [0, 0, -4], up: 0 },   // 3/4 from above
  { p: 0.62, pos: [0.01, 235, 0], target: [0, 0, 0], up: 1 },   // straight down, like the photo
  { p: 1.00, pos: [0.01, 300, 0], target: [0, 0, 0], up: 1 },
];
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tgt = new THREE.Vector3(), up = new THREE.Vector3();
function placeCamera(p, distScale) {
  let i = 0; while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = smooth(clamp((p - a.p) / (b.p - a.p)));
  tmpA.fromArray(a.pos).lerp(tmpB.fromArray(b.pos), t);
  tgt.fromArray(a.target).lerp(tmpB.fromArray(b.target), t);
  camera.position.copy(tgt).add(tmpA.sub(tgt).multiplyScalar(distScale));
  up.copy(UP_Y).lerp(UP_TOP, lerp(a.up, b.up, t)).normalize();
  camera.up.copy(up);
  camera.lookAt(tgt);
}

const seaDay = new THREE.Color(0x15607c), seaNight = new THREE.Color(0x031018), hemiDay = new THREE.Color(0xdfeeff), hemiNight = new THREE.Color(0x6f86b8);
let W = 0, H = 0, distScale = 1;
function resize() {
  W = canvas.clientWidth; H = canvas.clientHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H; camera.updateProjectionMatrix();
  distScale = Math.max(1, 1.25 / camera.aspect);   // portrait phones: back away so the whole ship fits
}
addEventListener('resize', resize);
resize();

function render(now) {
  requestAnimationFrame(render);
  if (heroEl.getBoundingClientRect().bottom <= 0) return;
  const p = window.__heroP || 0, t = reduced ? 0 : now / 1000;
  const dusk = smooth(clamp((p - 0.24) / 0.22));

  // the ship sails in from the left, then keeps steaming ahead (up the screen once seen from above)
  ship.position.z = lerp(105, 0, smooth(clamp(p / 0.24))) - smooth(clamp((p - 0.72) / 0.28)) * 70;
  ship.position.y = Math.sin(t * 0.7) * 0.18;
  ship.rotation.z = Math.sin(t * 0.55) * 0.008;
  ship.rotation.x = Math.sin(t * 0.43) * 0.004;
  waterNormal.offset.set(t * 0.004, t * 0.006);

  // day -> night
  seaMat.color.copy(seaDay).lerp(seaNight, dusk);
  hemi.intensity = lerp(1.3, 0.45, dusk); hemi.color.copy(hemiDay).lerp(hemiNight, dusk);
  sun.intensity = lerp(2.8, 0.25, dusk);
  renderer.toneMappingExposure = lerp(1.05, 1.25, dusk);
  sun.target.position.copy(ship.position);
  sun.position.set(ship.position.x + 90, 60, ship.position.z - 120);

  // digital twin glows at night, then fades before the last headline
  const twinA = smooth(clamp((p - 0.27) / 0.14)) * (1 - smooth(clamp((p - 0.7) / 0.12)));
  twin.lines.material.opacity = 0.55 * twinA;
  twin.points.material.opacity = (0.6 + 0.4 * Math.sin(t * 3)) * twinA;
  twin.group.visible = twinA > 0.01;

  placeCamera(p, distScale);
  renderer.render(scene, camera);
}
requestAnimationFrame(render);
