import * as THREE from 'three';
import { CUTTABLE, recipeOf } from '../../balance/cooking';
import { ITEMS, type ItemKind } from '../../balance/items';
import type { Vec3 } from '../../physics/Physics';
import type { Builder } from '../apartment/Builder';
import { between, flat, part, pinching, staged, type Folding, type HandAt, type Hands, type Heard, type Hold, type Stance } from './folding';
import { LOOKS } from './looks';
import { PAN, PIECE, POT, cooked, levelIn, liquid, surface, type Fare } from './pot';

/** What the hands have to do for one meal. */
export interface Prep {
  fare: Fare;
  /** Everything that goes in, portion by portion. */
  used: readonly ItemKind[];
  from: 'tap' | 'bottles' | 'milk' | null;
  /** Millilitres in the pot at the end. */
  ml: number;
  /** What it is cooked on, when that is not the stove at home. */
  on?: {
    /** How high the pot stands above the ground or the table around it. */
    rise: number;
    /** From the middle of the pot to the knob, or null for a fire. */
    knob: Vec3 | null;
    /** On the ground, where the player kneels. */
    low: boolean;
  };
  /** The pot is not there yet: both hands put it down first. */
  brings?: boolean;
  /** Something empty stands in its place: it is taken away before that. */
  clears?: ItemKind | null;
}
type Task = 'clear' | 'set' | 'cut' | 'tip' | 'tin' | 'shake' | 'pour' | 'crumble' | 'knob';
interface Step { task: Task; what: ItemKind | null; from: number; to: number; /** Which of the vegetables it is. */ turn: number }
const LONG: Record<Task, number> = { clear: 1.7, set: 2, cut: 3, tip: 3.8, tin: 3.9, shake: 2.1, pour: 2.6, crumble: 1.5, knob: 1.2 };
/** How much of what is in the pot in the end comes from this, compared with the others. */
const ADDS: Record<Task, number> = { clear: 0, set: 0, cut: 0, tip: 1, tin: 1.5, shake: 1, pour: 4, crumble: 0, knob: 0 };

/** Where all of this happens: before the edge of the stove, with the worktop to the right of it. In apartment coordinates. */
export const MEAL_SPOT = { at: [9.8, 0, 1.2] as Vec3, turn: -Math.PI / 2 } as const;

const CUTS = 6, TOP = 0.905;
/** For cooking anywhere else, in metres from the pot at the height of what it all stands on: the corners of the work surface, and the head. */
export const MEAL_ROOM = { top: TOP, left: 0.4, right: 0.96, back: -0.28, front: 0.2, eye: [0.33, 0.36] } as const;
/** Where the pot is when the hands have just taken it out. */
const FETCHED: Vec3 = [-0.2, TOP + 0.16, 0.2], PAN_FETCHED: Vec3 = [-0.12, TOP + 0.15, 0.06];
const BOARD: Vec3 = [0.3, TOP, -0.1], OVER: Vec3 = [-0.21, 1.15, -0.12], ON: Vec3 = [-0.391, TOP, -0.121], KNOB: Vec3 = [-0.415, 0.822, 0.04];
/** Where the pot stands in all of this. */
export const MEAL_POT: readonly [number, number] = [ON[0], ON[2]];
/** Where the mouth of a bottle is while it pours. */
const MOUTH: Vec3 = [-0.37, 1.1, -0.12];
/** The vegetables wait behind the board, everything else to the left of it. */
const WAITS = (i: number): Vec3 => [0.34 + 0.072 * i, TOP, -0.275 - 0.03 * i];
const STANDS: Vec3 = [0.055, TOP, -0.28], NEARER: Vec3 = [0.07, TOP, -0.15], LAST: Vec3 = [0.085, TOP, -0.05];
/** Tins and packets, while there is a board: to the left of it, and behind it. */
const ASIDE: readonly Vec3[] = [NEARER, [-0.058, TOP, -0.22], [0.45, TOP, -0.275], [0.575, TOP, -0.275]];
/** The same without a board: all of them in front. */
const FREE: readonly Vec3[] = [NEARER, [-0.058, TOP, -0.22], [0.2, TOP, -0.17], [0.19, TOP, -0.28]];
/** Held by the side, as they are flat. */
const FLAT: readonly ItemKind[] = ['milk', 'peas', 'oats', 'rice', 'pasta', 'lentils', 'jerky'];
/** The knife points ahead and to the left, as it does when the forearm comes from the right side of the body. */
const YAW = 0.6, POINTS = new THREE.Vector3(-Math.cos(YAW), 0, -Math.sin(YAW));
/** Vegetables lie across it. Cutting begins at the right end, and this points to the left one, where the other hand is. */
const ACROSS = new THREE.Vector3(-Math.sin(YAW), 0, Math.cos(YAW));
const PLACE: Vec3 = [BOARD[0] - 0.02, TOP + 0.014, BOARD[2] + 0.02];
/** The moments of cutting: something is taken, carried, cut, and the pieces pushed aside. */
const TAKE = 0.14, SET = 0.25, CUT = 0.28, DONE = 0.79, BEFORE = 0.84, AFTER = 0.95;
/** Where the pieces are pushed to, from the middle of the vegetable. */
const PILE = -0.082;
/** Where the knife is, how it is turned, and whether it lies on its side. */
interface Knife { at: THREE.Vector3; yaw: number; tilt: number; flat: number }
const REST: Knife = { at: new THREE.Vector3(0.555, TOP + 0.009, -0.03), yaw: -1.2, tilt: 0, flat: Math.PI / 2 };
/** Out of the way of the other arm, while that takes the next vegetable. */
const CLEAR: Knife = { at: new THREE.Vector3(0.5, TOP + 0.08, 0), yaw: -1, tilt: 0, flat: 0 };
const moved = (a: Knife, b: Knife, k: number, over = 0.04): Knife => ({ at: a.at.clone().lerp(b.at, k).add(new THREE.Vector3(0, over * Math.sin(Math.PI * k), 0)), yaw: a.yaw + (b.yaw - a.yaw) * k, tilt: a.tilt + (b.tilt - a.tilt) * k, flat: a.flat + (b.flat - a.flat) * k });
const v3 = (at: Vec3) => new THREE.Vector3(...at);
const mix = (a: Vec3, b: Vec3, k: number) => v3(a).lerp(v3(b), k);
const no = { touch: false } as const;
const UP = new THREE.Vector3(0, 1, 0);
const held = (at: THREE.Vector3, hold: Hold): HandAt => ({ at, grip: 1, hold });
/** Thumb and fingers reach in a level direction, `right` of straight ahead, with the thumb rolled from the top. These directions keep the wrist straight. */
function towards(left: boolean, right: number, roll: number): THREE.Quaternion {
  const into = new THREE.Vector3(Math.sin(right), 0, -Math.cos(right));
  return pinching(left, into, UP.clone().applyAxisAngle(into, roll));
}
/** Thumb on top of a handle of the pot, fingers below it. */
/** The handle of the pan points to the left and to the body. From the middle of the bowl to where it is held, and the way back. */
const PAN_HANDLE = new THREE.Vector3(-Math.SQRT1_2, 0, Math.SQRT1_2), PAN_HELD = PAN_HANDLE.clone().multiplyScalar(PAN.ahead + 0.11).setY(0.04), TO_BOWL = PAN_HANDLE.clone().negate();
const HANDLE = towards(true, 0.8, 0.9), HANDLE_RIGHT = towards(false, -0.8, -0.9);
/** Across a vegetable, thumb towards the knife. */
const OVERHAND = new THREE.Vector3(Math.cos(0.3), 0, Math.sin(0.3));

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
  /** What is in the pot after each thing that goes in. */
  private readonly foods: { step: Step; group: THREE.Group }[] = [];
  private readonly streams = new Map<Step, THREE.Group>();
  private readonly crumbs: THREE.Group[] = [];
  private readonly pots = new Map<Step, THREE.Group>();
  private readonly vessel: 'pot' | 'pan';
  private readonly homes = new Map<Step, Vec3>();
  /** The middle of the pot, where things are tipped into it, and the knob. */
  private readonly on: Vec3; private readonly over_: Vec3; private readonly mouth: Vec3; private readonly knob: Vec3 | null;

  constructor(make: (build: (b: Builder) => void) => THREE.Group, shape: (kind: ItemKind) => THREE.Group, private readonly prep: Prep) {
    const rise = prep.on?.rise ?? 0, up = ([x, y, z]: Vec3): Vec3 => [x, y + rise, z], knob = prep.on?.knob;
    this.on = up(ON); this.over_ = up(OVER); this.mouth = up(MOUTH);
    this.knob = !prep.on ? KNOB : knob ? [this.on[0] + knob[0], this.on[1] + knob[1], this.on[2] + knob[2]] : null;
    const { fare, used, from } = prep, kinds = [...new Set(used)], plan: [Task, ItemKind | null][] = [];
    this.vessel = recipeOf(fare.id).fries ? 'pan' : 'pot';
    // One of each first, then more of the same.
    const all = used.filter((kind) => CUTTABLE.includes(kind)), cut = [...new Set(all), ...all.filter((kind, i) => all.indexOf(kind) !== i)].slice(0, 3);
    const tins = (fare.id === 'tin' ? used : kinds).filter((kind) => ITEMS[kind].tin);
    if (prep.clears) plan.push(['clear', null]);
    if (prep.brings) plan.push(['set', null]);
    for (const kind of cut) plan.push(['cut', kind]);
    if (cut.length) plan.push(['tip', null]);
    for (const kind of tins) plan.push(['tin', kind]);
    for (const kind of kinds) if (kind !== 'milk' && FLAT.includes(kind)) plan.push(['shake', kind]);
    if (from) plan.push(['pour', from === 'tap' ? 'jug' : from === 'milk' ? 'milk' : 'water']);
    if (kinds.includes('stock')) plan.push(['crumble', 'stock']);
    if (this.knob) plan.push(['knob', null]);
    let free = 0, tin = 0, at = 0;
    const jobs = plan.map(([task, what]) => {
      const home = task === 'tin' ? (cut.length ? ASIDE[free++ % ASIDE.length]! : ([0.27, TOP, -0.09 - 0.1 * (tin++ % 2)] as Vec3)) : task === 'shake' ? (cut.length ? ASIDE : FREE)[free++ % ASIDE.length]! : null;
      // What stands far away takes longer, and so does putting the knife down for it.
      return { task, what, home, long: LONG[task] + (home && home[0] > 0.3 ? 1.2 : home && cut.length ? 0.4 : 0) };
    });
    this.seconds = jobs.reduce((sum, { long }) => sum + long, 0);
    for (const { task, what, home, long } of jobs) {
      const step: Step = { task, what, from: at, to: at + long / this.seconds, turn: this.steps.length };
      this.steps.push(step);
      if (home) this.homes.set(step, home);
      at = step.to;
    }

    this.blade = make(knife);
    this.board.add(make((b) => b.box('wood', '#b98f5c', [-0.15, 0, -0.1], [0.15, 0.014, 0.1], { ...no, grain: 0, round: 0.005 })));
    this.board.visible = cut.length > 0;
    this.root.add(this.board, this.blade);
    const inIt: ItemKind[] = [];
    let wet = this.vessel === 'pan' || fare.id === 'porridge';
    for (const step of this.steps) {
      const { task, what } = step;
      if (task === 'clear' || (task === 'set' && prep.brings)) { const one = this.standing(shape, task === 'set' ? this.vessel : prep.clears!); this.pots.set(step, one); this.root.add(one); }
      if (!ADDS[task]) continue;
      inIt.push(...(task === 'tip' ? cut : task === 'pour' ? [] : [what!]));
      wet ||= task === 'tin' || task === 'pour';
      const now = [...new Set(inIt)], damp = wet, group = make((b) => surface(b, { ...fare, of: now }, this.vessel === 'pan' ? PAN.inside : POT.inside, 0, damp));
      this.foods.push({ step, group });
      this.root.add(group);
    }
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
        const colour = task === 'pour' ? (what === 'milk' ? '#efece1' : '#b5cdd3') : task === 'tin' ? liquid({ id: 'tin', of: [what], state: 'raw' }) : cooked(PIECE[what]!, fare), wide = task === 'tin' ? 0.011 : task === 'pour' ? 0.0055 : 0.008;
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
        case 'clear': return [[when(0.24), 'transfer', 0.3]];
        case 'set': return [[when(0.8), 'putDown', 0.5]];
        case 'cut': return Array.from({ length: CUTS }, (_, i): Heard => [when(CUT + ((DONE - CUT) * (i + 0.5)) / CUTS), 'chop', 0.6]);
        case 'tip': return [[when(0.12), 'putDown', 0.2], [when(0.52), 'transfer', 0.5], [when(0.92), 'putDown', 0.4]];
        case 'tin': return [[when(0.2), 'wedge', 0.3], [when(0.32), 'wedge', 0.25], [when(0.66), 'pour', 0.45], [when(0.97), 'putDown', 0.4]];
        case 'shake': return [[when(0.4), 'shake', 0.6], [when(0.97), 'putDown', 0.3]];
        case 'pour': return [[when(0.37), 'pour', 0.7], [when(0.97), 'putDown', 0.35]];
        case 'crumble': return [[when(0.4), 'shake', 0.25]];
        case 'knob': return [[when(0.6), 'click', 0.8]];
      }
    });
    this.pose(0);
  }

  private at(step: Step, p: number): number { return Math.max(0, Math.min(1, (p - step.from) / (step.to - step.from))); }

  /** A pot, or a pan the way it is held, with the middle of the bowl at the middle. */
  private standing(shape: (kind: ItemKind) => THREE.Group, kind: ItemKind): THREE.Group {
    const group = new THREE.Group(), thing = shape(kind);
    if (kind === 'pan') { thing.position.z = -PAN.ahead; group.rotation.y = Math.PI * 0.75; }
    group.userData.pan = kind === 'pan';
    group.add(thing);
    return group;
  }
  /** How much of this step has gone into the pot, 0 to 1. */
  private inside(step: Step, p: number): number { const t = this.at(step, p); return step.task === 'tip' ? part(t, 0.52, 0.72) : part(this.flow(step, t), 0.34, 0.8); }
  /** How full the pot is, 0 to 1. */
  private filled(p: number): number {
    let full = 0, all = 0;
    for (const step of this.steps) { full += ADDS[step.task] * this.inside(step, p); all += ADDS[step.task]; }
    return all ? full / all : 0;
  }

  /** Lifts something, tips it over the pot and puts it back. Where it is, and how far it is tipped. */
  private tipping(height: number, home: Vec3, t: number): { at: THREE.Vector3; turn: number; mouth: THREE.Vector3; runs: boolean } {
    const up = part(t, 0.1, 0.3) - part(t, 0.82, 0.97), turn = 1.85 * (part(t, 0.2, 0.37) - part(t, 0.78, 0.92)), s = Math.sin(turn), c = Math.cos(turn);
    const over = new THREE.Vector3(this.mouth[0] + height * Math.sin(1.85), this.mouth[1] - height * Math.cos(1.85), this.mouth[2]);
    const at = v3(home).lerp(over, up);
    at.y += 0.1 * Math.sin(Math.PI * up) * (1 - up);
    return { at, turn, mouth: new THREE.Vector3(at.x - height * s, at.y + height * c, at.z), runs: t > 0.33 && t < 0.81 };
  }
  /** The part of a step in which something is lifted and emptied: after the hand has it, and a tin is open. */
  private flow({ task }: Step, t: number): number { const from = task === 'tin' ? 0.5 : 0.09; return Math.max(0, (t - from) / (1 - from)); }
  private heightOf(kind: ItemKind): number { return LOOKS[kind].size[1]; }

  /** Where the knife cuts now, along what is cut, and how high it is: 1 above it, 0 on the board. */
  private edge(step: Step, t: number): { s: number; cuts: number; high: number } {
    const long = LOOKS[step.what!].size[0], along = Math.max(0, Math.min(CUTS, ((t - CUT) / (DONE - CUT)) * CUTS)), cuts = Math.min(CUTS, Math.floor(along + 0.5));
    // It goes on to the next slice while it is up.
    const slice = Math.floor(along) + part(along % 1, 0, 0.35);
    return { s: long * (Math.min(CUTS - 0.45, slice) / CUTS - 0.5), cuts, high: along > 0 && along < CUTS ? Math.abs(Math.cos(Math.PI * along)) : 1 };
  }
  /** The knife over the board, its handle in the hand. */
  private over(step: Step, s: number, high: number): Knife {
    const at = v3(PLACE).addScaledVector(ACROSS, s).addScaledVector(POINTS, -0.125);
    at.y = TOP + 0.032 + (Math.min(0.075, this.heightOf(step.what!)) + 0.014) * high;
    return { at, yaw: -YAW, tilt: 0.16 * high, flat: 0 };
  }
  private knifeAt(p: number): Knife {
    const i = this.steps.findIndex(({ to }) => p < to), step = this.steps[i];
    if (!step) return REST;
    const t = this.at(step, p), before = this.steps[i - 1];
    if (step.task === 'cut') {
      const { s, high } = this.edge(step, t), half = LOOKS[step.what!].size[0] / 2 + 0.014, last = this.edge(step, DONE).s;
      if (t < CUT) return moved(before?.task === 'cut' ? moved(this.over(before, PILE, 1), CLEAR, part(t, 0, 0.1), 0) : REST, this.over(step, s, 1), part(t, 0.15, CUT));
      if (t < DONE) return this.over(step, s, high);
      if (t < BEFORE) { const k = part(t, DONE, BEFORE); return this.over(step, last + (half - last) * part(k, 0, 0.7), 1 - part(k, 0.35, 1)); }
      return this.over(step, half + (PILE - half) * part(t, BEFORE, AFTER), part(t, AFTER, 1));
    }
    if (step.task === 'tip') return before ? moved(this.over(before, PILE, 1), REST, part(t, 0, 0.13)) : REST;
    if (step.task === 'tin') {
      // Its point goes around the lid, and in at every push.
      const [x, y, z] = this.homeOf(step), turned = (part(t, 0.2, 0.42)) * 7, tilt = 0.42 + 0.1 * Math.sin(t * 60) * (part(t, 0.2, 0.24) - part(t, 0.38, 0.42)), r = Math.max(0.01, this.radius(step.what!) - 0.008);
      const point = new THREE.Vector3(x + r * Math.cos(turned), y + this.heightOf(step.what!), z + r * Math.sin(turned));
      const open: Knife = { at: point.addScaledVector(POINTS, -0.2 * Math.cos(tilt)).add(new THREE.Vector3(0, 0.2 * Math.sin(tilt), 0)), yaw: -YAW, tilt, flat: 0 };
      return moved(REST, open, part(t, 0.08, 0.2) - part(t, 0.42, 0.485));
    }
    return REST;
  }
  /** Where a vegetable is: it waits, is carried by the hand, and lies on the board. */
  private carried(i: number, t: number): THREE.Vector3 {
    const k = part(t, TAKE, SET), at = mix(WAITS(i), PLACE, k);
    at.y += 0.06 * Math.sin(Math.PI * k);
    return at;
  }

  pose(p: number): void {
    const tip = this.steps.find(({ task }) => task === 'tip'), t = tip ? this.at(tip, p) : 0, there = part(t, 0.22, 0.45) - part(t, 0.74, 0.95), aside = part(there, 0.25, 1);
    // Up first, then across: a packet may stand between the board and the pot.
    const lift = this.homes.size ? 0.25 : 0.1;
    this.board.position.copy(mix(BOARD, this.over_, aside));
    this.board.position.y = BOARD[1] + lift * part(there, 0, 0.3) + (this.over_[1] - BOARD[1] - lift) * part(aside, 0.1, 0.9);
    const leans = 0.85 * (part(t, 0.4, 0.52) - part(t, 0.7, 0.8));
    this.board.rotation.z = leans;
    const { at: lies, yaw, tilt, flat: side } = this.knifeAt(p);
    this.blade.visible = this.steps.some(({ task }) => task === 'cut' || task === 'tin');
    this.blade.position.copy(lies);
    this.blade.rotation.set(side, yaw, tilt, 'YXZ');
    this.steps.filter(({ task }) => task === 'cut').forEach((step, i) => {
      const own = this.at(step, p), thing = this.goods.get(step)!, long = LOOKS[step.what!].size[0], { cuts } = this.edge(step, own), left = Math.max(0.001, 1 - cuts / CUTS);
      thing.position.copy(this.carried(i, own)).addScaledVector(ACROSS, (long / 2) * (1 - left));
      thing.rotation.y = -YAW;
      thing.scale.z = left;
      thing.visible = cuts < CUTS;
      // The knife pushes the pieces together and aside.
      const half = long / 2 + 0.014, push = own < BEFORE ? half : half + (PILE - half) * part(own, BEFORE, AFTER), off = 0.041 * (i - 1);
      this.chunks[i]!.forEach((piece, k) => {
        const slides = part(t, 0.46 + 0.012 * k, 0.58 + 0.015 * k), falls = Math.max(0, Math.min(1, (t - 0.55 - 0.018 * k) / 0.09));
        const fresh = Math.max(0, Math.min(1, ((own - CUT) / (DONE - CUT)) * CUTS - k - 0.5)), swept = part(own, BEFORE, AFTER);
        const s = Math.min(long * ((k + 0.5) / CUTS - 0.5), push - 0.013 - 0.018 * Math.floor((CUTS - 1 - k) / 2)), aside = (k % 2 ? 0.0095 : -0.0095) * Math.max(0.6 * part(fresh, 0, 0.8), swept) + off * swept;
        piece.position.set(PLACE[0] - BOARD[0], 0.014 + 0.0007 * k, PLACE[2] - BOARD[2]).addScaledVector(ACROSS, s).addScaledVector(POINTS, aside);
        piece.position.x += (-0.16 - piece.position.x) * slides;
        // Off the edge it falls straight down, however the board leans.
        const down = 0.13 * falls * falls;
        piece.position.x -= Math.sin(leans) * down;
        piece.position.y -= Math.cos(leans) * down;
        piece.rotation.y = -YAW + 0.25 * Math.sin(k * 2.3 + i) * part(fresh, 0, 1) + 0.5 * Math.sin(k * 3.1) * swept;
        piece.visible = cuts > k && falls < 1;
      });
    });
    for (const [step, thing] of this.goods) {
      const { task, what } = step, own = this.at(step, p);
      if (task === 'cut') continue;
      if (task === 'crumble') {
        const at = this.pinch(own);
        thing.position.copy(at);
        thing.scale.setScalar(Math.max(0.05, 1 - part(own, 0.42, 0.85)));
        thing.visible = own < 0.85;
        this.crumbs.forEach((crumb, i) => { const f = (own * 6 + i / 9) % 1; crumb.visible = own > 0.42 && own < 0.88; crumb.position.set(at.x + 0.012 * Math.sin(i * 2.4), at.y - 0.01 - 0.14 * f * f, at.z + 0.012 * Math.cos(i * 2.4)); });
        continue;
      }
      const home = this.homeOf(step), height = this.heightOf(what!), { at, turn, mouth, runs } = this.tipping(height, home, this.flow(step, own)), stream = this.streams.get(step)!;
      thing.position.copy(at);
      thing.rotation.z = turn;
      stream.visible = runs;
      stream.position.copy(mouth);
      stream.scale.y = Math.max(0.01, mouth.y - this.on[1] - this.level(p));
    }
    for (const [step, pot] of this.pots) {
      const t = this.at(step, p), away = step.task === 'clear';
      pot.position.copy(this.carriedPot(away ? 1 - part(t, 0.22, 0.95) : part(t, 0.2, 0.82), pot.userData.pan === true));
      pot.visible = away ? p < step.to : p >= step.from;
    }
    const full = this.filled(p), now = this.foods.filter(({ step }) => this.inside(step, p) > 0.01).at(-1);
    for (const one of this.foods) { one.group.visible = one === now; one.group.position.set(this.on[0], this.on[1] + this.level(p, full), this.on[2]); }
  }
  /** Over the edge first, then down. */
  private carriedPot(k: number, pan: boolean): THREE.Vector3 {
    const at = mix(pan ? PAN_FETCHED : FETCHED, this.on, k);
    at.y += 0.12 * Math.sin(Math.PI * k) * (1 - 0.4 * k);
    return at;
  }
  private level(p: number, full = this.filled(p)): number { const { floor } = this.vessel === 'pan' ? PAN : POT; return floor + (levelIn(this.vessel, this.prep.ml) - floor) * full; }
  private pinch(t: number): THREE.Vector3 { return mix([LAST[0], TOP + 0.012, LAST[2]], [this.on[0] + 0.03, this.on[1] + 0.185, this.on[2] + 0.02], part(t, 0.14, 0.4)); }

  hands(p: number): Hands {
    const pot = (): HandAt => this.vessel === 'pan' ? held(v3(this.on).add(PAN_HELD), { as: 'haft', size: 0.0115, along: TO_BOWL }) : held(new THREE.Vector3(this.on[0] - 0.12, this.on[1] + 0.09, this.on[2]), { as: 'pinch', size: 0.01, turn: HANDLE });
    const tool = (): HandAt => held(this.blade.position.clone(), { as: 'haft', size: 0.0095, along: new THREE.Vector3(-1, 0, 0).applyEuler(this.blade.rotation) });
    const cuts = this.steps.filter(({ task }) => task === 'cut');
    return staged(this.steps.map((step) => [step.from, (): Hands => {
      const { task, what } = step, t = this.at(step, p);
      switch (task) {
        case 'clear': case 'set': {
          const thing = this.pots.get(step)!, { x, y, z } = thing.position, sets = task === 'set', gone = sets ? 0.06 * part(t, 0.86, 1) : 0, near = sets ? 0 : 0.06 * (1 - part(t, 0, 0.16));
          // A pan is held by its handle with one hand.
          if (thing.userData.pan) return [held(thing.position.clone().add(PAN_HELD).add(new THREE.Vector3(0, near, near)), { as: 'haft', size: 0.0115, along: TO_BOWL }), tool()];
          const away = gone + near;
          return [held(new THREE.Vector3(x - 0.12 - away, y + 0.09, z), { as: 'pinch', size: 0.01, turn: HANDLE }), between(held(new THREE.Vector3(x + 0.12 + away, y + 0.09 + away, z), { as: 'pinch', size: 0.01, turn: HANDLE_RIGHT }), tool(), sets ? 0.55 * part(t, 0.86, 1) : 0)];
        }
        case 'cut': {
          const { s, high, cuts: through } = this.edge(step, t), thick = this.heightOf(what!) / 2, size = Math.max(0.026, Math.min(0.046, thick)), at = this.carried(cuts.indexOf(step), t);
          // The left hand takes it, carries it, and holds what is left of it away from the knife. Then it makes room.
          const gone = part(t, DONE - 0.02, BEFORE), holds = part(t, SET, CUT);
          at.y += Math.max(thick, size - 0.012) + 0.07 * (1 - part(t, 0, TAKE - 0.02)) + 0.05 * gone;
          at.addScaledVector(ACROSS, holds * Math.max(0, s + 0.056) + 0.09 * gone);
          return [held(at, { as: 'round', size, along: OVERHAND, slack: Math.max(1 - part(t, 0.06, TAKE), gone), ...(t > CUT && t < DONE && { walk: through + part(high, 0.3, 1) * 0.9 }) }), tool()];
        }
        case 'tip': {
          // Both at the near edge: the left one from below with the thumb on top, the right one from above.
          const on = (at: Vec3, left: boolean): HandAt => held(v3(at).applyEuler(this.board.rotation).add(this.board.position), { as: 'pinch', size: 0.01, turn: new THREE.Quaternion().setFromEuler(this.board.rotation).multiply(towards(left, left ? 0.75 : 0, left ? 0 : Math.PI)) });
          return [between(on([-0.05, 0.007, 0.09], true), pot(), 0.35 * part(t, 0.94, 1)), between(tool(), on([0.12, 0.007, 0.09], false), part(t, 0.13, 0.22))];
        }
        case 'tin': {
          // The left hand lets go of it when the right one has it.
          const [x, y, z] = this.homeOf(step);
          return [between(held(new THREE.Vector3(x, y + this.heightOf(what!) * 0.45, z), { as: 'round', size: this.radius(what!), along: UP }), pot(), part(t, 0.53, 0.68)), between(tool(), this.around(step, 0.5), part(t, 0.46, 0.54))];
        }
        case 'shake': case 'pour': return [pot(), this.around(step, 0.55)];
        case 'crumble': {
          // Rubbed to powder between the thumb and two fingers.
          const at = this.pinch(t), busy = part(t, 0.38, 0.45) - part(t, 0.85, 0.95);
          return [pot(), held(at, { as: 'pinch', size: 0.014, turn: pinching(false, new THREE.Vector3(-0.35, -0.94, 0), new THREE.Vector3(0, 0, 1)), ...(busy > 0 && { rub: t * 30 }) })];
        }
        case 'knob': {
          // Two fingers and the thumb take the knob and turn it.
          return [between(pot(), held(v3(this.knob!), { as: 'pinch', size: 0.02, turn: towards(true, -0.6, -1.9 + 0.9 * part(t, 0.48, 0.78)) }), part(t, 0, 0.45)), { ...flat(this.prep.on?.low && this.vessel === 'pan' ? 0.06 : -0.08, TOP + 0.02, 0), hold: { as: 'reach', loose: 1 } }];
        }
      }
    }] as const), p, false, Math.min(0.045, (this.prep.brings ? 0.5 : 0.42) / this.seconds));
  }
  /** Where something stands before it goes to the pot. */
  private homeOf(step: Step): Vec3 { return this.homes.get(step) ?? STANDS; }
  private radius(kind: ItemKind): number { const [x, , z] = LOOKS[kind].size; return Math.min(x, z) / 2; }
  /** A hand around something that is tipped. */
  private around(step: Step, share: number): HandAt {
    const { position: at, rotation: { z } } = this.goods.get(step)!, kind = step.what!, up = this.heightOf(kind) * share, thick = this.radius(kind), along = new THREE.Vector3(-Math.sin(z), Math.cos(z), 0);
    const boxy = FLAT.includes(kind), size = boxy ? Math.max(0.024, Math.min(0.037, thick)) : Math.max(0.026, Math.min(0.046, thick));
    // Packets are held by their right side, everything round in the middle.
    const aside = boxy ? LOOKS[kind].size[0] / 2 - size : thick - size;
    return held(at.clone().addScaledVector(along, up).addScaledVector(new THREE.Vector3(Math.cos(z), Math.sin(z), 0), aside), { as: boxy ? 'square' : 'round', size, along });
  }

  stance(p: number): Stance {
    const { rise = 0, low = false } = this.prep.on ?? {}, up = low ? 0.1 : 0;
    const view = (step: Step, t: number): Stance => {
      const { task } = step, far = task === 'shake' && this.homeOf(step)[0] > 0.3 ? 0.6 : 0;
      const board: Stance = { eye: [0.26, 1.29 + up, 0.2], look: [0.3, 0.93, -0.1] }, pot: Stance = { eye: [-0.25, 1.42 + 0.7 * rise + up, 0.27], look: [-0.33, 0.98 + 0.8 * rise, -0.11] };
      const toPot = task === 'clear' ? 1 : task === 'set' ? 1 - 0.45 * part(t, 0.68, 1) : task === 'cut' ? 0 : task === 'tip' ? part(t, 0.19, 0.48) - (low ? 0.6 : 0.45) * part(t, 0.7, 1) : task === 'tin' ? part(t, 0.42, 0.7) - 0.45 * part(t, 0.82, 1) : 1 - far * (1 - part(t, 0.08, 0.36) + part(t, 0.76, 1)), knob = task === 'knob' ? part(t, 0, 0.55) : 0;
      const at = (a: Vec3, b: Vec3, k: number): Vec3 => mix(a, b, k).toArray();
      return { eye: at(at(board.eye, pot.eye, toPot), [-0.3, 1.32 + 0.7 * rise + up, 0.32], knob), look: at(at(board.look, pot.look, toPot), [-0.4, 0.86 + 0.8 * rise, 0], knob) };
    };
    const found = this.steps.findIndex(({ to }) => p <= to), i = found < 0 ? this.steps.length - 1 : found, step = this.steps[i]!, now = view(step, this.at(step, p)), k = part(this.at(step, p), 0, 0.3);
    // Only after the board or a tin is put back, the eyes have to go somewhere else.
    if (!i || !['set', 'tip', 'tin', 'shake'].includes(this.steps[i - 1]!.task) || k >= 1) return now;
    const last = view(this.steps[i - 1]!, 1);
    return { eye: mix(last.eye, now.eye, k).toArray(), look: mix(last.look, now.look, k).toArray() };
  }
}
