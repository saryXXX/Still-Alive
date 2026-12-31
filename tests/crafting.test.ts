import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { RECIPES, RECIPE_IDS, REPAIRS, TOOLS, WEAR } from '../src/balance/crafting';
import { ITEMS, ITEM_KINDS, type ItemKind } from '../src/balance/items';
import { LEVELS, choicesFor, createProfile } from '../src/balance/difficulty';
import { WEAPONS } from '../src/balance/weapons';
import { Run } from '../src/core/Run';
import { Belongings, inside } from '../src/inventory/Belongings';
import { Store, portionsIn, unitsIn } from '../src/inventory/Store';
import { SAVE_VERSION, readState, type RunState } from '../src/save/RunState';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { Openable } from '../src/world/apartment/interactables';
import { ItemThing } from '../src/world/items/ItemViews';
import { LOOKS } from '../src/world/items/looks';
import { run } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false };
const made: Run[] = [];
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const keep = (one: Run): Run => { made.push(one); return one; };
const load = (state: unknown): Run => keep(Run.from(state, plainMaterials(), createRoomLight(new THREE.Vector3(...O))));

/** Units of every kind in the whole world. */
const census = (all: Belongings) => { const sum = {} as Record<ItemKind, number>; for (const kind of ITEM_KINDS) sum[kind] = 0; for (const stack of all.all()) sum[stack.kind] += unitsIn(stack); return sum; };
const toBench = () => { const [x, y, z] = run.district.stairs.benchAt; run.player.stand([x + O[0] + 0.8, y + O[1] + 0.02, z + O[2]]); };
const give = (kind: ItemKind, count = 1) => { for (let i = 0; i < count; i++) if (!run.belongings.bags.some((bag) => bag.findFree(kind) && run.belongings.stock(bag.id, kind))) throw new Error(`no room for ${kind}`); };

describe('the lists of work', () => {
  it('make nothing out of less, and need only what exists', () => {
    for (const id of RECIPE_IDS) {
      const { makes, count, parts, minutes } = RECIPES[id];
      expect(ITEMS[makes], id).toBeDefined();
      const weight = Object.entries(parts).reduce((sum, [kind, n]) => { const { weight: one, portions = 1, wears } = ITEMS[kind as ItemKind]; return sum + (one * n) / (wears ? 1 : portions); }, 0);
      expect(ITEMS[makes].weight * count, `${id} weighs more than its parts`).toBeLessThanOrEqual(weight + 0.45);
      expect(minutes, id).toBeGreaterThan(0);
    }
  });
  it('can repair every weapon that wears out, never with itself', () => {
    for (const kind of Object.keys(WEAPONS) as ItemKind[]) {
      if (!ITEMS[kind].wears) continue;
      const work = REPAIRS[kind]!;
      expect(work, kind).toBeDefined();
      for (const tool of work.tools) expect(TOOLS[tool] as readonly string[], kind).not.toContain(kind);
    }
  });
  it('has a shape that fits its size for everything new', () => {
    for (const kind of ['planks', 'nails', 'cloth', 'tape', 'thread', 'saw', 'crate', 'nailBat'] as const) for (const side of LOOKS[kind].size) expect(side, kind).toBeGreaterThan(0.02);
  });
});

describe('parts', () => {
  const mine = () => { const all = new Belongings(); all.addStore(new Store('bench', 8, 4)); return all; };
  it('are counted nail by nail over several tins', () => {
    const all = mine();
    all.stock('pockets', 'nails', 2); all.stock('bench', 'nails');
    expect(all.amount('nails', [])).toBe(80);
    expect(all.amount('nails', ['bench'])).toBe(120);
    expect(all.spend('nails', 121, ['bench'])).toBe(false);
    expect(all.amount('nails', ['bench'])).toBe(120);
    for (const [take, left] of [[16, 104], [30, 74], [70, 4], [4, 0]] as const) { expect(all.spend('nails', take, ['bench'])).toBe(true); expect(all.amount('nails', ['bench'])).toBe(left); }
    expect([...all.all()]).toEqual([]);
  });
  it('are never what is worn, nor a bag with something in it', () => {
    const all = mine();
    all.stock('wear-body', 'hoodie');
    expect(all.amount('hoodie', [])).toBe(0);
    all.wearPack();
    all.stock('pack', 'crate');
    const { uid } = all.pack!.stacks[0]!;
    expect(all.amount('crate', [])).toBe(1);
    all.stock(inside(uid), 'apple');
    expect(all.amount('crate', [])).toBe(0);
  });
  it('a worn bat is one bat, whatever it has been through', () => {
    const all = mine();
    all.stock('bench', 'bat'); all.wearOut(all.store('bench').stacks[0]!.uid, 39);
    expect(all.amount('bat', ['bench'])).toBe(1);
    expect(all.spend('bat', 1, ['bench'])).toBe(true);
    expect(all.store('bench').stacks).toEqual([]);
  });
});

describe('making', () => {
  it('uses up exactly the parts and gives exactly the thing, for every recipe', () => {
    toBench();
    const { belongings, workshop } = run;
    belongings.wearPack(); belongings.stock('belt', 'knife'); belongings.stock('belt', 'hammer');
    give('saw');
    // Only what is with the player: while the hours pass, others search the shops.
    const own = () => census({ all: () => belongings.within([]) } as unknown as Belongings);
    // Workbenches stand somewhere, and are tested in workbench.test.ts.
    for (const id of RECIPE_IDS.filter((one) => one !== 'fire').filter((one) => !['bench', 'unbench', 'packUp', 'setUp'].includes(one))) {
      const work = RECIPES[id];
      for (const [kind, n] of Object.entries(work.parts) as [ItemKind, number][]) while (belongings.amount(kind, []) < n) give(kind);
      const before = own();
      expect(workshop.begin({ id }), id).toBe(true);
      const from = run.clock.totalMinutes;
      while (workshop.current) run.workOn(3.7);
      expect(run.clock.totalMinutes - from, id).toBeCloseTo(work.minutes, 4);
      const after = own();
      const want = { ...before };
      for (const [kind, n] of Object.entries(work.parts) as [ItemKind, number][]) want[kind] -= n;
      want[work.makes] += ITEMS[work.makes].portions && !ITEMS[work.makes].wears ? work.count * ITEMS[work.makes].portions! : work.count;
      expect(after, id).toEqual(want);
      for (const stack of belongings.within([])) if (stack.kind === work.makes) belongings.drop(stack.uid, [0, 0, 0], 0);
    }
  }, 30_000);

  it('loses nothing when it is put aside, also through a save', () => {
    toBench();
    const { belongings, workshop } = run;
    belongings.wearPack(); belongings.stock('belt', 'hammer'); give('saw'); give('planks', 4); give('nails');
    const before = census(belongings);
    workshop.begin({ id: 'crate' });
    expect(run.workOn(30)).toBeNull();
    workshop.stop();
    expect(census(belongings)).toEqual(before);
    expect(workshop.outlook({ id: 'crate' })).toMatchObject({ spent: 30, minutes: 45, ready: true });
    const back = load(JSON.parse(JSON.stringify(run.save(LOOK))));
    expect(back.workshop.current).toBeNull();
    back.workshop.begin({ id: 'crate' });
    expect(back.workOn(14)).toBeNull();
    expect(back.workOn(5)).toBe('done');
    expect(census(back.belongings).crate).toBe(1);
    expect(back.workshop.outlook({ id: 'crate' })!.spent).toBe(0);
  });

  it('does not begin without parts, tools or a bench, and stops when a part goes', () => {
    const { belongings, workshop } = run;
    belongings.wearPack(); belongings.stock('belt', 'hammer'); give('saw'); give('planks', 4); give('nails');
    expect(workshop.outlook({ id: 'crate' })).toMatchObject({ bench: false, ready: false });
    expect(workshop.begin({ id: 'crate' })).toBe(false);
    toBench();
    expect(workshop.begin({ id: 'crate' })).toBe(true);
    run.workOn(10);
    // The boards that lie on the bench count as well.
    const { uid } = belongings.within([]).find(({ kind }) => kind === 'planks')!;
    const lying = belongings.amount('planks', ['lobby-store-1']) - belongings.amount('planks', []);
    expect(lying).toBeGreaterThanOrEqual(4);
    belongings.drop(uid, [0, 0, 0], 0);
    expect(workshop.outlook({ id: 'crate' })!.ready).toBe(true);
    for (const stack of belongings.within(['lobby-store-1'])) if (stack.kind === 'planks') belongings.drop(stack.uid, [0, 0, 0], 0);
    expect(run.workOn(1)).toBe('missing');
    expect(workshop.outlook({ id: 'crate' })!.spent).toBe(10);
  });

  it('stops when the body needs something, and keeps what was done', () => {
    const { belongings, workshop, needs } = run;
    belongings.wearPack(); belongings.stock('belt', 'knife'); give('cloth', 4); give('thread');
    needs.water = 0.002;
    workshop.begin({ id: 'pouch' });
    let how = null;
    for (let i = 0; i < 20 && !how; i++) how = run.workOn(2.5);
    expect(how).toBe('needs');
    expect(workshop.outlook({ id: 'pouch' })!.spent).toBeGreaterThan(0);
    expect(census(belongings).cloth).toBeGreaterThanOrEqual(4);
  });

  it('puts on the floor what does not fit', () => {
    const { belongings, workshop } = run;
    belongings.stock('belt', 'knife'); give('towel'); while (belongings.pockets.findFree('apple')) give('apple');
    workshop.begin({ id: 'ragTowel' });
    expect(run.workOn(6)).toBe('done');
    // The towel left four free places behind: one pile lies in the first.
    expect(belongings.amount('cloth', [])).toBe(4);
    give('towel', 0);
    for (const stack of [...belongings.pockets.stacks]) if (stack.kind === 'cloth') belongings.drop(stack.uid, [0, 0, 0], 0);
    belongings.stock('pockets', 'jeans'); workshop.begin({ id: 'ragJeans' }); belongings.receive('crate', 1, (i) => run.spotBeside(i));
    expect([...belongings.loose.values()].filter(({ stack }) => stack.kind === 'crate')).toHaveLength(1);
  });
});

describe('tools', () => {
  it('wear out with every blow, stay, do little, and are repaired with parts and time', () => {
    const { belongings, workshop } = run, told: string[] = [];
    run.bus.on('tool:worn', ({ kind }) => told.push(kind));
    belongings.stock('belt', 'bat', 1, 0, { x: 0, y: 0, turned: false }); belongings.hold(0);
    const bat = belongings.inHand!, dealt: number[] = [], wall = { strikes: 'wood', struck: (damage: number) => { dealt.push(damage); return null; } } as never;
    for (let i = 0; i < ITEMS.bat.portions! + 5; i++) run.hit(wall);
    expect(bat.left).toBe(0);
    expect(told).toEqual(['bat']);
    expect(belongings.inHand).toBe(bat);
    expect(dealt.at(-1)!).toBeLessThan(dealt[0]! * 0.4);
    toBench(); belongings.wearPack(); give('saw'); give('planks'); give('tape');
    const before = census(belongings);
    expect(workshop.worn).toContain(bat);
    workshop.begin({ repair: bat.uid });
    run.workOn(12); workshop.stop();
    expect(bat.left).toBe(0);
    workshop.begin({ repair: bat.uid });
    expect(run.workOn(19)).toBe('done');
    expect(bat.left).toBe(ITEMS.bat.portions);
    expect(census(belongings)).toEqual({ ...before, planks: before.planks - 1, tape: before.tape - 2 });
  });
  it('a worn-out crowbar opens nothing, and a forced lock takes several uses', () => {
    const { belongings } = run, door = run.thing('caretaker-door')!;
    belongings.stock('belt', 'crowbar', 1, 0, { x: 0, y: 0, turned: false }); belongings.hold(0);
    const bar = belongings.inHand!;
    belongings.wearOut(bar.uid, 1000);
    door.use(run.player);
    expect((door as Openable).open).toBe(false);
    belongings.mend(bar.uid);
    door.use(run.player);
    expect((door as Openable).open).toBe(true);
    expect(bar.left).toBe(ITEMS.crowbar.portions! - WEAR.force);
  });
});

describe('a wooden box', () => {
  it('is opened where it stands, holds things, and is carried away with them', () => {
    const { belongings } = run;
    belongings.lay('crate', [1.5, 0, 1.5]);
    const stack = [...belongings.loose.values()].find((one) => one.stack.kind === 'crate')!.stack, box = new ItemThing(stack, 'ground', belongings);
    expect(box.verb).toBe('Open');
    expect(box.use()).toEqual({ search: true });
    expect(box.storage).toBe(inside(stack.uid));
    belongings.stock(box.storage!, 'beans', 6);
    const back = load(JSON.parse(JSON.stringify(run.save(LOOK))));
    expect(back.belongings.contents(stack.uid)).toMatchObject([{ kind: 'beans', count: 6 }]);
    belongings.wearPack();
    expect(belongings.take(stack.uid)).toBe(1);
    expect(belongings.weight).toBeCloseTo(ITEMS.crate.weight + 6 * ITEMS.beans.weight, 5);
  });
});

describe('the world', () => {
  it('has enough for the first box on every level, and everything certain found room', () => {
    for (const level of LEVELS) for (const seed of [3, 77]) {
      const one = keep(new Run(createProfile(choicesFor(level)), plainMaterials(), createRoomLight(new THREE.Vector3(...O)), seed)), all = census(one.belongings);
      expect(all.planks, level).toBeGreaterThanOrEqual(8);
      expect(all.nails, level).toBeGreaterThanOrEqual(40);
      for (const kind of ['saw', 'thread', 'tape', 'cloth', 'hammer'] as const) expect(all[kind], `${level} ${kind}`).toBeGreaterThan(0);
    }
  }, 60_000);

  it('gives a run from version 14 its materials once, and new tools', () => {
    const now = run.save(LOOK), old = JSON.parse(JSON.stringify(now)) as Record<string, unknown> & { belongings: RunState['belongings'] };
    old.version = 14; delete old.crafts; delete old.work;
    const fresh = new Set(['planks', 'nails', 'cloth', 'tape', 'thread', 'saw', 'boltCutters']);
    for (const [id, stacks] of Object.entries(old.belongings.stores)) old.belongings.stores[id] = stacks.filter(({ kind }) => !fresh.has(kind)).map((stack) => { const one = { ...stack }; if (ITEMS[one.kind].wears) delete one.left; return one; });
    const back = load(old), all = census(back.belongings);
    expect(all.planks).toBeGreaterThan(0);
    for (const stack of back.belongings.all()) if (ITEMS[stack.kind].wears) expect(portionsIn(stack)).toBe(ITEMS[stack.kind].portions);
    const again = load(JSON.parse(JSON.stringify(back.save(LOOK))));
    expect(again.save(LOOK).version).toBe(SAVE_VERSION);
    expect(census(again.belongings)).toEqual(all);
    expect(() => readState({ ...now, work: { crate: -1 } })).toThrow();
  });
});
