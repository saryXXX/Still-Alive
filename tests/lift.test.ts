import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Run } from '../src/core/Run';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { HOME, STOREY } from '../src/world/district/layout';
import { run, wait, walkTo } from './apartmentHelpers';

const heightOf = (floor: number) => (floor - 9) * STOREY;
const stand = (x: number, floor: number, z: number) => run.player.stand([x + HOME[0], heightOf(floor) + HOME[1] + 0.02, z + HOME[2]]);
const up = () => run.player.position.y - HOME[1];
const thing = (id: string) => run.thing(id)!;

describe('the lift', () => {
  it('stays shut until it is called, and nobody falls into the shaft', () => {
    stand(11.5, 9, 7.2); wait(0.3);
    walkTo(11.5, 9);
    expect(run.player.position.z).toBeLessThan(7.8);
  }, 60_000);

  it('takes the player down nine floors and up again, much faster than the stairs', () => {
    const { lift } = run.district.stairs;
    stand(11.5, 9, 7.1);
    thing('lift-9').use(run.player); wait(2);
    walkTo(11.5, 8.6);
    expect(run.player.position.z).toBeGreaterThan(8.2);
    thing('lift-to-0').use(run.player); wait(6);
    expect(lift.riding).toBe(true);
    expect(lift.shownFloor).toBeLessThan(9);
    wait(11);
    expect(up()).toBeCloseTo(heightOf(0), 1);
    expect(lift.openness).toBe(1);
    walkTo(11.5, 6.6);
    expect(run.player.position.z).toBeLessThan(7);
    wait(9);
    expect(lift.openness).toBe(0);
    // From another floor it comes when it is called.
    stand(11.5, 4, 7.1);
    thing('lift-4').use(run.player); wait(9);
    expect(lift.state).toBe(4);
    expect(lift.openness).toBe(1);
  }, 60_000);

  it('never keeps anybody in: not when it is saved, and not when the electricity stops during a ride', () => {
    const { lift } = run.district.stairs;
    lift.state = 4;
    stand(11.5, 4, 8.7); wait(2);
    thing('lift-to-7').use(run.player); wait(3.5);
    const saved = run.save({ yaw: 0, pitch: 0, crouch: false }), again = Run.from(JSON.parse(JSON.stringify(saved)), plainMaterials(), createRoomLight(new Vector3()));
    for (let i = 0; i < 180; i++) again.update(1 / 60, { side: 0, forward: 0, run: false, crouch: false }, 0, 0);
    expect(again.district.stairs.lift.openness).toBe(1);
    again.dispose();
    lift.cutPower(); wait(6);
    expect(up()).toBeCloseTo(heightOf(7), 1);
    expect(lift.openness).toBe(1);
    expect(thing('lift-to-2').use(run.player)).toHaveProperty('say');
    walkTo(11.5, 6.8);
    expect(run.player.position.z).toBeLessThan(7.2);
  }, 60_000);
});
