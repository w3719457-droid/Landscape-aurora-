import * as THREE from "three";
import { InteriorSystem } from "./interiors";

import {
  CITIES,
  cityHalf,
  clamp,
  DESERTS,
  ell,
  FORESTS,
  GLACIER_LEVEL,
  HALF,
  HIGHWAYS,
  HW_HALF,
  LAKES,
  noise,
  PEAK,
  PITCH,
  PLACES,
  Pt,
  regionAt,
  ROAD_W,
  smooth,
  terrainRaw,
  WORLD_SIZE,
} from "./layout";

export { clamp, PLACES, WORLD_SIZE };
export const zoneName = regionAt;

export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
export type MapBuilding = Rect & { color: string };

export function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------- height grid (shared by terrain mesh + physics) ----------------
const SEG = 280;
const CELL = WORLD_SIZE / SEG;
let GRID: Float32Array | null = null;
type Bridge = { ax: number; az: number; bx: number; bz: number; y: number; minX: number; maxX: number; minZ: number; maxZ: number };
const BRIDGES: Bridge[] = [];

function buildGrid() {
  GRID = new Float32Array((SEG + 1) * (SEG + 1));
  for (let r = 0; r <= SEG; r++)
    for (let c = 0; c <= SEG; c++) GRID[r * (SEG + 1) + c] = terrainRaw(-HALF + c * CELL, -HALF + r * CELL);
}

export function terrainAt(x: number, z: number) {
  if (!GRID) return terrainRaw(x, z);
  const fx = clamp((x + HALF) / CELL, 0, SEG - 0.001);
  const fz = clamp((z + HALF) / CELL, 0, SEG - 0.001);
  const c = Math.floor(fx);
  const r = Math.floor(fz);
  const tx = fx - c;
  const tz = fz - r;
  const i = r * (SEG + 1) + c;
  const a = GRID[i];
  const b = GRID[i + 1];
  const d = GRID[i + SEG + 1];
  const e = GRID[i + SEG + 2];
  return (a * (1 - tx) + b * tx) * (1 - tz) + (d * (1 - tx) + e * tx) * tz;
}

export function heightAt(x: number, z: number) {
  let h = terrainAt(x, z);
  if (h < 3) {
    for (const b of BRIDGES) {
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
      const dx = b.bx - b.ax;
      const dz = b.bz - b.az;
      const t = clamp(((x - b.ax) * dx + (z - b.az) * dz) / (dx * dx + dz * dz), 0, 1);
      if (Math.hypot(x - (b.ax + dx * t), z - (b.az + dz * t)) < HW_HALF + 0.3) h = Math.max(h, b.y);
    }
  }
  return h;
}

export function isWater(x: number, z: number) {
  const h = heightAt(x, z);
  if (h < -1) return true;
  const g = LAKES[1];
  return Math.hypot(x - g.x, z - g.z) < g.r + 2 && h < GLACIER_LEVEL - 0.5;
}

// ---------------- merged geometry batches ----------------
const BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
BOX.translate(0, 0.5, 0);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 10).toNonIndexed();
CYL.translate(0, 0.5, 0);
const CONE = new THREE.ConeGeometry(1, 1, 8).toNonIndexed();
CONE.translate(0, 0.5, 0);
const PYR = new THREE.ConeGeometry(1, 1, 4).toNonIndexed();
PYR.translate(0, 0.5, 0);
const ICO = new THREE.IcosahedronGeometry(1, 0).toNonIndexed();
const DOME = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed();
const SPH = new THREE.SphereGeometry(1, 10, 7).toNonIndexed();

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _n3 = new THREE.Matrix3();

export class Batch {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.ColorRepresentation) {
    _c.set(color);
    _n3.getNormalMatrix(m);
    const pa = g.attributes.position;
    const na = g.attributes.normal;
    for (let i = 0; i < pa.count; i++) {
      _v.fromBufferAttribute(pa, i).applyMatrix4(m);
      this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(na, i).applyMatrix3(_n3).normalize();
      this.n.push(_v.x, _v.y, _v.z);
      this.c.push(_c.r, _c.g, _c.b);
    }
  }
  shape(g: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: THREE.ColorRepresentation, rx = 0, ry = 0, rz = 0) {
    _q.setFromEuler(_e.set(rx, ry, rz));
    _m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz));
    this.add(g, _m, color);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation, ry = 0) {
    this.shape(BOX, x, y, z, w, h, d, color, 0, ry, 0);
  }
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: THREE.ColorRepresentation) {
    _c.set(color);
    for (const v of [a, b, c, a, c, d]) {
      this.p.push(v.x, v.y, v.z);
      this.n.push(0, 1, 0);
      this.c.push(_c.r, _c.g, _c.b);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat: THREE.Material) {
    return new THREE.Mesh(this.geometry(), mat);
  }
}

export type WorldBuild = {
  colliders: Rect[];
  mapBuildings: MapBuilding[];
  roadPoints: { x: number; z: number }[];
  parkingSpots: { x: number; z: number; yaw: number }[];
  weaponSpots: { x: number; z: number }[];
  sky: THREE.Mesh;
  interior: InteriorSystem | null;
};

function inCity(x: number, z: number, pad = 0) {
  for (const c of CITIES) {
    const h = cityHalf(c) + pad;
    if (Math.abs(x - c.x) < h && Math.abs(z - c.z) < h) return true;
  }
  return false;
}

export function buildWorld(scene: THREE.Scene): WorldBuild {
  buildGrid();
  BRIDGES.length = 0;
  const rand = mulberry32(1337);
  const colliders: Rect[] = [];
  const mapBuildings: MapBuilding[] = [];
  const roadPoints: { x: number; z: number }[] = [];
  const parkingSpots: { x: number; z: number; yaw: number }[] = [];
  const weaponSpots: { x: number; z: number }[] = [];
  let interior: InteriorSystem | null = null;
  const lit = new THREE.MeshLambertMaterial({ vertexColors: true });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const roadMat = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const misc = new Batch();
  const miscGlow = new Batch();
  const roads = new Batch();
  const collide = (x: number, z: number, w: number, d: number) =>
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });

  // ---------- sky dome (follows camera) ----------
  const skyGeo = new THREE.SphereGeometry(1100, 24, 12);
  const skyCols: number[] = [];
  const top = new THREE.Color("#3d5a80");
  const hor = new THREE.Color("#c9d6df");
  const sp = skyGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const c = hor.clone().lerp(top, Math.pow(clamp(sp.getY(i) / 1100, 0, 1), 0.6));
    skyCols.push(c.r, c.g, c.b);
  }
  skyGeo.setAttribute("color", new THREE.Float32BufferAttribute(skyCols, 3));
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  scene.add(sky);

  // clouds
  const clouds = new Batch();
  for (let i = 0; i < 45; i++) {
    const cx = (rand() - 0.5) * 2200;
    const cz = (rand() - 0.5) * 1800;
    const cy = 230 + rand() * 60;
    for (let k = 0; k < 4; k++) clouds.shape(SPH, cx + k * 22 - 30, cy + rand() * 6, cz + rand() * 12, 26 + rand() * 18, 8 + rand() * 5, 16 + rand() * 12, "#eef2f5");
  }
  scene.add(clouds.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false })));

  // ---------- terrain ----------
  const tGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEG, SEG);
  tGeo.rotateX(-Math.PI / 2);
  const pos = tGeo.attributes.position;
  const cols: number[] = [];
  const C = {
    sand: new THREE.Color("#d9c38f"),
    grass: new THREE.Color("#5f8f3e"),
    grass2: new THREE.Color("#7aa547"),
    forest: new THREE.Color("#3a6629"),
    rock: new THREE.Color("#7b746c"),
    snow: new THREE.Color("#f3f6f9"),
    city: new THREE.Color("#8d8f86"),
    farm: new THREE.Color("#a9b04a"),
  };
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const c = Math.round((x + HALF) / CELL);
    const r = Math.round((z + HALF) / CELL);
    const h = GRID![r * (SEG + 1) + c];
    pos.setY(i, h);
    if (h < 1.6) tmp.copy(C.sand);
    else if (h > 105) tmp.copy(C.snow);
    else if (h > 40) tmp.copy(C.rock).lerp(C.snow, smooth(70, 105, h));
    else if (inCity(x, z, 8)) tmp.copy(C.city);
    else {
      const desert = DESERTS.find((d) => ell(d, x, z) < 1);
      if (desert) tmp.set(desert.color).lerp(C.sand, (noise(x * 3, z * 3) + 1) * 0.15);
      else if (FORESTS.some((f) => ell(f, x, z) < 1)) tmp.copy(C.forest);
      else if (Math.hypot(x - 110, z + 340) < 90) tmp.copy(C.farm).lerp(C.grass2, (Math.sin(x * 0.2) > 0 ? 0.6 : 0));
      else tmp.copy(C.grass).lerp(C.grass2, (noise(x * 3, z * 3) + 1) / 2);
      if (z < -380 && h > 25) tmp.lerp(C.snow, 0.5);
    }
    cols.push(tmp.r, tmp.g, tmp.b);
  }
  tGeo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  tGeo.computeVertexNormals();
  scene.add(new THREE.Mesh(tGeo, new THREE.MeshLambertMaterial({ vertexColors: true })));

  // sea + glacier lake
  const water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ color: "#2b7bb0", transparent: true, opacity: 0.88 }));
  water.rotation.x = -Math.PI / 2;
  scene.add(water);
  const gl = LAKES[1];
  const glacier = new THREE.Mesh(new THREE.CircleGeometry(gl.r + 6, 24), new THREE.MeshLambertMaterial({ color: "#7fd0e8" }));
  glacier.rotation.x = -Math.PI / 2;
  glacier.position.set(gl.x, GLACIER_LEVEL, gl.z);
  scene.add(glacier);

  // ---------- highways (draped ribbons, auto bridges) ----------
  const L = new THREE.Vector3();
  const R = new THREE.Vector3();
  const L2 = new THREE.Vector3();
  const R2 = new THREE.Vector3();
  HIGHWAYS.forEach((line: Pt[]) => {
    for (let s = 0; s < line.length - 1; s++) {
      const [ax, az] = line[s];
      const [bx, bz] = line[s + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const steps = Math.ceil(len / 6);
      const nx = -(bz - az) / len;
      const nz = (bx - ax) / len;
      let px = ax;
      let pz = az;
      let py = Math.max(terrainAt(ax, az), 0) + 0.25;
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const x = ax + (bx - ax) * t;
        const z = az + (bz - az) * t;
        const ground = terrainAt(x, z);
        const bridge = ground < 2.6;
        const y = (bridge ? 3.2 : ground) + 0.25;
        L.set(px + nx * HW_HALF, py, pz + nz * HW_HALF);
        R.set(px - nx * HW_HALF, py, pz - nz * HW_HALF);
        L2.set(x + nx * HW_HALF, y, z + nz * HW_HALF);
        R2.set(x - nx * HW_HALF, y, z - nz * HW_HALF);
        roads.quad(L, L2, R2, R, "#34363b");
        if (k % 2 === 0) {
          roads.quad(
            new THREE.Vector3(px + nx * 0.15, py + 0.03, pz + nz * 0.15),
            new THREE.Vector3(x + nx * 0.15, y + 0.03, z + nz * 0.15),
            new THREE.Vector3(x - nx * 0.15, y + 0.03, z - nz * 0.15),
            new THREE.Vector3(px - nx * 0.15, py + 0.03, pz - nz * 0.15),
            "#e9d27a",
          );
        }
        if (bridge || terrainAt(px, pz) < 2.6) {
          BRIDGES.push({ ax: px, az: pz, bx: x, bz: z, y: 3.2, minX: Math.min(px, x) - 8, maxX: Math.max(px, x) + 8, minZ: Math.min(pz, z) - 8, maxZ: Math.max(pz, z) + 8 });
          const ang = Math.atan2(bx - ax, bz - az);
          misc.box(x + nx * (HW_HALF + 0.2), 3.2, z + nz * (HW_HALF + 0.2), 0.3, 1, 6.2, "#b9bec6", ang);
          misc.box(x - nx * (HW_HALF + 0.2), 3.2, z - nz * (HW_HALF + 0.2), 0.3, 1, 6.2, "#b9bec6", ang);
          misc.box(x, 2.6, z, HW_HALF * 2 + 1, 0.6, 6.2, "#6d7177", ang);
          if (k % 4 === 0) misc.shape(CYL, x, -9, z, 1.2, 12, 1.2, "#8a8f96");
        }
        if (k % 9 === 0 && !bridge) parkingSpots.push({ x: x + nx * 9, z: z + nz * 9, yaw: Math.atan2(bx - ax, bz - az) });
        px = x;
        pz = z;
        py = y;
      }
    }
  });

  // ---------- cities ----------
  const box = (b: Batch, x: number, y: number, z: number, w: number, h: number, d: number, c: string) => b.box(x, y, z, w, h, d, c);
  CITIES.forEach((city, ci) => {
    const cb = new Batch();
    const cg = new Batch();
    const half = cityHalf(city);
    const len = half * 2 + ROAD_W;
    for (let k = 0; k <= city.n; k++) {
      const o = -half + k * PITCH;
      box(roads, city.x, 3.02, city.z + o - ROAD_W / 2, len, 0.08, ROAD_W, "#3b3d42");
      box(roads, city.x + o - ROAD_W / 2, 3.03, city.z, ROAD_W, 0.08, len, "#3b3d42");
      box(cg, city.x, 3.11, city.z + o - ROAD_W / 2, len, 0.02, 0.3, "#e9e4cf");
      box(cg, city.x + o - ROAD_W / 2, 3.12, city.z, 0.3, 0.02, len, "#e9e4cf");
      for (let j = 0; j <= city.n; j++) roadPoints.push({ x: city.x + o - 6 + 7, z: city.z - half + j * PITCH - 6 + 7 });
    }
    for (let ix = 0; ix < city.n; ix++) {
      for (let iz = 0; iz < city.n; iz++) {
        const X = city.x - half + PITCH / 2 + ix * PITCH;
        const Z = city.z - half + PITCH / 2 + iz * PITCH;
        const mid = Math.floor(city.n / 2);
        // sidewalk
        box(cb, X, 3.0, Z, PITCH - ROAD_W, 0.18, PITCH - ROAD_W, "#a5a49c");
        if (city.palms || ci === 0) {
          parkingSpots.push({ x: X + 20, z: Z + 6, yaw: 0 });
        }
        // ---- special blocks ----
        if (ix === mid - 1 && iz === mid - 1) {
          // central park + fountain
          box(cb, X, 3.18, Z, 30, 0.05, 30, "#5f9a45");
          cb.shape(CYL, X, 3.2, Z, 5, 0.8, 5, "#cfd6dc");
          cg.shape(CYL, X, 3.9, Z, 4.3, 0.1, 4.3, "#6fd3ff");
          cb.shape(CYL, X, 3.2, Z, 0.6, 4, 0.6, "#cfd6dc");
          collide(X, Z, 10, 10);
          weaponSpots.push({ x: X + 10, z: Z + 10 });
          continue;
        }
        if (ix === mid && iz === mid) {
          // landmark per city
          if (city.id === "aurora") {
            box(cb, X, 3.2, Z, 30, 10, 30, "#ecebe4");
            cb.shape(DOME, X, 13.2, Z, 12, 12, 12, "#e2c26a");
            for (let a = 0; a < 8; a++) cb.shape(CYL, X + Math.cos(a) * 16, 3.2, Z + Math.sin(a) * 16, 0.8, 9, 0.8, "#f4f2ea");
            collide(X, Z, 30, 30);
          } else if (city.id === "kiros") {
            cb.shape(CYL, X, 3.2, Z, 2.5, 130, 2.5, "#dfe5ec");
            cb.shape(SPH, X, 120, Z, 8, 5, 8, "#4a6b8a");
            cg.shape(CYL, X, 133, Z, 0.4, 14, 0.4, "#ff3b6b");
            collide(X, Z, 6, 6);
          } else if (city.id === "yurion") {
            box(cb, X - 9, 3.2, Z, 5, 20, 6, "#d9b98a");
            box(cb, X + 9, 3.2, Z, 5, 20, 6, "#d9b98a");
            box(cb, X, 23.2, Z, 23, 5, 6, "#d1ad7a");
            cb.shape(DOME, X, 28.2, Z, 5, 6, 5, "#e8d3a8");
            cb.shape(DOME, X - 9, 23.2, Z, 2.5, 3, 2.5, "#e8d3a8");
            cb.shape(DOME, X + 9, 23.2, Z, 2.5, 3, 2.5, "#e8d3a8");
            collide(X - 9, Z, 5, 6);
            collide(X + 9, Z, 5, 6);
          } else if (city.id === "sanora") {
            box(cb, X, 3.2, Z, 26, 8, 18, "#f0e6d6");
            cb.shape(DOME, X, 11.2, Z, 9, 9, 9, "#7c8c9c");
            collide(X, Z, 26, 18);
          } else {
            box(cb, X, 3.2, Z, 24, 30, 24, "#f5b8c8");
            box(cg, X, 20, Z, 24.4, 1.2, 24.4, "#2fe0c0");
            box(cg, X, 26, Z, 24.4, 1.2, 24.4, "#ff6fa8");
            collide(X, Z, 24, 24);
          }
          continue;
        }
        if (city.id === "aurora" && ix === 0 && iz === city.n - 1) {
          // Uncle Ravi's garage
          interior = new InteriorSystem(scene, X, 3.2, Z + 6.2);
          for (const r of interior.colliders) colliders.push(r);
          box(cg, X, 10.5, Z + 6.3, 14, 1.2, 0.3, "#ff3fa4");
          mapBuildings.push({ minX: X - 13, maxX: X + 13, minZ: Z - 14, maxZ: Z + 6, color: "#e0892e" });
          continue;
        }
        // ---- regular lots ----
        const centrality = 1 - Math.max(Math.abs(ix - (city.n - 1) / 2), Math.abs(iz - (city.n - 1) / 2)) / (city.n / 2);
        for (let a = -1; a <= 1; a += 2) {
          for (let b = -1; b <= 1; b += 2) {
            const w = 12 + rand() * 4;
            const d = 12 + rand() * 4;
            const hh = city.minH + Math.pow(rand(), 1.4) * (city.maxH - city.minH) * (0.4 + centrality * 0.6);
            const cx = X + a * 9;
            const cz = Z + b * 9;
            const col = city.palette[Math.floor(rand() * city.palette.length)];
            box(cb, cx, 3.2, cz, w, hh, d, col);
            box(cb, cx, 3.2 + hh, cz, w * 0.55, 2.2, d * 0.55, "#3a3f46");
            const bands = Math.min(9, Math.floor(hh / 6));
            for (let y = 1; y <= bands; y++) box(cb, cx, 3.2 + y * (hh / (bands + 1)), cz, w + 0.15, 1.1, d + 0.15, city.window);
            if (rand() < city.neon) box(cg, cx, 7.5, cz, w + 0.4, 0.6, d + 0.4, ["#c13cff", "#ff3fa4", "#2fd6ff", "#3ddc97"][Math.floor(rand() * 4)]);
            collide(cx, cz, w, d);
          }
        }
      }
    }
    scene.add(cb.mesh(lit), cg.mesh(glow));
  });

  // ---------- port (spawn) ----------
  const crateCols = ["#8b3a2b", "#2e6e8e", "#c58a2b", "#4a7a3a"];
  for (let i = 0; i < 8; i++) {
    const cx = -122 + (i % 4) * 12;
    const cz = 172 + Math.floor(i / 4) * 12;
    const g = heightAt(cx, cz);
    misc.box(cx, g, cz, 6, 2.6, 2.6, crateCols[i % 4]);
    collide(cx, cz, 6, 2.6);
    mapBuildings.push({ minX: cx - 3, maxX: cx + 3, minZ: cz - 1.3, maxZ: cz + 1.3, color: "#8b5a3a" });
  }
  misc.box(PLACES.harbor.x, 0.4, PLACES.harbor.z + 26, 12, 0.8, 22, "#7a5a3a");
  for (const cx of [-80, 10]) {
    misc.box(cx, 3, 196, 1.2, 22, 1.2, "#e0a21b");
    misc.box(cx + 4, 25, 196, 14, 1.2, 1.2, "#e0a21b");
  }

  // ---------- airports ----------
  const airport = (x: number, z: number, rot: number) => {
    const y = heightAt(x, z) + 0.05;
    misc.box(x, y, z, 260, 0.15, 26, "#2c2e33", rot);
    for (let k = -5; k <= 5; k++) miscGlow.box(x + Math.cos(rot) * k * 22, y + 0.16, z - Math.sin(rot) * k * 22, 8, 0.02, 0.6, "#ffffff", rot);
    misc.box(x - Math.sin(rot) * 40, y, z - Math.cos(rot) * 40, 60, 10, 18, "#cfd6dc", rot);
    misc.shape(CYL, x - Math.sin(rot) * 40 + 40, y, z - Math.cos(rot) * 40, 2, 20, 2, "#cfd6dc");
    miscGlow.shape(CYL, x - Math.sin(rot) * 40 + 40, y + 20, z - Math.cos(rot) * 40, 3.5, 3, 3.5, "#6fd3ff");
    collide(x - Math.sin(rot) * 40, z - Math.cos(rot) * 40, 60, 18);
    // parked plane
    const px = x - Math.sin(rot) * 22 - 50;
    const pz = z - Math.cos(rot) * 22;
    misc.shape(CYL, px, y + 3, pz, 2, 30, 2, "#f2f4f7", 0, 0, Math.PI / 2);
    misc.box(px - 15, y + 2.4, pz, 8, 1, 28, "#d9dde3");
    misc.box(px - 28, y + 3.5, pz, 3, 6, 0.6, "#ff2e7e");
    misc.shape(SPH, px - 30, y + 3, pz, 2, 2, 2, "#f2f4f7");
    misc.shape(SPH, px, y + 3, pz, 2, 2, 2, "#f2f4f7");
    weaponSpots.push({ x: x + 30, z: z - 30 });
  };
  airport(300, -120, 0);
  airport(650, 340, 0);

  // ---------- north radar base ----------
  {
    const x = 480;
    const z = -520;
    const y = heightAt(x, z);
    misc.box(x - 15, y, z, 18, 6, 12, "#5d6b4a");
    misc.shape(DOME, x + 12, y, z + 8, 8, 8, 8, "#f2f4f7");
    misc.shape(CYL, x + 10, y, z - 14, 0.8, 18, 0.8, "#9aa3ad");
    misc.shape(DOME, x + 10, y + 18, z - 14, 5, 2, 5, "#d9dde3", -1.1);
    miscGlow.shape(SPH, x + 10, y + 19, z - 14, 0.5, 0.5, 0.5, "#ff3b3b");
    collide(x - 15, z, 18, 12);
    collide(x + 12, z + 8, 14, 14);
    weaponSpots.push({ x: x - 2, z: z + 18 });
  }
  // ---------- Aurora Peak radio tower ----------
  {
    const y = heightAt(PEAK.x, PEAK.z);
    misc.box(PEAK.x + 6, y - 1, PEAK.z, 1, 26, 1, "#b33a3a");
    miscGlow.shape(SPH, PEAK.x + 6, y + 25, PEAK.z, 0.6, 0.6, 0.6, "#ff3b3b");
    collide(PEAK.x + 6, PEAK.z, 1.2, 1.2);
  }
  // ---------- ice village ----------
  for (let i = 0; i < 7; i++) {
    const x = 225 + Math.cos(i) * 30;
    const z = -470 + Math.sin(i) * 26;
    const y = heightAt(x, z);
    misc.box(x, y, z, 8, 4, 7, "#8a6a4a");
    misc.shape(PYR, x, y + 4, z, 6.5, 3, 5.5, "#f7f9fb", 0, Math.PI / 4, 0);
    collide(x, z, 8, 7);
  }
  // ---------- forest camp ----------
  for (let i = 0; i < 5; i++) {
    const x = -560 + Math.cos(i * 1.3) * 14;
    const z = -430 + Math.sin(i * 1.3) * 12;
    misc.shape(PYR, x, heightAt(x, z), z, 3, 3, 3, ["#d9643a", "#3d9a6a", "#e6c44a"][i % 3], 0, Math.PI / 4, 0);
  }
  miscGlow.shape(CONE, -560, heightAt(-560, -430), -430, 0.8, 1.6, 0.8, "#ff8a2a");
  weaponSpots.push({ x: -552, z: -420 });
  // ---------- waterfalls ----------
  {
    const x = -459;
    const z = -372;
    const y = heightAt(x, z + 12);
    misc.shape(ICO, x, y + 8, z - 6, 22, 18, 10, "#6b665e");
    collide(x, z - 6, 36, 14);
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(10, 24), new THREE.MeshBasicMaterial({ color: "#cfefff", transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
    fall.position.set(x, y + 10, z + 4.5);
    scene.add(fall);
  }
  // ---------- Pine Valley farms ----------
  for (let i = 0; i < 6; i++) {
    const x = 70 + (i % 3) * 32;
    const z = -370 + Math.floor(i / 3) * 40;
    const y = heightAt(x, z);
    misc.box(x, y + 0.02, z, 26, 0.12, 30, ["#c9b44a", "#7aa547", "#a3843a"][i % 3]);
  }
  for (const [x, z] of [[160, -300], [150, -380]]) {
    const y = heightAt(x, z);
    misc.box(x, y, z, 12, 7, 9, "#a8322a");
    misc.shape(PYR, x, y + 7, z, 8.5, 4, 6.5, "#5a3a2a", 0, Math.PI / 4, 0);
    collide(x, z, 12, 9);
  }
  weaponSpots.push({ x: 130, z: -330 });
  // ---------- Sahara pyramids ----------
  for (const [x, z, s] of [[600, -230, 40], [650, -170, 28], [560, -150, 20]]) {
    misc.shape(PYR, x, heightAt(x, z) - 1, z, s, s * 0.9, s, "#d9b06a", 0, Math.PI / 4, 0);
    collide(x, z, s * 1.2, s * 1.2);
  }
  weaponSpots.push({ x: 560, z: -190 });
  // ---------- Aky village ----------
  for (let i = 0; i < 9; i++) {
    const x = 170 + (i % 3) * 18 - 18;
    const z = 520 + Math.floor(i / 3) * 16 - 16;
    const y = heightAt(x, z);
    misc.box(x, y, z, 9, 4.5, 8, "#c98a55");
    misc.box(x, y, z + 4.05, 2, 2.6, 0.1, "#4a2c18");
    collide(x, z, 9, 8);
  }
  weaponSpots.push({ x: 140, z: 545 });
  // ---------- Sunset Beach ----------
  for (let i = 0; i < 8; i++) {
    const x = -260 + i * 16;
    const z = 640 + Math.sin(i) * 10;
    const y = heightAt(x, z);
    misc.shape(CYL, x, y, z, 0.12, 2.6, 0.12, "#eeeeee");
    misc.shape(CONE, x, y + 2.2, z, 2.4, 0.9, 2.4, ["#ff4f8b", "#ffd23f", "#2fd6ff"][i % 3]);
  }
  weaponSpots.push({ x: -200, z: 625 });

  // ---------- trees (instanced, one draw call per species) ----------
  const pine = new Batch();
  pine.shape(CYL, 0, 0, 0, 0.3, 2.5, 0.3, "#5b3b23");
  pine.shape(CONE, 0, 1.8, 0, 2.2, 4.5, 2.2, "#2f5e2c");
  pine.shape(CONE, 0, 4.2, 0, 1.6, 3.5, 1.6, "#386b32");
  const broad = new Batch();
  broad.shape(CYL, 0, 0, 0, 0.3, 3, 0.35, "#5b3b23");
  broad.shape(ICO, 0, 4.5, 0, 2.4, 2.2, 2.4, "#3f7f34");
  broad.shape(ICO, 0.8, 5.6, 0.5, 1.5, 1.4, 1.5, "#4d8f3c");
  const palm = new Batch();
  palm.shape(CYL, 0, 0, 0, 0.22, 7, 0.22, "#8a6a45", 0.1, 0, 0);
  for (let k = 0; k < 6; k++) palm.shape(BOX, Math.sin(k) * 1.4, 7.2, Math.cos(k) * 1.4, 0.8, 0.12, 3.4, "#3f9a3a", -0.35, k, 0);
  const spots: Record<string, THREE.Matrix4[]> = { pine: [], broad: [], palm: [], rock: [] };
  const put = (k: string, x: number, y: number, z: number, s: number) => spots[k].push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(0, rand() * 6, 0)).clone(), new THREE.Vector3(s, s, s)));
  for (let tries = 0; tries < 14000; tries++) {
    const x = (rand() - 0.5) * 2200;
    const z = (rand() - 0.5) * 1500;
    const h = terrainAt(x, z);
    if (h < 2 || h > 95 || inCity(x, z, 20)) continue;
    if (Math.hypot(x - 300, z + 120) < 160 || Math.hypot(x - 650, z - 340) < 130) continue;
    const desert = DESERTS.some((d) => ell(d, x, z) < 1.05);
    const forest = FORESTS.some((f) => ell(f, x, z) < 1);
    if (desert) {
      if (rand() < 0.08) put("rock", x, h, z, 0.6 + rand() * 2);
      continue;
    }
    const coastal = h < 4 && terrainAt(x + 25, z) < 1;
    if ((coastal || x > 820 || inCity(x, z, 90)) && spots.palm.length < 420 && rand() < 0.5) put("palm", x, h, z, 0.8 + rand() * 0.5);
    else if ((forest || z < -330 || h > 30) && spots.pine.length < 1600) put("pine", x, h, z, 0.8 + rand() * 0.8);
    else if (spots.broad.length < 1000 && (forest || rand() < 0.35)) put("broad", x, h, z, 0.7 + rand() * 0.7);
  }
  const rockGeo = new Batch();
  rockGeo.shape(ICO, 0, 0.4, 0, 1.4, 1, 1.4, "#a8774a");
  const inst = (b: Batch, list: THREE.Matrix4[]) => {
    const im = new THREE.InstancedMesh(b.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), Math.max(1, list.length));
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.count = list.length;
    im.frustumCulled = false;
    scene.add(im);
  };
  inst(pine, spots.pine);
  inst(broad, spots.broad);
  inst(palm, spots.palm);
  inst(rockGeo, spots.rock);

  scene.add(misc.mesh(lit), miscGlow.mesh(glow), roads.mesh(roadMat));
  return { colliders, mapBuildings, roadPoints, parkingSpots, weaponSpots, sky, interior };
}
