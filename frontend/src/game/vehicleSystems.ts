import { clamp } from "./world";
import type { Vehicle } from "./vehicles";

export type VehicleFeature = "engine" | "headlights" | "high-beams" | "hazards" | "radio" | "trunk" | "hood" | "view";

/** Frame-rate independent longitudinal and lateral response for arcade-sized world units. */
export function stepVehicleDynamics(v: Vehicle, throttle: number, steer: number, dt: number) {
  const oldSpeed = v.speed;
  if (v.engineOn && throttle > 0.05) v.speed += v.accel * throttle * dt;
  else if (throttle < -0.05) {
    if (v.speed > 0.6) v.speed = Math.max(0, v.speed - v.brake * -throttle * dt);
    else if (v.speed < -0.6) v.speed = Math.min(0, v.speed + v.brake * -throttle * dt);
    else if (v.engineOn) v.speed += v.accel * 0.62 * throttle * dt;
  }
  else v.speed *= Math.exp(-dt * (v.engineOn ? 0.52 : 1.25));
  v.speed = clamp(v.speed, -8, v.max);

  const normalized = Math.min(1, Math.abs(v.speed) / v.max);
  const speedSteer = 1 - normalized * 0.62;
  const reversing = v.speed < 0 ? -1 : 1;
  v.yaw -= steer * v.turn * speedSteer * dt * clamp(Math.abs(v.speed) / 4, 0, 1) * reversing;

  // Lateral slip builds under cornering, then tyres pull the car back toward its heading.
  const cornerLoad = steer * Math.abs(v.speed) * (0.22 + normalized * 0.34);
  v.lateralVelocity = clamp((v.lateralVelocity + cornerLoad * dt) * Math.exp(-dt * (v.traction * 4.2)), -7, 7);
  const fx = Math.sin(v.yaw);
  const fz = Math.cos(v.yaw);
  const rx = Math.cos(v.yaw);
  const rz = -Math.sin(v.yaw);
  v.velocityX = fx * v.speed + rx * v.lateralVelocity;
  v.velocityZ = fz * v.speed + rz * v.lateralVelocity;
  const acceleration = (v.speed - oldSpeed) / Math.max(dt, 0.001);
  v.bodyPitch = damp(v.bodyPitch, clamp(-acceleration * 0.008, -0.12, 0.16), dt, 5.5);
  v.bodyRoll = damp(v.bodyRoll, clamp(-cornerLoad * 0.018, -0.18, 0.18), dt, 4.5);
  return { fx, fz, acceleration };
}

export function toggleVehicleFeature(v: Vehicle, feature: VehicleFeature) {
  if (feature === "engine") v.engineOn = !v.engineOn;
  else if (feature === "headlights") v.headlightsOn = !v.headlightsOn;
  else if (feature === "high-beams") v.highBeamsOn = !v.highBeamsOn;
  else if (feature === "hazards") v.hazardsOn = !v.hazardsOn;
  else if (feature === "radio") v.radioStation = (v.radioStation + 1) % 4;
  else if (feature === "trunk") v.trunkOpen = !v.trunkOpen;
  else if (feature === "hood") v.hoodOpen = !v.hoodOpen;
  else if (feature === "view") v.firstPerson = !v.firstPerson;
  return vehicleFeatureState(v, feature);
}

export function vehicleFeatureState(v: Vehicle, feature: VehicleFeature) {
  if (feature === "engine") return v.engineOn;
  if (feature === "headlights") return v.headlightsOn;
  if (feature === "high-beams") return v.highBeamsOn;
  if (feature === "hazards") return v.hazardsOn;
  if (feature === "trunk") return v.trunkOpen;
  if (feature === "hood") return v.hoodOpen;
  if (feature === "view") return v.firstPerson;
  return v.radioStation;
}

function damp(current: number, target: number, dt: number, stiffness: number) {
  return current + (target - current) * (1 - Math.exp(-stiffness * dt));
}
