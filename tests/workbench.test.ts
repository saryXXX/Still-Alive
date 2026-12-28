import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { RECIPES } from '../src/balance/crafting';
import type { ItemKind } from '../src/balance/items';
import { Run } from '../src/core/Run';
import { inside } from '../src/inventory/Belongings';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { Openable } from '../src/world/apartment/interactables';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { ItemThing } from '../src/world/items/ItemViews';
import { LOOKS } from '../src/world/items/looks';
import { run } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false }, made: Run[] = [];
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const again = (one: Run): Run => { const back = Run.from(JSON.parse(JSON.stringify(one.save(LOOK))), plainMaterials(), createRoomLight(new THREE.Vector3(...O))); made.push(back); return back; };
const stand = (x: number, z: number, one = run) => { one.player.stand([x + O[0], O[1] + 0.02, z + O[2]]); one.physics.step(1 / 60); };
const [w, h, d] = LOOKS.workbench.size;

/** Every place and direction in the flat from which a bench can be built. */
const places = (one = run) => {
  const found: { x: number; z: number; yaw: number; room: string }[] = [];
  for (let x = 0.4; x < 10.2; x += 0.3) for (let z = 0.4; z < 4.1; z += 0.3) {
    if (!one.physics.isClear([x + O[0], O[1] + 0.95, z + O[2]], [0.5, 1.7, 0.5], 0)) continue;
    stand(x, z, one);
    for (let i = 0; i < 4; i++) if (typeof one.spotForBench((i * Math.PI) / 2) !== 'string') found.push({ x, z, yaw: (i * Math.PI) / 2, room: one.apartment.roomAt(x, z) });
  }
  return found;
};
const equip = () => {
  const { belongings } = run;
  belongings.wearPack(); belongings.stock('belt', 'hammer');
  for (const [kind, n] of [['saw', 1], ['planks', 5], ['planks', 1], ['nails', 1]] as [ItemKind, number][]) expect(belongings.stock('pack', kind, n)).toBe(true);
};
const build = () => {
  const [spot] = places().filter(({ room }) => room === 'living');
  expect(spot).toBeDefined();
  stand(spot!.x, spot!.z);
  run.workshop.facing = spot!.yaw;
  equip();
  expect(run.workshop.begin({ id: 'bench' })).toBe(true);
  expect(run.workOn(RECIPES.bench.minutes + 1)).toBe('done');
  run.physics.step(1 / 60);
  return [...run.belongings.loose.values()].find(({ stack }) => stack.kind === 'workbench')!;
};

describe('a workbench at home', () => {
  it('has room in the flat, and never where something opens', () => {
    const found = places(), rooms = new Set(found.map(({ room }) => room));
    expect(rooms.has('living')).toBe(true);
    expect(rooms.size).toBeGreaterThan(1);
    // Every door, drawer and cupboard still opens beside a bench anywhere.
    for (const { x, z, yaw } of found) {
      stand(x, z);
      const { at, turn } = run.spotForBench(yaw) as { at: [number, number, number]; turn: number };
      const near = run.physics.touching([at[0] + O[0], O[1] + 0.95, at[2] + O[2]], [w + 0.9, 1.7, d + 0.9], turn);
      expect(near.filter((owner) => (owner as { thing?: unknown }).thing instanceof Openable && !/curtain/.test(((owner as { thing: Openable }).thing).id)), `${x} ${z}`).toEqual([]);
      expect(Math.hypot(at[0] - x, at[2] - z)).toBeGreaterThan(d / 2 + 0.3);
    }
  });

  it('is refused outside, in the hall and against a wall', () => {
    stand(5, 5.6); expect(run.spotForBench(0)).toBe('notHere');
    const [x, y, z] = run.district.stairs.benchAt; run.player.stand([x + O[0] + 0.8, y + O[1] + 0.02, z + O[2]]);
    equip();
    expect(run.spotForBench(0)).toBe('notHere');
    expect(run.workshop.outlook({ id: 'bench' })).toMatchObject({ floor: 'notHere', ready: false });
  });

  it('is built from its parts, works as one, and keeps what lies on it', () => {
    const { belongings, workshop } = run, { at, turn, stack } = build();
    expect(belongings.amount('planks', [])).toBe(0);
    expect(belongings.amount('nails', [])).toBe(16);
    // Nobody walks through it, and the player does not stand in it.
    const middle = [at[0] + O[0], O[1] + 0.06 + h / 2, at[2] + O[2]] as const;
    expect(run.physics.isClear(middle, [w, h, d], turn)).toBe(false);
    expect(workshop.atBench).toBe(true);
    belongings.stock(inside(stack.uid), 'planks', 4); belongings.stock(inside(stack.uid), 'nails');
    expect(workshop.outlook({ id: 'crate' })).toMatchObject({ bench: true, ready: true });
    // It cannot be carried away, and it is searched like the other one.
    expect(belongings.take(stack.uid)).toBe('tooHeavy');
    const thing = new ItemThing(stack, 'ground', belongings);
    expect([thing.verb, thing.storage, workshop.isBench(thing.storage)]).toEqual(['Search', inside(stack.uid), true]);
    // A second one does not fit into the first.
    expect(typeof run.spotForBench(workshop.facing)).toBe('string');
    const back = again(run);
    back.physics.step(1 / 60);
    expect(back.physics.isClear(middle, [w, h, d], turn)).toBe(false);
    expect(back.workshop.atBench).toBe(true);
    expect(back.belongings.contents(stack.uid)).toMatchObject([{ kind: 'planks', count: 4 }, { kind: 'nails' }]);
  });

  it('is taken apart only when it is empty, and nothing stays in the air', () => {
    const { belongings, workshop, physics } = run, { at, turn, stack } = build();
    belongings.stock(inside(stack.uid), 'apple');
    expect(workshop.begin({ id: 'unbench' })).toBe(false);
    belongings.take(belongings.contents(stack.uid)[0]!.uid);
    belongings.lay('candle', [at[0], at[1] + h, at[2]]);
    expect(workshop.begin({ id: 'unbench' })).toBe(true);
    expect(run.workOn(26)).toBe('done');
    physics.step(1 / 60);
    expect([...belongings.loose.values()].filter((one) => one.stack.kind === 'workbench')).toEqual([]);
    expect([...belongings.loose.values()].find((one) => one.stack.kind === 'candle')!.at[1]).toBe(at[1]);
    expect(belongings.amount('planks', [])).toBe(5);
    expect(physics.isClear([at[0] + O[0], O[1] + 0.06 + h / 2, at[2] + O[2]], [w, h, d], turn)).toBe(true);
    expect(workshop.atBench).toBe(false);
  });

  it('cannot be reached through a wall', () => {
    run.belongings.lay('workbench', [3.5, 0, 2]);
    stand(3.2, 3); expect(run.workshop.atBench).toBe(true);
    stand(4.4, 2.6); expect(run.workshop.atBench).toBe(false);
  });
});
