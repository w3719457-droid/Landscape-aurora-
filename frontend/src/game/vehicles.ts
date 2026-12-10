import * as THREE from "three";

import { Batch } from "./world";

export type VehicleKind = "car" | "sport" | "bike" | "police";
export type VehicleDoor = "frontLeft" | "frontRight" | "rearLeft" | "rearRight";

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
  /** Hook authored door meshes under named pivots; procedural fallbacks receive visible hinged panels. */
  doorPivots: Partial<Record<VehicleDoor, THREE.Group>>;
  hoodPivot?: THREE.Group;
  trunkPivot?: THREE.Group;
  frontLights: THREE.PointLight[];
  rearLights: THREE.PointLight[];
  engineOn: boolean;
  headlightsOn: boolean;
  highBeamsOn: boolean;
  hazardsOn: boolean;
  trunkOpen: boolean;
  firstPerson: boolean;
  radioStation: number;
  traction: number;
  lateralVelocity: number;
  velocityX: number;
  velocityZ: number;
  bodyPitch: number;
  bodyRoll: number;
  hoodOpen: boolean;
  durability: number;
  detachedParts: Set<string>;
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

export function createVehicle(kind: VehicleKind, color: string, x: number, y: number, z: number, yaw: number): Vehicle {
  const g = new THREE.Group();
  const b = new Batch();
  const gl = new Batch();
  const B = (bx: number, by: number, bz: number, w: number, h: number, d: number, c: string, t: Batch = b) => t.shape(box, bx, by, bz, w, h, d, c);
  const wheels: THREE.Object3D[] = [];
  const doorPivots: Vehicle["doorPivots"] = {};
  const frontLights: THREE.PointLight[] = [];
  const rearLights: THREE.PointLight[] = [];
  let hoodPivot: THREE.Group | undefined;
  let trunkPivot: THREE.Group | undefined;
  let seat = new THREE.Vector3(0, 0.9, -0.2);
  let siren: Vehicle["siren"];
  const variants = kind === "car" || kind === "sport" ? VARIANTS.filter((v) => v.sport === (kind === "sport")) : [];
  const pool = variants.length ? variants : kind === "car" ? VARIANTS : [];
  const importedModel = pool.length > 0 || !!MODELS[kind];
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
  } else {
    const sport = kind === "sport";
    const L = sport ? 4.3 : 4.1;
    const H = sport ? 0.5 : 0.65;
    B(0, 0.35 + H / 2, 0, 1.9, H, L, color);
    B(0, 0.35 + H + (sport ? 0.2 : 0.27), sport ? -0.3 : -0.2, 1.6, sport ? 0.4 : 0.55, sport ? 1.8 : 2.2, "#1f2a36");
    B(0, 0.35 + H + (sport ? 0.42 : 0.56), sport ? -0.3 : -0.2, 1.5, 0.06, sport ? 1.5 : 1.9, color);
    if (!importedModel) {
      const cabin = "#292d31";
      B(-0.43, 0.53, -0.34, 0.52, 0.24, 0.52, cabin);
      B(-0.43, 0.82, -0.55, 0.52, 0.42, 0.18, cabin);
      B(0.43, 0.53, -0.34, 0.52, 0.24, 0.52, cabin);
      B(0.43, 0.82, -0.55, 0.52, 0.42, 0.18, cabin);
      B(0, 1.03, 0.98, 1.58, 0.22, 0.42, "#3a3d40");
      const steering = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 6, 14), new THREE.MeshLambertMaterial({ color: "#15181b" }));
      steering.position.set(-0.43, 1.17, 0.65);
      g.add(steering);
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.45, 8), new THREE.MeshLambertMaterial({ color: "#292d31" }));
      column.rotation.x = Math.PI / 2;
      column.position.set(-0.43, 1.05, 0.82);
      g.add(column);
    }
    seat = new THREE.Vector3(-0.43, 0.96, -0.2);
    B(0, 0.3, L / 2 + 0.02, 1.8, 0.2, 0.1, "#2a2a2a");
    B(0, 0.3, -L / 2 - 0.02, 1.8, 0.2, 0.1, "#2a2a2a");
    if (sport) {
      B(0, 1.05, -L / 2 + 0.2, 1.7, 0.06, 0.35, "#1c1c1c");
      B(0.7, 0.9, -L / 2 + 0.2, 0.08, 0.25, 0.08, "#1c1c1c");
      B(-0.7, 0.9, -L / 2 + 0.2, 0.08, 0.25, 0.08, "#1c1c1c");
    }
    B(0.65, 0.55, L / 2 + 0.01, 0.35, 0.14, 0.04, "#fff6c2", gl);
    B(-0.65, 0.55, L / 2 + 0.01, 0.35, 0.14, 0.04, "#fff6c2", gl);
    B(0.7, 0.6, -L / 2 - 0.01, 0.3, 0.12, 0.04, "#ff2b2b", gl);
    B(-0.7, 0.6, -L / 2 - 0.01, 0.3, 0.12, 0.04, "#ff2b2b", gl);
    const wz = L / 2 - 0.75;
    for (const [wx, zz] of [[0.95, wz], [-0.95, wz], [0.95, -wz], [-0.95, -wz]]) wheels.push(addWheel(g, wx, 0.36, zz, 0.36, 0.28));
  }
  if (kind !== "bike") {
    const panelMat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
    const addDoor = (name: VehicleDoor, x: number, z: number, panelZ: number, length: number) => {
      // Name imported pivots `door-frontLeft`, `door-frontRight`, `door-rearLeft`, or `door-rearRight`.
      const existing = g.getObjectByName(`door-${name}`);
      const pivot = existing instanceof THREE.Group ? existing : new THREE.Group();
      pivot.name = `door-${name}`;
      if (!existing) {
        pivot.position.set(x, 0.78, z);
        if (!importedModel) {
          const panel = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.62, length), panelMat);
          panel.position.z = panelZ;
          pivot.add(panel);
        }
        g.add(pivot);
      }
      doorPivots[name] = pivot;
    };
    addDoor("frontLeft", -0.94, 1.18, -0.5, 1.25);
    addDoor("frontRight", 0.94, 1.18, -0.5, 1.25);
    addDoor("rearLeft", -0.94, -0.1, -0.48, 1.05);
    addDoor("rearRight", 0.94, -0.1, -0.48, 1.05);
    hoodPivot = new THREE.Group();
    hoodPivot.name = "hood-hinge";
    hoodPivot.position.set(0, 0.73, 1.55);
    trunkPivot = new THREE.Group();
    trunkPivot.name = "trunk-hinge";
    trunkPivot.position.set(0, 0.72, -1.8);
    if (!importedModel) {
      const hood = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 0.8), panelMat);
      hood.position.z = 0.38;
      hoodPivot.add(hood);
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 0.7), panelMat);
      trunk.position.z = -0.34;
      trunkPivot.add(trunk);
    }
    g.add(hoodPivot, trunkPivot);
    const pointLight = (px: number, pz: number, color: string, intensity: number) => {
      const light = new THREE.PointLight(color, intensity, 18, 2);
      light.position.set(px, 0.65, pz);
      light.visible = false;
      g.add(light);
      return light;
    };
    frontLights.push(pointLight(-0.58, 2.0, "#fff1ca", 2.4), pointLight(0.58, 2.0, "#fff1ca", 2.4));
    rearLights.push(pointLight(-0.58, -2.0, "#ff2525", 0.7), pointLight(0.58, -2.0, "#ff2525", 0.7));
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
    doorPivots,
    hoodPivot,
    trunkPivot,
    frontLights,
    rearLights,
    engineOn: true,
    headlightsOn: false,
    highBeamsOn: false,
    hazardsOn: false,
    trunkOpen: false,
    firstPerson: false,
    radioStation: 0,
    traction: kind === "sport" ? 0.84 : kind === "bike" ? 0.7 : 0.68,
    lateralVelocity: 0,
    velocityX: 0,
    velocityZ: 0,
    bodyPitch: 0,
    bodyRoll: 0,
    hoodOpen: false,
    durability: 100,
    detachedParts: new Set<string>(),
  };
  g.position.copy(v.pos);
  g.rotation.y = yaw;
  return v;
}
