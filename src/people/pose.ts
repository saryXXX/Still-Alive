import * as THREE from 'three';
import { RUNNING as R } from '../balance/movement';
import { clipOf, JOINTS, PARENTS, type Clip, type ClipName } from './bodies';
import type { Voice } from './Person';

/** What the body is doing, each from 0 to 1 and free to mix. */
export interface Motion {
  /** Metres per second, and metres walked so far. */
  speed: number; walked: number;
  weak: number;
  sit: number; ask: number; search: number; cough: number; speak: number;
  /** Seconds since the last cough began. */
  sinceCough: number;
  /** Turn of the head towards something, in radians. */
  look: number; nod: number;
  /** Seconds, different for everybody. */
  time: number;
}

const COUNT = JOINTS.length, J = (name: string) => JOINTS.indexOf(name);
const CHEST = J('Spine1'), NECK = J('Neck'), HEAD = J('Head'), JAW = J('MJaw'), LEFT_LEG = J('L_Thigh');
/** Coughing moves the back, the head and the arms, never the legs. */
const UPPER = JOINTS.map((_, i) => (i >= J('Spine') && i < LEFT_LEG ? 1 : 0));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Turns of all joints as seen from the one above, and the place of the hips. */
export interface Pose { turns: Float32Array; hips: Float32Array; }
export const makePose = (): Pose => ({ turns: new Float32Array(COUNT * 4), hips: new Float32Array(3) });

/** A movement at some moment, between two of its pictures. Its end leads into its beginning. */
export function sample({ frames, seconds, turns, hips }: Clip, time: number, out: Pose): Pose {
  const at = (((time / seconds) % 1) + 1) % 1 * frames, a = Math.floor(at) % frames, b = (a + 1) % frames, t = at - Math.floor(at);
  for (let j = 0; j < COUNT; j++) {
    const p = (a * COUNT + j) * 4, q = (b * COUNT + j) * 4, o = j * 4;
    const sign = turns[p]! * turns[q]! + turns[p + 1]! * turns[q + 1]! + turns[p + 2]! * turns[q + 2]! + turns[p + 3]! * turns[q + 3]! < 0 ? -1 : 1;
    for (let k = 0; k < 4; k++) out.turns[o + k] = (turns[p + k]! * (1 - t) + turns[q + k]! * t * sign) / 32767;
  }
  for (let k = 0; k < 3; k++) out.hips[k] = (hips[a * 3 + k]! * (1 - t) + hips[b * 3 + k]! * t) / 10000;
  return out;
}

/** Moves a pose towards another one, for all joints or only for some. */
export function blend(into: Pose, other: Pose, share: number, only?: readonly number[]): void {
  if (share <= 0) return;
  for (let j = 0; j < COUNT; j++) {
    const t = share * (only ? only[j]! : 1), o = j * 4, a = into.turns, b = other.turns;
    if (!t) continue;
    const sign = a[o]! * b[o]! + a[o + 1]! * b[o + 1]! + a[o + 2]! * b[o + 2]! + a[o + 3]! * b[o + 3]! < 0 ? -1 : 1;
    let long = 0;
    for (let k = 0; k < 4; k++) { a[o + k] = a[o + k]! * (1 - t) + b[o + k]! * sign * t; long += a[o + k]! ** 2; }
    for (let k = 0, by = 1 / Math.sqrt(long || 1); k < 4; k++) a[o + k]! *= by;
  }
  if (!only) for (let k = 0; k < 3; k++) into.hips[k] = into.hips[k]! * (1 - share) + other.hips[k]! * share;
}

/** The walks around someone's strength: which two, and how far between them. */
function gait(voice: Voice, weak: number): { a: Clip; b: Clip; t: number; stride: number } {
  const w = clamp(weak, 0, 1) * 2, [from, to]: [ClipName, ClipName] = w < 1 ? ['walk', 'slow'] : ['slow', 'hurt'], a = clipOf(voice, from)!, b = clipOf(voice, to)!, t = w < 1 ? w : w - 1;
  return { a, b, t, stride: a.stride * (1 - t) + b.stride * t };
}
/** Metres of a full stride, two steps. */
export const strideOf = (voice: Voice, weak: number): number => gait(voice, weak).stride;

/** Calm things one after the other. All of them begin and end in the same pose. */
function calm(voice: Voice, names: readonly ClipName[], time: number, out: Pose): Pose {
  const clips = names.map((name) => clipOf(voice, name)!), round = clips.reduce((sum, clip) => sum + clip.seconds, 0);
  let left = time % round;
  for (const clip of clips) { if (left < clip.seconds) return sample(clip, left, out); left -= clip.seconds; }
  return sample(clips[0]!, 0, out);
}

const extra = makePose(), other = makePose(), third = makePose();
/** The whole body at this moment. */
export function poseOf(m: Motion, voice: Voice, out: Pose): Pose {
  calm(voice, ['idle', 'look', 'breathe'], m.time, out);
  if (m.ask > 0) {
    sample(clipOf(voice, 'listen')!, m.time, extra);
    // The talking hands belong to words.
    blend(extra, sample(clipOf(voice, 'ask')!, m.time, other), m.speak);
    blend(out, extra, m.ask);
  }
  if (m.search > 0) blend(out, sample(clipOf(voice, 'search')!, m.time, extra), m.search);
  if (m.sit > 0) blend(out, calm(voice, ['sit', 'sitlook'], m.time, extra), m.sit);
  const go = clamp(m.speed / 0.4, 0, 1) * (1 - m.sit) * (1 - m.search);
  if (go > 0) {
    // By the metres they have come, not by time: so the standing foot stays where it is.
    const { a, b, t, stride } = gait(voice, m.weak), phase = m.walked / stride;
    sample(a, phase * a.seconds, extra);
    blend(extra, sample(b, phase * b.seconds, other), t);
    blend(out, extra, go);
  }
  if (m.cough > 0) {
    // The hand is already on its way when the cough is heard.
    const into = 0.55 + m.sinceCough;
    sample(clipOf(voice, 'cough')!, Math.min(into, 3.6), extra);
    blend(extra, sample(clipOf(voice, 'sitcough')!, Math.min(into, 3.4), third), m.sit);
    blend(out, extra, m.cough, UPPER);
  }
  return out;
}

const turn = new THREE.Quaternion(), more = new THREE.Quaternion(), where = new THREE.Vector3(), full = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
/** How a body stands without any movement, turned around: what has to be undone before it can be moved. */
export function undoOf(rest: readonly (readonly number[])[]): THREE.Matrix4[] {
  const world: THREE.Matrix4[] = [];
  rest.forEach(([x, y, z, a, b, c, d], i) => { const m = new THREE.Matrix4().compose(where.set(x!, y!, z!), turn.set(a!, b!, c!, d!), full); world.push(PARENTS[i]! < 0 ? m : m.premultiply(world[PARENTS[i]!]!)); });
  return world.map((m) => m.clone().invert());
}

const world = JOINTS.map(() => new THREE.Matrix4()), about = new THREE.Matrix4();
const TOES = [J('L_Toe0'), J('R_Toe0')] as const;
/** Where every joint is, in metres around the feet. `ground` is how high the toes are when somebody just stands. */
export function stand(pose: Pose, rest: readonly (readonly number[])[], m: Pick<Motion, 'look' | 'nod' | 'weak' | 'speak' | 'time' | 'sit'>, ground: number): readonly THREE.Matrix4[] {
  for (let j = 0; j < COUNT; j++) {
    const [x, y, z] = rest[j]!, o = j * 4, parent = PARENTS[j]!;
    turn.set(pose.turns[o]!, pose.turns[o + 1]!, pose.turns[o + 2]!, pose.turns[o + 3]!).normalize();
    if (parent < 0) { world[j]!.compose(where.set(pose.hips[0]!, pose.hips[1]!, pose.hips[2]!), turn, full); continue; }
    world[j]!.compose(where.set(x!, y!, z!), turn, full).premultiply(world[parent]!);
    // On top of the movement: they look at somebody, hang their heads, and open their mouths.
    const aside = j === CHEST ? 0.18 : j === NECK ? 0.3 : j === HEAD ? 0.45 : 0, down = j === CHEST ? 0.13 * m.weak * (1 - m.sit) : j === NECK ? 0.12 * m.weak + m.nod * 0.4 : j === HEAD ? m.nod * 0.6 : j === JAW ? m.speak * (0.09 + 0.09 * Math.sin(m.time * 17) * Math.sin(m.time * 7.3)) : 0;
    if (!aside && !down) continue;
    where.setFromMatrixPosition(world[j]!);
    more.setFromAxisAngle(Y, clamp(m.look, -1.2, 1.2) * aside).multiply(turn.setFromAxisAngle(X, -down));
    about.makeRotationFromQuaternion(more);
    const { x: px, y: py, z: pz } = where;
    world[j]!.setPosition(0, 0, 0).premultiply(about).setPosition(px, py, pz);
  }
  // One foot is always on the ground, also halfway between two movements and with longer legs.
  const up = ground - Math.min(...TOES.map((j) => world[j]!.elements[13]!));
  for (const one of world) one.elements[13]! += up;
  return world;
}
const LEGS = ['L', 'R'].map((side) => ({ hip: J(`${side}_Thigh`), knee: J(`${side}_Calf`), foot: J(`${side}_Foot`), toe: J(`${side}_Toe0`) }));
const hipAt = new THREE.Vector3(), kneeAt = new THREE.Vector3(), footAt = new THREE.Vector3(), aim = new THREE.Vector3(), out = new THREE.Vector3(), was = new THREE.Vector3(), now = new THREE.Vector3();
/** Turns a joint around itself so that what pointed along `was` points along `now`, and puts it at `at`. */
function swing(joint: THREE.Matrix4, at: THREE.Vector3): void { joint.setPosition(0, 0, 0).premultiply(about.makeRotationFromQuaternion(turn.setFromUnitVectors(was.normalize(), now.normalize()))).setPosition(at); }
/** Somebody runs: `phase` in full strides, 0 when the left foot comes down, `step` the metres of one step, and `amount` how much of it mixes with the walk. `rest` is where every joint is at rest. */
export interface Running { phase: number; step: number; amount: number; rest: readonly THREE.Matrix4[]; }
/** Where a running foot is: metres behind the hips and above the ground, and how far the toes point down. */
export function runFoot(phase: number, step: number): { back: number; up: number; down: number } {
  const t = ((phase % 1) + 1) % 1, behind = R.stands * 2 * step - R.ahead;
  if (t < R.stands) {
    // On the ground it moves exactly as fast as the ground, then the heel comes up over the toes.
    const s = t / R.stands, off = Math.max(0, (s - 0.45) / 0.55) ** 2;
    return { back: -R.ahead + s * (behind + R.ahead), up: R.heel * off, down: 0.55 * off };
  }
  const u = (t - R.stands) / (1 - R.stands), v = 1 - u, rush = 0.75;
  return {
    back: behind * v * v * (1 + 2 * u) - R.ahead * u * u * (3 - 2 * u) + rush * (u * v * v - u * u * v),
    up: R.heel * v ** 3 + R.lift * Math.sin(Math.PI * u ** 0.72) ** 2,
    down: 0.55 * v ** 3 + 1.05 * Math.sin(Math.PI * Math.min(1, u / 0.75)) ** 2 - 0.2 * Math.sin(Math.PI * u) * u * u,
  };
}
const TORSO = JOINTS.map((_, i) => i >= J('Spine') && i < LEFT_LEG);
/** Leans the upper body forward and turns the shoulders against the hips. */
function leanInto(world: readonly THREE.Matrix4[], lean: number, twist: number): void {
  where.setFromMatrixPosition(world[J('Spine')]!);
  about.makeRotationFromQuaternion(more.setFromAxisAngle(X, -lean).multiply(turn.setFromAxisAngle(Y, twist))).setPosition(where).multiply(new THREE.Matrix4().makeTranslation(-where.x, -where.y, -where.z));
  world.forEach((one, j) => { if (TORSO[j]) one.premultiply(about); });
}
const ARMS = ['L', 'R'].map((side) => ({ from: J(`${side}_UpperArm`), all: ['UpperArm', 'Forearm', 'Hand', 'Finger2'].map((name) => J(`${side}_${name}`)) }));
/** Bends the back forward by `lean` radians while the arms go on hanging down. Says how far the head came down and ahead, in metres. */
export function bow(world: readonly THREE.Matrix4[], lean: number): { down: number; ahead: number } {
  if (lean <= 0) return { down: 0, ahead: 0 };
  const head = world[HEAD]!.elements, y = head[13]!, z = head[14]!;
  leanInto(world, lean, 0);
  for (const { from, all } of ARMS) {
    where.setFromMatrixPosition(world[from]!);
    about.makeRotationFromQuaternion(more.setFromAxisAngle(X, lean * 0.8)).setPosition(where).multiply(new THREE.Matrix4().makeTranslation(-where.x, -where.y, -where.z));
    for (const j of all) world[j]!.premultiply(about);
  }
  return { down: y - head[13]!, ahead: z - head[14]! };
}
/** Lowers the body by `low` metres while the feet stay on the ground: knees forward, as when crouching. `long` lengthens the steps, and `up` draws the feet up in a jump, and `ahead` puts them in front of the hips. The body faces -Z. */
export function bendLegs(world: readonly THREE.Matrix4[], low: number, long: number, up: number, running?: Running, ahead = 0): void {
  const run = running?.amount ? running : null, fast = run?.amount ?? 0;
  if (run) { low += R.low * fast; leanInto(world, R.lean * fast, R.twist * fast * Math.cos(2 * Math.PI * run.phase)); }
  const feet = LEGS.map(({ foot, toe }) => [world[foot]!.clone(), world[toe]!.clone()] as const);
  for (const one of world) one.elements[13]! -= low;
  LEGS.forEach(({ hip, knee, foot, toe }, i) => {
    hipAt.setFromMatrixPosition(world[hip]!); kneeAt.setFromMatrixPosition(world[knee]!); footAt.setFromMatrixPosition(world[foot]!);
    const thigh = hipAt.distanceTo(kneeAt), calf = kneeAt.distanceTo(footAt), [oldFoot, oldToe] = feet[i]!;
    aim.setFromMatrixPosition(oldFoot); aim.z = aim.z * long - ahead; aim.y += up;
    const legs = run && runFoot(run.phase + i / 2, run.step), restFoot = run?.rest[foot], turned = legs && turn.setFromAxisAngle(X, -legs.down).clone();
    if (legs && restFoot) aim.lerp(out.setFromMatrixPosition(restFoot).multiply(now.set(0.6, 1, 0)).add(now.set(0, legs.up + up, legs.back)), fast);
    const moved = aim.clone().sub(out.setFromMatrixPosition(oldFoot));
    const way = aim.clone().sub(hipAt), far = clamp(way.length(), Math.abs(thigh - calf) + 0.02, thigh + calf - 0.004);
    way.normalize();
    // The knee stays on the side where it was, or goes forward.
    out.copy(kneeAt).sub(hipAt).addScaledVector(Z, -0.25 - low); out.addScaledVector(way, -out.dot(way)).normalize();
    const along = (far * far + thigh * thigh - calf * calf) / (2 * far), high = Math.sqrt(Math.max(0, thigh * thigh - along * along));
    const newKnee = hipAt.clone().addScaledVector(way, along).addScaledVector(out, high), newFoot = hipAt.clone().addScaledVector(way, far);
    was.copy(kneeAt).sub(hipAt); now.copy(newKnee).sub(hipAt); swing(world[hip]!, hipAt);
    was.copy(footAt).sub(kneeAt); now.copy(newFoot).sub(newKnee); swing(world[knee]!, newKnee);
    world[foot]!.copy(oldFoot).setPosition(newFoot);
    const step = newFoot.clone().sub(aim);
    out.setFromMatrixPosition(oldToe).add(moved).add(step);
    world[toe]!.copy(oldToe).setPosition(out);
    if (!turned || !restFoot) return;
    // The running foot, turned around its ankle, with the toes that belong to it.
    const share = (joint: THREE.Matrix4, from: THREE.Matrix4) => { joint.decompose(was, more, now); more.slerp(turn.setFromRotationMatrix(from).premultiply(turned), fast); };
    const toes = out.clone();
    share(world[foot]!, restFoot); world[foot]!.compose(newFoot, more, full);
    const own = new THREE.Vector3().setFromMatrixPosition(run!.rest[toe]!).sub(was.setFromMatrixPosition(restFoot)).applyQuaternion(turned).add(newFoot);
    share(world[toe]!, run!.rest[toe]!); world[toe]!.compose(toes.lerp(own, fast), more, full);
  });
}
/** For the graphics card: how every joint has moved from its rest. */
export function applyPose(world: readonly THREE.Matrix4[], undo: readonly THREE.Matrix4[], out: readonly THREE.Matrix4[]): void {
  for (let j = 0; j < COUNT; j++) out[j]!.multiplyMatrices(world[j]!, undo[j]!);
}
/** Height of the toes at rest, from what undoes the rest. */
export const groundOf = (undo: readonly THREE.Matrix4[]): number => Math.min(...TOES.map((j) => where.setFromMatrixPosition(about.copy(undo[j]!).invert()).y));
