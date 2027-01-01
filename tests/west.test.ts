import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { CHECKPOINT, CUTTING, unwatched } from '../src/balance/barrier';
import { LEVELS, choicesFor, createProfile } from '../src/balance/difficulty';
import { ITEMS } from '../src/balance/items';
import { FIXED_STEP } from '../src/core/GameLoop';
import { Run } from '../src/core/Run';
import { en } from '../src/i18n/en';
import type { Vec3 } from '../src/physics/Physics';
import { NO_INPUT } from '../src/player/PlayerController';
import { SAVE_VERSION } from '../src/save/RunState';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { run as shared } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false }, light = () => createRoomLight(new THREE.Vector3(...O)), WEST = Math.PI / 2, BEFORE: Vec3 = [-18.9, 0.02, -8.6];
const made: Run[] = [];
type State = ReturnType<Run['save']>;
/** The shared run, saved and loaded at another moment. */
function load(change: Partial<State> = {}): Run { const one = Run.from(JSON.parse(JSON.stringify({ ...shared.save(LOOK), ...change })), plainMaterials(), light()); made.push(one); return one; }
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const at = (day: number, hour: number) => (day - 1) * 1440 + hour * 60;
const go = (run: Run, seconds: number, input = NO_INPUT, yaw = WEST, pitch = -0.1) => { for (let i = 0; i < seconds * 60; i++) run.update(FIXED_STEP, input, yaw, pitch); };
function arm(run: Run, left?: number): void {
  const { belongings } = run, stack = belongings.stock('belt', 'boltCutters');
  expect(stack).toBeTruthy();
  const own = belongings.store('belt').stacks.find(({ kind }) => kind === 'boltCutters')!;
  if (left !== undefined) own.left = left;
  belongings.hold(own.x);
}
/** At the wire at this moment, with or without the tool in hand. */
function wireAt(day: number, hour: number, tool = true): Run {
  const run = load({ minutes: at(day, hour) });
  if (tool) arm(run);
  run.player.stand(BEFORE);
  go(run, 0.2);
  expect(run.focus?.id).toBe('wire-west');
  return run;
}

describe('the wire at the west barrier', () => {
  it('is watched by day and left alone at night', () => {
    expect([21.9, 22, 23.5, 0, 4.9, 5, 12].map(unwatched)).toEqual([false, true, true, true, true, false, false]);
  });

  it.each([
    ['day', 12, true, () => {}], ['tool', 23, false, () => {}],
    ['hand', 23, true, (run: Run) => { const { belongings } = run; belongings.lose(belongings.inHand!.uid); expect(belongings.stock('pockets', 'boltCutters')).toBeTruthy(); }],
    ['worn', 23, true, (run: Run) => { run.belongings.inHand!.left = 0; }],
  ] as const)('says why it cannot be cut: %s', (why, hour, tool, change) => {
    const run = wireAt(2, hour, tool);
    change(run);
    expect(run.focus!.use(run.player)).toEqual({ say: en.wire[why] });
  });

  let opened: State | null = null;
  it('takes about twenty seconds, and then the player climbs through', () => {
    const run = wireAt(2, 23), { wire } = run.district, heard: string[] = [];
    run.bus.on('sound', ({ name }) => { heard.push(name); });
    const left = run.belongings.inHand!.left!;
    // Shut before: nobody gets past it.
    go(run, 3, { ...NO_INPUT, forward: 1, jump: true });
    expect(run.player.position.x).toBeGreaterThan(-20);
    run.player.stand(BEFORE); go(run, 0.2);
    run.startCutting(wire);
    go(run, CUTTING.strands * CUTTING.seconds - 1);
    expect(wire.open).toBe(false);
    go(run, 1.6);
    expect([wire.open, wire.strands, run.cutting]).toEqual([true, 0, null]);
    expect(heard.filter((name) => name === 'twang')).toHaveLength(CUTTING.strands);
    expect(left - run.belongings.inHand!.left!).toBe(CUTTING.strands * CUTTING.wear);
    // Over the concrete, and into the other street.
    for (let i = 0; i < 8 && run.player.position.x > -23; i++) { go(run, 0.5, { ...NO_INPUT, forward: 1, jump: true }); go(run, 0.3, { ...NO_INPUT, forward: 1 }); }
    expect(run.player.position.x).toBeLessThan(-22);
    expect(run.here).toBe('block');
    expect(run.player.position.y).toBeLessThan(0.1);
    opened = run.save(LOOK);
  });

  it('stays open in the save', () => {
    expect(opened, 'needs the test above').not.toBeNull();
    const again = load(opened!);
    expect([again.district.wire.open, again.here]).toEqual([true, 'block']);
  });

  it('keeps what is cut when the player steps away', () => {
    const run = wireAt(2, 23), { wire } = run.district;
    run.startCutting(wire);
    go(run, CUTTING.seconds * 3 + 0.2);
    go(run, 0.1, { ...NO_INPUT, forward: -1 });
    expect(run.cutting).toBeNull();
    expect(wire.strands).toBe(CUTTING.strands - 3);
    expect(load(run.save(LOOK)).district.wire.strands).toBe(CUTTING.strands - 3);
  });

  it('can be cut from every spot where it is offered, also with the cutters still on the belt and a foot still moving', () => {
    const run = wireAt(2, 23), { wire } = run.district;
    let offered = 0;
    for (const z of [-9.6, -9, -8.5, -8, -7.5]) for (const x of [-19.1, -18.6, -18.2, -17.9]) {
      wire.state = 0; run.belongings.hold(null as never);
      run.player.stand([x, 0.02, z]); go(run, 0.05);
      if (run.focus?.id !== 'wire-west') continue;
      offered++;
      expect('cut' in (run.focus.use(run.player) as object), `${x} ${z}`).toBe(true);
      run.startCutting(wire);
      go(run, 0.3, { ...NO_INPUT, forward: 1 }); go(run, CUTTING.seconds);
      expect(wire.strands, `${x} ${z}`).toBe(CUTTING.strands - 1);
      run.stopCutting();
    }
    expect(offered).toBeGreaterThan(8);
  });

  it('tells somebody with bolt cutters at any other part of the lines where to go', () => {
    const run = wireAt(2, 23), says = (x: number, z: number, yaw: number) => { run.player.stand([x, 0.02, z]); go(run, 0.1, NO_INPUT, yaw); expect(run.focus?.id, `${x} ${z}`).toBe('barrier'); return run.focus!.use(run.player); };
    expect(says(-18.9, -4, WEST)).toEqual({ say: en.wire.elsewhere(5, 'right') });
    expect(says(-18.9, -12.6, WEST)).toEqual({ say: en.wire.elsewhere(4, 'left') });
    expect(says(-1, -29.9, 0)).toEqual({ say: en.wire.line });
    run.belongings.lose(run.belongings.inHand!.uid);
    expect(says(-18.9, -4, WEST)).toEqual({ say: en.barrier });
  });

  it('stops when the hand is empty, and when the player leaves', () => {
    const run = wireAt(2, 23);
    run.startCutting(run.district.wire);
    run.belongings.hold(null as never);
    go(run, 0.1);
    expect(run.cutting).toBeNull();
  });
});

describe('the day the checkpoint is given up', () => {
  it('opens the way for everybody, but not before the eyes of the player', () => {
    const run = load({ minutes: at(CHECKPOINT.leaves, 0) - 1 }), { wire } = run.district;
    expect(wire.left).toBe(false);
    run.player.stand([4, 0.2, -3]);
    go(run, 0.1);
    const hour = () => run.bus.emit('clock:hour', {} as never);
    Object.assign(run.clock, { total: at(CHECKPOINT.leaves, 10) });
    hour();
    expect(wire.left).toBe(false);
    run.player.stand([O[0] + 2, O[1] + 0.02, O[2] + 2]);
    go(run, 0.1);
    hour();
    expect([wire.left, wire.open]).toEqual([true, true]);
    run.player.stand(BEFORE);
    go(run, 3, { ...NO_INPUT, forward: 1 });
    expect(run.player.position.x).toBeLessThan(-22);
    expect(load(run.save(LOOK)).district.wire.left).toBe(true);
  });

  it('leaves room to walk from the old street through the gap to the far end', () => {
    const run = load({ minutes: at(9, 12) });
    run.district.wire.giveUp();
    const beyond = run.people.waysIn('block').find([-22.7, -8.2], [-85.4, -12])!.map(({ at: place }) => place);
    run.player.stand([-15, 0.02, -11]);
    for (const [x, z] of [[-18.6, -8.6], [-22.7, -8.2], ...beyond]) {
      const { position: p } = run.player, away = () => Math.hypot(x! - p.x, z! - p.z);
      for (let i = 0; i < 3600 && away() > 0.4; i++) run.update(FIXED_STEP, { ...NO_INPUT, forward: 1, run: true }, Math.atan2(p.x - x!, p.z - z!), 0);
      expect(away(), `on the way to ${x}, ${z}`).toBeLessThan(0.5);
    }
    expect(run.here).toBe('block');
  });

  it.each([[2, false], [9, true]] as const)('finds a run from version 19 as it is on day %i', (day, open) => {
    const { block: _, ...old } = shared.save(LOOK), things = { ...old.things }, belongings = structuredClone(old.belongings);
    delete things['wire-west'];
    for (const id of Object.keys(belongings.stores)) if (id.includes('-w-')) delete belongings.stores[id];
    for (const [id, stacks] of Object.entries(belongings.stores)) belongings.stores[id] = stacks.filter(({ kind }) => kind !== 'boltCutters');
    const run = load({ ...old, version: 19 as never, block: undefined as never, things, belongings, minutes: at(day, 12) });
    expect([run.district.wire.left, run.district.wire.open]).toEqual([open, open]);
    const found = [...run.belongings.byPlace()], beyond = found.filter(([id]) => id.includes('-w-')).flatMap(([, stacks]) => stacks);
    expect(found.flatMap(([, stacks]) => stacks).filter(({ kind }) => kind === 'boltCutters')).toHaveLength(1);
    expect(beyond.length).toBeGreaterThan(5);
    const saved = run.save(LOOK);
    expect([saved.version, saved.block]).toEqual([SAVE_VERSION, true]);
    // Only once.
    expect([...load(saved).belongings.all()]).toHaveLength([...run.belongings.all()].length);
  });
});

describe('what is left behind the barrier', () => {
  it.each(LEVELS.map((level) => [level]))('on %s: the tool is there, and less to eat than in the market', (level) => {
    const run = new Run(createProfile(choicesFor(level)), plainMaterials(), light(), 7);
    made.push(run);
    const places = [...run.belongings.byPlace()], food = (part: string | RegExp) => places.filter(([id]) => (typeof part === 'string' ? id.startsWith(part) : part.test(id))).flatMap(([, stacks]) => stacks).reduce((sum, { kind, count = 1 }) => sum + (ITEMS[kind].food?.kcal ?? 0) * count, 0);
    expect(places.find(([id]) => id === 'lobby-store-1')![1].some(({ kind }) => kind === 'boltCutters')).toBe(true);
    expect(places.filter(([id]) => id.includes('-w-')).length).toBeGreaterThan(3);
    expect(food(/-w-/)).toBeLessThan(food('grocery'));
  });
});
