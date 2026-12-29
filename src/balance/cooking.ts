import type { ItemKind } from './items';

/** The stove at home. Its name is kept in saves: what stands on it, and whether it is on. */
export const HOB = 'stove';
/** Cupboards and drawers whose food and tools are within reach at the stove. */
export const PANTRY = ['stove', 'kitchen-drawer-1', 'kitchen-drawer-2', 'kitchen-drawer-3', 'kitchen-cupboard-1', 'kitchen-cupboard-2', 'sink-cupboard', 'wall-cupboard-1', 'wall-cupboard-2', 'fridge-door', 'freezer-door'] as const;

export const VEGETABLES = ['carrot', 'potato', 'onion', 'tomato', 'pepper', 'peas'] as const satisfies readonly ItemKind[];
/** One glass of water, in millilitres. Cooking counts in glasses, as bottles do. */
export const GLASS = 250;

/** What can go into a pot together, with or without a recipe. */
export const POTTABLE = [...VEGETABLES, 'beans', 'tomatoes', 'rice', 'pasta', 'lentils', 'cheese', 'jerky'] as const satisfies readonly ItemKind[];
/** What is cut up on the board. Everything else is poured. */
export const CUTTABLE: readonly ItemKind[] = ['carrot', 'potato', 'onion', 'tomato', 'pepper', 'cheese'];

export type CookTool = 'blade' | 'opener';
export interface Recipe {
  /** Any of these kinds, so many portions of them together. With `most`, up to that many. */
  takes: readonly { any: readonly ItemKind[]; need: number; most?: number }[];
  /** Glasses of water, and for two amounts when that is not twice as much. */
  water: number;
  twice?: number;
  /** The water is poured away in the end. */
  drains?: true;
  /** Milk does as well as water, and feeds. */
  milk?: true;
  /** Without these, what is needed follows from what goes in. */
  tools?: readonly CookTool[];
  /** Fried in a pan instead of a pot. Its water is lost as steam. */
  fries?: true;
  /** Minutes of work with the hands, then minutes on the heat for one and for two amounts. */
  prepare: number;
  heat: readonly [number, number];
  /** Portions in one amount. */
  portions: number;
}

/** The ids are kept in saves. */
export type DishId = 'water' | 'tin' | 'soup' | 'porridge' | 'tomatoSoup' | 'beanStew' | 'riceBeans' | 'lentilStew' | 'pasta' | 'fried' | 'leftovers';
/** What can be cooked. */
export const DISHES = {
  water: { takes: [], water: 4, prepare: 1, heat: [8, 16], portions: 4 },
  tin: { takes: [{ any: ['beans', 'tomatoes'], need: 1 }], water: 0, tools: ['opener'], prepare: 2, heat: [6, 8], portions: 1 },
  soup: { takes: [{ any: VEGETABLES, need: 3 }, { any: ['stock'], need: 1 }], water: 2, tools: ['blade'], prepare: 6, heat: [25, 30], portions: 2 },
  porridge: { takes: [{ any: ['oats'], need: 1 }], water: 2, milk: true, prepare: 2, heat: [10, 12], portions: 2 },
  tomatoSoup: { takes: [{ any: ['tomatoes'], need: 1 }, { any: ['onion'], need: 1 }], water: 1, tools: ['opener', 'blade'], prepare: 4, heat: [15, 19], portions: 2 },
  beanStew: { takes: [{ any: ['beans'], need: 1 }, { any: ['tomatoes'], need: 1 }, { any: ['onion'], need: 1 }], water: 0, tools: ['opener', 'blade'], prepare: 5, heat: [20, 24], portions: 2 },
  riceBeans: { takes: [{ any: ['rice'], need: 2 }, { any: ['beans'], need: 1 }], water: 2, tools: ['opener'], prepare: 3, heat: [20, 25], portions: 3 },
  lentilStew: { takes: [{ any: ['lentils'], need: 2 }, { any: VEGETABLES, need: 2 }], water: 3, tools: ['blade'], prepare: 5, heat: [35, 42], portions: 2 },
  pasta: { takes: [{ any: ['pasta'], need: 2 }, { any: ['tomatoes'], need: 1 }], water: 4, twice: 5, drains: true, tools: ['opener'], prepare: 4, heat: [15, 18], portions: 2 },
  fried: { takes: [{ any: ['potato'], need: 3 }, { any: ['onion'], need: 1 }], water: 0, fries: true, tools: ['blade'], prepare: 6, heat: [20, 26], portions: 2 },
  leftovers: { takes: [{ any: POTTABLE, need: 2, most: 4 }], water: 2, prepare: 6, heat: [25, 30], portions: 2 },
} as const satisfies Record<DishId, Recipe>;
export const DISH_IDS = Object.keys(DISHES) as DishId[];
export const recipeOf = (id: DishId): Recipe => DISHES[id];
export const glassesOf = ({ water, twice }: Recipe, amount: 1 | 2): number => (amount === 2 ? twice ?? water * 2 : water);
/** Known to everybody. A leftover stew needs no recipe: whatever is there goes in. */
export const KNOWN: readonly DishId[] = ['water', 'tin', 'soup', 'porridge', 'leftovers'];
/** Everything else is learned from its card, or by putting the right things together as a leftover stew. Nobody fries by accident in a pot. */
export const LEARNED = DISH_IDS.filter((id) => !KNOWN.includes(id));

/** How fast each kind of heat cooks, compared with the stove at home: a litre of water boils in 8, 6 and 10 minutes. */
export const HEAT = { stove: 1, camp: 8 / 6, fire: 0.8 } as const;
export type HeatKind = keyof typeof HEAT;
/** Squares on a small stove or a fire: one pot. */
export const ONE_POT = [3, 2] as const;
/** A fire: boards to begin with, minutes that one of them burns, how near it may be to the feet and how far, and the free space it needs, in metres. */
export const FIRE = { boards: 2, perBoard: 20, near: 0.65, far: 1.7, wide: 0.36 } as const;
/** The tap runs cloudy for so many days before the water stops. Drunk like that it may upset the stomach: how likely, after how many hours, for how long, and how much more water the body then uses. */
export const CLOUDY = { days: 3, chance: 0.25, after: 3, lasts: 24, thirst: 1.7 } as const;

export const COOKING = {
  /** Metres from the stove at which somebody can cook on it. */
  reach: 2,
  /** Minutes on the heat after a meal is done until it burns, and until nothing of it can be eaten. */
  burns: 15,
  ruined: 45,
  /** Share of the energy that is left in a burnt meal, or of the water in a pot that boiled for too long. */
  burnt: 0.5,
  /** Minutes away from the heat until a meal is cold, and how much faster it gets hot again. */
  cold: 30,
  reheats: 6,
  /** Hours a cooked meal stays good at room temperature. */
  keeps: 30,
  /** What a hot portion adds to the warmth of the body, 0 to 1. */
  warms: 0.07,
  /** Seconds on the screen while the player waits beside the pot: at least, at most, and minutes of the game for each second. */
  wait: { least: 2, most: 6, perSecond: 5 },
} as const;
