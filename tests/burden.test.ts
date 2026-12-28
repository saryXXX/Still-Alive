import { describe, expect, it } from 'vitest';
import { CARRY } from '../src/balance/items';
import { MOVEMENT } from '../src/balance/movement';
import { FIXED_STEP } from '../src/core/GameLoop';
import { readState } from '../src/save/RunState';
import { run } from './apartmentHelpers';

/** Runs along the street for a while: speed reached, and share of the breath it took. */
function sprint(seconds: number): { speed: number; breath: number } {
  run.player.stand([4, 0.18, -3]);
  const before = run.needs.stamina;
  let speed = 0;
  for (let i = 0; i < seconds * 60; i++) { run.update(FIXED_STEP, { side: 0, forward: 1, run: true, crouch: false }, Math.PI / 2, 0); speed = Math.max(speed, run.player.speed); }
  return { speed, breath: before - run.needs.stamina };
}

describe('too much on the back', () => {
  it('still runs, but more slowly and with far less breath', () => {
    const { belongings } = run;
    belongings.wearPack();
    const free = sprint(2);
    run.needs.stamina = 1;
    while (belongings.weight < belongings.comfortable + 6 && belongings.stock('pack', 'canister'));
    expect(belongings.overloaded).toBe(true);
    const loaded = sprint(2);
    expect(loaded.speed).toBeGreaterThan(MOVEMENT.walk);
    expect(loaded.speed).toBeLessThan(free.speed);
    expect(loaded.breath).toBeGreaterThan(free.breath * CARRY.breath[0] * 0.95);
    // Out of breath nobody runs.
    run.needs.stamina = 0; run.needs.winded = true;
    expect(sprint(0.5).speed).toBeLessThan(MOVEMENT.walk);
  });

  it('a filled bag that nobody wears is saved with everything in it, and older saves still open', () => {
    const { belongings } = run;
    belongings.wearPack(); belongings.stock('pack', 'satchel'); belongings.stock('pack', 'apple');
    const uid = (kind: string) => belongings.pack!.stacks.find((one) => one.kind === kind)!.uid, bag = uid('satchel');
    expect(belongings.packInto(uid('apple'), bag)).toBe(1);
    const saved = JSON.parse(JSON.stringify(run.save({ yaw: 0, pitch: 0, crouch: false })));
    expect(readState(saved).belongings.stores[`in-${bag}`]!.map(({ kind }) => kind)).toEqual(['apple']);
    expect(readState({ ...saved, version: 12 }).version).toBe(saved.version);
  });
});
