export type WeaponId =
  | "fist"
  | "knife"
  | "bat"
  | "pistol"
  | "smg"
  | "rifle"
  | "mg"
  | "sniper"
  | "shotgun"
  | "launcher"
  | "rpg"
  | "grenade";

export type Weapon = {
  id: WeaponId;
  name: string;
  icon: string;
  clip: number;
  damage: number;
  rate: number;
  range: number;
  melee?: boolean;
  pellets?: number;
  explosive?: boolean;
  thrown?: boolean;
  speed?: number;
};

export const WEAPONS: Weapon[] = [
  { id: "fist", name: "Unarmed", icon: "hand-back-right", clip: 0, damage: 35, rate: 0.4, range: 2.3, melee: true },
  { id: "knife", name: "Knife", icon: "knife", clip: 0, damage: 55, rate: 0.35, range: 2.3, melee: true },
  { id: "bat", name: "Baseball Bat", icon: "baseball-bat", clip: 0, damage: 48, rate: 0.5, range: 2.8, melee: true },
  { id: "pistol", name: "Pistol", icon: "pistol", clip: 12, damage: 26, rate: 0.28, range: 70 },
  { id: "smg", name: "Scorpion SMG", icon: "magazine-pistol", clip: 20, damage: 14, rate: 0.08, range: 60 },
  { id: "rifle", name: "Assault Rifle", icon: "magazine-rifle", clip: 30, damage: 22, rate: 0.11, range: 110 },
  { id: "mg", name: "Machine Gun", icon: "ammunition", clip: 100, damage: 20, rate: 0.07, range: 100 },
  { id: "sniper", name: "Sniper Rifle", icon: "crosshairs-gps", clip: 10, damage: 140, rate: 1.1, range: 260 },
  { id: "shotgun", name: "Shotgun", icon: "target", clip: 8, damage: 16, rate: 0.85, range: 30, pellets: 6 },
  { id: "launcher", name: "Grenade Launcher", icon: "rocket", clip: 6, damage: 160, rate: 1.2, range: 80, explosive: true, speed: 38 },
  { id: "rpg", name: "RPG", icon: "rocket-launch", clip: 1, damage: 240, rate: 1.6, range: 150, explosive: true, speed: 60 },
  { id: "grenade", name: "Grenade", icon: "bomb", clip: 1, damage: 160, rate: 1.0, range: 25, explosive: true, thrown: true },
];

export const isGun = (w: Weapon) => !w.melee && w.id !== "grenade";

export type Ammo = Record<WeaponId, { clip: number; reserve: number }>;

export function defaultAmmo(): Ammo {
  return {
    fist: { clip: 0, reserve: 0 },
    knife: { clip: 0, reserve: 0 },
    bat: { clip: 0, reserve: 0 },
    pistol: { clip: 12, reserve: 120 },
    smg: { clip: 20, reserve: 100 },
    rifle: { clip: 30, reserve: 120 },
    mg: { clip: 100, reserve: 200 },
    sniper: { clip: 10, reserve: 20 },
    shotgun: { clip: 8, reserve: 24 },
    launcher: { clip: 6, reserve: 6 },
    rpg: { clip: 1, reserve: 4 },
    grenade: { clip: 1, reserve: 9 },
  };
}

export const START_OWNED: WeaponId[] = ["fist", "knife", "pistol"];
