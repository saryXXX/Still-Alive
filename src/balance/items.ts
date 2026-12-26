/** Every item in the game. Sizes are grid cells, weights are kilograms. All numbers are starting values to tune. */
export const QUALITIES = ['trashy', 'common', 'uncommon', 'legendary', 'mythical'] as const;
export type Quality = (typeof QUALITIES)[number];

export interface ItemInfo {
  size: readonly [width: number, height: number];
  /** Weight of one, full. */
  weight: number;
  quality: Quality;
  /** How many share one place in the grid. */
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
  /** Needs something that opens tins. */
  tin?: boolean;
  opensTins?: boolean;
}

const item = <const T extends ItemInfo>(info: T): ItemInfo => info;

export const ITEMS = {
  beans: item({ size: [1, 1], weight: 0.48, quality: 'common', stack: 2, food: { kcal: 380, ml: 120 }, tin: true }),
  tomatoes: item({ size: [1, 1], weight: 0.46, quality: 'common', stack: 2, food: { kcal: 90, ml: 300 }, tin: true }),
  sardines: item({ size: [1, 1], weight: 0.14, quality: 'common', stack: 4, food: { kcal: 230 } }),
  bread: item({ size: [2, 1], weight: 0.5, quality: 'common', portions: 6, food: { kcal: 200 }, keeps: 110 }),
  crackers: item({ size: [1, 2], weight: 0.28, quality: 'common', portions: 4, food: { kcal: 290 }, keeps: 4300 }),
  cereal: item({ size: [2, 2], weight: 0.42, quality: 'common', portions: 5, food: { kcal: 300 }, keeps: 4300 }),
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
  jerky: item({ size: [1, 1], weight: 0.1, quality: 'uncommon', portions: 4, food: { kcal: 80 } }),
  apricots: item({ size: [1, 1], weight: 0.2, quality: 'common', portions: 5, food: { kcal: 95 } }),
  peas: item({ size: [1, 2], weight: 0.45, quality: 'common', portions: 2, food: { kcal: 180, ml: 140 }, keeps: 30 }),
  chocolate: item({ size: [1, 1], weight: 0.1, quality: 'uncommon', portions: 4, food: { kcal: 135 }, keeps: 8600 }),
  water: item({ size: [1, 2], weight: 1.04, quality: 'common', portions: 4, drink: { ml: 250 }, empty: 0.04 }),
  canister: item({ size: [2, 3], weight: 5.2, quality: 'common', portions: 20, drink: { ml: 250 }, empty: 0.2 }),
  opener: item({ size: [1, 1], weight: 0.12, quality: 'common', opensTins: true }),
  knife: item({ size: [1, 2], weight: 0.16, quality: 'common', opensTins: true }),
  pan: item({ size: [2, 3], weight: 0.95, quality: 'uncommon' }),
  painkillers: item({ size: [1, 1], weight: 0.03, quality: 'common' }),
  bandage: item({ size: [1, 1], weight: 0.04, quality: 'common', stack: 3 }),
  soap: item({ size: [1, 1], weight: 0.1, quality: 'common', stack: 2 }),
  bleach: item({ size: [1, 2], weight: 1.1, quality: 'common' }),
  cleaner: item({ size: [1, 2], weight: 0.8, quality: 'common' }),
  toiletRoll: item({ size: [1, 1], weight: 0.12, quality: 'common', stack: 2 }),
  towel: item({ size: [2, 2], weight: 0.35, quality: 'common' }),
  batteries: item({ size: [1, 1], weight: 0.1, quality: 'common', stack: 4 }),
  candle: item({ size: [1, 1], weight: 0.12, quality: 'common', stack: 3 }),
  matches: item({ size: [1, 1], weight: 0.02, quality: 'common', stack: 3 }),
};

export type ItemKind = keyof typeof ITEMS;
export const ITEM_KINDS = Object.keys(ITEMS) as ItemKind[];

export const CARRY = {
  pockets: [4, 2],
  pack: [6, 7],
  /** Up to here, weight changes nothing. */
  comfortable: 14,
  /** Nothing more can be picked up. */
  most: 28,
  /** Walking speed when carrying the most. */
  slowest: 0.6,
} as const;

/** How fast food ages, compared with room temperature. */
export const AGEING = { room: 1, fridge: 0.2, freezer: 0 } as const;
export type Climate = keyof typeof AGEING;
/** Hours a closed fridge or freezer stays cold without power. */
export const STAYS_COLD: Record<Climate, number> = { room: 0, fridge: 5, freezer: 36 };
/** Share of its life after which food is called stale. */
export const STALE_FROM = 0.6;
