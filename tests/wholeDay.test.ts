import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { choicesFor, createProfile } from '../src/balance/difficulty';
import { ITEMS, type ItemKind } from '../src/balance/items';
import { FIXED_STEP } from '../src/core/GameLoop';
import { Run } from '../src/core/Run';
import type { Openable } from '../src/world/apartment/interactables';
import type { Quarter } from '../src/people/Ways';
import { Physics } from '../src/physics/Physics';
import { NO_INPUT } from '../src/player/PlayerController';
import { readState } from '../src/save/RunState';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { GROCERY, HOME, PHARMACY } from '../src/world/district/layout';
import './apartmentHelpers';

/** A whole day on foot, from waking up to the next morning: about five minutes of computing, so it only runs when it is asked for: `VITE_PLAY=survivor npx vitest run tests/wholeDay.test.ts`. */
const LEVEL = import.meta.env.VITE_PLAY as 'story' | 'survivor' | 'harsh' | 'stillAlive' | undefined;
const RAW = new Set<ItemKind>(['potato', 'rice', 'pasta', 'lentils', 'onion', 'peas', 'stock']);
type Point = readonly [x: number, z: number];

class Day {
  readonly run: Run;
  readonly said: string[] = [];
  private at = 0;
  constructor(level: NonNullable<typeof LEVEL>, seed: number) {
    this.run = new Run(createProfile(choicesFor(level)), plainMaterials(), createRoomLight(new THREE.Vector3(...HOME)), seed);
    this.run.people.prepare();
  }
  get state(): string {
    const { needs: n, clock, here, belongings, illness } = this.run, p = (v: number) => `${Math.round(v * 100)}`;
    return `day ${clock.day} ${clock.label} ${here.padEnd(9)} health ${p(n.health)} food ${p(n.food)} water ${p(n.water)} rest ${p(n.rest)} warmth ${p(n.warmth)} load ${belongings.weight.toFixed(1)} kg ill ${JSON.stringify(illness.state).slice(0, 120)}`;
  }
  tell(what: string): void { const line = `${this.state} | ${what}`; this.said.push(line); console.log(line); }
  step(input = NO_INPUT, yaw = 0, pitch = 0): void {
    this.run.update(FIXED_STEP, input, yaw, pitch);
    expect(this.run.needs.died, this.said.at(-1)).toBeFalsy();
    if (++this.at % 3600 === 0) this.sustain();
  }
  wait(seconds: number): void { for (let i = 0; i < seconds * 60; i++) this.step(); }
  until(minute: number): void { while (this.run.clock.totalMinutes < minute) this.step(); }
  /** Walks straight to a point of the world. */
  walk(points: readonly Point[]): void {
    for (const [x, z] of points) {
      let there = false, stuck = false, was: Point = [0, 0];
      for (let i = 0; i < 60 * 40 && !there; i++) { const { x: px, z: pz } = this.run.player.position; there = Math.hypot(x - px, z - pz) < 0.2; if (i % 120 === 0) { stuck = i > 0 && Math.hypot(px - was[0], pz - was[1]) < 0.3; was = [px, pz]; } if (!there) this.step({ ...NO_INPUT, forward: 1, side: stuck && i % 120 < 50 ? (i % 240 < 120 ? 1 : -1) : 0 }, Math.atan2(-(x - px), -(z - pz))); }
      const { x: px, y, z: pz } = this.run.player.position;
      expect(there, `${this.said.at(-1)}\nstuck at ${px.toFixed(2)} ${y.toFixed(2)} ${pz.toFixed(2)} on the way to ${x} ${z}`).toBe(true);
    }
  }
  /** Finds the way through a street, as everybody else does. */
  go(quarter: Quarter, to: Point): void {
    const { x, z } = this.run.player.position, way = this.run.people.waysIn(quarter).find([x, z], to);
    expect(way, `${this.said.at(-1)}\nno way from ${x.toFixed(1)} ${z.toFixed(1)} to ${to}`).toBeTruthy();
    for (const { at, gate } of way!) { if (gate && this.run.district.thing(gate.id)) this.open(gate.id); this.walk([at]); }
  }
  /** Turns until the thing is in view and in reach, as with real eyes. */
  see(id: string): void {
    for (const pitch of [-0.1, -0.45, -0.8, 0.2, -1.1]) for (let i = 0; i < 48; i++) { this.step(NO_INPUT, (i * Math.PI) / 24, pitch); if (this.run.focus?.id === id) return; }
    const { x, y, z } = this.run.player.position; expect.unreachable(`${this.said.at(-1)}\n${id} cannot be reached from ${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`);
  }
  use(id: string): unknown { this.see(id); const said = this.run.use(); this.wait(0.2); return said; }
  open(id: string): void { const thing = this.run.thing(id) as Openable; if (thing.open) return; this.use(id); this.wait(1.2); expect(thing.open, `${id}: ${this.said.at(-1)}`).toBe(true); }
  shut(id: string): void { const thing = this.run.thing(id) as Openable; if (thing.open) { this.use(id); this.wait(1); } }
  /** Searches everything in reach from here, and takes what is wanted, as far as it can be carried. */
  search(wanted: (kind: ItemKind) => boolean): string[] {
    const { run } = this, { belongings } = run, seen = new Set<string>(), got: string[] = [];
    for (const pitch of [0.25, -0.1, -0.35, -0.65, -1]) for (let i = 0; i < 40; i++) {
      this.step(NO_INPUT, (i * Math.PI) / 20, pitch);
      const store = run.focus?.storage;
      if (!store || seen.has(store) || (run.focus as Openable).verb === 'Force open') continue;
      seen.add(store);
      if (run.search() !== store) continue;
      for (const { uid, kind } of [...(belongings.byPlace() as Iterable<[string, readonly { uid: number; kind: ItemKind }[]]>)].filter(([id]) => id === store).flatMap(([, all]) => [...all])) if (wanted(kind) && typeof belongings.take(uid) === 'number') got.push(kind);
    }
    return got;
  }
  /** Eats and drinks from what is carried, once a need is lower than it should be. */
  sustain(): void {
    const { run } = this, { needs, belongings } = run;
    for (const need of ['water', 'food'] as const) if (needs[need] < 0.45) {
      const one = belongings.within([]).find(({ kind, left, cloudy }) => (need === 'water' ? ITEMS[kind].drink && left !== 0 && !cloudy : ITEMS[kind].food && !RAW.has(kind)));
      if (one) run.consume(one.uid, Math.max(1, run.helpings(one.uid).full));
    }
  }
}

describe.skipIf(!LEVEL)(`a whole day on ${LEVEL}`, () => {
  beforeAll(() => Physics.load());
  it('can be lived through, and ends in number 4 and in the own bed', () => {
    const day = new Day(LEVEL!, Number(import.meta.env.VITE_SEED ?? 1)), { run } = day, { belongings } = run;
    const local = (x: number, z: number): Point => [x + HOME[0], z + HOME[2]], LOOK = { yaw: 0, pitch: 0, crouch: false };
    const down: Point[] = ([[12.3, 5.15], [15.9, 5.15], [15.9, 7.05], [12.3, 7.05]] as const).map(([x, z]) => local(x, z)), up = [...down].reverse().slice(1);
    const has = (kind: ItemKind) => belongings.within([]).some((one) => one.kind === kind), carried = () => { const n: Partial<Record<ItemKind, number>> = {}; for (const { kind, count } of belongings.within([])) n[kind] = (n[kind] ?? 0) + count; return Object.entries(n).map(([k, c]) => `${c} ${k}`).join(', '); };
    const hold = (kind: ItemKind) => { let one = belongings.belt.stacks.find((x) => x.kind === kind); if (!one) { const other = belongings.within([]).find((x) => x.kind === kind); expect(other, `no ${kind}`).toBeTruthy(); belongings.send(other!.uid, [belongings.belt]); one = belongings.belt.stacks.find((x) => x.kind === kind); } expect(one, `${kind} on the belt`).toBeTruthy(); if (belongings.inHand?.uid !== one!.uid) belongings.hold(one!.x); };
    const leave = () => { day.walk([local(7.5, 5.02), local(9.6, 5.02)]); day.open('front-door'); day.walk([local(10.0, 4.95), local(11.5, 5.05)]); for (let n = 0; n < 9; n++) day.walk([...down, ...(n < 8 ? [local(12.15, 6.6), local(12.15, 5.3)] : [])]); day.walk([local(11.6, 6.6), local(11.5, 6.5), local(11.5, 1.2)]); day.open('house-door'); day.walk([local(11.55, 0.3), local(11.55, -1.5)]); expect(run.here).toBe('street'); };
    const home = () => { day.go('street', local(11.55, -1.5) as Point); day.open('house-door'); day.walk([local(11.55, 1.2), local(11.5, 5.6)]); for (let n = 0; n < 9; n++) day.walk([local(12.15, 7.05), ...up, ...(n < 8 ? [local(12.15, 5.3)] : [])]); day.open('front-door'); day.walk([local(11.4, 5.05), local(9.6, 5.05)]); expect(run.here).toBe('hall'); };
    const kcal = () => belongings.within([]).reduce((sum, { kind, count }) => sum + (ITEMS[kind].food?.kcal ?? 0) * count, 0), useful = (kind: ItemKind) => !['bleach', 'cleaner', 'towel', 'toiletRoll', 'cap', 'scarf', 'jeans', 'hoodie', 'trainers', 'planks', 'canister', 'jug', 'pot', 'pan', 'workTrousers', 'linedTrousers', 'winterJacket', 'boots', 'foodBox', 'gas', 'raincoat', 'axe', 'saw', 'hammer', 'nails', 'tape', 'thread', 'cloth', 'wrench'].includes(kind);

    day.tell('awake');
    // Morning at home: the bag, something to drink, and food for the day.
    run.thing('backpack')!.use(run.player); day.wait(1);
    const own = (kind: ItemKind) => [...belongings.byPlace()].find(([id, all]) => !/^(car|boot|luggage|grocery|pharmacy|flat|teo|tilia|depot|garage|laundry|shed|lobby)/.test(id) && all.some((one) => one.kind === kind))?.[1].find((one) => one.kind === kind);
    for (const kind of ['water', 'water', 'jerky', 'crackers', 'chocolate', 'bandage', 'painkillers', 'torch', 'batteries'] as const) { const one = own(kind); if (one) belongings.take(one.uid); }
    day.tell(`packed: ${carried()}`);
    run.player.stand([7 + HOME[0], HOME[1] + 0.02, 5.02 + HOME[2]]); day.wait(0.5);
    leave();
    day.tell('in the street');

    // The van, whose seats nobody locked on most seeds: a crowbar.
    const ring = (quarter: Quarter, id: string, [cx, cz]: Point) => { const ways = run.people.waysIn(quarter), { x, z } = run.player.position; for (const r of [1.3, 1.6, 1.9, 2.3]) for (let n = 0; n < 16; n++) { const a = (n * Math.PI) / 8, spot: Point = [cx + Math.sin(a) * r, cz + Math.cos(a) * r]; if (!ways.free(spot) || !ways.find([x, z], spot)) continue; day.go(quarter, spot); for (const pitch of [-0.1, -0.5]) for (let t = 0; t < 24; t++) { day.step(NO_INPUT, (t * Math.PI) / 12, pitch); if (run.focus?.id.startsWith(id)) return true; } } return false; };
    expect(ring('street', 'car-van', [5.2, -7.2]) || ring('street', 'car-van', [7.2, -7.6]), 'the van').toBe(true);
    day.tell(`at the van: ${JSON.stringify(run.use())}`); day.wait(1.5);
    day.tell(`from the van: ${day.search((kind) => useful(kind) || kind === 'crowbar').join(' ')}`);
    expect(has('crowbar'), 'crowbar').toBe(true);

    // The room of the caretaker: bolt cutters.
    day.go('street', local(11.55, -1.5) as Point); day.open('house-door'); day.walk([local(11.55, 1.2), local(11.3, 2.62)]);
    hold('crowbar'); day.tell(`caretaker: ${JSON.stringify(day.use('caretaker-door'))}`); day.wait(1.5);
    day.walk([local(10.4, 2.62), local(9.4, 1.8)]);
    day.tell(`from the caretaker: ${day.search((kind) => useful(kind) && !['axe', 'saw', 'hammer', 'nails', 'tape'].includes(kind)).join(' ')}`);
    expect(has('boltCutters'), 'bolt cutters').toBe(true);
    day.walk([local(10.4, 2.62), local(11.3, 2.62), local(11.5, 1.2), local(11.55, -1.5)]);

    // The market and the pharmacy by day.
    const shop = (zone: string, [x0, x1, z0, z1]: readonly [number, number, number, number]) => { const ways = run.people.waysIn('street'), got: string[] = []; for (let x = x0; x <= x1; x += 1.3) for (let z = z0; z <= z1; z += 1.3) { const { x: a, z: b } = run.player.position; if (!ways.free([x, z]) || !ways.find([a, b], [x, z])) continue; day.go('street', [x, z]); got.push(...day.search(useful)); } day.tell(`${zone} (${run.here}): ${got.join(' ')}`); };
    shop('market', [GROCERY.x[0] + 0.8, GROCERY.x[1] - 0.8, GROCERY.z[0] + 0.9, GROCERY.z[1] - 0.8]);
    shop('pharmacy', [PHARMACY.x[0] + 0.8, PHARMACY.x[1] - 0.8, PHARMACY.z[0] + 0.8, PHARMACY.z[1] - 0.9]);
    home();
    day.tell(`home with ${kcal()} kcal: ${carried()}`);
    // What is heavy stays here until the night. The player rests, eats and waits.
    for (const one of [...belongings.within([])]) if (!['crowbar', 'boltCutters', 'water', 'jerky', 'crackers', 'bandage', 'painkillers', 'mask', 'gloves', 'torch', 'batteries', 'backpack', 'beans', 'sardines'].includes(one.kind) && !belongings.inHand) belongings.send(one.uid, [belongings.store('wardrobe-left'), belongings.store('dresser-drawer-1')]);
    day.until(21 * 60 + 15);
    day.tell('evening');

    // After ten: through the wire in the west, the courtyard and its back gate into the park.
    leave();
    day.go('street', [-18.3, -8.6]); day.until(22 * 60 + 1);
    hold('boltCutters'); day.see('wire-west'); run.startCutting(run.district.wire); day.wait(30);
    expect(run.district.wire.open, 'wire').toBe(true);
    for (let n = 0; n < 12 && run.player.position.x > -23; n++) { for (let k = 0; k < 30; k++) day.step({ ...NO_INPUT, forward: 1, jump: true }, Math.PI / 2); for (let k = 0; k < 18; k++) day.step({ ...NO_INPUT, forward: 1 }, Math.PI / 2); }
    expect(run.here).toBe('block'); day.tell('through the wire');
    day.go('block', [-34.5, -26.8]); day.walk([[-34.5, -27.3]]); day.open('courtyard-gate'); day.walk([[-34.5, -30], [-34.9, -46.0], [-31.25, -46.4], [-31.25, -50.4]]);
    hold('boltCutters'); day.see(run.district.block.backGate.id); run.use(); day.wait(2); day.walk([[-31.25, -53.2]]); expect(run.here).toBe('park');
    day.tell('in the park');
    day.go('north', [-18.06, -53.0]); day.walk([[-18.06, -53.6]]);

    // Number 4.
    day.open('house-door-4'); day.walk([[-18.06, -56.0]]); expect(run.here).toBe('stairs4'); day.tell('in number 4');
    const flight: Point[] = [[-17.6, -56.9], [-17.6, -60.05], [-19.2, -60.05], [-19.2, -56.8]];
    day.walk(flight); day.open('flat11-door'); day.walk([[-19.3, -56.75], [-20.9, -56.75]]); expect(run.here).toBe('flat11');
    const look = (spots: Point[]) => { const got: string[] = []; for (const spot of spots) { day.walk([spot]); got.push(...day.search(useful)); } return got.join(' '); };
    day.tell(`flat 11, living: ${look([[-21.2, -57.9], [-22.6, -56.2], [-23.4, -57.9], [-23.925, -59.5]])}`);
    day.open('flat11-kitchen-door'); day.tell(`flat 11, kitchen: ${look([[-23.925, -61.0], [-23.925, -62.5]])}`);
    day.open('flat11-bedroom-door'); day.tell(`flat 11, bedroom: ${look([[-23.925, -64.3], [-22.2, -65.9], [-20.95, -65.6], [-20.9, -64.2]])}`);
    day.walk([[-20.95, -65.6], [-22.2, -65.9], [-23.925, -64.3], [-23.925, -59.5], [-23.4, -57.9], [-20.9, -56.9], [-19.3, -56.75], [-19.2, -56.8]]);
    day.walk([...flight, [-17.7, -56.75]]);
    hold('crowbar'); day.tell(`flat 22: ${JSON.stringify(day.use('flat22-door'))}`); day.wait(1.5);
    const mask = belongings.within([]).find(({ kind }) => kind === 'mask'); if (mask) belongings.wear(mask.uid);
    day.walk([[-17.5, -56.75], [-15.9, -56.8]]); expect(run.here).toBe('flat22');
    day.tell(`flat 22, study: ${look([[-15.9, -56.8], [-14.5, -56.5], [-15.6, -58.1], [-15.6, -60.2]])}`);
    day.open('flat22-kitchen-door'); day.tell(`flat 22, kitchen: ${look([[-15.625, -61.9], [-16.5, -62.7]])}`);
    day.open('flat22-bath-door'); day.tell(`flat 22, bath: ${look([[-18.3, -62.7]])}`);
    day.walk([[-16.6, -62.7]]); day.open('flat22-bedroom-door'); day.tell(`flat 22, bedroom: ${look([[-16.675, -64.9], [-18.6, -65.2]])}`);
    day.tell(`leaves with ${kcal()} kcal: ${carried()}`);
    const at = JSON.parse(JSON.stringify(run.save(LOOK)));

    // All the way back, and to bed.
    day.walk([[-16.675, -64.9], [-16.675, -62.9], [-15.625, -61.9], [-15.6, -60.2], [-15.8, -56.8], [-17.5, -56.75], [-19.2, -56.8], [-19.2, -60.05], [-17.6, -60.05], [-17.6, -56.9], [-19.2, -56.8], [-19.2, -60.05], [-17.6, -60.05], [-17.6, -56.6], [-18.06, -56.0], [-18.06, -53.0]]);
    day.go('north', [-31.25, -53.2]); day.walk([[-31.25, -46.4], [-34.9, -46.0], [-34.5, -30], [-34.5, -26.8]]); day.go('block', [-23.6, -8.6]);
    for (let n = 0; n < 12 && run.player.position.x < -18.6; n++) { for (let k = 0; k < 30; k++) day.step({ ...NO_INPUT, forward: 1, jump: true }, -Math.PI / 2); for (let k = 0; k < 18; k++) day.step({ ...NO_INPUT, forward: 1 }, -Math.PI / 2); }
    expect(run.here).toBe('street'); home();
    day.tell('home again');
    run.sleep(8); let how: string | null = null; while (run.sleeping && !how) how = run.sleepOn(2.7);
    day.tell(`slept: ${how}`);
    expect(run.needs.died).toBeFalsy(); expect(run.clock.day).toBe(2); expect(run.needs.health).toBeGreaterThan(0.5);
    // A save in the middle of it is the same world when it is loaded.
    const again = Run.from(readState(at), plainMaterials(), createRoomLight(new THREE.Vector3(...HOME)));
    expect(again.here).toBe('flat22'); expect(again.save(LOOK).belongings).toEqual(at.belongings);
  }, 1_200_000);
});
