import type { Place } from '../../audio/hearing';
import { HOB } from '../../balance/cooking';
import { ITEMS } from '../../balance/items';
import { OTHERS } from '../../balance/district';
import { seeded } from '../../core/random';
import { GROUND, type Belongings } from '../../inventory/Belongings';
import { share, type Found, type Supply } from '../apartment/supplies';
import { about, districtAt } from '../../geo/places';

const shelf = (n: number) => `grocery-shelf-${n}`;

/** On every difficulty. Little enough that nobody could live from it. */
const CERTAIN: readonly Supply[] = [
  { kind: 'beans', in: shelf(3) }, { kind: 'water', in: 'grocery-cooler-3' },
  { kind: 'bandage', count: 2, in: 'pharmacy-first-aid' }, { kind: 'painkillers', in: 'pharmacy-drawer-2' },
  { kind: 'jam', in: 'teo-cupboard-1' }, { kind: 'candle', count: 2, in: 'teo-drawer-1' },
];

/** Shared out by the "Supplies you find" setting, as at home. */
const PERHAPS: readonly Supply[] = [
  { kind: 'beans', count: 2, in: shelf(1) }, { kind: 'tomatoes', in: shelf(1) }, { kind: 'sardines', count: 2, in: shelf(2) }, { kind: 'tomatoes', count: 2, in: shelf(3) },
  { kind: 'cereal', in: shelf(4) }, { kind: 'jam', in: shelf(5) }, { kind: 'sardines', in: shelf(5) }, { kind: 'beans', in: shelf(6) },
  { kind: 'apricots', in: shelf(7) }, { kind: 'chocolate', in: shelf(7) },
  { kind: 'toiletRoll', count: 2, in: shelf(9) }, { kind: 'cleaner', in: shelf(9) }, { kind: 'soap', in: shelf(9) }, { kind: 'bleach', in: shelf(9) },
  { kind: 'batteries', count: 2, in: 'grocery-counter' }, { kind: 'matches', count: 2, in: 'grocery-counter' }, { kind: 'chocolate', in: 'grocery-counter' }, { kind: 'jerky', in: 'grocery-counter' }, { kind: 'opener', in: 'grocery-counter' },
  { kind: 'water', in: 'grocery-cooler-1' }, { kind: 'milk', in: 'grocery-cooler-1' }, { kind: 'cheese', in: 'grocery-cooler-2' }, { kind: 'water', in: 'grocery-cooler-4' },
  { kind: 'carrot', in: 'grocery-crate-1' }, { kind: 'apple', in: 'grocery-crate-1' }, { kind: 'orange', in: 'grocery-crate-2' }, { kind: 'pepper', in: 'grocery-crate-2' },
  { kind: 'painkillers', in: 'pharmacy-drawer-1' }, { kind: 'painkillers', in: 'pharmacy-drawer-3' }, { kind: 'bandage', count: 2, in: 'pharmacy-drawer-1' }, { kind: 'bandage', in: 'pharmacy-drawer-2' }, { kind: 'bandage', in: 'pharmacy-counter' },
  { kind: 'soap', count: 2, in: 'pharmacy-shelf-2' }, { kind: 'soap', in: 'pharmacy-shelf-3' }, { kind: 'cleaner', in: 'pharmacy-shelf-1' }, { kind: 'water', in: 'pharmacy-counter' }, { kind: 'toiletRoll', in: 'pharmacy-shelf-3' }, { kind: 'towel', in: 'pharmacy-shelf-1' },
  { kind: 'beans', count: 2, in: 'teo-cupboard-1' }, { kind: 'pan', in: 'teo-cupboard-2' }, { kind: 'peas', in: 'teo-freezer' }, { kind: 'peas', in: 'teo-freezer' }, { kind: 'towel', in: 'teo-drawer-3' }, { kind: 'batteries', count: 2, in: 'teo-drawer-2' }, { kind: 'chocolate', in: 'teo-drawer-2' },
  { kind: 'water', in: 'car-hatch' }, { kind: 'jerky', in: 'car-van' }, { kind: 'canister', in: 'car-van' }, { kind: 'bandage', in: 'car-saloon' }, { kind: 'matches', in: 'car-saloon' }, { kind: 'crackers', in: 'car-saloon' },
];

/** Suitcases and boxes left behind, in the street, on the stairs and in 9B. What people pack when they have ten minutes. */
const PACKED: readonly Supply[] = [{ kind: 'towel', in: 'luggage-1' }, { kind: 'painkillers', in: 'luggage-2' }];
const PERHAPS_PACKED: readonly Supply[] = [
  { kind: 'soap', in: 'luggage-1' }, { kind: 'water', in: 'luggage-2' }, { kind: 'chocolate', in: 'luggage-2' }, { kind: 'batteries', count: 2, in: 'luggage-2' },
  { kind: 'tomatoes', in: 'luggage-3' }, { kind: 'candle', count: 2, in: 'luggage-3' }, { kind: 'toiletRoll', in: 'luggage-4' }, { kind: 'bandage', in: 'luggage-4' }, { kind: 'carrot', in: 'luggage-5' }, { kind: 'apple', in: 'luggage-5' },
  { kind: 'towel', in: 'luggage-stairs-4' }, { kind: 'jerky', in: 'luggage-stairs-4' }, { kind: 'bandage', in: 'luggage-stairs-4' }, { kind: 'matches', in: 'luggage-stairs-4b' }, { kind: 'candle', in: 'luggage-stairs-2' }, { kind: 'sardines', in: 'luggage-stairs-6' }, { kind: 'soap', in: 'luggage-stairs-7' },
  { kind: 'towel', in: 'teo-suitcase' }, { kind: 'jam', in: 'teo-suitcase' }, { kind: 'painkillers', in: 'teo-suitcase' }, { kind: 'matches', in: 'teo-box' }, { kind: 'candle', in: 'teo-box' },
];
/** A list of its own, so that a run from before luggage could be opened keeps everything else as it was. */
export function stockLuggage(belongings: Belongings, values: Found, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0x3c6ef372) >>> 0, PACKED, PERHAPS_PACKED, older);
}

/** Clothes, bags and tools. Some of it helps so much that it is there on every level. */
const GEAR: readonly Supply[] = [
  { kind: 'torch', in: 'shoe-cupboard-2' }, { kind: 'winterJacket', in: 'wardrobe-right' }, { kind: 'woolHat', in: 'wardrobe-left' }, { kind: 'workTrousers', in: 'wardrobe-right' },
  { kind: 'mask', in: 'pharmacy-counter' }, { kind: 'crowbar', in: 'car-van' }, { kind: 'pouch', in: 'luggage-2' }, { kind: 'raincoat', in: 'teo-suitcase' },
  { kind: 'hikingPack', in: 'boot-estate' }, { kind: 'respirator', in: 'boot-estate' },
];
const PERHAPS_GEAR: readonly Supply[] = [
  { kind: 'scarf', in: 'wardrobe-left' }, { kind: 'gloves', in: 'luggage-3' }, { kind: 'toolBelt', in: 'car-hatch' }, { kind: 'utilityVest', in: 'luggage-4' },
  { kind: 'satchel', in: 'luggage-stairs-6' }, { kind: 'boots', in: 'luggage-stairs-7' }, { kind: 'mask', in: 'pharmacy-drawer-3' }, { kind: 'goggles', in: 'pharmacy-drawer-2' },
  { kind: 'torch', in: 'grocery-counter' }, { kind: 'batteries', count: 2, in: 'boot-estate' }, { kind: 'guardVest', in: 'boot-estate' }, { kind: 'woolHat', in: 'luggage-5' }, { kind: 'scarf', in: 'luggage-stairs-2' },
];
/** A list of its own as well. Where the player has filled a place meanwhile, the thing is simply not there. */
export function stockGear(belongings: Belongings, values: Found, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0x7f4a7c15) >>> 0, GEAR, PERHAPS_GEAR, older, true);
}

/** What it takes to cook. It came in place of cereal, crackers and bread, so there is no more to eat than before. */
const KITCHEN: readonly Supply[] = [
  { kind: 'pot', in: HOB }, { kind: 'stock', count: 2, in: 'wall-cupboard-2' }, { kind: 'potato', in: 'kitchen-cupboard-2' }, { kind: 'potato', in: 'kitchen-cupboard-2' }, { kind: 'onion', in: 'kitchen-cupboard-2' },
];
const PERHAPS_KITCHEN: readonly Supply[] = [
  { kind: 'oats', in: 'wall-cupboard-2' }, { kind: 'oats', in: shelf(8) }, { kind: 'stock', count: 2, in: shelf(4) }, { kind: 'stock', in: 'teo-cupboard-1' },
  { kind: 'potato', in: 'kitchen-cupboard-2' }, { kind: 'onion', in: 'kitchen-cupboard-2' }, { kind: 'potato', in: 'grocery-crate-1' }, { kind: 'potato', in: 'grocery-crate-1' }, { kind: 'onion', in: 'grocery-crate-2' }, { kind: 'pot', in: 'teo-cupboard-2' },
];
/** To cook with when the power is gone. The stove itself is always there, with gas for the first meals. */
const CAMPING: readonly Supply[] = [{ kind: 'campStove', in: 'boot-hatch' }, { kind: 'gas', in: 'boot-hatch' }];
const PERHAPS_CAMPING: readonly Supply[] = [
  { kind: 'gas', in: 'boot-estate' }, { kind: 'gas', in: 'boot-van' }, { kind: 'gas', in: 'lobby-store-1' }, { kind: 'gas', in: 'grocery-counter' }, { kind: 'gas', in: shelf(8) }, { kind: 'gas', count: 2, in: 'grocery-store-2' }, { kind: 'gas', in: 'teo-box' }, { kind: 'gas', in: 'luggage-3' },
];
export function stockCamping(belongings: Belongings, values: Found, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0x9b05688c) >>> 0, CAMPING, PERHAPS_CAMPING, older, true);
  // Where that boot is full by now, it is in another one.
  const there = () => [...belongings.all()].some(({ kind }) => kind === 'campStove');
  for (const place of ['boot-estate', 'boot-van', 'lobby-store-1', 'grocery-store-2']) if (!there()) belongings.stock(place, 'campStove');
}

/** Dry food that has to be cooked, and how to do it. It came in place of crackers, cereal and some tins, so there is no more to eat than before. */
const PANTRY: readonly Supply[] = [
  { kind: 'pasta', in: 'wall-cupboard-2' }, { kind: 'rice', in: shelf(6) }, { kind: 'lentils', in: 'teo-cupboard-1' }, { kind: 'foodBox', in: 'kitchen-cupboard-2' },
  { kind: 'cardPasta', in: 'kitchen-drawer-2' }, { kind: 'cardTomatoSoup', in: 'grocery-counter' }, { kind: 'cardFried', in: 'grocery-crate-1' }, { kind: 'cardRiceBeans', in: 'grocery-store-1' }, { kind: 'cardBeanStew', in: 'teo-drawer-1' }, { kind: 'cardLentilStew', in: 'teo-drawer-2' },
];
const PERHAPS_PANTRY: readonly Supply[] = [
  { kind: 'rice', in: 'grocery-store-1' }, { kind: 'pasta', in: shelf(4) },
  { kind: 'foodBox', in: 'kitchen-cupboard-2' }, { kind: 'foodBox', in: 'teo-cupboard-2' }, { kind: 'foodBox', in: shelf(9) },
];
export function stockPantry(belongings: Belongings, values: Found, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0x510e527f) >>> 0, PANTRY, PERHAPS_PANTRY, older, true);
}

export function stockKitchen(belongings: Belongings, values: Found, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0x2545f491) >>> 0, KITCHEN, PERHAPS_KITCHEN, older, true);
}

/** Not the seed of the flat, or both would share out the same positions of their lists. */
export function stockDistrict(belongings: Belongings, values: Found, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0x5bd1e995) >>> 0, CERTAIN, PERHAPS, older);
}

/** Flats whose doors were locked when the game began. As long as they are, everybody leaves them alone. */
export type LockedFlat = 'teo' | 'flat2b' | 'shed' | 'garage' | 'flat22';
/** How much somebody else is drawn to the things in this flat. */
type Room = 'teo' | 'flat1a' | 'flat2b' | 'shed' | 'flat11' | 'flat22';
const flatDraw = (flat: Room, opened: readonly LockedFlat[]): number => (flat === 'flat1a' || flat === 'flat11' || opened.includes(flat) ? OTHERS.draw[flat] : 0);
const isFlat = (place: string | undefined): place is Room => place === 'teo' || place === 'flat1a' || place === 'flat2b' || place === 'shed' || place === 'garage' || place === 'flat11' || place === 'flat22';

/**
 * One hour in which other people go through the district. The same world loses the same things,
 * and nothing disappears where the player could see it.
 */
export function takenByOthers(belongings: Belongings, lootTaken: number, seed: number, hour: number, player: Place, opened: readonly LockedFlat[] = [], only?: (place: string) => boolean): void {
  const gone: number[] = [];
  const pass = (uid: number, draw: number) => {
    if (draw && seeded((seed ^ Math.imul(hour, 0x9e3779b1) ^ Math.imul(uid, 0x85ebca6b)) >>> 0)() < OTHERS.perHour * lootTaken * draw) gone.push(uid);
  };
  const watched = !!about(player)?.overlooks;
  for (const [place, stacks] of belongings.byPlace()) {
    if (place === GROUND || (only && !only(place))) continue;
    // What stands in the yard of the workshop is behind its gate.
    const kind = place.endsWith('-garage') ? 'garage' : place.split('-')[0];
    const stairs = place.startsWith('luggage-stairs');
    // Nobody else gets behind the locked doors.
    if (place.includes('-store-')) continue;
    const draw = stairs ? (player === 'stairs' ? 0 : OTHERS.draw.stairs) : isFlat(kind) ? (player === kind ? 0 : flatDraw(kind, opened))
      : kind === 'grocery' || kind === 'pharmacy' || kind === 'laundry' || kind === 'tilia' || kind === 'depot' || kind === 'car' || kind === 'luggage' || kind === 'boot' ? (watched ? 0 : OTHERS.draw[kind]) : 0;
    // Nobody takes a recipe with them.
    for (const { uid, kind: what } of stacks) if (!ITEMS[what].teaches) pass(uid, draw);
  }
  if (!only) for (const { stack, at } of belongings.loose.values()) {
    if (ITEMS[stack.kind].teaches) continue;
    const where = districtAt(at);
    if (!where) continue;
    const seen = where === player || (watched && about(where)?.overlooks);
    pass(stack.uid, seen ? 0 : isFlat(where) ? flatDraw(where, opened) : OTHERS.draw.ground);
  }
  for (const uid of gone) belongings.lose(uid);
}

/** What lies on the seats and in the boots of the cars that nobody could open before. */
const CARS: readonly Supply[] = [
  { kind: 'water', in: 'boot-saloon' }, { kind: 'canister', in: 'boot-hatch' }, { kind: 'beans', in: 'boot-limousine' }, { kind: 'torch', in: 'car-estate' }, { kind: 'bandage', count: 2, in: 'car-coupe' }, { kind: 'boots', in: 'boot-van' },
  // Behind locked doors that nobody forced before.
  { kind: 'beans', in: 'grocery-store-1' }, { kind: 'water', in: 'grocery-store-2' }, { kind: 'painkillers', count: 2, in: 'pharmacy-store-1' }, { kind: 'bandage', count: 3, in: 'pharmacy-store-2' }, { kind: 'batteries', count: 3, in: 'lobby-store-1' }, { kind: 'gloves', in: 'lobby-store-1' },
];
const PERHAPS_CARS: readonly Supply[] = [
  { kind: 'towel', in: 'boot-saloon' }, { kind: 'toiletRoll', in: 'boot-saloon' }, { kind: 'cereal', in: 'boot-hatch' }, { kind: 'gloves', in: 'boot-van' }, { kind: 'cleaner', in: 'boot-van' }, { kind: 'toolBelt', in: 'boot-van' },
  { kind: 'chocolate', in: 'car-estate' }, { kind: 'jerky', in: 'car-estate' }, { kind: 'matches', in: 'car-sport' }, { kind: 'chocolate', in: 'car-sport' }, { kind: 'satchel', in: 'boot-sport' }, { kind: 'water', count: 1, in: 'boot-sport' }, { kind: 'apricots', count: 2, in: 'boot-sport' },
  { kind: 'painkillers', in: 'car-limousine' }, { kind: 'mask', in: 'car-limousine' }, { kind: 'winterJacket', in: 'boot-limousine' }, { kind: 'sardines', count: 3, in: 'boot-limousine' },
  { kind: 'tomatoes', count: 3, in: 'grocery-store-1' }, { kind: 'sardines', count: 4, in: 'grocery-store-2' }, { kind: 'chocolate', count: 3, in: 'grocery-store-2' }, { kind: 'toiletRoll', count: 3, in: 'grocery-store-2' },
  { kind: 'mask', in: 'pharmacy-store-1' }, { kind: 'soap', count: 3, in: 'pharmacy-store-1' }, { kind: 'respirator', in: 'pharmacy-store-2' }, { kind: 'cleaner', in: 'pharmacy-store-2' }, { kind: 'candle', count: 3, in: 'lobby-store-1' }, { kind: 'matches', count: 2, in: 'lobby-store-1' }, { kind: 'toolBelt', in: 'lobby-store-1' },
  { kind: 'batteries', count: 2, in: 'car-coupe' }, { kind: 'scarf', in: 'car-coupe' }, { kind: 'tomatoes', count: 2, in: 'boot-coupe' }, { kind: 'candle', count: 2, in: 'boot-coupe' }, { kind: 'pan', in: 'boot-coupe' }, { kind: 'raincoat', in: 'boot-coupe' },
];
export function stockCars(belongings: Belongings, values: Found, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0x1b873593) >>> 0, CARS, PERHAPS_CARS, older, true);
}

/** Weapons, and more bags and clothes. The best of them wait where it takes work to get in. */
const ARMS: readonly Supply[] = [
  { kind: 'axe', in: 'lobby-store-1' }, { kind: 'hammer', in: 'lobby-store-1' }, { kind: 'armyPack', in: 'boot-limousine' }, { kind: 'bat', in: 'boot-saloon' }, { kind: 'gymBag', in: 'car-saloon' }, { kind: 'cityPack', in: 'boot-sport' }, { kind: 'parka', in: 'boot-van' },
];
const PERHAPS_ARMS: readonly Supply[] = [
  { kind: 'wrench', in: 'boot-hatch' }, { kind: 'cleaver', in: 'teo-drawer-1' }, { kind: 'huntingKnife', in: 'boot-van' }, { kind: 'wrench', in: 'boot-van' }, { kind: 'cleaver', in: 'grocery-counter' },
  { kind: 'cap', in: 'car-hatch' }, { kind: 'bikeHelmet', in: 'boot-hatch' }, { kind: 'hoodie', in: 'boot-saloon' }, { kind: 'leatherJacket', in: 'car-coupe' }, { kind: 'downVest', in: 'car-estate' }, { kind: 'jeans', in: 'boot-saloon' },
  { kind: 'linedTrousers', in: 'boot-coupe' }, { kind: 'snowTrousers', in: 'boot-van' }, { kind: 'trainers', in: 'car-sport' }, { kind: 'hikingBoots', in: 'boot-coupe' }, { kind: 'leatherGloves', in: 'car-limousine' }, { kind: 'cap', in: 'luggage-4' }, { kind: 'jeans', in: 'teo-suitcase' },
];
export function stockArms(belongings: Belongings, values: Found, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0x2545f491) >>> 0, ARMS, PERHAPS_ARMS, older, true);
}

/** Boards, nails, cloth and tools to work with. Enough for the first pieces is always there. */
const CRAFTS: readonly Supply[] = [
  { kind: 'thread', in: 'dresser-drawer-1' }, { kind: 'tape', in: 'kitchen-drawer-1' }, { kind: 'saw', in: 'lobby-store-1' }, { kind: 'planks', count: 5, in: 'lobby-store-1' }, { kind: 'nails', in: 'lobby-store-1' },
  { kind: 'planks', count: 3, in: 'boot-van' }, { kind: 'cloth', count: 3, in: 'dresser-drawer-3' },
];
const PERHAPS_CRAFTS: readonly Supply[] = [
  { kind: 'nails', in: 'boot-van' }, { kind: 'tape', in: 'grocery-counter' }, { kind: 'tape', in: 'boot-estate' }, { kind: 'thread', in: 'luggage-4' }, { kind: 'cloth', count: 4, in: 'luggage-3' }, { kind: 'cloth', count: 2, in: 'teo-drawer-1' },
  { kind: 'planks', count: 2, in: 'grocery-store-2' }, { kind: 'nails', in: 'grocery-counter' }, { kind: 'tape', in: 'lobby-store-1' }, { kind: 'planks', count: 2, in: 'boot-estate' }, { kind: 'hammer', in: 'boot-hatch' }, { kind: 'thread', in: 'teo-suitcase' },
];
export function stockCrafts(belongings: Belongings, values: Found, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0x6a09e667) >>> 0, CRAFTS, PERHAPS_CRAFTS, older, true);
}

/** Things to fetch water in. They stand there empty. */
const EMPTIES = [['sink-cupboard', 'jug'], ['basin-cupboard-1', 'jug'], ['sink-cupboard', 'water'], ['kitchen-cupboard-2', 'water']] as const;
export function stockJugs(belongings: Belongings): void {
  for (const [place, kind] of EMPTIES) if (belongings.stock(place, kind)) belongings.store(place).stacks.at(-1)!.left = 0;
}

/** Behind the west barrier. Less to eat than the market held: those who lived here took most of it along. */
const BEYOND: readonly Supply[] = [
  { kind: 'water', in: 'boot-w-saloon' }, { kind: 'sardines', in: 'luggage-w-2' }, { kind: 'bandage', in: 'luggage-w-1' }, { kind: 'planks', count: 3, in: 'boot-w-van' }, { kind: 'jeans', in: 'luggage-w-3' }, { kind: 'cloth', count: 2, in: 'luggage-w-5' },
];
const PERHAPS_BEYOND: readonly Supply[] = [
  { kind: 'painkillers', in: 'car-w-saloon' }, { kind: 'chocolate', in: 'car-w-saloon' }, { kind: 'beans', count: 2, in: 'boot-w-saloon' }, { kind: 'towel', in: 'boot-w-saloon' },
  { kind: 'matches', in: 'car-w-estate' }, { kind: 'crackers', in: 'car-w-estate' }, { kind: 'gas', in: 'boot-w-estate' }, { kind: 'pasta', in: 'boot-w-estate' }, { kind: 'hikingBoots', in: 'boot-w-estate' },
  { kind: 'mask', in: 'car-w-coupe' }, { kind: 'batteries', count: 2, in: 'car-w-coupe' }, { kind: 'cityPack', in: 'boot-w-coupe' }, { kind: 'soap', in: 'boot-w-coupe' },
  { kind: 'jerky', in: 'car-w-hatch' }, { kind: 'leatherGloves', in: 'car-w-hatch' }, { kind: 'canister', in: 'boot-w-hatch' }, { kind: 'wrench', in: 'boot-w-hatch' }, { kind: 'tomatoes', in: 'boot-w-hatch' },
  { kind: 'tape', in: 'car-w-van' }, { kind: 'torch', in: 'car-w-van' }, { kind: 'nails', in: 'boot-w-van' }, { kind: 'planks', count: 2, in: 'boot-w-van' }, { kind: 'utilityVest', in: 'boot-w-van' },
  { kind: 'rice', in: 'luggage-w-2' }, { kind: 'candle', count: 2, in: 'luggage-w-2' }, { kind: 'thread', in: 'luggage-w-3' }, { kind: 'scarf', in: 'luggage-w-3' }, { kind: 'toiletRoll', in: 'luggage-w-4' }, { kind: 'bleach', in: 'luggage-w-4' }, { kind: 'jam', in: 'luggage-w-5' },
];
/** The bolt cutters of the caretaker are there on every level, or in the next place that has room. */
export function stockBlock(belongings: Belongings, values: Found & { lootTaken: number }, seed: number, older = 0): void {
  for (const place of ['lobby-store-1', 'grocery-store-2', 'boot-van', 'boot-estate', 'boot-limousine', 'boot-hatch']) if (belongings.stock(place, 'boltCutters')) break;
  share(belongings, values, (seed ^ 0x2f0b4c47) >>> 0, BEYOND, PERHAPS_BEYOND, older, true);
  // In a run from before there was this street, others have been here as well.
  for (let hour = 1; hour <= older; hour++) takenByOthers(belongings, values.lootTaken, seed, hour, 'bedroom', [], (place) => place.includes('-w-'));
}

/** Number 17. Flat 1A was packed in one evening, so what is left is what nobody thought of. In 2B somebody made little last a long time, behind a door that is still locked. */
const HOUSE_17: readonly Supply[] = [
  { kind: 'lentils', in: 'flat1a-cupboard-2' }, { kind: 'towel', in: 'flat1a-basin' }, { kind: 'cloth', count: 2, in: 'flat1a-wardrobe-1' }, { kind: 'candle', in: 'luggage-17-1' },
  { kind: 'beans', count: 2, in: 'flat2b-cabinet-1' }, { kind: 'water', in: 'flat2b-cupboard-1' }, { kind: 'matches', in: 'flat2b-bureau-1' }, { kind: 'painkillers', in: 'flat2b-mirror' }, { kind: 'thread', in: 'flat2b-bureau-2' },
];
const PERHAPS_17: readonly Supply[] = [
  { kind: 'pasta', in: 'flat1a-wall' }, { kind: 'stock', in: 'flat1a-wall' }, { kind: 'crackers', in: 'flat1a-wall' }, { kind: 'tomatoes', in: 'flat1a-cupboard-2' }, { kind: 'cleaver', in: 'flat1a-cupboard-1' }, { kind: 'soap', in: 'flat1a-basin' },
  { kind: 'bandage', in: 'flat1a-mirror' }, { kind: 'batteries', in: 'flat1a-drawer-1' }, { kind: 'chocolate', in: 'flat1a-drawer-2' }, { kind: 'hoodie', in: 'flat1a-wardrobe-1' }, { kind: 'trainers', in: 'flat1a-wardrobe-2' }, { kind: 'scarf', in: 'flat1a-suitcase' },
  { kind: 'jeans', in: 'flat1a-suitcase' }, { kind: 'tape', in: 'flat1a-box' }, { kind: 'gymBag', in: 'flat1a-wardrobe-2' }, { kind: 'toiletRoll', in: 'luggage-17-1' }, { kind: 'cap', in: 'luggage-17-2' }, { kind: 'jam', in: 'luggage-17-2' },
  { kind: 'rice', in: 'flat2b-pantry' }, { kind: 'jam', in: 'flat2b-pantry' }, { kind: 'sardines', count: 2, in: 'flat2b-pantry' }, { kind: 'oats', in: 'flat2b-pantry' }, { kind: 'gas', in: 'flat2b-cupboard-2' }, { kind: 'bleach', in: 'flat2b-cupboard-1' },
  { kind: 'apricots', in: 'flat2b-cabinet-2' }, { kind: 'candle', count: 2, in: 'flat2b-cabinet-2' }, { kind: 'torch', in: 'flat2b-bureau-1' }, { kind: 'cloth', count: 2, in: 'flat2b-bureau-3' }, { kind: 'leatherGloves', in: 'flat2b-bureau-2' },
  { kind: 'winterJacket', in: 'flat2b-wardrobe' }, { kind: 'linedTrousers', in: 'flat2b-wardrobe' }, { kind: 'bandage', in: 'flat2b-mirror' }, { kind: 'soap', in: 'flat2b-basin' }, { kind: 'nails', in: 'flat2b-crate' }, { kind: 'hammer', in: 'flat2b-crate' },
];
export function stockSeventeen(belongings: Belongings, values: Found & { lootTaken: number }, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0x3956c25b) >>> 0, HOUSE_17, PERHAPS_17, older, true);
  // In a run from before anybody could get in there, others have been in the staircase and the open flat.
  for (let hour = 1; hour <= older; hour++) takenByOthers(belongings, values.lootTaken, seed, hour, 'bedroom', [], (place) => place.startsWith('flat1a-') || place.startsWith('luggage-17-'));
}

/** The launderette, the courtyard and the shed. Soap, cloth and warm things, wood and tools. Hardly anything to eat. */
const COURTYARD: readonly Supply[] = [
  { kind: 'soap', count: 2, in: 'laundry-soap' }, { kind: 'cloth', count: 3, in: 'laundry-lost-1' }, { kind: 'towel', in: 'laundry-dryer-2' }, { kind: 'bleach', in: 'laundry-sink' },
  { kind: 'planks', count: 4, in: 'shed-boards' }, { kind: 'nails', in: 'shed-chest' }, { kind: 'hammer', in: 'shed-chest' },
];
const PERHAPS_COURTYARD: readonly Supply[] = [
  { kind: 'hoodie', in: 'laundry-lost-1' }, { kind: 'raincoat', in: 'laundry-lost-1' }, { kind: 'woolHat', in: 'laundry-lost-2' }, { kind: 'scarf', in: 'laundry-lost-2' }, { kind: 'trainers', in: 'laundry-lost-2' }, { kind: 'satchel', in: 'laundry-lost-1' },
  { kind: 'jeans', in: 'laundry-dryer-4' }, { kind: 'cloth', count: 2, in: 'laundry-dryer-5' }, { kind: 'towel', in: 'laundry-washer-1' }, { kind: 'cloth', count: 2, in: 'laundry-washer-2' }, { kind: 'linedTrousers', in: 'laundry-cart' }, { kind: 'towel', in: 'laundry-cart' },
  { kind: 'soap', count: 2, in: 'laundry-soap' }, { kind: 'cleaner', in: 'laundry-sink' }, { kind: 'bleach', in: 'laundry-sink-2' }, { kind: 'jug', in: 'laundry-sink-2' }, { kind: 'toiletRoll', in: 'laundry-sink-2' },
  { kind: 'thread', count: 2, in: 'laundry-counter' }, { kind: 'batteries', in: 'laundry-counter' }, { kind: 'chocolate', in: 'laundry-counter' }, { kind: 'mask', in: 'laundry-counter' }, { kind: 'painkillers', in: 'laundry-counter' },
  { kind: 'planks', count: 3, in: 'shed-boards' }, { kind: 'nails', in: 'shed-chest' }, { kind: 'saw', in: 'shed-bench' }, { kind: 'wrench', in: 'shed-chest' }, { kind: 'tape', in: 'shed-shelf' }, { kind: 'candle', count: 2, in: 'shed-shelf' }, { kind: 'gloves', in: 'shed-bench' }, { kind: 'boots', in: 'shed-bench' }, { kind: 'gas', in: 'shed-shelf' },
  { kind: 'apple', in: 'luggage-w-6' }, { kind: 'apple', in: 'luggage-w-6' }, { kind: 'potato', in: 'luggage-w-6' }, { kind: 'matches', in: 'luggage-w-7' }, { kind: 'cloth', in: 'luggage-w-7' },
];
export function stockCourtyard(belongings: Belongings, values: Found & { lootTaken: number }, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0x1f83d9ab) >>> 0, COURTYARD, PERHAPS_COURTYARD, older, true);
  // In a run from before, others have been through the launderette and the yard. The shed was locked.
  for (let hour = 1; hour <= older; hour++) takenByOthers(belongings, values.lootTaken, seed, hour, 'bedroom', [], (place) => place.startsWith('laundry-') || /^luggage-w-[67]$/.test(place));
}

/** North of the avenue's barrier: cars, and luggage of people who had got this far. Tools and warm things more than food, for the supermarket is still shut. */
const NORTH: readonly Supply[] = [
  { kind: 'water', in: 'boot-n-hatch' }, { kind: 'bandage', in: 'luggage-n-3' }, { kind: 'crackers', in: 'luggage-n-1' }, { kind: 'planks', count: 3, in: 'boot-n-van' }, { kind: 'cloth', count: 2, in: 'luggage-p-1' }, { kind: 'candle', in: 'luggage-p-3' },
];
const PERHAPS_NORTH: readonly Supply[] = [
  { kind: 'chocolate', in: 'car-n-hatch' }, { kind: 'scarf', in: 'car-n-hatch' }, { kind: 'towel', in: 'boot-n-hatch' }, { kind: 'rice', in: 'boot-n-hatch' },
  { kind: 'painkillers', in: 'car-n-saloon' }, { kind: 'cap', in: 'car-n-saloon' }, { kind: 'canister', in: 'boot-n-saloon' }, { kind: 'beans', in: 'boot-n-saloon' }, { kind: 'tape', in: 'boot-n-saloon' },
  { kind: 'batteries', count: 2, in: 'car-n-estate' }, { kind: 'gloves', in: 'car-n-estate' }, { kind: 'gas', in: 'boot-n-estate' }, { kind: 'hikingBoots', in: 'boot-n-estate' }, { kind: 'lentils', in: 'boot-n-estate' },
  { kind: 'mask', in: 'car-n-limousine' }, { kind: 'jerky', in: 'car-n-limousine' }, { kind: 'leatherJacket', in: 'boot-n-limousine' }, { kind: 'bandage', count: 2, in: 'boot-n-limousine' },
  { kind: 'wrench', in: 'car-n-van' }, { kind: 'torch', in: 'car-n-van' }, { kind: 'nails', in: 'boot-n-van' }, { kind: 'planks', count: 3, in: 'boot-n-van' }, { kind: 'saw', in: 'boot-n-van' }, { kind: 'workTrousers', in: 'boot-n-van' },
  { kind: 'matches', in: 'car-n-coupe' }, { kind: 'trainers', in: 'boot-n-coupe' }, { kind: 'soap', in: 'boot-n-coupe' },
  { kind: 'jam', in: 'luggage-n-1' }, { kind: 'jeans', in: 'luggage-n-1' }, { kind: 'sardines', in: 'luggage-n-2' }, { kind: 'toiletRoll', in: 'luggage-n-2' }, { kind: 'thread', in: 'luggage-n-3' }, { kind: 'hoodie', in: 'luggage-n-3' },
  { kind: 'bleach', in: 'luggage-n-4' }, { kind: 'cloth', count: 2, in: 'luggage-n-4' }, { kind: 'woolHat', in: 'luggage-n-5' }, { kind: 'apricots', in: 'luggage-n-5' }, { kind: 'painkillers', in: 'luggage-n-5' },
  { kind: 'water', in: 'luggage-p-1' }, { kind: 'apple', in: 'luggage-p-2' }, { kind: 'apple', in: 'luggage-p-2' }, { kind: 'gas', in: 'luggage-p-3' }, { kind: 'matches', in: 'luggage-p-3' },
];
export function stockNorth(belongings: Belongings, values: Found & { lootTaken: number }, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0x428a2f98) >>> 0, NORTH, PERHAPS_NORTH, older, true);
  // In a run from before this street was there, others have been here as well.
  for (let hour = 1; hour <= older; hour++) takenByOthers(belongings, values.lootTaken, seed, hour, 'bedroom', [], (place) => /-[np]-/.test(place));
}

/** The supermarket and its store: more to eat than anywhere else in Linden, spread thinly over shelves that are mostly bare. Behind the wire in the store lies what people steal. */
const TILIA: readonly Supply[] = [
  { kind: 'rice', in: 'tilia-shelf-3' }, { kind: 'beans', count: 2, in: 'tilia-shelf-8' }, { kind: 'water', in: 'tilia-cooler-2' }, { kind: 'water', in: 'tilia-cooler-2' }, { kind: 'toiletRoll', count: 2, in: 'tilia-shelf-11' }, { kind: 'soap', in: 'tilia-shelf-12' }, { kind: 'apple', in: 'tilia-fruit-2' },
  { kind: 'crackers', in: 'depot-shelf-2' }, { kind: 'batteries', count: 2, in: 'depot-store-1' }, { kind: 'planks', count: 2, in: 'depot-crate-1' },
];
const PERHAPS_TILIA: readonly Supply[] = [
  { kind: 'pasta', in: 'tilia-shelf-1' }, { kind: 'stock', count: 2, in: 'tilia-shelf-2' }, { kind: 'tomatoes', count: 2, in: 'tilia-shelf-4' }, { kind: 'beans', in: 'tilia-shelf-5' }, { kind: 'sardines', count: 2, in: 'tilia-shelf-6' }, { kind: 'jam', in: 'tilia-shelf-7' },
  { kind: 'chocolate', in: 'tilia-till-1' }, { kind: 'crackers', in: 'tilia-shelf-9' }, { kind: 'toiletRoll', count: 2, in: 'tilia-shelf-11' }, { kind: 'cleaner', in: 'tilia-shelf-12' }, { kind: 'bleach', in: 'tilia-shelf-12' },
  { kind: 'milk', in: 'tilia-chiller-1' }, { kind: 'cheese', in: 'tilia-chiller-2' }, { kind: 'peas', in: 'tilia-chest-1' }, { kind: 'peas', in: 'tilia-chest-2' }, { kind: 'bread', in: 'tilia-bread-1' },
  { kind: 'water', in: 'tilia-cooler-1' }, { kind: 'water', in: 'tilia-cooler-3' }, { kind: 'water', in: 'tilia-cooler-3' }, { kind: 'water', in: 'tilia-cooler-5' }, { kind: 'jug', in: 'tilia-cooler-6' }, { kind: 'carrot', in: 'tilia-fruit-1' },
  { kind: 'carrot', in: 'tilia-fruit-1' }, { kind: 'potato', in: 'tilia-fruit-3' }, { kind: 'potato', in: 'tilia-fruit-3' }, { kind: 'potato', in: 'tilia-fruit-3' }, { kind: 'onion', in: 'tilia-fruit-4' }, { kind: 'onion', in: 'tilia-fruit-4' },
  { kind: 'apple', in: 'tilia-fruit-2' }, { kind: 'orange', in: 'tilia-fruit-2' }, { kind: 'pear', in: 'tilia-fruit-4' }, { kind: 'matches', in: 'tilia-till-1' }, { kind: 'batteries', in: 'tilia-till-2' }, { kind: 'painkillers', in: 'tilia-till-2' },
  { kind: 'mask', in: 'tilia-till-3' }, { kind: 'gloves', in: 'tilia-desk' }, { kind: 'tape', in: 'tilia-desk' }, { kind: 'torch', in: 'tilia-desk' }, { kind: 'thread', in: 'tilia-desk' }, { kind: 'cloth', count: 2, in: 'tilia-trolley-1' },
  { kind: 'apricots', in: 'tilia-trolley-1' }, { kind: 'towel', in: 'tilia-trolley-2' }, { kind: 'candle', count: 2, in: 'tilia-trolley-2' }, { kind: 'cap', in: 'tilia-box-1' }, { kind: 'foodBox', in: 'tilia-box-1' }, { kind: 'foodBox', in: 'tilia-box-1' }, { kind: 'cardTomatoSoup', in: 'tilia-till-3' },
  { kind: 'stock', in: 'depot-shelf-1' }, { kind: 'lentils', in: 'depot-shelf-1' }, { kind: 'oats', in: 'depot-shelf-2' }, { kind: 'bread', in: 'tilia-bread-2' }, { kind: 'cheese', in: 'tilia-chiller-3' }, { kind: 'tomatoes', in: 'depot-shelf-3' }, { kind: 'cleaner', in: 'depot-shelf-3' }, { kind: 'bleach', in: 'depot-shelf-4' }, { kind: 'foodBox', in: 'depot-shelf-4' }, { kind: 'foodBox', in: 'depot-shelf-4' },
  { kind: 'toiletRoll', count: 3, in: 'depot-cart' }, { kind: 'water', in: 'depot-cart' }, { kind: 'planks', count: 2, in: 'depot-crate-1' }, { kind: 'nails', in: 'depot-crate-1' }, { kind: 'gloves', in: 'depot-drawer' },
  { kind: 'tape', in: 'depot-drawer' }, { kind: 'workTrousers', in: 'depot-cart' }, { kind: 'chocolate', count: 2, in: 'depot-store-1' }, { kind: 'jerky', count: 2, in: 'depot-store-1' }, { kind: 'batteries', count: 2, in: 'depot-store-2' }, { kind: 'painkillers', count: 2, in: 'depot-store-2' },
  { kind: 'gas', count: 2, in: 'depot-store-2' }, { kind: 'sardines', count: 2, in: 'depot-store-1' },
];
export function stockTilia(belongings: Belongings, values: Found & { lootTaken: number }, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0x71374491) >>> 0, TILIA, PERHAPS_TILIA, older, true);
  // In a run from before its doors stood open, others have been here. Nobody forced the cage.
  for (let hour = 1; hour <= older; hour++) takenByOthers(belongings, values.lootTaken, seed, hour, 'bedroom', [], (place) => place.startsWith('tilia-') || place.startsWith('depot-'));
}

/** The workshop and its yard: tools, wood, nails and warm working clothes. Almost nothing to eat, for Durand ate at home. */
const GARAGE: readonly Supply[] = [
  { kind: 'wrench', in: 'garage-chest' }, { kind: 'hammer', in: 'garage-cart' }, { kind: 'nails', count: 2, in: 'garage-shelf-1' }, { kind: 'planks', count: 4, in: 'garage-planks' }, { kind: 'tape', in: 'garage-toolbox' },
];
const PERHAPS_GARAGE: readonly Supply[] = [
  { kind: 'saw', in: 'garage-bench' }, { kind: 'nails', in: 'garage-bench' }, { kind: 'hammer', in: 'garage-chest' }, { kind: 'tape', in: 'garage-chest' }, { kind: 'batteries', count: 2, in: 'garage-toolbox' }, { kind: 'torch', in: 'garage-toolbox' },
  { kind: 'wrench', in: 'garage-cart' }, { kind: 'gloves', in: 'garage-cart' }, { kind: 'cloth', count: 3, in: 'garage-shelf-1' }, { kind: 'cleaner', in: 'garage-shelf-1' }, { kind: 'canister', in: 'garage-shelf-2' }, { kind: 'tape', in: 'garage-shelf-2' },
  { kind: 'crowbar', in: 'garage-shelf-2' }, { kind: 'gas', count: 2, in: 'garage-shelf-3' }, { kind: 'planks', count: 2, in: 'garage-shelf-3' }, { kind: 'bleach', in: 'garage-shelf-3' }, { kind: 'workTrousers', in: 'garage-locker-1' }, { kind: 'boots', in: 'garage-locker-1' },
  { kind: 'utilityVest', in: 'garage-locker-1' }, { kind: 'toolBelt', in: 'garage-locker-2' }, { kind: 'gloves', in: 'garage-locker-2' }, { kind: 'goggles', in: 'garage-locker-2' }, { kind: 'jerky', in: 'garage-locker-2' }, { kind: 'soap', in: 'garage-locker-1' },
  { kind: 'matches', in: 'garage-drawer' }, { kind: 'thread', in: 'garage-drawer' }, { kind: 'chocolate', in: 'garage-drawer' }, { kind: 'painkillers', in: 'garage-drawer' }, { kind: 'planks', count: 3, in: 'garage-planks' }, { kind: 'nails', in: 'garage-crate' },
  { kind: 'cloth', count: 2, in: 'garage-crate' }, { kind: 'towel', in: 'car-n-garage' }, { kind: 'cap', in: 'car-n-garage' }, { kind: 'canister', in: 'boot-n-garage' }, { kind: 'wrench', in: 'boot-n-garage' }, { kind: 'bandage', in: 'car-n-garage' },
];
export function stockGarage(belongings: Belongings, values: Found & { lootTaken: number }, seed: number, older = 0): void {
  // Behind its chain and its bolts nobody has been there in a run from before either. Only food grows older.
  share(belongings, values, (seed ^ 0x923f82a4) >>> 0, GARAGE, PERHAPS_GARAGE, older, true);
}

/** Number 4. The photographer lived on coffee and tins, and dressed well. The doctor kept what people need who cannot come to the practice, and hardly any food. */
const HOUSE_4: readonly Supply[] = [
  { kind: 'sardines', in: 'flat11-wall' }, { kind: 'batteries', count: 2, in: 'flat11-drawer-2' }, { kind: 'cloth', count: 2, in: 'flat11-drawer-3' }, { kind: 'towel', in: 'luggage-s4-1' },
  { kind: 'painkillers', count: 2, in: 'flat22-cabinet-1' }, { kind: 'bandage', count: 3, in: 'flat22-cabinet-2' }, { kind: 'gloves', in: 'flat22-cabinet-1' }, { kind: 'mask', in: 'flat22-desk-1' },
];
const PERHAPS_4: readonly Supply[] = [
  { kind: 'crackers', in: 'flat11-wall' }, { kind: 'pasta', in: 'flat11-wall-2' }, { kind: 'tomatoes', in: 'flat11-wall-2' }, { kind: 'apricots', in: 'flat11-cupboard-2' }, { kind: 'cleaner', in: 'flat11-cupboard-1' }, { kind: 'jam', in: 'flat11-fridge' }, { kind: 'cheese', in: 'flat11-fridge' },
  { kind: 'tape', in: 'flat11-drawer-1' }, { kind: 'torch', in: 'flat11-drawer-1' }, { kind: 'thread', in: 'flat11-drawer-3' }, { kind: 'matches', in: 'flat11-shelf' }, { kind: 'candle', count: 2, in: 'flat11-shelf' }, { kind: 'chocolate', in: 'flat11-shelf' },
  { kind: 'scarf', in: 'flat11-wardrobe-1' }, { kind: 'jeans', in: 'flat11-wardrobe-1' }, { kind: 'satchel', in: 'flat11-wardrobe-2' }, { kind: 'hoodie', in: 'flat11-wardrobe-2' }, { kind: 'cap', in: 'flat11-case' }, { kind: 'trainers', in: 'flat11-case' }, { kind: 'gloves', in: 'flat11-basin' }, { kind: 'soap', in: 'flat11-basin' }, { kind: 'painkillers', in: 'flat11-mirror' },
  { kind: 'carrot', in: 'luggage-s4-1' }, { kind: 'batteries', in: 'luggage-s4-1' }, { kind: 'woolHat', in: 'luggage-s4-2' }, { kind: 'crackers', in: 'luggage-s4-2' }, { kind: 'toiletRoll', in: 'luggage-s4-2' },
  { kind: 'painkillers', count: 2, in: 'flat22-cabinet-2' }, { kind: 'painkillers', in: 'flat22-mirror' }, { kind: 'bandage', count: 2, in: 'flat22-cabinet-1' }, { kind: 'bandage', count: 2, in: 'flat22-bag' }, { kind: 'mask', in: 'flat22-cabinet-2' }, { kind: 'respirator', in: 'flat22-bag' }, { kind: 'goggles', in: 'flat22-cabinet-1' },
  { kind: 'soap', count: 2, in: 'flat22-basin' }, { kind: 'bleach', in: 'flat22-cupboard-1' }, { kind: 'cleaner', in: 'flat22-cupboard-1' }, { kind: 'towel', in: 'flat22-wardrobe-2' }, { kind: 'towel', in: 'flat22-wardrobe-2' }, { kind: 'thread', in: 'flat22-desk-2' }, { kind: 'torch', in: 'flat22-desk-2' }, { kind: 'batteries', count: 2, in: 'flat22-desk-3' },
  { kind: 'chocolate', in: 'flat22-desk-3' }, { kind: 'rice', in: 'flat22-wall' }, { kind: 'stock', in: 'flat22-wall' }, { kind: 'lentils', in: 'flat22-wall-2' }, { kind: 'beans', in: 'flat22-wall-2' }, { kind: 'water', in: 'flat22-cupboard-2' }, { kind: 'jam', in: 'flat22-fridge' }, { kind: 'winterJacket', in: 'flat22-wardrobe-1' }, { kind: 'linedTrousers', in: 'flat22-wardrobe-1' },
];
export function stockFour(belongings: Belongings, values: Found & { lootTaken: number }, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0xab1c5ed5) >>> 0, HOUSE_4, PERHAPS_4, older, true);
  // In a run from before its door opened, others have been in the flat that stands open. Nobody forced the other one.
  for (let hour = 1; hour <= older; hour++) takenByOthers(belongings, values.lootTaken, seed, hour, 'bedroom', [], (place) => place.startsWith('flat11-') || place.startsWith('luggage-s4-'));
}
