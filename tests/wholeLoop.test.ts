import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { choicesFor, createProfile } from '../src/balance/difficulty';
import { Run } from '../src/core/Run';
import { SAVE_VERSION, readState } from '../src/save/RunState';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { HOME, STOREY } from '../src/world/district/layout';
import { run, wait, walkTo } from './apartmentHelpers';

const use = (id: string) => run.thing(id)!.use(run.player);
const open = (id: string) => { const one = run.thing(id)! as unknown as { open: boolean }; if (!one.open) use(id); wait(1.2); };
const go = (...points: [number, number][]) => { for (const [x, z] of points) expect(walkTo(x, z, false, 40), `${x}, ${z} from ${run.at.map((v) => v.toFixed(2)).join(' ')}`).toBe(true); };
const outside = (x: number, z: number): [number, number] => [x - HOME[0], z - HOME[2]];
const DOWN: [number, number][] = [[12.3, 5.15], [15.9, 5.15], [15.9, 7.05], [12.3, 7.05]];

describe('milestone 1, from waking up to coming back to a saved run', () => {
  it('goes round once on foot: wake, scavenge, meet people, come home, sleep, save, reload', () => {
    // Awake at home. Something to drink, and the bag.
    expect(run.here).not.toBe('street');
    const { needs, belongings, illness } = run, before = { water: needs.water, luck: illness.state.luck }, minutes = run.clock.totalMinutes;
    run.player.stand([9.6 + HOME[0], HOME[1] + 0.02, 5.02 + HOME[2]]);

    // Nine floors down and into the street.
    open('front-door');
    go([10.0, 4.95], [11.5, 5.05]);
    for (let i = 0; i < 9; i++) { go(...DOWN); if (i < 8) go([12.15, 6.6], [12.15, 5.3]); }
    go([11.6, 6.6], [11.5, 6.5], [11.5, 1.2]);
    open('house-door');
    go([11.55, 0.3], [11.55, -1.5]);
    expect(run.here).toBe('street');
    expect(run.people.ways.free([run.player.position.x, run.player.position.z])).toBe(true);

    // The market: take whatever is on the shelves.
    go(outside(1, -2.6), outside(-5.3, -2.4));
    open('grocery-door');
    go(outside(-5.3, 1.2));
    expect(run.here).toBe('grocery');
    const found = [...belongings.byPlace()].filter(([id]) => id.startsWith('grocery-shelf')).flatMap(([, stacks]) => stacks.map(({ uid }) => uid));
    expect(found.length).toBeGreaterThan(0);
    let taken = 0;
    for (const uid of found.slice(0, 4)) if (typeof belongings.take(uid) === 'number') taken++;
    expect(taken).toBeGreaterThan(0);
    // Long enough among the shelves to have breathed the air there.
    wait(30);
    expect(illness.state.luck).toBeLessThan(before.luck);

    // Home again.
    go(outside(-5.3, -2.4), outside(1.2, -2.6), [11.55, -1.5], [11.55, 1.2], [11.5, 5.6]);
    for (let i = 0; i < 9; i++) { go([12.15, 7.05], ...[...DOWN].reverse().slice(1)); if (i < 8) go([12.15, 5.3]); }
    expect(Math.round(run.at[1] / STOREY)).toBe(0);
    go([11.4, 5.05], [9.6, 5.05]);
    expect(run.here).toBe('hall');
    expect(needs.water).toBeLessThan(before.water);

    // Night, a save, and the same morning after loading.
    const rest = needs.rest = 0.4, asleep = run.clock.totalMinutes;
    expect(asleep).toBeGreaterThan(minutes + 60);
    run.sleep(8);
    let how = null;
    while (run.sleeping && !how) how = run.sleepOn(2.7);
    expect(how).toBe('rested');
    expect(run.clock.totalMinutes).toBeGreaterThan(asleep + 60);
    expect(needs.rest).toBeGreaterThan(rest);
    const saved = JSON.parse(JSON.stringify(run.save({ yaw: 0, pitch: 0, crouch: false })));
    const again = Run.from(readState(saved), plainMaterials(), createRoomLight(new THREE.Vector3(...HOME)));
    expect(again.save({ yaw: 0, pitch: 0, crouch: false })).toEqual(run.save({ yaw: 0, pitch: 0, crouch: false }));
    expect([...again.belongings.all()].length).toBe([...belongings.all()].length);
  }, 180_000);

  it('can be played on every level', () => {
    for (const level of ['story', 'survivor', 'harsh', 'stillAlive'] as const) {
      const one = new Run(createProfile(choicesFor(level)), plainMaterials(), createRoomLight(new THREE.Vector3(...HOME)));
      for (let i = 0; i < 120; i++) one.update(1 / 60, { side: 0, forward: 1, run: false, crouch: false }, 0, 0);
      expect(readState(JSON.parse(JSON.stringify(one.save({ yaw: 0, pitch: 0, crouch: false })))).version).toBe(SAVE_VERSION);
    }
  });
});
