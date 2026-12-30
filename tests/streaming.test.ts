import { describe, expect, it } from 'vitest';
import { Sectors, type Sector } from '../src/geo/sectors';
import { Changes } from '../src/stream/Changes';
import { Streaming, type Detail, type Maker, type Pause, type Placed } from '../src/stream/Streaming';

/** A world of nothing that writes down what happens to it. Placing takes eight steps of half a millisecond. */
function world(options: { late?: boolean; size?: number } = {}) {
  let clock = 0;
  const sectors = new Sectors(3, options.size), there = new Map<string, { shown: boolean }>(), covered = new Set<string>(), log: string[] = [], held: (() => void)[] = [];
  let parts = 0;
  const maker: Maker<string> = {
    prepare: (sector, detail) => new Promise((done) => { const go = () => done(`${detail} ${sector.id}`); if (options.late) held.push(go); else go(); }),
    *place(sector: Sector, detail: Detail, shape: string): Generator<Pause, Placed> {
      expect(shape).toBe(`${detail} ${sector.id}`);
      if (there.has(shape)) log.push(`twice ${shape}`);
      const one = { shown: false };
      there.set(shape, one);
      for (let i = 0; i < 8; i++) { clock += 0.5; parts++; yield i % 4 === 3 ? 'picture' : 'more'; }
      return { show: (on) => { one.shown = on; }, *remove() { for (let i = 0; i < 8; i++) { clock += 0.25; parts--; yield 'more'; } there.delete(shape); } };
    },
    cover: (sector, on) => { if (on) covered.add(sector.id); else covered.delete(sector.id); },
  };
  const streaming = new Streaming(sectors, maker, {}, () => clock);
  const picture = async (x: number, z: number, vx = 0) => { const s = clock; streaming.update(x, z, vx, 0); const took = clock - s; await Promise.resolve(); await Promise.resolve(); return took; };
  return { sectors, streaming, there, covered, log, held, picture, parts: () => parts };
}

describe('loading while walking', () => {
  it.each([64, 96, 128])('never leaves a hole or a double, and never takes long, with sectors of %i m', async (size) => {
    const w = world({ size });
    for (let i = 0; i < 6000 && w.streaming.count.waiting + Number(i < 2); i++) await w.picture(0, 0);
    let longest = 0;
    const holes: string[] = [];
    // To the west at the speed of a car, back again, and then somewhere else.
    for (let i = 0; i < 9000; i++) {
      const x = i < 6000 ? -i * 0.15 : -900 + (i - 6000) * 0.15, v = i < 6000 ? -9 : 9;
      longest = Math.max(longest, await w.picture(x, 0, v));
      if (!w.streaming.isHere(x, 0)) holes.push(`nothing to stand on at ${x}`);
      if (i % 25) continue;
      // Exactly one of near, simple and outline is seen in each sector.
      for (const sector of w.sectors.all()) {
        const seen = Number(!!w.there.get(`near ${sector.id}`)?.shown) + Number(!!w.there.get(`mid ${sector.id}`)?.shown) + Number(!w.covered.has(sector.id));
        if (seen !== 1) holes.push(`${sector.id} is seen ${seen} times`);
      }
    }
    expect(holes.slice(0, 3)).toEqual([]);
    expect(w.log).toEqual([]);
    expect(longest).toBeLessThan(3.1);
  });

  it('takes everything away again, also what was only half there', async () => {
    const w = world();
    for (let i = 0; i < 37; i++) await w.picture(0, 0);
    const rest = new Set(w.there.keys());
    expect(rest.size).toBeGreaterThan(0);
    for (let i = 0; i < 9000 && (i < 5 || w.streaming.count.waiting); i++) await w.picture(-3000, 0);
    expect([...rest].filter((id) => w.there.has(id))).toEqual([]);
    expect(w.parts()).toBe(w.there.size * 8);
    expect(w.streaming.count.near + w.streaming.count.mid).toBe(w.there.size);
  });

  it('keeps the simple shape until the good one has arrived, and forgets answers that come too late', async () => {
    const w = world({ late: true });
    await w.picture(0, 0);
    expect(w.held.length).toBe(3);
    // Gone before the shapes were ready.
    for (let i = 0; i < 5; i++) await w.picture(-3000, 0);
    w.held.splice(0).forEach((go) => go());
    for (let i = 0; i < 5; i++) await w.picture(-3000, 0);
    expect([...w.there.keys(), ...w.covered].filter((id) => Number(id.split(':')[1]) > -10)).toEqual([]);
  });

  it('loads nothing again for a few steps back', async () => {
    const w = world();
    for (let i = 0; i < 6000 && (i < 5 || w.streaming.count.waiting); i++) await w.picture(-90, 0);
    const before = new Set(w.there.keys());
    for (let i = 0; i < 400; i++) await w.picture(-90 + 15 * Math.sin(i / 20), 0);
    for (let i = 0; i < 3000 && (i < 5 || w.streaming.count.waiting); i++) await w.picture(-90, 0);
    expect([...before].filter((id) => !w.there.has(id))).toEqual([]);
  });
});

describe('what was taken', () => {
  it('stays gone after saving and loading', () => {
    const one = new Changes(), two = new Changes();
    one.take('s:0:0', 'crate-2'); one.take('s:0:0', 'crate-1'); one.take('s:-3:1', 'crate-1');
    two.restore(JSON.parse(JSON.stringify(one.save())));
    expect([two.isGone('s:0:0', 'crate-2'), two.isGone('s:-3:1', 'crate-1'), two.isGone('s:-3:1', 'crate-2')]).toEqual([true, true, false]);
    expect(two.save()).toEqual({ 's:0:0': ['crate-1', 'crate-2'], 's:-3:1': ['crate-1'] });
  });
});
