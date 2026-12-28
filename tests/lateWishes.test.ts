import { describe, expect, it } from 'vitest';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { choicesFor, createProfile, LEVELS } from '../src/balance/difficulty';
import { Run } from '../src/core/Run';
import { JOINTS, PARENTS } from '../src/people/bodies';
import { bendLegs } from '../src/people/pose';
import { SAVE_VERSION, readState } from '../src/save/RunState';
import { HOME } from '../src/world/district/layout';
import { Matrix4, Vector3 } from 'three';
import type { Tap } from '../src/world/apartment/interactables';
import { ornamentsOf, HOUSE } from '../src/world/facades';
import { run, thing, wait, walkTo } from './apartmentHelpers';

const light = () => createRoomLight(new Vector3());
const stand = (x: number, y: number, z: number) => run.player.stand([x + HOME[0], y + HOME[1] + 0.02, z + HOME[2]]);
const street = -HOME[1];

describe('what players asked for', () => {
  it('luggage in the street, on the stairs and at Teo\u2019s holds something, on every level', () => {
    for (const level of LEVELS) {
      const one = new Run(createProfile(choicesFor(level)), plainMaterials(), light());
      const bags = [...one.belongings.byPlace()].filter(([id]) => id.startsWith('luggage-') || id === 'teo-suitcase');
      expect(bags.length, level).toBeGreaterThan(5);
      expect(bags.filter(([, stacks]) => stacks.length).length, level).toBeGreaterThan(1);
      one.dispose();
    }
  });

  it('a run saved before luggage could be opened gets it once, and nothing else changes', () => {
    const now = JSON.parse(JSON.stringify(run.save({ yaw: 0, pitch: 0, crouch: false }))) as Record<string, unknown> & { belongings: unknown };
    delete now.luggage;
    const old = readState({ ...now, version: 7 });
    expect([old.version, old.luggage]).toEqual([SAVE_VERSION, false]);
    const again = Run.from(old, plainMaterials(), light());
    expect(again.save({ yaw: 0, pitch: 0, crouch: false }).luggage).toBe(true);
    again.dispose();
  });

  it('somebody in the street needs medicine, in every run', () => {
    for (let i = 0; i < 6; i++) {
      const one = new Run(createProfile(choicesFor(LEVELS[i % LEVELS.length]!)), plainMaterials(), light());
      one.clock.advanceMinutes(300);
      one.player.stand([0, 0.2, -8]);
      let met = false;
      for (let k = 0; k < 60 * 90 && !met; k++) { one.update(1 / 60, { side: 0, forward: 0, run: false, crouch: false }, 0, 0); met = one.people.all.some(({ traits }) => traits.mood === 'asks' && traits.wish === 'medicine'); }
      expect(met).toBe(true);
      one.dispose();
    }
  }, 60_000);

  it('the hint to listen to the television does not follow the player into the street', () => {
    run.story.reach('phone');
    expect(run.story.goal).toBe('broadcast');
    stand(5, street, -5); wait(0.2);
    expect(run.story.goal).not.toBe('broadcast');
  });

  it('Teo\u2019s kitchen has a tap, which runs dry with all the others', () => {
    const tap = run.thing('teo-tap') as Tap;
    expect(tap.dry).toBe(false);
    run.clock.advanceMinutes(71 * 1440);
    expect(tap.dry).toBe(true);
  });

  it('nobody walks through an open door leaf, and nobody is held by one', () => {
    thing('bedroom-door').use(run.player); wait(1);
    // Through the doorway and back, close to the hinge side.
    for (const [x, z] of [[3.25, 3.7], [3.25, 5.1], [5.6, 5.1], [3.25, 5.1], [3.25, 3.7], [3.25, 5.1]] as const) expect(walkTo(x, z)).toBe(true);
  });
});

it('bent knees lower the body and leave the feet where they are', () => {
  const at: Record<string, [number, number, number]> = { L_Thigh: [0.1, 0.95, 0], L_Calf: [0.1, 0.52, 0.02], L_Foot: [0.1, 0.09, 0], L_Toe0: [0.1, 0.03, 0.12], R_Thigh: [-0.1, 0.95, 0], R_Calf: [-0.1, 0.52, 0.02], R_Foot: [-0.1, 0.09, 0], R_Toe0: [-0.1, 0.03, 0.12] };
  const world = JOINTS.map((name) => new Matrix4().setPosition(...(at[name] ?? [0, 1.3, 0]))), y = (name: string) => world[JOINTS.indexOf(name)]!.elements[13]!;
  expect(PARENTS.length).toBe(JOINTS.length);
  bendLegs(world, 0.3, 1, 0);
  expect(y('Head')).toBeCloseTo(1, 5);
  expect(y('L_Thigh')).toBeCloseTo(0.65, 5);
  for (const name of ['L_Foot', 'R_Foot']) expect(y(name)).toBeCloseTo(0.09, 2);
});

it('balconies and chimneys belong to their kind of house, and none hangs in front of the player\u2019s windows', () => {
  const home = { x: -0.5, z: 7.25, w: 27, h: 36, d: 15, seed: 1, out: -1 } as const, places = ornamentsOf([{ ...home, house: HOUSE.stone }], () => 0.5), high = (m: Matrix4) => m.elements[13]!;
  expect([places.gallery.length, places.balcony.length, places.chimney.length > 0]).toEqual([9, 0, true]);
  for (const m of places.gallery) expect(high(m) < 20).toBe(true);
  expect(ornamentsOf([{ ...home, house: HOUSE.flats }], () => 0.5).balcony.length).toBeGreaterThan(10);
});
