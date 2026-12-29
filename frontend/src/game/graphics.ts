// Seven graphics features. Set any flag to false if a phone is slow or a feature misbehaves.
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { isWater } from "./bigIsland";

export const GFX = { shadows: false, environment: false, reflection: false, heightFog: false, particles: false, grading: false };

// Volumetric-style fog: thicker near the ground (a cheap height fog, not true ray marching).
function patchFog() {
  const c: any = THREE.ShaderChunk;
  c.fog_pars_vertex = "#ifdef USE_FOG\nvarying float vFogDepth;\nvarying float vFogY;\n#endif";
  c.fog_vertex = "#ifdef USE_FOG\nvFogDepth = -mvPosition.z;\nvFogY = (transpose(mat3(viewMatrix)) * mvPosition.xyz).y + cameraPosition.y;\n#endif";
  c.fog_pars_fragment = "#ifdef USE_FOG\nuniform vec3 fogColor;\nvarying float vFogDepth;\nvarying float vFogY;\nuniform float fogNear;\nuniform float fogFar;\n#endif";
  c.fog_fragment =
    "#ifdef USE_FOG\nfloat fogFactor = smoothstep(fogNear, fogFar, vFogDepth);\nfloat mist = exp(-max(vFogY, 0.0) / 14.0) * smoothstep(20.0, 420.0, vFogDepth) * 0.18;\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(fogFactor + mist, 0.0, 1.0));\n#endif";
}

// HDR sky used for image-based lighting and reflections on materials (generated, no file needed).
function hdrSky() {
  const w = 64, h = 32;
  const data = new Uint16Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const up = y / (h - 1); // 0 = below, 1 = overhead
      const sun = Math.exp(-((x - 14) ** 2 + (y - 25) ** 2) / 4) * 12;
      const sky = up > 0.5 ? [1.0 - (up - 0.5), 1.15 - (up - 0.5) * 0.7, 1.3] : [0.28, 0.26, 0.22];
      const i = (y * w + x) * 4;
      [sky[0] + sun, sky[1] + sun * 0.9, sky[2] + sun * 0.7, 1].forEach((v, k) => (data[i + k] = THREE.DataUtils.toHalfFloat(v)));
    }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function points(count: number, size: number, color: string, opacity: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3).fill(-999), 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size, color, transparent: true, opacity, depthWrite: false }));
  p.frustumCulled = false;
  return p;
}

export let raining = false;

export function setupGraphics(renderer: THREE.WebGLRenderer, scene: THREE.Scene, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight) {
  if (GFX.heightFog) patchFog();
  if (GFX.grading) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.85;
  }
  if (GFX.environment) {
    scene.environment = hdrSky();
    scene.environmentIntensity = 0.45;
    hemi.intensity = 0.8;
  }
  if (GFX.shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.05;
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 400 });
    sun.shadow.camera.updateProjectionMatrix();
    scene.add(sun.target);
  }
  let water: Reflector | null = null;
  if (GFX.reflection) {
    water = new Reflector(new THREE.PlaneGeometry(1600, 1600), { textureWidth: 384, textureHeight: 384, color: 0x4a7f9c, multisample: 0, clipBias: 0.003 });
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.9;
    water.visible = false;
    scene.add(water);
  }
  const rain = points(1200, 0.12, "#bcd4ee", 0.6);
  const dust = points(120, 0.9, "#b9a88a", 0.35);
  if (GFX.particles) scene.add(rain, dust);

  let time = 0, scan = 0, next = 0;
  return function update(dt: number, player: THREE.Vector3, speed: number) {
    time += dt;
    scan -= dt;
    if (GFX.shadows) {
      sun.position.set(player.x + 60, player.y + 100, player.z + 40);
      sun.target.position.copy(player);
    }
    if (scan <= 0) {
      scan = 0.5;
      // newly streamed chunks and spawned vehicles also need the shadow flags
      if (GFX.shadows)
        scene.traverse((o: any) => {
          if (o.isMesh && o !== water) {
            o.receiveShadow = true;
            o.castShadow = o.geometry.type === "BoxGeometry" || o.isSkinnedMesh;
          }
        });
      if (water) {
        let near = false;
        for (let a = 0; a < 6.28 && !near; a += 0.8)
          for (const r of [40, 120, 300]) near = near || isWater(player.x + Math.cos(a) * r, player.z + Math.sin(a) * r);
        water.visible = near; // the reflection draws the scene twice, so only near water
      }
    }
    water?.position.set(player.x, -0.9, player.z);
    if (!GFX.particles) return;
    // showers: 60 seconds of rain in every 4 minutes
    rain.visible = time % 240 > 180;
    raining = rain.visible;
    if (rain.visible) {
      const p = rain.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) - 22 * dt;
        if (y < player.y - 1) {
          p.setX(i, player.x + (Math.random() - 0.5) * 50);
          p.setZ(i, player.z + (Math.random() - 0.5) * 50);
          y = player.y + Math.random() * 18;
        }
        p.setY(i, y);
      }
      p.needsUpdate = true;
    }
    const d = dust.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < d.count; i++) d.setY(i, d.getY(i) + 0.6 * dt);
    if (Math.abs(speed) > 8) {
      next = (next + 1) % d.count;
      d.setXYZ(next, player.x + Math.random() - 0.5, player.y + 0.2, player.z + Math.random() - 0.5);
    } else {
      next = (next + 1) % d.count;
      d.setY(next, -999);
    }
    d.needsUpdate = true;
  };
}
