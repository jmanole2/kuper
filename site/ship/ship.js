// Procedural container ship, rebuilt in code from a top-down reference photo.
// No mesh files and no textures from the photo: hull, deck, cargo and superstructure
// are generated geometry. Only the top colour of each container stack was sampled
// from the reference (one median colour per cell in a 11 bays x 10 rows grid).
// Units are metres. +Y up, bow toward -Z, port side at -X.
import * as THREE from './vendor/three.module.min.js';

// ---- reference measurements (from the 626 px photo, ~0.333 m per px) -------------
export const SHIP = {
  bowZ: -56,          // stem tip at deck level
  cargoStartZ: -38,   // first bay
  cargoEndZ: 38,      // last bay
  sternZ: 57,         // transom
  halfBeam: 13.2,
  keelY: -8.5,
  waterY: -5.0,
  deckY: 0,
  bays: 11,
  rows: 10,
  box: { l: 6.06, w: 2.44, h: 2.59 },   // ISO 20 ft container
};

// Median top colour per container cell, bay 0 = bow, row 0 = port side.
export const TOP_COLOURS = [
  ['d06e5c','fcbb60','c66855','ed9b55','bd4958','bc6975','56b5bb','8298a6','c2686c','6a566f'],
  ['c86778','a64a5e','c99089','a8ad82','b34f63','b95f76','c15e71','c16c69','969d78','8c6c79'],
  ['926b76','928186','7c9faa','7c96a2','9e9294','21182f','552d45','51354e','233559','2c3257'],
  ['ccc9c3','d78e4c','88b0b5','8db2b8','d7867c','be475c','bf4e67','a1929e','398993','dfb969'],
  ['ae5b56','f6c43f','efba38','cfba77','71c1c9','44b5c3','b7ced4','768d9d','b96369','3b223c'],
  ['c39794','d17759','c67358','868e77','207a9b','728691','7a404c','723c4d','663445','642b43'],
  ['f7ab43','d98f6e','8fbcbe','51a7b5','473253','d68756','a75e68','6cb9c1','7db5bc','3d2b42'],
  ['5b8c94','a4acb0','431e3d','2f1c35','321e39','742547','3a768b','2f5e8d','695675','8a1842'],
  ['9e3c44','f9c139','e16842','d76266','c95356','eb775f','d1214c','da2651','581635','cb394f'],
  ['a05e6d','72c0ca','a2c1c8','e2e3d9','e1d9d6','ced1c3','3588a0','44a2b5','282440','292339'],
  ['eb9764','b93e57','6d7d8f','3889a1','6d8e94','de8649','6c4148','b14e62','153c65','3b2a47'],
];

const PAL = {
  hullTop: 0x1d3550, bootTop: 0x16181a, antifoul: 0x9a2f2b,
  deckFore: 0x7d9799, deckAft: 0x4d9fb5, hatch: 0x3c474c, steel: 0x8e979b,
  rust: 0x7b3524, white: 0xf1f1ec, glass: 0x1c2b33, funnel: 0x23465f,
};

// deterministic PRNG (mulberry32)
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// half-beam of the deck outline at station z
export function halfBeamAt(z) {
  const { bowZ, cargoStartZ, sternZ, halfBeam: B } = SHIP;
  if (z <= bowZ) return 0;
  if (z < cargoStartZ) {
    const t = (cargoStartZ - z) / (cargoStartZ - bowZ);      // 0 at shoulder, 1 at stem
    return B * Math.pow(1 - Math.pow(t, 2.1), 0.62);
  }
  if (z > 40) { const t = (z - 40) / (sternZ - 40); return B * (1 - 0.1 * t * t); }
  return B;
}

// ---------------------------------------------------------------------------------
// Hull: lofted cross-sections. Each section runs deck edge -> side -> bilge -> keel
// centre; the stem is raked (keel ends aft of the deck tip) and the deck has sheer.
function buildHull() {
  const { bowZ, sternZ, keelY, deckY, waterY } = SHIP;
  const ST = 90, PR = 14;                       // stations, points per half-section
  const pos = [], col = [], idx = [];
  const cTop = new THREE.Color(PAL.hullTop), cBoot = new THREE.Color(PAL.bootTop), cRed = new THREE.Color(PAL.antifoul);
  const rake = 7;                               // keel tip sits 7 m aft of the stem tip
  const sheer = z => deckY + Math.max(0, (-30 - z) / 26) ** 2 * 2.2;

  for (let i = 0; i <= ST; i++) {
    const zDeck = bowZ + (sternZ - bowZ) * (i / ST);
    for (let side = -1; side <= 1; side += 2) {
      for (let j = 0; j <= PR; j++) {
        const h = 1 - j / PR;                   // 1 = deck edge, 0 = keel
        const yTop = sheer(zDeck);
        const y = keelY + (yTop - keelY) * h;
        // stations near the bow shift aft as they go down (raked stem)
        const zEff = zDeck - rake * (1 - h) * Math.max(0, 1 - (zDeck - bowZ) / 30);
        let hb = halfBeamAt(zEff);
        // bilge: round the lower 30 % of the section, flat bottom
        if (h < 0.3) { const u = h / 0.3; hb *= 0.55 + 0.45 * Math.sqrt(1 - (1 - u) * (1 - u)); }
        if (j === PR) hb = 0;
        pos.push(side * hb, y, zDeck);
        const c = y < waterY - 0.35 ? cRed : y < waterY + 0.45 ? cBoot : cTop;
        col.push(c.r, c.g, c.b);
      }
    }
  }
  const ring = (PR + 1) * 2;
  for (let i = 0; i < ST; i++) {
    for (let s = 0; s < 2; s++) {
      for (let j = 0; j < PR; j++) {
        const a = i * ring + s * (PR + 1) + j, b = a + ring;
        if (s === 0) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  // transom cap
  const last = ST * ring;
  for (let j = 0; j < PR; j++) {
    const p = last + j, s = last + (PR + 1) + j;
    idx.push(p, s, p + 1, p + 1, s, s + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.25, side: THREE.DoubleSide }));
  m.name = 'hull-shell';
  m.castShadow = m.receiveShadow = true;
  return m;
}

function deckShape(z0, z1, inset) {
  const s = new THREE.Shape(), N = 40, pts = [];
  for (let i = 0; i <= N; i++) { const z = z0 + (z1 - z0) * (i / N); pts.push([Math.max(0, halfBeamAt(z) - inset), z]); }
  s.moveTo(-pts[0][0], pts[0][1]);
  pts.forEach(([x, z]) => s.lineTo(x, z));
  for (let i = pts.length - 1; i >= 0; i--) s.lineTo(-pts[i][0], pts[i][1]);
  return s;
}
function deckPlate(z0, z1, colour, y, name) {
  const g = new THREE.ShapeGeometry(deckShape(z0, z1, 0.35));
  g.rotateX(Math.PI / 2);   // shape (x, y) -> (x, 0, y)
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.85, metalness: 0.1, side: THREE.DoubleSide }));
  m.position.y = y; m.name = name; m.receiveShadow = true;
  return m;
}

const box = (w, h, l, colour, opts = {}) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), new THREE.MeshStandardMaterial({ color: colour, roughness: opts.r ?? 0.7, metalness: opts.m ?? 0.2 }));
  m.castShadow = m.receiveShadow = true;
  return m;
};
const cyl = (r, h, colour, seg = 16) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.6, metalness: 0.35 }));
  m.castShadow = m.receiveShadow = true;
  return m;
};

// ---------------------------------------------------------------------------------
// Forecastle: raised deck, V breakwater, windlasses, bitts, foremast, rust patches.
function buildBow() {
  const g = new THREE.Group(); g.name = 'bow';
  const fy = 2.2;                                   // forecastle deck height
  g.add(deckPlate(SHIP.bowZ, -36.5, PAL.deckFore, fy + 0.04, 'forecastle-deck'));
  // forecastle side walls (fill between main deck and forecastle)
  const wall = new THREE.ExtrudeGeometry(deckShape(SHIP.bowZ + 0.4, -36.5, 0.2), { depth: fy, bevelEnabled: false });
  wall.rotateX(Math.PI / 2); wall.translate(0, fy, 0);
  const wm = new THREE.Mesh(wall, new THREE.MeshStandardMaterial({ color: PAL.hullTop, roughness: 0.6, metalness: 0.25 }));
  wm.castShadow = true; g.add(wm);
  // breakwater (V wall pointing forward)
  for (const s of [-1, 1]) {
    const b = box(14.5, 2.4, 0.35, PAL.steel); b.position.set(s * 6.2, fy + 1.2, -39.3); b.rotation.y = s * 0.33; g.add(b);
  }
  // windlasses + chain stoppers, mirrored port/starboard
  for (const s of [-1, 1]) {
    const w = cyl(0.9, 2.6, PAL.rust); w.rotation.z = Math.PI / 2; w.position.set(s * 4.2, fy + 0.9, -45); g.add(w);
    const base = box(3.4, 0.6, 2.4, 0x5b2a1f); base.position.set(s * 4.2, fy + 0.3, -45); g.add(base);
    const chain = box(0.5, 0.25, 7, 0x2b2b2b); chain.position.set(s * 3.4, fy + 0.13, -50); chain.rotation.y = -s * 0.25; g.add(chain);
    // mooring winches further aft
    const mw = cyl(0.7, 2.2, PAL.rust); mw.rotation.z = Math.PI / 2; mw.position.set(s * 7.4, fy + 0.75, -41.5); g.add(mw);
    // bitts along the rail
    for (const z of [-49, -44, -40]) {
      const hb = halfBeamAt(z) - 1.2;
      for (const dz of [-0.45, 0.45]) { const bt = cyl(0.28, 0.9, 0x3a3f42, 10); bt.position.set(s * hb, fy + 0.45, z + dz); g.add(bt); }
    }
  }
  // foremast + crossbar (seen as the cross on the bow in the photo)
  const mast = cyl(0.3, 9, 0xd4d1c7); mast.position.set(0, fy + 4.5, -47.5); g.add(mast);
  const yard = box(6, 0.25, 0.25, 0xd4d1c7); yard.position.set(0, fy + 7.6, -47.5); g.add(yard);
  // rust/equipment patches scattered on the forecastle (deterministic)
  const r = rng(17);
  for (let k = 0; k < 18; k++) {
    const z = -52 + r() * 13, hb = halfBeamAt(z) - 1.5, x = (r() * 2 - 1) * hb;
    const p = box(0.6 + r() * 1.4, 0.3 + r() * 0.6, 0.6 + r() * 1.4, r() > 0.5 ? PAL.rust : 0x9a4b2e);
    p.position.set(x, fy + 0.2, z); g.add(p);
  }
  return g;
}

// ---------------------------------------------------------------------------------
// Cargo: hatch covers, lashing bridges and container stacks (one InstancedMesh).
function corrugationTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 8;
  const x = c.getContext('2d');
  for (let i = 0; i < 64; i++) { const v = 200 + 55 * Math.sin((i / 64) * Math.PI * 2 * 12); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, 0, 1, 8); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function lift(hex) {
  // dark cells in the photo are shadowed stacks: keep the hue, raise the value
  const c = new THREE.Color('#' + hex); const hsl = {}; c.getHSL(hsl, THREE.SRGBColorSpace);
  if (hsl.l < 0.25) c.setHSL(hsl.h, Math.min(0.7, hsl.s + 0.1), 0.3, THREE.SRGBColorSpace);
  return { colour: c, shadowed: hsl.l < 0.25 };
}

function buildCargo() {
  const g = new THREE.Group(); g.name = 'cargo';
  const { bays, rows, box: B, cargoStartZ, cargoEndZ } = SHIP;
  const bayLen = (cargoEndZ - cargoStartZ) / bays, rowW = (SHIP.halfBeam * 2 - 1.2) / rows;
  const hatchH = 0.7, gap = 0.05;
  const r = rng(42);
  const palette = TOP_COLOURS.flat().map(h => lift(h).colour);

  const instances = [];
  for (let b = 0; b < bays; b++) {
    const zc = cargoStartZ + bayLen * (b + 0.5);
    // hatch cover per bay (two panels split on the centreline)
    for (const s of [-1, 1]) {
      const h = box(SHIP.halfBeam - 1.1, hatchH, bayLen - 0.9, PAL.hatch, { r: 0.8 });
      h.position.set(s * (SHIP.halfBeam - 0.55) / 2, hatchH / 2, zc); g.add(h);
    }
    for (let row = 0; row < rows; row++) {
      const { colour, shadowed } = lift(TOP_COLOURS[b][row]);
      // the photo reads as an almost level stack top; shadowed cells sit one tier lower
      const tiers = shadowed ? 3 : 4 + (r() < 0.15 ? 1 : 0);
      const x = -SHIP.halfBeam + 0.6 + rowW * (row + 0.5);
      for (let t = 0; t < tiers; t++) {
        const top = t === tiers - 1;
        const c = top ? colour : palette[Math.floor(r() * palette.length)];
        instances.push({ x, y: hatchH + B.h * (t + 0.5) + gap * t, z: zc, c });
      }
    }
  }
  const geo = new THREE.BoxGeometry(rowW - 0.08, B.h, bayLen - 0.95);
  const mat = new THREE.MeshStandardMaterial({ map: corrugationTexture(), roughness: 0.55, metalness: 0.15 });
  mat.map.repeat.set(1, 1);
  const im = new THREE.InstancedMesh(geo, mat, instances.length);
  const m4 = new THREE.Matrix4();
  instances.forEach((it, i) => { m4.makeTranslation(it.x, it.y, it.z); im.setMatrixAt(i, m4); im.setColorAt(i, it.c); });
  im.castShadow = im.receiveShadow = true; im.name = 'containers';
  g.add(im);

  // lashing bridges between bays: posts + two rails, steel grey
  for (let b = 0; b <= bays; b++) {
    const z = cargoStartZ + bayLen * b;
    const rail = box(SHIP.halfBeam * 2 - 1.4, 0.18, 0.5, PAL.steel); rail.position.set(0, 5.6, z); g.add(rail);
    const rail2 = rail.clone(); rail2.position.y = 3.1; g.add(rail2);
    for (let k = 0; k <= rows; k += 2) {
      const p = box(0.22, 5.6, 0.22, PAL.steel); p.position.set(-SHIP.halfBeam + 0.6 + rowW * k, 2.8, z); g.add(p);
    }
  }
  g.userData.containerCount = instances.length;
  return g;
}

// ---------------------------------------------------------------------------------
// Aft: accommodation block, bridge with wings, funnel, mast, aft mooring deck.
function buildSuperstructure() {
  const g = new THREE.Group(); g.name = 'superstructure';
  g.add(deckPlate(38.3, SHIP.sternZ, PAL.deckAft, 0.05, 'aft-deck'));
  const z0 = 42.5, decks = 5, dh = 2.8;
  for (let d = 0; d < decks; d++) {
    const w = 10 - d * 0.2;
    const blk = box(w, dh - 0.15, 8, PAL.white, { r: 0.5, m: 0.05 }); blk.position.set(0, dh * (d + 0.5), z0); g.add(blk);
    // window band on the forward face
    const win = box(w * 0.86, 0.7, 0.08, PAL.glass, { r: 0.15, m: 0.6 }); win.position.set(0, dh * (d + 0.5) + 0.2, z0 - 4.02); g.add(win);
  }
  // navigation bridge: full-width deck with wings
  const by = dh * decks;
  const bridge = box(20, 2.6, 6, PAL.white, { r: 0.5, m: 0.05 }); bridge.position.set(0, by + 1.3, z0 - 0.6); g.add(bridge);
  const bw = box(19.6, 1, 0.1, PAL.glass, { r: 0.1, m: 0.7 }); bw.position.set(0, by + 1.7, z0 - 3.65); g.add(bw);
  const roof = box(10.5, 0.3, 6.6, 0xe6e6e0); roof.position.set(0, by + 2.75, z0 - 0.6); g.add(roof);
  // radar mast + crossbar
  const mast = cyl(0.25, 6, 0xdedbd2); mast.position.set(0, by + 5.9, z0 + 0.5); g.add(mast);
  const yard = box(5, 0.2, 0.2, 0xdedbd2); yard.position.set(0, by + 7.2, z0 + 0.5); g.add(yard);
  // funnel aft of the house
  const fun = box(3.2, 6, 3.6, PAL.funnel, { r: 0.4 }); fun.position.set(0, 3, z0 + 6.2); g.add(fun);
  const cap = box(3.4, 0.6, 3.8, 0x111417); cap.position.set(0, 6.3, z0 + 6.2); g.add(cap);
  // aft mooring winches and bitts
  for (const s of [-1, 1]) {
    const w = cyl(0.7, 2, PAL.rust); w.rotation.z = Math.PI / 2; w.position.set(s * 6.5, 0.8, 52); g.add(w);
    for (const z of [50, 54.5]) { const bt = cyl(0.26, 0.9, 0x2f3437, 10); bt.position.set(s * (halfBeamAt(z) - 1.2), 0.45, z); g.add(bt); }
    const lifeboat = box(1.8, 1.6, 6, 0xf08a24, { r: 0.4, m: 0 }); lifeboat.position.set(s * 7.2, 4.2, z0 + 1.5); g.add(lifeboat);
  }
  // provision crane
  const cr = cyl(0.35, 4, 0xe9c31c); cr.position.set(4.5, 2, 39.4); g.add(cr);
  return g;
}

// ---------------------------------------------------------------------------------
export function createContainerShipModel() {
  const root = new THREE.Group(); root.name = 'container-ship';
  const hull = new THREE.Group(); hull.name = 'hull';
  hull.add(buildHull());
  hull.add(deckPlate(-36.5, 38.3, 0x46545a, 0.02, 'main-deck'));
  root.add(hull, buildBow(), buildCargo(), buildSuperstructure());
  // action-ready sockets: towing points and a camera anchor on the bridge
  const sockets = { bowTow: [0, 2.4, SHIP.bowZ + 1], sternTow: [0, 0.5, SHIP.sternZ - 0.5], bridgeCam: [0, 17, 39] };
  for (const [name, p] of Object.entries(sockets)) { const o = new THREE.Object3D(); o.name = 'socket-' + name; o.position.set(...p); root.add(o); }
  root.userData.parts = root.children.filter(c => c.isGroup).map(c => c.name);
  return root;
}
