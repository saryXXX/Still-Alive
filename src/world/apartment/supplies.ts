import { AGEING, ITEMS, type ItemKind } from '../../balance/items';
import { seeded } from '../../core/random';
import type { Belongings } from '../../inventory/Belongings';
import type { Vec3 } from '../../physics/Physics';

export interface Supply {
  kind: ItemKind;
  count?: number;
  /** A container, or a place in apartment coordinates. */
  in?: string;
  at?: Vec3;
  turn?: number;
}

/** Always there, on every difficulty. */
const CERTAIN: readonly Supply[] = [
  { kind: 'opener', in: 'kitchen-drawer-3' }, { kind: 'knife', in: 'kitchen-drawer-3' },
  { kind: 'pan', at: [9.98, 0.905, 1.0], turn: 1.9 },
  { kind: 'water', at: [9.65, 0.752, 4.02] },
  { kind: 'canister', at: [2.06, 0.852, 6.72], turn: 0.5 },
  { kind: 'bread', at: [9.03, 0.932, 0.35], turn: 0.4 },
  { kind: 'beans', at: [4.2, 0.551, 0.62], turn: 0.7 },
  { kind: 'milk', in: 'fridge-door' }, { kind: 'cheese', in: 'fridge-door' },
  { kind: 'sardines', count: 2, in: 'kitchen-cupboard-1' }, { kind: 'tomatoes', count: 2, in: 'kitchen-cupboard-1' },
  { kind: 'crackers', in: 'wall-cupboard-2' }, { kind: 'jerky', in: 'wall-cupboard-2' },
  { kind: 'carrot', in: 'fridge-door' }, { kind: 'tomato', in: 'fridge-door' },
  { kind: 'bleach', in: 'sink-cupboard' }, { kind: 'cleaner', in: 'sink-cupboard' },
  { kind: 'towel', in: 'kitchen-drawer-2' }, { kind: 'towel', in: 'basin-cupboard-2' },
  { kind: 'painkillers', in: 'mirror-cabinet' }, { kind: 'soap', in: 'mirror-cabinet' },
  { kind: 'toiletRoll', count: 2, in: 'basin-cupboard-1' },
  { kind: 'matches', in: 'bedside-drawer' },
];

/** Shared out by the "Supplies you find" setting. All of it on the easiest level, two thirds on the normal one. */
const PERHAPS: readonly Supply[] = [
  { kind: 'canister', at: [2.3, 0.852, 6.76], turn: -0.3 }, { kind: 'canister', in: 'kitchen-cupboard-2' },
  { kind: 'water', in: 'kitchen-cupboard-2' }, { kind: 'water', in: 'kitchen-cupboard-2' }, { kind: 'water', in: 'fridge-door' },
  { kind: 'beans', count: 2, in: 'wall-cupboard-1' }, { kind: 'beans', count: 2, in: 'kitchen-cupboard-1' }, { kind: 'tomatoes', count: 2, in: 'wall-cupboard-1' },
  { kind: 'tomatoes', in: 'wall-cupboard-1' }, { kind: 'sardines', count: 3, in: 'wall-cupboard-1' },
  { kind: 'cereal', in: 'wall-cupboard-2' }, { kind: 'crackers', in: 'kitchen-cupboard-1' }, { kind: 'jam', in: 'fridge-door' },
  { kind: 'peas', in: 'freezer-door' }, { kind: 'peas', in: 'freezer-door' }, { kind: 'pear', in: 'fridge-door' },
  { kind: 'apple', at: [8.95, 0.768, 3.93] }, { kind: 'orange', at: [9.03, 0.768, 3.985] },
  { kind: 'carrot', in: 'fridge-door' }, { kind: 'pepper', in: 'fridge-door' }, { kind: 'pepper', in: 'fridge-door' }, { kind: 'tomato', in: 'fridge-door' },
  { kind: 'jerky', in: 'dresser-drawer-2' }, { kind: 'apricots', in: 'kitchen-cupboard-1' }, { kind: 'apricots', in: 'wall-cupboard-2' },
  { kind: 'chocolate', in: 'bedside-drawer' }, { kind: 'chocolate', in: 'dresser-drawer-3' },
  { kind: 'batteries', count: 2, in: 'shoe-cupboard-2' }, { kind: 'candle', count: 2, in: 'shoe-cupboard-2' }, { kind: 'candle', in: 'kitchen-drawer-1' },
  { kind: 'bandage', count: 2, in: 'mirror-cabinet' }, { kind: 'soap', count: 2, in: 'basin-cupboard-2' }, { kind: 'toiletRoll', count: 2, in: 'basin-cupboard-1' },
  { kind: 'painkillers', in: 'dresser-drawer-1' },
];
const MOST_LOOT = 1.5;

/** Places the starting supplies once. Nothing ever comes back. */
export function supply(belongings: Belongings, values: Found, seed: number): void { share(belongings, values, seed, CERTAIN, PERHAPS); }

export interface Found { startingLoot: number; itemCondition: number; }
/** Places what is certain, and a share of what is not. `older` are hours that already went by. */
export function share(belongings: Belongings, { startingLoot, itemCondition }: Found, seed: number, certain: readonly Supply[], perhaps: readonly Supply[], older = 0, mayMiss = false): void {
  const random = seeded(seed);
  // An exact share, in random order, so bad luck cannot make a level much harder than intended.
  const shuffled = perhaps.map((item) => ({ item, order: random() })).sort((a, b) => a.order - b.order).map(({ item }) => item);
  const chosen = new Set(shuffled.slice(0, Math.round(perhaps.length * Math.min(1, startingLoot / MOST_LOOT))));
  for (const { kind, count = 1, in: place, at, turn = 0 } of [...certain, ...perhaps.filter((item) => chosen.has(item))]) {
    const { keeps } = ITEMS[kind];
    const fresh = Math.min(0.97, Math.max(0.12, itemCondition + (random() - 0.5) * 0.3));
    const age = keeps ? keeps * (1 - fresh) + older * AGEING[place ? belongings.store(place).climate : 'room'] : 0;
    if (at) belongings.lay(kind, at, turn, count, age);
    else if (!belongings.stock(place!, kind, count, age) && !mayMiss) throw new Error(`${kind} does not fit in ${place}`);
  }
}
