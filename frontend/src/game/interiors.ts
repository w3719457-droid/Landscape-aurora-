import * as THREE from "three";

export type InteriorPrompt = "PUSH / PULL DOOR";
export type InteriorRect = { minX: number; maxX: number; minZ: number; maxZ: number };

/** A scene-local, coordinate-preserving garage interior and its kinematic door. */
export class InteriorSystem {
  readonly room: THREE.Group;
  readonly door: THREE.Group;
  readonly colliders: InteriorRect[];
  readonly bounds: InteriorRect;
  private targetAngle = 0;
  private openAmount = 0;
  private inside = false;

  constructor(scene: THREE.Scene, x: number, floorY: number, frontZ: number) {
    const wall = new THREE.MeshStandardMaterial({ color: "#68727c", roughness: 0.86 });
    const floor = new THREE.MeshStandardMaterial({ color: "#55585b", roughness: 0.94 });
    const trim = new THREE.MeshStandardMaterial({ color: "#272d31", roughness: 0.72 });
    const props = new THREE.MeshStandardMaterial({ color: "#c77b37", roughness: 0.66 });
    const box = new THREE.BoxGeometry(1, 1, 1);
    const root = new THREE.Group();
    root.position.set(x, floorY, frontZ);
    scene.add(root);

    const addBox = (parent: THREE.Object3D, material: THREE.Material, px: number, py: number, pz: number, sx: number, sy: number, sz: number) => {
      const mesh = new THREE.Mesh(box, material);
      mesh.position.set(px, py, pz);
      mesh.scale.set(sx, sy, sz);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // The garage occupies the same coordinates as its former exterior shell.
    // Geometry is assembled as wall segments so the doorway remains genuinely open.
    addBox(root, floor, 0, 0.08, -9.8, 25.6, 0.16, 19.6);
    addBox(root, wall, 0, 3.45, -19.3, 25.6, 6.9, 0.7);
    addBox(root, wall, -12.45, 3.45, -9.6, 0.7, 6.9, 19.0);
    addBox(root, wall, 12.45, 3.45, -9.6, 0.7, 6.9, 19.0);
    addBox(root, wall, -6.2, 3.45, -0.1, 13.2, 6.9, 0.7);
    addBox(root, wall, 6.2, 3.45, -0.1, 13.2, 6.9, 0.7);
    addBox(root, trim, 0, 6.95, -9.6, 25.6, 0.32, 19.0);

    // Simple garage props are streamed with the room, not drawn across the open world.
    const interior = new THREE.Group();
    root.add(interior);
    addBox(interior, props, -7.0, 0.85, -11.5, 1.1, 1.6, 0.8);
    addBox(interior, trim, -7.0, 1.72, -11.5, 1.3, 0.12, 1.0);
    addBox(interior, trim, 6.8, 0.28, -5.2, 4.0, 0.34, 7.4);
    addBox(interior, props, 6.8, 0.8, -5.2, 0.14, 0.8, 0.14);
    const lamp = new THREE.PointLight("#ffcf8a", 1.25, 22, 2);
    lamp.position.set(0, 5.6, -9.0);
    interior.add(lamp);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffe0a4" }));
    bulb.position.copy(lamp.position);
    interior.add(bulb);
    this.room = interior;
    this.room.visible = false;

    // A real hinge pivot: replace the simple panel mesh with an authored door mesh
    // beneath this pivot, or name the imported hinge node `garage-door-hinge`.
    this.door = new THREE.Group();
    this.door.name = "garage-door-hinge";
    this.door.position.set(x - 2.1, floorY, frontZ - 0.1);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.8, 0.2), new THREE.MeshStandardMaterial({ color: "#9a6335", roughness: 0.7 }));
    panel.position.set(2.1, 1.42, 0);
    panel.castShadow = true;
    this.door.add(panel);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.08), trim);
    handle.position.set(3.75, 1.4, 0.15);
    this.door.add(handle);
    scene.add(this.door);

    this.bounds = { minX: x - 12.1, maxX: x + 12.1, minZ: frontZ - 19.1, maxZ: frontZ - 0.45 };
    this.colliders = [
      { minX: x - 13, maxX: x - 11.9, minZ: frontZ - 19.3, maxZ: frontZ + 0.25 },
      { minX: x + 11.9, maxX: x + 13, minZ: frontZ - 19.3, maxZ: frontZ + 0.25 },
      { minX: x - 13, maxX: x + 13, minZ: frontZ - 20.1, maxZ: frontZ - 18.8 },
      { minX: x - 13, maxX: x - 2.25, minZ: frontZ - 0.45, maxZ: frontZ + 0.35 },
      { minX: x + 2.25, maxX: x + 13, minZ: frontZ - 0.45, maxZ: frontZ + 0.35 },
    ];
    this.door.userData.anchorX = x;
    this.door.userData.frontZ = frontZ;
  }

  update(dt: number, x: number, z: number) {
    const doorX = this.door.userData.anchorX as number;
    const frontZ = this.door.userData.frontZ as number;
    this.inside = x > this.bounds.minX && x < this.bounds.maxX && z > this.bounds.minZ && z < this.bounds.maxZ;
    const desired = this.targetAngle;
    const current = this.door.rotation.y;
    const blend = 1 - Math.exp(-dt * 5.5);
    this.door.rotation.y = current + (desired - current) * blend;
    this.openAmount = Math.min(1, Math.abs(this.door.rotation.y) / 1.1);
    const near = Math.hypot(x - doorX, z - frontZ) < 34;
    this.room.visible = near || this.inside || this.openAmount > 0.12;
  }

  promptAt(x: number, z: number): InteriorPrompt | null {
    const doorX = this.door.userData.anchorX as number;
    const frontZ = this.door.userData.frontZ as number;
    if (Math.hypot(x - doorX, z - frontZ) < 3.1) return "PUSH / PULL DOOR";
    return null;
  }

  interact(x: number, z: number): boolean {
    if (!this.promptAt(x, z)) return false;
    const frontZ = this.door.userData.frontZ as number;
    if (Math.hypot(x - (this.door.userData.anchorX as number), z - frontZ) < 3.1) {
      // Choose the swing direction from the side the player is standing on.
      const sign = z >= frontZ ? 1 : -1;
      this.targetAngle = Math.abs(this.targetAngle) > 0.55 ? 0 : sign * 1.1;
    } else {
      this.targetAngle = 0;
    }
    return true;
  }

  isDoorBlocking(x: number, z: number, radius = 0.4) {
    if (this.openAmount > 0.72) return false;
    const doorX = this.door.userData.anchorX as number;
    const frontZ = this.door.userData.frontZ as number;
    return x > doorX - 2.15 - radius && x < doorX + 2.15 + radius && z > frontZ - 0.45 && z < frontZ + 0.45;
  }

  resolveDoor(p: { x: number; z: number }, radius: number) {
    if (!this.isDoorBlocking(p.x, p.z, radius)) return;
    const frontZ = this.door.userData.frontZ as number;
    p.z = p.z < frontZ ? frontZ + radius + 0.12 : frontZ - radius - 0.12;
  }

  isInside(x: number, z: number) {
    return x > this.bounds.minX && x < this.bounds.maxX && z > this.bounds.minZ && z < this.bounds.maxZ;
  }

  dispose() {
    this.door.removeFromParent();
    this.room.parent?.remove(this.room);
  }
}
