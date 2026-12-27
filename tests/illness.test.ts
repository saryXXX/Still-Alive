import { describe, expect, it } from 'vitest';
import { ILLNESS } from '../src/balance/disease';
import { Illness } from '../src/player/Illness';
import { readState, type RunState } from '../src/save/RunState';
import { bodyState } from '../src/ui/ConditionPanel';
import { run, wait } from './apartmentHelpers';

describe('in a run', () => {
  it('an ordinary bad day looks the same on the screen as the real thing', () => {
    const bad = new Illness({ recoveryChance: 0.4, symptomNoise: 0 }), real = new Illness({ recoveryChance: 0.4, symptomNoise: 0 });
    bad.state.bad = 10;
    Object.assign(real.state, { stage: 0.8, waiting: 0 });
    const shown = (illness: Illness) => bodyState({ needs: run.needs, belongings: run.belongings, illness });
    expect(shown(bad)).toBe('unwell');
    expect(shown(real)).toBe('unwell');
  });

  it('events carry only what can be felt', () => {
    const told: unknown[] = [];
    run.bus.on('player:sign', (event) => told.push(event));
    Object.assign(run.illness.state, { stage: 1.2, waiting: 0, quiet: 0 });
    wait(0.2);
    expect(told).toHaveLength(1);
    expect(Object.keys(told[0] as object)).toEqual(['sign']);
  });
  it('is saved and continues, and an older save starts healthy', () => {
    Object.assign(run.illness.state, { stage: 1.4, waiting: 0, speed: 1.1 });
    run.contagion.air.stairs = 0.44;
    const saved = run.save({ yaw: 0, pitch: 0, crouch: false }), read = readState(saved);
    expect(read.illness).toMatchObject({ stage: 1.4, speed: 1.1 });
    expect(read.air.stairs).toBe(0.44);
    const { illness: _, air: __, ...old } = saved;
    expect(readState({ ...old, version: 5 } as unknown as RunState).illness.stage).toBeNull();
    expect(() => readState({ ...saved, illness: { ...saved.illness, stage: 9 } })).toThrow();
  });

  it('someone new comes without the illness of the last one', () => {
    Object.assign(run.illness.state, { stage: 3.5, waiting: 0 });
    run.succeed();
    expect(run.illness.infected).toBe(false);
    expect(run.needs.pace).toBeGreaterThan(0.9);
  });

  it('the critical stage makes the player fall and sleep it off on the floor', () => {
    Object.assign(run.illness.state, { stage: 3, waiting: 0, turned: 'worse' });
    for (let i = 0; i < 400 && !run.exhausted; i++) { run.clock.advanceMinutes(0); (run as unknown as { feelIll(s: number, m: number): void }).feelIll(0.1, 30); }
    expect(run.exhausted).toBe(true);
    run.collapse();
    expect(run.sleeping!.hours).toBe(ILLNESS.fallen);
    expect(run.exhausted).toBe(false);
  });
});
