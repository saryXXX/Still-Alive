import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { RUNNING } from '../src/balance/movement';
import { unzip } from '../src/core/download';
import { readFileSync } from './handFile';
import { JOINTS, PARENTS, readMoves, restOf } from '../src/people/bodies';
import { bendLegs, groundOf, makePose, poseOf, runFoot, stand, strideOf, undoOf, type Motion } from '../src/people/pose';

const still: Motion = { speed: 0, walked: 0, weak: 0.05, sit: 0, ask: 0, search: 0, cough: 0, speak: 0, sinceCough: 99, look: 0, nod: 0, time: 0 };
const J = (name: string) => JOINTS.indexOf(name), STEP = 1.4;
beforeAll(async () => { readMoves(await unzip(readFileSync('public/world/people.moves'))); });

/** Every joint of the player at this moment of a stride. */
function runner(phase: number, amount = 1): readonly THREE.Matrix4[] {
  const rest = restOf('m3'), undo = undoOf(rest), clip = strideOf('m', still.weak);
  const world = stand(poseOf({ ...still, speed: 3.9, walked: (phase + 0.25) * clip }, 'm', makePose()), rest, still, groundOf(undo));
  bendLegs(world, 0, 1 + 0.45 * (1 - amount), 0, { phase, step: STEP, amount, rest: undo.map((one) => one.clone().invert()) });
  return world;
}
const at = (world: readonly THREE.Matrix4[], name: string) => new THREE.Vector3().setFromMatrixPosition(world[J(name)]!);

describe('the running body of the player', () => {
  it('puts the left foot down first in the recorded walk as well, so that walking turns into running', () => {
    const clip = strideOf('m', still.weak), rest = restOf('m3'), ground = groundOf(undoOf(rest));
    const world = stand(poseOf({ ...still, speed: 1.9, walked: 0.25 * clip }, 'm', makePose()), rest, still, ground);
    expect(at(world, 'L_Foot').z).toBeLessThan(at(world, 'R_Foot').z - 0.3);
  });

  it('keeps a foot where it came down until it leaves the ground', () => {
    for (let phase = 0.01; phase < RUNNING.stands - 0.01; phase += 0.01) {
      const a = runFoot(phase, STEP), b = runFoot(phase + 0.01, STEP);
      expect(b.back - a.back).toBeCloseTo(0.01 * 2 * STEP, 6);
      expect(a.up).toBeLessThan(RUNNING.heel + 1e-9);
    }
  });

  it('never jumps, bends the knees forward and lifts the heel behind', () => {
    let before = runner(0), highest = 0;
    for (let i = 1; i <= 120; i++) {
      const phase = i / 120, now = runner(phase);
      for (const side of ['L', 'R']) {
        const foot = at(now, `${side}_Foot`), knee = at(now, `${side}_Calf`), hip = at(now, `${side}_Thigh`);
        expect(foot.distanceTo(at(before, `${side}_Foot`)), `${side} ${phase}`).toBeLessThan(0.075);
        expect(at(now, `${side}_Toe0`).y, `${side} ${phase}`).toBeGreaterThan(-0.05);
        // In front of the line from the hip to the foot.
        const line = hip.clone().lerp(foot, (hip.y - knee.y) / Math.max(0.05, hip.y - foot.y));
        if (foot.y < 0.3) expect(knee.z - line.z, `${side} ${phase}`).toBeLessThan(0.03);
        highest = Math.max(highest, foot.y);
      }
      before = now;
    }
    expect(highest).toBeGreaterThan(0.35);
    expect(highest).toBeLessThan(0.7);
  });

  it('keeps every bone as long as it is, at any mix of walking and running', () => {
    const rest = restOf('m3');
    for (const amount of [0, 0.3, 0.7, 1]) for (let phase = 0; phase < 1; phase += 0.07) {
      const world = runner(phase, amount);
      for (const name of ['L_Calf', 'R_Calf', 'L_Foot', 'R_Foot', 'Head', 'L_Hand']) {
        const j = J(name), [x, y, z] = rest[j]!;
        expect(at(world, name).distanceTo(at(world, JOINTS[PARENTS[j]!]!)), `${name} ${amount} ${phase}`).toBeCloseTo(Math.hypot(x!, y!, z!), 2);
      }
      for (const one of world) expect(one.determinant()).toBeCloseTo(1, 2);
    }
  });

  it('leans into it', () => {
    expect(at(runner(0.2), 'Neck').z).toBeLessThan(at(runner(0.2, 0), 'Neck').z - 0.04);
  });
});
