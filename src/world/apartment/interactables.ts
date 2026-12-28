import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { SoundName } from '../../audio/synth';
import { lineAt, programmeOn, type Spoken } from '../../story/broadcast';
import { MOVEMENT } from '../../balance/movement';
import type { Vec3 } from '../../physics/Physics';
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
export type UseResult = { note: NoteName } | { say: string } | { sip: Tap } | { sleep: true } | { search: true } | null;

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
  door: ['doorOpen', 'doorShut'], frontDoor: ['doorOpen', 'doorShut'], houseDoor: ['doorOpen', 'doorShut'], shopDoor: ['doorOpen', 'doorShut'], drawer: ['drawerOpen', 'drawerShut'], cupboard: ['cupboardOpen', 'cupboardShut'], wardrobe: ['slideOpen', 'slideOpen'],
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
  constructor(id: string, name: ThingName, private readonly options: HingeOptions) {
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

/** How far the lid of a boot opens, in radians, and how long it takes. */
const BOOT = { angle: 1.32, seconds: 1.1 };

/** The boot of a car that somebody locked. It opens for whoever brings something to force it with, and never shuts again. */
export class Boot extends Interactable {
  private open = false;
  canPry: () => boolean = () => false;
  /** 0 shut, 1 wide open. */
  private amount = 0;
  /** `lid` turns around its hinge. `place` is the middle of the car and the way it faces, and `lip` the lower edge of the lid, from there. */
  constructor(id: string, private readonly lid: THREE.Object3D | null = null, readonly place: { at: Vec3; turn: number; lip: Vec3 } = { at: [0, 0, 0], turn: 0, lip: [0, 0.6, -2.4] }) { super(id, 'boot'); }
  /** From the side nobody could put their weight on it. */
  isBehind({ x, z }: { readonly x: number; readonly z: number }): boolean {
    const { at, turn, lip } = this.place, dx = x - at[0], dz = z - at[2];
    return Math.abs(dx * Math.cos(turn) - dz * Math.sin(turn)) < 1 && dx * Math.sin(turn) + dz * Math.cos(turn) < lip[2];
  }
  /** The lid bends before the lock gives, in radians. */
  bend(angle: number): void { if (!this.open && this.lid) this.lid.rotation.x = angle; }
  override update(seconds: number): boolean {
    if (!this.open || this.amount >= 1) return false;
    this.amount = Math.min(1, this.amount + seconds / BOOT.seconds);
    this.pose();
    return true;
  }
  private pose(): void {
    // It jumps open, rises on its struts, and swings a little at the top.
    const t = this.amount - 1, high = 1 + 2.1 * t * t * t + 1.1 * t * t;
    if (this.lid) this.lid.rotation.x = BOOT.angle * Math.max(0, high);
  }
  get verb(): string { return this.open ? en.verbs.search : this.canPry() ? en.verbs.pry : en.verbs.try; }
  use(): UseResult {
    if (this.open) return { search: true };
    if (!this.canPry()) { this.noise('locked'); return { say: en.bootLocked }; }
    this.noise('burst');
    this.open = true;
    this.storage = this.id;
    return { say: en.pried };
  }
  override get state(): number { return this.open ? 1 : 0; }
  override set state(value: number) { this.open = value !== 0; this.storage = this.open ? this.id : null; this.amount = this.open ? 1 : 0; this.pose(); }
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

/** A door that needs a key. Once open it is like any other. */
export class Locked extends Hinge {
  /** Somebody has found it locked. */
  tried = false;
  /** Called whenever the key turns. */
  unlocked: () => void = () => {};
  /** Something in the hand could break the lock. */
  canPry: () => boolean = () => false;
  constructor(private readonly free: () => boolean, private readonly refusal: string, private readonly broken: () => void, ...rest: ConstructorParameters<typeof Hinge>) { super(...rest); }
  override get verb(): string { return this.free() ? super.verb : this.canPry() ? en.verbs.pry : en.verbs.try; }
  override use(player: Walker): UseResult {
    if (this.free()) { this.unlocked(); return super.use(player); }
    if (this.canPry()) { this.broken(); this.noise('pry'); super.use(player); return { say: en.pried }; }
    this.tried = true;
    this.noise('locked');
    return { say: this.refusal };
  }
}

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
  /** Where the place it belongs to begins in the world. `at` is measured from there. */
  origin: Vec3 = [0, 0, 0];
  private left = 0;
  constructor(id: string, private readonly stream: THREE.Object3D, private readonly pour: (seconds: number) => void = () => {}) {
    super(id, 'tap');
    stream.visible = false;
  }
  get verb(): string { return en.verbs.drinkFrom; }
  /** Drinking has a movement of its own. */
  override get touch(): Touch | null { return this.dry ? 'hold' : null; }
  use(): UseResult {
    if (!this.dry) return { sip: this };
    this.noise('locked');
    return { say: en.tapDry };
  }

  /** Lets the water run for a moment. */
  run(seconds: number): void { this.pour(seconds); this.left = Math.max(this.left, seconds); this.stream.visible = true; }

  /** Turned off early. */
  stop(): void { this.left = Math.min(this.left, 0.15); }

  override update(seconds: number): boolean {
    if (this.left > 0 && (this.left -= seconds) <= 0) this.stream.visible = false;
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
