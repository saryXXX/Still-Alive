import type { ItemKind } from './items';

/** The stove at home. Its name is kept in saves: what stands on it, and whether it is on. */
export const HOB = 'stove';
/** Cupboards and drawers whose food and tools are within reach at the stove. */
export const PANTRY = ['stove', 'kitchen-drawer-1', 'kitchen-drawer-2', 'kitchen-drawer-3', 'kitchen-cupboard-1', 'kitchen-cupboard-2', 'sink-cupboard', 'wall-cupboard-1', 'wall-cupboard-2', 'fridge-door', 'freezer-door'] as const;

export const VEGETABLES = ['carrot', 'potato', 'onion', 'tomato', 'pepper', 'peas'] as const satisfies readonly ItemKind[];
/** One glass of water, in millilitres. Cooking counts in glasses, as bottles do. */
export const GLASS = 250;

export interface Recipe {
  /** Any of these kinds, so many portions of them together. */
  takes: readonly { any: readonly ItemKind[]; need: number }[];
  /** Glasses of water. */
  water: number;
  /** Milk does as well as water, and feeds. */
  milk?: true;
  tool?: 'blade' | 'opener';
  /** Minutes of work with the hands, then minutes on the heat for one and for two amounts. */
  prepare: number;
  heat: readonly [number, number];
  /** Portions in one amount. */
  portions: number;
}

/** What can be cooked. The ids are kept in saves. */
export const DISHES = {
  water: { takes: [], water: 4, prepare: 1, heat: [8, 16], portions: 4 },
  tin: { takes: [{ any: ['beans', 'tomatoes'], need: 1 }], water: 0, tool: 'opener', prepare: 2, heat: [6, 8], portions: 1 },
  soup: { takes: [{ any: VEGETABLES, need: 3 }, { any: ['stock'], need: 1 }], water: 2, tool: 'blade', prepare: 6, heat: [25, 30], portions: 2 },
  porridge: { takes: [{ any: ['oats'], need: 1 }], water: 2, milk: true, prepare: 2, heat: [10, 12], portions: 2 },
} as const satisfies Record<string, Recipe>;
export type DishId = keyof typeof DISHES;
export const DISH_IDS = Object.keys(DISHES) as DishId[];
export const recipeOf = (id: DishId): Recipe => DISHES[id];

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
