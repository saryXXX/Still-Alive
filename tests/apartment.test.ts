import { describe, expect, it } from 'vitest';
import { FIXED_STEP } from '../src/core/GameLoop';
import { NO_INPUT } from '../src/player/PlayerController';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import type { Hinge } from '../src/world/apartment/interactables';
import { here, run, thing, wait, walkTo } from './apartmentHelpers';

describe('apartment', () => {
  it('starts the player on the floor in free space', () => {
    const [x, z] = here();
    wait(2);
    expect(Math.hypot(here()[0] - x, here()[1] - z)).toBeLessThan(0.01);
    expect(run.player.position.y - O[1]).toBeCloseTo(0, 1);
  });

  it('keeps closed doors shut and lets the player walk through every room once opened', () => {
    expect(walkTo(3.25, 3.75)).toBe(true);
    expect(walkTo(3.25, 5.1, false, 2)).toBe(false);
    thing('bedroom-door').use(run.player); wait(1.2);
    expect(walkTo(3.25, 5.1), 'hall').toBe(true);
    thing('bathroom-door').use(run.player); wait(1.2);
    expect(walkTo(2.2, 5.15), 'bathroom door').toBe(true);
    expect(walkTo(1.3, 5.5), 'bathroom').toBe(true);
    expect(walkTo(2.2, 5.15) && walkTo(3.4, 5.15) && walkTo(5.62, 5.1), 'back in the hall').toBe(true);
    thing('living-door').use(run.player); wait(1.2);
    expect(walkTo(5.62, 3.3), 'living room').toBe(true);
    expect(walkTo(7.4, 2.7) && walkTo(9, 2.2), 'kitchen').toBe(true);
    expect(walkTo(9.1, 1.1), 'worktop').toBe(true);
  }, 20_000);

  it('never lets the player leave, running in every direction from every room', () => {
    for (const id of ['bedroom-door', 'bathroom-door', 'living-door']) thing(id).use(run.player);
    wait(1);
    const spots = [[2.6, 2.4], [5.62, 3.3], [9, 2.2], [1.3, 5.5], [8.5, 5.1]] as const;
    for (const [x, z] of spots) {
      for (let a = 0; a < 8; a++) {
        Object.assign(run.player.position, { x: x + O[0], y: O[1] + 0.02, z: z + O[2] });
        run.player.nudge(0, 0);
        for (let i = 0; i < 150; i++) run.update(FIXED_STEP, { ...NO_INPUT, forward: 1, run: true }, (a * Math.PI) / 4, 0);
        const [px, pz] = here();
        expect(px > 0.2 && px < 10.2 && pz > 0.1 && pz < 6.8, `from ${x},${z} heading ${a}: ${px},${pz}`).toBe(true);
        expect(run.player.position.y - O[1]).toBeLessThan(0.3);
      }
    }
  }, 30_000);

  it('opens every room door into the room, and lets the player through an open one from anywhere', () => {
    for (const [id, inside, outside] of [['bedroom-door', [3.25, 3.3], [3.25, 5.1]], ['living-door', [5.62, 3.3], [5.62, 5.1]], ['bathroom-door', [1.9, 5.15], [3.3, 5.15]], ['front-door', [9.4, 5.1], [11.4, 5.1]]] as const) {
      for (const from of [inside, outside]) for (const off of [-0.25, 0, 0.25]) {
        const door = thing(id) as Hinge, along = id === 'bathroom-door' || id === 'front-door';
        door.state = 0;
        run.player.stand([from[0] + (along ? 0 : off) + O[0], O[1] + 0.02, from[1] + (along ? off : 0) + O[2]]);
        door.use(run.player); wait(0.9);
        expect(door.openness, id).toBe(1);
        const [x, z] = from === inside ? outside : inside;
        expect(walkTo(x, z, false, 4), `${id} from ${from} ${off}`).toBe(true);
      }
    }
  }, 30_000);

  it('pushes the player with a door, and never traps them inside it', () => {
    walkTo(3.25, 5.1, false, 0.1);
    thing('bedroom-door').use(run.player); wait(1);
    walkTo(3.25, 3.7); walkTo(3.25, 5.2);
    // Stand where the open leaf will pass, then close it.
    walkTo(3.0, 4.6, false, 2);
    thing('bedroom-door').use(run.player); wait(2);
    const free = [[3.25, 5.2], [3.25, 3.4]].some(([x, z]) => walkTo(x!, z!, false, 3));
    expect(free).toBe(true);
    wait(1);
    // Closed, or swung back open because someone was in the way. Never stuck half way.
    expect([0, 1]).toContain((thing('bedroom-door') as Hinge).openness);
  });
});
