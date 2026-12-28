import type { Vec3 } from '../../physics/Physics';
import type { Builder, Colour, Part } from './Builder';
import { Hinge, Slide, type Interactable, type ThingName } from './interactables';
import type { MaterialName } from './materials';

type BoxOptions = Parameters<Builder['box']>[4];
export interface Finish { material: MaterialName; colour: Colour; }

/** Which way the front of a piece of furniture points. South is positive Z. */
export type Facing = 'north' | 'south' | 'east' | 'west';

/** A flat place inside furniture where items stand. Seen from the front, columns run left to right and rows back to front. */
export interface Shelf {
  /** Back left corner. */
  corner: Vec3;
  /** From the left side to the right, and from the back to the front. */
  across: readonly [number, number];
  forward: readonly [number, number];
  /** Free height above it. */
  clear: number;
  part: Part | null;
}
const AXES: Record<Facing, { u: readonly [number, number]; w: readonly [number, number] }> = {
  south: { u: [1, 0], w: [0, 1] },
  north: { u: [1, 0], w: [0, -1] },
  east: { u: [0, 1], w: [1, 0] },
  west: { u: [0, 1], w: [-1, 0] },
};

/** Opening angle that leaves room for the handle next to a wall. */
export const BESIDE_WALL = 1.48;

/**
 * Local coordinates for furniture against a wall:
 * u runs along the wall, y goes up, w goes from the wall out into the room.
 */
export class Frame {
  private readonly axes: (typeof AXES)[Facing];

  constructor(
    readonly b: Builder, private readonly x: number, private readonly z: number, facing: Facing,
    private readonly add: (thing: Interactable) => void,
  ) { this.axes = AXES[facing]; }

  at(u: number, y: number, w: number): Vec3 {
    const { u: U, w: W } = this.axes;
    return [this.x + U[0] * u + W[0] * w, y, this.z + U[1] * u + W[1] * w];
  }

  private corners(p: Vec3, q: Vec3): [Vec3, Vec3] {
    const a = this.at(...p), b = this.at(...q);
    return [[Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])], [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])]];
  }

  box(finish: Finish, p: Vec3, q: Vec3, options?: BoxOptions): void { this.b.box(finish.material, finish.colour, ...this.corners(p, q), options); }
  shelf([u0, y, w0]: Vec3, [u1, w1]: readonly [number, number], clear: number, part: Part | null = null): Shelf {
    // Seen from the front, u runs to the left on north and east fronts.
    const { u: U, w: W } = this.axes;
    const flipped = U[0] * W[1] - U[1] * W[0] < 0;
    const [left, right] = flipped ? [u1, u0] : [u0, u1];
    return { corner: this.at(left, y, w0), across: [U[0] * (right - left), U[1] * (right - left)], forward: [W[0] * (w1 - w0), W[1] * (w1 - w0)], clear, part };
  }
  touch(p: Vec3, q: Vec3): ReturnType<Builder['touch']> { return this.b.touch(...this.corners(p, q)); }
  solid(p: Vec3, q: Vec3): void { this.b.solid(...this.corners(p, q)); }

  /** Open-fronted box with real sides, so its inside can be seen and reached. */
  carcass(finish: Finish, [u0, y0]: readonly [number, number], [u1, y1]: readonly [number, number], depth: number, shelves: number[] = [], top = true): void {
    const t = 0.018;
    this.box(finish, [u0, y0, 0], [u1, y1, 0.012]);
    this.box(finish, [u0, y0, 0.012], [u0 + t, y1, depth]);
    this.box(finish, [u1 - t, y0, 0.012], [u1, y1, depth]);
    this.box(finish, [u0 + t, y0, 0.012], [u1 - t, y0 + t, depth]);
    if (top) this.box(finish, [u0 + t, y1 - t, 0.012], [u1 - t, y1, depth]);
    for (const y of shelves) this.box(finish, [u0 + t, y, 0.012], [u1 - t, y + 0.016, depth - 0.03]);
  }

  /**
   * Cupboard door. `hinge` is the side it turns on, as seen along u. It turns on its front edge,
   * so an open door stays clear of its neighbour. Beside a wall or a deeper neighbour, use `BESIDE_WALL`.
   */
  door(id: string, name: ThingName, finish: Finish, [u0, y0]: readonly [number, number], [u1, y1]: readonly [number, number], depth: number,
    options: { hinge?: 'start' | 'end'; thick?: number; angle?: number; pushes?: boolean; handle?: Finish; round?: number; extra?: () => void } = {}): Hinge {
    const { hinge = 'start', thick = 0.02, angle = 1.75, pushes = false, handle = { material: 'metal', colour: '#8f918f' } } = options;
    const start = hinge === 'start';
    const U = this.axes.u, W = this.axes.w;
    const sign = start ? 1 : -1;
    const leaf = [U[0] * (u1 - u0) * sign, U[1] * (u1 - u0) * sign] as const;
    const turn = Math.sign(leaf[1] * W[0] - leaf[0] * W[1]) * angle;
    const owner: { thing?: Hinge } = {};
    const g = 0.002;
    const part = this.b.part(this.at(start ? u0 : u1, y0, depth + thick), owner, () => {
      this.box(finish, [u0 + g, y0 + g, depth], [u1 - g, y1 - g, depth + thick], { grain: 1, round: options.round ?? 0.003 });
      const h = start ? u1 - 0.045 : u0 + 0.045;
      const top = y0 > 1 ? y0 + 0.17 : y1 - 0.05;
      this.box(handle, [h - 0.006, top - 0.13, depth + thick + 0.018], [h + 0.006, top, depth + thick + 0.028], { round: 0.004 });
      for (const y of [top - 0.12, top - 0.014]) this.box(handle, [h - 0.004, y, depth + thick], [h + 0.004, y + 0.008, depth + thick + 0.02], { touch: false });
      options.extra?.();
    });
    return this.adopt(owner, new Hinge(id, name, { part, origin: this.b.origin, leaf, angle: turn, pushes }));
  }

  drawer(id: string, finish: Finish, inside: Finish, [u0, y0]: readonly [number, number], [u1, y1]: readonly [number, number], depth: number,
    options: { travel?: number; handle?: Finish; contents?: (floor: number) => void } = {}): Slide {
    const { travel = 0.32, handle = { material: 'metal', colour: '#8f918f' } } = options;
    const owner: { thing?: Slide } = {};
    const g = 0.003, top = y1 - Math.min(0.05, (y1 - y0) * 0.25), t = 0.012;
    const part: Part = this.b.part(this.at(u0, y0, depth), owner, () => {
      this.box(finish, [u0 + g, y0 + g, depth], [u1 - g, y1 - g, depth + 0.02], { round: 0.003 });
      const mid = (u0 + u1) / 2, y = (y0 + y1) / 2 + 0.02;
      this.box(handle, [mid - 0.065, y, depth + 0.038], [mid + 0.065, y + 0.012, depth + 0.048], { round: 0.004 });
      for (const u of [mid - 0.055, mid + 0.047]) this.box(handle, [u, y + 0.002, depth + 0.02], [u + 0.008, y + 0.01, depth + 0.04], { touch: false });
      const a = u0 + 0.026, b = u1 - 0.026, back = 0.05;
      this.box(inside, [a, y0 + 0.025, back], [b, y0 + 0.035, depth]);
      this.box(inside, [a, y0 + 0.025, back], [a + t, top, depth]);
      this.box(inside, [b - t, y0 + 0.025, back], [b, top, depth]);
      this.box(inside, [a, y0 + 0.025, back], [b, top, back + t]);
      options.contents?.(y0 + 0.036);
    });
    const W = this.axes.w;
    return this.adopt(owner, new Slide(id, 'drawer', part, this.b.origin, [W[0] * travel, 0, W[1] * travel]));
  }

  /** Runs `build` as one moving piece and registers what `create` makes from it. */
  mover<T extends Interactable>(pivot: Vec3, build: () => void, create: (part: Part) => T): T {
    const owner: { thing?: T } = {};
    const part = this.b.part(this.at(...pivot), owner, build);
    return this.adopt(owner, create(part));
  }

  direction(u: number, w: number): readonly [number, number] {
    const { u: U, w: W } = this.axes;
    return [U[0] * u + W[0] * w, U[1] * u + W[1] * w];
  }

  private adopt<T extends Interactable>(owner: { thing?: T }, thing: T): T {
    owner.thing = thing;
    this.add(thing);
    return thing;
  }
}
