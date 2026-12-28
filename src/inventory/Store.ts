import { ITEMS, STALE_FROM, type Climate, type ItemInfo, type ItemKind } from '../balance/items';

/** Some of one kind of item, in one place. Plain data, so it can be saved as it is. */
export interface Stack {
  readonly uid: number;
  readonly kind: ItemKind;
  count: number;
  /** Portions left, for kinds that have them. In a pile that is the open one, and all others are full. */
  left?: number;
  /** Hours aged, counted at room temperature. */
  age?: number;
  /** It burns: the open one of the pile. Only in the hand, or where it was put down. */
  lit?: true;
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
  // Part of a pile never includes the open one.
  const gone = portions && count === stack.count ? (weight - empty) * (1 - (stack.left ?? portions) / portions) : 0;
  return weight * count - gone;
}

export interface StoreOptions {
  /** Rows on each shelf. An item never hangs over the edge of its shelf. */
  shelfRows?: number;
  climate?: Climate;
}

/** A grid that holds items: pockets, a backpack, a cupboard, a drawer. */
export class Store {
  readonly stacks: Stack[] = [];
  shelfRows: number;
  readonly climate: Climate;

  constructor(readonly id: string, public width: number, public height: number, options: StoreOptions = {}) {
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

/** Places for one thing each, whatever its size: a part of the body, or the belt. */
export class Slots extends Store {
  constructor(id: string, width: number, readonly accepts: (kind: ItemKind) => boolean) { super(id, width, 1); }

  override at(x: number, y: number): Stack | undefined { return y === 0 ? this.stacks.find((stack) => stack.x === x) : undefined; }

  override isFree(kind: ItemKind, { x, y, turned }: Spot, ignore?: Stack): boolean {
    if (!Number.isInteger(x) || x < 0 || x >= this.width || y !== 0 || turned || !this.accepts(kind)) return false;
    const there = this.at(x, 0);
    return !there || there === ignore;
  }

  override findFree(kind: ItemKind): Spot | null {
    for (let x = 0; x < this.width; x++) if (this.isFree(kind, { x, y: 0, turned: false })) return { x, y: 0, turned: false };
    return null;
  }
}

/** Every stack that an item of this kind would cover there. */
export function under(store: Store, kind: ItemKind, { x, y, turned }: Spot): Set<Stack> {
  const [w, h] = store instanceof Slots ? [1, 1] : sizeOf(kind, turned), found = new Set<Stack>();
  for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) { const there = store.at(i, j); if (there) found.add(there); }
  return found;
}

/** Somebody has begun to eat from it. */
export const isOpened = (stack: Stack): boolean => stack.left !== undefined && stack.left < infoOf(stack).portions!;
export const portionsIn = (stack: Stack): number => { const { portions = 1 } = infoOf(stack); return (stack.count - 1) * portions + (stack.left ?? portions); };
/** The same as parts of something that is made: nails and strips of tape one by one, a tool as a whole however worn it is. */
export const unitsIn = (stack: Stack): number => (infoOf(stack).wears ? stack.count : portionsIn(stack));

/** How many more of `from` fit on top of `onto`. Only one of a pile can be open. */
export function roomOnStack(from: Stack, onto: Stack): number {
  if (from === onto || from.kind !== onto.kind) return 0;
  return Math.max(0, Math.min((infoOf(onto).stack ?? 1) - onto.count, isOpened(from) && isOpened(onto) ? from.count - 1 : Infinity));
}
