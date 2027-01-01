import type { Way } from '../flames';
import * as THREE from 'three';
import { LAYER, type Physics, type Vec3 } from '../../physics/Physics';
import type { SoundName } from '../../audio/synth';
import type { Passage, Place } from '../../audio/hearing';
import { ITEMS, type Climate } from '../../balance/items';
import { BODY, type Belongings } from '../../inventory/Belongings';
import { Store } from '../../inventory/Store';
import type { BodyState } from '../../save/RunState';
import { ItemViews } from '../items/ItemViews';
import { HOME } from '../district/layout';
import { Builder, type Colour } from './Builder';
import { Frame, type Facing, type Finish, type Shelf } from './Frame';
import { Body, Hinge, Interactable, Note, type NoteName, Tap, type ThingName, type Walker } from './interactables';
import { lit, type AnyLight, type MaterialName, type Materials } from './materials';
import { cushion, shroud } from './shapes';
import { picture } from './textures';

export const DOOR_TOP = 2.05;
export const wood = (colour: Colour): Finish => ({ material: 'wood', colour });
export const matte = (colour: Colour): Finish => ({ material: 'matte', colour });
export const gloss = (colour: Colour): Finish => ({ material: 'gloss', colour });
export const cloth = (colour: Colour): Finish => ({ material: 'cloth', colour });
export const wool = (colour: Colour): Finish => ({ material: 'wool', colour });
export const metal = (colour: Colour): Finish => ({ material: 'metal', colour });
const TRIM = '#e4dfd3', OUTSIDE = '#6f6a64';

export interface Opening { from: number; to: number; y0: number; y1: number; }
interface DoorOptions { /** 1 opens to the south or west, -1 to the north or east. Doors in a wall along X open to the north unless told otherwise, others to the west. */ into?: 1 | -1; floor?: number; colour?: Colour; material?: MaterialName; name?: ThingName; glass?: boolean; /** Builds a leaf of its own between these edges and up to this height. Otherwise it has two panels. */ leaf?: (from: number, to: number, top: number) => void; make?: (...all: ConstructorParameters<typeof Hinge>) => Hinge; }
/** Where in this site a dropped item lies, or null when it lies somewhere else. */
export type Ground = (at: Vec3) => Vec3 | null;

/** One place in the world: what stands in it, what can be used there, and everything it takes to build it. */
export abstract class Site {
  readonly things: Interactable[] = [];
  readonly items: ItemViews;
  protected readonly b: Builder;
  protected readonly lights = new THREE.Group();
  protected readonly doors: { door: Hinge; rooms: [Place, Place]; way: Omit<Way, 'open'> }[] = [];
  /** Height of the walls. */
  protected ceiling = 2.7;
  /** Called for every sound something here makes, with its place in apartment coordinates. */
  onNoise: (name: SoundName, at: Vec3, seconds?: number) => void = () => {};

  /** `origin` is where this site begins in the world. */
  constructor(physics: Physics, protected readonly materials: Materials, private readonly shine: AnyLight, protected readonly belongings: Belongings, readonly origin: Vec3, ground?: Ground) {
    this.b = new Builder(physics, materials, origin);
    this.lights.position.set(...origin);
    this.items = new ItemViews(this.b, physics, belongings, shine, (at) => this.disturb(at), ground);
  }


  /** Doors, and how far each is open. */
  /** Puts a door that stands between two places into the light of this one. */
  shineOn(leaf: THREE.Object3D): void {
    leaf.traverse((o) => { const surface = o.userData.surface as MaterialName | undefined; if (o instanceof THREE.Mesh && surface) o.material = this.materials[surface]; });
  }

  get passages(): Passage[] { return this.doors.map(({ door, rooms }) => ({ rooms, open: door.openness })); }

  /** The same doors as openings in the walls of the world, for light. */
  get ways(): Way[] { return this.doors.map(({ door, way }) => ({ ...way, open: door.openness })); }

  /** False while nobody could see it. */
  get visible(): boolean { return this.b.root.visible; }
  set visible(value: boolean) { this.b.root.visible = value; }

  /** Moves doors and drawers. */
  update(seconds: number, player: Walker): void {
    for (const thing of this.things) if (thing.update(seconds, player)) this.disturb(thing.at);
  }

  /** Something moved here. */
  protected disturb(_at: Vec3): void { /* Only the flat has shadows that follow. */ }

  /** From here to apartment coordinates, which saves and sounds use everywhere. */
  protected toFlat([x, y, z]: Vec3): Vec3 { const [a, b, c] = this.origin, [d, e, f] = HOME; return [x + a - d, y + b - e, z + c - f]; }

  private toHere([x, y, z]: Vec3): Vec3 { const [a, b, c] = this.origin, [d, e, f] = HOME; return [x - a + d, y - b + e, z - c + f]; }

  /** Every door, drawer and lamp, by id. */
  save(): Record<string, number> {
    return Object.fromEntries(this.things.flatMap(({ id, state }) => (state === null ? [] : [[id, state]])));
  }

  /** Things added to the game after the save was made keep their starting state. */
  restore(states: Record<string, number>): void {
    for (const thing of this.things) {
      const state = states[thing.id];
      if (state === undefined) continue;
      thing.state = state;
      this.disturb(thing.at);
    }
  }

  /** Places are in apartment coordinates. */
  readonly bodies: { readonly thing: Body; readonly store: Store; readonly at: Vec3; readonly turn: number }[] = [];

  /** A person under a blanket. Returns the store with their belongings. */
  addBody({ id, at: where, turn, rows }: BodyState): Store {
    const { b } = this, at = this.toHere(where);
    const store = this.belongings.addStore(new Store(id, BODY.width, rows));
    const set = (group: THREE.Group) => {
      group.position.set(...at);
      group.rotation.y = turn;
      this.b.root.add(group);
      return group;
    };
    set(b.detached(() => b.shape('wool', '#6d6a63', shroud(), [0, 0, 0])));
    const canvas = '#4d5a4a';
    const bag = set(b.detached(() => {
      b.box('wool', canvas, [0.3, 0.005, -0.62], [0.56, 0.2, -0.2], { round: 0.07, touch: false });
      b.box('wool', '#44503f', [0.29, 0.03, -0.66], [0.57, 0.21, -0.48], { round: 0.06, touch: false });
      b.box('matte', '#6b4a30', [0.42, 0.2, -0.6], [0.445, 0.208, -0.28], { round: 0.003, touch: false });
    }));
    // The bag lies there as long as nobody takes it.
    const theirs = () => store.stacks.find(({ kind }) => ITEMS[kind].worn === 'back');
    const show = () => { const seen = !!theirs(); if (seen !== bag.visible) { bag.visible = seen; this.disturb(at); } };
    this.belongings.listen((place) => { if (!place || place === id) show(); });
    show();
    const thing = this.add(new Body(id, () => {
      const found = theirs();
      return !!found && !this.belongings.pack && typeof this.belongings.wear(found.uid) === 'number';
    }));
    thing.at = at;
    const c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn)), w = 0.36 * c + 0.9 * s, d = 0.36 * s + 0.9 * c;
    b.owned({ thing }, () => b.touch([at[0] - w, at[1], at[2] - d], [at[0] + w, at[1] + 0.24, at[2] + d]));
    this.bodies.push({ thing, store, at: where, turn });
    this.disturb(at);
    return store;
  }

  dispose(): void {
    for (const group of [this.b.root, this.lights]) group.traverse((object) => {
      if (object instanceof THREE.Mesh && !object.userData.shared) object.geometry.dispose();
      if (object instanceof THREE.Light) object.dispose();
      // Pictures that were drawn for this run only.
      if (object instanceof THREE.Mesh) for (const material of [object.material].flat() as THREE.MeshStandardMaterial[]) if (material.map instanceof THREE.CanvasTexture) { material.map.dispose(); material.dispose(); }
    });
    this.items.dispose();
  }

  // ---------------------------------------------------------------- helpers

  protected add = <T extends Interactable>(thing: T): T => {
    if (this.things.some((other) => other.id === thing.id)) throw new Error(`Two things share the id ${thing.id}`);
    this.things.push(thing);
    thing.noise = (name) => this.onNoise(name, this.toFlat(thing.at));
    return thing;
  };

  /** Makes the inside of an opening thing hold items. `columns` by `rows` cells on every shelf. */
  protected storage(thing: Interactable, columns: number, rows: number, shelves: Shelf[], climate: Climate = 'room'): void {
    thing.storage = thing.id;
    this.belongings.addStore(new Store(thing.id, columns, rows * shelves.length, { shelfRows: rows, climate }));
    this.items.addShelves(thing.id, shelves);
    // Looking at an empty shelf still means looking at the cupboard, and nothing can be put down there without
    // being stored. Drawers are owned as a whole already.
    this.b.owned({ thing }, () => {
      for (const { corner: [x, y, z], across, forward, clear, part } of shelves) {
        if (part) continue;
        // A little wider than the cells, to cover the board right up to its edges.
        const wider = 1 + 0.03 / Math.hypot(...across), deeper = 1 + 0.07 / Math.hypot(...forward);
        const xs = [x + across[0] * (1 - wider), x + across[0] * wider + forward[0] * deeper];
        const zs = [z + across[1] * (1 - wider), z + across[1] * wider + forward[1] * deeper];
        this.b.touch([Math.min(...xs), y - 0.004, Math.min(...zs)], [Math.max(...xs), y + 0.003, Math.max(...zs)]);
        const back = [x, x + across[0]], side = [z, z + across[1]];
        this.b.touch([Math.min(...back) - 0.001, y, Math.min(...side) - 0.001], [Math.max(...back) + 0.001, y + clear, Math.max(...side) + 0.001]);
      }
    });
  }

  /** Water comes out at `spout` and falls `drop` metres. `reach` is the part hands can touch. */
  protected tap(id: string, spout: Vec3, drop: number, reach: [Vec3, Vec3]): void {
    const { b } = this;
    const [stream, murky] = [['#b7d0d4', '#c3d8db'], ['#b0a583', '#bdb497']].map(([falls, lands]) => b.detached(() => {
      b.tube('gloss', falls!, [spout[0], spout[1] - drop / 2, spout[2]], drop, 0.0052, 0.0036, { touch: false, segments: 12 });
      b.tube('gloss', lands!, [spout[0], spout[1] - drop + 0.001, spout[2]], 0.002, 0.018, 0.026, { touch: false, segments: 20 });
    })) as [THREE.Group, THREE.Group];
    for (const one of [stream, murky]) { one.traverse((child) => { child.castShadow = false; }); b.root.add(one); }
    const tap = this.add(new Tap(id, stream, (seconds) => this.onNoise('water', this.toFlat(spout), seconds), murky));
    tap.at = spout;
    tap.origin = b.origin;
    b.owned({ thing: tap }, () => { b.touch(...reach); });
  }

  /** The city's water stops. */
  cutWater(): void { for (const thing of this.things) if (thing instanceof Tap) thing.dry = true; }

  /** A bowl of steel let into a worktop: `from` and `to` are its corners along the wall and away from it, `y` the height of the top. */
  protected basin(f: Frame, [u0, w0]: readonly [number, number], [u1, w1]: readonly [number, number], y: number, deep = 0.17): void {
    const steel = metal('#b3b6b4'), t = 0.006, rim = 0.022, no = { touch: false } as const, low = y - deep;
    f.box(steel, [u0, low, w0], [u1, low + t, w1]);
    f.box(steel, [u0, low, w0], [u0 + t, y, w1]); f.box(steel, [u1 - t, low, w0], [u1, y, w1]);
    f.box(steel, [u0, low, w0], [u1, y, w0 + t]); f.box(steel, [u0, low, w1 - t], [u1, y, w1]);
    for (const [p, q] of [[[u0 - rim, w0 - rim], [u1 + rim, w0 + t]], [[u0 - rim, w1 - t], [u1 + rim, w1 + rim]], [[u0 - rim, w0 + t], [u0 + t, w1 - t]], [[u1 - t, w0 + t], [u1 + rim, w1 - t]]] as const) f.box(steel, [p[0], y, p[1]], [q[0], y + 0.004, q[1]], { ...no, round: 0.002 });
    const u = (u0 + u1) / 2, w = (w0 + w1) / 2;
    this.b.tube('metal', '#8b8e8c', f.at(u, low + t + 0.002, w), 0.004, 0.036, 0.036, no); this.b.tube('matte', '#1b1c1b', f.at(u, low + t + 0.0045, w), 0.002, 0.024, 0.024, no);
  }

  protected frame(x: number, z: number, facing: Facing): Frame { return new Frame(this.b, x, z, facing, this.add); }

  /** Straight wall along X or Z. `t0` to `t1` is its thickness. Colours are for its lower and higher side. */
  protected wall(along: 'x' | 'z', t0: number, t1: number, from: number, to: number, colours: [Colour | null, Colour | null], openings: Opening[] = []): void {
    const { b } = this;
    const place = (a: number, y: number, t: number): Vec3 => (along === 'x' ? [a, y, t] : [t, y, a]);
    const paint = { sides: { axis: (along === 'x' ? 2 : 0) as 0 | 2, negative: colours[0] ?? OUTSIDE, positive: colours[1] ?? OUTSIDE } };
    const piece = (a0: number, a1: number, y0: number, y1: number) => {
      if (a1 - a0 < 0.001 || y1 - y0 < 0.001) return;
      b.box('wall', TRIM, place(a0, y0, t0), place(a1, y1, t1), paint);
    };
    let at = from;
    let floorFrom = from;
    const grounded: [number, number][] = [];
    for (const opening of openings) {
      piece(at, opening.from, 0, this.ceiling);
      piece(opening.from, opening.to, 0, opening.y0);
      piece(opening.from, opening.to, opening.y1, this.ceiling);
      at = opening.to;
      if (opening.y0 > 0) continue;
      grounded.push([floorFrom, opening.from]);
      floorFrom = opening.to;
      this.casing(along, t0, t1, opening);
    }
    piece(at, to, 0, this.ceiling);
    grounded.push([floorFrom, to]);
    for (const [a0, a1] of grounded) {
      if (a1 - a0 < 0.001) continue;
      b.solid(place(a0, 0, t0), place(a1, this.ceiling, t1));
      if (colours[0]) b.box('matte', TRIM, place(a0, 0, t0 - 0.013), place(a1, 0.085, t0), { touch: false });
      if (colours[1]) b.box('matte', TRIM, place(a0, 0, t1), place(a1, 0.085, t1 + 0.013), { touch: false });
    }
  }

  /** Painted frame around a doorway. */
  protected casing(along: 'x' | 'z', t0: number, t1: number, { from, to, y1 }: Opening): void {
    const place = (a: number, y: number, t: number): Vec3 => (along === 'x' ? [a, y, t] : [t, y, a]);
    const face = 0.016, wide = 0.065;
    const strip = (a0: number, a1: number, y0: number, top: number) =>
      this.b.box('matte', TRIM, place(a0, y0, t0 - face), place(a1, top, t1 + face), { round: 0.004 });
    strip(from - wide, from + 0.012, 0, y1 + wide);
    strip(to - 0.012, to + wide, 0, y1 + wide);
    strip(from + 0.012, to - 0.012, y1 - 0.012, y1 + wide);
  }

  /** Room door. The hinge is at `to`, clear of neighbouring doors. It always opens to the same side, and never into a hallway. */
  protected door(id: string, along: 'x' | 'z', middle: number, from: number, to: number, rooms: [Place, Place], options: DoorOptions = {}): Hinge {
    const place = (a: number, y: number, t: number): Vec3 => (along === 'x' ? [a, y, t] : [t, y, a]);
    const { b } = this;
    const { floor = 0, make = (...all: ConstructorParameters<typeof Hinge>) => new Hinge(...all) } = options;
    const a0 = from + 0.015, a1 = to - 0.015, top = DOOR_TOP - 0.016, half = 0.019;
    const owner: { thing?: Interactable } = {};
    // Set in from the edge, so the thickness of the leaf does not turn into the frame.
    const pivot = a1 - 0.025;
    const part = b.part(place(pivot, floor, middle), owner, () => {
      if (options.leaf) return options.leaf(a0, a1, top);
      const colour = options.colour ?? '#d9d3c4', material = options.material ?? 'matte';
      const slab = (u0: number, u1: number, y0: number, y1: number, t: number) =>
        b.box(material, colour, place(u0, floor + y0, middle - t), place(u1, floor + y1, middle + t), { round: 0.003, grain: 1 });
      // Rails and stiles around two sunken panels.
      const w = 0.105;
      slab(a0, a0 + w, 0.008, top, half); slab(a1 - w, a1, 0.008, top, half);
      slab(a0 + w, a1 - w, 0.008, 0.2, half); slab(a0 + w, a1 - w, 0.92, 1.05, half); slab(a0 + w, a1 - w, top - w, top, half);
      slab(a0 + w, a1 - w, 0.2, 0.92, 0.008);
      if (options.glass) b.box('glass', '#b9ccd2', place(a0 + w, floor + 1.05, middle - 0.004), place(a1 - w, floor + top - w, middle + 0.004));
      else slab(a0 + w, a1 - w, 1.05, top - w, 0.008);
      for (const side of [-1, 1]) {
        const t = (d: number) => middle + side * d;
        const bar = (u0: number, u1: number, y0: number, y1: number, d0: number, d1: number) => {
          const [p, q] = side > 0 ? [t(d0), t(d1)] : [t(d1), t(d0)];
          b.box('metal', '#a19a8c', place(u0, floor + y0, p), place(u1, floor + y1, q), { round: 0.005 });
        };
        bar(a0 + 0.03, a0 + 0.075, 0.9, 1.1, half, half + 0.006);
        bar(a0 + 0.045, a0 + 0.06, 1.0, 1.015, half, half + 0.05);
        bar(a0 + 0.045, a0 + 0.17, 0.998, 1.017, half + 0.04, half + 0.056);
      }
    });
    // Blocks walking wherever the leaf is.
    const centre = (a1 - a0) / 2;
    const p = place(a1 - pivot - centre, top / 2, 0);
    const size = along === 'x' ? [centre, top / 2, half] : [half, top / 2, centre];
    const bar = b.physics.addBox([p[0] - size[0]!, 0, p[2] - size[2]!], [p[0] + size[0]!, top, p[2] + size[2]!], LAYER.walk, undefined, part.body);
    const leaf: readonly [number, number] = along === 'x' ? [a0 - pivot, 0] : [0, a0 - pivot];
    const door = make(id, options.name ?? 'door', { part, origin: b.origin, leaf, angle: 1.6 * (options.into ?? (along === 'x' ? -1 : 1)), pushes: true, bar });
    owner.thing = this.add(door);
    const [ox, oy, oz] = this.origin, start = along === 'x' ? ox : oz;
    this.doors.push({ door, rooms, way: { across: along === 'x' ? 'z' : 'x', wall: middle + (along === 'x' ? oz : ox), from: from + start, to: to + start, floor: floor + oy } });
    return door;
  }

  /** Window frame, glass and sill in a north wall. `by` is how far south of the usual place it stands. */
  protected pane([x0, x1]: readonly [number, number], [y0, y1]: readonly [number, number], by = 0): void {
    const { b } = this;
    const frame = TRIM, t = 0.05;
    const bar = (a0: number, a1: number, c0: number, c1: number) => b.box('gloss', frame, [a0, c0, by - 0.2], [a1, c1, by - 0.14], { round: 0.006 });
    bar(x0, x1, y0, y0 + t); bar(x0, x1, y1 - t, y1); bar(x0, x0 + t, y0 + t, y1 - t); bar(x1 - t, x1, y0 + t, y1 - t);
    const panes = Math.round((x1 - x0) / 0.8);
    for (let i = 1; i < panes; i++) {
      const x = x0 + ((x1 - x0) * i) / panes;
      bar(x - 0.03, x + 0.03, y0 + t, y1 - t);
    }
    b.box('glass', '#b9ccd2', [x0 + t, y0 + t, by - 0.172], [x1 - t, y1 - t, by - 0.168]);
    b.box('matte', frame, [x0 - 0.06, y0 - 0.03, by - 0.14], [x1 + 0.06, y0 + 0.004, by + 0.06], { round: 0.006 });
  }

  protected around([x, y, z]: Vec3, r: number): [Vec3, Vec3] { return [[x - r, y - r, z - r], [x + r, y + r, z + r]]; }

  protected static canDraw = typeof document !== 'undefined';

  protected printed(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void, roughness = 0.9): THREE.MeshStandardMaterial {
    const map = Site.canDraw ? picture(width, height, draw) : null;
    return lit(new THREE.MeshStandardMaterial({ map, roughness, side: THREE.DoubleSide }), this.shine);
  }

  /** Sheet of paper that can be read. */
  protected paper(id: string, name: ThingName, note: NoteName, at: Vec3, turn: Vec3, w: number, h: number, colour = '#e9e3d2'): void {
    const { b } = this;
    const material = this.printed(256, Math.round((256 * h) / w), (c) => {
      const { width, height } = c.canvas;
      c.fillStyle = colour;
      c.fillRect(0, 0, width, height);
      c.fillStyle = '#3a3733';
      c.fillRect(24, 26, width * 0.55, 13);
      // Lines too small to read from a distance. The real text appears when it is picked up.
      c.fillStyle = 'rgb(58 55 51 / 0.55)';
      for (let y = 62, i = 0; y < height - 30; y += 15, i++) if (i % 5 !== 3) c.fillRect(24, y, (width - 48) * (0.6 + 0.4 * Math.abs(Math.sin(i * 2.7))), 4);
    });
    b.mesh(new THREE.PlaneGeometry(w, h), material, at, turn);
    const thing = this.add(new Note(id, name, note));
    thing.at = at;
    const [min, max] = this.around(at, Math.max(w, h) * 0.55), flat = turn[0] !== 0;
    // Paper on the floor or a table lies flat, so doors pass over it.
    b.owned({ thing }, () => b.touch(flat ? [min[0], at[1] - 0.02, min[2]] : min, flat ? [max[0], at[1] + 0.006, max[2]] : max));
  }

  /** Framed print on a wall. */
  protected print(at: Vec3, facing: Facing, w: number, h: number, frame: Colour, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void): void {
    const f = this.frame(at[0], at[2], facing);
    f.box(wood(frame), [-w / 2 - 0.02, at[1] - h / 2 - 0.02, 0], [w / 2 + 0.02, at[1] + h / 2 + 0.02, 0.022], { round: 0.004 });
    const turn = { south: 0, north: Math.PI, east: Math.PI / 2, west: -Math.PI / 2 }[facing];
    const material = this.printed(512, Math.round((512 * h) / w), (c) => draw(c, c.canvas.width, c.canvas.height), 0.5);
    this.b.mesh(new THREE.PlaneGeometry(w, h), material, f.at(0, at[1], 0.0235), [0, turn, 0]);
  }

  protected books(f: Frame, u0: number, u1: number, y: number, w0: number, seed: number, room = 1): void {
    const colours = ['#7b3b32', '#2f4a55', '#c2a35d', '#55603f', '#d6cdb9', '#38343c', '#9c6b45', '#6c7f86', '#a8453a', '#e0d8c5'];
    let u = u0, i = seed;
    // `room` is the height up to the next board. Taller books would come out of it.
    while (u < u1 - 0.05) {
      i++;
      const r = (Math.sin(i * 91.7) + 1) / 2;
      const thick = 0.016 + r * 0.032, high = Math.min(0.17 + ((i * 37) % 10) * 0.009, room - 0.012 - ((i * 37) % 10) * 0.003), deep = 0.12 + ((i * 53) % 7) * 0.009;
      f.box(matte(colours[(i * 7) % colours.length]!), [u, y, w0], [u + thick, y + high, w0 + deep], { round: 0.003, touch: false });
      u += thick + 0.0015;
      if (i % 9 === 0) u += 0.07;
    }
  }

  protected pillow(centre: Vec3, [w, h, d]: Vec3, colour: Colour, turn: Vec3 = [0, 0, 0], material: 'cloth' | 'wool' = 'cloth'): void {
    this.b.shape(material, colour, cushion(w, h, d, 0.12, Math.round(centre[2] * 10)), centre, turn);
  }

  protected mug(x: number, y: number, z: number, colour: Colour): void {
    this.b.tube('gloss', colour, [x, y + 0.045, z], 0.09, 0.04, 0.037, { open: true, touch: false });
    this.b.tube('gloss', colour, [x, y + 0.004, z], 0.008, 0.037, 0.037, { touch: false });
    this.b.tube('matte', '#2b1a12', [x, y + 0.05, z], 0.002, 0.038, 0.038, { touch: false });
    this.b.shape('gloss', colour, new THREE.TorusGeometry(0.025, 0.006, 8, 16), [x + 0.045, y + 0.046, z]);
  }

  protected chair(x: number, z: number, turn: number, colour: Colour): void {
    const { b } = this;
    const c = Math.cos(turn), s = Math.sin(turn);
    const at = (dx: number, y: number, dz: number): Vec3 => [x + dx * c + dz * s, y, z - dx * s + dz * c];
    const part = (dx: number, y: number, dz: number, w: number, h: number, d: number) => {
      const p = at(dx, y, dz);
      b.box('wood', colour, [p[0] - w / 2, p[1] - h / 2, p[2] - d / 2], [p[0] + w / 2, p[1] + h / 2, p[2] + d / 2], { round: 0.008, turn: [0, turn, 0], touch: false });
    };
    part(0, 0.45, 0, 0.42, 0.03, 0.42);
    for (const dx of [-0.18, 0.18]) {
      part(dx, 0.215, -0.18, 0.035, 0.43, 0.035);
      part(dx, 0.45, 0.19, 0.035, 0.9, 0.035);
    }
    for (const y of [0.62, 0.74, 0.86]) part(0, y, 0.19, 0.34, 0.055, 0.018);
    b.touch([x - 0.2, 0, z - 0.2], [x + 0.2, 0.47, z + 0.2]);
    b.solid([x - 0.2, 0, z - 0.2], [x + 0.2, 0.9, z + 0.2]);
  }

  /** Soft dark areas on the floor beside walls and under furniture, for the area from (x0, z0) to (x1, z1). */
  protected contactShadows([x0, z0, x1, z1]: readonly [number, number, number, number], scale: number): THREE.Texture | null {
    if (!Site.canDraw) return null;
    const texture = picture(Math.round((x1 - x0) * scale), Math.round((z1 - z0) * scale), (c) => {
      c.fillStyle = '#fff';
      c.fillRect(0, 0, c.canvas.width, c.canvas.height);
      const shade = (blur: number, colour: string) => {
        c.filter = `blur(${blur}px)`;
        c.fillStyle = colour;
        for (const { min, max } of this.b.footprints) c.fillRect((min[0] - x0) * scale, (min[2] - z0) * scale, (max[0] - min[0]) * scale, (max[2] - min[2]) * scale);
      };
      shade(scale / 4, 'rgb(0 0 0 / 0.68)');
      shade(scale / 13, 'rgb(0 0 0 / 0.68)');
    });
    texture.colorSpace = THREE.NoColorSpace;
    return texture;
  }
}
