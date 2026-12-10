import * as THREE from "three";
import { Platform } from "react-native";

import { animateHumanoid, createHumanoid, Humanoid, Look, setAnimDt } from "./character";
import { Line, MISSIONS } from "./story";
import { createVehicle, CAR_COLORS, Vehicle, VehicleKind } from "./vehicles";
import { createWeaponModel, createWeaponPickup } from "./weaponModels";
import { Ammo, defaultAmmo, isGun, START_OWNED, WeaponId, WEAPONS } from "./weapons";
import { buildWorld, clamp, heightAt, isWater, mulberry32, PLACES, Rect, WorldBuild, zoneName } from "./world";
import { selectInteraction, type InteractionCandidate } from "./interactions";
import { canSeeTarget, pursuitUnitTarget } from "./police";
import { PlayerState, type PlayerStateSave } from "./playerState";
import { stepVehicleDynamics, toggleVehicleFeature, VehicleFeature } from "./vehicleSystems";

export type SaveData = {
  money: number;
  missionIdx: number;
  ammo: Ammo;
  x: number;
  z: number;
  weaponIdx: number;
  owned?: WeaponId[];
  playerState?: PlayerStateSave;
};

export type Blip = { x: number; z: number };

export type HudSnapshot = {
  money: number;
  health: number;
  weaponIdx: number;
  clip: number;
  reserve: number;
  reloading: boolean;
  objective: string;
  missionTitle: string;
  px: number;
  pz: number;
  camYaw: number;
  enemies: Blip[];
  pickups: Blip[];
  marker: Blip | null;
  aiming: boolean;
  sprint: boolean;
  crouch: boolean;
  zone: string;
  driving: VehicleKind | null;
  kmh: number;
  wanted: number;
  police: Blip[];
  sirenNear: number;
  canEnter: VehicleKind | null;
  stamina: number;
  armor: number;
  interaction: string | null;
  interior: boolean;
};

export type GameEvent =
  | { type: "dialogue"; lines: Line[]; title: string }
  | { type: "money"; amount: number }
  | { type: "passed"; title: string; reward: number }
  | { type: "wasted" }
  | { type: "hurt" }
  | { type: "toast"; text: string }
  | { type: "sfx"; id: string };

type NPC = {
  h: Humanoid;
  pos: THREE.Vector3;
  yaw: number;
  health: number;
  kind: "enemy" | "civ";
  phase: number;
  speed: number;
  home: { x: number; z: number };
  goal: { x: number; z: number };
  attackCd: number;
  punchT: number;
  deadT: number | null;
  hasGun: boolean;
  aggro: boolean;
  flee: number;
  mission: boolean;
  police?: boolean;
  born?: number;
  callTimer: number;
  reported: boolean;
};

type Pickup = { mesh: THREE.Group; x: number; z: number; y: number; value: number; mission: boolean };
type ArmorPickup = { mesh: THREE.Group; x: number; z: number; readyAt: number };
type Projectile = { mesh: THREE.Mesh; vel: THREE.Vector3; t: number; contact: boolean; damage: number };
type Fx = { mesh: THREE.Mesh; t: number; max: number };
type Tracer = { line: THREE.Line; t: number };

export const KESHAV: Look = {
  skin: "#c68a5e",
  jacket: "#23262d",
  sleeve: "#8e1f24",
  pants: "#2f312c",
  cap: "#1b1b1f",
  shoes: "#e8e8e8",
  stripe: "#d94040",
  inner: "#2fb3c9",
  hair: "#1b1410",
  top: "jacket",
  rig: "punk",
};

const SKINS = ["#e0b18a", "#c68a5e", "#b07a52", "#8a5a3a", "#d6a07a", "#6e4630"];
const HAIRS = ["#1b1410", "#3a2a1e", "#5a3a22", "#2b2b2b", "#7a5a3a"];
const SHIRTS = ["#3a7bd5", "#e6c44a", "#f2f2f2", "#c75b8b", "#3d9a6a", "#d9643a", "#6b5bd6", "#8a8f99"];
const PANTS = ["#2d3b55", "#444444", "#5a6b4a", "#2a2a35", "#7a6a55", "#1f2a44"];
const SHOES = ["#5a3a22", "#222222", "#eeeeee", "#8a2a2a"];

function pick<T>(r: () => number, a: T[]) {
  return a[Math.floor(r() * a.length)];
}

function gangLook(r: () => number): Look {
  return {
    skin: pick(r, SKINS),
    jacket: "#141414",
    sleeve: "#141414",
    inner: pick(r, ["#b01818", "#2a2a2a"]),
    pants: pick(r, ["#3a2a2a", "#22252b", "#2f3a2a"]),
    cap: r() < 0.6 ? "#b01818" : undefined,
    hair: pick(r, HAIRS),
    hairStyle: r() < 0.25 ? "bald" : "short",
    shoes: "#222222",
    top: "jacket",
    rig: "casual_hoodie",
    tints: { Purple: "#141414", LightBlue: "#7a1010", White: "#2a2a2a" },
    scale: 0.97 + r() * 0.1,
    build: 1.05 + r() * 0.15,
  };
}

function civLook(r: () => number): Look {
  const female = r() < 0.45;
  const shirt = pick(r, SHIRTS);
  const jacket = r() < 0.35;
  return {
    skin: pick(r, SKINS),
    jacket: shirt,
    sleeve: jacket ? shirt : shirt,
    inner: "#f2f2f2",
    pants: pick(r, PANTS),
    shoes: pick(r, SHOES),
    hair: pick(r, HAIRS),
    hairStyle: female ? (r() < 0.6 ? "long" : "bun") : r() < 0.15 ? "bald" : "short",
    top: jacket ? "jacket" : "tshirt",
    female,
    rig: pick(r, ["casual_2", "suit", "worker", "beach"]),
    tints: r() < 0.5 ? { LightBlue: pick(r, SHIRTS), Purple: pick(r, SHIRTS), Grey: pick(r, PANTS) } : undefined,
    scale: female ? 0.9 + r() * 0.08 : 0.95 + r() * 0.1,
    build: female ? 0.88 + r() * 0.08 : 0.95 + r() * 0.15,
  };
}

const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();

function angleLerp(a: number, b: number, t: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export class Game {
  gl: any;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  world: WorldBuild;
  colliders: Rect[];
  onEvent: (e: GameEvent) => void;
  onHud: (h: HudSnapshot) => void;

  input = {
    moveX: 0,
    moveY: 0,
    lookDX: 0,
    lookDY: 0,
    sprint: false,
    crouch: false,
    jump: false,
    punch: false,
    fire: false,
    action: false,
    fireTap: false,
  };
  vehicles: Vehicle[] = [];
  driving: Vehicle | null = null;
  vehicleTransition: { vehicle: Vehicle; entering: boolean; time: number; x: number; z: number } | null = null;
  lastKnownPlayer = { x: 0, z: 0 };
  searchTime = 0;
  lookIdle = 0;
  owned: Set<WeaponId> = new Set(START_OWNED);
  playerState: PlayerState;
  weaponPickups: { mesh: THREE.Group; id: WeaponId; x: number; z: number; y: number; t: number }[] = [];
  armorPickups: ArmorPickup[] = [];
  stepT = 0;
  wanted = 0;
  wantedT = 0;
  policeSpawnT = 0;
  sirenT = 0;
  policeCars: { v: Vehicle; deployed: boolean; stuck: number; born: number }[] = [];
  traffic: { v: Vehicle; tx: number; tz: number; px: number; pz: number; stuck: number }[] = [];
  visT = 0;

  paused = false;
  timeScale = 1;
  running = true;

  player: Humanoid;
  pos = new THREE.Vector3();
  vy = 0;
  onGround = true;
  facing = Math.PI;
  phase = 0;
  speed = 0;
  health = 100;
  dead = false;
  deadT = 0;
  lastHurt = 0;
  punchT = 0;
  punchHit = true;
  money = 0;
  weaponIdx = 0;
  ammo: Ammo;
  cooldown = 0;
  reloadT = 0;
  camYaw = 0;
  camPitch = 0.28;

  npcs: NPC[] = [];
  pickups: Pickup[] = [];
  projectiles: Projectile[] = [];
  fx: Fx[] = [];
  tracers: Tracer[] = [];
  flash: THREE.Mesh;
  marker: THREE.Group;
  markerTarget: { x: number; z: number } | null = null;

  missionIdx = 0;
  missionState: "intro" | "active" | "outro" | "free" = "intro";
  missionKills = 0;

  clock = 0;
  hudT = 0;
  lastW = 0;
  lastH = 0;
  rand = mulberry32(Date.now() % 100000);

  constructor(
    gl: any,
    save: SaveData | null,
    onEvent: (e: GameEvent) => void,
    onHud: (h: HudSnapshot) => void,
  ) {
    this.gl = gl;
    this.onEvent = onEvent;
    this.onHud = onHud;
    if (Platform.OS !== "web") {
      const orig = gl.pixelStorei.bind(gl);
      gl.pixelStorei = (p: number, v: any) => {
        if (p === gl.UNPACK_FLIP_Y_WEBGL || p === gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL || p === gl.UNPACK_COLORSPACE_CONVERSION_WEBGL) return;
        orig(p, v);
      };
    }
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    const canvas: any = {
      width: w,
      height: h,
      style: {},
      addEventListener: () => {},
      removeEventListener: () => {},
      clientWidth: w,
      clientHeight: h,
      getContext: () => gl,
      setAttribute: () => {},
    };
    this.renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.lastW = w;
    this.lastH = h;

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.1, 1600);
    this.scene.background = new THREE.Color("#c9d6df");
    this.scene.fog = new THREE.Fog("#c9d6df", 140, 820);
    this.scene.add(new THREE.HemisphereLight("#e8f0ff", "#5a6a48", 1.6));
    const sun = new THREE.DirectionalLight("#fff3dd", 2.0);
    sun.position.set(120, 200, 80);
    this.scene.add(sun);

    this.world = buildWorld(this.scene);
    this.colliders = this.world.colliders;

    this.player = createHumanoid(KESHAV);
    this.scene.add(this.player.root);

    // effects pools
    this.flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 6, 4),
      new THREE.MeshBasicMaterial({ color: "#ffd27a" }),
    );
    this.flash.position.set(0, 0.03, 0.4);
    this.flash.visible = false;
    this.player.gun.add(this.flash);
    for (let i = 0; i < 8; i++) {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: "#ffe08a" }));
      line.visible = false;
      line.frustumCulled = false;
      this.scene.add(line);
      this.tracers.push({ line, t: 0 });
    }

    this.marker = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 40, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: "#ffd23f", transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }),
    );
    beam.position.y = 20;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 3, 24),
      new THREE.MeshBasicMaterial({ color: "#ffd23f", transparent: true, opacity: 0.8, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.15;
    this.marker.add(beam, ring);
    this.marker.visible = false;
    this.scene.add(this.marker);

    // state
    this.ammo = { ...defaultAmmo(), ...(save?.ammo ?? {}) };
    this.playerState = new PlayerState(save?.playerState, save?.owned ?? START_OWNED);
    this.owned = new Set(this.playerState.carriedWeapons);
    if (this.player.holster) this.player.holster.visible = this.playerState.carriedWeapons.some((id) => id !== "fist");
    this.money = save?.money ?? 500;
    this.missionIdx = save?.missionIdx ?? 0;
    this.weaponIdx = Math.min(save?.weaponIdx ?? 0, WEAPONS.length - 1);
    if (!this.owned.has(WEAPONS[this.weaponIdx].id)) this.weaponIdx = 0;
    const sx = save?.x ?? PLACES.spawn.x;
    const sz = save?.z ?? PLACES.spawn.z;
    this.pos.set(sx, heightAt(sx, sz), sz);
    this.lastKnownPlayer = { x: sx, z: sz };
    this.camYaw = 0;

    // civilians
    for (let i = 0; i < 14; i++) this.spawnCivilian();
    this.camera.position.set(sx, this.pos.y + 3, sz + 6);
    this.setWeapon(this.weaponIdx);
    this.spawnVehicles();
    this.spawnWeaponPickups();
    this.spawnArmorPickups();
    this.startMission();
  }

  // ---------------- setup helpers ----------------
  spawnVehicles() {
    const add = (k: VehicleKind, x: number, z: number, yaw: number) => {
      const v = createVehicle(k, CAR_COLORS[Math.floor(this.rand() * CAR_COLORS.length)], x, heightAt(x, z), z, yaw);
      this.scene.add(v.mesh);
      this.vehicles.push(v);
    };
    add("car", -18, 166, Math.PI / 2);
    add("bike", -62, 166, Math.PI / 2);
    add("sport", 6, 160, Math.PI / 2);
    add("police", 30, 166, Math.PI / 2);
    const spots = this.world.parkingSpots;
    const kinds: VehicleKind[] = ["car", "car", "sport", "bike"];
    for (let i = 0; i < spots.length && this.vehicles.length < 26; i += Math.max(1, Math.floor(spots.length / 23))) {
      const s = spots[i];
      if (isWater(s.x, s.z) || this.insideCollider(s.x, s.z)) continue;
      add(kinds[i % 4], s.x, s.z, s.yaw);
    }
  }

  spawnWeaponPickups() {
    const ids: WeaponId[] = ["smg", "rifle", "mg", "shotgun", "sniper", "launcher", "rpg", "grenade", "bat"];
    const spots = [{ x: -28, z: 176 }, { x: -52, z: 178 }, { x: -70, z: 170 }, ...this.world.weaponSpots];
    const first: WeaponId[] = ["bat", "smg", "rifle"];
    spots.forEach((s, i) => {
      const id = i < 3 ? first[i] : ids[(i - 3) % ids.length];
      const mesh = createWeaponPickup(id);
      const y = heightAt(s.x, s.z);
      mesh.position.set(s.x, y, s.z);
      this.scene.add(mesh);
      this.weaponPickups.push({ mesh, id, x: s.x, z: s.z, y, t: 0 });
    });
  }

  spawnArmorPickups() {
    const spots = [{ x: PLACES.spawn.x + 8, z: PLACES.spawn.z + 2 }, ...this.world.weaponSpots.slice(0, 4)];
    for (const p of spots) {
      const mesh = new THREE.Group();
      const vest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.24), new THREE.MeshLambertMaterial({ color: "#238ca8" }));
      vest.position.y = 0.78;
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.28), new THREE.MeshLambertMaterial({ color: "#d4e6e8" }));
      strap.position.y = 0.82;
      mesh.add(vest, strap);
      mesh.position.set(p.x, heightAt(p.x, p.z), p.z);
      this.scene.add(mesh);
      this.armorPickups.push({ mesh, x: p.x, z: p.z, readyAt: 0 });
    }
  }

  nearestVehicle() {
    let best: Vehicle | null = null;
    let bd = 4;
    for (const v of this.vehicles) {
      const d = Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  toggleVehicle() {
    if (this.vehicleTransition) return;
    if (this.driving) {
      const v = this.driving;
      if (Math.abs(v.speed) > 0.8) {
        this.onEvent({ type: "toast", text: "Stop the vehicle before exiting" });
        return;
      }
      const lx = Math.cos(v.yaw);
      const lz = -Math.sin(v.yaw);
      const off = v.kind === "bike" ? 1.1 : 2.3;
      let x = v.pos.x + lx * off;
      let z = v.pos.z + lz * off;
      if (isWater(x, z) || this.insideCollider(x, z)) {
        x = v.pos.x - lx * off;
        z = v.pos.z + Math.sin(v.yaw) * off;
      }
      if (v.kind !== "bike") v.doorPivots.frontLeft && (v.doorPivots.frontLeft.rotation.y = -0.82);
      this.vehicleTransition = { vehicle: v, entering: false, time: 0, x, z };
      this.player.root.visible = true;
      this.player.root.position.set(x, heightAt(x, z), z);
      this.player.root.rotation.y = v.yaw;
      animateHumanoid(this.player, 0, 0, { sit: true });
      this.onEvent({ type: "sfx", id: "door" });
      return;
    }
    const v = this.nearestVehicle();
    if (!v) return;
    if (v.speed > 1.4) {
      this.onEvent({ type: "toast", text: "Wait for the vehicle to stop" });
      return;
    }
    const side = v.mesh.localToWorld(new THREE.Vector3(-1.25, 0, 0));
    if (isWater(side.x, side.z) || this.insideCollider(side.x, side.z)) return;
    if (v.kind !== "bike") v.doorPivots.frontLeft && (v.doorPivots.frontLeft.rotation.y = -0.82);
    this.vehicleTransition = { vehicle: v, entering: true, time: 0, x: side.x, z: side.z };
    this.input.sprint = false;
    this.input.crouch = false;
    this.player.root.visible = true;
    this.player.gun.visible = false;
    this.onEvent({ type: "sfx", id: "door" });
  }

  updateVehicleTransition(dt: number) {
    const t = this.vehicleTransition;
    if (!t) return;
    t.time += dt;
    const v = t.vehicle;
    if (t.entering) {
      const seat = v.mesh.localToWorld(v.seat.clone());
      const k = clamp(t.time / 0.62, 0, 1);
      this.player.root.position.set(t.x + (seat.x - t.x) * k, heightAt(t.x, t.z) + (seat.y - heightAt(t.x, t.z)) * k, t.z + (seat.z - t.z) * k);
      this.player.root.rotation.y = v.yaw;
      animateHumanoid(this.player, 0, 0, { sit: k > 0.6 });
      if (t.time >= 0.68) {
        this.driving = v;
        this.vehicleTransition = null;
        this.player.root.visible = v.kind === "bike";
        this.player.gun.visible = false;
        if (v.doorPivots.frontLeft) v.doorPivots.frontLeft.rotation.y = 0;
      }
    } else {
      this.player.root.position.set(t.x, heightAt(t.x, t.z), t.z);
      animateHumanoid(this.player, 0, 0, { sit: true });
      if (t.time >= 0.52) {
        this.driving = null;
        this.vehicleTransition = null;
        this.player.root.visible = true;
        this.player.gun.visible = this.weapon.id !== "fist";
        if (v.doorPivots.frontLeft) v.doorPivots.frontLeft.rotation.y = 0;
        this.onEvent({ type: "sfx", id: "door" });
      }
    }
  }

  currentInteraction(): InteractionCandidate | null {
    const candidates: InteractionCandidate[] = [];
    const doorPrompt = !this.driving ? this.world.interior?.promptAt(this.pos.x, this.pos.z) : null;
    if (doorPrompt) candidates.push({ kind: "door", label: doorPrompt, x: this.pos.x, z: this.pos.z, range: 0.01, priority: 0 });
    if (this.driving) candidates.push({ kind: "vehicle", label: "EXIT VEHICLE", x: this.pos.x, z: this.pos.z, range: 1, priority: 0 });
    else {
      const v = this.nearestVehicle();
      if (v) {
        const rear = v.mesh.localToWorld(new THREE.Vector3(0, 0, -2.1));
        const rearD = Math.hypot(rear.x - this.pos.x, rear.z - this.pos.z);
        if (v.kind !== "bike" && rearD < 2.8) candidates.push({ kind: "trunk", label: v.trunkOpen ? "STORE / RETRIEVE ITEM" : "OPEN TRUNK", x: rear.x, z: rear.z, range: 2.8, priority: 0 });
        candidates.push({ kind: "vehicle", label: `ENTER ${v.kind.toUpperCase()}`, x: v.pos.x, z: v.pos.z, range: 4, priority: 2 });
      }
      let closest: NPC | null = null;
      let distance = 2.8;
      for (const n of this.npcs) if (n.kind === "civ" && n.deadT === null) {
        const d = n.pos.distanceTo(this.pos);
        if (d < distance) { closest = n; distance = d; }
      }
      if (closest) candidates.push({ kind: "npc", label: "TALK TO CIVILIAN", x: closest.pos.x, z: closest.pos.z, range: 2.8, priority: 4 });
    }
    return selectInteraction(this.pos.x, this.pos.z, candidates);
  }

  handleInteraction() {
    const action = this.currentInteraction();
    if (!action) return;
    if (action.kind === "door") {
      this.world.interior?.interact(this.pos.x, this.pos.z);
      return;
    }
    if (action.kind === "vehicle") { this.toggleVehicle(); return; }
    if (action.kind === "trunk") {
      const v = this.nearestVehicle();
      if (!v) return;
      if (!v.trunkOpen) {
        toggleVehicleFeature(v, "trunk");
        if (v.trunkPivot) v.trunkPivot.rotation.x = 0.85;
        this.onEvent({ type: "toast", text: this.playerState.trunkWeapons.length ? "Trunk open — interact again to retrieve" : "Trunk open — interact again to store current weapon" });
      } else {
        let moved = false;
        if (this.playerState.carriedWeapons.includes(this.weapon.id) && this.weapon.id !== "fist") {
          moved = this.playerState.storeWeapon(this.weapon.id);
          if (moved) {
            this.owned = new Set(this.playerState.carriedWeapons);
            if (this.player.holster) this.player.holster.visible = this.owned.size > 1;
            this.setWeapon(0);
          }
        }
        if (!moved) {
          const got = this.playerState.retrieveWeapon();
          if (got) {
            this.owned = new Set(this.playerState.carriedWeapons);
            if (this.player.holster) this.player.holster.visible = this.owned.size > 1;
            const idx = WEAPONS.findIndex((w) => w.id === got);
            if (idx >= 0) this.setWeapon(idx);
            moved = true;
          }
        }
        toggleVehicleFeature(v, "trunk");
        if (v.trunkPivot) v.trunkPivot.rotation.x = 0;
        this.onEvent({ type: "toast", text: moved ? "Item moved between carry slots and trunk" : "No storable item or available carry slot" });
      }
      return;
    }
    if (action.kind === "npc") {
      this.paused = true;
      this.onEvent({ type: "dialogue", title: "PASSERBY", lines: [{ speaker: "Resident", text: this.rand() < 0.5 ? "Sorry, I can't help with that." : "Keep moving. I don't want trouble." }] });
    }
  }

  toggleVehicleControl(feature: VehicleFeature) {
    const v = this.driving;
    if (!v) return;
    if (feature === "engine" && Math.abs(v.speed) > 0.4) {
      this.onEvent({ type: "toast", text: "Stop before switching the engine" });
      return;
    }
    const state = toggleVehicleFeature(v, feature);
    if (feature === "headlights" || feature === "high-beams") {
      v.frontLights.forEach((light) => {
        light.visible = v.headlightsOn;
        light.intensity = v.highBeamsOn ? 5.2 : 2.4;
      });
    }
    if (feature === "trunk" && v.trunkPivot) v.trunkPivot.rotation.x = v.trunkOpen ? 0.85 : 0;
    if (feature === "hood" && v.hoodPivot) v.hoodPivot.rotation.x = v.hoodOpen ? -0.82 : 0;
    this.onEvent({ type: "toast", text: feature === "radio" ? `Radio station ${Number(state) + 1}` : `${feature.replace("-", " ")} ${String(state ? "on" : "off")}` });
  }

  updateDriving(dt: number) {
    const v = this.driving!;
    const inp = this.input;
    const thr = inp.moveY;
    const steer = inp.moveX;
    const dynamics = stepVehicleDynamics(v, thr, steer, dt);
    const fx = dynamics.fx;
    const fz = dynamics.fz;
    const nx = v.pos.x + v.velocityX * dt;
    const nz = v.pos.z + v.velocityZ * dt;
    if (isWater(nx, nz)) v.speed = 0;
    else {
      v.pos.x = nx;
      v.pos.z = nz;
      const bx = v.pos.x;
      const bz = v.pos.z;
      this.resolve(v.pos, v.radius);
      if (Math.hypot(v.pos.x - bx, v.pos.z - bz) > 0.02) {
        const impactSpeed = Math.abs(v.speed);
        if (impactSpeed > 8) this.onEvent({ type: "sfx", id: "crash" });
        v.durability = Math.max(0, v.durability - impactSpeed * 0.9);
        if (impactSpeed > 16 && this.rand() < 0.22) {
          const candidates = [v.doorPivots.frontLeft, v.doorPivots.frontRight, v.hoodPivot, v.trunkPivot].filter(Boolean) as THREE.Group[];
          const part = candidates.find((p) => !v.detachedParts.has(p.name));
          if (part) {
            v.detachedParts.add(part.name);
            this.scene.attach(part);
            this.onEvent({ type: "toast", text: `${part.name.replace("-", " ")} detached after impact` });
          }
        }
        v.speed *= 0.5;
      }
    }
    v.pos.y = heightAt(v.pos.x, v.pos.z);
    const hf = heightAt(v.pos.x + fx * 1.5, v.pos.z + fz * 1.5);
    const hb = heightAt(v.pos.x - fx * 1.5, v.pos.z - fz * 1.5);
    const roll = v.kind === "bike" ? steer * 0.35 * clamp(v.speed / 10, -1, 1) : v.bodyRoll;
    v.mesh.rotation.set(v.bodyPitch - Math.atan2(hf - hb, 3), v.yaw, roll, "YXZ");
    v.mesh.position.copy(v.pos);
    for (const w of v.wheels) w.rotation.x += (v.speed * dt) / 0.36;
    for (const n of this.npcs) {
      if (n.deadT !== null || Math.abs(v.speed) < 3) continue;
      if (Math.hypot(n.pos.x - v.pos.x, n.pos.z - v.pos.z) < v.radius + 0.6) {
        this.damageNPC(n, Math.abs(v.speed) * 5, new THREE.Vector3(fx * 2, 0, fz * 2));
        v.speed *= 0.85;
        this.onEvent({ type: "sfx", id: "punch" });
      }
    }
    if (this.lookIdle > 0.8) this.camYaw = angleLerp(this.camYaw, v.yaw + Math.PI, 1 - Math.exp(-dt * 3));
    this.pos.copy(v.pos);
    this.speed = Math.abs(v.speed);
    if (v.kind === "bike") {
      const seat = v.mesh.localToWorld(v.seat.clone());
      this.player.root.position.copy(seat);
      this.player.root.rotation.set(0, v.yaw, 0);
      this.player.body.rotation.z = roll;
      animateHumanoid(this.player, 0, 0, { sit: true });
    }
  }

  addWanted(n: number) {
    if (this.dead) return;
    this.wanted = Math.min(5, this.wanted + n);
    this.wantedT = 0;
    this.lastKnownPlayer = { x: this.pos.x, z: this.pos.z };
  }

  reportCrime(x: number, z: number) {
    let witnessed = false;
    for (const n of this.npcs) {
      if (n.kind !== "civ" || n.deadT !== null || Math.hypot(n.pos.x - x, n.pos.z - z) > 65) continue;
      if (!canSeeTarget(n.pos, n.yaw, { x, z }, this.colliders, 68, Math.PI * 0.72)) continue;
      n.callTimer = Math.max(n.callTimer, 2.5 + this.rand() * 2.5);
      n.reported = false;
      n.flee = Math.max(n.flee, 5.5);
      n.yaw = Math.atan2(x - n.pos.x, z - n.pos.z);
      witnessed = true;
    }
    if (!witnessed && this.wanted === 0) this.addWanted(1);
    return witnessed;
  }

  policeCanSeePlayer() {
    return this.policeCars.some((pc) => pc.v.pos.distanceTo(this.pos) < 90 && canSeeTarget(pc.v.pos, pc.v.yaw, this.pos, this.colliders, 90, Math.PI / 2.8)) ||
      this.npcs.some((n) => n.police && n.deadT === null && n.pos.distanceTo(this.pos) < 45 && canSeeTarget(n.pos, n.yaw, this.pos, this.colliders, 45, Math.PI / 3));
  }

  clearPolice(all: boolean) {
    for (const pc of [...this.policeCars]) {
      if (all || pc.v.pos.distanceTo(this.pos) > 140) {
        if (pc.v === this.driving) continue;
        this.scene.remove(pc.v.mesh);
        this.vehicles.splice(this.vehicles.indexOf(pc.v), 1);
        this.policeCars.splice(this.policeCars.indexOf(pc), 1);
      }
    }
    for (const n of [...this.npcs]) if (n.police && (all || n.pos.distanceTo(this.pos) > 140)) this.removeNPC(n);
  }

  spawnPoliceCar() {
    const pts = [...this.world.roadPoints, ...this.world.parkingSpots];
    const cand = pts.filter((p) => {
      const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
      return d > 70 && d < 170 && !isWater(p.x, p.z) && !this.insideCollider(p.x, p.z);
    });
    let p = cand[Math.floor(this.rand() * cand.length)];
    if (!p) {
      // remote area: drop in on nearby land
      for (let k = 0; k < 20 && !p; k++) {
        const a = this.rand() * Math.PI * 2;
        const x = this.pos.x + Math.cos(a) * 90;
        const z = this.pos.z + Math.sin(a) * 90;
        if (!isWater(x, z) && !this.insideCollider(x, z)) p = { x, z };
      }
    }
    if (!p) return;
    const v = createVehicle("police", "#ffffff", p.x, heightAt(p.x, p.z), p.z, Math.atan2(this.pos.x - p.x, this.pos.z - p.z));
    this.scene.add(v.mesh);
    this.vehicles.push(v);
    this.policeCars.push({ v, deployed: false, stuck: 0, born: this.clock });
  }

  deployOfficers(v: Vehicle) {
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const x = v.pos.x + Math.cos(v.yaw) * 2.2 * side;
      const z = v.pos.z - Math.sin(v.yaw) * 2.2 * side;
      const n = this.addNPC("enemy", { skin: "#c68a5e", jacket: "#1f2a44", sleeve: "#1f2a44", pants: "#1f2a44", shoes: "#111111", rig: "swat" }, x, z, true, false);
      n.police = true;
      n.aggro = true;
      n.health = 120;
      n.born = this.clock;
    }
  }

  updatePolice(dt: number) {
    this.sirenT += dt;
    const flash = Math.floor(this.sirenT * 4) % 2 === 0;
    for (const pc of this.policeCars) {
      const v = pc.v;
      if (v.siren) {
        const on = this.wanted > 0 && v !== this.driving;
        v.siren.red.visible = !on || flash;
        v.siren.blue.visible = !on || !flash;
      }
      if (pc.deployed || v === this.driving || this.wanted === 0) continue;
      const seesPlayer = canSeeTarget(v.pos, v.yaw, this.pos, this.colliders, 90, Math.PI / 2.8);
      if (seesPlayer) this.lastKnownPlayer = { x: this.pos.x, z: this.pos.z };
      const targetX = seesPlayer ? this.pos.x : this.lastKnownPlayer.x;
      const targetZ = seesPlayer ? this.pos.z : this.lastKnownPlayer.z;
      const dx = targetX - v.pos.x;
      const dz = targetZ - v.pos.z;
      const dist = Math.hypot(dx, dz);
      let diff = Math.atan2(dx, dz) - v.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const target = dist > 20 ? (Math.abs(diff) > 1.2 ? 8 : v.max * 0.8) : 0;
      v.speed += clamp(target - v.speed, -v.brake * dt, v.accel * dt);
      v.yaw += clamp(diff * 2, -1, 1) * v.turn * dt * clamp(v.speed / 8, -1, 1);
      const nx = v.pos.x + Math.sin(v.yaw) * v.speed * dt;
      const nz = v.pos.z + Math.cos(v.yaw) * v.speed * dt;
      if (!isWater(nx, nz)) {
        v.pos.x = nx;
        v.pos.z = nz;
        this.resolve(v.pos, v.radius);
      } else v.speed = 0;
      pc.stuck = Math.abs(v.speed) < 2 && dist > 20 ? pc.stuck + dt : 0;
      if (pc.stuck > 3) {
        v.yaw += Math.PI / 2;
        pc.stuck = 0;
      }
      v.pos.y = heightAt(v.pos.x, v.pos.z);
      v.mesh.position.copy(v.pos);
      v.mesh.rotation.set(0, v.yaw, 0, "YXZ");
      if (dist < 22 || (this.clock - pc.born > 40 && dist < 60)) {
        pc.deployed = true;
        v.speed = 0;
        this.deployOfficers(v);
      }
    }
    if (this.wanted > 0) {
      const seen = this.policeCanSeePlayer();
      if (seen) {
        this.lastKnownPlayer = { x: this.pos.x, z: this.pos.z };
        this.wantedT = 0;
      } else this.wantedT += dt;
      if (this.wantedT > 20) {
        this.wanted = 0;
        this.onEvent({ type: "toast", text: "You lost the police" });
      }
      this.policeSpawnT -= dt;
      const want = pursuitUnitTarget(this.wanted);
      const active = this.policeCars.filter((pc) => !pc.deployed).length + Math.ceil(this.npcs.filter((n) => n.police && n.deadT === null).length / 2);
      if (this.policeSpawnT <= 0 && active < want) {
        this.policeSpawnT = 7;
        this.spawnPoliceCar();
      }
    } else if (this.policeCars.length || this.npcs.some((n) => n.police)) {
      this.policeSpawnT -= dt;
      if (this.policeSpawnT < -2) {
        this.policeSpawnT = 0;
        for (const n of this.npcs) if (n.police) n.aggro = false;
        this.clearPolice(false);
      }
    }
  }

  // ---------------- civilian traffic ----------------
  roadNeighbors(x: number, z: number) {
    return this.world.roadPoints.filter((p) => {
      const dx = Math.abs(p.x - x);
      const dz = Math.abs(p.z - z);
      return (dx < 2 && dz > 30 && dz < 52) || (dz < 2 && dx > 30 && dx < 52);
    });
  }

  spawnTrafficCar() {
    const cand = this.world.roadPoints.filter((p) => {
      const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
      return d > 40 && d < 220;
    });
    const p = cand[Math.floor(this.rand() * cand.length)];
    if (!p) return false;
    const next = this.roadNeighbors(p.x, p.z);
    const t = next[Math.floor(this.rand() * next.length)];
    if (!t) return false;
    const kind: VehicleKind = this.rand() < 0.2 ? "sport" : "car";
    const v = createVehicle(kind, CAR_COLORS[Math.floor(this.rand() * CAR_COLORS.length)], p.x, heightAt(p.x, p.z), p.z, Math.atan2(t.x - p.x, t.z - p.z));
    this.scene.add(v.mesh);
    this.vehicles.push(v);
    this.traffic.push({ v, tx: t.x, tz: t.z, px: p.x, pz: p.z, stuck: 0 });
    return true;
  }

  updateTraffic(dt: number) {
    if (this.traffic.length < 10 && this.rand() < dt * 2) this.spawnTrafficCar();
    for (const tr of [...this.traffic]) {
      const v = tr.v;
      if (v === this.driving) {
        this.traffic.splice(this.traffic.indexOf(tr), 1);
        continue;
      }
      const pd = v.pos.distanceTo(this.pos);
      if (pd > 320) {
        this.scene.remove(v.mesh);
        this.vehicles.splice(this.vehicles.indexOf(v), 1);
        this.traffic.splice(this.traffic.indexOf(tr), 1);
        continue;
      }
      const dx = tr.tx - v.pos.x;
      const dz = tr.tz - v.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 3) {
        const next = this.roadNeighbors(tr.tx, tr.tz).filter((p) => Math.hypot(p.x - tr.px, p.z - tr.pz) > 2);
        const n = next[Math.floor(this.rand() * next.length)] ?? { x: tr.px, z: tr.pz };
        tr.px = tr.tx;
        tr.pz = tr.tz;
        tr.tx = n.x;
        tr.tz = n.z;
        continue;
      }
      let diff = Math.atan2(dx, dz) - v.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      // brake for the player or anything right in front
      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      const ahead = (x: number, z: number) => {
        const ox = x - v.pos.x;
        const oz = z - v.pos.z;
        const f = ox * fx + oz * fz;
        return f > 0 && f < 9 && Math.abs(ox * fz - oz * fx) < 2.2;
      };
      const blocked = ahead(this.pos.x, this.pos.z) || this.vehicles.some((o) => o !== v && ahead(o.pos.x, o.pos.z));
      const target = blocked ? 0 : Math.abs(diff) > 0.6 ? 4 : d < 10 ? 6 : 11;
      v.speed += clamp(target - v.speed, -v.brake * dt, v.accel * 0.5 * dt);
      v.yaw += clamp(diff * 2.5, -1, 1) * v.turn * dt * clamp(v.speed / 5, 0, 1);
      v.pos.x += Math.sin(v.yaw) * v.speed * dt;
      v.pos.z += Math.cos(v.yaw) * v.speed * dt;
      this.resolve(v.pos, v.radius);
      tr.stuck = v.speed < 0.5 && !blocked ? tr.stuck + dt : 0;
      if (tr.stuck > 4) {
        v.pos.set(tr.tx, v.pos.y, tr.tz);
        tr.stuck = 0;
      }
      v.pos.y = heightAt(v.pos.x, v.pos.z);
      v.mesh.position.copy(v.pos);
      v.mesh.rotation.set(0, v.yaw, 0, "YXZ");
      for (const w of v.wheels) w.rotation.x += (v.speed * dt) / 0.36;
      if (v.speed > 4 && pd < v.radius + 0.6 && !this.driving) this.hurtPlayer(10);
    }
  }

  spawnCivilian() {
    const pts = this.world.roadPoints;
    const p = pts[Math.floor(this.rand() * pts.length)];
    const look = civLook(this.rand);
    this.addNPC("civ", look, p.x, p.z, false, false);
  }

  addNPC(kind: "enemy" | "civ", look: Look, x: number, z: number, hasGun: boolean, mission: boolean) {
    const h = createHumanoid(look);
    h.gun.visible = hasGun;
    if (hasGun) h.gun.add(createWeaponModel("pistol"));
    this.scene.add(h.root);
    const npc: NPC = {
      h,
      pos: new THREE.Vector3(x, heightAt(x, z), z),
      yaw: this.rand() * Math.PI * 2,
      health: kind === "enemy" ? 100 : 60,
      kind,
      phase: this.rand() * 6,
      speed: 0,
      home: { x, z },
      goal: { x, z },
      attackCd: 1,
      punchT: 0,
      deadT: null,
      hasGun,
      aggro: false,
      flee: 0,
      mission,
      callTimer: 0,
      reported: false,
    };
    this.npcs.push(npc);
    return npc;
  }

  addPickup(x: number, z: number, value: number, mission: boolean) {
    const g = new THREE.Group();
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.4), new THREE.MeshLambertMaterial({ color: "#2f9e44" }));
    bag.position.y = 0.9;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 0.42), new THREE.MeshBasicMaterial({ color: "#f5d76e" }));
    band.position.y = 0.9;
    const glow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 0.9, mission ? 12 : 3, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: "#5cff8a", transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }),
    );
    glow.position.y = mission ? 6 : 1.5;
    g.add(bag, band, glow);
    const y = heightAt(x, z);
    g.position.set(x, y, z);
    this.scene.add(g);
    this.pickups.push({ mesh: g, x, z, y, value, mission });
  }

  removeNPC(n: NPC) {
    this.scene.remove(n.h.root);
    const i = this.npcs.indexOf(n);
    if (i >= 0) this.npcs.splice(i, 1);
  }

  // ---------------- missions ----------------
  get mission() {
    return MISSIONS[this.missionIdx];
  }

  startMission() {
    this.missionKills = 0;
    this.marker.visible = false;
    this.markerTarget = null;
    if (this.missionIdx >= MISSIONS.length) {
      this.missionState = "free";
      if (!this.pickups.some((p) => !p.mission)) this.spawnFreeRoamCash();
      return;
    }
    this.missionState = "intro";
    this.paused = true;
    this.onEvent({ type: "dialogue", lines: this.mission.intro, title: this.mission.title });
  }

  spawnFreeRoamCash() {
    for (let i = 0; i < 12; i++) {
      let x = 0;
      let z = 0;
      for (let k = 0; k < 20; k++) {
        x = this.pos.x + (this.rand() - 0.5) * 700;
        z = this.pos.z + (this.rand() - 0.5) * 700;
        const h = heightAt(x, z);
        if (h > 2 && h < 60 && !isWater(x, z) && !this.insideCollider(x, z)) break;
      }
      this.addPickup(x, z, 250 + Math.floor(this.rand() * 4) * 250, false);
    }
  }

  dialogueDone() {
    this.paused = false;
    if (this.missionState === "intro") this.activateMission();
    else if (this.missionState === "outro") {
      this.missionIdx++;
      this.startMission();
    }
  }

  activateMission() {
    const m = this.mission;
    this.missionState = "active";
    if (m.type === "reach" && m.target) this.setMarker(m.target);
    if (m.type === "collect" && m.pickups) m.pickups.forEach((p) => this.addPickup(p.x, p.z, 500, true));
    if (m.type === "eliminate" && m.target) {
      this.setMarker(m.target);
      this.spawnMissionEnemies();
    }
  }

  spawnMissionEnemies() {
    const m = this.mission;
    if (!m?.target) return;
    for (let i = 0; i < (m.enemyCount ?? 0); i++) {
      const a = (i / (m.enemyCount ?? 1)) * Math.PI * 2;
      const x = m.target.x + Math.cos(a) * 9;
      const z = m.target.z + Math.sin(a) * 7;
      this.addNPC("enemy", gangLook(this.rand), x, z, i % 2 === 0, true);
    }
  }

  setMarker(t: { x: number; z: number }) {
    this.markerTarget = t;
    this.marker.position.set(t.x, heightAt(t.x, t.z), t.z);
    this.marker.visible = true;
  }

  completeMission() {
    const m = this.mission;
    this.money += m.reward;
    this.onEvent({ type: "money", amount: m.reward });
    this.onEvent({ type: "passed", title: m.title, reward: m.reward });
    this.marker.visible = false;
    this.markerTarget = null;
    this.missionState = "outro";
    this.paused = true;
    this.onEvent({ type: "dialogue", lines: m.outro, title: m.title });
  }

  checkMission() {
    if (this.missionState !== "active") return;
    const m = this.mission;
    if (m.type === "reach" && m.target) {
      if (Math.hypot(this.pos.x - m.target.x, this.pos.z - m.target.z) < 4.5) this.completeMission();
    } else if (m.type === "collect") {
      if (!this.pickups.some((p) => p.mission)) this.completeMission();
    } else if (m.type === "eliminate") {
      if (this.missionKills >= (m.enemyCount ?? 0)) this.completeMission();
      else if (this.markerTarget && Math.hypot(this.pos.x - this.markerTarget.x, this.pos.z - this.markerTarget.z) < 40) {
        this.marker.visible = false;
        this.markerTarget = null;
      }
    }
  }

  objectiveText() {
    if (this.missionState === "free") return "Free roam — explore Aurora Island & collect cash";
    const m = this.mission;
    if (!m) return "";
    if (m.type === "collect") {
      const left = this.pickups.filter((p) => p.mission).length;
      return `${m.objective} (${(m.pickups?.length ?? 0) - left}/${m.pickups?.length ?? 0})`;
    }
    if (m.type === "eliminate") return `${m.objective} (${this.missionKills}/${m.enemyCount})`;
    return m.objective;
  }

  // ---------------- physics helpers ----------------
  insideCollider(x: number, z: number) {
    for (const c of this.colliders) if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) return true;
    return !!this.world.interior?.isDoorBlocking(x, z, 0);
  }

  resolve(p: THREE.Vector3, r: number) {
    for (const c of this.colliders) {
      if (p.x < c.minX - r || p.x > c.maxX + r || p.z < c.minZ - r || p.z > c.maxZ + r) continue;
      const nx = clamp(p.x, c.minX, c.maxX);
      const nz = clamp(p.z, c.minZ, c.maxZ);
      const dx = p.x - nx;
      const dz = p.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        p.x = nx + (dx / d) * r;
        p.z = nz + (dz / d) * r;
      } else {
        const opts = [p.x - c.minX, c.maxX - p.x, p.z - c.minZ, c.maxZ - p.z];
        const m = Math.min(...opts);
        if (m === opts[0]) p.x = c.minX - r;
        else if (m === opts[1]) p.x = c.maxX + r;
        else if (m === opts[2]) p.z = c.minZ - r;
        else p.z = c.maxZ + r;
      }
    }
    this.world.interior?.resolveDoor(p, r);
  }

  moveEntity(p: THREE.Vector3, dx: number, dz: number, r: number) {
    const nx = p.x + dx;
    const nz = p.z + dz;
    if (isWater(nx, nz)) return;
    p.x = nx;
    p.z = nz;
    this.resolve(p, r);
  }

  // ---------------- combat ----------------
  get weapon() {
    return WEAPONS[this.weaponIdx];
  }

  setWeapon(i: number) {
    this.weaponIdx = i;
    this.reloadT = 0;
    const gun = this.player.gun;
    for (const c of [...gun.children]) if (c !== this.flash) gun.remove(c);
    gun.add(createWeaponModel(WEAPONS[i].id));
    this.onEvent({ type: "sfx", id: "equip" });
  }

  hurtPlayer(d: number) {
    if (this.dead) return;
    d = this.playerState.absorbDamage(d);
    this.health -= d;
    this.lastHurt = this.clock;
    this.onEvent({ type: "hurt" });
    if (this.health <= 0) {
      this.health = 0;
      if (this.driving) this.toggleVehicle();
      this.dead = true;
      this.deadT = 0;
      this.onEvent({ type: "wasted" });
    }
  }

  damageNPC(n: NPC, d: number, push?: THREE.Vector3) {
    if (n.deadT !== null) return;
    n.health -= d;
    n.aggro = true;
    if (n.kind === "civ") {
      n.flee = 8;
      this.reportCrime(n.pos.x, n.pos.z);
    }
    if (push) this.moveEntity(n.pos, push.x, push.z, 0.4);
    if (n.police && !this.dead) this.addWanted(this.wanted === 0 ? 2 : 0);
    if (n.health <= 0) {
      n.deadT = 0;
      if (n.police) this.addWanted(1);
      if (n.kind === "enemy") {
        if (n.mission) this.missionKills++;
        this.addPickup(n.pos.x + 0.5, n.pos.z, 100, false);
      }
    }
  }

  scareCivilians(x: number, z: number) {
    for (const n of this.npcs) if (n.kind === "civ" && Math.hypot(n.pos.x - x, n.pos.z - z) < 40) n.flee = 6;
    for (const n of this.npcs) if (n.kind === "enemy" && Math.hypot(n.pos.x - x, n.pos.z - z) < 50) n.aggro = true;
  }

  showTracer(from: THREE.Vector3, to: THREE.Vector3) {
    const tr = this.tracers.find((t) => t.t <= 0) ?? this.tracers[0];
    const attr = tr.line.geometry.attributes.position as THREE.BufferAttribute;
    attr.setXYZ(0, from.x, from.y, from.z);
    attr.setXYZ(1, to.x, to.y, to.z);
    attr.needsUpdate = true;
    tr.line.visible = true;
    tr.t = 0.06;
  }

  explode(at: THREE.Vector3, damage: number) {
    this.onEvent({ type: "sfx", id: "explosion" });
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(1, 12, 8),
      new THREE.MeshBasicMaterial({ color: "#ff8a2a", transparent: true, opacity: 0.9, depthWrite: false }),
    );
    m.position.copy(at);
    this.scene.add(m);
    this.fx.push({ mesh: m, t: 0, max: 0.6 });
    for (const n of [...this.npcs]) {
      const d = n.pos.distanceTo(at);
      if (d < 7) this.damageNPC(n, damage * (1 - d / 7), tmpV2.copy(n.pos).sub(at).setY(0).normalize().multiplyScalar(2));
    }
    const pd = this.pos.distanceTo(at);
    if (pd < 5) this.hurtPlayer(45 * (1 - pd / 5));
    this.scareCivilians(at.x, at.z);
  }

  aimDir(out: THREE.Vector3) {
    return this.camera.getWorldDirection(out);
  }

  fire() {
    const w = this.weapon;
    if (w.melee) {
      this.input.punch = true;
      return;
    }
    if (this.cooldown > 0 || this.reloadT > 0) return;
    const a = this.ammo[w.id];
    if (a.clip <= 0) {
      if (a.reserve > 0) this.reloadT = 1.3;
      return;
    }
    a.clip--;
    this.cooldown = w.rate;
    const dir = this.aimDir(new THREE.Vector3());
    const muzzle = this.player.gun.getWorldPosition(new THREE.Vector3());
    if (w.explosive) {
      const proj = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 4), new THREE.MeshLambertMaterial({ color: "#3d4a2a" }));
      proj.position.copy(muzzle);
      this.scene.add(proj);
      const vel = w.thrown ? dir.clone().multiplyScalar(17).add(new THREE.Vector3(0, 6, 0)) : dir.clone().multiplyScalar(w.speed ?? 38).add(new THREE.Vector3(0, w.id === "rpg" ? 1 : 2, 0));
      this.onEvent({ type: "sfx", id: w.thrown ? "throw" : "launch" });
      this.projectiles.push({ mesh: proj, vel, t: 0, contact: !w.thrown, damage: w.damage });
      if (w.thrown) this.punchT = 0.35;
    } else {
      this.flash.visible = true;
      const spread = w.id === "shotgun" ? 0.07 : w.id === "smg" ? 0.025 : w.id === "rifle" ? 0.012 : w.id === "pistol" ? 0.01 : 0;
      const origin = this.camera.position;
      for (let p = 0; p < (w.pellets ?? 1); p++) {
        const d = dir.clone();
        d.x += (this.rand() - 0.5) * spread * 2;
        d.y += (this.rand() - 0.5) * spread * 2;
        d.z += (this.rand() - 0.5) * spread * 2;
        d.normalize();
        let best: NPC | null = null;
        let bestT = w.range;
        for (const n of this.npcs) {
          if (n.deadT !== null) continue;
          tmpV.copy(n.pos).setY(n.pos.y + 1.1).sub(origin);
          const t = tmpV.dot(d);
          if (t < 0 || t > bestT) continue;
          const closest = tmpV.sub(tmpV2.copy(d).multiplyScalar(t)).length();
          if (closest < 0.55 + Math.min(0.9, t * 0.012)) {
            best = n;
            bestT = t;
          }
        }
        const end = origin.clone().add(d.clone().multiplyScalar(bestT));
        if (p === 0 || best) this.showTracer(muzzle, end);
        if (best) this.damageNPC(best, w.damage, d.clone().setY(0).multiplyScalar(0.3));
      }
      this.scareCivilians(this.pos.x, this.pos.z);
      if (this.wanted === 0) this.reportCrime(this.pos.x, this.pos.z);
      this.onEvent({ type: "sfx", id: w.id === "shotgun" || w.id === "sniper" ? "shot_heavy" : w.id === "pistol" ? "shot_pistol" : "shot_auto" });
    }
    if (a.clip <= 0 && a.reserve > 0) this.reloadT = 1.3;
  }

  respawn() {
    this.dead = false;
    this.wanted = 0;
    this.clearPolice(true);
    this.health = 100;
    this.money = Math.max(0, this.money - 100);
    this.pos.set(PLACES.hospital.x, heightAt(PLACES.hospital.x, PLACES.hospital.z), PLACES.hospital.z);
    this.vy = 0;
    for (const n of [...this.npcs]) {
      n.aggro = false;
      if (n.mission && this.missionState === "active") this.removeNPC(n);
    }
    if (this.missionState === "active" && this.mission?.type === "eliminate") {
      this.missionKills = 0;
      this.setMarker(this.mission.target!);
      this.spawnMissionEnemies();
    }
  }

  getSave(): SaveData {
    return {
      money: this.money,
      missionIdx: this.missionIdx,
      ammo: this.ammo,
      x: this.pos.x,
      z: this.pos.z,
      weaponIdx: this.weaponIdx,
      owned: [...this.owned],
      playerState: this.playerState.save(),
    };
  }

  // ---------------- update ----------------
  updatePlayer(dt: number) {
    const inp = this.input;
    if (inp.lookDX !== 0 || inp.lookDY !== 0) this.lookIdle = 0;
    else this.lookIdle += dt;
    this.camYaw -= inp.lookDX * 0.006;
    this.camPitch = clamp(this.camPitch + inp.lookDY * 0.004, -0.2, 1.1);
    inp.lookDX = 0;
    inp.lookDY = 0;

    const w = this.weapon;
    const aiming = isGun(w) && !this.dead && !this.driving;
    const fx = -Math.sin(this.camYaw);
    const fz = -Math.cos(this.camYaw);
    const rx = Math.cos(this.camYaw);
    const rz = -Math.sin(this.camYaw);

    if (this.dead) {
      this.deadT += dt;
      animateHumanoid(this.player, 0, 0, { dead: this.deadT });
      this.player.root.position.copy(this.pos);
      return;
    }
    if (inp.action) {
      inp.action = false;
      this.handleInteraction();
    }
    if (this.vehicleTransition) {
      this.updateVehicleTransition(dt);
      return;
    }
    if (this.driving) {
      this.updateDriving(dt);
      return;
    }

    const mag = Math.min(1, Math.hypot(inp.moveX, inp.moveY));
    let dx = fx * inp.moveY + rx * inp.moveX;
    let dz = fz * inp.moveY + rz * inp.moveX;
    const dl = Math.hypot(dx, dz);
    if (dl > 0.001) {
      dx /= dl;
      dz /= dl;
    }
    const staminaScale = this.playerState.updateStamina(dt, inp.sprint, mag > 0.01);
    const base = inp.crouch ? 2.2 : inp.sprint && !aiming ? 9.5 * staminaScale : inp.sprint ? 6.5 * staminaScale : 5;
    const sp = base * mag;
    this.speed = sp;
    this.moveEntity(this.pos, dx * sp * dt, dz * sp * dt, 0.4);

    // vertical
    const ground = heightAt(this.pos.x, this.pos.z);
    if (inp.jump) {
      inp.jump = false;
      if (this.onGround && !inp.crouch) {
        this.vy = 8.5;
        this.onGround = false;
      }
    }
    if (this.onGround && this.vy <= 0 && this.pos.y - ground < 0.6) {
      this.pos.y = ground;
      this.vy = 0;
    } else {
      this.vy -= 25 * dt;
      this.pos.y += this.vy * dt;
      this.onGround = false;
      if (this.pos.y <= ground) {
        this.pos.y = ground;
        this.vy = 0;
        this.onGround = true;
      }
    }

    // facing
    if (aiming) this.facing = angleLerp(this.facing, Math.atan2(fx, fz), 1 - Math.exp(-dt * 18));
    else if (mag > 0.05) this.facing = angleLerp(this.facing, Math.atan2(dx, dz), 1 - Math.exp(-dt * 12));

    // combat
    if (inp.punch) {
      inp.punch = false;
      if (this.punchT <= 0) {
        this.punchT = 0.35;
        this.punchHit = false;
        this.onEvent({ type: "sfx", id: "swing" });
      }
    }
    if (this.punchT > 0) {
      this.punchT -= dt;
      if (!this.punchHit && this.punchT < 0.2) {
        this.punchHit = true;
        const hx = Math.sin(this.facing);
        const hz = Math.cos(this.facing);
        for (const n of this.npcs) {
          const ox = n.pos.x - this.pos.x;
          const oz = n.pos.z - this.pos.z;
          const d = Math.hypot(ox, oz);
          const mw = w.melee ? w : WEAPONS[0];
          if (n.deadT === null && d < mw.range && (ox * hx + oz * hz) / (d || 1) > 0.35) {
            this.damageNPC(n, mw.damage, new THREE.Vector3(hx * 1.2, 0, hz * 1.2));
            this.onEvent({ type: "sfx", id: w.id === "knife" ? "stab" : "punch" });
          }
        }
      }
    }
    this.cooldown -= dt;
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        const a = this.ammo[w.id];
        const need = w.clip - a.clip;
        const take = Math.min(need, a.reserve);
        a.clip += take;
        a.reserve -= take;
      }
    }
    if (inp.fire || inp.fireTap) {
      inp.fireTap = false;
      this.fire();
      if (w.melee || w.id === "grenade" || w.id === "sniper" || w.id === "launcher" || w.id === "rpg" || w.id === "shotgun") inp.fire = false;
    }
    if (this.flash.visible && this.cooldown < w.rate - 0.05) this.flash.visible = false;

    // regen
    if (this.clock - this.lastHurt > 5 && this.health < 100) this.health = Math.min(100, this.health + 5 * dt);

    this.phase += dt * (sp > 0.1 ? 1.6 + sp * 0.9 : 0);
    this.player.gun.visible = w.id !== "fist";
    this.player.body.rotation.z = 0;
    if (sp > 6 && this.onGround) {
      this.stepT -= dt;
      if (this.stepT <= 0) {
        this.stepT = 0.32;
        this.onEvent({ type: "sfx", id: "step" });
      }
    }
    animateHumanoid(this.player, this.phase, sp, {
      punch: this.punchT,
      aiming,
      crouch: inp.crouch,
      airborne: !this.onGround,
    });
    this.player.root.position.copy(this.pos);
    this.player.root.rotation.y = this.facing;
  }

  updateCamera(dt: number) {
    const drv = this.driving;
    if (drv?.firstPerson) {
      const cockpit = drv.mesh.localToWorld(new THREE.Vector3(-0.43, 1.18, -0.05));
      const look = drv.mesh.localToWorld(new THREE.Vector3(-0.43, 1.13, 14));
      this.camera.position.lerp(cockpit, 1 - Math.exp(-dt * 14));
      this.camera.lookAt(look);
      const fov = 68;
      if (Math.abs(this.camera.fov - fov) > 0.1) {
        this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 8);
        this.camera.updateProjectionMatrix();
      }
      return;
    }
    const aiming = isGun(this.weapon) && !drv;
    const scope = this.weapon.id === "sniper" && aiming;
    const dist = drv ? (drv.kind === "bike" ? 6 : 8.5) : aiming ? 4.2 : 5.6;
    const rx = Math.cos(this.camYaw);
    const rz = -Math.sin(this.camYaw);
    const sh = drv ? 0 : aiming ? 0.75 : 0.35;
    const target = new THREE.Vector3(
      this.pos.x + rx * sh,
      this.pos.y + (drv ? 1.9 : this.input.crouch ? 1.25 : 1.65),
      this.pos.z + rz * sh,
    );
    const cp = this.camPitch;
    const ox = Math.sin(this.camYaw) * Math.cos(cp) * dist;
    const oy = Math.sin(cp) * dist;
    const oz = Math.cos(this.camYaw) * Math.cos(cp) * dist;
    let k = 1;
    for (let s = 1; s <= 8; s++) {
      const f = s / 8;
      if (this.insideCollider(target.x + ox * f, target.z + oz * f)) {
        k = Math.max(0.15, (s - 1) / 8);
        break;
      }
    }
    const cam = new THREE.Vector3(target.x + ox * k, target.y + oy * k, target.z + oz * k);
    cam.y = Math.max(cam.y, heightAt(cam.x, cam.z) + 0.5);
    this.camera.position.lerp(cam, 1 - Math.exp(-dt * 20));
    this.camera.lookAt(target);
    const fov = scope ? 32 : 62;
    if (Math.abs(this.camera.fov - fov) > 0.1) {
      this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    }
  }

  updateNPCs(dt: number) {
    for (const n of [...this.npcs]) {
      if (n.callTimer > 0) {
        n.callTimer = Math.max(0, n.callTimer - dt);
        if (n.callTimer === 0 && !n.reported) {
          n.reported = true;
          this.addWanted(1);
          this.onEvent({ type: "toast", text: "A witness called the police" });
        }
      }
      if (n.deadT !== null) {
        n.deadT += dt;
        animateHumanoid(n.h, 0, 0, { dead: n.deadT });
        n.h.root.position.copy(n.pos);
        if (n.deadT > 6) {
          this.removeNPC(n);
          if (n.kind === "civ") this.spawnCivilian();
        }
        continue;
      }
      const ox = this.pos.x - n.pos.x;
      const oz = this.pos.z - n.pos.z;
      const dist = Math.hypot(ox, oz);
      if (dist > 220 && !n.aggro) continue;
      let mvx = 0;
      let mvz = 0;
      let sp = 0;
      let aiming = false;
      if (n.kind === "enemy") {
        if (!this.dead && (n.aggro || dist < 30) && (!n.police || this.wanted > 0)) {
          n.aggro = true;
          n.yaw = angleLerp(n.yaw, Math.atan2(ox, oz), 1 - Math.exp(-dt * 8));
          n.attackCd -= dt;
          const seesPlayer = !n.police || canSeeTarget(n.pos, n.yaw, this.pos, this.colliders, 36, Math.PI / 3);
          if (n.hasGun && dist < 24 && dist > 4 && seesPlayer) {
            aiming = true;
            if (n.attackCd <= 0) {
              n.attackCd = 1.4 + this.rand();
              const hit = this.rand() < 0.45;
              const from = n.h.gun.getWorldPosition(new THREE.Vector3());
              const to = this.pos.clone().setY(this.pos.y + 1.2);
              if (!hit) to.add(new THREE.Vector3(this.rand() * 2 - 1, this.rand(), this.rand() * 2 - 1));
              this.showTracer(from, to);
              if (dist < 80) this.onEvent({ type: "sfx", id: "shot_pistol" });
              if (hit) this.hurtPlayer(5);
            }
          } else if (dist > 1.6) {
            mvx = ox / dist;
            mvz = oz / dist;
            sp = 4.3;
          } else if (n.attackCd <= 0) {
            n.attackCd = 1.1;
            n.punchT = 0.35;
            this.hurtPlayer(9);
          }
        } else {
          n.aggro = false;
          const gx = n.goal.x - n.pos.x;
          const gz = n.goal.z - n.pos.z;
          const gd = Math.hypot(gx, gz);
          if (gd < 1) n.goal = { x: n.home.x + (this.rand() - 0.5) * 12, z: n.home.z + (this.rand() - 0.5) * 12 };
          else {
            mvx = gx / gd;
            mvz = gz / gd;
            sp = 1.3;
          }
        }
      } else {
        if (n.flee > 0) {
          n.flee -= dt;
          mvx = -ox / (dist || 1);
          mvz = -oz / (dist || 1);
          sp = 6;
        } else {
          const gx = n.goal.x - n.pos.x;
          const gz = n.goal.z - n.pos.z;
          const gd = Math.hypot(gx, gz);
          if (gd < 1.2) {
            // Civilians cycle between nearby road waypoints, keeping routines local to their home district.
            const pts = this.world.roadPoints.filter((p) => Math.hypot(p.x - n.home.x, p.z - n.home.z) < 70 && Math.hypot(p.x - n.pos.x, p.z - n.pos.z) > 5);
            n.goal = pts[Math.floor(this.rand() * pts.length)] ?? n.home;
          } else {
            mvx = gx / gd;
            mvz = gz / gd;
            sp = 1.6;
          }
        }
      }
      if (sp > 0) {
        this.moveEntity(n.pos, mvx * sp * dt, mvz * sp * dt, 0.4);
        if (!(n.kind === "enemy" && n.aggro)) n.yaw = angleLerp(n.yaw, Math.atan2(mvx, mvz), 1 - Math.exp(-dt * 8));
      }
      // keep away from player
      if (dist < 0.8) this.moveEntity(n.pos, -ox * 0.1, -oz * 0.1, 0.4);
      n.pos.y = heightAt(n.pos.x, n.pos.z);
      n.phase += dt * (sp > 0.1 ? 1.6 + sp * 0.9 : 0);
      if (n.punchT > 0) n.punchT -= dt;
      animateHumanoid(n.h, n.phase, sp, { aiming, punch: n.punchT });
      n.h.root.position.copy(n.pos);
      n.h.root.rotation.y = n.yaw;
    }
  }

  updateWorld(dt: number) {
    // pickups
    for (const p of [...this.pickups]) {
      p.mesh.rotation.y += dt * 2;
      p.mesh.position.y = p.y + Math.sin(this.clock * 3) * 0.15;
      if (!this.dead && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 2 && Math.abs(p.y - this.pos.y) < 3) {
        this.money += p.value;
        this.onEvent({ type: "sfx", id: "cash" });
        this.onEvent({ type: "money", amount: p.value });
        this.scene.remove(p.mesh);
        this.pickups.splice(this.pickups.indexOf(p), 1);
        if (this.missionState === "free" && !this.pickups.some((q) => !q.mission)) this.spawnFreeRoamCash();
      }
    }
    for (const wp of this.weaponPickups) {
      if (wp.t > 0) {
        wp.t -= dt;
        continue;
      }
      const m = wp.mesh.getObjectByName("model");
      if (m) m.rotation.y += dt * 1.5;
      if (!this.dead && !this.driving && Math.hypot(wp.x - this.pos.x, wp.z - this.pos.z) < 1.8) {
        const w = WEAPONS.find((x) => x.id === wp.id)!;
        const isNew = !this.owned.has(wp.id);
        if (isNew && !this.playerState.addWeapon(wp.id)) {
          this.onEvent({ type: "toast", text: "Carry capacity full — use a vehicle trunk" });
          wp.t = 2;
          continue;
        }
        this.owned = new Set(this.playerState.carriedWeapons);
        if (this.player.holster) this.player.holster.visible = this.owned.size > 1;
        this.ammo[wp.id].reserve += w.id === "grenade" ? 5 : w.clip * 2;
        if (isNew && this.ammo[wp.id].clip === 0) this.ammo[wp.id].clip = w.clip;
        wp.t = 60;
        wp.mesh.visible = false;
        this.onEvent({ type: "toast", text: isNew ? `New weapon: ${w.name}` : `${w.name} ammo +` });
        this.onEvent({ type: "sfx", id: "pickup" });
      }
    }
    for (const pickup of this.armorPickups) {
      const available = this.clock >= pickup.readyAt;
      pickup.mesh.visible = available;
      if (!available) continue;
      pickup.mesh.rotation.y += dt * 0.7;
      pickup.mesh.position.y = heightAt(pickup.x, pickup.z) + 0.08 + Math.sin(this.clock * 2) * 0.08;
      if (!this.dead && Math.hypot(pickup.x - this.pos.x, pickup.z - this.pos.z) < 1.8) {
        this.playerState.addArmor(40);
        pickup.readyAt = this.clock + 90;
        this.onEvent({ type: "toast", text: "Body armor +40" });
        this.onEvent({ type: "sfx", id: "pickup" });
      }
    }
    // projectiles
    for (const pr of [...this.projectiles]) {
      pr.t += dt;
      pr.vel.y -= 18 * dt;
      pr.mesh.position.addScaledVector(pr.vel, dt);
      const g = heightAt(pr.mesh.position.x, pr.mesh.position.z);
      let boom = pr.t > 1.8;
      if (pr.mesh.position.y < g + 0.15) {
        pr.mesh.position.y = g + 0.15;
        if (pr.contact) boom = true;
        else pr.vel.multiplyScalar(0.4).setY(Math.abs(pr.vel.y) * 0.3);
      }
      if (this.insideCollider(pr.mesh.position.x, pr.mesh.position.z)) boom = true;
      if (pr.contact) for (const n of this.npcs) if (n.deadT === null && n.pos.distanceTo(pr.mesh.position) < 1.4) boom = true;
      if (boom) {
        this.explode(pr.mesh.position.clone(), pr.damage);
        this.scene.remove(pr.mesh);
        this.projectiles.splice(this.projectiles.indexOf(pr), 1);
      }
    }
    for (const f of [...this.fx]) {
      f.t += dt;
      const k = f.t / f.max;
      f.mesh.scale.setScalar(1 + k * 6);
      (f.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
      if (k >= 1) {
        this.scene.remove(f.mesh);
        f.mesh.geometry.dispose();
        (f.mesh.material as THREE.Material).dispose();
        this.fx.splice(this.fx.indexOf(f), 1);
      }
    }
    for (const t of this.tracers) {
      if (t.t > 0) {
        t.t -= dt;
        if (t.t <= 0) t.line.visible = false;
      }
    }
    if (this.marker.visible) this.marker.rotation.y += dt;
  }

  emitHud() {
    const w = this.weapon;
    const a = this.ammo[w.id];
    this.onHud({
      money: this.money,
      health: this.health,
      weaponIdx: this.weaponIdx,
      clip: a.clip,
      reserve: a.reserve,
      reloading: this.reloadT > 0,
      objective: this.objectiveText(),
      missionTitle: this.missionState === "free" ? "Free Roam" : this.mission?.title ?? "",
      px: this.pos.x,
      pz: this.pos.z,
      camYaw: this.camYaw,
      wanted: this.wanted,
      police: this.npcs.filter((n) => n.police && n.deadT === null).map((n) => ({ x: n.pos.x, z: n.pos.z })).concat(this.policeCars.map((p) => ({ x: p.v.pos.x, z: p.v.pos.z }))),
      sirenNear: this.wanted > 0 ? Math.min(...this.policeCars.map((p) => p.v.pos.distanceTo(this.pos)), 999) : 999,
      enemies: this.npcs.filter((n) => n.kind === "enemy" && !n.police && n.deadT === null).map((n) => ({ x: n.pos.x, z: n.pos.z })),
      pickups: this.pickups.map((p) => ({ x: p.x, z: p.z })),
      marker: this.markerTarget,
      aiming: isGun(w) && !this.driving,
      sprint: this.input.sprint,
      crouch: this.input.crouch,
      zone: zoneName(this.pos.x, this.pos.z),
      driving: this.driving?.kind ?? null,
      kmh: Math.round(this.speed * 3.6),
      canEnter: this.driving ? null : this.nearestVehicle()?.kind ?? null,
      stamina: this.playerState.stamina,
      armor: this.playerState.armor,
      interaction: this.currentInteraction()?.label ?? null,
      interior: !!this.world.interior?.isInside(this.pos.x, this.pos.z),
    });
  }

  frame(dtReal: number) {
    const gl = this.gl;
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    if (w !== this.lastW || h !== this.lastH) {
      this.lastW = w;
      this.lastH = h;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    const dt = Math.min(0.05, dtReal) * this.timeScale;
    setAnimDt(this.paused ? 0 : dt);
    if (!this.paused) {
      this.clock += dt;
      this.world.interior?.update(dt, this.pos.x, this.pos.z);
      const hazardFlash = Math.floor(this.clock * 2.2) % 2 === 0;
      for (const v of this.vehicles) {
        v.frontLights.forEach((light) => { light.visible = v.headlightsOn; light.intensity = v.highBeamsOn ? 5.2 : 2.4; });
        v.rearLights.forEach((light) => { light.visible = v.hazardsOn ? hazardFlash : Math.abs(v.speed) > 1; });
      }
      this.updatePlayer(dt);
      this.updateNPCs(dt);
      this.updatePolice(dt);
      this.updateTraffic(dt);
      this.updateWorld(dt);
      this.checkMission();
    }
    this.updateCamera(Math.min(0.05, dtReal));
    this.hudT += dtReal;
    if (this.hudT > 0.1) {
      this.hudT = 0;
      this.emitHud();
    }
    this.world.sky.position.copy(this.camera.position);
    this.visT -= dtReal;
    if (this.visT <= 0) {
      this.visT = 0.5;
      for (const v of this.vehicles) v.mesh.visible = v === this.driving || v.pos.distanceTo(this.pos) < 320;
      for (const n of this.npcs) n.h.root.visible = n.pos.distanceTo(this.pos) < 260;
      for (const wp of this.weaponPickups) wp.mesh.visible = wp.t <= 0 && Math.hypot(wp.x - this.pos.x, wp.z - this.pos.z) < 260;
    }
    this.renderer.render(this.scene, this.camera);
    gl.endFrameEXP?.();
  }

  start() {
    let last = Date.now();
    const loop = () => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      const now = Date.now();
      this.frame((now - last) / 1000);
      last = now;
    };
    loop();
  }

  stop() {
    this.running = false;
  }
}
