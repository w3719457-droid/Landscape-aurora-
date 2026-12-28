import { storage } from "@/src/utils/storage";

import type { SaveData } from "./engine";

const KEY = "aurora_save_v1";

export async function loadSave(): Promise<SaveData | null> {
  const raw = await storage.getItem<string | null>(KEY, null);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SaveData;
  } catch {
    return null;
  }
}

export async function writeSave(d: SaveData) {
  await storage.setItem(KEY, JSON.stringify(d));
}

export async function clearSave() {
  await storage.removeItem(KEY);
}
