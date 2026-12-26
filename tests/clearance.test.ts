import RAPIER from '@dimforge/rapier3d-compat';
import { expect, it } from 'vitest';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { Openable } from '../src/world/apartment/interactables';
import { LAYER } from '../src/physics/Physics';
import { run } from './apartmentHelpers';

/** Touching is fine, going in deeper than this is not. Metres. */
const GRAZE = 0.004;
type Moving = Openable & { amount: number; pose(): void; part?: { body: RAPIER.RigidBody }; options?: { part: { body: RAPIER.RigidBody }; angle: number; bothWays?: boolean }; angle?: number };

it('no door, drawer or flap passes through a wall or other furniture on its way', () => {
  const { world } = run.physics;
  const hits = new Set<string>();
  const touchOnly = ((LAYER.touch << 16) | LAYER.touch) >>> 0;
  let checked = 0;
  for (const thing of run.apartment.things as unknown as Moving[]) {
    const body = thing.part?.body ?? thing.options?.part.body;
    if (!(thing instanceof Openable) || !body) continue;
    checked++;
    const own = Array.from({ length: body.numColliders() }, (_, i) => body.collider(i));
    const handles = new Set(own.map((c) => c.handle));
    for (const way of thing.options?.bothWays ? [1, -1] : [1]) {
      if (way < 0) thing.angle = -thing.options!.angle;
      const atRest = new Set<number>();
      for (let i = 0; i <= 24; i++) {
        thing.amount = i / 24;
        thing.pose();
        // Moving bodies reach their new place on the next physics step.
        body.setTranslation(body.nextTranslation(), true); body.setRotation(body.nextRotation(), true);
        world.propagateModifiedBodyPositionsToColliders();
        for (const c of own) {
          const h = c.halfExtents()!;
          const shape = new RAPIER.Cuboid(...([h.x, h.y, h.z].map((v) => Math.max(0.001, v - GRAZE)) as [number, number, number]));
          world.intersectionsWithShape(c.translation(), c.rotation(), shape, (other) => {
            if (handles.has(other.handle)) return true;
            if (i === 0) atRest.add(other.handle);
            else if (!atRest.has(other.handle)) {
              const p = other.translation(), e = other.halfExtents()!;
              const size = [e.x, e.y, e.z].map((v) => (v * 2).toFixed(2)).join('x');
              hits.add(`${thing.id}${way < 0 ? ' (inward)' : ''} hits ${size} at ${[p.x - O[0], p.y - O[1], p.z - O[2]].map((v) => v.toFixed(2)).join(', ')}`);
            }
            return true;
          }, undefined, touchOnly);
        }
      }
      thing.amount = 0;
      thing.pose();
    }
  }
  expect(checked).toBeGreaterThan(20);
  expect([...hits]).toEqual([]);
});
