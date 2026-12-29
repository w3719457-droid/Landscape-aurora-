import { drawStyle, ROAD_STYLES, SPORT_STYLES } from "./carStyles";
import * as THREE from "three";

import { Batch } from "./world";

export type VehicleKind = "car" | "sport" | "bike" | "police";

export type Vehicle = {
  kind: VehicleKind;
  mesh: THREE.Group;
  wheels: THREE.Object3D[];
  pos: THREE.Vector3;
  yaw: number;
  speed: number;
  max: number;
  accel: number;
  brake: number;
  turn: number;
  radius: number;
  seat: THREE.Vector3;
  siren?: { red: THREE.Mesh; blue: THREE.Mesh };
};

// ---- imported vehicle models (user-provided GLB, textures baked to vertex colours) ----
const MODELS: Record<string, THREE.Object3D> = {};

type Axis = "+x" | "-x" | "+z" | "-z" | "auto";

export function registerVehicleModel(kind: VehicleKind, scene: THREE.Object3D, frontAxis: Axis = "auto") {
  convertMaterials(scene);
  MODELS[kind] = normalizeModel(scene, 4.9, frontAxis);
}

// Civilian traffic car pack: each "* Body" node + its nearest 4 wheels becomes one variant.
const VARIANTS: { model: THREE.Object3D; sport: boolean }[] = [];
export function registerCarPack(scene: THREE.Object3D) {
  convertMaterials(scene);
  scene.updateMatrixWorld(true);
  const root = scene.getObjectByName("RootNode") ?? scene;
  const bodies = root.children.filter((c: THREE.Object3D) => /body/i.test(c.name));
  const wheels = root.children.filter((c: THREE.Object3D) => /^wheel/i.test(c.name));
  const center = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
  const bc = bodies.map(center);
  const groups = bodies.map((b: THREE.Object3D) => [b]);
  for (const w of wheels) {
    const wc = center(w);
    let bi = 0;
    bc.forEach((c: THREE.Vector3, i: number) => {
      if (c.distanceTo(wc) < bc[bi].distanceTo(wc)) bi = i;
    });
    groups[bi].push(w);
  }
  groups.forEach((parts: THREE.Object3D[], i: number) => {
    const g = new THREE.Group();
    for (const p of parts) {
      const c = p.clone();
      p.matrixWorld.decompose(c.position, c.quaternion, c.scale);
      g.add(c);
    }
    VARIANTS.push({ model: normalizeModel(g, 4.6, "auto"), sport: /sport|coupe/i.test(bodies[i].name) });
  });
}

function convertMaterials(scene: THREE.Object3D) {
  scene.traverse((o: THREE.Object3D) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const conv = (src: THREE.Material) => {
      const s = src as THREE.MeshStandardMaterial;
      const hasVC = !!m.geometry.attributes.color;
      const l = new THREE.MeshLambertMaterial({
        color: hasVC ? new THREE.Color("#ffffff") : s.color ?? new THREE.Color("#cccccc"),
        vertexColors: hasVC,
        transparent: s.transparent || s.opacity < 1,
        opacity: s.opacity,
      });
      if (hasVC && s.color) l.color.copy(s.color);
      l.name = s.name;
      return l;
    };
    m.material = Array.isArray(m.material) ? m.material.map(conv) : conv(m.material);
  });
}

function normalizeModel(scene: THREE.Object3D, targetLen: number, frontAxis: Axis) {
  const holder = new THREE.Group();
  holder.add(scene);
  holder.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(holder);
  const size = box.getSize(new THREE.Vector3());
  // make the long axis Z
  let axis = frontAxis;
  if (axis === "auto") axis = size.x > size.z ? "+x" : "+z";
  if (axis === "+x") scene.rotation.y = -Math.PI / 2;
  if (axis === "-x") scene.rotation.y = Math.PI / 2;
  if (axis === "-z") scene.rotation.y = Math.PI;
  holder.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(holder);
  const len = box.max.z - box.min.z;
  const k = targetLen / (len || 1);
  holder.scale.setScalar(k);
  holder.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(holder);
  const c = box.getCenter(new THREE.Vector3());
  holder.position.set(-c.x, -box.min.y, -c.z);
  const wrap = new THREE.Group();
  wrap.add(holder);
  return wrap;
}

export const hasCarVariants = () => VARIANTS.length > 0;

export const hasVehicleModel = (k: VehicleKind) => !!MODELS[k];

const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
const wheelGeo = new THREE.CylinderGeometry(1, 1, 1, 14);
wheelGeo.rotateZ(Math.PI / 2);
const lit = new THREE.MeshLambertMaterial({ vertexColors: true });
const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
const tyre = new THREE.MeshLambertMaterial({ color: "#151515" });
const rim = new THREE.MeshLambertMaterial({ color: "#b9bec6" });

export const CAR_COLORS = ["#c0392b", "#2e86de", "#f1c40f", "#ecf0f1", "#2d3436", "#16a085", "#e67e22", "#8e44ad"];

function addWheel(g: THREE.Group, x: number, y: number, z: number, r: number, w: number) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  const t = new THREE.Mesh(wheelGeo, tyre);
  t.scale.set(w, r, r);
  const h = new THREE.Mesh(wheelGeo, rim);
  h.scale.set(w * 1.05, r * 0.55, r * 0.55);
  pivot.add(t, h);
  g.add(pivot);
  return pivot;
}

export function createVehicle(kind: VehicleKind, color: string, x: number, y: number, z: number, yaw: number, style?: number): Vehicle {
  const g = new THREE.Group();
  const b = new Batch();
  const gl = new Batch();
  const B = (bx: number, by: number, bz: number, w: number, h: number, d: number, c: string, t: Batch = b) => t.shape(box, bx, by, bz, w, h, d, c);
  const wheels: THREE.Object3D[] = [];
  let seat = new THREE.Vector3(0, 0.9, -0.2);
  let siren: Vehicle["siren"];
  const variants = kind === "car" || kind === "sport" ? VARIANTS.filter((v) => v.sport === (kind === "sport")) : [];
  const pool = variants.length ? variants : kind === "car" ? VARIANTS : [];
  if (pool.length) {
    g.add(pool[Math.floor(Math.random() * pool.length)].model.clone());
  } else if (MODELS[kind]) {
    g.add(MODELS[kind].clone());
    if (kind === "police") {
      const mk = (c: string, x: number) => {
        const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: c }));
        m.scale.set(0.55, 0.14, 0.3);
        m.position.set(x, 1.62, -0.25);
        g.add(m);
        return m;
      };
      siren = { red: mk("#ff2b2b", -0.32), blue: mk("#2b6bff", 0.32) };
    }
  } else if (kind === "bike") {
    B(0, 0.55, 0, 0.12, 0.12, 1.1, color);
    B(0, 0.75, 0.15, 0.3, 0.22, 0.45, color); // tank
    B(0, 0.78, -0.3, 0.26, 0.1, 0.5, "#1c1c1c"); // seat
    B(0, 0.95, 0.5, 0.08, 0.5, 0.08, "#9aa0a8"); // fork
    B(0, 1.15, 0.45, 0.7, 0.05, 0.05, "#1c1c1c"); // handlebar
    B(0, 0.5, -0.1, 0.25, 0.25, 0.35, "#555a60"); // engine
    B(0, 0.95, 0.62, 0.14, 0.1, 0.06, "#fff6c2", gl);
    B(0, 0.72, -0.62, 0.12, 0.06, 0.04, "#ff2b2b", gl);
    wheels.push(addWheel(g, 0, 0.34, 0.7, 0.34, 0.12), addWheel(g, 0, 0.34, -0.65, 0.34, 0.14));
    seat = new THREE.Vector3(0, 0.25, -0.3);
  } else if (kind !== "police") {
    const list = kind === "sport" ? SPORT_STYLES : ROAD_STYLES;
    drawStyle(
      style ?? list[Math.floor(Math.random() * list.length)],
      B,
      (bx, by, bz, w, h, d, c) => B(bx, by, bz, w, h, d, c, gl),
      (wx, wy, wz, r, w) => wheels.push(addWheel(g, wx, wy, wz, r, w)),
    );
  } else {
    const sport = false;
    const police = kind === "police";
    const L = sport ? 4.4 : 4.3;
    const H = sport ? 0.48 : 0.62;
    const body = police ? "#f4f6f8" : color;
    const glass = "#16222f";
    // lower body with a darker skirt, then a tapered cabin
    B(0, 0.30, 0, 1.92, 0.16, L, "#1a1c20");
    B(0, 0.38 + H / 2, 0, 1.9, H, L, body);
    B(0, 0.38 + H + 0.02, L / 2 - 0.9, 1.78, 0.06, 1.4, body); // bonnet
    B(0, 0.38 + H + 0.02, -L / 2 + 0.7, 1.78, 0.06, 1.1, body); // boot lid
    const cabZ = sport ? -0.35 : -0.15;
    B(0, 0.38 + H + 0.26, cabZ, 1.62, sport ? 0.42 : 0.5, sport ? 1.9 : 2.2, glass);
    B(0, 0.38 + H + (sport ? 0.5 : 0.58), cabZ, 1.54, 0.07, sport ? 1.7 : 2.0, body); // roof
    for (const s of [-1, 1]) {
      B(s * 0.84, 0.38 + H + 0.26, cabZ, 0.05, sport ? 0.4 : 0.48, 0.07, body); // door pillars
      B(s * 0.97, 0.5 + H / 2, cabZ + 0.1, 0.05, 0.06, 0.9, "#2b2e33"); // door handle line
      B(s * 1.0, 0.58 + H, cabZ + 0.55, 0.14, 0.1, 0.22, body); // wing mirror
    }
    B(0, 0.32, L / 2 + 0.03, 1.86, 0.2, 0.12, "#25282d"); // front bumper
    B(0, 0.32, -L / 2 - 0.03, 1.86, 0.2, 0.12, "#25282d"); // rear bumper
    B(0, 0.5, L / 2 + 0.02, 0.8, 0.22, 0.05, "#0f1114"); // grille
    if (sport) {
      B(0, 1.12, -L / 2 + 0.25, 1.75, 0.06, 0.4, "#15171a"); // spoiler
      B(0.72, 0.95, -L / 2 + 0.25, 0.08, 0.3, 0.08, "#15171a");
      B(-0.72, 0.95, -L / 2 + 0.25, 0.08, 0.3, 0.08, "#15171a");
      B(0, 0.38 + H + 0.05, 0.4, 0.5, 0.04, 1.3, "#15171a"); // bonnet stripe
    }
    if (police) {
      B(0, 0.7 + H / 2, 0, 1.92, 0.22, L - 0.6, "#1c3a8a"); // blue side band
      B(0, 0.38 + H + 0.62, cabZ, 1.3, 0.06, 0.34, "#15171a"); // light bar base
    }
    B(0.68, 0.58, L / 2 + 0.01, 0.38, 0.14, 0.04, "#fff6c2", gl);
    B(-0.68, 0.58, L / 2 + 0.01, 0.38, 0.14, 0.04, "#fff6c2", gl);
    B(0.72, 0.62, -L / 2 - 0.01, 0.34, 0.12, 0.04, "#ff2b2b", gl);
    B(-0.72, 0.62, -L / 2 - 0.01, 0.34, 0.12, 0.04, "#ff2b2b", gl);
    const wz = L / 2 - 0.8;
    for (const [wx, zz] of [[0.96, wz], [-0.96, wz], [0.96, -wz], [-0.96, -wz]]) wheels.push(addWheel(g, wx, 0.37, zz, 0.37, 0.3));
    if (police) {
      const mk = (c: string, x: number) => {
        const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: c }));
        m.scale.set(0.55, 0.14, 0.3);
        m.position.set(x, 0.38 + H + 0.72, cabZ);
        g.add(m);
        return m;
      };
      siren = { red: mk("#ff2b2b", -0.32), blue: mk("#2b6bff", 0.32) };
    }
  }
  if (b.p.length) g.add(b.mesh(lit));
  if (gl.p.length) g.add(gl.mesh(glow));
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(kind === "bike" ? 0.7 : 2.2, kind === "bike" ? 1.8 : 4.4),
    new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.3, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  g.add(shadow);
  g.rotation.order = "YXZ";
  const v: Vehicle = {
    kind,
    mesh: g,
    wheels,
    pos: new THREE.Vector3(x, y, z),
    yaw,
    speed: 0,
    max: kind === "bike" ? 30 : kind === "sport" || kind === "police" ? 36 : 28,
    accel: kind === "bike" ? 14 : kind === "sport" ? 15 : 10,
    brake: 24,
    turn: kind === "bike" ? 2.4 : 1.8,
    radius: kind === "bike" ? 0.8 : 1.6,
    seat,
    siren,
  };
  g.position.copy(v.pos);
  g.rotation.y = yaw;
  return v;
}
