import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Fingers, type Play } from '../src/world/meals/Fingers';
import { grasp } from '../src/world/meals/Hand';
import { LIMITS, THUMB, readHand, type Pose } from '../src/world/meals/skeleton';
import { handFile } from './handFile';

const wrist = readHand(handFile()).rest[0]!, still = new THREE.Vector3(0.1, -0.2, -0.4), straight = new THREE.Quaternion();
/** The joints that close a finger. */
const CURLS = Array.from({ length: 21 }, (_, i) => i).filter((i) => (i < THUMB ? i % 4 : i >= THUMB + 3));
function film(goal: (t: number) => Pose, play: Play, seconds: number, at: (t: number) => THREE.Vector3 = () => still, fps = 60): Pose[] {
  const fingers = new Fingers(1);
  return Array.from({ length: Math.round(seconds * fps) }, (_, i) => fingers.step(goal(i / fps), i ? 1 / fps : 0, at(i / fps), straight, false, play, wrist));
}
const range = (list: readonly number[]) => Math.max(...list) - Math.min(...list);

it('every finger moves by itself while something is held, and never into it', () => {
  for (const play of [{}, { slack: 1 }] as Play[]) for (const [name, size] of [['haft', 0.0135], ['round', 0.036], ['square', 0.031], ['pinch', 0.014], ['ball', 0.034]] as const) {
    const goal = grasp(name, size), poses = film(() => goal, play, 12);
    for (const { bend, at, turn } of poses) {
      expect([at, turn]).toEqual([goal.at, goal.turn]);
      for (const i of CURLS) expect(bend[i]!, `${name} ${i}`).toBeLessThanOrEqual(goal.bend[i]! + 1e-9);
    }
    // Slack fingers are nearly straight already.
    if (play.slack) continue;
    for (let f = 0; f < 4; f++) expect(range(poses.map(({ bend }) => bend[f * 4 + 2]!)), `${name}, finger ${f}`).toBeGreaterThan(0.15);
    // Not all at once: at some moment one finger is off while its neighbour holds.
    expect(Math.max(...poses.map(({ bend }) => Math.abs((bend[2]! - goal.bend[2]!) - (bend[14]! - goal.bend[14]!))))).toBeGreaterThan(0.1);
  }
});

it('a hand closes from the first finger to the last, and arrives', () => {
  const open = grasp('reach'), closed = grasp('fist'), share = (pose: Pose, f: number) => (pose.bend[f * 4 + 2]! - open.bend[f * 4 + 2]!) / (closed.bend[f * 4 + 2]! - open.bend[f * 4 + 2]!);
  const poses = film((t) => (t < 0.1 ? open : closed), {}, 0.6), middle = poses[Math.round(0.16 * 60)]!;
  for (let f = 1; f < 4; f++) expect(share(middle, f)).toBeLessThan(share(middle, f - 1));
  for (let f = 0; f < 4; f++) expect(share(poses[Math.round(0.5 * 60)]!, f)).toBeGreaterThan(0.9);
});

it('an empty hand trails behind its movement, and gives at the wrist', () => {
  const goal = grasp('reach'), rest = film(() => goal, { loose: 1 }, 1), swung = film(() => goal, { loose: 1 }, 1, (t) => new THREE.Vector3(0, 0.15 * Math.sin(t * 8), -0.4));
  const off = swung.map(({ bend }, i) => bend[2]! - rest[i]!.bend[2]!);
  expect(range(off)).toBeGreaterThan(0.15);
  expect(Math.max(...swung.map(({ turn }) => new THREE.Quaternion().fromArray(turn).angleTo(new THREE.Quaternion().fromArray(goal.turn))))).toBeGreaterThan(0.1);
});

it('stays within what a hand can do, without jumps, at every speed of the pictures', () => {
  for (const fps of [15, 30, 60, 144]) for (const play of [{}, { loose: 1 }, { walk: 0.3, loose: 0.25 }, { rub: 2 }] as Play[]) {
    const poses = film((t) => (t % 1 < 0.5 ? grasp('reach') : grasp('haft', 0.0135)), play, 4, (t) => new THREE.Vector3(Math.sin(t * 9) * 0.2, Math.cos(t * 7) * 0.2, -0.4), fps);
    poses.forEach(({ bend }, n) => bend.forEach((v, i) => {
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(LIMITS[i]![0] - 0.06);
      expect(v).toBeLessThanOrEqual(LIMITS[i]![1] + 0.06);
      if (n) expect(Math.abs(v - poses[n - 1]!.bend[i]!), `${fps} pictures, joint ${i}`).toBeLessThan(fps === 15 ? 1.6 : 26 / fps);
    }));
  }
});
