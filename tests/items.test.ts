import { MOVEMENT } from '../src/balance/movement';
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../src/balance/items';
import { LEVELS, choicesFor, createProfile, type Level } from '../src/balance/difficulty';
import { Belongings } from '../src/inventory/Belongings';
import { Store, freshness } from '../src/inventory/Store';
import { supply } from '../src/world/apartment/supplies';
import { atHome, here, lookAt, run, thing, wait, walkTo } from './apartmentHelpers';

/** Supplies for one level, in containers shaped like the real ones. Building the whole apartment each time would be slow. */
function home(level: Level, seed: number): Belongings {
  const belongings = new Belongings();
  for (const { storage } of run.apartment.things) {
    if (!storage) continue;
    const { id, width, height, shelfRows, climate } = run.belongings.store(storage);
    belongings.addStore(new Store(id, width, height, { shelfRows, climate }));
  }
  supply(belongings, createProfile(choicesFor(level)).values, seed);
  return belongings;
}
const totals = (belongings: Belongings) => {
  let items = 0, kcal = 0, litres = 0, fresh = 0, foods = 0;
  for (const s of belongings.all()) {
    const { food, drink, portions = 1, keeps } = ITEMS[s.kind];
    items += s.count;
    kcal += (food?.kcal ?? drink?.kcal ?? 0) * portions * s.count;
    litres += ((drink?.ml ?? 0) * portions * s.count) / 1000;
    if (keeps) { fresh += 1 - s.age! / keeps; foods++; }
    expect(freshness(s)).not.toBe('spoiled');
  }
  return { items, kcal, litres, fresh: fresh / foods };
};

describe('supplies', () => {
  it('get scarcer and older with every level, and always include the essentials', () => {
    const rows = LEVELS.map((level) => {
      const many = Array.from({ length: 40 }, (_, seed) => totals(home(level, seed)));
      const mean = (key: keyof (typeof many)[number]) => many.reduce((sum, t) => sum + t[key], 0) / many.length;
      return { items: mean('items'), kcal: mean('kcal'), litres: mean('litres'), fresh: mean('fresh') };
    });
    console.info(JSON.stringify(rows.map((r) => Object.values(r).map((n) => +n.toFixed(2)))));
    rows.forEach((row, i) => {
      if (!i) return;
      for (const key of ['items', 'kcal', 'litres', 'fresh'] as const) expect(row[key], `${key} ${LEVELS[i]}`).toBeLessThan(rows[i - 1]![key]);
    });
    expect(rows[3]!.litres).toBeGreaterThanOrEqual(6);
  });

  it('fit in the containers on every level, whatever the seed', () => {
    for (const level of LEVELS) for (let seed = 0; seed < 100; seed++) expect(() => home(level, seed)).not.toThrow();
  });

  it('are the same for the same seed and different for another', () => {
    const list = (seed: number) => [...home('survivor', seed).all()].map((s) => `${s.kind}${s.count}`).join();
    expect(list(5)).toBe(list(5));
    expect(list(5)).not.toBe(list(6));
  });

  it('never come back', () => {
    const count = () => atHome().length, everywhere = () => [...run.belongings.all()].length;
    const before = count(), all = everywhere();
    const [first] = run.belongings.loose.keys();
    run.belongings.drop(first!, [5, 0, 5], 0);
    for (let day = 0; day < 20; day++) run.clock.advanceMinutes(1440);
    expect(count()).toBe(before);
    // Outside, others take what they find. Nothing is added there either.
    expect(everywhere()).toBeLessThan(all);
  });
});

describe('reaching items', () => {
  it('takes from an open drawer and the fridge, but not through a closed one', () => {
    thing('bedroom-door').use(run.player); wait(1);
    walkTo(3.25, 3.7); walkTo(3.25, 5.1); walkTo(5.62, 5.1);
    thing('living-door').use(run.player); wait(1);
    walkTo(5.62, 3.3); walkTo(7.4, 2.7); walkTo(9, 2.3); walkTo(9.0, 1.25);
    const drawer = run.belongings.store('kitchen-drawer-3');
    const opener = drawer.stacks.find((s) => s.kind === 'opener')!;
    expect(lookAt(9.0, 0.75, 0.58)).toBe('kitchen-drawer-3');
    expect(run.focus!.storage).toBe('kitchen-drawer-3');
    run.use(); wait(1);
    // Looks over the open drawer until the opener is found.
    let seen = '';
    for (let x = 8.6; x < 9.2 && seen !== `item-${opener.uid}`; x += 0.02) for (let z = 0.4; z < 0.95; z += 0.02) {
      if (lookAt(x, 0.725, z) === `item-${opener.uid}`) { seen = run.focus!.id; break; }
    }
    expect(seen).toBe(`item-${opener.uid}`);
    expect(run.focus!.storage).toBe('kitchen-drawer-3');
    run.use();
    expect(run.belongings.find(opener.uid)!.place).toBe('pockets');
    expect(drawer.stacks).not.toContain(opener);

    walkTo(9.1, 2.15);
    expect(lookAt(9.8, 1.3, 2.1)).toBe('fridge-door');
    expect(run.search()).toBe('fridge-door'); wait(1);
    const milk = run.belongings.store('fridge-door').stacks.find((s) => s.kind === 'milk')!;
    let found = false;
    for (let z = 1.86; z < 2.44 && !found; z += 0.02) for (let y = 0.6; y < 1.75 && !found; y += 0.03) found = lookAt(10.15, y, z) === `item-${milk.uid}`;
    expect(found).toBe(true);
    // An empty shelf still means the fridge, and things put down there would not be cooled, so they go to the floor.
    for (const y of [1.3, 1.05, 0.75]) {
      expect(lookAt(10.2, y, 2.15)).toBe('fridge-door');
      run.drop(opener.uid, Math.atan2(-(10.2 - here()[0]), -(2.15 - here()[1])), Math.atan2(y - 1.62, 1.1));
      expect(run.belongings.loose.get(opener.uid)!.at[1]).toBeLessThan(0.05);
    }
  }, 60_000);

  it('puts things down within reach, never on top of each other or inside a wall', () => {
    const uids = [...run.belongings.all()].filter((s) => s.kind !== 'canister').slice(0, 14).map((s) => s.uid);
    for (const [i, uid] of uids.entries()) {
      const yaw = (i % 7) * 0.9, pitch = -0.3 - (i % 3) * 0.4;
      expect(run.drop(uid, yaw, pitch)).toBe(true);
      const { at } = run.belongings.loose.get(uid)!;
      const [x, z] = here();
      expect(Math.hypot(at[0] - x, at[2] - z)).toBeLessThan(1.9);
      expect(at[0]).toBeGreaterThan(0); expect(at[0]).toBeLessThan(3.8);
      expect(at[2]).toBeGreaterThan(0); expect(at[2]).toBeLessThan(4.2);
      expect(at[1]).toBeGreaterThan(-0.03);
      for (const [other, { at: b }] of run.belongings.loose) if (other !== uid) expect(Math.hypot(at[0] - b[0], at[1] - b[1], at[2] - b[2])).toBeGreaterThan(0.14);
    }
  });

  it('can always pick up again what was put down', () => {
    const uid = run.belongings.store('bedside-drawer').stacks[0]!.uid;
    run.drop(uid, 0, -0.9);
    const { at } = run.belongings.loose.get(uid)!;
    expect(lookAt(at[0], at[1] + 0.008, at[2])).toBe(`item-${uid}`);
    run.use();
    expect(run.belongings.find(uid)!.place).toBe('pockets');
  });

  it('gives the backpack once, and a heavy load slows the player', () => {
    thing('backpack').use(run.player);
    expect(run.belongings.pack).not.toBeNull();
    const speedNow = () => { for (let i = 0; i < 20; i++) run.update(1 / 60, { side: 0, forward: 1, run: true, crouch: false }, 0, 0); return run.player.speed; };
    const light = speedNow();
    for (let i = 0; i < 5; i++) run.belongings.stock('pack', 'canister');
    for (let i = 0; i < 40; i++) run.update(1 / 60, { side: 0, forward: -1, run: false, crouch: false }, 0, 0);
    const heavy = speedNow();
    // Slower for certain, but still a run: it costs breath instead (tests/burden.test.ts).
    expect(heavy).toBeLessThan(light * 0.8);
    expect(heavy).toBeGreaterThan(MOVEMENT.walk);
  });
});

it('counts what was eaten today and starts again at midnight', () => {
  const uid = [...run.belongings.all()].find((s) => s.kind === 'water' && s.left! > 0)!.uid;
  let heard = 0;
  run.bus.on('player:meal', ({ ml }) => { heard += ml; });
  run.consume(uid);
  expect(run.today).toEqual({ kcal: 0, ml: 250 });
  expect(heard).toBe(250);
  run.clock.advanceMinutes(24 * 60);
  expect(run.today).toEqual({ kcal: 0, ml: 0 });
});
