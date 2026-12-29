import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../src/player/PlayerController';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { run } from './apartmentHelpers';

/**
 * Walks against whatever is there for four and a half seconds, and counts in the last one how often the body is thrown back or aside,
 * or the eyes jump up and down although it gets nowhere. One step onto a carton in the way is no trembling.
 */
function thrown(x: number, z: number, y: number, yaw: number): number {
  const { player, physics } = run, way = [-Math.sin(yaw), -Math.cos(yaw)] as const;
  player.stand([x, y, z]);
  let count = 0, was = 0, eyes = 0;
  for (let i = 0; i < 270; i++) {
    const before = { ...player.position };
    player.update({ ...NO_INPUT, forward: 1 }, yaw, 1 / 60);
    physics.step(1 / 60);
    const { position: at } = player, along = (at.x - before.x) * way[0] + (at.z - before.z) * way[1];
    const now = at.y + player.eyeHeight, up = i ? now - eyes : 0;
    eyes = now;
    const far = Math.hypot(at.x - before.x, at.z - before.z);
    if (i >= 210 && (along < -0.002 || far > 0.034 || (far < 0.016 && up * was < 0 && Math.abs(up) > 0.004))) count++;
    was = up;
  }
  return count;
}
const TURNS = Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12 + 0.03);

/** Milliseconds. The machine that publishes the game is much slower. */
const SLOW = 240_000;

describe('walking against things', () => {
  it.each([-0.8, -0.4, 0, 0.4, 0.7])('does not make the body tremble at the bench of the caretaker, %f m along it', (dz) => {
    const [x, y, z] = run.district.stairs.benchAt, bad: string[] = [];
    let most = 0;
    for (const dx of [0.8, 1.2]) for (const yaw of TURNS) {
      const n = thrown(x + O[0] + dx, z + O[2] + dz, y + O[1] + 0.03, yaw);
      most = Math.max(most, n);
      if (n > 2) bad.push(`${dx} ${dz} ${yaw.toFixed(2)}: ${n}`);
    }
    expect(bad, `most ${most}`).toEqual([]);
  }, SLOW);

  it.each([0, 1, 2, 3, 4, 5, 6, 7])('does not make the body tremble in the flat, part %i', (part) => {
    const bad: string[] = [];
    let tried = 0;
    for (let x = 0.5; x < 10.4; x += 1) for (let z = 0.5; z < 8; z += 0.9) {
      if (!run.physics.isClear([x + O[0], O[1] + 0.95, z + O[2]], [0.3, 0.85, 0.3], 0)) continue;
      for (const yaw of TURNS.filter((_, i) => i % 24 === part * 3)) {
        tried++;
        const n = thrown(x + O[0], z + O[2], O[1] + 0.03, yaw);
        if (n > 2) bad.push(`${x.toFixed(1)} ${z.toFixed(1)} ${yaw.toFixed(2)}: ${n}`);
      }
    }
    expect(tried).toBeGreaterThan(12);
    expect(bad).toEqual([]);
  }, SLOW);
});
