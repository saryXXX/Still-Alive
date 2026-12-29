import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import type { HandAt } from '../items/folding';
import type { Play } from './Fingers';
import { grasp } from './Hand';
import { THUMB, mix, type Pose } from './skeleton';

/** Where the right elbow is for the eyes. The left one is its mirror image. */
export const ELBOW: Vec3 = [0.3, -0.4, -0.06];

/** The same hand with its fingers more open: by about 25 degrees at every joint for 1. */
export const eased = (pose: Pose, much: number): Pose => (much <= 0 ? pose : { ...pose, bend: pose.bend.map((v, i) => (i < THUMB ? (i % 4 ? v - Math.min(v * 0.55, 0.45) * much : v) : i > THUMB + 2 ? v * (1 - 0.6 * much) : i === THUMB ? v * (1 - 0.3 * much) : v)) });

/** How one hand is turned and closed for its work. `to` is where it is for the eyes, and `turn` how the bench is turned for them. */
export function holding(hand: HandAt, left: boolean, to: THREE.Vector3, turn: THREE.Quaternion): { turn: THREE.Quaternion; hold: Pose; play: Play } {
  if (hand.mix) {
    const [from, until, share] = hand.mix, a = holding(from, left, to, turn), b = holding(until, left, to, turn);
    // It lets go before it takes hold of the next thing.
    return { turn: a.turn.slerp(b.turn, share), hold: eased(mix(a.hold, b.hold, share), Math.sin(Math.PI * share)), play: { loose: (a.play.loose ?? 0) * (1 - share) + (b.play.loose ?? 0) * share } };
  }
  const { grip, hold } = hand, side = left ? -1 : 1, flat = turn.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.14, side * 0.2, side * -0.06)));
  /** Closed around something long, and turned around it until the forearm comes straight from the elbow. */
  const around = (long: THREE.Vector3, pose: Pose): THREE.Quaternion => {
    const along = long.clone().normalize().applyQuaternion(turn), back = new THREE.Vector3(side * ELBOW[0], ELBOW[1], ELBOW[2]).sub(to);
    back.addScaledVector(along, -back.dot(along)).normalize();
    const arm = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion().fromArray(pose.turn));
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along.clone().cross(back), along, back))
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(side * arm.x, arm.z)));
  };
  if (hold) {
    const { as, size, along, turn: exact } = hold, pose = grasp(as, size);
    return { turn: exact ? turn.clone().multiply(exact) : along ? around(along, pose) : flat, hold: pose, play: hold };
  }
  // Thumbs towards each other.
  const fist = grasp('haft', 0.0135);
  if (grip > 0) flat.slerp(around(new THREE.Vector3(-side, 0.35, 0), fist), grip);
  return { turn: flat, hold: mix(grasp('reach'), fist, grip), play: { loose: Math.max(0, 1 - 1.6 * grip) } };
}
