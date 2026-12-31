import type { ItemKind } from './items';

/** Work that needs a tool, and what does it. */
export const TOOLS = { blade: ['knife', 'huntingKnife', 'cleaver'], hammer: ['hammer'], saw: ['saw'] } as const satisfies Record<string, readonly ItemKind[]>;
export type ToolWork = keyof typeof TOOLS;

export interface Work {
  /** What is used up. Kinds with portions are counted in portions: nails, strips of tape, lengths of thread. */
  parts: Partial<Record<ItemKind, number>>;
  tools: readonly ToolWork[];
  /** Only at a workbench: something has to be held in a vice. */
  bench?: true;
  /** Built where it will stand: needs free floor at home, or free ground outside. */
  floor?: true | 'outside';
  /** Minutes of the game. */
  minutes: number;
}
export interface Recipe extends Work { makes: ItemKind; count: number; }

/** Everything that can be made. The ids are kept in saves. */
export const RECIPES = {
  ragTowel: { makes: 'cloth', count: 4, parts: { towel: 1 }, tools: ['blade'], minutes: 5 },
  ragHoodie: { makes: 'cloth', count: 4, parts: { hoodie: 1 }, tools: ['blade'], minutes: 8 },
  ragJeans: { makes: 'cloth', count: 4, parts: { jeans: 1 }, tools: ['blade'], minutes: 8 },
  bandage: { makes: 'bandage', count: 1, parts: { cloth: 1 }, tools: ['blade'], minutes: 4 },
  scarf: { makes: 'scarf', count: 1, parts: { cloth: 3, thread: 2 }, tools: ['blade'], minutes: 30 },
  pouch: { makes: 'pouch', count: 1, parts: { cloth: 4, thread: 3 }, tools: ['blade'], minutes: 50 },
  satchel: { makes: 'satchel', count: 1, parts: { cloth: 8, thread: 5, tape: 2 }, tools: ['blade'], minutes: 120 },
  toolBelt: { makes: 'toolBelt', count: 1, parts: { cloth: 5, thread: 4, tape: 3 }, tools: ['blade'], minutes: 90 },
  crate: { makes: 'crate', count: 1, parts: { planks: 4, nails: 16 }, tools: ['hammer', 'saw'], bench: true, minutes: 45 },
  uncrate: { makes: 'planks', count: 3, parts: { crate: 1 }, tools: ['hammer'], minutes: 12 },
  bench: { makes: 'workbench', count: 1, parts: { planks: 6, nails: 24 }, tools: ['hammer', 'saw'], floor: true, minutes: 100 },
  // Taken with you as it is. Anything else that is built to work at gets such a pair as well.
  packUp: { makes: 'benchKit', count: 1, parts: { workbench: 1 }, tools: [], minutes: 10 },
  setUp: { makes: 'workbench', count: 1, parts: { benchKit: 1 }, tools: [], floor: true, minutes: 10 },
  unbench: { makes: 'planks', count: 5, parts: { workbench: 1 }, tools: ['hammer'], minutes: 25 },
  // The match is struck when the boards are laid.
  fire: { makes: 'campfire', count: 1, parts: { planks: 2, matches: 1 }, tools: [], floor: 'outside', minutes: 4 },
  nailBat: { makes: 'nailBat', count: 1, parts: { bat: 1, nails: 8 }, tools: ['hammer'], bench: true, minutes: 15 },
} as const satisfies Record<string, Recipe>;
export type RecipeId = keyof typeof RECIPES;
export const RECIPE_IDS = Object.keys(RECIPES) as RecipeId[];

const handle: Work = { parts: { planks: 1, tape: 2 }, tools: ['saw'], bench: true, minutes: 30 };
const edge: Work = { parts: { tape: 1 }, tools: [], bench: true, minutes: 20 };
/** What it takes to make a worn tool as good as new. */
export const REPAIRS: Partial<Record<ItemKind, Work>> = {
  hammer: handle, axe: handle, bat: handle, nailBat: { ...handle, parts: { planks: 1, tape: 2, nails: 4 } },
  knife: edge, huntingKnife: edge, cleaver: edge,
  crowbar: { parts: { tape: 1 }, tools: ['hammer'], bench: true, minutes: 25 }, boltCutters: { parts: { tape: 1 }, tools: ['hammer'], bench: true, minutes: 25 }, wrench: { parts: { tape: 1 }, tools: ['hammer'], bench: true, minutes: 20 }, pan: { parts: { tape: 1 }, tools: ['hammer'], bench: true, minutes: 15 },
};

/** Uses that a blow, a forced lock and one piece of work take out of a tool. */
export const WEAR = { blow: 1, force: 4, work: 1 } as const;
/** A tool is offered for repair below this share of what it can take. */
export const REPAIR_FROM = 0.9;
/** What a worn-out tool still does of its damage. */
export const WORN_OUT = 0.3;
/** Metres from a workbench at which it can be used. */
export const BENCH = { store: 'lobby-store-1', reach: 1.9 } as const;
/** Building one at home, in metres: how near and how far its middle can be from the player, the free space that doors and drawers beside it keep, and the angle of one turn. */
export const BENCH_SPOT = { near: 0.7, far: 2.1, step: 0.05, doors: 0.6, body: 0.34, turn: Math.PI / 12 } as const;
/** Seconds on the screen for one piece of work: at least, at most, and minutes of the game for each second between. */
export const WORK_SCREEN = { least: 2.5, most: 10, perSecond: 8 } as const;
