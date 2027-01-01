import type { Folding } from '../items/folding';
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { SoundName } from '../../audio/synth';
import { lineAt, programmeOn, type Spoken } from '../../story/broadcast';
import { MOVEMENT } from '../../balance/movement';
import type { Vec3 } from '../../physics/Physics';
import { CUTTING } from '../../balance/barrier';
import { CAR_LOCKS, STRENGTH, type Target } from '../../balance/weapons';
import { en } from '../../i18n/en';
import type { Part } from './Builder';

export type ThingName = keyof typeof en.things;
export type NoteName = keyof typeof en.notes;

/** The parts of the player that moving doors need. */
export interface Walker {
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  nudge(x: number, z: number): void;
  /** Takes them up or down with a lift. */
  carry(up: number): void;
}

/** What using something asks the interface to do. */
export type UseResult = { note: NoteName } | { say: string } | { sip: Tap } | { sleep: true } | { search: true } | { /** The place of the pot. */ cook: string } | { cut: Wire } | null;

export type Touch = 'hold' | 'press' | 'pick';

export abstract class Interactable {
  constructor(readonly id: string, readonly name: ThingName) {}
  /** Container behind this door or in this drawer. */
  storage: string | null = null;
  /** A name of its own, such as the number on a door. */
  title = '';
  get label(): string { return this.title || en.things[this.name]; }
  abstract get verb(): string;
  abstract use(player: Walker): UseResult;
  /** What it is made of, if a blow can break it. */
  get strikes(): Target | null { return null; }
  /** Somebody hit it. */
  struck(_damage: number, _player: Walker): UseResult { return null; }
  /** Makes a sound where this is. The apartment connects it. */
  noise: (name: SoundName) => void = () => {};
  /** Returns true while something moves, so shadows can follow. */
  update(_seconds: number, _player: Walker): boolean { return false; }
  /** What a save has to remember about it, or null when nothing changes. */
  get state(): number | null { return null; }
  set state(_value: number | null) { /* Nothing to restore. */ }
  /** How the hand meets it: takes hold, presses, picks up, or not at all. */
  get touch(): Touch | null { return 'hold'; }
  /** Where it is, in apartment coordinates. */
  at: Vec3 = [0, 0, 0];
}

const ease = (t: number) => t * t * (3 - 2 * t);

/** Sounds of opening and of falling shut. Sliding things sound the same both ways, and as soon as they move. */
const NOISES: Partial<Record<ThingName, readonly [open: SoundName, shut: SoundName]>> = {
  gate: ['metalOpen', 'metalShut'], shedDoor: ['doorOpen', 'doorShut'], dryer: ['metalOpen', 'metalShut'], rollerDoor: ['roller', 'roller'], locker: ['metalOpen', 'metalShut'],
  storeDoor: ['metalOpen', 'metalShut'], door: ['doorOpen', 'doorShut'], frontDoor: ['doorOpen', 'doorShut'], houseDoor: ['doorOpen', 'doorShut'], shopDoor: ['doorOpen', 'doorShut'], drawer: ['drawerOpen', 'drawerShut'], cupboard: ['cupboardOpen', 'cupboardShut'], wardrobe: ['slideOpen', 'slideOpen'],
  fridge: ['fridgeOpen', 'fridgeShut'], freezer: ['fridgeOpen', 'fridgeShut'], oven: ['metalOpen', 'metalShut'], washer: ['metalOpen', 'metalShut'], curtains: ['curtain', 'curtain'],
};

/** Anything that opens and closes. */
export abstract class Openable extends Interactable {
  open = false;
  protected amount = 0;
  protected seconds = 0.5;
  private stuck = 0;

  get verb(): string { return this.open ? en.verbs.close : en.verbs.open; }
  get openness(): number { return ease(this.amount); }

  use(_player: Walker): UseResult {
    this.open = !this.open;
    const [open, shut] = NOISES[this.name] ?? [];
    if (open && (this.open || open === shut)) this.noise(open);
    return null;
  }

  update(seconds: number, player: Walker): boolean {
    const target = this.open ? 1 : 0;
    if (this.amount === target) return false;
    const before = this.amount;
    const step = seconds / this.seconds;
    this.amount = target > before ? Math.min(1, before + step) : Math.max(0, before - step);
    this.pose();
    // Only a closing leaf waits for somebody in the way. An open one stops nobody, so opening can go on.
    if (!this.makeRoom(player) && !this.open) {
      this.amount = before;
      this.pose();
      // Someone is wedged behind it: swing back instead of holding them there.
      if ((this.stuck += seconds) > 0.3) {
        this.open = !this.open;
        this.stuck = 0;
      }
    } else this.stuck = 0;
    if (this.amount === 0) {
      const [open, shut] = NOISES[this.name] ?? [];
      if (shut && shut !== open) this.noise(shut);
    }
    return true;
  }

  override get state(): number { return this.open ? 1 : 0; }
  /** Opens or closes at once, for a loaded run. */
  override set state(value: number) {
    this.open = value !== 0;
    this.amount = this.open ? 1 : 0;
    this.pose();
  }

  protected abstract pose(): void;
  /** Moves the player out of the way. False when they cannot move, so the leaf must wait. */
  protected makeRoom(_player: Walker): boolean { return true; }
}

interface HingeOptions {
  part: Part;
  origin: Vec3;
  /** Horizontal direction and length from hinge to handle when closed. */
  leaf: readonly [number, number];
  /** Open angle in radians. */
  angle: number;
  /** True for tall leaves, which push the player instead of passing through. */
  pushes?: boolean;
  /** Keeps people out while it is closed. */
  bar?: RAPIER.Collider;
}

/** Metres that the eyes keep from the middle of an open leaf, and how far closed it can be pushed, 0 to 1, and the seconds after which it lets somebody through. */
const LEAF = { radius: 0.2, least: 0.5, patience: 0.6 } as const;

export class Hinge extends Openable {
  constructor(id: string, name: ThingName, protected readonly options: HingeOptions) {
    super(id, name);
    this.seconds = options.pushes ? 0.62 : 0.4;
    this.at = options.part.pivot;
  }

  get leaf(): Part['group'] { return this.options.part.group; }

  protected pose(): void {
    const turn = this.options.angle * this.openness;
    const { bar, part: { group, body } } = this.options;
    group.rotation.y = turn;
    body.setRotation({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) }, true);
    // Nobody gets caught on a door that stands open: it gives way instead, see `lean`.
    bar?.setEnabled(this.openness < 0.35);
  }

  override use(player: Walker): UseResult { this.settled = false; return super.use(player); }
  override get state(): number { return super.state; }
  override set state(value: number) { super.state = value; this.settled = value !== 0; }
  /** Has been all the way open. From then on it stays where it is pushed. */
  private settled = false;

  override update(seconds: number, player: Walker): boolean {
    if (this.settled) return this.lean(player, seconds);
    const moved = super.update(seconds, player);
    if (this.open && this.amount === 1) this.settled = true;
    return moved;
  }

  /** An open leaf swings away from whoever walks into it. Only when it cannot swing any further does it keep them off, and never as firmly as a wall. */
  private squeezed = 0;
  private lean(player: Walker, seconds: number): boolean {
    if (!this.options.pushes) return false;
    const { radius, least } = LEAF, before = this.amount;
    let hit = this.overlap(player, radius);
    if (hit.depth <= 0) { this.squeezed = 0; return false; }
    // Whoever is wedged behind it, or keeps walking against its edge, gets past in the end. Nobody is ever locked in by a door.
    if (this.squeezed > LEAF.patience) return false;
    const { leaf, angle } = this.options, long = Math.hypot(...leaf), turn = angle * this.openness;
    // Which way the leaf has to turn to get away from the player.
    const dx = leaf[0] * Math.cos(turn) + leaf[1] * Math.sin(turn), dz = -leaf[0] * Math.sin(turn) + leaf[1] * Math.cos(turn);
    const away = Math.sign(dz * hit.x - dx * hit.z) * -Math.sign(angle), lever = Math.max(0.2, hit.along) * long;
    this.amount = Math.min(1, Math.max(least, this.amount + (away * Math.min(hit.depth, 0.05)) / (lever * Math.abs(angle))));
    if (this.amount !== before) { this.pose(); hit = this.overlap(player, radius); }
    if (hit.depth > 0) {
      player.nudge(hit.x * hit.depth, hit.z * hit.depth);
      this.squeezed = (this.amount === least && before === least) || hit.along > 0.97 ? this.squeezed + seconds : 0;
    } else this.squeezed = 0;
    return this.amount !== before;
  }

  private overlap(player: Walker, radius: number = MOVEMENT.radius + 0.05): { x: number; z: number; depth: number; along: number } {
    const { leaf, origin, part } = this.options;
    const turn = this.options.angle * this.openness;
    const dx = leaf[0] * Math.cos(turn) + leaf[1] * Math.sin(turn);
    const dz = -leaf[0] * Math.sin(turn) + leaf[1] * Math.cos(turn);
    const px = player.position.x - origin[0] - part.pivot[0];
    const pz = player.position.z - origin[2] - part.pivot[2];
    const along = Math.max(0, Math.min(1, (px * dx + pz * dz) / (dx * dx + dz * dz)));
    const x = px - dx * along, z = pz - dz * along;
    const distance = Math.hypot(x, z) || 1e-6;
    return { x: x / distance, z: z / distance, depth: radius - distance, along };
  }

  protected override makeRoom(player: Walker): boolean {
    if (!this.options.pushes) return true;
    const hit = this.overlap(player);
    if (hit.depth <= 0) return true;
    player.nudge(hit.x * hit.depth, hit.z * hit.depth);
    return this.overlap(player).depth < 0.02;
  }
}

/** Drawers and sliding doors. */
export class Slide extends Openable {
  constructor(id: string, name: ThingName, readonly part: Part, private readonly origin: Vec3, private readonly travel: Vec3) {
    super(id, name);
    this.at = part.pivot;
  }

  protected pose(): void {
    const p = [0, 1, 2].map((i) => this.part.pivot[i]! + this.travel[i]! * this.openness) as [number, number, number];
    this.part.group.position.set(...p);
    this.part.body.setTranslation({ x: p[0] + this.origin[0], y: p[1] + this.origin[1], z: p[2] + this.origin[2] }, true);
  }
}

/** A pair of curtains that gather at the sides of a window. */
export class Curtains extends Openable {
  /** Covers the window while closed. */
  cover: RAPIER.Collider | null = null;

  constructor(id: string, private readonly panels: THREE.Object3D[], private readonly sheet: THREE.MeshStandardMaterial, startOpen: boolean) {
    super(id, 'curtains');
    this.seconds = 0.9;
    this.open = startOpen;
    this.amount = startOpen ? 1 : 0;
  }

  /** Daylight shining through the cloth. */
  glow(outside: THREE.Vector3): void { this.sheet.emissive.setRGB(outside.x, outside.y, outside.z).multiply(this.sheet.color).multiplyScalar(0.5); }

  /** Call once the panels and cover exist. */
  settle(): void { this.pose(); }

  protected pose(): void {
    for (const panel of this.panels) panel.scale.x = 1 - 0.78 * this.openness;
    this.cover?.setEnabled(this.openness < 0.5);
  }
}

interface RollerOptions {
  part: Part; origin: Vec3;
  /** From and to along X, the wall in Z, and on which side of it the chain hangs. */
  wide: readonly [number, number]; wall: number; inside: 1 | -1;
  /** How far it goes up, and what has to be hidden of it then. */
  rise: number; show: (up: number) => void;
}

/** A steel door of slats that runs up on a chain. From inside it is free. From the street somebody has to break its bolts first. */
export class Roller extends Openable {
  canPry: () => boolean = () => false;
  alert: (how: Alert) => void = () => {};
  /** Its bolts are drawn, or broken. */
  free = false;
  private within = false;
  constructor(id: string, private readonly closed: string, readonly refusal: string, private readonly options: RollerOptions) {
    super(id, 'rollerDoor');
    this.seconds = 2.2;
    this.at = [(options.wide[0] + options.wide[1]) / 2, 1.2, options.wall];
  }
  get leaf(): THREE.Group { return this.options.part.group; }
  private beside({ z }: Walker['position']): boolean { return (z - this.options.origin[2] - this.options.wall) * this.options.inside > 0; }
  /** At whichever side is closer: the bolts are there, and not in the middle. */
  grip({ x, z }: Walker['position']): Grip | null {
    const { origin: [ox, oy, oz], wide: [x0, x1], wall, inside } = this.options, left = Math.abs(x - ox - x0) < Math.abs(x - ox - x1), edge = left ? x0 + 0.1 : x1 - 0.1;
    if (Math.hypot(x - ox - edge, z - oz - wall) > 1.3) return null;
    return { at: [ox + edge, oy, oz + wall], turn: inside < 0 ? Math.PI : 0, lip: [0, 1.04, -0.05], roll: UPRIGHT };
  }
  bend(): void { /* Only the bolts give way. */ }
  override get verb(): string { return this.free || this.within ? super.verb : this.canPry() ? en.verbs.pry : en.verbs.try; }
  override use(player: Walker): UseResult {
    if (this.free || this.beside(player.position)) { this.free = true; return super.use(player); }
    if (!this.canPry()) { this.noise('locked'); return { say: this.closed }; }
    this.free = true;
    this.noise('burst');
    super.use(player);
    this.alert('force');
    return { say: en.pried };
  }
  override update(seconds: number, player: Walker): boolean { this.within = this.beside(player.position); return super.update(seconds, player); }
  protected pose(): void {
    const { part: { group, body, pivot: [x, y, z] }, origin: [a, b, c], rise, show } = this.options, up = rise * this.openness;
    group.position.y = y + up;
    body.setTranslation({ x: x + a, y: y + b + up, z: z + c }, true);
    show(up);
  }
  /** It does not come down on anybody. */
  protected override makeRoom({ position: { x, z } }: Walker): boolean {
    const { origin: [ox, , oz], wide: [x0, x1], wall, rise } = this.options;
    return rise * this.openness > 1.95 || x < ox + x0 - 0.3 || x > ox + x1 + 0.3 || Math.abs(z - oz - wall) > MOVEMENT.radius + 0.12;
  }
  override get state(): number { return this.open ? 1 : this.free ? 2 : 0; }
  override set state(value: number) { this.free = value > 0; super.state = value === 1 ? 1 : 0; }
}

/** A slatted door that rolls into the side of its cabinet. */
export class Shutter extends Openable {
  /** Hides what is inside while closed. */
  cover: RAPIER.Collider | null = null;

  constructor(id: string, name: ThingName, private readonly part: Part) {
    super(id, name);
    this.at = part.pivot;
  }

  protected pose(): void {
    this.part.group.scale.x = 1 - 0.88 * this.openness;
    this.cover?.setEnabled(this.openness < 0.5);
  }
}

export class Lamp extends Interactable {
  private powered = true;

  constructor(
    id: string, name: ThingName, readonly light: THREE.PointLight, private readonly shade: THREE.MeshStandardMaterial,
    readonly power: number, private wanted: boolean,
  ) {
    super(id, name);
    this.apply();
  }

  override get state(): number { return this.wanted ? 1 : 0; }
  override set state(value: number) { this.wanted = value !== 0; this.apply(); }

  get on(): boolean { return this.wanted && this.powered; }
  get verb(): string { return this.on ? en.verbs.turnOff : en.verbs.turnOn; }
  override get touch(): Touch { return 'press'; }

  use(): UseResult {
    this.wanted = !this.wanted;
    this.noise('click');
    this.apply();
    return this.powered ? null : { say: en.noPower };
  }

  cutPower(): void {
    this.powered = false;
    this.apply();
  }

  private apply(): void {
    this.light.intensity = this.on ? this.power : 0;
    this.light.shadow.needsUpdate = this.on;
    this.shade.emissiveIntensity = this.on ? 2.4 : 0;
  }
}

export class Note extends Interactable {
  constructor(id: string, name: ThingName, private readonly note: NoteName) { super(id, name); }
  get verb(): string { return en.verbs.read; }
  use(): UseResult { this.noise('paper'); return { note: this.note }; }
}

/** Something that only answers, such as the locked door of a neighbour. */
export class Reply extends Interactable {
  constructor(id: string, name: ThingName, private readonly text: string) { super(id, name); }
  get verb(): string { return en.verbs.try; }
  use(): UseResult { this.noise('locked'); return { say: this.text }; }
}

/** A fence that answers with what is true at the place where somebody stands. */
export class Fence extends Interactable {
  report: () => string = () => en.barrier;
  constructor(id: string) { super(id, 'barrier'); }
  get verb(): string { return en.verbs.try; }
  use(): UseResult { this.noise('locked'); return { say: this.report() }; }
}

/** The wire on a part of the west barrier. It can be cut strand by strand, and one day the whole line is given up. */
export class Wire extends Interactable {
  /** How many strands are through. */
  private gone = 0;
  /** Nobody guards it any more, and the concrete stands aside. */
  left = false;
  /** Why it cannot be cut now, or null. */
  refusal: () => string | null = () => en.barrier;
  constructor(id: string, private readonly show: (strands: number, left: boolean, now: boolean) => void) { super(id, 'barrier'); }
  get strands(): number { return CUTTING.strands - this.gone; }
  /** Somebody can get through. */
  get open(): boolean { return this.left || this.strands === 0; }
  get verb(): string { return this.refusal() === null ? en.verbs.cut : en.verbs.try; }
  use(): UseResult {
    const no = this.refusal();
    if (no === null) return { cut: this };
    this.noise('wedge');
    return { say: no };
  }
  /** One strand jumps aside. */
  snip(): void { this.gone++; this.noise('twang'); this.show(this.gone, this.left, true); }
  giveUp(): void { this.left = true; this.show(this.gone, true, false); }
  override get touch(): Touch | null { return null; }
  override get state(): number { return this.left ? CUTTING.strands + 1 : this.gone; }
  override set state(value: number) { this.left = value > CUTTING.strands; this.gone = Math.min(value, CUTTING.strands); this.show(this.gone, this.left, false); }
}

/** Hangs in the hall and needs no electricity. It says what the air is up to, as far as a needle can know. */
export class Barometer extends Interactable {
  /** What it shows. The run fills this in. */
  report: () => string = () => '';
  constructor(id: string, private readonly needle: THREE.Object3D) { super(id, 'barometer'); }
  get verb(): string { return en.verbs.lookAt; }
  override get touch(): Touch { return 'press'; }
  use(): UseResult { this.noise('click'); return { say: this.report() }; }
  /** 1 fair to -1 storm. */
  point(pressure: number): void { this.needle.rotation.z = -pressure * 1.9; }
}

/** A door hinged along its bottom edge, like an oven. */
export class Flap extends Openable {
  constructor(id: string, name: ThingName, private readonly part: Part, private readonly outward: readonly [number, number]) {
    super(id, name);
    this.at = part.pivot;
  }

  protected pose(): void {
    const half = (1.45 * this.openness) / 2;
    const q = { x: this.outward[1] * Math.sin(half), y: 0, z: -this.outward[0] * Math.sin(half), w: Math.cos(half) };
    this.part.group.quaternion.set(q.x, q.y, q.z, q.w);
    this.part.body.setRotation(q, true);
  }
}

/** The backpack on its hook. Once worn it stays on. */
export class Bag extends Interactable {
  private taken = false;
  constructor(id: string, private readonly wear: () => void, private readonly hide: () => void) { super(id, 'backpack'); }
  get verb(): string { return en.verbs.take; }
  use(): UseResult { this.noise('cloth'); this.wear(); this.state = 1; return { say: en.worePack }; }
  override get state(): number { return this.taken ? 1 : 0; }
  override set state(value: number) { this.taken = value !== 0; if (this.taken) this.hide(); }
}

/** Someone who died here. What they carried is still with them. */
export class Body extends Interactable {
  /** `wear` puts their backpack on, if there is one and the player has none. */
  constructor(id: string, private readonly wear: () => boolean) { super(id, 'body'); this.storage = id; }
  get verb(): string { return en.verbs.search; }
  use(): UseResult { return this.wear() ? { say: en.tookTheirPack } : { search: true }; }
}

/** Open shelves, a car or a crate: always open to anyone who looks. */
export class Shelving extends Interactable {
  constructor(id: string, name: ThingName) { super(id, name); this.storage = id; }
  get verb(): string { return en.verbs.search; }
  use(): UseResult { return { search: true }; }
}

/** A workbench that stands there from the beginning, until somebody packs it up. */
export class Workbench extends Shelving {
  /** Takes away what can be seen and touched. */
  clear: () => void = () => {};
  /** Shows it, or hides it while it is packed up piece by piece. */
  show: (visible: boolean) => void = () => {};
  /** The same bench in pieces, on its place. */
  folding: (() => Folding) | null = null;
  stands: { at: Vec3; turn: number } = { at: [0, 0, 0], turn: 0 };
  gone = false;
  takeAway(): void { if (!this.gone) { this.gone = true; this.clear(); } }
  override get state(): number { return Number(this.gone); }
  override set state(value: number) { if (value) this.takeAway(); }
}

/** How far the lid of a boot opens, in radians, and how long it takes. */
const BOOT = { angle: 1.32, seconds: 1.1 };

/** Where somebody stands to force something: a point, the way it faces, and the gap for the crowbar from there. `roll` turns the bar for a gap that stands upright. */
export interface Grip { at: Vec3; turn: number; lip: Vec3; roll?: number }
/** The bar for an upright gap comes from the right, or the arms would cross. */
export const UPRIGHT = Math.PI / 2;
/** How loudly something was broken: the crowbar, a window, or the alarm of a car. */
export type Alert = 'force' | 'glass' | 'alarm' | 'chain';

/** Something that gives way to a crowbar in both hands. */
export interface Forced {
  /** Something in the hand could break the lock. */
  canPry: () => boolean;
  /** People nearby may notice. */
  alert: (how: Alert) => void;
  /** Where to stand, for a player who is there. Null where nobody could put their weight on it. */
  grip(player: Walker['position']): Grip | null;
  /** Said when they stand in the wrong place. */
  readonly refusal: string;
  /** It bends before the lock gives, in radians. */
  bend(angle: number): void;
  /** What it belongs to gives way on its springs, in radians. */
  rock?: (angle: number) => void;
}
export const isForced = (thing: Interactable): thing is Interactable & Forced => 'grip' in thing;

/** The boot of a car. Locked ones open for whoever brings something to force them with. None of them shuts again. */
export class Boot extends Interactable implements Forced {
  canPry: () => boolean = () => false;
  alert: (how: Alert) => void = () => {};
  protected open = false;
  /** 0 shut, 1 wide open. */
  protected amount = 0;
  /** It was torn open. Then it does not rise on its struts, it flies. */
  private torn = false;
  rock?: (angle: number) => void;
  /** `move` turns the lid. `place` is the middle of the car and the way it faces, and the lower edge of the lid from there. */
  constructor(id: string, protected readonly move: (angle: number) => void = () => {}, readonly place: Grip = { at: [0, 0, 0], turn: 0, lip: [0, 0.6, -2.4] }, name: ThingName = 'boot', private readonly wide = BOOT.angle) { super(id, name); }
  locked = true;
  get refusal(): string { return en.bootBehind; }
  /** From the side nobody could put their weight on it. */
  grip({ x, z }: Walker['position']): Grip | null {
    const { at, turn, lip } = this.place, dx = x - at[0], dz = z - at[2];
    return Math.abs(dx * Math.cos(turn) - dz * Math.sin(turn) - lip[0]) < 1 && dx * Math.sin(turn) + dz * Math.cos(turn) < lip[2] ? this.place : null;
  }
  bend(angle: number): void { if (!this.open) this.move(angle); }
  override update(seconds: number): boolean {
    if (!this.open || this.amount >= 1) return false;
    this.amount = Math.min(1, this.amount + seconds / BOOT.seconds);
    this.pose();
    return true;
  }
  protected pose(): void {
    // It jumps open, rises on its struts, and swings a little at the top.
    const t = this.amount - 1, high = this.torn && this.amount < 1 ? 1 - Math.exp(-8 * this.amount * BOOT.seconds) * Math.cos(9 * this.amount * BOOT.seconds) : 1 + 2.1 * t * t * t + 1.1 * t * t;
    this.move(this.wide * Math.max(0, high));
  }
  get verb(): string { return this.open ? en.verbs.search : !this.locked ? en.verbs.open : this.canPry() ? en.verbs.pry : en.verbs.try; }
  /** It stands open from now on. */
  protected spring(): void { this.open = true; this.storage = this.id; }
  protected get closed(): string { return en.bootLocked; }
  use(): UseResult {
    if (this.open) return { search: true };
    if (!this.locked) { this.noise('carDoor'); this.spring(); return null; }
    if (!this.canPry()) { this.noise('locked'); return { say: this.closed }; }
    this.noise('burst');
    this.torn = true;
    this.spring();
    this.alert('force');
    return { say: en.pried };
  }
  override get state(): number { return this.open ? 1 : 0; }
  override set state(value: number) { this.open = value !== 0; this.storage = this.open ? this.id : null; this.amount = this.open ? 1 : 0; this.pose(); }
}

/** What the two front doors of a car share. */
export interface CarLock { held: boolean; /** Seconds that the alarm still sounds. */ alarm: number; /** It has one that works. */ armed: boolean }

/** A front door of a car. Behind it lie the seats. A locked one can be forced, or opened through its broken window. */
export class CarDoor extends Boot {
  /** Its window is gone. */
  broken = false;
  private pane: number = STRENGTH.window;
  constructor(id: string, private readonly seats: string, private readonly lock: CarLock, move: (angle: number) => void, private readonly shatter: (gone: boolean, now: boolean) => void, place: Grip) { super(id, move, place, 'carDoor', 1.05); }
  private get held(): boolean { return this.lock.held && !this.broken; }
  override get label(): string { return this.open ? en.things.car : super.label; }
  override get refusal(): string { return en.carBeside; }
  protected override get closed(): string { return en.carLocked; }
  override get verb(): string { this.locked = this.held; return super.verb; }
  override use(): UseResult { this.locked = this.held; return super.use(); }
  protected override spring(): void {
    // Whoever gets in by force hears the alarm. The other door can be opened from inside.
    if (this.lock.held && this.lock.armed && !this.lock.alarm) this.sound();
    this.lock.held = false;
    this.open = true;
    this.storage = this.seats;
  }
  private sound(): void { this.lock.armed = false; this.lock.alarm = CAR_LOCKS.alarmSeconds; this.alert('alarm'); }
  override get strikes(): Target | null { return this.broken || this.open ? null : 'glass'; }
  override struck(damage: number): UseResult {
    this.pane -= damage;
    if (this.pane > 0) { this.noise('crack'); return { say: damage < 5 ? en.glassHolds : en.glassCracks }; }
    this.noise('shatter');
    this.broken = true;
    this.shatter(true, true);
    this.alert('glass');
    if (this.lock.held && this.lock.armed) this.sound();
    return { say: en.glassBroken };
  }
  override get state(): number { return (this.open ? 1 : 0) + (this.broken ? 2 : 0); }
  override set state(value: number) {
    this.open = value % 2 === 1; this.broken = value >= 2;
    this.storage = this.open ? this.seats : null; this.amount = this.open ? 1 : 0;
    if (this.open) this.lock.held = false;
    this.pose(); this.shatter(this.broken, false);
  }
}

/** The letterbox of 9A. Teo's spare key lies behind it. */
export class Letterbox extends Interactable {
  taken = false;
  /** The door it belongs to has been open, and whether somebody broke it. */
  used = false;
  forced = false;
  constructor(id: string) { super(id, 'letterbox'); }
  get verb(): string { return this.taken ? en.verbs.lookAt : en.verbs.reachInto; }
  use(): UseResult {
    this.noise(this.taken ? 'paper' : 'locked');
    const say = this.taken ? en.letterboxEmpty : en.foundKey;
    this.taken = true;
    return { say };
  }
  override get state(): number { return this.forced ? (this.taken ? 4 : 3) : this.used ? 2 : this.taken ? 1 : 0; }
  override set state(value: number) { this.taken = value === 1 || value === 2 || value === 4; this.used = value >= 2; this.forced = value >= 3; }
}

/** A door that needs a key, or has none that anybody would find. It can be forced with a crowbar, or beaten in. Once open it is like any other. */
export class Locked extends Hinge implements Forced {
  /** Somebody has found it locked. */
  tried = false;
  /** Called whenever the key turns. */
  unlocked: () => void = () => {};
  canPry: () => boolean = () => false;
  alert: (how: Alert) => void = () => {};
  private holds: number = STRENGTH.door;
  /** Set for a door without any key, which remembers itself that its lock is gone. */
  lock: { gone: boolean } | null = null;
  override get state(): number { return this.lock?.gone && !this.open ? 2 : super.state; }
  override set state(value: number) { if (this.lock) this.lock.gone = value > 0; super.state = value === 1 ? 1 : 0; }
  constructor(private readonly free: () => boolean, private readonly closed: string, private readonly broken: () => void, ...rest: ConstructorParameters<typeof Hinge>) { super(...rest); }
  get refusal(): string { return en.doorBefore; }
  grip({ x, z }: Walker['position']): Grip | null {
    const { origin, part: { pivot }, leaf } = this.options, at: Vec3 = [origin[0] + pivot[0] + leaf[0], origin[1] + pivot[1], origin[2] + pivot[2] + leaf[1]];
    const long = Math.hypot(...leaf), along = [leaf[0] / long, leaf[1] / long] as const, dx = x - at[0], dz = z - at[2];
    // The side of the door on which the player stands.
    const side = Math.sign(dx * -along[1] + dz * along[0]) || 1, out = [-along[1] * side, along[0] * side] as const, turn = Math.atan2(-out[0], -out[1]);
    if (Math.hypot(dx, dz) > 1.5) return null;
    return { at, turn, lip: [0, 1.04, -0.03], roll: UPRIGHT };
  }
  bend(): void { /* A door in its frame hardly moves. */ }
  override get verb(): string { return this.free() ? super.verb : this.canPry() ? en.verbs.pry : en.verbs.try; }
  private burst(player: Walker): UseResult { this.broken(); this.noise('burst'); super.use(player); this.alert('force'); return { say: en.pried }; }
  override use(player: Walker): UseResult {
    if (this.free()) { this.unlocked(); return super.use(player); }
    if (this.canPry()) return this.burst(player);
    this.tried = true;
    this.noise('locked');
    return { say: this.closed };
  }
  override get strikes(): Target | null { return this.free() ? null : 'wood'; }
  override struck(damage: number, player: Walker): UseResult {
    this.holds -= damage;
    if (this.holds <= 0) return this.burst(player);
    this.noise('splinter');
    return { say: damage < 8 ? en.doorHolds : this.holds < STRENGTH.door / 2 ? en.doorGives : en.doorSplinters };
  }
}

/** A door with a padlock. Bolt cutters go through it without much noise. Anything else can be heard. */
export class Padlocked extends Locked {
  /** Somebody holds a tool that goes through steel, and what that takes out of it. */
  canCut: () => boolean = () => false;
  blunted: () => void = () => {};
  private readonly shackle: { gone: boolean };
  constructor(closed: string, private readonly cutOpen: string, ...rest: ConstructorParameters<typeof Hinge>) {
    const lock = { gone: false };
    super(() => lock.gone, closed, () => { lock.gone = true; }, ...rest);
    this.lock = this.shackle = lock;
  }
  get whole(): boolean { return !this.shackle.gone; }
  override get verb(): string { return this.whole && this.canCut() ? en.verbs.cut : super.verb; }
  override use(player: Walker): UseResult {
    if (!this.whole || !this.canCut()) return super.use(player);
    this.shackle.gone = true;
    this.blunted();
    this.noise('twang');
    super.use(player);
    return { say: this.cutOpen };
  }
}

/** A gate held by a chain. Whatever opens it, steel falls on stone. */
export class Chained extends Padlocked {
  override use(player: Walker): UseResult {
    const cut = this.whole && this.canCut(), result = super.use(player);
    if (cut) { this.noise('wedge'); this.alert('chain'); }
    return result;
  }
}

/** Makes a door that has no key: it opens by force or not at all. */
export const barred = (closed: string) => (...all: ConstructorParameters<typeof Hinge>): Locked => {
  const lock = { gone: false }, door = new Locked(() => lock.gone, closed, () => { lock.gone = true; }, ...all);
  door.lock = lock;
  return door;
};

/** Asks how long to sleep. */
export class Bed extends Interactable {
  constructor(id: string) { super(id, 'bed'); }
  override get touch(): null { return null; }
  get verb(): string { return en.verbs.sleepIn; }
  use(): UseResult { return { sleep: true }; }
}

/** Running water, until the city's supply stops. */
export class Tap extends Interactable {
  dry = false;
  /** What comes out of it is not safe any more. */
  cloudy: () => boolean = () => false;
  /** Where the place it belongs to begins in the world. `at` is measured from there. */
  origin: Vec3 = [0, 0, 0];
  private left = 0;
  constructor(id: string, private readonly stream: THREE.Object3D, private readonly pour: (seconds: number) => void = () => {}, /** The same when it runs cloudy. */ private readonly murky: THREE.Object3D = stream) {
    super(id, 'tap');
    stream.visible = murky.visible = false;
  }
  override get label(): string { return !this.dry && this.cloudy() ? en.cloudyTap : super.label; }
  get verb(): string { return en.verbs.drinkFrom; }
  /** Drinking has a movement of its own. */
  override get touch(): Touch | null { return this.dry ? 'hold' : null; }
  use(): UseResult {
    if (!this.dry) return { sip: this };
    this.noise('locked');
    return { say: en.tapDry };
  }

  /** Lets the water run for a moment. */
  run(seconds: number): void { this.pour(seconds); this.left = Math.max(this.left, seconds); (this.cloudy() ? this.murky : this.stream).visible = true; }

  /** Turned off early. */
  stop(): void { this.left = Math.min(this.left, 0.15); }

  override update(seconds: number): boolean {
    if (this.left > 0 && (this.left -= seconds) <= 0) this.stream.visible = this.murky.visible = false;
    return false;
  }
}

/** The television. It was left on, and repeats the broadcast of the day. */
export class Television extends Interactable {
  private wanted = true;
  private powered = true;
  private seconds = 0;
  private day = 1;
  /** Shows a new line, no line between two, or a dark screen. */
  onScreen: (text: string | null, state: 'off' | 'on' | 'noSignal') => void = () => {};
  private shown = '';

  constructor(id: string) { super(id, 'tv'); }
  override get touch(): Touch { return 'press'; }
  get on(): boolean { return this.wanted && this.powered; }
  get verb(): string { return this.on ? en.verbs.turnOff : en.verbs.turnOn; }
  override get state(): number { return this.wanted ? 1 : 0; }
  override set state(value: number) { this.wanted = value !== 0; }

  use(): UseResult {
    this.wanted = !this.wanted;
    this.seconds = 0;
    this.noise('click');
    return this.powered ? null : { say: en.noPower };
  }

  cutPower(): void { this.powered = false; }

  /** What is being read, or null in a pause, without signal, or while off. */
  get speaking(): Spoken | null {
    const programme = programmeOn(this.day);
    return this.on && programme ? lineAt(programme, this.seconds) : null;
  }
  get text(): string | null { return this.speaking?.text ?? null; }

  play(seconds: number, day: number): void {
    if (day !== this.day) { this.day = day; this.seconds = 0; }
    if (this.on) this.seconds += seconds;
    const state = !this.on ? 'off' : programmeOn(day) ? 'on' : 'noSignal';
    // Between two lines the last one stays on the screen.
    const { text } = this, key = state === 'on' && text === null ? this.shown : `${state}${text ?? ''}`;
    if (key === this.shown) return;
    this.shown = key;
    this.onScreen(text, state);
  }
}
