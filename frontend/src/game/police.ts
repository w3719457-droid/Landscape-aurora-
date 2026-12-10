import type { Rect } from "./world";

export type PointXZ = { x: number; z: number };

/** A forward-facing vision cone plus a low-cost ray sample against world rectangles. */
export function canSeeTarget(observer: PointXZ, yaw: number, target: PointXZ, blockers: Rect[], range: number, halfAngle = Math.PI / 3) {
  const dx = target.x - observer.x;
  const dz = target.z - observer.z;
  const distance = Math.hypot(dx, dz);
  if (distance > range || distance < 0.001) return false;
  const targetYaw = Math.atan2(dx, dz);
  let delta = targetYaw - yaw;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  if (Math.abs(delta) > halfAngle) return false;
  const steps = Math.max(1, Math.ceil(distance / 2.5));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = observer.x + dx * t;
    const z = observer.z + dz * t;
    if (blockers.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ)) return false;
  }
  return true;
}

/** More stars request more concurrent response units, capped for mobile performance. */
export function pursuitUnitTarget(stars: number) {
  if (stars <= 0) return 0;
  return Math.min(5, 1 + Math.floor((stars - 1) * 1.15));
}
