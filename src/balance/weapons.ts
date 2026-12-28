import type { ItemKind } from './items';

/** Blades cut and stab, light things hit fast, heavy ones slowly and hard. */
export type WeaponClass = 'blade' | 'blunt' | 'heavy';
export type Target = 'glass' | 'wood' | 'steel';

export interface Weapon {
  class: WeaponClass;
  /** What one blow does, before the material it meets changes it. */
  damage: number;
  /** Share of the whole breath that a blow costs. */
  tires: number;
}

export const WEAPONS: Partial<Record<ItemKind, Weapon>> = {
  knife: { class: 'blade', damage: 16, tires: 0.03 },
  torch: { class: 'blunt', damage: 9, tires: 0.04 },
  pan: { class: 'blunt', damage: 14, tires: 0.06 },
  crowbar: { class: 'heavy', damage: 28, tires: 0.1 },
  wrench: { class: 'blunt', damage: 17, tires: 0.05 },
  hammer: { class: 'blunt', damage: 21, tires: 0.055 },
  cleaver: { class: 'blade', damage: 22, tires: 0.04 },
  bat: { class: 'heavy', damage: 23, tires: 0.08 },
  huntingKnife: { class: 'blade', damage: 27, tires: 0.03 },
  axe: { class: 'heavy', damage: 42, tires: 0.13 },
  nailBat: { class: 'heavy', damage: 33, tires: 0.09 },
};

/** How much of the blow each class brings into a material. */
export const BITE: Record<WeaponClass, Record<Target, number>> = {
  blade: { glass: 0.15, wood: 0.15, steel: 0 },
  blunt: { glass: 1, wood: 0.25, steel: 0.05 },
  heavy: { glass: 1.3, wood: 0.75, steel: 0.2 },
};

/** Seconds of a blow, and when it lands. */
export const SWINGS: Record<WeaponClass, { seconds: number; hit: number }> = {
  blade: { seconds: 0.46, hit: 0.17 },
  blunt: { seconds: 0.6, hit: 0.25 },
  heavy: { seconds: 0.86, hit: 0.4 },
};

/** What things take before they give. */
export const STRENGTH = { window: 18, door: 90 } as const;

export const damageOf = (kind: ItemKind, target: Target): number => { const weapon = WEAPONS[kind]; return weapon ? weapon.damage * BITE[weapon.class][target] : 0; };

/** Blows until it gives, or null when nobody would go on that long. */
export const blowsFor = (kind: ItemKind, thing: keyof typeof STRENGTH): number | null => { const blows = Math.ceil(STRENGTH[thing] / (damageOf(kind, thing === 'window' ? 'glass' : 'wood') || 0.001)); return blows > 30 ? null : blows; };

/** Cars in the street: how many of them somebody locked, and in how many of those an alarm still works. */
export const CAR_LOCKS = { locked: 0.75, bootLocked: 0.85, alarm: 0.35, alarmSeconds: 16 } as const;
