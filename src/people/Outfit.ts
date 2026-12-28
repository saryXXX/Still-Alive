import * as THREE from 'three';
import { ITEMS, type ItemKind } from '../balance/items';
import type { Belongings } from '../inventory/Belongings';
import type { Vec3 } from '../physics/Physics';
import { JOINTS } from './bodies';

/** Parts of the body that clothes cover, in the order in which the material knows them. */
export const COVERED = ['torso', 'arms', 'hands', 'legs', 'feet'] as const;
type Covered = (typeof COVERED)[number];
/** Which part each joint moves. The hips belong to the legs: where the jacket ends is decided by height. */
export const PART_OF: readonly number[] = JOINTS.map((name) => (/Arm|Forearm/.test(name) ? 1 : /Hand|Finger/.test(name) ? 2 : /Thigh|Calf/.test(name) ? 3 : /Foot|Toe/.test(name) ? 4 : 0));
/** Metres above the ground at which jackets end, on somebody who stands with open arms. */
export const HEM = 0.862;

/** Clothes that follow the body: which parts they cover, their colour, and how thick they are in metres. */
const COVERS: Partial<Record<ItemKind, { parts: readonly Covered[]; colour: string; thick: number }>> = {
  workTrousers: { parts: ['legs'], colour: '#565a4f', thick: 0.005 },
  boots: { parts: ['feet'], colour: '#5f422d', thick: 0.007 },
  raincoat: { parts: ['torso', 'arms'], colour: '#d2a127', thick: 0.012 },
  winterJacket: { parts: ['torso', 'arms'], colour: '#3a4d68', thick: 0.018 },
  utilityVest: { parts: ['torso'], colour: '#8a7f5a', thick: 0.01 },
  guardVest: { parts: ['torso'], colour: '#2b3136', thick: 0.02 },
  gloves: { parts: ['hands'], colour: '#7c7263', thick: 0.003 },
  hoodie: { parts: ['torso', 'arms'], colour: '#6b6f78', thick: 0.01 },
  leatherJacket: { parts: ['torso', 'arms'], colour: '#3a2a22', thick: 0.012 },
  parka: { parts: ['torso', 'arms'], colour: '#4c5640', thick: 0.024 },
  downVest: { parts: ['torso'], colour: '#8c3f34', thick: 0.018 },
  jeans: { parts: ['legs'], colour: '#3f5676', thick: 0.004 },
  linedTrousers: { parts: ['legs'], colour: '#5b4e40', thick: 0.007 },
  snowTrousers: { parts: ['legs'], colour: '#26282b', thick: 0.013 },
  trainers: { parts: ['feet'], colour: '#c9c6bd', thick: 0.004 },
  hikingBoots: { parts: ['feet'], colour: '#4a3a2a', thick: 0.01 },
  leatherGloves: { parts: ['hands'], colour: '#2e2520', thick: 0.003 },
};
/** From the inside out: a vest lies over a jacket. */
const LAYERS = ['legs', 'feet', 'body', 'vest', 'hands'] as const;

/** Things that sit on the body as they are: the joint they follow, their place on somebody who stands with open arms, their turn and size. */
export interface Attachment { joint: string; at: Vec3; turn: Vec3; size: number | Vec3; }
export const ATTACHED: Partial<Record<ItemKind, Attachment>> = {
  woolHat: { joint: 'Head', at: [0, 1.7, -0.02], turn: [0.1, 0, 0], size: [0.93, 0.8, 1.2] },
  cap: { joint: 'Head', at: [0, 1.7, -0.02], turn: [0.08, Math.PI, 0], size: [0.93, 0.95, 1.12] },
  bikeHelmet: { joint: 'Head', at: [0, 1.675, -0.015], turn: [0.06, Math.PI, 0], size: [0.96, 0.95, 1] },
  goggles: { joint: 'Head', at: [0, 1.645, -0.088], turn: [0, Math.PI, 0], size: [0.96, 0.72, 0.9] },
  respirator: { joint: 'Head', at: [0, 1.545, -0.088], turn: [0, Math.PI, 0], size: 0.86 },
  backpack: { joint: 'Spine2', at: [0, 1.03, 0.2], turn: [0, 0, 0], size: 1 },
  hikingPack: { joint: 'Spine2', at: [0, 0.96, 0.225], turn: [0, 0, 0], size: 1 },
  gymBag: { joint: 'Spine2', at: [0, 1.06, 0.19], turn: [0, 0, 0], size: 1 },
  cityPack: { joint: 'Spine2', at: [0, 1.0, 0.205], turn: [0, 0, 0], size: 1 },
  armyPack: { joint: 'Spine2', at: [0, 0.93, 0.235], turn: [0, 0, 0], size: 1 },
  satchel: { joint: 'Spine', at: [0.2, 0.86, 0.02], turn: [0, Math.PI / 2, 0], size: 0.86 },
  pouch: { joint: 'Spine', at: [-0.03, 0.96, -0.15], turn: [0, Math.PI, 0], size: 0.8 },
};

/** Colour and thickness of what covers each part, for the material of the player's own body. */
export class Outfit {
  /** Red, green, blue, and metres of cloth. No cloth means that nothing is worn there. */
  readonly worn = { value: COVERED.map(() => new THREE.Vector4()) };
  /** What the sleeves and the hands in front of the eyes look like, or null for their own. */
  sleeves: THREE.Color | null = null;
  gloves: THREE.Color | null = null;
  private known = '';

  /** Returns true when something has changed. */
  refresh(belongings: Belongings): boolean {
    const kinds = LAYERS.map((slot) => belongings.wears(slot)?.kind), key = kinds.join();
    if (key === this.known) return false;
    this.known = key;
    this.sleeves = this.gloves = null;
    for (const one of this.worn.value) one.set(0, 0, 0, 0);
    for (const kind of kinds) {
      const cover = kind && COVERS[kind];
      if (!cover) continue;
      const colour = new THREE.Color(cover.colour);
      for (const part of cover.parts) {
        const one = this.worn.value[COVERED.indexOf(part)]!;
        one.set(colour.r, colour.g, colour.b, one.w + cover.thick);
      }
      if (ITEMS[kind].worn === 'body') this.sleeves = colour;
      if (ITEMS[kind].worn === 'hands') this.gloves = colour;
    }
    return true;
  }
}
