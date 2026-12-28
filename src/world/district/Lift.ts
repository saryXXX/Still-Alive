import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { SoundName } from '../../audio/synth';
import { LIFT } from '../../balance/district';
import { en } from '../../i18n/en';
import { LAYER, type Vec3 } from '../../physics/Physics';
import type { Builder, Part } from '../apartment/Builder';
import { Interactable, type Touch, type UseResult, type Walker } from '../apartment/interactables';
import { DOOR_TOP } from '../apartment/Site';
import { picture } from '../apartment/textures';
import { FLOORS, HOME, STAIRS, STOREY } from './layout';
import { letters } from './Place';

/** The opening in the south wall of every landing. */
const DOOR = [10.95, 12.05] as const;
/** The gap in the wall is a little wider, and the frame hides its edges. */
export const LIFT_GAP = [DOOR[0] - 0.03, DOOR[1] + 0.03] as const;
const SOUTH = STAIRS.z[1], [L0, L1] = DOOR, MID = (L0 + L1) / 2;
/** The room inside, in apartment coordinates, and how high it is. */
const CABIN = { x: [10.72, 12.28], z: [8, 9.32], high: 2.24 } as const;
const heightOf = (floor: number): number => (floor - FLOORS) * STOREY;
/** Where the numbers sit on the panel: 0 below, 9 on top. */
const KEY = (floor: number): readonly [y: number, z: number] => [1.02 + Math.floor(floor / 2) * 0.092, 8.26 + (floor % 2 ? 0 : 0.092)];
const STEEL = '#8d8f8e', DARK = '#3b3d3e', BRASS = '#b18d4c', WALNUT = '#5a3a27';

/** A button that asks the lift for a floor: beside its doors on every landing, and ten of them inside. */
class Call extends Interactable {
  constructor(id: string, readonly floor: number, title: string, private readonly press: (floor: number) => UseResult) { super(id, 'lift'); this.title = title; }
  get verb(): string { return en.verbs.call; }
  override get touch(): Touch { return 'press'; }
  use(): UseResult { this.noise('click'); return this.press(this.floor); }
}

export interface LiftParts {
  b: Builder;
  add: <T extends Interactable>(thing: T) => T;
  sound: (name: SoundName, at: Vec3, seconds?: number) => void;
  /** Surface that shines while there is electricity. */
  shining: (colour: string, strength: number) => THREE.MeshStandardMaterial;
}

/** The lift of the house. The cabin is one room that changes floors while its doors are shut, so what rides in it never has to be carried by moving walls. */
export class Lift extends Interactable {
  /** Where the cabin is, and where it has to go. */
  private floor: number = FLOORS;
  private target: number | null = null;
  private next: number | null = null;
  /** How far the doors are open, 0 to 1. */
  private amount = 0;
  private wanted = false;
  private left = 0;
  /** Seconds of the ride so far, and all of them. */
  private ride: { gone: number; long: number } | null = null;
  private power = true;
  private inside = false;
  private readonly leaves: [THREE.Object3D, THREE.Object3D][] = [];
  /** What keeps people out of the shaft, and what hands meet instead of the cabin. */
  private readonly shut: RAPIER.Collider[][] = [];
  private readonly cabin: Part;
  private readonly digits: THREE.Texture | null;
  private readonly glow: THREE.Mesh;

  constructor(private readonly parts: LiftParts) {
    super('lift', 'lift');
    const { b, add, shining } = parts;
    const press = (floor: number) => this.call(floor);
    // The number above the doors, the same everywhere: a strip of ten figures behind a small window.
    const number = shining('#ff9d45', 1.7);
    number.color.set('#0d0906');
    this.digits = typeof document === 'undefined' ? null : picture(1280, 128, (c) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, 1280, 128);
      for (let i = 0; i < 10; i++) letters(c, String(i), i * 128 + 64, 70, 112, '#fff');
    });
    if (this.digits) { this.digits.repeat.x = 0.1; number.emissiveMap = this.digits; }

    for (let floor = 0; floor <= FLOORS; floor++) {
      const y = heightOf(floor), at = (x: number, h: number, z: number): Vec3 => [x, y + h, SOUTH + z], no = { touch: false } as const;
      // Frame of brushed steel, deep enough to hide where the leaves go.
      for (const [x0, x1] of [[L0 - 0.1, L0], [L1, L1 + 0.1]] as const) b.box('metal', STEEL, at(x0, 0, -0.055), at(x1, DOOR_TOP + 0.1, 0.022), { touch: false, grain: 1, round: 0.006 });
      b.box('metal', STEEL, at(L0, DOOR_TOP - 0.01, -0.055), at(L1, DOOR_TOP + 0.1, 0.022), { touch: false, grain: 0, round: 0.006 });
      b.box('metal', BRASS, at(L0 - 0.1, DOOR_TOP + 0.1, -0.06), at(L1 + 0.1, DOOR_TOP + 0.118, 0.02), { touch: false, round: 0.004 });
      b.box('metal', '#6f6c64', at(L0, -0.03, -0.03), at(L1, 0.003, 0.2), { touch: false, grain: 0 });
      // Floor indicator over the doors.
      b.box('gloss', '#15161a', at(MID - 0.13, DOOR_TOP + 0.15, -0.05), at(MID + 0.13, DOOR_TOP + 0.33, -0.019), { touch: false, round: 0.01 });
      b.mesh(new THREE.PlaneGeometry(0.13, 0.13), number, at(MID, DOOR_TOP + 0.24, -0.0515), [0, Math.PI, 0]);
      // The call button in its plate.
      b.box('metal', BRASS, at(L1 + 0.16, 0.98, -0.034), at(L1 + 0.28, 1.2, -0.019), { touch: false, round: 0.006 });
      b.tube('metal', '#d8d3c6', at(L1 + 0.22, 1.09, -0.036), 0.012, 0.026, 0.028, { touch: false, turn: [Math.PI / 2, 0, 0] });
      const landing = add(new Call(`lift-${floor}`, floor, en.things.lift, press));
      landing.at = at(L1 + 0.22, 1.09, -0.03);
      b.owned({ thing: landing }, () => { b.touch(at(L1 + 0.1, 0.8, -0.07), at(L1 + 0.32, 1.4, 0)); });
      const barred = [b.physics.addBox(this.world(at(L0, 0, 0)), this.world(at(L1, DOOR_TOP, 0.05)), LAYER.walk)];
      b.owned({ thing: landing }, () => { barred.push(b.touch(at(L0 - 0.1, 0, -0.03), at(L1 + 0.1, DOOR_TOP, 0.05))); });
      this.shut.push(barred);
      this.leaves.push([0, 1].map((i) => {
        const x0 = i ? MID + 0.002 : L0 - 0.004, x1 = i ? L1 + 0.004 : MID - 0.002, seam = i ? x0 : x1;
        const leaf = b.detached(() => {
          b.box('metal', '#a3a4a1', at(x0, 0.006, 0.03), at(x1, DOOR_TOP, 0.058), { touch: false, grain: 1, round: 0.003 });
          // Pressed ribs and a rubber edge.
          for (let k = 0; k < 4; k++) { const x = x0 + 0.1 + k * 0.115; b.box('metal', '#8c8e8b', at(x, 0.12, 0.027), at(x + 0.035, DOOR_TOP - 0.12, 0.0305), { touch: false, grain: 1, round: 0.0015 }); }
          b.box('matte', '#202122', at(seam - 0.006, 0.006, 0.0285), at(seam + 0.006, DOOR_TOP, 0.0595), no);
        });
        b.root.add(leaf);
        return leaf;
      }) as unknown as [THREE.Object3D, THREE.Object3D]);
      // Floor and lintel stay where they are on every storey. Only what is seen of the cabin travels.
      b.physics.addBox(this.world([CABIN.x[0] - 0.2, y - 0.2, SOUTH]), this.world([CABIN.x[1] + 0.2, y, CABIN.z[1] + 0.2]), LAYER.walk | LAYER.touch);
      b.solid(at(L0, DOOR_TOP, 0), at(L1, STOREY - 0.21, 0.2));
    }
    const low = heightOf(0), high = 3;
    for (const [min, max] of [
      [[STAIRS.x[0], low, SOUTH], [L0, high, SOUTH + 0.2]], [[L1, low, SOUTH], [STAIRS.x[1], high, SOUTH + 0.2]],
      [[CABIN.x[0] - 0.2, low, SOUTH + 0.2], [CABIN.x[0], high, CABIN.z[1]]], [[CABIN.x[1], low, SOUTH + 0.2], [CABIN.x[1] + 0.2, high, CABIN.z[1]]],
      [[CABIN.x[0] - 0.2, low, CABIN.z[1]], [CABIN.x[1] + 0.2, high, CABIN.z[1] + 0.2]],
    ] as [Vec3, Vec3][]) b.physics.addBox(this.world(min), this.world(max), LAYER.walk);
    // Behind every gap it is dark, and never the open sky.
    const shaft = new THREE.BoxGeometry(2.7, high - low, 2);
    shaft.setIndex([...shaft.index!.array].filter((_, i) => i < 30));
    b.mesh(shaft, new THREE.MeshBasicMaterial({ color: '#050505', side: THREE.BackSide }), [MID, (low + high) / 2, SOUTH + 0.003 + 1]);

    const lamp = shining('#ffe9c8', 2.6), glowing = shining('#ffb35c', 2.4);
    let ring: THREE.Mesh | null = null;
    this.cabin = b.part([MID, 0, SOUTH], undefined, () => {
      const [x0, x1] = CABIN.x, [z0, z1] = CABIN.z, H = CABIN.high, no = { touch: false } as const;
      b.box('terrazzo', '#4a4d4f', [x0 - 0.02, -0.05, SOUTH + 0.2], [x1 + 0.02, 0.001, z1 + 0.02], { touch: false, grain: 0 });
      b.box('metal', '#6f6c64', [x0 + 0.05, 0.001, z0 + 0.07], [x1 - 0.05, 0.003, z0 + 0.085], no);
      b.box('metal', DARK, [x0 - 0.02, H, SOUTH + 0.07], [x1 + 0.02, H + 0.04, z1 + 0.02], no);
      // Walls: steel below, walnut above, with a brass line between them.
      const wall = (min: Vec3, max: Vec3, along: 'x' | 'z') => {
        b.box('metal', STEEL, min, [max[0], 0.94, max[2]], { touch: false, grain: 1 });
        b.box('metal', BRASS, [min[0], 0.94, min[2]], [max[0], 0.955, max[2]], { touch: false, grain: along === 'x' ? 0 : 2 });
        b.box('wood', WALNUT, [min[0], 0.955, min[2]], max, { touch: false, grain: 1 });
      };
      wall([x0 - 0.02, 0, z1], [x1 + 0.02, H, z1 + 0.02], 'x');
      wall([x0 - 0.02, 0, z0], [x0, H, z1], 'z'); wall([x1, 0, z0], [x1 + 0.02, H, z1], 'z');
      // The front beside and above the doors, also from its edge.
      for (const [a, c] of [[x0 - 0.02, L0 - 0.005], [L1 + 0.005, x1 + 0.02]] as const) b.box('metal', STEEL, [a, 0, SOUTH + 0.07], [c, H, z0], { touch: false, grain: 1 });
      b.box('metal', STEEL, [L0 - 0.005, DOOR_TOP - 0.01, SOUTH + 0.07], [L1 + 0.005, H, z0], { touch: false, grain: 0 });
      b.box('terrazzo', '#4a4d4f', [L0 - 0.005, -0.05, SOUTH + 0.2], [L1 + 0.005, 0.001, z0], { touch: false, grain: 0 });
      // Skirting, corners, and a rail to hold on to.
      for (const [a, c] of [[[x0, 0, z1 - 0.012], [x1, 0.1, z1]], [[x0, 0, z0], [x0 + 0.012, 0.1, z1]], [[x1 - 0.012, 0, z0], [x1, 0.1, z1]]] as [Vec3, Vec3][]) b.box('metal', DARK, a, c, no);
      for (const x of [x0 + 0.5, x1 - 0.5]) b.box('metal', BRASS, [x - 0.005, 0.98, z1 - 0.006], [x + 0.005, H - 0.06, z1], no);
      b.tube('metal', BRASS, [MID, 0.9, z1 - 0.06], x1 - x0 - 0.16, 0.017, 0.017, { touch: false, turn: [0, 0, Math.PI / 2] });
      for (const x of [x0 + 0.2, MID, x1 - 0.2]) b.tube('metal', BRASS, [x, 0.9, z1 - 0.03], 0.06, 0.011, 0.011, { touch: false, turn: [Math.PI / 2, 0, 0], segments: 10 });
      // Ceiling with one large lamp behind milk glass.
      b.box('metal', BRASS, [MID - 0.47, H - 0.028, 8.24], [MID + 0.47, H, 9.08], { touch: false, round: 0.006 });
      b.box('gloss', '#e8e2d4', [MID - 0.44, H - 0.03, 8.27], [MID + 0.44, H - 0.01, 9.05], no);
      b.mesh(new THREE.PlaneGeometry(0.86, 0.76), lamp, [MID, H - 0.0315, 8.66], [Math.PI / 2, 0, 0]);
      // The panel: ten numbers, and the floor above them.
      b.box('metal', '#b9b8b2', [x1 - 0.012, 0.93, 8.17], [x1, 1.72, 8.45], { touch: false, grain: 1, round: 0.004 });
      b.box('gloss', '#15161a', [x1 - 0.017, 1.53, 8.23], [x1 - 0.011, 1.67, 8.39], no);
      b.mesh(new THREE.PlaneGeometry(0.11, 0.11), number, [x1 - 0.0185, 1.6, 8.31], [0, -Math.PI / 2, 0]);
      const face = typeof document === 'undefined' ? null : picture(320, 160, (c) => {
        c.fillStyle = '#e9e5da'; c.fillRect(0, 0, 320, 160);
        for (let i = 0; i < 10; i++) letters(c, String(i), (i % 5) * 64 + 32, Math.floor(i / 5) * 80 + 43, 50, '#26231f');
      });
      const printed = shining('#fff1d6', 0.16);
      if (face) { printed.map = printed.emissiveMap = face; printed.color.set('#ffffff'); }
      for (let floor = 0; floor <= FLOORS; floor++) {
        const [y, z] = KEY(floor), key = new THREE.CircleGeometry(0.031, 24), uv = key.getAttribute('uv');
        b.tube('metal', '#8f8d86', [x1 - 0.016, y, z], 0.012, 0.036, 0.038, { touch: false, turn: [0, 0, Math.PI / 2] });
        // The circle takes the middle of its cell, which is a little higher than wide.
        for (let i = 0; i < uv.count; i++) uv.setXY(i, ((floor % 5) + uv.getX(i)) / 5, 1 - (Math.floor(floor / 5) + 0.1 + (1 - uv.getY(i)) * 0.8) / 2);
        b.mesh(key, printed, [x1 - 0.0225, y, z], [0, -Math.PI / 2, 0]);
        const thing = add(new Call(`lift-to-${floor}`, floor, floor ? en.floor(floor) : en.groundFloor, press));
        thing.at = [x1, y, z];
        b.owned({ thing }, () => { b.touch([x1 - 0.03, y - 0.045, z - 0.045], [x1, y + 0.045, z + 0.045]); });
      }
      ring = b.mesh(new THREE.RingGeometry(0.031, 0.04, 28), glowing, [x1 - 0.0235, 0, 0], [0, -Math.PI / 2, 0]);
    });
    this.glow = ring!;
    this.glow.visible = false;
    this.settle();
  }

  private world([x, y, z]: Vec3): Vec3 { return [x + HOME[0], y + HOME[1], z + HOME[2]]; }

  get verb(): string { return en.verbs.call; }
  use(): UseResult { return this.call(this.floor); }
  get openness(): number { return this.amount * this.amount * (3 - 2 * this.amount); }
  /** How much of the light in the cabin reaches the eyes: all of it inside, and what comes through the doors outside. */
  get lit(): number { return this.power ? Math.max(this.inside ? 1 : 0, this.openness) : 0; }
  get shownFloor(): number { return this.ride && this.target !== null ? Math.round(this.floor + (this.target - this.floor) * Math.min(1, this.ride.gone / this.ride.long)) : this.floor; }
  get riding(): boolean { return this.ride !== null; }

  override get state(): number { return this.floor; }
  override set state(value: number) {
    this.floor = Math.min(FLOORS, Math.max(0, Math.round(value)));
    this.target = this.next = this.ride = null;
    this.wanted = false;
    this.amount = 0;
    this.settle();
  }

  /** Without electricity it stays where it is. Whoever rides at that moment still arrives: that is what the batteries are for. */
  cutPower(): void { this.power = false; if (!this.ride) this.target = null; this.next = null; }

  private call(floor: number): UseResult {
    if (!this.power) return { say: en.liftDead };
    if (this.ride) { if (floor !== this.target) this.next = floor; }
    else if (floor === this.floor) { this.target = null; this.open(); }
    else this.target = floor;
    return null;
  }

  private open(): void {
    if (!this.wanted) this.parts.sound('slideOpen', this.door);
    this.wanted = true;
    this.left = LIFT.open;
  }
  private get door(): Vec3 { return [MID, heightOf(this.floor) + 1, SOUTH]; }

  override update(seconds: number, player: Walker): boolean {
    const { x, y, z } = player.position, px = x - HOME[0], pz = z - HOME[2], here = Math.abs(y - HOME[1] - heightOf(this.floor)) < 0.8;
    this.inside = here && px > CABIN.x[0] - 0.05 && px < CABIN.x[1] + 0.05 && pz > SOUTH + 0.05 && pz < CABIN.z[1] + 0.1;
    const between = here && px > L0 - 0.1 && px < L1 + 0.1 && pz > SOUTH - 0.32 && pz < CABIN.z[0] + 0.2;
    if (this.ride) this.travel(seconds, player);
    else if (this.target !== null) {
      // Nobody gets squeezed: the doors wait until the way between them is free.
      if (between) { if (!this.wanted) this.open(); }
      else if (this.wanted && (this.left -= seconds) < LIFT.open - 0.5) { this.wanted = false; this.parts.sound('slideOpen', this.door); }
      if (!this.wanted && this.amount === 0) {
        const long = LIFT.start + Math.abs(this.target - this.floor) * LIFT.perFloor;
        this.ride = { gone: 0, long };
        this.parts.sound('liftRide', this.inside ? [px, y - HOME[1] + 2, pz] : this.door, long);
      }
    } else if (this.inside || (between && this.amount > 0)) { if (!this.wanted) this.open(); this.left = LIFT.open; }
    else if (this.wanted && this.power && (this.left -= seconds) <= 0) { this.wanted = false; this.parts.sound('slideOpen', this.door); }
    if (!this.ride && this.target === null && this.next !== null && !this.wanted) { this.target = this.next === this.floor ? null : this.next; this.next = null; }

    const before = this.amount, to = this.wanted ? 1 : 0;
    this.amount = to > before ? Math.min(1, before + seconds / LIFT.doors) : Math.max(to, before - seconds / LIFT.doors);
    this.settle();
    return this.amount !== before;
  }

  private travel(seconds: number, player: Walker): void {
    const { ride, target } = this;
    ride!.gone += seconds;
    if (ride!.gone < ride!.long) return;
    // Everything in the cabin arrives with it. Behind closed doors every floor looks alike.
    if (this.inside) player.carry((target! - this.floor) * STOREY);
    this.floor = target!;
    this.target = this.ride = null;
    this.parts.sound('liftBell', this.door);
    this.open();
  }

  /** Puts everything where it belongs now. */
  private settle(): void {
    const slide = this.openness * 0.545, y = heightOf(this.floor);
    this.leaves.forEach(([west, east], floor) => { const by = floor === this.floor ? slide : 0; west.position.x = -by; east.position.x = by; });
    this.shut.forEach((all, floor) => { for (const one of all) one.setEnabled(floor !== this.floor || this.openness < 0.75); });
    const { group, body, pivot } = this.cabin;
    group.position.y = y;
    // Seen only through its doors.
    group.visible = this.inside || this.amount > 0;
    const [bx, by, bz] = this.world([pivot[0], y, pivot[2]]);
    body.setTranslation({ x: bx, y: by, z: bz }, true);
    if (this.digits) this.digits.offset.x = this.shownFloor / 10;
    this.glow.visible = this.target !== null && this.power;
    if (this.target !== null) { const [ky, kz] = KEY(this.target); this.glow.position.y = ky; this.glow.position.z = kz - pivot[2]; }
    this.at = this.door;
  }
}
