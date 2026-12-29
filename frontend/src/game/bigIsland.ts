// Big island world for Aurora. Replaces the old 2.4 km map with a streamed 108 x 197 km island.
// Same exports the engine already uses: heightAt, isWater, buildWorld, PLACES, zoneName, clamp, mulberry32.
import * as THREE from "three";
import { C64, H64, M64 } from "./islandData";

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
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

export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
export type MapBuilding = Rect & { color: string };

// ---- source map: 1136 x 2080 px, 94.94 m per pixel ----
export const MPP = 94.9428749853648;
export const IW = 1136;
export const IH = 2080;
export const WORLD_W = IW * MPP;
export const WORLD_D = IH * MPP;
export const WORLD_SIZE = Math.max(WORLD_W, WORLD_D);
const NX = 284;
const NY = 520;
const CITY_W = 568;
const CITY_H = 1040;
export const CHUNK = 400; // metres per chunk side
export const STREAM_RADIUS = 3; // chunks loaded around the player (7 x 7)

const bytes = (s: string) => Uint8Array.from(atob(s), (c: string) => c.charCodeAt(0));
const HEIGHT = bytes(H64);
const COLOR = bytes(C64);
const CITY = bytes(M64);

// Game (0,0) is a city block near the island centre, so story positions near the origin still work.
export const ORIGIN = { x: 0, z: 0 };

function mapHeight(mx: number, mz: number) {
  const fx = clamp((mx / WORLD_W) * (NX - 1), 0, NX - 1.001);
  const fz = clamp((mz / WORLD_D) * (NY - 1), 0, NY - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j;
  const at = (p: number, q: number) => HEIGHT[q * NX + p] / 2 - 8;
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
}
function mapCity(mx: number, mz: number) {
  const u = Math.floor((mx / WORLD_W) * CITY_W), v = Math.floor((mz / WORLD_D) * CITY_H);
  if (u < 0 || v < 0 || u >= CITY_W || v >= CITY_H) return false;
  const k = v * CITY_W + u;
  return ((CITY[k >> 3] >> (7 - (k & 7))) & 1) === 1;
}
(function findOrigin() {
  for (let r = 0; r < 80000; r += 200)
    for (let t = 0; t < 6.28; t += 0.2) {
      const x = WORLD_W * 0.5 + Math.cos(t) * r, z = WORLD_D * 0.4 + Math.sin(t) * r;
      const mx = Math.floor(x / 200) * 200 + 100, mz = Math.floor(z / 200) * 200 + 100;
      if (mapCity(mx, mz) && mapHeight(mx, mz) > 1.5) {
        ORIGIN.x = Math.floor(x / 200) * 200 + 8;
        ORIGIN.z = Math.floor(z / 200) * 200 + 100;
        return;
      }
    }
})();
export const terrainAt = (x: number, z: number) => mapHeight(x + ORIGIN.x, z + ORIGIN.z);
// Where feet and wheels rest: city blocks are flat slabs, so stand on the slab, not the raw terrain.
export function heightAt(x: number, z: number) {
  const cx = Math.floor((x + ORIGIN.x) / 200) * 200 + 100 - ORIGIN.x;
  const cz = Math.floor((z + ORIGIN.z) / 200) * 200 + 100 - ORIGIN.z;
  return mapCity(cx + ORIGIN.x, cz + ORIGIN.z) && terrainAt(cx, cz) > 1.5 ? terrainAt(cx, cz) + 0.26 : terrainAt(x, z);
}
export const isWater = (x: number, z: number) => terrainAt(x, z) < 1.5;

export const isCity = (x: number, z: number) => mapCity(x + ORIGIN.x, z + ORIGIN.z) && terrainAt(x, z) > 1.5;
export const PLACES = { spawn: { x: 0, z: 0 }, hospital: { x: 20, z: 0 }, garage: { x: -20, z: 0 }, market: [{ x: 50, z: 50 }], harbor: { x: 0, z: 0 }, peak: { x: 0, z: 0 } };
export const zoneName = (x: number, z: number) => (isCity(x, z) ? "City" : terrainAt(x, z) > 30 ? "Highlands" : terrainAt(x, z) < 1.5 ? "Sea" : "Countryside");

export type WorldBuild = {
  colliders: Rect[];
  mapBuildings: MapBuilding[];
  roadPoints: { x: number; z: number }[];
  parkingSpots: { x: number; z: number; yaw: number }[];
  weaponSpots: { x: number; z: number }[];
  sky: THREE.Mesh;
  update: (x: number, z: number) => void; // call every frame with the player position
};

const BOX = new THREE.BoxGeometry(1, 1, 1);
function addBox(g: THREE.Group, m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
  const o = new THREE.Mesh(BOX, m);
  o.position.set(x, y, z);
  o.scale.set(w, h, d);
  g.add(o);
}

export function buildWorld(scene: THREE.Scene): WorldBuild {
  const colliders: Rect[] = [];
  const roadPoints: { x: number; z: number }[] = [];
  const parkingSpots: { x: number; z: number; yaw: number }[] = [];
  const weaponSpots: { x: number; z: number }[] = [];
  const chunkData = new Map<string, { group: THREE.Group; colliders: Rect[]; roads: object[]; parks: object[] }>();

  // sky dome
  const skyGeo = new THREE.SphereGeometry(1400, 24, 12);
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ color: "#87c5ee", side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  scene.add(sky);

  const sea = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000, 24, 24), new THREE.MeshStandardMaterial({ color: "#2b7bb0", roughness: 0.15, metalness: 0.2 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, -1, 0);
  scene.add(sea);

  const ground = new THREE.MeshStandardMaterial({ vertexColors: true });
  const tint = new THREE.Color();
  const walk = new THREE.MeshStandardMaterial({ color: "#8d9096" });
  const tar = new THREE.MeshStandardMaterial({ color: "#33363d", roughness: 0.55 });
  const line = new THREE.MeshBasicMaterial({ color: "#e8c33a" });
  const wallMats = ["#b98a6a", "#9aa3ad", "#d2c6b0", "#6f7f99"].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, metalness: 0.1 }));
  const neon = ["#ff3fa4", "#2fd8ff", "#b46bff", "#ffb02e"].map((c) => new THREE.MeshBasicMaterial({ color: c }));

  function buildChunk(cx: number, cz: number) {
    const key = cx + "," + cz;
    const group = new THREE.Group();
    const local: Rect[] = [];
    const roadStart = roadPoints.length, parkStart = parkingSpots.length;
    const geo = new THREE.PlaneGeometry(CHUNK, CHUNK, 20, 20);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    const colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + (cx + 0.5) * CHUNK - (ORIGIN.x % CHUNK);
      const z = p.getZ(i) + (cz + 0.5) * CHUNK - (ORIGIN.z % CHUNK);
      const flat = heightAt(x, z);
      p.setXYZ(i, x, flat !== terrainAt(x, z) ? flat - 0.6 : terrainAt(x, z), z);
      const u = clamp(Math.floor(((x + ORIGIN.x) / WORLD_W) * NX), 0, NX - 1);
      const v = clamp(Math.floor(((z + ORIGIN.z) / WORLD_D) * NY), 0, NY - 1);
      const k = (v * NX + u) * 3;
      tint.setRGB(COLOR[k] / 255, COLOR[k + 1] / 255, COLOR[k + 2] / 255, THREE.SRGBColorSpace);
      if (heightAt(x, z) !== terrainAt(x, z)) tint.set("#7c7f84");
      tint.toArray(colors, i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    group.add(new THREE.Mesh(geo, ground));

    // city blocks: four 200 m cells per chunk, deterministic per cell so they never change
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        const x = cx * CHUNK - (ORIGIN.x % CHUNK) + i * 200 + 100;
        const z = cz * CHUNK - (ORIGIN.z % CHUNK) + j * 200 + 100;
        if (!isCity(x, z)) continue;
        const y = terrainAt(x, z);
        let seed = ((Math.floor(x) * 73856093) ^ (Math.floor(z) * 19349663)) >>> 0;
        const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
        addBox(group, walk, x, y - 2, z, 200, 4.2, 200);
        addBox(group, tar, x - 92, y + 0.15, z, 16, 0.2, 200);
        addBox(group, tar, x, y + 0.16, z - 92, 200, 0.2, 16);
        addBox(group, line, x - 92, y + 0.28, z, 0.3, 0.05, 200);
        addBox(group, line, x, y + 0.29, z - 92, 200, 0.05, 0.3);
        roadPoints.push({ x: x - 92, z }, { x, z: z - 92 });
        parkingSpots.push({ x: x - 82, z: z + 20, yaw: 0 });
        for (let a = 0; a < 3; a++)
          for (let c = 0; c < 3; c++) {
            const bx = x - 55 + a * 55;
            const bz = z - 55 + c * 55;
            const w = 26 + rnd() * 14;
            const d = 26 + rnd() * 14;
            const h = 14 + rnd() * rnd() * 90;
            addBox(group, wallMats[Math.floor(rnd() * 4)], bx, y + h / 2, bz, w, h, d);
            local.push({ minX: bx - w / 2, maxX: bx + w / 2, minZ: bz - d / 2, maxZ: bz + d / 2 });
            if (rnd() < 0.6) addBox(group, neon[Math.floor(rnd() * 4)], bx - w / 2 - 0.3, y + 6 + rnd() * 6, bz, 0.3, 4, d * 0.6);
          }
      }
    scene.add(group);
    chunkData.set(key, { group, colliders: local, roads: roadPoints.slice(roadStart), parks: parkingSpots.slice(parkStart) });
    colliders.push(...local);
  }

  function dropChunk(key: string) {
    const c = chunkData.get(key)!;
    scene.remove(c.group);
    c.group.traverse((o: any) => o.geometry && o.geometry !== BOX && o.geometry.dispose());
    for (const r of c.colliders) {
      const i = colliders.indexOf(r);
      if (i >= 0) colliders.splice(i, 1);
    }
    for (const [list, mine] of [[roadPoints, c.roads], [parkingSpots, c.parks]] as [object[], object[]][])
      for (const item of mine) {
        const i = list.indexOf(item);
        if (i >= 0) list.splice(i, 1);
      }
    chunkData.delete(key);
  }

  function update(x: number, z: number) {
    const a = Math.floor((x + (ORIGIN.x % CHUNK)) / CHUNK);
    const b = Math.floor((z + (ORIGIN.z % CHUNK)) / CHUNK);
    const want = new Set<string>();
    for (let i = -STREAM_RADIUS; i <= STREAM_RADIUS; i++) for (let j = -STREAM_RADIUS; j <= STREAM_RADIUS; j++) want.add(a + i + "," + (b + j));
    for (const k of [...chunkData.keys()]) if (!want.has(k)) dropChunk(k);
    let made = 0;
    for (const k of want)
      if (!chunkData.has(k) && made < 2) {
        const [i, j] = k.split(",").map(Number);
        buildChunk(i, j);
        made++;
      }
    sky.position.set(x, 0, z);
    sea.position.set(x, -1, z);
  }
  update(PLACES.spawn.x, PLACES.spawn.z);
  for (let k = 0; k < 20; k++) update(PLACES.spawn.x, PLACES.spawn.z); // fill the first 49 chunks before the first frame

  return { colliders, mapBuildings: [], roadPoints, parkingSpots, weaponSpots, sky, update };
}
