import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import type { DayLight } from '../dayLight';
import type { Shelf } from '../apartment/Frame';
import { DOOR_TOP, type Opening } from '../apartment/Site';
import { KERB } from './layout';
import { createPlaceLight, setOpening, shineIn, skyLight, throughOpening } from './light';
import { DistrictPlace, type PlaceParts } from './Place';

export interface ShopPlan { name: 'grocery' | 'pharmacy'; x: readonly [number, number]; z: readonly [number, number]; /** Height of the room. */ high: number; door: readonly [number, number]; windows: readonly (readonly [number, number])[]; /** The street lies north (-1) or south (1) of the shop. */ out: 1 | -1; paint: string; floor: string; }

/** Boards of the steel shelves, by height, with the free space above each. */
const BOARDS = [[0.59, 0.44], [1.06, 0.45], [1.54, 0.4]] as const;
export const SHELF_WIDE = 1.02, SHELF_DEEP = 0.467;
const SCALE = 0.093, GLASS_TOP = 2.95, SILL = 0.38;
export type Side = 'north' | 'south' | 'east' | 'west';
const TOWARD: Record<Side, readonly [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };

/** A shop on the ground floor: one room with a glass front. Its floor is at height 0. */
export abstract class Shop extends DistrictPlace {
  protected readonly tubes = this.shining('#eef4ea', 2.4);
  protected readonly face: number;

  constructor(parts: PlaceParts, protected readonly plan: ShopPlan) {
    super(parts, createPlaceLight([plan.x[0], KERB, plan.z[0]], [plan.x[1], KERB + plan.high, plan.z[1]], { place: plan.name }), [0, KERB, 0]);
    this.ceiling = plan.high;
    const { b } = this, [x0, x1] = plan.x, [z0, z1] = plan.z, { out, high } = plan;
    this.face = out < 0 ? z0 : z1;
    b.box('terrazzo', plan.floor, [x0 - 0.1, -0.12, z0 - 0.3], [x1 + 0.1, 0.001, z1 + 0.3], { grain: 0 });
    b.solid([x0 - 0.1, -0.3, z0 - 0.3], [x1 + 0.1, 0, z1 + 0.3]);
    b.footprints.length = 0;
    b.box('wall', '#c9c5b8', [x0 - 0.1, high, z0 - 0.15], [x1 + 0.1, high + 0.1, z1 + 0.15]);
    this.wall('z', x0 - 0.1, x0, z0, z1, [null, plan.paint]);
    this.wall('z', x1, x1 + 0.1, z0, z1, [plan.paint, null]);
    const back = out < 0 ? z1 : z0;
    this.wall('x', out < 0 ? back : back - 0.1, out < 0 ? back + 0.1 : back, x0, x1, out < 0 ? [plan.paint, null] : [null, plan.paint]);
    const holes: Opening[] = [...plan.windows.map(([from, to]) => ({ from, to, y0: SILL, y1: GLASS_TOP })), { from: plan.door[0], to: plan.door[1], y0: 0, y1: GLASS_TOP }].sort((a, c) => a.from - c.from);
    this.wall('x', out < 0 ? z0 - 0.14 : z1, out < 0 ? z0 : z1 + 0.14, x0, x1, out < 0 ? [null, plan.paint] : [plan.paint, null], holes);
    for (const w of plan.windows) this.shopWindow(w);
    this.entrance();
    const open = plan.windows.reduce((s, [a, c]) => s + c - a, plan.door[1] - plan.door[0]);
    const wide = [...plan.windows].sort((a, c) => c[1] - c[0] - (a[1] - a[0]))[0]!, rest = plan.windows.find((w) => w !== wide);
    const y = KERB + (SILL + GLASS_TOP) / 2, tall = (GLASS_TOP - SILL) / 2;
    setOpening(this.light, 0, [(wide[0] + wide[1]) / 2, y, this.face], [(wide[1] - wide[0]) / 2, tall, 0], [0, 0, -out]);
    setOpening(this.light, 1, [(plan.door[0] + plan.door[1]) / 2, KERB + 1.45, this.face], [(plan.door[1] - plan.door[0]) / 2, 1.45, 0], [0, 0, -out]);
    if (rest) setOpening(this.light, 2, [(rest[0] + rest[1]) / 2, y, this.face], [(rest[1] - rest[0]) / 2, tall, 0], [0, 0, -out]);
    this.share = (open * 2.5) / ((x1 - x0) * (z1 - z0));
  }
  private readonly share: number;

  private at(x: number, y: number, d: number): Vec3 { return [x, y, this.face + d * this.plan.out]; }
  private span(x0: number, y0: number, d0: number, x1: number, y1: number, d1: number): [Vec3, Vec3] {
    const p = this.at(x0, y0, d0), q = this.at(x1, y1, d1);
    return [[x0, y0, Math.min(p[2], q[2])], [x1, y1, Math.max(p[2], q[2])]];
  }

  private shopWindow([x0, x1]: readonly [number, number]): void {
    const { b } = this, t = 0.05, dark = '#3a3d3b';
    const bar = (a: number, c: number, p: number, q: number) => b.box('metal', dark, ...this.span(a, c, 0.05, p, q, 0.11), { round: 0.005 });
    bar(x0, SILL, x1, SILL + t); bar(x0, GLASS_TOP - t, x1, GLASS_TOP);
    const panes = Math.max(1, Math.round((x1 - x0) / 1.6));
    for (let i = 0; i <= panes; i++) { const x = x0 + t / 2 + ((x1 - x0 - t) * i) / panes; bar(x - t / 2, SILL + t, x + t / 2, GLASS_TOP - t); }
    b.box('glass', '#b9ccd2', ...this.span(x0 + t, SILL + t, 0.078, x1 - t, GLASS_TOP - t, 0.082));
  }

  /** A glass door beside a fixed pane. */
  private entrance(): void {
    const { b, plan: { door: [x0, x1], name } } = this, split = x1 - 0.98, dark = '#3a3d3b';
    const bar = (a: number, c: number, p: number, q: number) => b.box('metal', dark, ...this.span(a, c, 0.03, p, q, 0.11), { round: 0.005 });
    bar(x0, 0, x0 + 0.04, GLASS_TOP); bar(x1 - 0.02, 0, x1, GLASS_TOP); bar(split - 0.04, 0, split, DOOR_TOP); bar(x0, DOOR_TOP, x1, DOOR_TOP + 0.06);
    b.box('glass', '#b9ccd2', ...this.span(x0 + 0.04, DOOR_TOP + 0.06, 0.068, x1 - 0.02, GLASS_TOP, 0.072));
    if (split - x0 > 0.15) { b.box('glass', '#b9ccd2', ...this.span(x0 + 0.04, 0.05, 0.068, split - 0.04, DOOR_TOP, 0.072)); bar(x0, 0, split, 0.06); b.solid(...this.span(x0, 0, 0.02, split - 0.01, DOOR_TOP, 0.12)); }
    this.door(`${name}-door`, 'x', this.at(0, 0, 0.07)[2], split, x1 - 0.02, [name, 'street'], { colour: dark, material: 'metal', name: 'shopDoor', glass: true, into: -this.plan.out as 1 | -1 });
  }

  /** Steel shelves against (x, z), looking toward `side`. With an id they can be searched. */
  protected rack(x: number, z: number, side: Side, id?: string): void {
    const { b } = this, [fx, fz] = TOWARD[side], along = [fz, -fx] as const, wide = SHELF_WIDE - 0.08, deep = SHELF_DEEP - 0.06;
    const turn = fx ? Math.PI / 2 : 0, box = b.boxOf('shelves', [x, 0, z], turn, SCALE);
    b.model('shelves', [x, 0, z], turn, { scale: SCALE, touch: false });
    b.solid(box[0], box[1]);
    if (!id) { b.touch(box[0], box[1]); return; }
    const shelf = ([y, clear]: readonly [number, number]): Shelf => ({
      corner: [x - (along[0] * wide) / 2 - (fx * deep) / 2, y, z - (along[1] * wide) / 2 - (fz * deep) / 2], across: [along[0] * wide, along[1] * wide], forward: [fx * deep, fz * deep], clear, part: null,
    });
    this.shelving(id, 'shelf', [x, 1, z], 6, 2, BOARDS.map(shelf));
    // Prices along the edges, for things that are long gone.
    for (const [y] of BOARDS) for (const u of [-0.34, -0.1, 0.17, 0.36]) {
      const px = x + along[0] * u + fx * (SHELF_DEEP / 2 + 0.004), pz = z + along[1] * u + fz * (SHELF_DEEP / 2 + 0.004), hx = Math.abs(along[0]) * 0.03 + 0.002, hz = Math.abs(along[1]) * 0.03 + 0.002;
      b.box('cloth', u > 0.3 ? '#c9b23c' : '#e2dccb', [px - hx, y - 0.032, pz - hz], [px + hx, y - 0.006, pz + hz], { touch: false });
    }
  }

  /** Lights on the ceiling. The first four also shine. */
  protected strips(places: readonly (readonly [number, number])[], along: 'x' | 'z'): void {
    const { b, plan: { high } } = this;
    places.forEach(([x, z], i) => {
      const hx = along === 'x' ? 0.62 : 0.07, hz = along === 'x' ? 0.07 : 0.62;
      b.box('matte', '#b7b4aa', [x - hx - 0.03, high - 0.05, z - hz - 0.03], [x + hx + 0.03, high, z + hz + 0.03], { touch: false });
      b.mesh(new THREE.PlaneGeometry(hx * 2, hz * 2), this.tubes, [x, high - 0.052, z], [Math.PI / 2, 0, 0]);
      if (i < 4) this.light.uLampAt.value[i]!.set(x, KERB + high - 0.12, z);
    });
    this.lampCount = Math.min(4, places.length);
  }
  private lampCount = 0;

  /** Papers and packaging that nobody picks up. */
  protected litter(count: number, seed: number): void {
    const { b, plan: { x: [x0, x1], z: [z0, z1] } } = this, r = (i: number, k: number) => Math.abs(Math.sin((i + seed) * 12.9898 + k * 78.233) * 43758.5453) % 1;
    for (let i = 0; i < count; i++) {
      const x = x0 + 0.3 + r(i, 1) * (x1 - x0 - 0.6), z = z0 + 0.3 + r(i, 2) * (z1 - z0 - 0.6), s = 0.04 + r(i, 3) * 0.08;
      b.box(i % 3 ? 'cloth' : 'matte', ['#d6cfbd', '#b9a27c', '#c4c0b2', '#8f3b2c', '#5f7a86'][i % 5]!, [x - s, 0.002, z - s * 0.7], [x + s, 0.005, z + s * 0.7], { touch: false, turn: [0, r(i, 4) * 6, 0] });
    }
  }

  override relight(day: DayLight): void {
    super.relight(day);
    const sky = skyLight(day), { uRoom, uLampLight } = this.light;
    uRoom.value.set(0.02, 0.023, 0.03).addScaledVector(sky, 0.55 * this.share);
    if (this.power) uRoom.value.add(new THREE.Vector3(0.12, 0.125, 0.112));
    // Houses across the road take away part of the sky.
    for (const i of [0, 1, 2]) shineIn(this.light, i, sky, 0.42);
    for (let i = 0; i < this.lampCount; i++) uLampLight.value[i]!.set(1.5, 1.6, 1.45).multiplyScalar(this.power ? 1 : 0);
    this.light.bounce!.shine([throughOpening(sky, 0.42), uLampLight.value[0]!]);
  }
}
