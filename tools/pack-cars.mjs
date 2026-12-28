/**
 * Turns the cars in assets-source/cars (OpenX Assets, see docs/ASSET_CATALOG.md) into one small file.
 * Every car gets two shapes, near and far, each in four parts: paint, everything else, windows, and the clear glass of the lamps, which is left out far away.
 * The boot and both front doors follow at the end of each near shape, so that they can be drawn on their own once somebody opens them.
 * Run: node tools/pack-cars.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import * as THREE from 'three';
import { cabin } from './car-cabin.mjs';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

const CARS = { saloon: 'sedan_1995', limousine: 'sedan_1998', coupe: 'sedan_1990', hatch: 'hatchback_2011', sport: 'hatchback_2007', van: 'van_1992', estate: 'wagon_1980' };
/** Triangles to keep far away. Close by every one stays: fewer of them tore the seams open, and one saw through the roof. */
const KEEP = { paint: 900, trim: 900, glass: 120, lens: 0 };
/** What opens. A van has two leaves at the back. */
const PIECES = { Grp_Door_Rear_0: 'boot', Grp_Door_Rear_1: 'boot2', Grp_Door_Left_0: 'left', Grp_Door_Right_0: 'right' };
/** These boots have no inside in the model: one looked through them at the road. Floor, height of the walls, where the back seats begin, and how far apart the wheels leave room, up to which height. */
const BOOTS = {
  limousine: { floor: 0.44, top: 0.94, seats: -1.32, room: 0.625, wheel: 0.7 },
  hatch: { floor: 0.42, top: 0.94, seats: -1.12, room: 0.575, wheel: 0.63 },
  sport: { floor: 0.46, top: 0.92, seats: -1.1, room: 0.605, wheel: 0.67 },
};
/** This one has an inside, but two dark sheets of it cut through each other: floor, height, front and back wall, and half the width. */
const BOX = { coupe: { floor: 0.53, top: 0.9, front: -1.795, rear: -2.37, half: 0.7 } };
/** Dark felt. */
const FELT = [0.034, 0.035, 0.038, 0, 0.96];
/** Here the outer skin of the front doors belongs to the body in the model, so it stayed behind when a door opened. */
const SKINNED = ['coupe'];
/** Here the front doors have nothing on the inside, or only a bare slab. */
const LIDS = ['saloon', 'coupe', 'van'];
const BARE = ['sport', 'saloon', 'limousine'];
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

/** Which surface something is, by its number in the palette. */
const lookOf = (look) => { const id = look.join(); if (!known.has(id)) { known.set(id, palette.length); palette.push(look); } return known.get(id); };
/** A sheet over a grid of points. Its front is where `towards` lies. */
function sheet(into, kind, columns, rows, point, towards, round = false) {
  const start = into.kind.length;
  const all = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) all.push(new THREE.Vector3(...point(i / columns, j / rows)));
  const eye = new THREE.Vector3(...towards), corner = (i, j) => all[j * (columns + 1) + i];
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) for (const three of [[corner(i, j), corner(i + 1, j), corner(i + 1, j + 1)], [corner(i, j), corner(i + 1, j + 1), corner(i, j + 1)]]) {
    const n = three[1].clone().sub(three[0]).cross(three[2].clone().sub(three[0]));
    if (n.length() < 1e-9) continue;
    if (n.dot(eye.clone().sub(three[0])) < 0) { three.reverse(); n.negate(); }
    n.normalize();
    for (const v of three) { into.index.push(into.kind.length); into.position.push(...v.toArray()); into.normal.push(...n.toArray()); into.kind.push(kind); }
  }
  if (!round) return;
  // Triangles that meet in a corner share its normal.
  const sums = new Map(), id = (i) => into.position.slice(i * 3, i * 3 + 3).map((v) => v.toFixed(4)).join();
  for (let i = start; i < into.kind.length; i++) sums.set(id(i), (sums.get(id(i)) ?? new THREE.Vector3()).add(new THREE.Vector3(...into.normal.slice(i * 3, i * 3 + 3))));
  for (let i = start; i < into.kind.length; i++) sums.get(id(i)).clone().normalize().toArray().forEach((v, a) => { into.normal[i * 3 + a] = v; });
}
/** Rays against some of the parts, seen from both sides. */
function caster(...sets) {
  const position = sets.flatMap((b) => b.index.flatMap((i) => b.position.slice(i * 3, i * 3 + 3))), shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster();
  return (from, way, far = 2) => { ray.set(new THREE.Vector3(...from), new THREE.Vector3(...way)); ray.far = far; return ray.intersectObject(mesh)[0]?.distance ?? null; };
}
/** Felt on floor, walls and seat backs, as close to the metal as it goes. */
function lineBoot({ floor, top, seats, room, wheel }, body, max) {
  const into = { position: [], normal: [], kind: [], index: [] }, felt = lookOf(FELT), hit = caster(body), middle = [0, (floor + top) / 2, -1.6];
  const back = (x, y) => { const d = hit([x, y, -1.7], [0, 0, -1], 1.2); return d === null ? null : -1.7 - d + 0.012; };
  // Above the edge the wall goes on straight up from the last metal.
  let edge = floor;
  for (let y = floor; y < top; y += 0.01) if (back(0, y) !== null) edge = y;
  const rear = (x, y) => back(x, y) ?? back(x * 0.9, y) ?? back(x * 0.8, y) ?? back(0, floor);
  // Lamps leave holes in the paint. There the metal above and below them tells how far it goes.
  const tail = back(0, floor);
  const narrow = (z) => { let d = 9; for (let y = floor; y < top + 0.05; y += 0.04) d = Math.min(d, hit([0, y, z], [1, 0, 0], 1.2) ?? 9); return d; };
  const side = (y, z) => { const d = z < tail + 0.45 ? Math.min(narrow(z), narrow(z - 0.05)) - 0.02 : hit([0, y, z], [1, 0, 0], 1.2) ?? 9; return Math.max(0.45, Math.min(d - 0.012, y < wheel ? room : 0.74)); };
  const deep = (y) => rear(0, Math.min(y, edge)), along = (t, y) => seats + (deep(y) - seats) * t;
  for (const s of [1, -1]) sheet(into, felt, 14, 8, (t, u) => { const y = floor + (top - floor) * u, z = along(t, y); return [s * Math.min(side(y, z), side(y, z + 0.04)), y, z]; }, middle);
  sheet(into, felt, 14, 6, (t, u) => { const z = along(t, floor); return [(u * 2 - 1) * side(floor, z), floor, z]; }, middle);
  sheet(into, felt, 8, 6, (t, u) => { const y = floor + (top - floor) * u; return [(t * 2 - 1) * side(y, seats), y, seats]; }, middle);
  sheet(into, felt, 12, 6, (t, u) => { const y = floor + (edge - floor) * u, z = deep(y), x = (t * 2 - 1) * side(y, z); return [x, y, Math.max(z, rear(x, y))]; }, middle);
  return { ...into, edge };
}

function lineBox({ floor, top, front, rear, half }) {
  const into = { position: [], normal: [], kind: [], index: [] }, felt = lookOf(FELT), middle = [0, (floor + top) / 2, (front + rear) / 2], y = (u) => floor + (top - floor) * u, z = (t) => front + (rear - front) * t;
  sheet(into, felt, 1, 1, (t, u) => [(t * 2 - 1) * half, floor, z(u)], middle);
  sheet(into, felt, 1, 1, (t, u) => [(t * 2 - 1) * half, y(u), front], middle);
  for (const s of [1, -1]) sheet(into, felt, 1, 1, (t, u) => [s * half, y(u), z(t)], middle);
  return { ...into, edge: top };
}

await MeshoptSimplifier.ready;
const palette = [], known = new Map(), cars = {};
for (const [name, from] of Object.entries(CARS)) {
  const { json, get } = read(`assets-source/cars/generic_${from}.glb`), parts = { paint: null, trim: null, glass: null, lens: null }, min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9], wheels = [];
  const empty = () => Object.fromEntries(Object.keys(KEEP).map((key) => [key, { position: [], normal: [], kind: [], index: [] }])), pieces = [], room = empty().trim, steering = empty().trim, tyres = { r: 0, inner: 9, outer: 0 };
  Object.assign(parts, empty());
  // The cars look along X. Here their front points to positive Z.
  const visit = (i, parent, into = parts) => {
    const node = json.nodes[i], world = parent.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...(node.translation ?? [0, 0, 0])), new THREE.Quaternion(...(node.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(node.scale ?? [1, 1, 1]))));
    if (PIECES[node.name]) pieces.push({ name: PIECES[node.name], hinge: new THREE.Vector3().setFromMatrixPosition(world).toArray().map(round), set: into = empty() });
    if (/^Grp_Wheel_\d_\d$/.test(node.name)) wheels.push(new THREE.Vector3().setFromMatrixPosition(world).toArray().map(round));
    if (node.mesh !== undefined) for (const p of json.meshes[node.mesh].primitives) {
      const m = json.materials[p.material];
      if (DROP.test(m.name)) continue;
      const pbr = m.pbrMetallicRoughness ?? {}, part = node.name === 'Interior_Static' ? room : node.name === 'Steering_Wheel' ? steering : into[m.name === 'Body' ? 'paint' : m.name === 'Body_Glass' ? 'glass' : m.name === 'Lens_Clear' ? 'lens' : 'trim'];
      // Coloured lenses are drawn as if they were not clear. Behind clear ones shines the mirror of the lamp.
      let colour = (pbr.baseColorFactor ?? [1, 1, 1, 1]).slice(0, 3);
      if (/^Lamp_Amber|^Lens_Amber/.test(m.name)) colour = [0.55, 0.16, 0.01];
      if (/^Lamp_Red/.test(m.name)) colour = [0.32, 0.012, 0.01];
      if (m.name === 'License_Plate_White') colour = [0.55, 0.54, 0.48];
      const mirror = m.name === 'Lamp_White', look = [...(mirror ? [0.62, 0.64, 0.66] : colour), mirror ? 0.9 : pbr.metallicFactor ?? 1, mirror ? 0.22 : Math.max(0.06, pbr.roughnessFactor ?? 1)].map(round), kind = lookOf(look);
      const P = get(p.attributes.POSITION), N = get(p.attributes.NORMAL), turn = new THREE.Matrix3().getNormalMatrix(world), base = part.kind.length, v = new THREE.Vector3();
      for (let k = 0; k < P.length; k += 3) {
        part.position.push(...v.fromArray(P, k).applyMatrix4(world));
        if (m.name === 'Tire') { tyres.r = Math.max(tyres.r, v.y / 2); tyres.inner = Math.min(tyres.inner, Math.abs(v.x)); tyres.outer = Math.max(tyres.outer, Math.abs(v.x)); } v.toArray().forEach((c, a) => { min[a] = Math.min(min[a], c); max[a] = Math.max(max[a], c); });
        part.normal.push(...v.fromArray(N, k).applyMatrix3(turn).normalize()); part.kind.push(kind);
      }
      const index = get(p.indices), mirrored = world.determinant() < 0;
      for (let k = 0; k < index.length; k += 3) part.index.push(index[k] + base, index[k + (mirrored ? 2 : 1)] + base, index[k + (mirrored ? 1 : 2)] + base);
    }
    for (const child of node.children ?? []) visit(child, world, into);
  };
  const front = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
  json.scenes[json.scene ?? 0].nodes.forEach((n) => visit(n, front));
  pieces.sort((a, b) => a.name.localeCompare(b.name));
  const doors = pieces.filter(({ name: one }) => one === 'left' || one === 'right');
  const inside = cabin(name, { room, wheel: steering, wheels, tyres, body: parts.paint, doors: doors.map(({ set }) => set.paint), lookOf });
  console.log(name, 'inside:', inside.seats, 'seats', inside.bench ? 'and a bench,' : ',', inside.triangles, 'triangles');
  for (const piece of doors) {
    const { trim, paint } = piece.set, s = piece.name === 'left' ? 1 : -1;
    if (SKINNED.includes(name)) {
      let z0 = 9, z1 = -9, y0 = 9; for (let i = 0; i < trim.position.length; i += 3) { z0 = Math.min(z0, trim.position[i + 2]); z1 = Math.max(z1, trim.position[i + 2]); y0 = Math.min(y0, trim.position[i + 1]); }
      const from = parts.paint, stay = []; let moved = 0;
      for (let k = 0; k < from.index.length; k += 3) {
        const three = from.index.slice(k, k + 3), inside = three.every((i) => { const [x, y, z] = from.position.slice(i * 3, i * 3 + 3); return x * s > 0.6 && y > y0 - 0.02 && y < 1.02 && z > z0 - 0.02 && z < z1 + 0.02; }) && three.every((i) => from.normal[i * 3] * s > 0.3);
        if (!inside) { stay.push(...three); continue; }
        for (const i of three) { paint.index.push(paint.kind.length); paint.position.push(...from.position.slice(i * 3, i * 3 + 3)); paint.normal.push(...from.normal.slice(i * 3, i * 3 + 3)); paint.kind.push(from.kind[i]); }
        moved++;
      }
      from.index = stay;
      console.log(name, piece.name, 'skin moved', moved);
    }
    // What looks into the car gets the colours of its inside.
    const black = new Set(palette.flatMap(([r, g, b, metal], i) => (metal === 0 && Math.max(r, g, b) < 0.06 ? [i] : [])));
    for (let i = 0; i < trim.kind.length; i++) if (black.has(trim.kind[i]) && trim.normal[i * 3] * s < -0.35 && trim.position[i * 3 + 1] < 0.92 + (name === 'van' ? 0.5 : 0)) trim.kind[i] = inside.theme.low;
    if (BARE.includes(name)) {
      // A panel a hand's breadth inside the skin, an arm rest with a pocket under it, and a handle.
      const hit = caster(paint), felt = inside.theme.low, hard = inside.theme.dash, cloth = inside.theme.field, eye = [0, 0.7, 0.2], skin = (y, z) => { const d = hit([0, y, z], [s, 0, 0], 1.2); return d; };
      let z0 = 9, z1 = -9; for (let z = -0.6; z < 1.1; z += 0.01) if (skin(0.6, z)) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const X = (y, z) => (skin(y, z) ?? skin(0.6, Math.max(z0, Math.min(z1, z))) ?? 0.75);
      // Deep enough to cover what is there.
      const slab = trim.index.length ? caster(trim) : () => null; let deep = 0.06;
      for (let y = 0.38; y < 0.86; y += 0.04) for (let z = z0 + 0.08; z < z1 - 0.08; z += 0.05) { const d = slab([s * 0.3, y, z], [s, 0, 0], 1), out = skin(y, z); if (d !== null && out) deep = Math.max(deep, Math.min(0.17, out - 0.3 - d + 0.004)); }
      const low = 0.36, high = 0.53;
      const at = (t, u) => { const y = low + high * u, z = z0 + 0.03 + (z1 - z0 - 0.06) * t, rim = Math.min(t, 1 - t, u, 1 - u) < 0.01 ? deep - 0.045 : deep; return [s * (X(y, z) - rim), y, z]; };
      sheet(trim, felt, 18, 12, at, eye, true);
      // A field of cloth above the arm rest.
      sheet(trim, cloth, 10, 4, (t, u) => { const y = 0.725 + 0.12 * u, z = 0.16 + 0.62 * (t - 0.5); return [s * (X(y, z) - deep - 0.005), y, z]; }, eye, true);
      const box = (y, z, high, long, out) => { const x = X(y, z) - deep + 0.01; for (const [f, e] of [
        [(t, u) => [s * (x - out), y + high * (u - 0.5), z + long * (t - 0.5)], [0, y, z]], [(t, u) => [s * (x - out * u), y + high / 2, z + long * (t - 0.5)], [s * x, y + 9, z]], [(t, u) => [s * (x - out * u), y - high / 2, z + long * (t - 0.5)], [s * x, y - 9, z]],
        [(t, u) => [s * (x - out * u), y + high * (t - 0.5), z + long / 2], [s * x, y, z + 9]], [(t, u) => [s * (x - out * u), y + high * (t - 0.5), z - long / 2], [s * x, y, z - 9]]]) sheet(trim, hard, 1, 1, f, e); };
      console.log(name, piece.name, 'inner panel', deep.toFixed(3));
      box(0.68, 0.12, 0.05, 0.52, 0.06); box(0.47, 0.2, 0.13, 0.62, 0.035); box(0.8, 0.5, 0.025, 0.11, 0.02);
    }
  }
  // The lining of lids, and the dark windows of the van, lie in front of the metal: in the model they cut through it.
  const dark = new Set(palette.flatMap(([r, g, b, metal], i) => (metal >= 0 && metal < 0.5 && Math.max(r, g, b) < 0.03 ? [i] : [])));
  for (const { name: piece, set: { trim: t } } of pieces) if (piece.startsWith('boot') && LIDS.includes(name)) {
    const felt = lookOf(FELT), van = name === 'van';
    for (let i = 0; i < t.kind.length; i++) if (dark.has(t.kind[i])) {
      if (van && t.normal[i * 3 + 2] < 0.3) continue;
      for (let a = 0; a < 3; a++) t.position[i * 3 + a] += t.normal[i * 3 + a] * (van ? 0.035 : 0.016);
      if (!van) t.kind[i] = felt;
    }
  }
  // Everything that opens is seen from both sides: the same sheet once more, a little further in and facing the other way.
  for (const piece of pieces) piece.outer = piece.set.paint.position.slice();
  for (const { set } of pieces) for (const key of ['paint', 'glass']) {
    const b = set[key], count = b.kind.length, gap = key === 'paint' ? 0.012 : 0.004;
    for (let i = 0; i < count; i++) { const n = b.normal.slice(i * 3, i * 3 + 3); b.position.push(...n.map((v, a) => b.position[i * 3 + a] - v * gap)); b.normal.push(...n.map((v) => -v)); b.kind.push(b.kind[i]); }
    for (let k = 0, end = b.index.length; k < end; k += 3) b.index.push(b.index[k] + count, b.index[k + 2] + count, b.index[k + 1] + count);
  }
  const lining = BOX[name] ? lineBox(BOX[name]) : BOOTS[name] && lineBoot(BOOTS[name], parts.paint, max);
  if (lining) console.log(name, 'boot lined, edge at', lining.edge.toFixed(2), lining.index.length / 3);
  /** One shape after the other in the same lists: [vertices, where the index of each one ends]. */
  const join = (to, from) => { const base = to.kind.length; for (const k of ['position', 'normal', 'kind']) for (const v of from[k]) to[k].push(v); for (const i of from.index) to.index.push(i + base); };
  const pack = (sets, target, level) => Object.fromEntries(Object.keys(KEEP).map((key) => {
    const all = sets.map((set) => shrink(set[key], target(key, set), level));
    const P = [], N = [], K = [], I = [], ends = [];
    for (const one of all) { const base = K.length; for (const [to, from] of [[P, one.P], [N, one.N], [K, one.K]]) for (const v of from) to.push(v); for (const i of one.packed) I.push(i + base); ends.push(I.length); }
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
    // Corners that came out the same are stored once.
    const map = new Map(), first = new Map(), P = [], N = [], K = [], packed = Uint16Array.from(index, (i) => {
      let to = map.get(i);
      if (to !== undefined) return to;
      const p = [0, 1, 2].map((k) => Math.round(((position[i * 3 + k] - min[k]) / (max[k] - min[k])) * 65534 - 32767)), n = [0, 1, 2].map((k) => Math.round(b.normal[i * 3 + k] * 127)), id = [...p, ...n, b.kind[i]].join();
      to = first.get(id);
      if (to === undefined) { first.set(id, to = K.length); P.push(...p); N.push(...n); K.push(b.kind[i]); }
      map.set(i, to);
      return to;
    });
    return { P, N, K, packed };
  };
  // Far away the plain black shape of the model is enough.
  const plain = empty().trim; join(plain, room); join(plain, steering);
  const sets = [parts, ...pieces.map(({ set }) => set)], whole = empty();
  for (const set of sets) for (const key of Object.keys(KEEP)) join(whole[key], set[key]);
  join(whole.trim, plain);
  // Close by: the made inside and the lining of the boot.
  join(parts.trim, inside.set);
  if (lining) join(parts.trim, lining);
  const levels = [pack(sets, () => 1e6, 0), pack([whole], (key) => KEEP[key], 1)];
  cars[name] = { min: min.map(round), max: max.map(round), wheels, levels, pieces: pieces.map(({ name: piece, hinge: at, outer: position }) => {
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
