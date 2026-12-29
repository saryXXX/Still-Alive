import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { RECIPES } from '../src/balance/crafting';
import type { ItemKind } from '../src/balance/items';
import { Run } from '../src/core/Run';
import { inside } from '../src/inventory/Belongings';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { Openable, type Workbench } from '../src/world/apartment/interactables';
import type { Folding } from '../src/world/items/folding';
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
  const found: { x: number; z: number; at: readonly [number, number, number]; turn: number; room: string }[] = [];
  for (let x = 0.4; x < 10.2; x += 0.3) for (let z = 0.4; z < 4.1; z += 0.3) {
    if (!one.physics.isClear([x + O[0], O[1] + 0.95, z + O[2]], [0.5, 1.7, 0.5], 0)) continue;
    stand(x, z, one);
    for (let i = 0; i < 8; i++) {
      // Looked at from both sides, as it stands and turned askew.
      const yaw = (i * Math.PI) / 4, turn = i * 0.61, { at, no } = one.aimBench(yaw, -0.9, turn);
      if (!no) found.push({ x, z, at, turn, room: one.apartment.roomAt(x, z) });
    }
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
  run.workshop.plan = { at: spot!.at, turn: spot!.turn };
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
    for (const { x, z, at, turn } of found) {
      stand(x, z);
      const near = run.physics.touching([at[0] + O[0], O[1] + 0.95, at[2] + O[2]], [w + 0.9, 1.7, d + 0.9], turn);
      expect(near.filter((owner) => (owner as { thing?: unknown }).thing instanceof Openable && !/curtain/.test(((owner as { thing: Openable }).thing).id)), `${x} ${z}`).toEqual([]);
      expect(Math.hypot(at[0] - x, at[2] - z)).toBeGreaterThan(d / 2 + 0.3);
    }
  });

  it('is refused outside, in the hall and against a wall', () => {
    stand(5, 5.6); expect(run.aimBench(0, -0.9, 0).no).toBe('notHere');
    const [x, y, z] = run.district.stairs.benchAt; run.player.stand([x + O[0] + 0.8, y + O[1] + 0.02, z + O[2]]);
    equip();
    expect(run.workshop.outlook({ id: 'bench' })).toMatchObject({ floor: 'notHere', ready: false, placeable: false });
  });

  it('goes where the player looks, stays out of the feet, and asks for a place first', () => {
    stand(7.3, 3.4); equip();
    const { workshop } = run, near = run.aimBench(0, -1.4, 0), far = run.aimBench(0, -0.8, 0), turned = run.aimBench(0, -1.4, Math.PI / 2);
    expect(near.at[2]).toBeGreaterThan(far.at[2] + 0.2);
    expect(3.4 - near.at[2]).toBeGreaterThan(d / 2 + 0.3);
    // Lengthwise it needs more room before the player.
    expect(3.4 - turned.at[2]).toBeGreaterThan(w / 2 + 0.3);
    expect(workshop.outlook({ id: 'bench' })).toMatchObject({ floor: 'choose', ready: false, placeable: true });
    expect(workshop.begin({ id: 'bench' })).toBe(false);
    workshop.plan = { at: near.at, turn: 0 };
    expect(near.no).toBeNull();
    expect(workshop.outlook({ id: 'bench' })).toMatchObject({ floor: 'free', ready: true, placeable: false });
    // Having walked away from it, the place counts no longer.
    stand(5.8, 0.9 + 2.9);
    workshop.plan = { at: [9.2, 0, 2], turn: 0 };
    expect(workshop.begin({ id: 'bench' })).toBe(false);
  });

  it('is shown beforehand exactly where it will stand', () => {
    const { at, stack } = build(), ghost = run.apartment.items.ghost('workbench'), seen = new THREE.Vector3();
    ghost.show(at, 0.5, true);
    run.apartment.root.updateMatrixWorld(true);
    ghost.group.getWorldPosition(seen);
    expect(seen.toArray().map((v, i) => v - O[i]!)).toEqual([at[0], at[1], at[2]].map((v) => expect.closeTo(v, 5)));
    const parent = ghost.group.parent!, count = parent.children.length;
    ghost.dispose();
    expect(parent.children.length).toBe(count - 1);
    expect(run.belongings.find(stack.uid)).not.toBeNull();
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
    expect(run.benchFits(at, turn)).toBe('noRoom');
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

  it('is packed up without tools, carried, and set up again with nothing lost', () => {
    const { belongings, workshop } = run, { at, stack } = build();
    belongings.stock(inside(stack.uid), 'apple');
    expect(workshop.begin({ id: 'packUp' })).toBe(false);
    belongings.take(belongings.contents(stack.uid)[0]!.uid);
    belongings.lay('candle', [at[0], at[1] + h, at[2]]);
    const boards = belongings.amount('planks', []), nails = belongings.amount('nails', []);
    expect(workshop.begin({ id: 'packUp' })).toBe(true);
    expect(run.workOn(4)).toBeNull();
    workshop.stop();
    expect(belongings.find(stack.uid)).not.toBeNull();
    workshop.begin({ id: 'packUp' });
    expect(run.workOn(7)).toBe('done');
    expect([...belongings.loose.values()].filter((one) => one.stack.kind === 'workbench')).toEqual([]);
    expect([...belongings.loose.values()].find((one) => one.stack.kind === 'candle')!.at[1]).toBe(at[1]);
    expect(belongings.amount('benchKit', [])).toBe(1);
    expect(workshop.atBench).toBe(false);
    run.physics.step(1 / 60);
    // Through a save, and to another place.
    const back = again(run), spot = places(back).filter(({ room }) => room === 'kitchen')[0]!;
    stand(spot.x, spot.z, back);
    expect(back.workshop.outlook({ id: 'setUp' })).toMatchObject({ placeable: true, tools: [] });
    back.workshop.plan = { at: spot.at, turn: spot.turn };
    expect(back.workshop.begin({ id: 'setUp' })).toBe(true);
    expect(back.workOn(11)).toBe('done');
    const stands = [...back.belongings.loose.values()].filter((one) => one.stack.kind === 'workbench');
    expect(stands.map((one) => one.at)).toEqual([spot.at]);
    expect([back.belongings.amount('benchKit', []), back.belongings.amount('planks', []), back.belongings.amount('nails', [])]).toEqual([0, boards, nails]);
    expect(back.workshop.atBench).toBe(true);
  });

  it('the one of the caretaker can be taken along once, and stays gone', () => {
    const { belongings, workshop, physics } = run, [x, y, z] = run.district.stairs.benchAt;
    run.player.stand([x + O[0] + 0.8, y + O[1] + 0.02, z + O[2]]);
    belongings.wearPack();
    const blocked = (one: Run) => { one.physics.step(1 / 60); return !one.physics.isClear([x + O[0], y + O[1] + 0.5, z + O[2]], [0.4, 0.7, 1.4], 0); };
    expect(blocked(run)).toBe(true);
    // Not while anything lies on it.
    expect(belongings.store('lobby-store-1').stacks.length).toBeGreaterThan(0);
    expect(workshop.begin({ id: 'packUp' })).toBe(false);
    const taken = [...belongings.store('lobby-store-1').stacks];
    for (const { uid } of taken) belongings.drop(uid, [x + 1.2, y, z], 0);
    expect(workshop.atBench).toBe(true);
    expect(workshop.begin({ id: 'packUp' })).toBe(true);
    expect(run.workOn(11)).toBe('done');
    expect([...belongings.all()].filter(({ kind }) => kind === 'benchKit')).toHaveLength(1);
    expect(blocked(run)).toBe(false);
    expect([workshop.atBench, workshop.begin({ id: 'packUp' })]).toEqual([false, false]);
    expect(physics.touching([x + O[0], y + O[1] + 0.9, z + O[2]], [0.3, 0.2, 1], 0)).toEqual([]);
    const back = again(run);
    expect(blocked(back)).toBe(false);
    expect(back.workshop.atBench).toBe(false);
    for (const { uid } of taken) expect(back.belongings.find(uid)).not.toBeNull();
    // A run from before still has it.
    const old = JSON.parse(JSON.stringify(run.save(LOOK))) as { things: Record<string, number> };
    delete old.things['lobby-store-1'];
    const before = Run.from(old, plainMaterials(), createRoomLight(new THREE.Vector3(...O))); made.push(before);
    expect(blocked(before)).toBe(true);
  });

  it('packs up the bench that is meant, leaves the bundle there, and sets it up from the floor', () => {
    const { belongings, workshop } = run, { at, stack, turn } = build(), other: [number, number, number] = [at[0] + 0.2, 0, at[2]];
    belongings.lay('workbench', other, 0);
    const second = [...belongings.loose.values()].find((one) => one.stack.kind === 'workbench' && one.stack.uid !== stack.uid)!;
    workshop.meant = inside(stack.uid);
    expect(workshop.benchFor('packUp')).toEqual({ uid: stack.uid, at, turn });
    // Nothing is carried, so it stays on the floor.
    for (const bag of belongings.bags) while (bag.findFree('benchKit')) belongings.stock(bag.id, 'planks');
    workshop.begin({ id: 'packUp' });
    expect(run.workOn(11)).toBe('done');
    expect([belongings.find(stack.uid), belongings.find(second.stack.uid)?.stack.kind]).toEqual([null, 'workbench']);
    const kit = [...belongings.loose.values()].find((one) => one.stack.kind === 'benchKit')!;
    expect([kit.at, kit.turn]).toEqual([at, turn]);
    belongings.lose(second.stack.uid);
    run.physics.step(1 / 60);
    workshop.plan = { at, turn };
    expect(workshop.begin({ id: 'setUp' })).toBe(true);
    expect(run.workOn(11)).toBe('done');
    expect([...belongings.loose.values()].filter((one) => /^bench|^workbench/.test(one.stack.kind)).map((one) => one.stack.kind)).toEqual(['workbench']);
  });

  describe('in pieces', () => {
    const boundsOf = (root: THREE.Object3D) => {
      const box = new THREE.Box3();
      root.updateMatrixWorld(true);
      root.traverseVisible((child) => { if (child instanceof THREE.Mesh) { child.geometry.computeBoundingBox(); box.union(child.geometry.boundingBox!.clone().applyMatrix4(child.matrixWorld)); } });
      return [...box.min.toArray(), ...box.max.toArray()];
    };
    const close = (a: number[], b: number[], far: number) => a.forEach((v, i) => expect(Math.abs(v - b[i]!), `${i}: ${v} ${b[i]}`).toBeLessThan(far));
    const free = (bench: Folding) => { bench.root.removeFromParent(); return bench; };
    const all = () => ({ fold: free(run.apartment.items.folding('fold')), build: free(run.apartment.items.folding('build')), heavy: (() => { const heavy = free((run.thing('lobby-store-1') as Workbench).folding!()); return heavy; })() });

    it('begins and ends as what stands or lies there', () => {
      const { fold, build: made, heavy } = all(), stands = boundsOf(run.apartment.items.shape('workbench')), lies = boundsOf(run.apartment.items.shape('benchKit'));
      fold.pose(0); close(boundsOf(fold.root), stands, 0.003);
      made.pose(1); close(boundsOf(made.root), stands, 0.003);
      for (const one of [fold, heavy]) { one.pose(1); close(boundsOf(one.root), lies, 0.04); }
    });

    it('never sinks into the floor or jumps, and the hands stay at it', () => {
      for (const [name, bench] of Object.entries(all())) for (const back of name === 'heavy' ? [false] : [false, true]) {
        let last: THREE.Vector3[] | null = null, box: number[] | null = null;
        for (let i = 0; i <= 600; i++) {
          const p = i / 600;
          bench.pose(p);
          const now = boundsOf(bench.root), hands = bench.hands(p, back), { eye } = bench.stance(p, back), at = new THREE.Vector3(eye[0], eye[1], back ? -eye[2] : eye[2]);
          expect(now[1]!, `${name} ${p}`).toBeGreaterThan(-0.03);
          for (const [h, hand] of hands.entries()) {
            expect(hand.at.distanceTo(at), `${name} ${p} ${h}`).toBeLessThan(1.4);
            if (last) expect(hand.at.distanceTo(last[h]!), `${name} ${p} ${h}`).toBeLessThan(0.06);
          }
          // Pieces come into sight or go out of it only where nobody sees them.
          if (box) expect(Math.abs(now[4]! - box[4]!), `${name} ${p}`).toBeLessThan(0.1);
          last = hands.map((hand) => hand.at.clone()); box = now;
        }
      }
    });
  });

  it('works from everywhere it can be built, also between two rooms', () => {
    const { belongings, workshop } = run;
    let between = 0;
    for (const { x, z, at, turn } of places()) {
      stand(x, z);
      belongings.lay('workbench', at as [number, number, number], turn);
      if (run.placeAt(at as [number, number, number]) !== run.here) between++;
      expect(workshop.atBench, `${x} ${z}`).toBe(true);
      belongings.lose([...belongings.loose.values()].find(({ stack }) => stack.kind === 'workbench')!.stack.uid);
    }
    expect(between).toBeGreaterThan(0);
  });

  it('cannot be reached through a wall', () => {
    run.belongings.lay('workbench', [7.2, 0, 3.6]);
    stand(7.2, 2.6); expect(run.workshop.atBench).toBe(true);
    // As near as before, but in the hall behind the wall.
    stand(7.2, 4.8); expect([run.here, run.workshop.atBench]).toEqual(['hall', false]);
  });
});
