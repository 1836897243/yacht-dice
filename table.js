import { DICE_COUNT } from "./rules";
import { canvasRenderer } from "./canvas";
import * as T from "three";
import * as C from "cannon-es";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
const scene = new T.Scene(),
  cam = new T.OrthographicCamera(-5, 5, 3, -3, 0.1, 60),
  table = document.querySelector("#table");
let renderer;
function fallback() {
  const old = renderer?.domElement;
  renderer = canvasRenderer();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  old?.remove();
  table.append(renderer.domElement);
  table.dataset.mode = "canvas";
}
try {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context) throw Error("WebGL2 unavailable");
  renderer = new T.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  table.append(canvas);
  table.dataset.mode = "webgl";
  canvas.addEventListener("webglcontextlost", () => {
    if (renderer.domElement === canvas) {
      fallback();
      resize();
    }
  });
} catch {
  fallback();
}
cam.position.set(0, 18, 8);
cam.lookAt(0, 0.42, 0);
const sun = new T.DirectionalLight(0xfff8ed, 2.1);
sun.position.set(-4, 9, 3);
scene.add(sun, new T.HemisphereLight(0xfffaff, 0x8b7155, 1.57));
function texture(paint) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  paint(c.getContext("2d"));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
const noise = texture((g) => {
  for (let i = 0; i < 65536; i++) {
    g.fillStyle = Math.random() < 0.5 ? "black" : "white";
    g.fillRect(i % 256, i >> 8, 1, 1);
  }
});
document.body.style.setProperty(
  "--noise",
  "url(" + noise.image.toDataURL() + ")",
);
const faces = [2, 5, 1, 6, 3, 4],
  normals = faces.map((_, i) =>
    new T.Vector3().setComponent(i >> 1, i % 2 ? -1 : 1),
  );
function paintFace(g, index) {
  const n = faces[index];
  g.fillStyle = "#fff8e9";
  g.fillRect(0, 0, 256, 256);
  for (const d of [
    [4],
    [0, 8],
    [0, 4, 8],
    [0, 2, 6, 8],
    [0, 2, 4, 6, 8],
    [0, 2, 3, 5, 6, 8],
  ][n - 1]) {
    const x = 58 + (d % 3) * 70,
      y = 58 + Math.floor(d / 3) * 70,
      r = n === 1 ? 35 : 21,
      red = n === 1 || n === 4;
    const color = g.createLinearGradient(x, y - r, x, y + r);
    color.addColorStop(0, red ? "#810a0b" : "#060609");
    color.addColorStop(0.7, red ? "#ce211c" : "#16181b");
    color.addColorStop(1, red ? "#ec4933" : "#434442");
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  }
}
function makeFace(index) {
  const surface = texture((g) => paintFace(g, index));
  const pixels = surface.image
    .getContext("2d")
    .getImageData(0, 0, 256, 256).data;
  const map = new T.DataTexture(new Uint8Array(pixels.buffer), 256, 256);
  map.colorSpace = T.SRGBColorSpace;
  map.flipY = true;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return new T.MeshStandardMaterial({ roughness: 0.34, map });
}
const ivory = faces.map((_, i) => makeFace(i));
const gold = ivory.map((m) => {
  const t = m.clone();
  t.color.set(0xffcf66);
  return t;
});
const shadow = texture((g) => {
  g.filter = "blur(14px)";
  g.beginPath();
  if (g.roundRect) g.roundRect(60, 60, 136, 136, 24);
  else g.rect(60, 60, 136, 136);
  g.fill();
});
const cup = new T.Group(),
  inside = new T.Group();
scene.add(cup, inside);
const glass = new T.MeshBasicMaterial({
    color: 0xc6faff,
    transparent: true,
    opacity: 0.1,
    side: T.DoubleSide,
    depthWrite: false,
  }),
  shine = glass.clone();
shine.opacity = 0.46;
function add(geo, mat, y, flat = false) {
  const m = new T.Mesh(geo, mat);
  cup.add(m);
  m.position.y = y;
  if (flat) m.rotation.x = -Math.PI / 2;
}
add(new T.CylinderGeometry(2.19, 2.24, 2.45, 96, 1, true), glass, 1.225);
add(new T.CircleGeometry(2.19, 96), glass, 2.45, true);
add(
  new T.TorusGeometry(2.23, 0.055, 12, 96),
  new T.MeshStandardMaterial({ color: 0xffce76, metalness: 0.34 }),
  0.08,
  true,
);
for (const r of [2.19, 2.11])
  add(new T.TorusGeometry(r, 0.028, 12, 96), shine, 2.45, true);
for (const a of [-1.07, -0.86, 0.98])
  add(
    new T.CylinderGeometry(2.2, 2.24, 2.14, 12, 1, true, a, 0.08),
    shine,
    1.3,
  );
const world = new C.World({ gravity: new C.Vec3(0, -29, 0) });
world.defaultContactMaterial.restitution = 0.32;
world.defaultContactMaterial.friction = 0.38;
world.solver.iterations = 16;
function box(x, y, z, w, h, l, mass = 0) {
  const b = new C.Body({
    mass,
    position: new C.Vec3(x, y, z),
    shape: new C.Box(new C.Vec3(w, h, l)),
    angularDamping: 0.25,
  });
  world.addBody(b);
  return b;
}
box(0, -1, 0, 7, 1, 5);
box(0, 2.75, 0, 2.5, 0.3, 2.5);
for (let i = 0; i < 16; i++) {
  const a = (i * Math.PI) / 8;
  box(
    2.38 * Math.sin(a),
    1,
    2.38 * Math.cos(a),
    0.5,
    2,
    0.23,
  ).quaternion.setFromEuler(0, a, 0);
}
const geom = new RoundedBoxGeometry(0.84, 0.84, 0.84, 6, 0.12);
let impact = () => {},
  pose = [1],
  flags = [],
  inCup = false;
const dice = Array.from({ length: DICE_COUNT }, () => {
  const mesh = new T.Mesh(geom, ivory),
    shade = new T.Mesh(
      new T.PlaneGeometry(1.9, 1.9),
      new T.MeshBasicMaterial({
        map: shadow,
        transparent: true,
        depthWrite: false,
      }),
    );
  shade.rotation.x = -Math.PI / 2;
  const b = box(0, 0.42, 0, 0.42, 0.42, 0.42, 1);
  b.addEventListener("collide", (e) => {
    const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (v > 1.6) impact(v);
  });
  return { mesh, shade, b };
});
// Only check settled frames. Mobile drivers can drop opaque draws without a context-lost event.
function checkDice() {
  if (table.dataset.mode !== "webgl" || inCup || cup.visible || document.hidden)
    return;
  const gl = renderer.getContext(),
    w = gl.drawingBufferWidth,
    h = gl.drawingBufferHeight;
  if (!w || !h) return;
  const side = Math.max(4, Math.floor((0.42 * w) / (cam.right - cam.left)));
  const pixels = new Uint8Array(side * side * 4);
  for (const { mesh } of dice) {
    const p = mesh.position.clone().project(cam);
    const x = Math.floor(((1 + p.x) * w) / 2 - side / 2),
      y = Math.floor(((1 + p.y) * h) / 2 - side / 2);
    if (x < 0 || y < 0 || x + side > w || y + side > h) continue;
    gl.readPixels(x, y, side, side, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let visible = false;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] > 220 && pixels[i] > 100 && pixels[i + 1] > 65) {
        visible = true;
        break;
      }
    }
    if (!visible) {
      fallback();
      resize();
      break;
    }
  }
}
function draw() {
  const [lift, phase = 0, strength = 0] = pose,
    s = Math.sin(phase) * strength;
  cup.visible = lift < 1;
  cup.position.set(
    0.65 * s,
    5 * lift + 0.1 * strength,
    0.18 * Math.cos(phase) * strength - 5 * lift,
  );
  cup.rotation.set(-0.23 * lift, 0.16 * s, -0.065 * s);
  inside.position.copy(cup.position);
  inside.quaternion.copy(cup.quaternion);
  dice.forEach(({ b, mesh, shade }, i) => {
    const parent = inCup && !flags[i] ? inside : scene;
    if (mesh.parent !== parent) parent.add(mesh, shade);
    mesh.position.copy(b.position);
    mesh.quaternion.copy(b.quaternion);
    mesh.material = flags[i] ? gold : ivory;
    shade.position.set(b.position.x + 0.07, 0.01, b.position.z + 0.12);
    shade.material.opacity = 0.6 / Math.max(1, b.position.y * 2);
  });
  if (table.dataset.mode === "canvas")
    renderer.render(scene, cam, dice, cup, normals, paintFace, flags);
  else
    try {
      renderer.render(scene, cam);
    } catch {
      fallback();
      resize();
    }
}
function resize() {
  if (!table.clientWidth || !table.clientHeight) return;
  const w = table.clientWidth,
    h = table.clientHeight,
    k = Math.max(9.4 / w, 5.85 / h);
  cam.left = -(cam.right = (w * k) / 2);
  cam.bottom = -(cam.top = (h * k) / 2);
  cam.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  draw();
}
if (window.ResizeObserver) new ResizeObserver(resize).observe(table);
else window.addEventListener("resize", resize);
export function reset() {
  flags = [];
  pose = [1];
  inCup = false;
  [
    [-2.85, -0.19, 0.34, 5],
    [-1.28, -1.16, -0.29, 1],
    [0.06, 0.87, -0.19, 4],
    [1.18, -0.95, 0.37, 6],
    [2.81, 0.38, -0.38, 3],
  ].forEach(([x, z, a, n], i) => {
    const b = dice[i].b;
    b.position.set(x, 0.42, z);
    b.quaternion.copy(
      new T.Quaternion()
        .setFromUnitVectors(normals[faces.indexOf(n)], new T.Vector3(0, 1, 0))
        .premultiply(
          new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), a),
        ),
    );
  });
  draw();
}
export function highlight(h) {
  flags = h;
  draw();
  checkDice();
}
export function snapshot() {
  return [
    pose,
    inCup,
    dice.map(({ b }) => [...b.position.toArray(), ...b.quaternion.toArray()]),
  ];
}
export function replay([p, c, items]) {
  if (
    !Array.isArray(items) ||
    items.length !== DICE_COUNT ||
    !Array.isArray(p) ||
    !p.length ||
    !p.every(Number.isFinite) ||
    items.some(
      (row) =>
        !Array.isArray(row) ||
        row.length !== 7 ||
        !row.every(Number.isFinite) ||
        Math.abs(Math.hypot(...row.slice(3)) - 1) > 0.01,
    )
  )
    return;
  pose = p;
  inCup = c;
  items.forEach(([x, y, z, a, b, c, w], i) => {
    dice[i].b.position.set(x, y, z);
    dice[i].b.quaternion.set(a, b, c, w);
  });
  draw();
}
export function pick(fn) {
  table.onclick = (e) => {
    const r = table.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      {
        x: (2 * (e.clientX - r.left)) / r.width - 1,
        y: 1 - (2 * (e.clientY - r.top)) / r.height,
      },
      cam,
    );
    const hit = ray.intersectObjects(dice.map((d) => d.mesh))[0];
    if (hit) fn(dice.findIndex((d) => d.mesh === hit.object));
  };
}
function animate(ms, paint) {
  return new Promise((resolve) => {
    const start = performance.now();
    function tick(now) {
      const t = Math.max(0, Math.min(1, (now - start) / ms));
      paint(t * t * (3 - 2 * t));
      draw();
      if (t < 1) requestAnimationFrame(tick);
      else resolve();
    }
    requestAnimationFrame(tick);
  });
}
export async function roll(holding, hit) {
  impact = hit;
  const count = DICE_COUNT - flags.filter(Boolean).length,
    phase = Math.random() * Math.PI * 2;
  let parked = 0,
    active = 0;
  const tracks = dice.map(({ b }, i) => {
    const a = phase + (2 * Math.PI * active) / count,
      r = count === 1 ? 0 : 1.1 + Math.random() * 0.22;
    const end = flags[i]
      ? new C.Vec3(parked % 2 ? 3.62 : -3.62, 0.42, parked++ < 2 ? -0.85 : 0.85)
      : new C.Vec3(r * Math.cos(a), 0.42, r * Math.sin(a));
    if (!flags[i]) active++;
    return { b, from: b.position.clone(), end };
  });
  await animate(330, (t) => {
    for (const { b, from, end } of tracks)
      from.lerp(end, Math.min(1, t * 1.5), b.position);
    pose = [1 - t];
  });
  inCup = true;
  const spin = (b) =>
    b.angularVelocity.set(
      ...Array.from({ length: 3 }, () => Math.random() * 42 - 21),
    );
  dice.forEach(({ b }, i) => {
    b.type = flags[i] ? C.Body.STATIC : C.Body.DYNAMIC;
    b.mass = flags[i] ? 0 : 1;
    b.updateMassProperties();
    b.aabbNeedsUpdate = true;
    if (flags[i]) return;
    b.velocity.set(
      -b.position.x * 2 + Math.random() * 5 - 2.5,
      6 + Math.random() * 2,
      -b.position.z * 3 + Math.random() * 6 - 3,
    );
    spin(b);
  });
  const start = performance.now();
  let last = start,
    steps = 0,
    acc = 0,
    released,
    quiet = 0;
  while (true) {
    const now = await new Promise(requestAnimationFrame),
      rocking = holding() || now - start < 390;
    if (!rocking) released ??= now;
    pose = [
      0,
      ((now - start) * Math.PI) / 200,
      rocking ? 1 : Math.max(0, 1 - (now - released) / 200),
    ];
    acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    while (acc >= 1 / 120) {
      if (rocking && steps && steps % 24 === 0)
        dice.forEach(({ b }, i) => {
          if (flags[i]) return;
          b.velocity.x =
            (steps % 48 ? -1 : 1) * (3 + Math.random() * 4) -
            b.position.x * 1.8;
          b.velocity.z = -b.position.z * 3 + Math.random() * 8 - 4;
          if (b.position.y < 1.1) b.velocity.y = 4 + Math.random() * 2;
          spin(b);
        });
      world.step(1 / 120);
      steps++;
      acc -= 1 / 120;
    }
    draw();
    quiet = dice.every(
      ({ b }) =>
        b.velocity.length() < 0.13 && b.angularVelocity.length() < 0.18,
    )
      ? quiet + 1
      : 0;
    if (!pose[2] && (quiet >= 4 || now - released > 4500)) break;
  }
  inCup = false;
  const occupied = [],
    slides = [],
    up = new T.Vector3(0, 1, 0);
  const result = dice.map(({ b }, i) => {
    b.velocity.setZero();
    b.angularVelocity.setZero();
    const q = new T.Quaternion().copy(b.quaternion),
      normal = normals.map((n) => n.clone().applyQuaternion(q));
    const j = normal.reduce((k, n, l) => (n.y > normal[k].y ? l : k), 0);
    if (!flags[i] && (normal[j].y < 0.996 || b.position.y > 0.48))
      slides.push({
        b,
        q,
        from: b.position.clone(),
        target: new T.Quaternion()
          .setFromUnitVectors(normal[j], up)
          .multiply(q),
      });
    else occupied.push(b.position);
    return faces[j];
  });
  for (const d of slides) {
    const choices = [];
    for (let x = -3; x <= 3; x += 0.15)
      for (let z = -1.7; z <= 1.7; z += 0.15)
        if (occupied.every((p) => Math.hypot(p.x - x, p.z - z) > 1.19))
          choices.push(new C.Vec3(x, 0.42, z));
    d.end =
      choices.sort((a, b) => a.distanceTo(d.from) - b.distanceTo(d.from))[0] ||
      new C.Vec3(d.from.x, 0.42, d.from.z);
    occupied.push(d.end);
  }
  await animate(slides.length ? 580 : 400, (t) => {
    pose = [Math.min(1, t * 1.5)];
    for (const d of slides) {
      d.from.lerp(d.end, t, d.b.position);
      d.b.quaternion.copy(d.q.clone().slerp(d.target, t));
    }
  });
  return result;
}
resize();
reset();

function restoreTable() {
  if (!document.hidden)
    requestAnimationFrame(() => {
      resize();
      checkDice();
    });
}
document.addEventListener("visibilitychange", restoreTable);
window.addEventListener("pageshow", restoreTable);
