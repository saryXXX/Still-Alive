import { ITEMS, STALE_FROM, type Climate, type ItemInfo, type ItemKind } from '../balance/items';

/** Some of one kind of item, in one place. Plain data, so it can be saved as it is. */
export interface Stack {
  readonly uid: number;
  readonly kind: ItemKind;
  count: number;
  /** Portions left, for kinds that have them. */
  left?: number;
  /** Hours aged, counted at room temperature. */
  age?: number;
  x: number;
  y: number;
  /** Lies on its side in the grid. */
  turned: boolean;
}

export interface Spot { x: number; y: number; turned: boolean; }
export type Freshness = 'fresh' | 'stale' | 'spoiled';

export const infoOf = (stack: { kind: ItemKind }): ItemInfo => ITEMS[stack.kind];

export function sizeOf(kind: ItemKind, turned: boolean): readonly [number, number] {
  const [w, h] = ITEMS[kind].size;
  return turned ? [h, w] : [w, h];
}

export function freshness({ kind, age = 0 }: Stack): Freshness | null {
  const { keeps } = ITEMS[kind];
  if (!keeps) return null;
  return age >= keeps ? 'spoiled' : age >= keeps * STALE_FROM ? 'stale' : 'fresh';
}

export function weightOf(stack: Stack, count = stack.count): number {
  const { weight, portions, empty = 0 } = infoOf(stack);
  const each = portions ? empty + (weight - empty) * (stack.left ?? portions) / portions : weight;
  return each * count;
}

export interface StoreOptions {
  /** Rows on each shelf. An item never hangs over the edge of its shelf. */
  shelfRows?: number;
  climate?: Climate;
}

/** A grid that holds items: pockets, a backpack, a cupboard, a drawer. */
export class Store {
  readonly stacks: Stack[] = [];
  readonly shelfRows: number;
  readonly climate: Climate;

  constructor(readonly id: string, readonly width: number, readonly height: number, options: StoreOptions = {}) {
    this.shelfRows = options.shelfRows ?? height;
    this.climate = options.climate ?? 'room';
  }

  get weight(): number { return this.stacks.reduce((sum, stack) => sum + weightOf(stack), 0); }

  at(x: number, y: number): Stack | undefined {
    return this.stacks.find((stack) => {
      const [w, h] = sizeOf(stack.kind, stack.turned);
      return x >= stack.x && x < stack.x + w && y >= stack.y && y < stack.y + h;
    });
  }

  /** `ignore` is the stack being moved, which does not block itself. */
  isFree(kind: ItemKind, { x, y, turned }: Spot, ignore?: Stack): boolean {
    const [w, h] = sizeOf(kind, turned);
    if (![x, y].every(Number.isInteger) || x < 0 || y < 0 || x + w > this.width || y + h > this.height) return false;
    if (Math.floor(y / this.shelfRows) !== Math.floor((y + h - 1) / this.shelfRows)) return false;
    for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) {
      const there = this.at(i, j);
      if (there && there !== ignore) return false;
    }
    return true;
  }

  findFree(kind: ItemKind): Spot | null {
    const [w, h] = ITEMS[kind].size;
    for (const turned of w === h ? [false] : [false, true]) {
      for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) if (this.isFree(kind, { x, y, turned })) return { x, y, turned };
    }
    return null;
  }
}

/** How many more of `from` fit on top of `onto`. */
export function roomOnStack(from: Stack, onto: Stack): number {
  if (from === onto || from.kind !== onto.kind) return 0;
  return Math.max(0, (infoOf(onto).stack ?? 1) - onto.count);
}
