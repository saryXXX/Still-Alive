import * as THREE from 'three';
import { recipeOf, type DishId } from '../src/balance/cooking';
import type { ItemKind } from '../src/balance/items';
import { expect, it } from 'vitest';
import { MealPrep } from '../src/world/items/cooking';
import { wristFor } from '../src/world/meals/Hand';
import { ELBOW, holding } from '../src/world/meals/holding';

/** How far both wrists bend at this moment, as the player sees it. */
function wrists(work: MealPrep, p: number): { fold: number; side: number; far: number }[] {
  work.pose(p);
  const { eye, look } = work.stance(p), eyes = new THREE.Object3D();
  eyes.position.set(...eye);
  const to = new THREE.Vector3(...look).sub(eyes.position);
  eyes.rotation.set(Math.max(-1.25, Math.atan2(to.y, Math.hypot(to.x, to.z))), Math.atan2(-to.x, -to.z), 0, 'YXZ');
  eyes.updateMatrixWorld();
  const turn = eyes.quaternion.clone().invert();
  return work.hands(p).map((hand, h) => {
    const left = h === 0, at = eyes.worldToLocal(hand.at.clone()), held = holding(hand, left, at, turn), side = left ? -1 : 1;
    const elbow = new THREE.Vector3(ELBOW[0] * side, ELBOW[1], ELBOW[2]).sub(at).applyQuaternion(held.turn.clone().invert());
    elbow.x *= side;
    return { ...wristFor(elbow.sub(new THREE.Vector3().fromArray(held.hold.at)).applyQuaternion(new THREE.Quaternion().fromArray(held.hold.turn).invert())), far: at.length() };
  });
}
const dish = (id: DishId, used: ItemKind[], more: object = {}) => { const make = () => new THREE.Group(); return new MealPrep(make, make, { fare: { id, of: used, state: 'raw' }, used, from: recipeOf(id).water ? 'tap' : null, ml: 800, ...more } as never); };
/** The same work at a small stove, and at a fire on the ground. */
const away = (used: ItemKind[], knob: [number, number, number] | null) => { const make = () => new THREE.Group(); return new MealPrep(make, make, { fare: { id: used.length ? 'soup' : 'water', of: used, state: 'raw' }, used, from: 'bottles', ml: 800, brings: true, on: { rise: knob ? 0.14 : 0.16, knob, low: true } } as never); };
const NEW = () => [
  dish('tomatoSoup', ['tomatoes', 'onion']), dish('beanStew', ['beans', 'tomatoes', 'onion']), dish('riceBeans', ['rice', 'beans']), dish('lentilStew', ['lentils', 'carrot', 'pepper']), dish('pasta', ['pasta', 'tomatoes']),
  dish('fried', ['potato', 'potato', 'potato', 'onion']), dish('fried', ['potato', 'potato', 'potato', 'onion'], { brings: true, clears: 'pot' }), dish('fried', ['potato', 'potato', 'potato', 'onion'], { brings: true, on: { rise: 0.14, knob: [0, -0.041, 0.062], low: true } }),
  dish('soup', ['carrot', 'onion', 'potato', 'stock'], { brings: true, clears: 'pan' }), dish('leftovers', ['cheese', 'rice', 'beans', 'carrot']), dish('leftovers', ['rice', 'pasta', 'lentils', 'peas']),
];
const DISHES = () => [...NEW(), away([], [0, -0.041, 0.062]), away(['carrot', 'onion', 'potato', 'stock'], [0, -0.041, 0.062]), away([], null), away(['carrot', 'onion', 'potato', 'stock'], null), dish('soup', ['carrot', 'onion', 'pepper', 'stock']), dish('soup', ['potato', 'peas', 'tomato', 'stock']), dish('tin', ['beans', 'tomatoes']), dish('porridge', ['oats']), dish('water', [])];

it('no wrist is bent further than a wrist can, whatever is done in the kitchen', () => {
  for (const work of DISHES()) {
    const over = [0, 0];
    for (let i = 0; i <= 400; i++) wrists(work, i / 400).forEach(({ fold, side }, h) => { if (Math.abs(fold) > 1.5 || Math.abs(side) > 0.95) over[h]!++; });
    // Only for a moment, on the way from one thing to the next. The hand itself never shows more than it can.
    for (const n of over) expect(n / 400).toBeLessThan(0.05);
  }
});

it('nothing in the kitchen moves unless a hand is at it', () => {
  type Inside = { steps: { task: string; from: number; to: number }[]; goods: Map<unknown, THREE.Group>; board: THREE.Group; blade: THREE.Group };
  for (const work of DISHES()) {
    const { goods, board, blade } = work as unknown as Inside, things = [...goods.values(), board, blade], before = things.map(() => new THREE.Vector3());
    for (let i = 0; i <= 1500; i++) {
      work.pose(i / 1500);
      const hands = work.hands(i / 1500);
      things.forEach((thing, n) => {
        // What is cut gets shorter, and its middle moves with that.
        if (i && thing.visible && thing.position.distanceTo(before[n]!) > 0.0012 && thing.scale.z === 1) expect(Math.min(...hands.map(({ at }) => at.distanceTo(thing.position))), `thing ${n} at ${i / 1500}`).toBeLessThan(0.19);
        before[n]!.copy(thing.position);
      });
    }
  }
});
