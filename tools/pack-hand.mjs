// Turns the free hand model (tools/hand/right.glb) into public/world/hand.mesh.
// It is made smoother, its flat cut at the wrist becomes the start of a forearm, and its loose bones become a skeleton.
// Usage: node tools/pack-hand.mjs
import fs from 'node:fs';
import * as THREE from 'three';

const file = fs.readFileSync(new URL('./hand/right.glb', import.meta.url));
const jsonLength = file.readUInt32LE(12), gltf = JSON.parse(file.subarray(20, 20 + jsonLength)), bin = file.subarray(28 + jsonLength);
const read = (index) => {
  const a = gltf.accessors[index], view = gltf.bufferViews[a.bufferView], Type = { 5126: Float32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
  const start = bin.byteOffset + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  return new Type(bin.buffer.slice(start, start + a.count * { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type] * Type.BYTES_PER_ELEMENT));
};
const { attributes, indices } = gltf.meshes[0].primitives[0];
const position = read(attributes.POSITION), joints = read(attributes.JOINTS_0), weights = read(attributes.WEIGHTS_0), index = read(indices);

// ---- skeleton: joints 0 to 24 as in the file, 25 is the forearm
const names = gltf.skins[0].joints.map((i) => gltf.nodes[i].name);
const parents = names.map((name, i) => (i === 0 ? -1 : /metacarpal/.test(name) ? 0 : i - 1));
const rest = gltf.skins[0].joints.map((i) => {
  const n = gltf.nodes[i];
  return n.matrix ? new THREE.Matrix4().fromArray(n.matrix) : new THREE.Matrix4().compose(new THREE.Vector3(...n.translation), new THREE.Quaternion(...n.rotation), new THREE.Vector3(1, 1, 1));
});
names.push('forearm'); parents.push(0); rest.push(rest[0].clone());
const ARM = 25, wristY = rest[0].elements[13];

// ---- one vertex for each place; the seams of the texture are not needed
let points = [];
const seen = new Map(), same = [];
for (let i = 0; i < position.length / 3; i++) {
  const at = [...position.subarray(i * 3, i * 3 + 3)], key = at.map((v) => v.toFixed(5)).join();
  if (!seen.has(key)) {
    const w = new Map();
    for (let k = 0; k < 4; k++) if (weights[i * 4 + k] > 0) w.set(joints[i * 4 + k], (w.get(joints[i * 4 + k]) ?? 0) + weights[i * 4 + k]);
    seen.set(key, points.length);
    points.push({ at, w });
  }
  same.push(seen.get(key));
}
let faces = [];
for (let i = 0; i < index.length; i += 3) {
  const face = [same[index[i]], same[index[i + 1]], same[index[i + 2]]];
  if (new Set(face).size === 3) faces.push(face);
}

// ---- open the flat end and carry its edge on as a forearm
const normalOf = ([a, b, c]) => new THREE.Vector3(...points[b].at).sub(new THREE.Vector3(...points[a].at)).cross(new THREE.Vector3(...points[c].at).sub(new THREE.Vector3(...points[a].at))).normalize();
const cap = faces.filter((face) => normalOf(face).y > 0.75 && face.every((v) => points[v].at[1] > 0.06));
faces = faces.filter((face) => !cap.includes(face));
const next = new Map(), edges = new Set(cap.flatMap(([a, b, c]) => [`${a} ${b}`, `${b} ${c}`, `${c} ${a}`]));
for (const edge of edges) { const [a, b] = edge.split(' ').map(Number); if (!edges.has(`${b} ${a}`)) next.set(a, b); }
let ring = [next.keys().next().value];
while (next.get(ring.at(-1)) !== ring[0]) { if (ring.length > next.size) throw new Error('The wrist has no single edge.'); ring.push(next.get(ring.at(-1))); }
if (ring.length !== next.size) throw new Error('The wrist has more than one edge.');
const middle = ring.reduce((m, v) => m.map((x, k) => x + points[v].at[k] / ring.length), [0, 0, 0]);
let last = ring;
for (const [y, wide] of [[0.088, 1], [0.102, 1.02], [0.122, 1.08], [0.15, 1.18], [0.185, 1.28]]) {
  const k = Math.min(1, (y - 0.078) / 0.03), round = 0.0275 * wide;
  const made = last.map((_, i) => {
    const from = points[ring[i]].at, dx = from[0] - middle[0], dz = from[2] - middle[2], long = Math.hypot(dx, dz);
    // From the shape of the wrist to a rounder arm.
    const r = long * wide * (1 - 0.5 * k) + round * 0.5 * k;
    points.push({ at: [middle[0] + (dx / long) * r, y + (from[1] - middle[1]) * (1 - k), middle[2] + (dz / long) * r], w: new Map([[0, 1]]) });
    return points.length - 1;
  });
  for (let i = 0; i < last.length; i++) { const j = (i + 1) % last.length; faces.push([last[i], last[j], made[i]], [last[j], made[j], made[i]]); }
  last = made;
}

// ---- Loop subdivision: every triangle becomes four, and the whole surface smoother
{
  const around = points.map(() => new Set()), sides = new Map(), key = (a, b) => (a < b ? `${a} ${b}` : `${b} ${a}`);
  for (const [a, b, c] of faces) for (const [p, q, r] of [[a, b, c], [b, c, a], [c, a, b]]) { around[p].add(q); around[q].add(p); if (!sides.has(key(p, q))) sides.set(key(p, q), []); sides.get(key(p, q)).push(r); }
  const open = new Set([...sides].filter(([, over]) => over.length === 1).flatMap(([k]) => k.split(' ').map(Number)));
  const sum = (list) => {
    const at = [0, 0, 0], w = new Map();
    for (const [v, share] of list) { points[v].at.forEach((x, k) => { at[k] += x * share; }); for (const [j, x] of points[v].w) w.set(j, (w.get(j) ?? 0) + x * share); }
    return { at, w };
  };
  const moved = points.map((point, v) => {
    if (open.has(v)) return point;
    const n = around[v].size, beta = n === 3 ? 3 / 16 : 3 / (8 * n);
    return sum([[v, 1 - n * beta], ...[...around[v]].map((other) => [other, beta])]);
  });
  const mids = new Map();
  for (const [k, over] of sides) {
    const [a, b] = k.split(' ').map(Number);
    mids.set(k, moved.length);
    moved.push(over.length === 2 ? sum([[a, 0.375], [b, 0.375], [over[0], 0.125], [over[1], 0.125]]) : sum([[a, 0.5], [b, 0.5]]));
  }
  faces = faces.flatMap(([a, b, c]) => { const [x, y, z] = [mids.get(key(a, b)), mids.get(key(b, c)), mids.get(key(c, a))]; return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]]; });
  points = moved;
}

// ---- the wrist bends over four centimetres instead of at a line
const smooth = (t) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
for (const { at, w } of points) {
  const arm = smooth((at[1] - (wristY - 0.014)) / 0.036);
  if (!arm) continue;
  for (const [j, x] of w) w.set(j, x * (1 - arm));
  w.set(ARM, arm);
}

const count = points.length;
const outPosition = new Float32Array(count * 3), outJoint = new Uint8Array(count * 4), outWeight = new Uint8Array(count * 4), outIndex = new Uint16Array(faces.flat());
points.forEach(({ at, w }, i) => {
  outPosition.set(at, i * 3);
  const best = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), all = best.reduce((n, [, x]) => n + x, 0);
  best.forEach(([j, x], k) => { outJoint[i * 4 + k] = j; outWeight[i * 4 + k] = Math.round((x / all) * 255); });
  outWeight[i * 4] += 255 - outWeight.subarray(i * 4, i * 4 + 4).reduce((a, b) => a + b, 0);
});
const header = Buffer.from(JSON.stringify({ count, triangles: faces.length, names, parents, rest: rest.map((m) => m.toArray().map((v) => +v.toFixed(6))) }).padEnd(4));
const padded = Buffer.concat([header, Buffer.alloc((4 - (header.length % 4)) % 4, 32)]), length = Buffer.alloc(4);
length.writeUInt32LE(padded.length);
const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
fs.writeFileSync(new URL('../public/world/hand.mesh', import.meta.url), Buffer.concat([length, padded, bytes(outPosition), bytes(outJoint), bytes(outWeight), bytes(outIndex)]));
console.log(`${count} points, ${faces.length} triangles, cap of ${cap.length} triangles opened, edge of ${ring.length}`);
