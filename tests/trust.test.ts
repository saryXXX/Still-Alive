import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TRUST, TRUST_LEVELS, trustLevel } from '../src/balance/trust';
import { wearing } from '../src/inventory/Belongings';
import type { Vec3 } from '../src/physics/Physics';
import type { Person } from '../src/people/Person';
import { readState } from '../src/save/RunState';
import { Run } from '../src/core/Run';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { run } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false }, { changes } = TRUST;
function outside(at: Vec3 = [4, 0.18, -3]): void { run.player.stand(at); run.people.update(0.1); run.people.all.splice(0); Object.assign(run.people as unknown as { until: number }, { until: 1e9 }); }
function meet(at: Vec3, traits: Partial<Person['traits']>, id = 900 + run.people.all.length): Person {
  const person = (run.people as unknown as { add(state: Person['life']): Person }).add({ id, at, yaw: Math.PI, doing: 'stand', left: 60, goal: null, errands: 5, given: false, asked: 0, cough: 999 });
  Object.assign(person.traits, { ill: 0, weak: 0.2, ...traits });
  return person;
}
const pass = (seconds: number, each: () => void = () => {}) => { for (let i = 0; i < seconds * 10; i++) { run.people.update(0.1); each(); } };

describe('trust', () => {
  it('has a name for every value', () => {
    expect([-100, -76, -75, -51, -50, -26, -25, 0, 24, 25, 49, 50, 74, 75, 99, 100].map(trustLevel)).toEqual(['war', 'war', 'hostile', 'hostile', 'distrustful', 'distrustful', 'neutral', 'neutral', 'neutral', 'friendly', 'friendly', 'allied', 'allied', 'trusted', 'trusted', 'united']);
    expect(TRUST_LEVELS.length).toBe(8);
  });

  it('grows when the player gives what somebody asked for, and others hear of it', () => {
    outside();
    const one = meet([4, 0.18, -5], { mood: 'asks', wish: 'medicine' }), other = meet([9, 0.18, -12], { mood: 'lost' });
    run.belongings.stock('pockets', 'painkillers');
    pass(0.3);
    one.use();
    expect([one.trust, other.trust]).toEqual([changes.healed, changes.healed * TRUST.talk]);
    // Only once for one gift.
    one.use();
    expect(one.trust).toBe(changes.healed);
  });

  it('falls when somebody asks in vain although the player has it, but not when they have nothing', () => {
    for (const has of [false, true]) {
      outside();
      const one = meet([4, 0.18, -5], { mood: 'asks', wish: 'water' });
      const uid = has ? (run.belongings.stock('pockets', 'water'), run.belongings.pockets.stacks.find(({ kind }) => kind === 'water')!.uid) : null;
      const before = one.trust;
      pass(60);
      expect(one.trust - before, String(has)).toBeCloseTo(has ? changes.refused : 0);
      if (uid) run.belongings.handOver(uid);
    }
  });

  it('falls for a weapon in the hand once each time, and not for a torch or a crowbar on the belt', () => {
    outside();
    const one = meet([4, 0.18, -6], { mood: 'lost' });
    run.belongings.stock('belt', 'crowbar'); run.belongings.stock('belt', 'torch');
    pass(5);
    run.belongings.hold(1);
    pass(5);
    expect(one.trust).toBe(0);
    run.belongings.hold(0);
    pass(10);
    expect(one.trust).toBe(changes.armed);
    expect(one.speaking?.id ?? '').toMatch(/back|^$/);
  });

  it('falls for coughing at somebody, unless something covers the face', () => {
    outside();
    const one = meet([4, 0.18, -5], { mood: 'lost' });
    pass(0.2);
    run.belongings.stock(wearing('face'), 'mask');
    run.bus.emit('player:cough', { force: 1 });
    expect(one.trust).toBe(0);
    run.belongings.drop(run.belongings.wears('face')!.uid, [0, 0, 0], 0);
    run.bus.emit('player:cough', { force: 1 });
    expect(one.trust).toBe(changes.coughed);
  });

  it('decides how they behave: distrust keeps them away, friendship tells a name', () => {
    outside();
    const one = meet([4, 0.18, -5], { mood: 'asks', wish: 'water' }), shy = meet([8, 0.18, -5], { mood: 'wary' });
    one.trust = -40;
    expect([one.mood, one.needy, one.label]).toEqual(['wary', false, 'stranger']);
    pass(3);
    expect(one.life.doing).not.toBe('ask');
    shy.trust = 30;
    expect([shy.mood, shy.label === 'stranger']).toEqual(['lost', false]);
  });

  it('makes somebody who trusts the player share something, once every other day', () => {
    outside();
    const one = meet([4, 0.18, -5], { mood: 'lost' });
    run.belongings.wearPack();
    (run.people as unknown as { judge(who: Person, why: string): void }).judge(one, 'healed');
    one.trust = 60;
    const count = () => [...run.belongings.bags].flatMap((store) => store.stacks).length, before = count();
    const told = one.use();
    expect(told && 'say' in told ? told.say : '').toContain(one.label);
    expect(count()).toBe(before + 1);
    pass(12);
    one.use();
    expect(count()).toBe(before + 1);
  });

  it('is remembered in a save, and somebody known comes back', () => {
    outside();
    const one = meet([4, 0.18, -5], { mood: 'asks', wish: 'medicine' }, 31);
    run.belongings.stock('pockets', 'painkillers');
    pass(0.3);
    one.use();
    const saved = readState(JSON.parse(JSON.stringify(run.save(LOOK))));
    expect(saved.people.known).toEqual([{ id: 31, trust: changes.healed, met: expect.any(Number), gift: -1 }]);
    const again = Run.from(saved, plainMaterials(), createRoomLight(new THREE.Vector3()));
    expect([again.people.trustOf(31), again.people.all.find(({ life }) => life.id === 31)!.trust]).toEqual([changes.healed, changes.healed]);
    again.people.all.splice(0);
    again.clock.advanceMinutes((TRUST.needsAgain + 1) * 60);
    const ids = Array.from({ length: 30 }, () => (again.people as unknown as { nextId(): number }).nextId());
    expect(ids).toContain(31);
    again.people.forget();
    expect([again.people.trustOf(31), again.people.standing]).toEqual([0, 0]);
    again.dispose();
  });
});
