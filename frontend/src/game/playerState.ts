import type { WeaponId } from "./weapons";

export type PlayerStateSave = {
  stamina?: number;
  armor?: number;
  carriedWeapons?: WeaponId[];
  trunkWeapons?: WeaponId[];
};

/** Gameplay vitals and finite weapon storage; health remains owned by the Game combat system. */
export class PlayerState {
  stamina: number;
  armor: number;
  readonly capacity = 6;
  carriedWeapons: WeaponId[];
  trunkWeapons: WeaponId[];

  constructor(saved: PlayerStateSave = {}, initialWeapons: WeaponId[] = ["fist", "knife", "pistol"]) {
    this.stamina = clamp(saved.stamina ?? 100, 0, 100);
    this.armor = clamp(saved.armor ?? 0, 0, 100);
    this.carriedWeapons = unique(saved.carriedWeapons ?? initialWeapons).slice(0, this.capacity);
    this.trunkWeapons = unique(saved.trunkWeapons ?? []);
  }

  /** Drain while sprinting and recover quickly after the player eases off. */
  updateStamina(dt: number, sprinting: boolean, moving: boolean) {
    if (sprinting && moving && this.stamina > 0) this.stamina = Math.max(0, this.stamina - 23 * dt);
    else this.stamina = Math.min(100, this.stamina + (moving ? 10 : 16) * dt);
    return sprinting && this.stamina > 0 ? 1 : sprinting ? 0.67 : 1;
  }

  absorbDamage(amount: number) {
    const absorbed = Math.min(this.armor, amount * 0.72);
    this.armor -= absorbed;
    return amount - absorbed;
  }

  addArmor(amount: number) {
    this.armor = Math.min(100, this.armor + Math.max(0, amount));
  }

  canCarry(id: WeaponId) {
    return this.carriedWeapons.includes(id) || this.carriedWeapons.length < this.capacity;
  }

  addWeapon(id: WeaponId) {
    if (this.carriedWeapons.includes(id)) return true;
    if (!this.canCarry(id)) return false;
    this.carriedWeapons.push(id);
    return true;
  }

  storeWeapon(id: WeaponId) {
    if (id === "fist") return false;
    const i = this.carriedWeapons.indexOf(id);
    if (i < 0) return false;
    this.carriedWeapons.splice(i, 1);
    if (!this.trunkWeapons.includes(id)) this.trunkWeapons.push(id);
    return true;
  }

  retrieveWeapon(id?: WeaponId) {
    if (!this.trunkWeapons.length || this.carriedWeapons.length >= this.capacity) return null;
    const i = id ? this.trunkWeapons.indexOf(id) : 0;
    if (i < 0) return null;
    const [weapon] = this.trunkWeapons.splice(i, 1);
    this.carriedWeapons.push(weapon);
    return weapon;
  }

  save(): PlayerStateSave {
    return {
      stamina: this.stamina,
      armor: this.armor,
      carriedWeapons: [...this.carriedWeapons],
      trunkWeapons: [...this.trunkWeapons],
    };
  }
}

function unique<T>(items: T[]) {
  return [...new Set(items)];
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}
