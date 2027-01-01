import * as THREE from 'three';
import { beforeAll, beforeEach } from 'vitest';
import { choicesFor, createProfile } from '../src/balance/difficulty';
import { FIXED_STEP } from '../src/core/GameLoop';
import { Run } from '../src/core/Run';
import { Physics } from '../src/physics/Physics';
import { NO_INPUT } from '../src/player/PlayerController';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';

/** A fresh run for every test in the file that imports this. */
export let run: Run;
beforeAll(() => Physics.load());
beforeEach(() => { run = new Run(createProfile(choicesFor('survivor')), plainMaterials(), createRoomLight(new THREE.Vector3(...O))); });

export const thing = (id: string) => run.apartment.things.find((t) => t.id === id)!;
export const here = () => [run.player.position.x - O[0], run.player.position.z - O[2]] as const;
/** Everything other people cannot reach: what is at home or carried. */
export const atHome = () => [...run.belongings.byPlace()].filter(([id]) => !/^(grocery|pharmacy|teo|flat1a|flat2b|flat11|flat22|laundry|shed|tilia|depot|garage|car|luggage)-/.test(id)).flatMap(([, stacks]) => stacks).concat([...run.belongings.loose.values()].map(({ stack }) => stack));
export const wait = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) run.update(FIXED_STEP, NO_INPUT, 0, 0); };

/** Walks toward a point in apartment coordinates and reports whether it was reached. */
export function walkTo(x: number, z: number, run_ = false, seconds = 8): boolean {
  for (let i = 0; i < seconds * 60; i++) {
    const [px, pz] = here();
    if (Math.hypot(x - px, z - pz) < 0.12) return true;
    run.update(FIXED_STEP, { ...NO_INPUT, forward: 1, run: run_ }, Math.atan2(-(x - px), -(z - pz)), 0);
  }
  return false;
}

/** Turns the eyes to a point and returns what is in reach there. */
export function lookAt(x: number, y: number, z: number): string | undefined {
  const [ex, ey, ez] = run.eye;
  const d = [x + O[0] - ex, y + O[1] - ey, z + O[2] - ez] as const;
  run.update(FIXED_STEP, NO_INPUT, Math.atan2(-d[0], -d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2])));
  return run.focus?.id;
}
