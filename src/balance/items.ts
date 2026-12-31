import type { DishId } from './cooking';

/** Every item in the game. Sizes are grid cells, weights are kilograms. All numbers are starting values to tune. */
export const QUALITIES = ['trashy', 'common', 'uncommon', 'legendary', 'mythical'] as const;
export type Quality = (typeof QUALITIES)[number];

export interface ItemInfo {
  size: readonly [width: number, height: number];
  /** Weight of one, full. */
  weight: number;
  quality: Quality;
  /** How many share one place in the grid. Of packets with portions only one is open, the others are full. */
  stack?: number;
  /** What one portion gives. */
  food?: { kcal: number; ml?: number };
  drink?: { ml: number; kcal?: number };
  /** Mouthfuls, slices or glasses in one item. */
  portions?: number;
  /** Bottles and canisters stay when empty, and weigh this much. */
  empty?: number;
  /** Hours it stays good at room temperature. */
  keeps?: number;
  /** Nobody gets it down before it is cooked. `food` is what it gives in a meal. */
  raw?: true;
  /** Meals are cooked in it, and stay in it until they are eaten. */
  cooks?: true;
  /** The same for what is fried. */
  fries?: true;
  /** Portions of a cooked meal that it keeps, on the shelf, in the fridge or in a bag. */
  boxes?: number;
  /** A recipe card, and what it is about. */
  teaches?: DishId;
  /** Needs something that opens tins. */
  tin?: boolean;
  opensTins?: boolean;
  /** Where on the body it is worn. */
  worn?: WearSlot;
  /** Room for other things while it is worn: columns and rows. */
  holds?: readonly [width: number, height: number];
  /** Furniture: it stays where it was built, nobody walks through it, and what is on it can be seen. */
  stands?: true;
  /** Kilograms more that can be carried without effort while it is worn. */
  eases?: number;
  /** Places on the belt while it is worn. */
  belt?: number;
  /** Degrees the body feels warmer. */
  warm?: number;
  /** Share of the rain that does not get through. */
  dry?: number;
  /** Share of the bad air that does not reach mouth and nose, or the eyes. Never all of it. */
  filters?: number;
  /** Share of the effort of climbing that it saves. */
  grip?: number;
  /** Fits on the belt and in the hand. */
  tool?: true;
  /** Strangers do not like to see it in a hand. */
  weapon?: true;
  /** Forces open what is only stuck or locked. */
  pries?: true;
  /** Goes through wire. */
  cuts?: true;
  /** Gives light in the hand. `portions` are the minutes that its batteries last. */
  shines?: true;
  /** Burns with an open flame once a match has lit it. `portions` are the minutes until nothing is left. */
  burns?: true;
  /** Meals can be cooked on it where it stands: a stove with gas, or a fire of boards. `portions` are the minutes that it burns. */
  heats?: 'camp' | 'fire';
  /** Wears out. `portions` are the blows it takes until it has to be repaired. It never disappears. */
  wears?: true;
}

/** Places on the body, from head to foot. */
export const WEAR_SLOTS = ['head', 'eyes', 'face', 'body', 'vest', 'hands', 'legs', 'feet', 'back', 'shoulder', 'waist', 'belt'] as const;
export type WearSlot = (typeof WEAR_SLOTS)[number];

const item = <const T extends ItemInfo>(info: T): ItemInfo => info;

export const ITEMS = {
  beans: item({ size: [1, 1], weight: 0.48, quality: 'common', stack: 10, food: { kcal: 380, ml: 120 }, tin: true }),
  tomatoes: item({ size: [1, 1], weight: 0.46, quality: 'common', stack: 10, food: { kcal: 90, ml: 300 }, tin: true }),
  sardines: item({ size: [1, 1], weight: 0.14, quality: 'common', stack: 10, food: { kcal: 230 } }),
  bread: item({ size: [2, 1], weight: 0.5, quality: 'common', portions: 6, food: { kcal: 200 }, keeps: 110 }),
  crackers: item({ size: [1, 2], weight: 0.28, quality: 'common', stack: 10, portions: 4, food: { kcal: 290 }, keeps: 4300 }),
  cereal: item({ size: [2, 2], weight: 0.42, quality: 'common', stack: 10, portions: 5, food: { kcal: 300 }, keeps: 4300 }),
  jam: item({ size: [1, 1], weight: 0.6, quality: 'common', portions: 6, food: { kcal: 110 }, keeps: 700 }),
  milk: item({ size: [1, 2], weight: 1.05, quality: 'common', portions: 4, drink: { ml: 250, kcal: 160 }, keeps: 40 }),
  cheese: item({ size: [1, 1], weight: 0.22, quality: 'common', portions: 3, food: { kcal: 270 }, keeps: 90 }),
  pear: item({ size: [1, 1], weight: 0.17, quality: 'common', food: { kcal: 95, ml: 130 }, keeps: 110 }),
  apple: item({ size: [1, 1], weight: 0.17, quality: 'common', food: { kcal: 90, ml: 130 }, keeps: 260 }),
  orange: item({ size: [1, 1], weight: 0.18, quality: 'common', food: { kcal: 80, ml: 150 }, keeps: 220 }),
  carrot: item({ size: [2, 1], weight: 0.12, quality: 'common', food: { kcal: 45, ml: 100 }, keeps: 170 }),
  tomato: item({ size: [1, 1], weight: 0.13, quality: 'common', food: { kcal: 25, ml: 120 }, keeps: 100 }),
  pepper: item({ size: [1, 1], weight: 0.18, quality: 'common', food: { kcal: 50, ml: 160 }, keeps: 130 }),
  // Dried food and tins have no `keeps`: they never go bad.
  jerky: item({ size: [1, 1], weight: 0.1, quality: 'uncommon', stack: 10, portions: 4, food: { kcal: 80 } }),
  apricots: item({ size: [1, 1], weight: 0.2, quality: 'common', stack: 10, portions: 5, food: { kcal: 95 } }),
  peas: item({ size: [1, 2], weight: 0.45, quality: 'common', portions: 2, food: { kcal: 180, ml: 140 }, keeps: 30 }),
  chocolate: item({ size: [1, 1], weight: 0.1, quality: 'uncommon', stack: 10, portions: 4, food: { kcal: 135 }, keeps: 8600 }),
  water: item({ size: [1, 2], weight: 1.04, quality: 'common', portions: 4, drink: { ml: 250 }, empty: 0.04 }),
  jug: item({ size: [1, 2], weight: 1.7, quality: 'common', portions: 6, drink: { ml: 250 }, empty: 0.2 }),
  canister: item({ size: [2, 3], weight: 5.2, quality: 'common', portions: 20, drink: { ml: 250 }, empty: 0.2 }),
  opener: item({ size: [1, 1], weight: 0.12, quality: 'common', opensTins: true, tool: true }),
  knife: item({ size: [1, 2], weight: 0.16, empty: 0.16, portions: 40, wears: true, quality: 'common', opensTins: true, tool: true, weapon: true }),
  pan: item({ size: [2, 3], weight: 0.95, empty: 0.95, portions: 60, wears: true, quality: 'uncommon', tool: true, weapon: true, fries: true }),
  painkillers: item({ size: [1, 1], weight: 0.03, quality: 'common', stack: 10 }),
  bandage: item({ size: [1, 1], weight: 0.04, quality: 'common', stack: 10 }),
  soap: item({ size: [1, 1], weight: 0.1, quality: 'common', stack: 10 }),
  bleach: item({ size: [1, 2], weight: 1.1, quality: 'common' }),
  cleaner: item({ size: [1, 2], weight: 0.8, quality: 'common' }),
  toiletRoll: item({ size: [1, 1], weight: 0.12, quality: 'common', stack: 10 }),
  towel: item({ size: [2, 2], weight: 0.35, quality: 'common' }),
  batteries: item({ size: [1, 1], weight: 0.1, quality: 'common', stack: 10 }),
  candle: item({ size: [1, 1], weight: 0.12, quality: 'common', stack: 10, portions: 480, tool: true, burns: true }),
  matches: item({ size: [1, 1], weight: 0.02, quality: 'common', stack: 10, portions: 20 }),
  torch: item({ size: [1, 2], weight: 0.3, empty: 0.29, quality: 'uncommon', portions: 720, tool: true, shines: true }),
  crowbar: item({ size: [1, 3], weight: 1.6, empty: 1.6, portions: 100, wears: true, quality: 'uncommon', tool: true, weapon: true, pries: true }),
  boltCutters: item({ size: [1, 3], weight: 2.4, empty: 2.4, portions: 60, wears: true, quality: 'uncommon', tool: true, cuts: true }),
  wrench: item({ size: [1, 2], weight: 0.9, empty: 0.9, portions: 120, wears: true, quality: 'common', tool: true, weapon: true }),
  hammer: item({ size: [1, 2], weight: 0.8, empty: 0.8, portions: 120, wears: true, quality: 'common', tool: true, weapon: true }),
  cleaver: item({ size: [1, 2], weight: 0.6, empty: 0.6, portions: 50, wears: true, quality: 'uncommon', tool: true, weapon: true }),
  bat: item({ size: [1, 4], weight: 1, empty: 1, portions: 40, wears: true, quality: 'uncommon', tool: true, weapon: true }),
  huntingKnife: item({ size: [1, 2], weight: 0.25, empty: 0.25, portions: 90, wears: true, quality: 'legendary', opensTins: true, tool: true, weapon: true }),
  axe: item({ size: [1, 4], weight: 2.2, empty: 2.2, portions: 90, wears: true, quality: 'legendary', tool: true, weapon: true }),
  cap: item({ size: [1, 1], weight: 0.08, quality: 'trashy', worn: 'head', warm: 0.5, dry: 0.02 }),
  bikeHelmet: item({ size: [2, 2], weight: 0.3, quality: 'uncommon', worn: 'head', warm: 1, dry: 0.05 }),
  hoodie: item({ size: [2, 2], weight: 0.5, quality: 'trashy', worn: 'body', warm: 2.5 }),
  leatherJacket: item({ size: [3, 2], weight: 1.6, quality: 'uncommon', worn: 'body', warm: 4, dry: 0.45 }),
  parka: item({ size: [3, 3], weight: 1.9, quality: 'legendary', worn: 'body', warm: 9, dry: 0.7 }),
  downVest: item({ size: [2, 2], weight: 0.35, quality: 'common', worn: 'vest', warm: 3 }),
  jeans: item({ size: [2, 2], weight: 0.6, quality: 'trashy', worn: 'legs', warm: 1 }),
  linedTrousers: item({ size: [2, 2], weight: 0.8, quality: 'uncommon', worn: 'legs', warm: 2.5, dry: 0.15 }),
  snowTrousers: item({ size: [2, 3], weight: 0.9, quality: 'legendary', worn: 'legs', warm: 4, dry: 0.25 }),
  trainers: item({ size: [2, 1], weight: 0.6, quality: 'trashy', worn: 'feet', warm: 0.5 }),
  hikingBoots: item({ size: [2, 2], weight: 1.4, quality: 'legendary', worn: 'feet', warm: 3, dry: 0.15 }),
  leatherGloves: item({ size: [1, 1], weight: 0.12, quality: 'uncommon', worn: 'hands', warm: 1.5, grip: 0.25 }),
  woolHat: item({ size: [1, 1], weight: 0.1, quality: 'common', worn: 'head', warm: 1.5 }),
  goggles: item({ size: [2, 1], weight: 0.1, quality: 'uncommon', worn: 'eyes', filters: 0.1 }),
  mask: item({ size: [1, 1], weight: 0.02, quality: 'common', worn: 'face', filters: 0.4 }),
  respirator: item({ size: [2, 2], weight: 0.4, quality: 'legendary', worn: 'face', filters: 0.75 }),
  scarf: item({ size: [2, 1], weight: 0.2, quality: 'common', worn: 'face', warm: 1.5, filters: 0.1 }),
  raincoat: item({ size: [2, 2], weight: 0.5, quality: 'uncommon', worn: 'body', warm: 1, dry: 0.75 }),
  winterJacket: item({ size: [3, 3], weight: 1.4, quality: 'uncommon', worn: 'body', warm: 6, dry: 0.35 }),
  utilityVest: item({ size: [2, 2], weight: 0.5, quality: 'uncommon', worn: 'vest', holds: [4, 2], warm: 0.5 }),
  guardVest: item({ size: [3, 3], weight: 2.6, quality: 'legendary', worn: 'vest', warm: 2, dry: 0.1 }),
  gloves: item({ size: [1, 1], weight: 0.15, quality: 'common', worn: 'hands', warm: 1, grip: 0.4 }),
  workTrousers: item({ size: [2, 2], weight: 0.7, quality: 'common', worn: 'legs', warm: 1.5, dry: 0.1 }),
  boots: item({ size: [2, 2], weight: 1.3, quality: 'uncommon', worn: 'feet', warm: 1.5, dry: 0.1 }),
  backpack: item({ size: [3, 4], weight: 0.9, quality: 'common', worn: 'back', holds: [8, 7], eases: 5 }),
  hikingPack: item({ size: [4, 5], weight: 1.8, quality: 'legendary', worn: 'back', holds: [9, 8], eases: 12 }),
  gymBag: item({ size: [2, 3], weight: 0.25, quality: 'trashy', worn: 'back', holds: [6, 5], eases: 1 }),
  cityPack: item({ size: [3, 4], weight: 1.2, quality: 'uncommon', worn: 'back', holds: [8, 8], eases: 8 }),
  armyPack: item({ size: [4, 5], weight: 2.4, quality: 'mythical', worn: 'back', holds: [10, 9], eases: 18 }),
  satchel: item({ size: [3, 2], weight: 0.5, quality: 'uncommon', worn: 'shoulder', holds: [5, 3] }),
  pouch: item({ size: [2, 1], weight: 0.2, quality: 'common', worn: 'waist', holds: [4, 1] }),
  toolBelt: item({ size: [3, 1], weight: 0.6, quality: 'uncommon', worn: 'belt', belt: 6 }),
  // What things are made and repaired with.
  planks: item({ size: [1, 3], weight: 1.1, quality: 'common', stack: 5 }),
  nails: item({ size: [1, 1], weight: 0.25, empty: 0.02, quality: 'common', stack: 5, portions: 40 }),
  cloth: item({ size: [1, 1], weight: 0.08, quality: 'trashy', stack: 20 }),
  tape: item({ size: [1, 1], weight: 0.15, empty: 0.02, quality: 'common', stack: 5, portions: 10 }),
  thread: item({ size: [1, 1], weight: 0.04, empty: 0.03, quality: 'common', stack: 5, portions: 12 }),
  saw: item({ size: [1, 3], weight: 0.5, quality: 'uncommon' }),
  crate: item({ size: [4, 3], weight: 3.6, quality: 'common', holds: [7, 5] }),
  workbench: item({ size: [5, 3], weight: 6.6, quality: 'common', holds: [7, 3], stands: true }),
  benchKit: item({ size: [5, 3], weight: 6.6, quality: 'uncommon' }),
  // For the stove.
  pot: item({ size: [3, 2], weight: 1.1, quality: 'common', cooks: true }),
  campStove: item({ size: [2, 2], weight: 0.75, empty: 0.4, quality: 'uncommon', portions: 90, heats: 'camp' }),
  gas: item({ size: [1, 1], weight: 0.35, quality: 'uncommon', stack: 5 }),
  // Built outside, and never carried.
  campfire: item({ size: [3, 3], weight: 2.2, quality: 'trashy', portions: 120, heats: 'fire', stands: true }),
  oats: item({ size: [1, 2], weight: 0.5, quality: 'common', stack: 10, portions: 5, food: { kcal: 370 }, raw: true }),
  potato: item({ size: [1, 1], weight: 0.15, quality: 'common', food: { kcal: 115, ml: 100 }, raw: true, keeps: 900 }),
  onion: item({ size: [1, 1], weight: 0.12, quality: 'common', food: { kcal: 45, ml: 100 }, raw: true, keeps: 1100 }),
  stock: item({ size: [1, 1], weight: 0.012, quality: 'common', stack: 10, food: { kcal: 15 }, raw: true }),
  rice: item({ size: [1, 2], weight: 0.5, quality: 'common', stack: 10, portions: 5, food: { kcal: 350 }, raw: true }),
  pasta: item({ size: [1, 2], weight: 0.5, quality: 'common', stack: 10, portions: 5, food: { kcal: 350 }, raw: true }),
  lentils: item({ size: [1, 2], weight: 0.5, quality: 'common', stack: 10, portions: 5, food: { kcal: 340 }, raw: true }),
  foodBox: item({ size: [2, 1], weight: 0.12, quality: 'common', boxes: 2 }),
  cardTomatoSoup: item({ size: [1, 1], weight: 0.005, quality: 'uncommon', teaches: 'tomatoSoup' }),
  cardBeanStew: item({ size: [1, 1], weight: 0.005, quality: 'uncommon', teaches: 'beanStew' }),
  cardRiceBeans: item({ size: [1, 1], weight: 0.005, quality: 'uncommon', teaches: 'riceBeans' }),
  cardLentilStew: item({ size: [1, 1], weight: 0.005, quality: 'uncommon', teaches: 'lentilStew' }),
  cardPasta: item({ size: [1, 1], weight: 0.005, quality: 'uncommon', teaches: 'pasta' }),
  cardFried: item({ size: [1, 1], weight: 0.005, quality: 'uncommon', teaches: 'fried' }),
  nailBat: item({ size: [1, 4], weight: 1.05, empty: 1.05, portions: 50, wears: true, quality: 'legendary', tool: true, weapon: true }),
};

export type ItemKind = keyof typeof ITEMS;
export const ITEM_KINDS = Object.keys(ITEMS) as ItemKind[];
/** A pot or a pan: it stands on the heat. */
export const isVessel = (kind: ItemKind): boolean => !!(ITEMS[kind].cooks || ITEMS[kind].fries);
/** A cooked meal can be in it. */
export const holdsMeal = (kind: ItemKind): boolean => isVessel(kind) || !!ITEMS[kind].boxes;
export const CARDS = ITEM_KINDS.filter((kind) => ITEMS[kind].teaches);

export const CARRY = {
  pockets: [4, 2],
  /** Tools that fit in the belt of the trousers. A tool belt has room for more. */
  belt: 3,
  /** Up to here, weight changes nothing. */
  comfortable: 14,
  /** Nothing more can be picked up. */
  most: 28,
  /** Walking speed when carrying the most. */
  slowest: 0.6,
  /** How much more breath running takes: as soon as it is too much, and with the most. */
  breath: [1.5, 3],
} as const;

/** What puts out an open flame: wind, rain or snow of this strength under the sky, or this many seconds of running with it. */
export const FLAME = { wind: 0.3, rain: 0.08, snow: 0.15, running: 0.7 } as const;

/** The same for a fire of boards, which takes more. */
export const DOUSE = { wind: 0.6, rain: 0.2, snow: 0.35 } as const;

/** How fast food ages, compared with room temperature. */
export const AGEING = { room: 1, fridge: 0.2, freezer: 0 } as const;
export type Climate = keyof typeof AGEING;
/** Hours a closed fridge or freezer stays cold without power. */
export const STAYS_COLD: Record<Climate, number> = { room: 0, fridge: 5, freezer: 36 };
/** Share of its life after which food is called stale. */
export const STALE_FROM = 0.6;
