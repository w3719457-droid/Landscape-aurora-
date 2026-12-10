import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import { Batch } from "./world";

export type Look = {
  skin: string;
  jacket: string;
  sleeve: string;
  pants: string;
  shoes: string;
  cap?: string;
  stripe?: string;
  inner?: string; // shirt visible under an open jacket
  hair?: string;
  hairStyle?: "short" | "long" | "bald" | "bun";
  top?: "jacket" | "tshirt";
  female?: boolean;
  scale?: number; // overall height
  build?: number; // shoulder / torso width
  rig?: string; // realistic rigged model name (see models.ts)
  tints?: Record<string, string>; // material name -> colour
};

export type Humanoid = {
  root: THREE.Group;
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  gun: THREE.Group;
  holster?: THREE.Group;
  rig?: { mixer: THREE.AnimationMixer; actions: Record<string, THREE.AnimationAction>; current: string };
};

// ---------------- realistic rigged humans ----------------
type RigTemplate = { scene: THREE.Object3D; clips: THREE.AnimationClip[]; scale: number };
const RIGS: Record<string, RigTemplate> = {};
let ANIM_DT = 0;
export function setAnimDt(dt: number) {
  ANIM_DT = dt;
}

export function registerRig(name: string, scene: THREE.Object3D, clips: THREE.AnimationClip[]) {
  scene.traverse((o: THREE.Object3D) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const conv = (src: THREE.Material) => {
      const s = src as THREE.MeshStandardMaterial;
      const l = new THREE.MeshLambertMaterial({ color: s.color ?? new THREE.Color("#cccccc") });
      l.name = s.name;
      return l;
    };
    m.material = Array.isArray(m.material) ? m.material.map(conv) : conv(m.material);
    m.frustumCulled = false;
  });
  const box = new THREE.Box3().setFromObject(scene);
  const h = box.max.y - box.min.y || 1.8;
  RIGS[name] = { scene, clips, scale: 1.8 / h };
}

function createRigHuman(look: Look, t: RigTemplate): Humanoid {
  const root = new THREE.Group();
  root.scale.setScalar(look.scale ?? 1);
  const sh = new THREE.Mesh(shadowGeo, shadowMat);
  sh.position.y = 0.03;
  root.add(sh);
  const body = new THREE.Group();
  root.add(body);
  const model = cloneSkinned(t.scene);
  model.scale.setScalar(t.scale);
  body.add(model);
  let wrist: THREE.Object3D | null = null;
  model.traverse((o: THREE.Object3D) => {
    if (o.name === "Wrist.R" || o.name === "WristR") wrist = o;
    const m = o as THREE.Mesh;
    if (m.isMesh && look.tints) {
      const recolor = (mat: THREE.Material) => {
        const c = look.tints![mat.name];
        if (!c) return mat;
        const n = (mat as THREE.MeshLambertMaterial).clone();
        n.color.set(c);
        return n;
      };
      m.material = Array.isArray(m.material) ? m.material.map(recolor) : recolor(m.material);
    }
  });
  const holster = new THREE.Group();
  holster.name = "visible-holster-gear";
  const holsterBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.2, 0.07), new THREE.MeshLambertMaterial({ color: "#211b18" }));
  holsterBody.position.set(-0.16, 0.88, 0.13);
  const holsterGrip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.1, 0.045), new THREE.MeshLambertMaterial({ color: "#343434" }));
  holsterGrip.position.set(-0.16, 1.02, 0.13);
  holster.add(holsterBody, holsterGrip);
  body.add(holster);
  const gun = new THREE.Group();
  gun.visible = false;
  if (wrist) {
    const w = wrist as THREE.Object3D;
    w.add(gun);
    model.updateMatrixWorld(true);
    const ws = new THREE.Vector3();
    w.getWorldScale(ws);
    gun.scale.setScalar(1 / (ws.x || 1));
    gun.position.set(0, 0.09 / (ws.x || 1), 0);
    gun.rotation.set(-Math.PI / 2, 0, 0);
  } else body.add(gun);
  const mixer = new THREE.AnimationMixer(model);
  const actions: Record<string, THREE.AnimationAction> = {};
  for (const c of t.clips) actions[c.name] = mixer.clipAction(c);
  actions.Idle?.play();
  const dummy = () => new THREE.Group();
  return {
    root,
    body,
    torso: dummy(),
    head: dummy(),
    legL: dummy(),
    legR: dummy(),
    kneeL: dummy(),
    kneeR: dummy(),
    armL: dummy(),
    armR: dummy(),
    elbowL: dummy(),
    elbowR: dummy(),
    gun,
    holster,
    rig: { mixer, actions, current: "Idle" },
  };
}

function playRig(h: Humanoid, name: string, timeScale = 1, once = false) {
  const r = h.rig!;
  const a = r.actions[name];
  if (!a) return;
  a.timeScale = timeScale;
  if (r.current === name) return;
  a.reset();
  if (once) {
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
  } else a.setLoop(THREE.LoopRepeat, Infinity);
  a.fadeIn(0.18).play();
  r.actions[r.current]?.fadeOut(0.18);
  r.current = name;
}

function animateRig(h: Humanoid, speed: number, opts: { punch?: number; aiming?: boolean; crouch?: boolean; airborne?: boolean; dead?: number; sit?: boolean }) {
  h.body.position.y = 0;
  if (opts.dead !== undefined) playRig(h, "Death", 1, true);
  else if (opts.punch && opts.punch > 0) playRig(h, "Punch_Right", 1.8, true);
  else if (opts.sit) {
    playRig(h, "Idle");
    h.body.position.y = -0.35;
  } else if (speed > 6) playRig(h, "Run", Math.min(1.4, speed / 8));
  else if (speed > 0.3) playRig(h, "Walk", Math.max(0.7, speed / 2.2));
  else if (opts.aiming) playRig(h, "Idle_Gun_Pointing");
  else playRig(h, "Idle");
  if (opts.crouch) h.body.position.y = -0.25;
  h.rig!.mixer.update(ANIM_DT);
}

const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
const sphere = new THREE.SphereGeometry(1, 10, 8).toNonIndexed();
const capsules: Record<string, THREE.BufferGeometry> = {};
function capsule(r: number, len: number) {
  const k = `${r}_${len}`;
  if (!capsules[k]) capsules[k] = new THREE.CapsuleGeometry(r, len, 3, 8).toNonIndexed();
  return capsules[k];
}
const shadowGeo = new THREE.CircleGeometry(0.5, 14);
shadowGeo.rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.3, depthWrite: false });
const bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true });

// every bone group gets ONE merged mesh (keeps draw calls low)
let batches: Map<THREE.Object3D, Batch> = new Map();
function bt(parent: THREE.Object3D) {
  let b = batches.get(parent);
  if (!b) {
    b = new Batch();
    batches.set(parent, b);
  }
  return b;
}
function boxPart(parent: THREE.Object3D, c: string, w: number, h: number, d: number, x: number, y: number, z: number) {
  bt(parent).shape(box, x, y, z, w, h, d, c);
}
function ballPart(parent: THREE.Object3D, c: string, sx: number, sy: number, sz: number, x: number, y: number, z: number) {
  bt(parent).shape(sphere, x, y, z, sx, sy, sz, c);
}
function capPart(parent: THREE.Object3D, c: string, r: number, len: number, x: number, y: number, z: number) {
  bt(parent).shape(capsule(r, len), x, y, z, 1, 1, 1, c);
}
function group(parent: THREE.Object3D, x: number, y: number, z: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export function createHumanoid(look: Look): Humanoid {
  if (look.rig && RIGS[look.rig]) return createRigHuman(look, RIGS[look.rig]);
  const b = look.build ?? 1;
  const fem = !!look.female;
  const jacket = look.top !== "tshirt";
  const root = new THREE.Group();
  root.scale.setScalar(look.scale ?? 1);
  const sh = new THREE.Mesh(shadowGeo, shadowMat);
  sh.position.y = 0.03;
  root.add(sh);

  const body = group(root, 0, 0, 0);
  const holster = new THREE.Group();
  holster.name = "visible-holster-gear";
  const holsterBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.2, 0.07), new THREE.MeshLambertMaterial({ color: "#211b18" }));
  holsterBody.position.set(-0.19, 0.96, 0.13);
  const holsterGrip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.1, 0.045), new THREE.MeshLambertMaterial({ color: "#343434" }));
  holsterGrip.position.set(-0.19, 1.1, 0.13);
  holster.add(holsterBody, holsterGrip);
  body.add(holster);

  // ---- pelvis (hips at y = 0.95) ----
  const pelvis = group(body, 0, 0.95, 0);
  boxPart(pelvis, look.pants, 0.34 * b * (fem ? 1.08 : 1), 0.18, 0.22, 0, 0.02, 0);
  boxPart(pelvis, "#1d1d1d", 0.35 * b, 0.04, 0.23, 0, 0.1, 0); // belt

  // ---- torso ----
  const torso = group(pelvis, 0, 0.1, 0);
  // abdomen (narrower waist)
  boxPart(torso, look.jacket, 0.32 * b * (fem ? 0.92 : 1), 0.2, 0.2, 0, 0.1, 0);
  // chest (wider, tapered by a second slab)
  boxPart(torso, look.jacket, 0.42 * b * (fem ? 0.9 : 1), 0.24, 0.24, 0, 0.3, 0);
  boxPart(torso, look.jacket, 0.46 * b * (fem ? 0.88 : 1), 0.08, 0.22, 0, 0.42, 0);
  // shoulders (rounded)
  ballPart(torso, look.sleeve, 0.085, 0.075, 0.09, -0.22 * b, 0.42, 0);
  ballPart(torso, look.sleeve, 0.085, 0.075, 0.09, 0.22 * b, 0.42, 0);
  if (jacket) {
    // open front showing the inner shirt + collar
    boxPart(torso, look.inner ?? "#e8e8e8", 0.12, 0.38, 0.01, 0, 0.24, 0.121);
    boxPart(torso, look.jacket, 0.3 * b, 0.05, 0.26, 0, 0.47, 0);
  }
  if (look.stripe) {
    boxPart(torso, look.stripe, 0.33 * b, 0.035, 0.205, 0, 0.03, 0);
    boxPart(torso, look.stripe, 0.33 * b, 0.02, 0.205, 0, 0.075, 0);
  }

  // neck + head
  capPart(torso, look.skin, 0.05, 0.06, 0, 0.53, 0);
  const head = group(torso, 0, 0.6, 0);
  ballPart(head, look.skin, 0.115, 0.135, 0.125, 0, 0.12, 0);
  ballPart(head, look.skin, 0.085, 0.06, 0.09, 0, 0.04, 0.025); // jaw
  boxPart(head, look.skin, 0.03, 0.05, 0.04, 0, 0.1, 0.13); // nose
  ballPart(head, look.skin, 0.02, 0.035, 0.02, -0.115, 0.11, 0); // ears
  ballPart(head, look.skin, 0.02, 0.035, 0.02, 0.115, 0.11, 0);
  boxPart(head, "#151515", 0.032, 0.018, 0.01, -0.045, 0.145, 0.118); // eyes
  boxPart(head, "#151515", 0.032, 0.018, 0.01, 0.045, 0.145, 0.118);
  boxPart(head, "#2a1a14", 0.04, 0.008, 0.01, -0.045, 0.172, 0.12); // brows
  boxPart(head, "#2a1a14", 0.04, 0.008, 0.01, 0.045, 0.172, 0.12);
  boxPart(head, "#8a4a3a", 0.05, 0.01, 0.01, 0, 0.05, 0.112); // mouth
  const hair = look.hair ?? "#1b1410";
  const style = look.hairStyle ?? "short";
  if (style !== "bald") {
    ballPart(head, hair, 0.122, 0.09, 0.132, 0, 0.19, -0.008);
    boxPart(head, hair, 0.2, 0.1, 0.06, 0, 0.14, -0.1);
  }
  if (style === "long") boxPart(head, hair, 0.22, 0.28, 0.08, 0, 0.0, -0.1);
  if (style === "bun") ballPart(head, hair, 0.06, 0.06, 0.06, 0, 0.24, -0.1);
  if (look.cap) {
    ballPart(head, look.cap, 0.128, 0.075, 0.138, 0, 0.215, 0);
    boxPart(head, look.cap, 0.2, 0.018, 0.12, 0, 0.2, 0.15);
  }

  // ---- arms: shoulder -> elbow -> hand ----
  const mkArm = (side: number) => {
    const arm = group(torso, side * 0.25 * b, 0.42, 0);
    capPart(arm, look.sleeve, 0.055, 0.2, 0, -0.14, 0);
    const elbow = group(arm, 0, -0.28, 0);
    capPart(elbow, jacket ? look.sleeve : look.skin, 0.047, 0.18, 0, -0.12, 0);
    if (jacket) boxPart(elbow, look.stripe ?? look.sleeve, 0.1, 0.03, 0.1, 0, -0.22, 0); // cuff
    ballPart(elbow, look.skin, 0.045, 0.06, 0.035, 0, -0.29, 0.005); // hand
    return { arm, elbow };
  };
  const L = mkArm(-1);
  const R = mkArm(1);
  const gun = group(R.elbow, 0, -0.3, 0.02);
  gun.rotation.x = Math.PI / 2;
  gun.visible = false;

  // ---- legs: hip -> knee -> foot ----
  const mkLeg = (side: number) => {
    const leg = group(pelvis, side * 0.095 * b * (fem ? 1.05 : 1), -0.02, 0);
    capPart(leg, look.pants, 0.075, 0.28, 0, -0.21, 0);
    const knee = group(leg, 0, -0.45, 0);
    capPart(knee, look.pants, 0.062, 0.3, 0, -0.2, 0);
    boxPart(knee, look.shoes, 0.11, 0.08, 0.25, 0, -0.43, 0.045);
    boxPart(knee, "#f2f2f2", 0.115, 0.02, 0.255, 0, -0.465, 0.045); // sole
    return { leg, knee };
  };
  const LL = mkLeg(-1);
  const RL = mkLeg(1);

  batches.forEach((b, g) => g.add(b.mesh(bodyMat)));
  batches = new Map();
  return {
    root,
    body,
    torso,
    head,
    legL: LL.leg,
    legR: RL.leg,
    kneeL: LL.knee,
    kneeR: RL.knee,
    armL: L.arm,
    armR: R.arm,
    elbowL: L.elbow,
    elbowR: R.elbow,
    gun,
    holster,
  };
}

export function animateHumanoid(
  h: Humanoid,
  phase: number,
  speed: number,
  opts: { punch?: number; aiming?: boolean; crouch?: boolean; airborne?: boolean; dead?: number; sit?: boolean },
) {
  if (h.rig) {
    animateRig(h, speed, opts);
    return;
  }
  if (opts.dead !== undefined) {
    const k = Math.min(1, opts.dead * 2.5);
    h.body.rotation.x = -k * (Math.PI / 2);
    h.body.position.y = 0.12 * k;
    h.kneeL.rotation.x = 0.3 * k;
    h.armL.rotation.z = -0.8 * k;
    h.armR.rotation.z = 0.8 * k;
    return;
  }
  h.body.rotation.x = 0;
  const s = Math.min(1, speed / 6);
  const run = Math.min(1, Math.max(0, (speed - 5) / 4));
  const swing = Math.sin(phase) * (0.75 + run * 0.25) * s;

  // legs with knee bend on the back-swing
  h.legL.rotation.set(swing, 0, 0);
  h.legR.rotation.set(-swing, 0, 0);
  h.kneeL.rotation.x = Math.max(0, Math.sin(phase + Math.PI / 2)) * (0.9 + run * 0.6) * s + 0.05;
  h.kneeR.rotation.x = Math.max(0, Math.sin(phase - Math.PI / 2)) * (0.9 + run * 0.6) * s + 0.05;
  // arms swing opposite, elbows bent more when running
  h.armL.rotation.set(-swing * 0.8, 0, -0.06);
  h.armR.rotation.set(swing * 0.8, 0, 0.06);
  h.elbowL.rotation.x = -0.25 - run * 0.9 - s * 0.2;
  h.elbowR.rotation.x = -0.25 - run * 0.9 - s * 0.2;
  // torso twist, lean and bob
  h.torso.rotation.set(0.04 + run * 0.18, swing * 0.18, 0);
  h.head.rotation.set(-run * 0.12, -swing * 0.1, 0);
  h.body.position.y = Math.abs(Math.sin(phase)) * 0.05 * s;

  if (opts.airborne) {
    h.legL.rotation.x = -0.7;
    h.kneeL.rotation.x = 1.1;
    h.legR.rotation.x = 0.25;
    h.kneeR.rotation.x = 0.5;
    h.armL.rotation.x = -0.9;
    h.armR.rotation.x = -0.9;
  }
  if (opts.sit) {
    h.body.position.y = -0.35;
    h.legL.rotation.set(-1.35, 0, -0.15);
    h.legR.rotation.set(-1.35, 0, 0.15);
    h.kneeL.rotation.x = 1.2;
    h.kneeR.rotation.x = 1.2;
    h.armL.rotation.set(-1.1, 0, -0.1);
    h.armR.rotation.set(-1.1, 0, 0.1);
    h.elbowL.rotation.x = -0.3;
    h.elbowR.rotation.x = -0.3;
    h.torso.rotation.set(0.3, 0, 0);
    return;
  }
  if (opts.crouch) {
    h.body.position.y = -0.3;
    h.legL.rotation.x = -1.0 + swing * 0.3;
    h.legR.rotation.x = -1.0 - swing * 0.3;
    h.kneeL.rotation.x = 1.6;
    h.kneeR.rotation.x = 1.6;
    h.torso.rotation.x = 0.35;
  }
  if (opts.aiming) {
    h.armR.rotation.set(-Math.PI / 2, 0, 0);
    h.elbowR.rotation.x = 0;
    h.armL.rotation.set(-Math.PI / 2.2, 0, -0.55);
    h.elbowL.rotation.x = -0.25;
  }
  if (opts.punch && opts.punch > 0) {
    const p = Math.sin((1 - opts.punch / 0.35) * Math.PI);
    h.armR.rotation.set(-Math.PI / 2 * p, 0, 0);
    h.elbowR.rotation.x = -(1 - p) * 1.4;
    h.armL.rotation.set(-0.7, 0, 0);
    h.elbowL.rotation.x = -1.4;
    h.torso.rotation.y = -0.35 * p;
  }
}
