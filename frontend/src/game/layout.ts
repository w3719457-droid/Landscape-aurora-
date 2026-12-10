// World layout of the Aurora Universe, scaled from the reference map.
// x = east, z = south. 1 unit = 1 metre.

export const WORLD_SIZE = 2400;
export const HALF = WORLD_SIZE / 2;
export const PITCH = 48;
export const ROAD_W = 12;

export type Ellipse = { x: number; z: number; rx: number; rz: number };
export type Pt = [number, number];

export function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}
export function smooth(a: number, b: number, v: number) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
export function noise(x: number, z: number) {
  return (
    Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.009 + 0.7) * 0.5 +
    Math.sin(x * 0.027 - z * 0.023) * 0.3 +
    Math.sin(x * 0.067 + z * 0.059) * 0.12
  );
}
function ridge(x: number, z: number) {
  const a = 1 - Math.abs(Math.sin(x * 0.013 + 0.4) * Math.cos(z * 0.017 - 0.3));
  const b = 1 - Math.abs(Math.sin(x * 0.031 - z * 0.027 + 1.1));
  return a * 0.65 + b * 0.35;
}
export function ell(e: Ellipse, x: number, z: number) {
  return Math.hypot((x - e.x) / e.rx, (z - e.z) / e.rz);
}

// ---------------- regions ----------------
export const LAND: Ellipse[] = [
  { x: 0, z: 0, rx: 560, rz: 470 }, // central (Aurora)
  { x: -720, z: -140, rx: 300, rz: 280 }, // Kiros
  { x: -620, z: 340, rx: 300, rz: 280 }, // Yurion
  { x: -60, z: -520, rx: 620, rz: 220 }, // northern mountains
  { x: -480, z: -400, rx: 300, rz: 260 }, // Emerald forest
  { x: 520, z: 160, rx: 260, rz: 290 }, // Sanora
  { x: 640, z: -360, rx: 260, rz: 220 }, // Thunder range
  { x: 0, z: 470, rx: 380, rz: 230 }, // Aky south
  { x: 480, z: -120, rx: 240, rz: 200 }, // Sahara
  { x: 960, z: -80, rx: 170, rz: 190 }, // Veridan island
];
export const NORTH: Ellipse = { x: -60, z: -520, rx: 620, rz: 220 };
export const THUNDER: Ellipse = { x: 640, z: -360, rx: 260, rz: 220 };
export const DESERTS: (Ellipse & { name: string; color: string })[] = [
  { name: "Sahara Desert", x: 540, z: -170, rx: 200, rz: 140, color: "#d69a5a" },
  { name: "Aky Desert", x: -40, z: 400, rx: 250, rz: 140, color: "#d9a866" },
];
export const FORESTS: (Ellipse & { name: string })[] = [
  { name: "Emerald Forest", x: -480, z: -380, rx: 280, rz: 210 },
  { name: "Yurion Green", x: -620, z: 520, rx: 200, rz: 110 },
];
export const PEAK = { x: -45, z: -576 };

export type CityDef = {
  id: string;
  name: string;
  sub: string;
  x: number;
  z: number;
  n: number;
  palette: string[];
  window: string;
  minH: number;
  maxH: number;
  neon: number;
  palms: boolean;
  color: string;
};

export const CITIES: CityDef[] = [
  { id: "aurora", name: "Aurora City", sub: "Capital", x: 0, z: 0, n: 6, palette: ["#6f7782", "#8a7f72", "#4f5d6e", "#9aa3ad", "#5a4a42", "#2f3a4a"], window: "#a9c7e6", minH: 12, maxH: 95, neon: 0.25, palms: false, color: "#2fd6ff" },
  { id: "kiros", name: "Kiros City", sub: "Seoul inspired", x: -760, z: -130, n: 5, palette: ["#3d5a73", "#5d7f99", "#2a3b4d", "#8fa9bf", "#e0e6ee"], window: "#7fe3ff", minH: 25, maxH: 120, neon: 0.4, palms: false, color: "#5aa9ff" },
  { id: "yurion", name: "Yurion City", sub: "Mumbai + Delhi inspired", x: -640, z: 330, n: 5, palette: ["#c9a46a", "#d98c6a", "#e8d9b5", "#b5725a", "#e3b7c8", "#9fb38a"], window: "#4a3b2e", minH: 8, maxH: 48, neon: 0.15, palms: true, color: "#ffc93c" },
  { id: "sanora", name: "Sanora City", sub: "Los Angeles inspired", x: 560, z: 150, n: 5, palette: ["#e3d3b8", "#c8b08f", "#f0e6d6", "#9aa7b5", "#d7c3a5"], window: "#6fa8d6", minH: 8, maxH: 70, neon: 0.3, palms: true, color: "#ff4f8b" },
  { id: "veridan", name: "Veridan City", sub: "Miami + Rio inspired", x: 960, z: -80, n: 4, palette: ["#9fe3d0", "#f5b8c8", "#f4f1e8", "#ffd9a0", "#a8d8f0"], window: "#3a8fb7", minH: 8, maxH: 45, neon: 0.45, palms: true, color: "#3ddc97" },
];
export const cityHalf = (c: CityDef) => (c.n * PITCH) / 2;

// areas flattened for landmarks
export const FLATS: { x: number; z: number; r: number; min?: number }[] = [
  { x: 300, z: -120, r: 150, min: 3 }, // Aurora airport
  { x: 650, z: 340, r: 120, min: 3 }, // Sanora airport
  { x: 480, z: -520, r: 55 }, // North radar base
  { x: 225, z: -470, r: 60 }, // Ice village
  { x: -560, z: -430, r: 35 }, // Forest camp
  { x: 110, z: -340, r: 90 }, // Pine valley farms
  { x: 170, z: 520, r: 60 }, // Aky village
];

export const RING = { x: 0, z: 0, r: 215, hw: 9 };
export const RIVERS: Pt[][] = [
  [
    [27, -235],
    [6, -206],
  ],
  [
    [-150, 155],
    [-300, 300],
    [-380, 420],
    [-420, 560],
    [-440, 720],
  ],
  [
    [-459, -360],
    [-520, -230],
    [-560, -60],
    [-520, 120],
    [-400, 220],
    [-300, 300],
  ],
];
export const RIVER_HW = 9;

export const LAKES = [
  { name: "Pine Valley Lake", x: 27, z: -275, r: 50, high: false },
  { name: "Glacier Lake", x: -72, z: -470, r: 45, high: true },
];

export const HIGHWAYS: Pt[][] = [
  [[-150, 0], [-300, -40], [-500, -100], [-640, -130]],
  [[-100, 150], [-250, 250], [-400, 310], [-520, 330]],
  [[150, 0], [300, 40], [440, 130]],
  [[680, 60], [780, -20], [864, -60]],
  [[0, -150], [60, -250], [90, -340], [150, -420], [225, -470], [360, -520], [480, -520]],
  [[0, 150], [40, 300], [170, 500], [0, 600], [-200, 640]],
  [[560, 30], [540, -110], [420, -120]],
  [[-640, -10], [-640, 210]],
];
export const HW_HALF = 6;

export const PLACES = {
  spawn: { x: -40, z: 172 },
  hospital: { x: -40, z: 172 },
  garage: { x: -120, z: 144 },
  market: [
    { x: 48, z: 48 },
    { x: 96, z: -48 },
    { x: 0, z: -96 },
  ],
  harbor: { x: -40, z: 182 },
  peak: { x: PEAK.x, z: PEAK.z },
};

export const LANDMARKS: { name: string; x: number; z: number; big?: boolean }[] = [
  ...CITIES.map((c) => ({ name: c.name.toUpperCase(), x: c.x, z: c.z, big: true })),
  { name: "Aurora Peak", x: PEAK.x, z: PEAK.z - 30 },
  { name: "Frost Peak", x: 160, z: -600 },
  { name: "Glacier Lake", x: -72, z: -470 },
  { name: "Ice Village", x: 225, z: -470 },
  { name: "North Radar Base", x: 480, z: -520 },
  { name: "Thunder Range", x: 650, z: -380 },
  { name: "Emerald Forest", x: -480, z: -360 },
  { name: "Forest Camp", x: -560, z: -430 },
  { name: "Waterfalls", x: -459, z: -360 },
  { name: "Pine Valley", x: 110, z: -330 },
  { name: "Sahara Desert", x: 540, z: -180 },
  { name: "Aky Desert", x: -40, z: 400 },
  { name: "Aky Village", x: 170, z: 520 },
  { name: "Sunset Beach", x: -200, z: 650 },
  { name: "Airport", x: 300, z: -120 },
  { name: "Airport", x: 650, z: 340 },
  { name: "Port", x: -40, z: 200 },
];

// ---------------- terrain ----------------
function landValue(x: number, z: number) {
  let land = -1;
  for (const b of LAND) land = Math.max(land, 1 - ell(b, x, z));
  return land + noise(z * 0.35, x * 0.35) * 0.05;
}

function base0(x: number, z: number) {
  let h = 4 + noise(x * 0.6, z * 0.6) * 7;
  const mN = clamp((1 - ell(NORTH, x, z)) * 2.2, 0, 1) * smooth(-330, -440, z);
  h += mN * (50 + ridge(x, z) * 55);
  h += Math.max(0, 90 - Math.hypot(x - PEAK.x, z - PEAK.z) * 0.45) * mN;
  const mT = clamp((1 - ell(THUNDER, x, z)) * 2, 0, 1);
  h += mT * (35 + ridge(x * 1.3, z * 1.3) * 45);
  for (const d of DESERTS) {
    const k = smooth(1, 0.7, ell(d, x, z));
    if (k > 0) h = lerp(h, 5 + Math.sin(x * 0.05) * Math.cos(z * 0.04) * 3, k);
  }
  return h;
}

const FLAT_LEVELS = FLATS.map((f) => Math.max(f.min ?? -99, base0(f.x, f.z)));
const glacier = LAKES[1];
export const GLACIER_LEVEL = base0(glacier.x, glacier.z) - 5;

function segDist(px: number, pz: number, a: Pt, b: Pt) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(px - (a[0] + dx * t), pz - (a[1] + dz * t));
}
export function polyDist(px: number, pz: number, line: Pt[]) {
  let d = Infinity;
  for (let i = 0; i < line.length - 1; i++) d = Math.min(d, segDist(px, pz, line[i], line[i + 1]));
  return d;
}

export function terrainRaw(x: number, z: number) {
  let h = base0(x, z);
  FLATS.forEach((f, i) => {
    const k = smooth(f.r + 30, f.r, Math.hypot(x - f.x, z - f.z));
    if (k > 0) h = lerp(h, FLAT_LEVELS[i], k);
  });
  for (const c of CITIES) {
    const half = cityHalf(c);
    const cd = Math.max(Math.abs(x - c.x), Math.abs(z - c.z));
    const f = smooth(half + 50, half + 8, cd);
    if (f > 0) h = lerp(h, 3, f);
  }
  for (const l of LAKES) {
    const d = Math.hypot(x - l.x, z - l.z);
    const k = smooth(l.r + 14, l.r, d);
    if (k > 0) h = lerp(h, l.high ? GLACIER_LEVEL - 4 : -3, k);
  }
  const rd = Math.abs(Math.hypot(x - RING.x, z - RING.z) - RING.r);
  let k = smooth(RING.hw + 14, RING.hw, rd);
  for (const r of RIVERS) k = Math.max(k, smooth(RIVER_HW + 14, RIVER_HW, polyDist(x, z, r)));
  if (k > 0) h = lerp(h, -2.5, k);
  const land = landValue(x, z);
  return lerp(-9, h, smooth(0, 0.1, land));
}

export function regionAt(x: number, z: number) {
  for (const c of CITIES) {
    const half = cityHalf(c) + 40;
    if (Math.abs(x - c.x) < half && Math.abs(z - c.z) < half) return c.name;
  }
  if (Math.hypot(x - 300, z + 120) < 150) return "Aurora Airport";
  if (Math.hypot(x - 650, z - 340) < 120) return "Sanora Airport";
  if (Math.hypot(x - 480, z + 520) < 70) return "North Radar Base";
  if (Math.hypot(x - 225, z + 470) < 70) return "Ice Village";
  if (Math.hypot(x - 170, z - 520) < 70) return "Aky Village";
  if (Math.hypot(x + 200, z - 640) < 110) return "Sunset Beach";
  if (Math.hypot(x - 110, z + 330) < 120) return "Pine Valley";
  if (Math.hypot(x - PEAK.x, z - PEAK.z) < 120) return "Aurora Peak";
  for (const d of DESERTS) if (ell(d, x, z) < 1) return d.name;
  for (const f of FORESTS) if (ell(f, x, z) < 1) return f.name;
  if (ell(THUNDER, x, z) < 0.8) return "Thunder Mountain Range";
  if (z < -400) return "Frost Peak Region";
  if (Math.hypot(x, z) < 260) return "Aurora Riverside";
  return "Aurora Island";
}
