/**
 * Turns the cars in assets-source/cars (OpenX Assets, see docs/ASSET_CATALOG.md) into one small file.
 * Every car gets two shapes, near and far, each in four parts: paint, everything else, windows, and the clear glass of the lamps, which is left out far away.
 * The tailgate of the estate stays a piece of its own, so that somebody can force it open.
 * Run: node tools/pack-cars.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

const CARS = { saloon: 'sedan_1995', limousine: 'sedan_1998', coupe: 'sedan_1990', hatch: 'hatchback_2011', sport: 'hatchback_2007', van: 'van_1992', estate: 'wagon_1980' };
/** Triangles to keep near and far. */
const KEEP = { paint: [6500, 900], trim: [6500, 900], glass: [400, 120], lens: [400, 0] };
/** Cars whose boot opens, with its triangles. */
const GATE = { estate: { node: 'Grp_Door_Rear_0', keep: { paint: 1400, trim: 2200, glass: 120, lens: 0 } } };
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
  const gate = { paint: null, trim: null, glass: null, lens: null }; let hinge = null;
  for (const key of Object.keys(parts)) for (const set of [parts, gate]) set[key] = { position: [], normal: [], kind: [], index: [] };
  // The cars look along X. Here their front points to positive Z.
  const visit = (i, parent, into = parts) => {
    const node = json.nodes[i], world = parent.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...(node.translation ?? [0, 0, 0])), new THREE.Quaternion(...(node.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(node.scale ?? [1, 1, 1]))));
    if (node.name === GATE[name]?.node) { into = gate; hinge = new THREE.Vector3().setFromMatrixPosition(world).toArray().map(round); }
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
      const P = get(p.attributes.POSITION), N = get(p.attributes.NORMAL), turn = new THREE.Matrix3().getNormalMatrix(world), base = part.position.length / 3, v = new THREE.Vector3();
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
  const pack = (set, target, level) => Object.fromEntries(Object.entries(set).map(([key, b]) => {
    const position = new Float32Array(b.position), attributes = new Float32Array(b.kind.length * 4);
    for (let i = 0; i < b.kind.length; i++) attributes.set([b.normal[i * 3], b.normal[i * 3 + 1], b.normal[i * 3 + 2], b.kind[i]], i * 4);
    let index = new Uint32Array(b.index);
    const most = target(key) * 3;
    if (!most) index = new Uint32Array(0);
    else if (index.length > most) [index] = MeshoptSimplifier.simplifyWithAttributes(index, position, 3, attributes, 4, [0.5, 0.5, 0.5, 1], null, most, level ? 0.05 : 0.01, level ? ['Prune', 'Permissive'] : ['Prune']);
    const map = new Map(), order = [], packed = Uint16Array.from(index, (i) => { if (!map.has(i)) { map.set(i, order.length); order.push(i); } return map.get(i); });
    const P = new Int16Array(order.length * 3), N = new Int8Array(order.length * 3), K = new Int8Array(order.length);
    order.forEach((i, to) => { for (let k = 0; k < 3; k++) { P[to * 3 + k] = Math.round(((position[i * 3 + k] - min[k]) / (max[k] - min[k])) * 65534 - 32767); N[to * 3 + k] = Math.round(b.normal[i * 3 + k] * 127); } K[to] = b.kind[i]; });
    store(P, 3); store(N, 3); store(K, 1); store(packed, 1);
    return [key, [order.length, packed.length]];
  }));
  const levels = [0, 1].map((level) => pack(parts, (key) => KEEP[key][level], level));
  cars[name] = { min: min.map(round), max: max.map(round), wheels, levels };
  if (hinge) {
    // Its lower edge, where a crowbar goes in.
    const { position } = gate.paint; let low = 0;
    for (let i = 0; i < position.length; i += 3) if (position[i + 1] < position[low + 1]) low = i;
    cars[name].gate = { hinge, lip: [0, position[low + 1], position[low + 2]].map(round), parts: pack(gate, (key) => GATE[name].keep[key], 0) };
    console.log('  its tailgate', JSON.stringify(cars[name].gate));
  }
  console.log(name.padEnd(10), 'size', max.map((v, i) => (v - min[i]).toFixed(2)).join(' x '), 'triangles', levels.map((l) => Object.values(l).reduce((n, [, c]) => n + c / 3, 0)).join(' / '));
}
const packed = gzipSync(Buffer.concat(chunks), { level: 9 });
writeFileSync('public/world/cars.mesh', packed);
writeFileSync('src/world/district/cars.json', JSON.stringify({ palette, cars }));
console.log((packed.length / 1e6).toFixed(2), 'MB,', palette.length, 'surfaces');
