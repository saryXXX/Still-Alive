/**
 * Turns the cars in assets-source/cars (OpenX Assets, see docs/ASSET_CATALOG.md) into one small file.
 * Every car gets two shapes, near and far, each in four parts: paint, everything else, windows, and the clear glass of the lamps, which is left out far away.
 * The boot and both front doors follow at the end of each near shape, so that they can be drawn on their own once somebody opens them.
 * Run: node tools/pack-cars.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

const CARS = { saloon: 'sedan_1995', limousine: 'sedan_1998', coupe: 'sedan_1990', hatch: 'hatchback_2011', sport: 'hatchback_2007', van: 'van_1992', estate: 'wagon_1980' };
/** Triangles to keep near and far. */
const KEEP = { paint: [6500, 900], trim: [6500, 900], glass: [400, 120], lens: [400, 0] };
/** What opens. A van has two leaves at the back. */
const PIECES = { Grp_Door_Rear_0: 'boot', Grp_Door_Rear_1: 'boot2', Grp_Door_Left_0: 'left', Grp_Door_Right_0: 'right' };
/** Seen from close by, so they keep a little more. */
const FINER = 1.15;
/** The letters on the plates belong to the makers of the models. */
const DROP = /^License_Plate_(Black|Blue)$/;
const TYPES = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3 };
const round = (v) => Math.round(v * 1e4) / 1e4;

function read(file) {
  const all = readFileSync(file), length = all.readUInt32LE(12), json = JSON.parse(all.subarray(20, 20 + length)), bin = all.subarray(28 + length);
  const get = (i) => {
    const a = json.accessors[i], view = json.bufferViews[a.bufferView], T = TYPES[a.componentType], n = WIDTH[a.type], out = new T(a.count * n), start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = view.byteStride ?? n * T.BYTES_PER_ELEMENT;
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = T === Float32Array ? bin.readFloatLE(start + k * stride + c * 4) : T === Uint16Array ? bin.readUInt16LE(start + k * stride + c * 2) : bin.readUInt32LE(start + k * stride + c * 4);
    return out;
  };
  return { json, get };
}

const chunks = [];
/** The same order as in tools/pack-models.mjs: differences, one component after the other, low bytes first. */
function store(array, width) {
  const count = array.length / width, size = array.BYTES_PER_ELEMENT, bytes = Buffer.alloc(array.length * size);
  for (let k = 0; k < width; k++) for (let i = 0, last = 0; i < count; i++) {
    const value = array[i * width + k], step = value - last;
    for (let b = 0; b < size; b++) bytes[(k * size + b) * count + i] = (step >> (8 * b)) & 255;
    last = value;
  }
  chunks.push(bytes);
}

await MeshoptSimplifier.ready;
const palette = [], known = new Map(), cars = {};
for (const [name, from] of Object.entries(CARS)) {
  const { json, get } = read(`assets-source/cars/generic_${from}.glb`), parts = { paint: null, trim: null, glass: null, lens: null }, min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9], wheels = [];
  const empty = () => Object.fromEntries(Object.keys(KEEP).map((key) => [key, { position: [], normal: [], kind: [], index: [] }])), pieces = [];
  Object.assign(parts, empty());
  // The cars look along X. Here their front points to positive Z.
  const visit = (i, parent, into = parts) => {
    const node = json.nodes[i], world = parent.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...(node.translation ?? [0, 0, 0])), new THREE.Quaternion(...(node.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(node.scale ?? [1, 1, 1]))));
    if (PIECES[node.name]) pieces.push({ name: PIECES[node.name], hinge: new THREE.Vector3().setFromMatrixPosition(world).toArray().map(round), set: into = empty() });
    if (/^Grp_Wheel_\d_\d$/.test(node.name)) wheels.push(new THREE.Vector3().setFromMatrixPosition(world).toArray().map(round));
    if (node.mesh !== undefined) for (const p of json.meshes[node.mesh].primitives) {
      const m = json.materials[p.material];
      if (DROP.test(m.name)) continue;
      const pbr = m.pbrMetallicRoughness ?? {}, part = into[m.name === 'Body' ? 'paint' : m.name === 'Body_Glass' ? 'glass' : m.name === 'Lens_Clear' ? 'lens' : 'trim'];
      // Coloured lenses are drawn as if they were not clear. Behind clear ones shines the mirror of the lamp.
      let colour = (pbr.baseColorFactor ?? [1, 1, 1, 1]).slice(0, 3);
      if (/^Lamp_Amber|^Lens_Amber/.test(m.name)) colour = [0.55, 0.16, 0.01];
      if (/^Lamp_Red/.test(m.name)) colour = [0.32, 0.012, 0.01];
      if (m.name === 'License_Plate_White') colour = [0.55, 0.54, 0.48];
      const mirror = m.name === 'Lamp_White', look = [...(mirror ? [0.62, 0.64, 0.66] : colour), mirror ? 0.9 : pbr.metallicFactor ?? 1, mirror ? 0.22 : Math.max(0.06, pbr.roughnessFactor ?? 1)].map(round), id = look.join();
      if (!known.has(id)) { known.set(id, palette.length); palette.push(look); }
      const P = get(p.attributes.POSITION), N = get(p.attributes.NORMAL), turn = new THREE.Matrix3().getNormalMatrix(world), base = part.kind.length, v = new THREE.Vector3();
      for (let k = 0; k < P.length; k += 3) {
        part.position.push(...v.fromArray(P, k).applyMatrix4(world)); v.toArray().forEach((c, a) => { min[a] = Math.min(min[a], c); max[a] = Math.max(max[a], c); });
        part.normal.push(...v.fromArray(N, k).applyMatrix3(turn).normalize()); part.kind.push(known.get(id));
      }
      const index = get(p.indices), mirrored = world.determinant() < 0;
      for (let k = 0; k < index.length; k += 3) part.index.push(index[k] + base, index[k + (mirrored ? 2 : 1)] + base, index[k + (mirrored ? 1 : 2)] + base);
    }
    for (const child of node.children ?? []) visit(child, world, into);
  };
  const front = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
  json.scenes[json.scene ?? 0].nodes.forEach((n) => visit(n, front));
  pieces.sort((a, b) => a.name.localeCompare(b.name));
  /** One shape after the other in the same lists: [vertices, where the index of each one ends]. */
  const pack = (sets, target, level) => Object.fromEntries(Object.keys(KEEP).map((key) => {
    const all = sets.map((set) => shrink(set[key], target(key, set), level)), P = [], N = [], K = [], I = [], ends = [];
    for (const one of all) { const base = K.length; P.push(...one.P); N.push(...one.N); K.push(...one.K); for (const i of one.packed) I.push(i + base); ends.push(I.length); }
    if (K.length > 65535) throw new Error('too many vertices');
    store(Int16Array.from(P), 3); store(Int8Array.from(N), 3); store(Int8Array.from(K), 1); store(Uint16Array.from(I), 1);
    return [key, [K.length, ...ends]];
  }));
  const shrink = (b, keep, level) => {
    const position = new Float32Array(b.position), attributes = new Float32Array(b.kind.length * 4);
    for (let i = 0; i < b.kind.length; i++) attributes.set([b.normal[i * 3], b.normal[i * 3 + 1], b.normal[i * 3 + 2], b.kind[i]], i * 4);
    let index = new Uint32Array(b.index);
    const most = Math.round(keep) * 3;
    if (!most) index = new Uint32Array(0);
    else if (index.length > most) [index] = MeshoptSimplifier.simplifyWithAttributes(index, position, 3, attributes, 4, [0.5, 0.5, 0.5, 1], null, most, level ? 0.05 : 0.01, level ? ['Prune', 'Permissive'] : ['Prune']);
    const map = new Map(), order = [], packed = Uint16Array.from(index, (i) => { if (!map.has(i)) { map.set(i, order.length); order.push(i); } return map.get(i); });
    const P = new Int16Array(order.length * 3), N = new Int8Array(order.length * 3), K = new Int8Array(order.length);
    order.forEach((i, to) => { for (let k = 0; k < 3; k++) { P[to * 3 + k] = Math.round(((position[i * 3 + k] - min[k]) / (max[k] - min[k])) * 65534 - 32767); N[to * 3 + k] = Math.round(b.normal[i * 3 + k] * 127); } K[to] = b.kind[i]; });
    return { P, N, K, packed };
  };
  const sets = [parts, ...pieces.map(({ set }) => set)], whole = empty();
  for (const set of sets) for (const key of Object.keys(KEEP)) { const to = whole[key], from = set[key], base = to.kind.length; for (const k of ['position', 'normal', 'kind']) for (const v of from[k]) to[k].push(v); for (const i of from.index) to.index.push(i + base); }
  const levels = [pack(sets, (key, set) => (whole[key].index.length ? KEEP[key][0] * FINER * set[key].index.length / whole[key].index.length : 0), 0), pack([whole], (key) => KEEP[key][1], 1)];
  cars[name] = { min: min.map(round), max: max.map(round), wheels, levels, pieces: pieces.map(({ name: piece, hinge: at, set: { paint: { position } } }) => {
    // Where a crowbar goes in: the lower edge of a boot, and the edge of a door behind its handle.
    const boot = piece.startsWith('boot'); let best = 0, hinge = at;
    const score = (i) => (boot ? -position[i + 1] : -position[i + 2] * 4 - Math.abs(position[i + 1] - hinge[1] - 0.02));
    for (let i = 0; i < position.length; i += 3) if (score(i) > score(best)) best = i;
    // The two leaves of a van turn around their outer edges.
    if (piece === 'boot2' || pieces.some(({ name: other }) => other === 'boot2') && boot) { let edge = 0; for (let i = 0; i < position.length; i += 3) if (Math.abs(position[i]) > Math.abs(position[edge])) edge = i; hinge = [position[edge], hinge[1], position[edge + 2]].map(round); }
    return { name: piece, hinge, lip: [boot ? 0 : position[best], position[best + 1], position[best + 2]].map(round) };
  }) };
  console.log(name.padEnd(10), 'size', max.map((v, i) => (v - min[i]).toFixed(2)).join(' x '), 'triangles', levels.map((l) => Object.values(l).reduce((n, ends) => n + ends.at(-1) / 3, 0)).join(' / '), cars[name].pieces.map(({ name: n, hinge, lip }) => `${n} ${hinge} lip ${lip}`).join(' | '));
}
const packed = gzipSync(Buffer.concat(chunks), { level: 9 });
writeFileSync('public/world/cars.mesh', packed);
writeFileSync('src/world/district/cars.json', JSON.stringify({ palette, cars }));
console.log((packed.length / 1e6).toFixed(2), 'MB,', palette.length, 'surfaces');
