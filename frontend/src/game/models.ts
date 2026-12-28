import { Asset } from "expo-asset";
import { fetch as expoFetch } from "expo/fetch";
import { Platform } from "react-native";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { registerRig } from "./character";
import { registerVehicleModel, registerCarPack, VehicleKind } from "./vehicles";

// CC0 human characters by Quaternius ("Ultimate Modular Characters", public domain).
// Stored with a .db extension so Metro bundles them as raw binary assets.
const FILES: Record<string, number> = {
  punk: require("../../assets/models/punk.db"),
  casual_hoodie: require("../../assets/models/casual_hoodie.db"),
  casual_2: require("../../assets/models/casual_2.db"),
  suit: require("../../assets/models/suit.db"),
  worker: require("../../assets/models/worker.db"),
  beach: require("../../assets/models/beach.db"),
  swat: require("../../assets/models/swat.db"),
};

// User-provided vehicle models (textures baked into vertex colours by scripts/bake_glb.py).
// Add more police / civilian vehicle types here later.
const VEHICLE_FILES: { kind: VehicleKind; file: number }[] = [{ kind: "police", file: require("../../assets/models/police_car.db") }];
const CAR_PACKS: number[] = [require("../../assets/models/city_cars.db")];

async function readGlb(mod: number) {
  const asset = Asset.fromModule(mod);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  const res = Platform.OS === "web" ? await fetch(uri) : await expoFetch(uri);
  return res.arrayBuffer();
}

function ensureTextDecoder() {
  const g = globalThis as any;
  if (typeof g.TextDecoder !== "undefined") return;
  g.TextDecoder = class {
    decode(input?: ArrayBuffer | ArrayBufferView) {
      if (!input) return "";
      const u8 = input instanceof ArrayBuffer ? new Uint8Array(input) : new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
      let out = "";
      let i = 0;
      const codes: number[] = [];
      while (i < u8.length) {
        const c = u8[i++];
        if (c < 0x80) codes.push(c);
        else if (c < 0xe0) codes.push(((c & 0x1f) << 6) | (u8[i++] & 0x3f));
        else if (c < 0xf0) codes.push(((c & 0x0f) << 12) | ((u8[i++] & 0x3f) << 6) | (u8[i++] & 0x3f));
        else {
          const cp = (((c & 0x07) << 18) | ((u8[i++] & 0x3f) << 12) | ((u8[i++] & 0x3f) << 6) | (u8[i++] & 0x3f)) - 0x10000;
          codes.push(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
        }
        if (codes.length > 8192) out += String.fromCharCode(...codes.splice(0));
      }
      return out + String.fromCharCode(...codes);
    }
  };
}

let loading: Promise<void> | null = null;

export function loadRigs() {
  if (loading) return loading;
  ensureTextDecoder();
  const loader = new GLTFLoader();
  loading = Promise.all([
    ...Object.entries(FILES).map(async ([name, mod]) => {
      try {
        const gltf = await loader.parseAsync(await readGlb(mod), "");
        registerRig(name, gltf.scene, gltf.animations);
      } catch (e) {
        console.warn("character model failed to load", name, e);
      }
    }),
    ...VEHICLE_FILES.map(async ({ kind, file }) => {
      try {
        const gltf = await loader.parseAsync(await readGlb(file), "");
        registerVehicleModel(kind, gltf.scene);
      } catch (e) {
        console.warn("vehicle model failed to load", kind, e);
      }
    }),
    // Civilian traffic car pack (10 body styles). Add more packs to CAR_PACKS later.
    ...CAR_PACKS.map(async (file) => {
      try {
        const gltf = await loader.parseAsync(await readGlb(file), "");
        registerCarPack(gltf.scene);
      } catch (e) {
        console.warn("car pack failed to load", e);
      }
    }),
  ]).then(() => undefined);
  return loading;
}
