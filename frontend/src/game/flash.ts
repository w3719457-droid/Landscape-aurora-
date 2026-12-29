import * as THREE from "three";
import { Asset } from "expo-asset";

// Muzzle-flash sprites (CC0 pack). One is picked at random each time the game starts.
const FLASH = [
  require("../../assets/fx/muzzle_1.png"),
  require("../../assets/fx/muzzle_5.png"),
  require("../../assets/fx/muzzle_9.png"),
  require("../../assets/fx/muzzle_13.png"),
];

export function loadFlash(mat: THREE.MeshBasicMaterial) {
  try {
    const a = Asset.fromModule(FLASH[Math.floor(Math.random() * FLASH.length)]);
    a.downloadAsync()
      .then(() => {
        const img: any = new (globalThis as any).Image();
        img.onload = () => {
          mat.map = new THREE.Texture(img);
          mat.map.colorSpace = THREE.SRGBColorSpace;
          mat.map.needsUpdate = true;
          mat.needsUpdate = true;
        };
        img.src = a.localUri ?? a.uri;
      })
      .catch(() => {});
  } catch {
    // keep the plain white plane if textures cannot be decoded (expo-gl on some phones)
  }
}
