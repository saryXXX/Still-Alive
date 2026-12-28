import type { Place } from '../../audio/hearing';
import { OTHERS } from '../../balance/district';
import { seeded } from '../../core/random';
import { GROUND, type Belongings } from '../../inventory/Belongings';
import { share, type Found, type Supply } from '../apartment/supplies';
import { districtAt } from './layout';

const shelf = (n: number) => `grocery-shelf-${n}`;

/** On every difficulty. Little enough that nobody could live from it. */
const CERTAIN: readonly Supply[] = [
  { kind: 'beans', in: shelf(3) }, { kind: 'crackers', in: shelf(6) }, { kind: 'water', in: 'grocery-cooler-3' },
  { kind: 'bandage', count: 2, in: 'pharmacy-first-aid' }, { kind: 'painkillers', in: 'pharmacy-drawer-2' },
  { kind: 'jam', in: 'teo-cupboard-1' }, { kind: 'candle', count: 2, in: 'teo-drawer-1' }, { kind: 'apricots', in: 'car-hatch' },
];

/** Shared out by the "Supplies you find" setting, as at home. */
const PERHAPS: readonly Supply[] = [
  { kind: 'beans', count: 2, in: shelf(1) }, { kind: 'tomatoes', in: shelf(1) }, { kind: 'sardines', count: 2, in: shelf(2) }, { kind: 'tomatoes', count: 2, in: shelf(3) },
  { kind: 'cereal', in: shelf(4) }, { kind: 'crackers', in: shelf(4) }, { kind: 'jam', in: shelf(5) }, { kind: 'sardines', in: shelf(5) }, { kind: 'beans', in: shelf(6) },
  { kind: 'apricots', in: shelf(7) }, { kind: 'chocolate', in: shelf(7) }, { kind: 'cereal', in: shelf(8) }, { kind: 'bread', in: shelf(8) },
  { kind: 'toiletRoll', count: 2, in: shelf(9) }, { kind: 'cleaner', in: shelf(9) }, { kind: 'soap', in: shelf(9) }, { kind: 'bleach', in: shelf(9) },
  { kind: 'batteries', count: 2, in: 'grocery-counter' }, { kind: 'matches', count: 2, in: 'grocery-counter' }, { kind: 'chocolate', in: 'grocery-counter' }, { kind: 'jerky', in: 'grocery-counter' }, { kind: 'opener', in: 'grocery-counter' },
  { kind: 'water', in: 'grocery-cooler-1' }, { kind: 'milk', in: 'grocery-cooler-1' }, { kind: 'cheese', in: 'grocery-cooler-2' }, { kind: 'water', in: 'grocery-cooler-4' },
  { kind: 'carrot', in: 'grocery-crate-1' }, { kind: 'apple', in: 'grocery-crate-1' }, { kind: 'orange', in: 'grocery-crate-2' }, { kind: 'pepper', in: 'grocery-crate-2' },
  { kind: 'painkillers', in: 'pharmacy-drawer-1' }, { kind: 'painkillers', in: 'pharmacy-drawer-3' }, { kind: 'bandage', count: 2, in: 'pharmacy-drawer-1' }, { kind: 'bandage', in: 'pharmacy-drawer-2' }, { kind: 'bandage', in: 'pharmacy-counter' },
  { kind: 'soap', count: 2, in: 'pharmacy-shelf-2' }, { kind: 'soap', in: 'pharmacy-shelf-3' }, { kind: 'cleaner', in: 'pharmacy-shelf-1' }, { kind: 'water', in: 'pharmacy-counter' }, { kind: 'toiletRoll', in: 'pharmacy-shelf-3' }, { kind: 'towel', in: 'pharmacy-shelf-1' },
  { kind: 'beans', count: 2, in: 'teo-cupboard-1' }, { kind: 'crackers', in: 'teo-cupboard-1' }, { kind: 'pan', in: 'teo-cupboard-2' }, { kind: 'peas', in: 'teo-freezer' }, { kind: 'peas', in: 'teo-freezer' }, { kind: 'towel', in: 'teo-drawer-3' }, { kind: 'batteries', count: 2, in: 'teo-drawer-2' }, { kind: 'chocolate', in: 'teo-drawer-2' },
  { kind: 'water', in: 'car-hatch' }, { kind: 'jerky', in: 'car-van' }, { kind: 'canister', in: 'car-van' }, { kind: 'bandage', in: 'car-saloon' }, { kind: 'matches', in: 'car-saloon' }, { kind: 'crackers', in: 'car-saloon' },
];

/** Suitcases and boxes left behind, in the street, on the stairs and in 9B. What people pack when they have ten minutes. */
const PACKED: readonly Supply[] = [{ kind: 'towel', in: 'luggage-1' }, { kind: 'painkillers', in: 'luggage-2' }, { kind: 'crackers', in: 'luggage-1' }];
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

/** Not the seed of the flat, or both would share out the same positions of their lists. */
export function stockDistrict(belongings: Belongings, values: Found, seed: number, older = 0): void {
  share(belongings, values, (seed ^ 0x5bd1e995) >>> 0, CERTAIN, PERHAPS, older);
}

const OUTDOORS: readonly Place[] = ['street', 'grocery', 'pharmacy'];

/**
 * One hour in which other people go through the district. The same world loses the same things,
 * and nothing disappears where the player could see it.
 */
export function takenByOthers(belongings: Belongings, lootTaken: number, seed: number, hour: number, player: Place, teoOpened: boolean): void {
  const gone: number[] = [];
  const pass = (uid: number, draw: number) => {
    if (draw && seeded((seed ^ Math.imul(hour, 0x9e3779b1) ^ Math.imul(uid, 0x85ebca6b)) >>> 0)() < OTHERS.perHour * lootTaken * draw) gone.push(uid);
  };
  const watched = OUTDOORS.includes(player);
  for (const [place, stacks] of belongings.byPlace()) {
    if (place === GROUND) continue;
    const kind = place.split('-')[0];
    const stairs = place.startsWith('luggage-stairs');
    const draw = stairs ? (player === 'stairs' ? 0 : OTHERS.draw.stairs) : kind === 'teo' ? (player === 'teo' ? 0 : teoOpened ? OTHERS.draw.teo : OTHERS.draw.teoLocked)
      : kind === 'grocery' || kind === 'pharmacy' || kind === 'car' || kind === 'luggage' || kind === 'boot' ? (watched ? 0 : OTHERS.draw[kind]) : 0;
    for (const { uid } of stacks) pass(uid, draw);
  }
  for (const { stack, at } of belongings.loose.values()) {
    const where = districtAt(at);
    if (!where) continue;
    const seen = where === player || (watched && OUTDOORS.includes(where));
    pass(stack.uid, seen ? 0 : where === 'teo' ? (teoOpened ? OTHERS.draw.teo : 0) : OTHERS.draw.ground);
  }
  for (const uid of gone) belongings.lose(uid);
}

/** Things to fetch water in. They stand there empty. */
const EMPTIES = [['sink-cupboard', 'jug'], ['basin-cupboard-1', 'jug'], ['sink-cupboard', 'water'], ['kitchen-cupboard-2', 'water']] as const;
export function stockJugs(belongings: Belongings): void {
  for (const [place, kind] of EMPTIES) if (belongings.stock(place, kind)) belongings.store(place).stacks.at(-1)!.left = 0;
}
