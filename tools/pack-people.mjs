/**
 * Turns people and movements of the Microsoft Rocketbox library (see docs/ASSET_CATALOG.md) into the small files the game loads.
 * Run: node tools/pack-people.mjs, then python tools/pack-people.py. The originals lie in assets-source/people and assets-source/moves.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
globalThis.window = globalThis;
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) };
const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');

export const PEOPLE = { f1: 'Female_Adult_04', f2: 'Female_Adult_07', f3: 'Female_Adult_09', f4: 'Female_Adult_14', m1: 'Male_Adult_03', m2: 'Male_Adult_05', m3: 'Male_Adult_07', m4: 'Male_Adult_12' };
/** Movements, each taken from a woman and from a man. */
const MOVES = { walk: 'walk_neutral', slow: 'walk_slow_01', hurt: ['walk_injured', 'walk_bruised'], idle: 'idle_neutral_01', breathe: 'idle_breathe_02', look: 'idle_look_around_01', cough: 'idle_cough_01', search: 'crouch_gestic', sit: 'sit_chair_breathe_01', sitcough: 'sit_chair_idle_cough', sitlook: 'sit_chair_idle_look_around', ask: 'gestic_talk_sad_01', listen: 'gestic_listen_sad_01' };
/** Longer movements are cut here, and their end flows back into their beginning. */
const LONGEST = 11, FLOW = 0.7;
const RATE = 15, FAR = 1500;
/** The bones that stay. The others move with the nearest one of these above them. */
const both = (names) => ['L', 'R'].flatMap((side) => names.map((name) => `${side}_${name}`));
const JOINTS = ['', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'MJaw', ...both(['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger2']), ...both(['Thigh', 'Calf', 'Foot', 'Toe0'])];
const jointOf = (name) => JOINTS.indexOf(name.replace(/^Bip01_?/, '').replace(/^([LR])_Finger[1-4]$/, '$1_Finger2'));
function keptAbove(bone) { for (let b = bone; b?.isBone; b = b.parent) { const j = jointOf(b.name); if (j >= 0) return j; } return 0; }

const chunks = [], round = (v, n = 1e4) => Math.round(v * n) / n;
/** The same order as in tools/pack-models.mjs. */
function store(array, width) {
  const count = array.length / width, size = array.BYTES_PER_ELEMENT, bytes = Buffer.alloc(array.length * size);
  for (let k = 0; k < width; k++) for (let i = 0, last = 0; i < count; i++) {
    const value = array[i * width + k], step = value - last;
    for (let b = 0; b < size; b++) bytes[(k * size + b) * count + i] = (step >> (8 * b)) & 255;
    last = value;
  }
  chunks.push(bytes);
}
function load(file) {
  const all = readFileSync(file), group = new FBXLoader().parse(all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength), '');
  group.updateMatrixWorld(true);
  return group;
}
/** In the game people look along negative Z, in metres. */
const INTO = new THREE.Matrix4().makeRotationY(Math.PI).scale(new THREE.Vector3(0.01, 0.01, 0.01));
const bonesOf = (group) => { const found = []; group.traverse((o) => { if (o.isBone) { const j = jointOf(o.name); if (j >= 0 && !found[j]) found[j] = o; } }); return found; };
/** Place of every joint as seen from the one above it. */
function locals(bones, parents) {
  const world = bones.map((bone) => { const m = INTO.clone().multiply(bone.matrixWorld), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); return new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)); });
  return world.map((m, i) => { const l = parents[i] < 0 ? m : world[parents[i]].clone().invert().multiply(m), p = new THREE.Vector3(), q = new THREE.Quaternion(); l.decompose(p, q, new THREE.Vector3()); return { p, q }; });
}

/** A mask stretched over nose and chin. Rays from inside the head find the face, and cloth goes straight over every hollow. */
function mask(head, bones) {
  const jaw = JOINTS.indexOf('MJaw'), brain = JOINTS.indexOf('Head');
  const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(head), 3)), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const at = (name) => new THREE.Vector3().setFromMatrixPosition(INTO.clone().multiply(name.matrixWorld));
  const nose = at(bones.nose), eye = at(bones.eye), axis = eye.z + 0.095, ray = new THREE.Raycaster();
  const reach = (a, y) => { ray.set(new THREE.Vector3(0, y, axis), new THREE.Vector3(Math.sin(a), 0, -Math.cos(a))); ray.far = 0.2; return ray.intersectObject(mesh).at(-1)?.distance ?? NaN; };
  let chin = nose.y - 0.03;
  const front = reach(0, chin);
  while (chin > nose.y - 0.1 && reach(0, chin - 0.002) > front * 0.86) chin -= 0.002;
  const top = nose.y + (eye.y - nose.y) * 0.5, W = 32, H = 20, WIDE = 1.12, position = [], index = [], weight = [];
  const rows = [];
  for (let i = 0; i <= W; i++) {
    const s = (i / W) * 2 - 1, a = s * WIDE, e = Math.abs(s) ** 1.6, high = top - e * (top - nose.y + 0.012), low = chin - 0.003 + e * 0.028, line = [];
    for (let k = 0; k <= H; k++) { const y = high + (low - high) * (k / H); line.push([y, reach(a, y)]); }
    for (let k = 0; k <= H; k++) if (!(line[k][1] > 0.04)) line[k][1] = (line.slice(0, k).findLast((p) => p[1] > 0.04) ?? line.find((p) => p[1] > 0.04) ?? [0, 0.09])[1];
    // Straight from peak to peak.
    const hull = line.map(([y, r], k) => { let best = r; for (let u = 0; u < k; u++) for (let v = k + 1; v <= H; v++) best = Math.max(best, line[u][1] + ((line[v][1] - line[u][1]) * (y - line[u][0])) / (line[v][0] - line[u][0])); return best; });
    rows.push({ a, line, hull });
  }
  for (let pass = 0; pass < 3; pass++) { const old = rows.map((r) => [...r.hull]); rows.forEach((r, i) => { r.hull = r.hull.map((v, k) => Math.max(r.line[k][1], (v * 2 + old[Math.max(0, i - 1)][k] + old[Math.min(W, i + 1)][k]) / 4)); }); }
  rows.forEach(({ a, line, hull }, i) => hull.forEach((r, k) => {
    const edge = Math.min(k, H - k, i, W - i) / 2, fold = 0.0016 * (((k / H) * 4) % 1) * Math.min(1, edge), R = r + 0.0024 + 0.0034 * Math.min(1, edge) + fold;
    position.push(Math.sin(a) * R, line[k][0], axis - Math.cos(a) * R); weight.push(k / H * 0.35);
    if (i < W && k < H) { const n = i * (H + 1) + k; index.push(n, n + H + 1, n + 1, n + 1, n + H + 1, n + H + 2); }
  }));
  // Elastic bands to the ears.
  const ear = 1.72;
  for (const side of [-1, 1]) for (const k of [1, H - 1]) {
    const from = rows[side < 0 ? 0 : W], y0 = from.line[k][0], y1 = nose.y + (k === 1 ? 0.018 : -0.006), base = position.length / 3, N = 8;
    for (let n = 0; n <= N; n++) {
      const t = n / N, a = side * (WIDE + (ear - WIDE) * t), y = y0 + (y1 - y0) * t; let r = Math.max(reach(a, y) || 0, 0.055); if (r > 0.095) r = 0.08;
      for (const d of [0.0016, -0.0016]) { position.push(Math.sin(a) * (r + 0.0025), y + d, axis - Math.cos(a) * (r + 0.0025)); weight.push(0); }
      if (n < N) { const b = base + n * 2; index.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3)); g.setIndex(index); g.computeVertexNormals();
  return { position, normal: [...g.getAttribute('normal').array], uv: position.flatMap((_, i) => (i % 3 ? [] : [0, 0])), index, joint: weight.flatMap(() => [brain, jaw, 0, 0]), weight: weight.flatMap((w) => [1 - w, w, 0, 0]), console: [round(nose.y), round(chin), round(eye.y)] };
}

await MeshoptSimplifier.ready;
let parents = null;
const people = {};
for (const [id, name] of Object.entries(PEOPLE)) {
  const file = `assets-source/people/${name}/${name}_facial.fbx`;
  if (!existsSync(file)) { console.log(id, 'is missing'); continue; }
  const group = load(file), bones = bonesOf(group);
  parents ??= bones.map((bone, i) => (i ? keptAbove(bone.parent) : -1));
  let skin; group.traverse((o) => { if (o.isSkinnedMesh) skin = o; });
  const special = {}; group.traverse((o) => { if (o.name === 'Bip01_MNose') special.nose = o; if (o.name === 'Bip01_LEye') special.eye = o; });
  const g = skin.geometry, to = skin.skeleton.bones.map(keptAbove), matrix = INTO.clone().multiply(skin.matrixWorld), turn = new THREE.Matrix3().getNormalMatrix(matrix), v = new THREE.Vector3();
  const parts = [0, 1].map(() => ({ position: [], normal: [], uv: [], joint: [], weight: [], index: [] })), known = new Map(), head = [];
  for (const { start, count, materialIndex } of g.groups) for (let i = start; i < start + count; i++) {
    const kind = skin.material[materialIndex].name.split('_').at(-1), part = parts[kind === 'opacity' ? 1 : 0];
    const p = v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(matrix).toArray();
    if (kind === 'head') head.push(...p);
    const n = v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(turn).normalize().toArray();
    // Body on the left half of one picture, head on the right.
    let [x, y] = [g.attributes.uv.getX(i), 1 - g.attributes.uv.getY(i)];
    if (x < -0.01 || x > 1.01 || y < -0.01 || y > 1.01) { x -= Math.floor(x); y -= Math.floor(y); }
    if (kind !== 'opacity') x = Math.min(0.999, Math.max(0.001, x)) / 2 + (kind === 'head' ? 0.5 : 0);
    const sum = new Map();
    for (let k = 0; k < 4; k++) { const w = g.attributes.skinWeight.getComponent(i, k); if (w > 0) { const j = to[g.attributes.skinIndex.getComponent(i, k)]; sum.set(j, (sum.get(j) ?? 0) + w); } }
    const own = [...sum].sort((a, b) => b[1] - a[1]); while (own.length < 4) own.push([0, 0]);
    const key = [kind === 'opacity', ...p.map((c) => round(c, 1e5)), ...n.map((c) => round(c, 50)), round(x), round(y)].join();
    let at = known.get(key);
    if (at === undefined) {
      known.set(key, at = part.position.length / 3);
      part.position.push(...p); part.normal.push(...n); part.uv.push(x, y); part.joint.push(...own.map(([j]) => j)); part.weight.push(...own.map(([, w]) => w));
    }
    part.index.push(at);
  }
  parts.push(mask(head, special));
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (const p of parts) p.position.forEach((c, i) => { min[i % 3] = Math.min(min[i % 3], c); max[i % 3] = Math.max(max[i % 3], c); });
  const levels = [0, 1].map((level) => parts.map((b, which) => {
    const position = new Float32Array(b.position), n = position.length / 3, attributes = new Float32Array(n * 5);
    for (let i = 0; i < n; i++) attributes.set([b.normal[i * 3], b.normal[i * 3 + 1], b.normal[i * 3 + 2], b.uv[i * 2], b.uv[i * 2 + 1]], i * 5);
    let index = new Uint32Array(b.index);
    if (level) [index] = MeshoptSimplifier.simplifyWithAttributes(index, position, 3, attributes, 5, [0.3, 0.3, 0.3, 1, 1], null, Math.min(index.length, [FAR, 260, 60][which] * 3), 0.1, ['Prune']);
    const map = new Map(), order = [], packed = Uint16Array.from(index, (i) => { if (!map.has(i)) { map.set(i, order.length); order.push(i); } return map.get(i); });
    const P = new Int16Array(order.length * 3), N = new Int8Array(order.length * 3), U = new Uint16Array(order.length * 2), J = new Int8Array(order.length * 4), S = new Int8Array(order.length * 4);
    order.forEach((i, o) => {
      for (let k = 0; k < 3; k++) { P[o * 3 + k] = Math.round(((position[i * 3 + k] - min[k]) / (max[k] - min[k])) * 65534 - 32767); N[o * 3 + k] = Math.round(b.normal[i * 3 + k] * 127); }
      for (let k = 0; k < 2; k++) U[o * 2 + k] = Math.round(b.uv[i * 2 + k] * 65535);
      // Together exactly 127, or the body would shrink a little.
      const total = b.weight.slice(i * 4, i * 4 + 4).reduce((a, w) => a + w, 0), w = [0, 1, 2, 3].map((k) => Math.round((b.weight[i * 4 + k] / total) * 127)); w[0] += 127 - w[0] - w[1] - w[2] - w[3];
      for (let k = 0; k < 4; k++) { J[o * 4 + k] = b.joint[i * 4 + k]; S[o * 4 + k] = w[k]; }
    });
    store(P, 3); store(N, 3); store(U, 2); store(J, 4); store(S, 4); store(packed, 1);
    return [order.length, packed.length];
  }));
  people[id] = { min: min.map((c) => round(c)), max: max.map((c) => round(c)), rest: locals(bones, parents).map(({ p, q }) => [...p.toArray(), ...q.toArray()].map((c) => round(c, 1e6))), levels };
  console.log(id, name, 'height', people[id].max[1], 'triangles', levels.map((l) => l.map(([, c]) => c / 3).join('+')).join(' / '), 'nose, chin, eye', parts[2].console.join(' '));
}
const shapes = gzipSync(Buffer.concat(chunks.splice(0)), { level: 9 });

/** Turns one part of the body around a point, with everything that hangs on it. */
function turnAt(world, parents, joint, turn, keep = []) {
  const at = new THREE.Vector3().setFromMatrixPosition(world[joint]), m = new THREE.Matrix4().makeTranslation(at).multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn)).multiply(new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z));
  const under = (j) => { for (; j >= 0; j = parents[j]) if (j === joint) return true; return false; };
  world.forEach((w, j) => { if (under(j) && !keep.includes(j)) w.premultiply(m); });
}
const place = (m) => new THREE.Vector3().setFromMatrixPosition(m);
/** Brings a hand or a foot to a place by bending the joint between. */
function reachTo(world, parents, [a, b, c], target, towards, flat) {
  const A = place(world[a]), up = place(world[b]).distanceTo(A), low = place(world[c]).distanceTo(place(world[b])), way = target.clone().sub(A), far = Math.min(way.length(), (up + low) * 0.995), dir = way.normalize();
  const along = (up * up + far * far - low * low) / (2 * far), out = Math.sqrt(Math.max(0, up * up - along * along)), side = towards.clone().addScaledVector(dir, -towards.dot(dir)).normalize();
  const knee = A.clone().addScaledVector(dir, along).addScaledVector(side, out), end = A.clone().addScaledVector(dir, far), old = flat ? world.map((m) => m.clone()) : null;
  turnAt(world, parents, a, new THREE.Quaternion().setFromUnitVectors(place(world[b]).sub(A).normalize(), knee.clone().sub(A).normalize()));
  turnAt(world, parents, b, new THREE.Quaternion().setFromUnitVectors(place(world[c]).sub(knee).normalize(), end.clone().sub(knee).normalize()));
  // The sole stays flat.
  if (flat) { const shift = place(world[c]).sub(place(old[c])); for (const j of [c, c + 1]) world[j].copy(old[j]).premultiply(new THREE.Matrix4().makeTranslation(shift)); }
}
/** There are no chairs in the street: the same people on the ground, knees up and hands on them. */
const quiet = {};
function sitDown(world, parents, who) {
  const J = (name) => JOINTS.indexOf(name), drop = 0.105 - place(world[0]).y;
  for (const m of world) m.premultiply(new THREE.Matrix4().makeTranslation(0, drop, 0));
  const soles = world.map((m) => m.clone());
  // Leaning on what is behind them.
  turnAt(world, parents, 0, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.16));
  quiet[who] ??= world.map(place);
  for (const [side, s] of [['L', -1], ['R', 1]]) {
    const foot = [J(`${side}_Thigh`), J(`${side}_Calf`), J(`${side}_Foot`)], near = s < 0 ? -0.47 : -0.4;
    // Shoes flat on the ground, however they stood before a chair.
    for (const j of [foot[2], foot[2] + 1]) { const at = place(world[j]); world[j].copy(soles[j]).setPosition(at); }
    const toe = place(soles[foot[2] + 1]).sub(place(soles[foot[2]])); world[foot[2] + 1].setPosition(place(world[foot[2]]).add(toe));
    reachTo(world, parents, foot, new THREE.Vector3(s * 0.12, place(soles[foot[2]]).y - drop, near), new THREE.Vector3(s * 0.22, 1, -0.4), true);
    const arm = [J(`${side}_UpperArm`), J(`${side}_Forearm`), J(`${side}_Hand`)], hand = place(world[arm[2]]), free = THREE.MathUtils.smoothstep(hand.distanceTo(quiet[who][arm[2]]), 0.06, 0.3);
    const knee = place(world[foot[1]]), rest = new THREE.Vector3(knee.x - s * 0.01, knee.y + 0.075, knee.z + 0.05);
    if (free < 1) {
      reachTo(world, parents, arm, rest.lerp(hand, free), new THREE.Vector3(s * 0.9, -0.55, 0.35), false);
      // The fingers hang over the knee.
      const now = place(world[arm[2] + 1]).sub(place(world[arm[2]])).normalize(), hang = new THREE.Quaternion().setFromUnitVectors(now, new THREE.Vector3(-s * 0.15, -0.55, -0.82).normalize());
      turnAt(world, parents, arm[2], new THREE.Quaternion().slerp(hang, 1 - free));
    }
  }
}

const clips = {};
for (const who of ['f', 'm']) for (const [id, names] of Object.entries(MOVES)) {
  const move = [names].flat().find((name) => existsSync(`assets-source/moves/${who}_${name}.fbx`));
  if (!move) throw new Error(`No movement ${who} ${id}`);
  const group = load(`assets-source/moves/${who}_${move}.fbx`), bones = bonesOf(group), clip = group.animations.sort((a, b) => b.tracks.length - a.tracks.length)[0], mixer = new THREE.AnimationMixer(group), walks = /walk/.test(move);
  const lacks = JOINTS.filter((_, i) => !bones[i]);
  if (lacks.length) throw new Error(`${who} ${move} lacks ${lacks}`);
  mixer.clipAction(clip).play();
  const sample = (time) => { mixer.setTime(Math.min(clip.duration - 1e-4, time)); group.updateMatrixWorld(true); return locals(bones, parents); };
  // Walks move on. In the game the person does that, and the feet follow.
  const [from, to] = [sample(0)[0].p, sample(clip.duration)[0].p], strides = move === 'walk_bruised' && who === 'm' ? 2 : 1, gone = to.clone().sub(from).divideScalar(clip.duration);
  const length = Math.min(clip.duration / strides, walks ? 99 : LONGEST), cut = !walks && length < clip.duration, frames = Math.round(length * RATE * (walks ? 1.6 : 1));
  const shot = (time) => {
    const all = sample(time);
    if (walks) all[0].p.addScaledVector(gone, -time).sub(new THREE.Vector3(from.x, 0, from.z));
    if (!id.startsWith('sit')) return all;
    const world = []; all.forEach(({ p, q }, j) => { const m = new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)); world[j] = parents[j] < 0 ? m : world[parents[j]].clone().multiply(m); });
    sitDown(world, parents, who);
    return world.map((m, j) => { const l = parents[j] < 0 ? m : world[parents[j]].clone().invert().multiply(m), p = new THREE.Vector3(), q = new THREE.Quaternion(); l.decompose(p, q, new THREE.Vector3()); return { p, q }; });
  };
  const first = shot(0), turns = new Int16Array(frames * JOINTS.length * 4), hips = new Int16Array(frames * 3), last = JOINTS.map(() => new THREE.Quaternion());
  for (let f = 0; f < frames; f++) {
    const time = (f / frames) * length, back = cut ? THREE.MathUtils.smoothstep(time, length - FLOW, length) : 0;
    shot(time).forEach(({ p, q }, j) => {
      q.slerp(first[j].q, back);
      if (q.dot(last[j]) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      last[j].copy(q); q.toArray().forEach((c, k) => { turns[(f * JOINTS.length + j) * 4 + k] = Math.round(c * 32767); });
      if (!j) p.lerp(first[0].p, back).toArray().forEach((c, k) => { hips[f * 3 + k] = Math.round(c * 10000); });
    });
  }
  store(turns, JOINTS.length * 4); store(hips, 3);
  clips[`${who}-${id}`] = { frames, seconds: round(length), ...(walks && { stride: round(Math.hypot(gone.x, gone.z) * length) }) };
  console.log(who, id.padEnd(9), length.toFixed(2), 's', frames, 'hips', [...hips.slice(0, 3)].map((c) => c / 1e4).join(' '), clips[`${who}-${id}`].stride ?? '');
}
const moves = gzipSync(Buffer.concat(chunks), { level: 9 });
writeFileSync('public/world/people.mesh', shapes);
writeFileSync('public/world/people.moves', moves);
writeFileSync('src/people/people.json', JSON.stringify({ joints: JOINTS, parents, people, clips }));
console.log('shapes', (shapes.length / 1e6).toFixed(2), 'MB, movements', (moves.length / 1e6).toFixed(2), 'MB');
