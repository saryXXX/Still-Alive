import * as THREE from 'three';
import type { ItemKind } from '../../balance/items';
import type { Vec3 } from '../../physics/Physics';
import type { Builder } from '../apartment/Builder';
import { between, flat, part, pinching, staged, type Folding, type HandAt, type Hands, type Heard, type Hold, type Stance } from './folding';
import { LOOKS } from './looks';
import { PIECE, POT, cooked, levelOf, liquid, surface, type Fare } from './pot';

/** What the hands have to do for one meal. */
export interface Prep {
  fare: Fare;
  /** Everything that goes in, portion by portion. */
  used: readonly ItemKind[];
  from: 'tap' | 'bottles' | 'milk' | null;
  /** Millilitres in the pot at the end. */
  ml: number;
}
type Task = 'cut' | 'tip' | 'tin' | 'shake' | 'pour' | 'crumble' | 'knob';
interface Step { task: Task; what: ItemKind | null; from: number; to: number; /** Which of the vegetables it is. */ turn: number }
const LONG: Record<Task, number> = { cut: 2.1, tip: 1.8, tin: 3.2, shake: 1.8, pour: 2.4, crumble: 1.2, knob: 1.1 };
/** Share of what is in the pot in the end that is in it after this. */
const ADDS: Record<Task, number> = { cut: 0, tip: 0.22, tin: 1, shake: 0.2, pour: 1, crumble: 0, knob: 0 };

/** Where all of this happens: before the edge of the stove, with the worktop to the right of it. In apartment coordinates. */
export const MEAL_SPOT = { at: [9.8, 0, 1.2] as Vec3, turn: -Math.PI / 2 } as const;

const CUTS = 6, TOP = 0.905;
const BOARD: Vec3 = [0.3, TOP, -0.1], OVER: Vec3 = [-0.21, 1.15, -0.12], ON: Vec3 = [-0.391, TOP, -0.121], KNOB: Vec3 = [-0.415, 0.822, 0.04];
/** Where the mouth of a bottle is while it pours. */
const MOUTH: Vec3 = [-0.37, 1.1, -0.12];
/** The things that wait for their turn. */
const WAITS = (i: number): Vec3 => (i ? [0.435 + 0.068 * i, TOP, -0.11] : [BOARD[0] + 0.05, TOP + 0.014, BOARD[2]]);
const STANDS: Vec3 = [0.075, TOP, -0.07];
const v3 = (at: Vec3) => new THREE.Vector3(...at);
const mix = (a: Vec3, b: Vec3, k: number) => v3(a).lerp(v3(b), k);
const no = { touch: false } as const;
const UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0), AHEAD = new THREE.Vector3(0, 0, -1);
const held = (at: THREE.Vector3, hold: Hold): HandAt => ({ at, grip: 1, hold });
/** Thumb on top of a handle of the pot, fingers below it. */
/** Fingertips on what is cut, pointing away from the body and towards the knife. */
const CLAW = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, -0.75, 0.05));
const HANDLE = pinching(true, RIGHT, UP);

/** The knife points to the left, with its edge down and the hand around its handle at the middle. */
function knife(b: Builder): void {
  const blade = new THREE.Shape([[-0.05, 0.012], [-0.2, 0.01], [-0.215, 0], [-0.19, -0.014], [-0.05, -0.016]].map(([x, y]) => new THREE.Vector2(x, y)));
  b.shape('metal', '#c3c5c4', new THREE.ExtrudeGeometry(blade, { depth: 0.0016, bevelEnabled: false }), [0, 0, -0.0008]);
  b.box('wood', '#4b3325', [-0.055, -0.011, -0.008], [0.055, 0.012, 0.008], { ...no, grain: 0, round: 0.004 });
}

/** Vegetables are cut and tipped into the pot, tins and packets emptied, water poured, and the stove turned on. */
export class MealPrep implements Folding {
  readonly root = new THREE.Group();
  readonly seconds: number;
  readonly hammer = false;
  readonly heard: readonly Heard[];
  private readonly steps: Step[] = [];
  private readonly board = new THREE.Group();
  private readonly chunks: THREE.Group[][] = [];
  private readonly goods = new Map<Step, THREE.Group>();
  private readonly blade: THREE.Group;
  private readonly food: THREE.Group;
  private readonly streams = new Map<Step, THREE.Group>();
  private readonly crumbs: THREE.Group[] = [];

  constructor(make: (build: (b: Builder) => void) => THREE.Group, shape: (kind: ItemKind) => THREE.Group, private readonly prep: Prep) {
    const { fare, used, from } = prep, kinds = [...new Set(used)], plan: [Task, ItemKind | null][] = [];
    const cut = used.filter((kind) => fare.id === 'soup' && kind !== 'peas' && kind !== 'stock').slice(0, 3);
    for (const kind of cut) plan.push(['cut', kind]);
    if (cut.length) plan.push(['tip', null]);
    if (fare.id === 'tin') for (const kind of used) plan.push(['tin', kind]);
    for (const kind of kinds) if (kind === 'peas' || kind === 'oats') plan.push(['shake', kind]);
    if (from) plan.push(['pour', from === 'tap' ? 'jug' : from === 'milk' ? 'milk' : 'water']);
    if (kinds.includes('stock')) plan.push(['crumble', 'stock']);
    plan.push(['knob', null]);
    this.seconds = plan.reduce((sum, [task]) => sum + LONG[task], 0);
    let at = 0;
    for (const [task, what] of plan) { const to = at + LONG[task] / this.seconds; this.steps.push({ task, what, from: at, to, turn: this.steps.length }); at = to; }

    this.blade = make(knife);
    this.board.add(make((b) => b.box('wood', '#b98f5c', [-0.15, 0, -0.1], [0.15, 0.014, 0.1], { ...no, grain: 0, round: 0.005 })));
    this.board.visible = cut.length > 0;
    this.food = make((b) => surface(b, fare, POT.inside));
    this.root.add(this.board, this.blade, this.food);
    for (const step of this.steps) {
      const { task, what } = step;
      if (!what) continue;
      const one = new THREE.Group(), thing = shape(what);
      if (task === 'cut') {
        thing.rotation.y = Math.PI / 2;
        const pieces = Array.from({ length: CUTS }, (_, i) => make((b) => (what === 'onion' ? b.box('gloss', PIECE[what]!, [-0.012, 0, -0.005], [0.012, 0.004, 0.005], { ...no, round: 0.002 })
          : what === 'carrot' ? b.tube('gloss', PIECE[what]!, [0, 0.004, 0], 0.008, 0.0145, 0.0145, { ...no, segments: 18 }) : b.box('gloss', PIECE[what]!, [-0.012, 0, -0.011], [0.012, 0.013 + (i % 2) * 0.003, 0.011], { ...no, round: 0.003 }))));
        this.chunks.push(pieces);
        this.board.add(...pieces);
      }
      one.add(thing);
      this.goods.set(step, one);
      this.root.add(one);
      if (task === 'pour' || task === 'tin' || task === 'shake') {
        const colour = task === 'pour' ? (what === 'milk' ? '#efece1' : '#b5cdd3') : task === 'tin' ? liquid({ ...fare, of: [what] }) : cooked(PIECE[what]!, fare), wide = task === 'tin' ? 0.011 : task === 'pour' ? 0.0055 : 0.008;
        // One metre long, and hung from its upper end.
        const stream = make((b) => { if (task !== 'shake') b.tube('gloss', colour, [0, -0.5, 0], 1, wide * 0.7, wide, { ...no, segments: 12 }); else for (let i = 0; i < 90; i++) b.ball('matte', colour, [Math.sin(i * 2.4) * wide, -(i + 0.5) / 90, Math.cos(i * 1.7) * wide], [0.0034, 0.014, 0.0028]); });
        this.streams.set(step, stream);
        this.root.add(stream);
      }
      if (task === 'crumble') for (let i = 0; i < 9; i++) { const crumb = make((b) => b.ball('matte', '#8a6a33', [0, 0, 0], [0.0026, 0.0022, 0.0024])); this.crumbs.push(crumb); this.root.add(crumb); }
    }
    this.heard = this.steps.flatMap(({ task, from: a, to }): Heard[] => {
      const when = (t: number) => a + (to - a) * t;
      switch (task) {
        case 'cut': return Array.from({ length: CUTS }, (_, i): Heard => [when(0.2 + (0.72 * (i + 0.5)) / CUTS), 'chop', 0.6]);
        case 'tip': return [[when(0.52), 'transfer', 0.5], [when(0.97), 'putDown', 0.4]];
        case 'tin': return [[when(0.08), 'wedge', 0.3], [when(0.24), 'wedge', 0.25], [when(0.62), 'pour', 0.45], [when(0.97), 'putDown', 0.4]];
        case 'shake': return [[when(0.36), 'shake', 0.6], [when(0.97), 'putDown', 0.3]];
        case 'pour': return [[when(0.32), 'pour', 0.7], [when(0.97), 'putDown', 0.35]];
        case 'crumble': return [[when(0.4), 'shake', 0.25]];
        case 'knob': return [[when(0.6), 'click', 0.8]];
      }
    });
    this.pose(0);
  }

  private at(step: Step, p: number): number { return Math.max(0, Math.min(1, (p - step.from) / (step.to - step.from))); }

  /** How full the pot is, 0 to 1. */
  private filled(p: number): number {
    const tins = this.steps.filter(({ task }) => task === 'tin').length;
    let full = 0;
    for (const step of this.steps) {
      const { task } = step, t = this.at(step, p), adds = task === 'tin' ? full + 1 / tins : ADDS[task], done = task === 'tip' ? part(t, 0.5, 0.75) : task === 'tin' ? part(t, 0.62, 0.86) : part(t, 0.34, 0.8);
      if (adds > full) full += (adds - full) * done;
    }
    return full;
  }

  /** Lifts something, tips it over the pot and puts it back. Where it is, and how far it is tipped. */
  private tipping(height: number, home: Vec3, t: number): { at: THREE.Vector3; turn: number; mouth: THREE.Vector3; runs: boolean } {
    const up = part(t, 0.1, 0.3) - part(t, 0.82, 0.97), turn = 1.85 * (part(t, 0.2, 0.37) - part(t, 0.78, 0.92)), s = Math.sin(turn), c = Math.cos(turn);
    const over = new THREE.Vector3(MOUTH[0] + height * Math.sin(1.85), MOUTH[1] - height * Math.cos(1.85), MOUTH[2]);
    const at = v3(home).lerp(over, up);
    at.y += 0.1 * Math.sin(Math.PI * up) * (1 - up);
    return { at, turn, mouth: new THREE.Vector3(at.x - height * s, at.y + height * c, at.z), runs: t > 0.33 && t < 0.81 };
  }
  /** The part of a step in which a tin is emptied, after it was opened. */
  private emptying(t: number): number { return Math.max(0, (t - 0.42) / 0.58); }
  private heightOf(kind: ItemKind): number { return LOOKS[kind].size[1]; }

  /** Where the knife cuts now, along the board. */
  private edge(step: Step, t: number): { z: number; cuts: number; high: number } {
    const long = LOOKS[step.what!].size[0], along = Math.max(0, Math.min(CUTS, ((t - 0.2) / 0.72) * CUTS)), cuts = Math.min(CUTS, Math.floor(along + 0.5)), k = along % 1;
    return { z: long / 2 - (long * Math.min(CUTS - 0.6, along)) / CUTS, cuts, high: along > 0 && along < CUTS ? Math.abs(Math.cos(Math.PI * k)) : 1 };
  }

  pose(p: number): void {
    const tip = this.steps.find(({ task }) => task === 'tip'), t = tip ? this.at(tip, p) : 0, there = part(t, 0, 0.36) - part(t, 0.78, 1);
    this.board.position.copy(mix(BOARD, OVER, there));
    this.board.position.y += 0.05 * Math.sin(Math.PI * there);
    this.board.rotation.z = 0.85 * (part(t, 0.3, 0.5) - part(t, 0.76, 0.9));
    this.blade.visible = false;
    this.steps.filter(({ task }) => task === 'cut').forEach((step, i) => {
      const own = this.at(step, p), thing = this.goods.get(step)!, long = LOOKS[step.what!].size[0], { z, cuts, high } = this.edge(step, own), left = Math.max(0.001, 1 - cuts / CUTS), on = part(own, 0, 0.16);
      const lies: Vec3 = [BOARD[0] + 0.05, TOP + 0.014, BOARD[2] - (long / 2) * (1 - left)];
      thing.position.copy(mix(WAITS(i), lies, on));
      thing.position.y += 0.07 * Math.sin(Math.PI * on);
      thing.scale.z = left;
      thing.visible = cuts < CUTS;
      this.chunks[i]!.forEach((piece, k) => {
        const slides = part(t, 0.46 + 0.02 * k, 0.6 + 0.03 * k), rest = v3([-0.115 + 0.034 * (k % 3), 0.014 + 0.007 * i, -0.07 + 0.052 * i + 0.03 * Math.floor(k / 3)]);
        // From under the knife to the others.
        const fresh = Math.max(0, Math.min(1, ((own - 0.2) / 0.72) * CUTS - k - 0.5));
        piece.position.set(0.05, 0.014, long / 2 - (long * (k + 0.5)) / CUTS).lerp(rest, part(fresh, 0, 0.9));
        piece.position.x -= 0.2 * slides;
        piece.rotation.y = k * 1.3 + i;
        piece.visible = cuts > k && slides < 0.98;
      });
      if (p < step.from || p > step.to) return;
      this.blade.visible = true;
      this.blade.position.copy(this.grasped(step, own, z, high));
      this.blade.rotation.set(0, 0, 0.16 * high);
    });
    for (const [step, thing] of this.goods) {
      const { task, what } = step, own = this.at(step, p);
      if (task === 'cut') continue;
      if (task === 'crumble') {
        const at = this.pinch(own);
        thing.position.copy(at);
        thing.scale.setScalar(Math.max(0.05, 1 - part(own, 0.35, 0.85)));
        thing.visible = own < 0.85;
        this.crumbs.forEach((crumb, i) => { const f = (own * 6 + i / 9) % 1; crumb.visible = own > 0.35 && own < 0.88; crumb.position.set(at.x + 0.012 * Math.sin(i * 2.4), at.y - 0.01 - 0.14 * f * f, at.z + 0.012 * Math.cos(i * 2.4)); });
        continue;
      }
      const home = this.homeOf(step), height = this.heightOf(what!), { at, turn, mouth, runs } = this.tipping(height, home, task === 'tin' ? this.emptying(own) : own), stream = this.streams.get(step)!;
      thing.position.copy(at);
      thing.rotation.z = turn;
      // Only what is needed now or later stands there, so nothing stands inside something else.
      thing.visible = task === 'tin' || (p >= step.from && p <= step.to);
      stream.visible = runs;
      stream.position.copy(mouth);
      stream.scale.y = Math.max(0.01, mouth.y - ON[1] - this.level(p));
      if (task === 'tin' && p >= step.from && p <= step.to && own < 0.42) { this.blade.visible = true; const a = own * 15; this.blade.position.set(home[0] + 0.13 + 0.012 * Math.cos(a), TOP + height + 0.016, home[2] + 0.025 * Math.sin(a)); this.blade.rotation.set(0, 0.25 * Math.sin(a), 0.1); }
    }
    const full = this.filled(p);
    this.food.visible = full > 0.01;
    this.food.position.set(ON[0], ON[1] + this.level(p), ON[2]);
  }
  private level(p: number): number { return POT.floor + (levelOf(this.prep.ml) - POT.floor) * this.filled(p); }
  private grasped(step: Step, t: number, z: number, high: number): THREE.Vector3 { return new THREE.Vector3(BOARD[0] + 0.175, TOP + 0.034 + (Math.min(0.075, this.heightOf(step.what!)) + 0.012) * high + 0.05 * (1 - part(t, 0.02, 0.18)), BOARD[2] + z); }
  private pinch(t: number): THREE.Vector3 { return mix([STANDS[0], TOP + 0.02, STANDS[2]], [ON[0] + 0.03, 1.09, ON[2] + 0.02], part(t, 0, 0.32)); }

  hands(p: number): Hands {
    const pot = (): HandAt => held(new THREE.Vector3(ON[0] - 0.12, ON[1] + 0.09, ON[2]), { as: 'pinch', size: 0.01, turn: HANDLE });
    const tool = (at: THREE.Vector3): HandAt => { const { z } = this.blade.rotation; return held(at, { as: 'haft', size: 0.0095, along: new THREE.Vector3(-Math.cos(z), -Math.sin(z), 0) }); };
    return staged(this.steps.map((step) => [step.from, (): Hands => {
      const { task, what } = step, t = this.at(step, p);
      switch (task) {
        case 'cut': {
          const { z, high, cuts } = this.edge(step, t), at = this.grasped(step, t, z, high), long = LOOKS[what!].size[0], height = Math.min(0.07, this.heightOf(what!));
          // The fingers hold what is left of it, behind the knife.
          return [{ at: new THREE.Vector3(BOARD[0] + 0.02, TOP + 0.02 + height, BOARD[2] + Math.max(-long / 2, z - 0.06)), grip: 0.35, hold: { as: 'hook', turn: CLAW, loose: 0.25, walk: cuts + part(high, 0.3, 1) * 0.9 } }, tool(at)];
        }
        case 'tip': {
          // Thumbs on top, fingers below, at the near edge and at the right one.
          const on = (at: Vec3, left: boolean, into: THREE.Vector3): HandAt => held(v3(at).applyEuler(this.board.rotation).add(this.board.position), { as: 'pinch', size: 0.014, turn: new THREE.Quaternion().setFromEuler(this.board.rotation).multiply(pinching(left, into, UP)) });
          return [on([-0.07, 0.007, 0.088], true, AHEAD), on([0.138, 0.007, 0.03], false, RIGHT.clone().negate())];
        }
        case 'tin': {
          const height = this.heightOf(what!);
          // The left hand lets go of it when the right one takes it to the pot.
          const over = part(t, 0.4, 0.58), swap = part(t, 0.34, 0.44), a = Math.min(t, 0.42) * 15, home = this.homeOf(step);
          return [between(held(new THREE.Vector3(home[0], home[1] + height * 0.5, home[2]), { as: 'round', size: this.radius(what!), along: UP }), pot(), over), between(tool(new THREE.Vector3(home[0] + 0.13 + 0.012 * Math.cos(a), TOP + height + 0.016, home[2] + 0.025 * Math.sin(a))), this.around(step, 0.5), swap)];
        }
        case 'shake': case 'pour': return [pot(), this.around(step, 0.55)];
        case 'crumble': {
          // Rubbed to powder between the thumb and two fingers.
          const at = this.pinch(t), busy = part(t, 0.3, 0.4) - part(t, 0.85, 0.95);
          return [pot(), held(at, { as: 'pinch', size: 0.014, turn: pinching(false, new THREE.Vector3(-0.35, -0.94, 0), new THREE.Vector3(0, 0, 1)), ...(busy > 0 && { rub: t * 30 }) })];
        }
        case 'knob': {
          // Two fingers and the thumb take the knob and turn it.
          const near = part(t, 0, 0.45), turned = new THREE.Vector3(0, 0, 1), twist = -0.5 + 1.25 * part(t, 0.48, 0.78);
          return [between(pot(), held(v3(KNOB), { as: 'pinch', size: 0.02, turn: pinching(true, AHEAD, RIGHT.clone().applyAxisAngle(turned, -twist)) }), near), { ...flat(-0.08, TOP + 0.02, 0), hold: { as: 'reach', loose: 1 } }];
        }
      }
    }] as const), p, false, Math.min(0.045, 0.35 / this.seconds));
  }
  /** Where something stands before it goes to the pot. */
  private homeOf({ task, turn }: Step): Vec3 { return task === 'tin' ? [0.24, TOP, -0.06 - 0.09 * (turn % 2)] : STANDS; }
  private radius(kind: ItemKind): number { const [x, , z] = LOOKS[kind].size; return Math.min(x, z) / 2; }
  /** A hand around something that is tipped. */
  private around(step: Step, share: number): HandAt {
    const { position: at, rotation: { z } } = this.goods.get(step)!, kind = step.what!, up = this.heightOf(kind) * share, thick = this.radius(kind), along = new THREE.Vector3(-Math.sin(z), Math.cos(z), 0);
    const boxy = kind === 'milk' || kind === 'peas' || kind === 'oats', size = boxy ? Math.max(0.024, Math.min(0.037, thick)) : Math.max(0.026, Math.min(0.046, thick));
    // Packets are held by their right side, everything round in the middle.
    const aside = boxy ? LOOKS[kind].size[0] / 2 - size : thick - size;
    return held(at.clone().addScaledVector(along, up).addScaledVector(new THREE.Vector3(Math.cos(z), Math.sin(z), 0), aside), { as: boxy ? 'square' : 'round', size, along });
  }

  stance(p: number): Stance {
    const view = ({ task }: Step, t: number): Stance => {
      const board: Stance = { eye: [0.26, 1.29, 0.2], look: [0.3, 0.93, -0.1] }, pot: Stance = { eye: [-0.25, 1.42, 0.27], look: [-0.33, 0.98, -0.11] };
      const toPot = task === 'cut' ? 0 : task === 'tip' ? part(t, 0, 0.36) - 0.45 * part(t, 0.74, 1) : task === 'tin' ? part(t, 0.4, 0.56) : 1, knob = task === 'knob' ? part(t, 0, 0.45) : 0;
      const at = (a: Vec3, b: Vec3, k: number): Vec3 => mix(a, b, k).toArray();
      return { eye: at(at(board.eye, pot.eye, toPot), [-0.3, 1.32, 0.32], knob), look: at(at(board.look, pot.look, toPot), [-0.4, 0.86, 0], knob) };
    };
    const found = this.steps.findIndex(({ to }) => p <= to), i = found < 0 ? this.steps.length - 1 : found, step = this.steps[i]!, now = view(step, this.at(step, p)), k = part(this.at(step, p), 0, 0.3);
    // Only after the board is put back, and for a second tin, the eyes have to go somewhere else.
    if (!i || (step.task !== 'tin' && this.steps[i - 1]!.task !== 'tip') || k >= 1) return now;
    const last = view(this.steps[i - 1]!, 1);
    return { eye: mix(last.eye, now.eye, k).toArray(), look: mix(last.look, now.look, k).toArray() };
  }
}
