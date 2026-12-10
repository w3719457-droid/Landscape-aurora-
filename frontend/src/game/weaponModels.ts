import * as THREE from "three";

import type { WeaponId } from "./weapons";
import { Batch } from "./world";

// Low-poly weapon models. Barrel points along +Z, grip at the origin, top is +Y.
const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
const cyl = new THREE.CylinderGeometry(1, 1, 1, 10).toNonIndexed();
cyl.rotateX(Math.PI / 2); // length along Z, centered
const cone = new THREE.ConeGeometry(1, 1, 10).toNonIndexed();
cone.rotateX(Math.PI / 2);
const sph = new THREE.SphereGeometry(1, 10, 8).toNonIndexed();

const BLACK = "#1c1d20";
const GREY = "#3a3d42";
const STEEL = "#8d939b";
const WOOD = "#7a4a26";
const OLIVE = "#4f5a32";

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });

export function createWeaponModel(id: WeaponId): THREE.Group {
  const g = new THREE.Group();
  const b = new Batch();
  const B = (x: number, y: number, z: number, w: number, h: number, d: number, c: string, rx = 0) => b.shape(box, x, y, z, w, h, d, c, rx);
  const C = (x: number, y: number, z: number, r: number, len: number, c: string) => b.shape(cyl, x, y, z, r, r, len, c);
  switch (id) {
    case "knife":
      B(0, 0, 0, 0.025, 0.03, 0.11, BLACK);
      B(0, 0, 0.065, 0.06, 0.035, 0.015, STEEL);
      B(0, 0.004, 0.15, 0.006, 0.03, 0.16, "#d8dde3");
      break;
    case "bat":
      C(0, 0, 0.05, 0.018, 0.2, "#222222");
      b.shape(cone, 0, 0, 0.42, 0.04, 0.04, 0.6, WOOD);
      C(0, 0, 0.73, 0.04, 0.04, WOOD);
      break;
    case "pistol":
      B(0, -0.05, 0, 0.03, 0.1, 0.045, BLACK, -0.25);
      B(0, 0.02, 0.06, 0.032, 0.045, 0.2, GREY);
      B(0, -0.02, 0.03, 0.01, 0.035, 0.05, BLACK);
      break;
    case "smg":
      B(0, 0.02, 0.08, 0.045, 0.07, 0.28, BLACK);
      B(0, -0.05, 0, 0.035, 0.1, 0.045, BLACK, -0.2);
      B(0, -0.08, 0.12, 0.025, 0.16, 0.04, GREY);
      C(0, 0.03, 0.26, 0.012, 0.08, STEEL);
      B(0, 0.02, -0.12, 0.03, 0.04, 0.14, GREY);
      break;
    case "rifle":
      B(0, 0.02, 0.1, 0.05, 0.08, 0.42, BLACK);
      B(0, -0.05, 0, 0.035, 0.1, 0.045, BLACK, -0.2);
      B(0, -0.09, 0.15, 0.03, 0.17, 0.05, GREY, 0.25);
      C(0, 0.03, 0.42, 0.012, 0.22, BLACK);
      B(0, 0.01, -0.22, 0.04, 0.09, 0.2, GREY);
      B(0, 0.075, 0.1, 0.02, 0.03, 0.12, BLACK);
      break;
    case "mg":
      B(0, 0.02, 0.12, 0.07, 0.1, 0.5, BLACK);
      B(0, -0.05, 0, 0.035, 0.1, 0.045, BLACK, -0.2);
      B(0.06, -0.02, 0.12, 0.08, 0.12, 0.12, OLIVE);
      C(0, 0.03, 0.55, 0.018, 0.4, GREY);
      C(0, 0.03, 0.55, 0.03, 0.16, BLACK);
      B(0, 0.01, -0.25, 0.05, 0.1, 0.22, BLACK);
      B(0.04, -0.12, 0.6, 0.012, 0.2, 0.012, STEEL, 0.4);
      B(-0.04, -0.12, 0.6, 0.012, 0.2, 0.012, STEEL, 0.4);
      break;
    case "sniper":
      B(0, 0.01, 0.05, 0.05, 0.08, 0.45, OLIVE);
      B(0, -0.05, 0, 0.035, 0.1, 0.045, BLACK, -0.2);
      C(0, 0.03, 0.55, 0.012, 0.55, BLACK);
      C(0, 0.1, 0.08, 0.025, 0.28, BLACK);
      B(0, -0.01, -0.25, 0.045, 0.12, 0.22, OLIVE);
      break;
    case "shotgun":
      B(0, 0.02, 0.05, 0.045, 0.07, 0.3, BLACK);
      B(0, -0.05, 0, 0.035, 0.1, 0.045, BLACK, -0.2);
      C(0, 0.04, 0.42, 0.016, 0.5, GREY);
      C(0, 0.0, 0.36, 0.022, 0.18, WOOD);
      B(0, -0.01, -0.22, 0.04, 0.1, 0.22, WOOD);
      break;
    case "launcher":
      B(0, -0.05, 0, 0.035, 0.1, 0.045, BLACK, -0.2);
      C(0, 0.03, 0.12, 0.07, 0.16, OLIVE);
      C(0, 0.03, 0.32, 0.035, 0.28, BLACK);
      B(0, 0.0, -0.18, 0.04, 0.08, 0.24, BLACK);
      break;
    case "rpg":
      C(0, 0.07, 0.15, 0.045, 1.0, OLIVE);
      b.shape(cone, 0, 0.07, 0.78, 0.06, 0.06, 0.22, "#5b6a3a");
      C(0, 0.07, 0.66, 0.035, 0.06, "#333333");
      B(0, -0.03, 0.0, 0.03, 0.12, 0.04, BLACK, -0.2);
      B(0, -0.03, 0.22, 0.03, 0.1, 0.04, BLACK);
      break;
    case "grenade":
      b.shape(sph, 0, 0, 0.03, 0.04, 0.05, 0.04, OLIVE);
      B(0, 0.05, 0.03, 0.02, 0.025, 0.03, STEEL);
      break;
    default:
      break;
  }
  if (b.p.length) g.add(b.mesh(mat));
  return g;
}

// Glowing display stand for world weapon pickups.
export function createWeaponPickup(id: WeaponId): THREE.Group {
  const g = new THREE.Group();
  const model = createWeaponModel(id);
  model.scale.setScalar(2.2);
  model.position.y = 1.1;
  model.rotation.y = Math.PI / 2;
  model.name = "model";
  g.add(model);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 0.95, 20),
    new THREE.MeshBasicMaterial({ color: "#2fd6ff", transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 4, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: "#2fd6ff", transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.position.y = 2;
  g.add(ring, beam);
  return g;
}
