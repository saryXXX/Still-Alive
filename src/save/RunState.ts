import { WORLD_RULES } from '../geo/sectors';
import { cutAt } from '../core/Utilities';
import { SETTINGS, SETTING_KEYS, createProfile, type Choices } from '../balance/difficulty';
import { ITEMS, holdsMeal } from '../balance/items';
import { keepsOf, type Dish, type Stack } from '../inventory/Store';
import { CLOUDY, COOKING, DISH_IDS, LEARNED, type DishId } from '../balance/cooking';
import { ROOMS, type AirState } from '../core/Contagion';
import { AIR } from '../balance/disease';
import type { PeopleState } from '../people/People';
import { DOINGS } from '../people/Person';
import type { IllnessState } from '../player/Illness';
import type { Vec3 } from '../physics/Physics';
import { GOAL_IDS, type StoryState } from '../story/Story';

/** Raise this when the shape of `RunState` changes, and add the step from the old version to MIGRATIONS. */
export const SAVE_VERSION = 26;

export interface BelongingsState {
  nextUid: number;
  unpowered: number | null;
  /** Place on the belt whose tool is in the hand. */
  held: number | null;
  stores: Record<string, Stack[]>;
  loose: { stack: Stack; at: Vec3; turn: number }[];
}

/** Someone the player used to be. */
export interface BodyState { id: string; at: Vec3; turn: number; /** Rows of what lies there. */ rows: number; }

/** Everything that changes during a run, as plain data. Nothing here depends on how the game draws or simulates it. */
export interface RunState {
  version: typeof SAVE_VERSION;
  run: string;
  choices: Choices;
  seed: number;
  minutes: number;
  startedAt: number;
  survivor: number;
  today: { kcal: number; ml: number };
  needs: { health: number; food: number; water: number; rest: number; warmth: number; wet: number; stamina: number; winded: boolean; upset: number };
  sleeping: { hours: number; until: number; quality: number } | null;
  /** Feet in world coordinates, and where the player looks. */
  player: { at: Vec3; yaw: number; pitch: number; crouch: boolean };
  /** `since`: clock minutes at which the power stopped. */
  city: { power: boolean; water: boolean; since: number | null };
  belongings: BelongingsState;
  /** Doors, drawers, lamps and so on, by id. */
  things: Record<string, number>;
  bodies: BodyState[];
  /** False for a run from before there was a city outside. It is filled when the run continues. */
  stocked: boolean;
  /** The same for suitcases and boxes, which nobody could open at first. */
  luggage: boolean;
  /** The same for clothes, bags and tools. */
  gear: boolean;
  /** Whether empty jugs and bottles have been put out. */
  jugs: boolean;
  /** The same for the seats and boots of more cars. */
  cars: boolean;
  /** The same for more weapons, bags and clothes. */
  arms: boolean;
  /** The same for boards, nails, cloth and what else is worked with. */
  crafts: boolean;
  /** The same for a pot and what can be cooked in it. */
  kitchen: boolean;
  /** The same for a small stove and gas. */
  camping: boolean;
  /** The same for dry food, food boxes and recipe cards. */
  pantry: boolean;
  /** The same for the street behind the west barrier, and the bolt cutters. */
  block: boolean;
  /** The same for the staircase and two flats of number 17. */
  seventeen: boolean;
  /** The same for the launderette, the courtyard and its shed. */
  courtyard: boolean;
  /** The same for the avenue and the park. */
  north: boolean;
  /** The same for the supermarket and its store. */
  tilia: boolean;
  /** The same for the workshop and its yard. */
  garage: boolean;
  /** The same for the staircase and two flats of number 4. */
  four: boolean;
  /** Dishes that this survivor has learned. */
  recipes: DishId[];
  /** Minutes of work in what has been begun and not finished. */
  work: Record<string, number>;
  story: StoryState;
  /** Spells of weather the player has noticed: the one around them, and the last one they saw coming. The weather itself follows from the seed. */
  weather: { seen: number; told: number };
  /** Hidden from the player, as everything about the disease. */
  illness: IllnessState;
  air: AirState;
  /** Which rules made this world. With the seed they give the same one again, also after an update. */
  world: { rules: number };
  /** Everybody else in the district. Who they are follows from the seed. */
  people: PeopleState;
}

export class SaveError extends Error {
  constructor(readonly reason: 'damaged' | 'newer', detail: string) { super(detail); }
}

/** Steps that turn a save of version N into version N + 1. */
const MIGRATIONS: Record<number, (old: Record<string, unknown>) => Record<string, unknown>> = {
  // Version 1 knew no phone or broadcast. Whoever played before needs no introduction, but the messages wait for them.
  1: (old) => ({ ...old, version: 2, story: { read: 0, plan: null, plannedAt: 0, reached: [], guided: false } }),
  // Version 2 had the phone beside the bed, and Nadia did not call.
  2: (old) => ({ ...old, version: 3, story: { ...(old.story as object), calledAt: null, phone: true } }),
  // Version 3 ended at the front door.
  3: (old) => ({ ...old, version: 4, stocked: false }),
  // Version 4 knew no weather. The body is warm and dry when it begins.
  4: (old) => ({ ...old, version: 5, needs: { ...(old.needs as object), warmth: 1, wet: 0 }, weather: { seen: -1, told: -1 } }),
  // Version 5 knew no disease. Everyone starts healthy, in the air of the first day.
  5: (old) => ({ ...old, version: 6, illness: { luck: 0.7, stage: null, waiting: 0, speed: 1, turned: null, care: 0, careHours: 0, recovered: 0, bad: 0, quiet: 0, dice: Math.floor(old.minutes as number) }, air: { home: 0, stairs: 0.12, grocery: 0.2, pharmacy: 0.3, teo: 0.4 } }),
  // Version 6 was alone in the city.
  6: (old) => ({ ...old, version: 7, people: { next: 0, dice: 1, until: 0, here: [] } }),
  // In version 7 nobody could open a suitcase.
  7: (old) => ({ ...old, version: 8, luggage: false }),
  // Version 8 knew a backpack but nothing else to wear, and no belt. A backpack becomes a thing like any other.
  8: (old) => {
    const belongings = old.belongings as { nextUid: number; pack: boolean; stores: Record<string, unknown[]> }, { pack, ...kept } = belongings;
    let next = belongings.nextUid;
    const stores = { ...belongings.stores }, bag = (x: number) => ({ uid: next++, kind: 'backpack', count: 1, x, y: 0, turned: false });
    if (pack) stores['wear-back'] = [bag(0)];
    // Beside what somebody left there is room for the backpack that lay next to them.
    const bodies = (old.bodies as { id: string; at: Vec3; turn: number; pack: boolean }[]).map(({ pack: theirs, ...body }) => {
      if (theirs) stores[body.id] = [...(stores[body.id] ?? []), bag(6)];
      return { ...body, rows: 9 };
    });
    return { ...old, version: 9, belongings: { ...kept, stores, nextUid: next, held: null }, bodies, gear: false, people: { ...(old.people as object), known: [], standing: 0 } };
  },
  // In version 9 there was nothing empty to fill.
  9: (old) => ({ ...old, version: 10, jugs: false }),
  // In version 10 only one boot opened, and other cars were one place without doors.
  10: (old) => ({ ...old, version: 11, cars: false }),
  // In version 11 there were four weapons and two backpacks.
  11: (old) => ({ ...old, version: 12, arms: false }),
  // In version 12 bags that nobody wore were always empty.
  12: (old) => ({ ...old, version: 13 }),
  // In version 13 nobody could light a candle. All of them are whole, and all boxes of matches full.
  13: (old) => {
    const belongings = old.belongings as BelongingsState, full: Record<string, number> = { candle: 480, matches: 20 };
    const fill = (stack: Stack): Stack => (Object.hasOwn(full, stack.kind) ? { ...stack, left: full[stack.kind]! } : stack);
    const city = old.city as { power: boolean; water: boolean }, day = SETTINGS.powerOff.options[(old.choices as Choices | undefined)?.powerOff ?? 0] ?? 90;
    return { ...old, version: 14, city: { ...city, since: city.power ? null : cutAt(day) }, belongings: { ...belongings,
      stores: Object.fromEntries(Object.entries(belongings.stores).map(([id, stacks]) => [id, stacks.map(fill)])),
      loose: belongings.loose.map((one) => ({ ...one, stack: fill(one.stack) })) } };
  },
  // In version 14 no tool wore out. All of them are as good as new.
  14: (old) => {
    const belongings = old.belongings as BelongingsState, NEW: Record<string, number> = { knife: 40, pan: 60, crowbar: 100, wrench: 120, hammer: 120, cleaver: 50, bat: 40, huntingKnife: 90, axe: 90 };
    const fill = (stack: Stack): Stack => (Object.hasOwn(NEW, stack.kind) ? { ...stack, left: NEW[stack.kind]! } : stack);
    return { ...old, version: 15, crafts: false, work: {}, belongings: { ...belongings,
      stores: Object.fromEntries(Object.entries(belongings.stores).map(([id, stacks]) => [id, stacks.map(fill)])),
      loose: belongings.loose.map((one) => ({ ...one, stack: fill(one.stack) })) } };
  },
  // In version 15 nobody could cook.
  15: (old) => ({ ...old, version: 16, kitchen: false }),
  // In version 16 there was only the stove at home, and all water was clean.
  16: (old) => ({ ...old, version: 17, camping: false, needs: { ...(old.needs as object), upset: 0 } }),
  // In version 17 there were four dishes, and everybody knew them.
  17: (old) => ({ ...old, version: 18, pantry: false, recipes: [] }),
  // Version 18 ended at the barriers.
  18: (old) => ({ ...old, version: 19, world: { rules: 1 } }),
  // In version 19 nobody could get past the west barrier.
  19: (old) => ({ ...old, version: 20, block: false }),
  // In version 20 nobody could enter number 17.
  20: (old) => ({ ...old, version: 21, seventeen: false, air: { ...(old.air as object), ...AIR.seventeen } }),
  // In version 21 the launderette was painted on, and the gate to the courtyard never opened.
  21: (old) => ({ ...old, version: 22, courtyard: false, air: { ...(old.air as object), ...AIR.courtyard } }),
  // In version 22 the avenue ended at its barrier, and the courtyard at its wall.
  22: (old) => ({ ...old, version: 23, north: false }),
  // In version 23 the supermarket was painted on.
  23: (old) => ({ ...old, version: 24, tilia: false, air: { ...(old.air as object), ...AIR.supermarket } }),
  // In version 24 the workshop was only a front.
  24: (old) => ({ ...old, version: 25, garage: false, air: { ...(old.air as object), ...AIR.workshop } }),
  // In version 25 number 4 had a painted door.
  25: (old) => ({ ...old, version: 26, four: false, air: { ...(old.air as object), ...AIR.four } }),
};

type Check = (value: unknown, path: string) => void;
const bad = (path: string): never => { throw new SaveError('damaged', `Unexpected value at ${path}`); };
const number = (min = -Infinity, max = Infinity): Check => (v, path) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) bad(path); };
const whole = (min = 0, max = Number.MAX_SAFE_INTEGER): Check => (v, path) => { number(min, max)(v, path); if (!Number.isInteger(v)) bad(path); };
const flag: Check = (v, path) => { if (typeof v !== 'boolean') bad(path); };
const text: Check = (v, path) => { if (typeof v !== 'string' || !v) bad(path); };
const oneOf = (values: readonly string[]): Check => (v, path) => { if (!values.includes(v as string)) bad(path); };
const maybe = (check: Check): Check => (v, path) => { if (v !== null) check(v, path); };
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const shape = (fields: Record<string, Check>): Check => (v, path) => {
  if (!isObject(v)) return bad(path);
  for (const [key, check] of Object.entries(fields)) check(v[key], `${path}.${key}`);
};
const list = (check: Check): Check => (v, path) => { if (!Array.isArray(v)) return bad(path); v.forEach((one, i) => check(one, `${path}[${i}]`)); };
const each = (check: Check): Check => (v, path) => { if (!isObject(v)) return bad(path); for (const [key, one] of Object.entries(v)) check(one, `${path}.${key}`); };
/** Nothing in the world is further away than this. */
const REACH = 10_000;
const point: Check = (v, path) => { list(number(-REACH, REACH))(v, path); if ((v as unknown[]).length !== 3) bad(path); };
const share = number(0, 1);

const dish: Check = (v, path) => {
  shape({ id: oneOf(DISH_IDS), of: list(oneOf(Object.keys(ITEMS))), left: whole(1, 20), kcal: number(0, 10000), ml: number(0, 10000), kg: number(0, 100), needs: number(0, 1000), heated: number(0), cool: number(0, COOKING.cold) })(v, path);
  if (!(v as Dish).of.length !== ((v as Dish).id === 'water')) bad(`${path}.of`);
};
const stack: Check = (v, path) => {
  shape({ uid: whole(1), kind: text, count: whole(1), x: whole(), y: whole(), turned: flag })(v, path);
  const one = v as Stack;
  if (!Object.hasOwn(ITEMS, one.kind)) bad(`${path}.kind`);
  const { portions, stack: most = 1, burns, heats, drink, empty } = ITEMS[one.kind];
  if (one.dish !== undefined) { if (!holdsMeal(one.kind)) bad(`${path}.dish`); dish(one.dish, `${path}.dish`); }
  const keeps = keepsOf(one);
  if (one.lit !== undefined && !((burns || heats) && one.lit === true)) bad(`${path}.lit`);
  if (one.cloudy !== undefined && !(drink && empty !== undefined && one.left && one.cloudy === true)) bad(`${path}.cloudy`);
  if (one.count > most) bad(`${path}.count`);
  if (portions) whole(0, portions)(one.left, `${path}.left`); else if (one.left !== undefined) bad(`${path}.left`);
  if (keeps) number(0)(one.age, `${path}.age`); else if (one.age !== undefined) bad(`${path}.age`);
};

const state = shape({
  run: text,
  choices: shape(Object.fromEntries(SETTING_KEYS.map((key) => [key, whole()]))),
  seed: whole(), minutes: number(0), startedAt: number(0), survivor: whole(1),
  today: shape({ kcal: number(0), ml: number(0) }),
  needs: shape({ health: number(Number.MIN_VALUE, 1), food: share, water: share, rest: share, warmth: share, wet: share, stamina: share, winded: flag, upset: number(0, CLOUDY.lasts + CLOUDY.after) }),
  sleeping: maybe(shape({ hours: number(0), until: number(0), quality: share })),
  player: shape({ at: point, yaw: number(), pitch: number(-1.6, 1.6), crouch: flag }),
  city: shape({ power: flag, water: flag, since: maybe(number(0)) }),
  belongings: shape({ nextUid: whole(1), unpowered: maybe(number(0)), held: maybe(whole(0, 11)), stores: each(list(stack)), loose: list(shape({ stack, at: point, turn: number() })) }),
  things: each(number()), stocked: flag, luggage: flag, gear: flag, jugs: flag, cars: flag, arms: flag, crafts: flag, kitchen: flag, camping: flag, pantry: flag, block: flag, seventeen: flag, courtyard: flag, north: flag, tilia: flag, garage: flag, four: flag, recipes: list(oneOf(LEARNED)), work: each(number(0)),
  world: shape({ rules: whole(1, WORLD_RULES) }),
  story: shape({ read: whole(), plan: maybe(oneOf(['stay', 'leave'])), plannedAt: number(0), calledAt: maybe(number(0)), phone: flag, reached: list(oneOf(GOAL_IDS)), guided: flag }),
  weather: shape({ seen: whole(-1), told: whole(-1) }),
  illness: shape({ luck: number(), stage: maybe(number(0, 4)), waiting: number(0), speed: number(0.1, 5), turned: maybe(oneOf(['better', 'worse'])), care: share, careHours: number(0), recovered: whole(), bad: number(0), quiet: number(0), dice: whole() }),
  air: shape(Object.fromEntries(ROOMS.map((room) => [room, share]))),
  people: shape({
    next: whole(), dice: whole(), until: number(0), standing: number(-100, 100),
    known: list(shape({ id: whole(), trust: number(-100, 100), met: whole(), gift: whole(-1) })),
    here: list(shape({ id: whole(), at: point, yaw: number(), doing: oneOf(DOINGS), left: number(), goal: maybe(list(number(-REACH, REACH))), errands: number(), given: flag, asked: number(), cough: number() })),
  }),
  bodies: list(shape({ id: text, at: point, turn: number(), rows: whole(1, 60) })),
});

/** Checks saved data and brings it up to date. Throws a SaveError instead of letting broken data into the game. */
export function readState(raw: unknown): RunState {
  if (!isObject(raw)) throw new SaveError('damaged', 'Not a save');
  let data = structuredClone(raw);
  whole(1)(data.version, 'save.version');
  if ((data.version as number) > SAVE_VERSION) throw new SaveError('newer', `Version ${String(data.version)}`);
  while ((data.version as number) < SAVE_VERSION) {
    const step = MIGRATIONS[data.version as number];
    if (!step) throw new SaveError('damaged', `No way up from version ${String(data.version)}`);
    data = step(data);
  }
  state(data, 'save');
  const read = data as unknown as RunState;
  try { createProfile(read.choices); } catch { bad('save.choices'); }
  return read;
}
