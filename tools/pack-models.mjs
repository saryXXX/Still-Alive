/**
 * Turns the original models in assets-source/ into the small files the game loads.
 * Run: node tools/pack-models.mjs, then python tools/pack-textures.py
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

/** name: [source, triangles to keep, texture size, node filter, materials to leave out]. Each becomes one model, standing on y = 0 at its middle. */
const MODELS = {
  armchair: ['modern_arm_chair_01', 6000, 1024],
  'coffee-table': ['modern_coffee_table_01', 3000, 1024],
  'tv-cabinet': ['modern_wooden_cabinet', 9000, 1024, /body/],
  'tv-door-left': ['modern_wooden_cabinet', 1600, 1024, /door_l/],
  'tv-door-right': ['modern_wooden_cabinet', 1600, 1024, /door_r/],
  'side-table': ['side_table_01', 2000, 1024],
  'kitchen-table': ['wooden_table_02', 200, 1024],
  stove: ['electric_stove', 8000, 1024, /^(?!door_top|hinge_top)/],
  'stove-door': ['electric_stove', 2000, 1024, /^door_top/],
  'plant-large': ['potted_plant_02', 13000, 1024],
  microwave: ['vintage_microwave', 5000, 512],
  'cutting-board': ['wooden_cutting_board', 800, 512],
  pan: ['brass_pan_01', 1800, 512],
  milk: ['long_life_food', 200, 512, /milk/],
  tomatoes: ['long_life_food', 700, 512, /tomatoes/],
  beans: ['long_life_food', 700, 512, /beans/],
  sardines: ['long_life_food', 700, 512, /sardines/],
  canister: ['plastic_bottle_gallon', 2500, 512],
  cleaner: ['all_purpose_cleaner', 1500, 512],
  bleach: ['bleach_bottle', 1500, 512],
  'plant-small': ['potted_plant_04', 5000, 512],
  'old-books': ['book_encyclopedia_set_01', 5000, 512, /book(0[1-9]|10)$/],
  'photo-stand': ['standing_picture_frame_01', 900, 512],
  'photo-wall': ['hanging_picture_frame_02', 1500, 512],
  basket: ['wicker_basket_02', 7000, 512, /base/],
  'basket-lid': ['wicker_basket_02', 3500, 512, /lid/],
  box: ['cardboard_box_01', 3500, 512],
  'suitcase-stickers': ['vintage_suitcase', 5000, 512, /_01_/],
  suitcase: ['vintage_suitcase', 5000, 512, /_02_/],
  trashbag: ['trashbag', 3500, 512],
  plunger: ['plunger', 1200, 256],
  boots: ['rubber_boots', 5000, 512, /dirt/],
  vase: ['ceramic_vase_02', 1600, 512],
  'fire-escape': ['modular_fire_escape', 5500, 512],
  aircon: ['exterior_aircon_unit', 520, 256, /unit$/],
  'aircon-rusted': ['exterior_aircon_unit', 520, 256, /rusted$/],
};
/** Things outside the flat. They have a file of their own, which arrives after the flat. */
const DISTRICT = {
  'covered-car': ['covered_car', 7000, 1024],
  barrier: ['concrete_road_barrier', 700, 512],
  'trash-can': ['metal_trash_can', 1800, 512, /^metal_trash_can(?!_rust)/],
  'trash-can-rusted': ['metal_trash_can', 1600, 512, /rust$|rust_handle/],
  'street-lamp': ['street_lamp_01', 3500, 512],
  shelves: ['steel_frame_shelves_01', 900, 512],
  rack: ['worn_metal_rack', 1500, 512],
  register: ['CashRegister_01', 4500, 512],
  crate: ['plastic_crate_02', 1300, 256],
  'utility-box': ['utility_box_01', 1200, 512],
  tyre: ['old_tyre', 800, 256],
  hydrant: ['fire_hydrant', 3000, 256, /aged$/],
  manhole: ['water_manhole_cover', 700, 256],
  'shutter-door': ['rollershutter_door', 552, 512, /door$/],
  'shutter-door-painted': ['rollershutter_door', 552, 512, /graffiti$/],
  'shutter-window': ['rollershutter_window_01', 552, 512, /01$/],
  'shutter-window-painted': ['rollershutter_window_01', 552, 512, /graffiti$/],
  'medical-box': ['medical_box', 1500, 256],
  wheelchair: ['wheelchair_01', 7000, 512],
  // The wire between the posts is drawn by the game: its picture has no holes.
  'fence-panel': ['modular_chainlink_fence', 700, 512, /^modular_chainlink_fence$/, /wire/],
  'fence-post': ['modular_chainlink_fence', 260, 512, /^modular_chainlink_fence_post$/, /wire/],
  // Furniture of the flats in number 17.
  'sofa-old': ['sofa_02', 2000, 1024],
  'armchair-old': ['ArmChair_01', 2600, 1024],
  'dining-chair': ['dining_chair_02', 1500, 512],
  'round-table': ['round_wooden_table_01', 1800, 512],
  television: ['Television_01', 1300, 512],
  'cabinet-body': ['vintage_cabinet_01', 7500, 1024, /body$|door_0[13467]$/],
  'cabinet-door-left': ['vintage_cabinet_01', 700, 1024, /door_05$/],
  'cabinet-door-right': ['vintage_cabinet_01', 700, 1024, /door_02$/],
  'bureau-body': ['drawer_cabinet', 4200, 1024, /^drawer_cabinet$/],
  ...Object.fromEntries([1, 2, 3, 4].map((i) => [`bureau-drawer-${i}`, ['drawer_cabinet', 420, 1024, new RegExp(`drawer_0${i}$`)]])),
  nightstand: ['ClassicNightstand_01', 1000, 512],
  // The avenue and the park.
  'park-bench': ['painted_wooden_bench', 630, 512],
  'picnic-table': ['wooden_picnic_table', 2600, 512],
  'planter-box': ['planter_box_02', 1500, 512],
  'wall-lamp': ['street_lamp_02', 2400, 512],
  'iron-gate-left': ['large_iron_gate', 4200, 512, /left_door/],
  'iron-gate-right': ['large_iron_gate', 4200, 512, /right_door/],
  // The supermarket and its store.
  'store-cart': ['industrial_storage_cart', 3200, 512],
  'wet-floor': ['WetFloorSign_01', 500, 256],
  'wood-crate': ['wooden_crate_01', 900, 512],
  // The workshop and its yard.
  'tool-cart': ['tool_cart', 4200, 512],
  'tool-chest': ['metal_tool_chest', 2600, 512],
  toolbox: ['metal_toolbox', 2200, 512],
  vice: ['bench_vice_01', 1500, 256],
  'drill-press': ['drill_press_01', 5200, 512],
  'welding-cart': ['portable_welding_cart', 5200, 512, , /glass/],
  barrel: ['Barrel_01', 900, 512],
  'barrel-old': ['barrel_03', 900, 512],
  spanner: ['combination_wrench', 360, 256],
  ladder: ['ladder_sectioned_01', 3600, 512],
  'work-lamp': ['hanging_industrial_lamp', 1500, 256],
};

const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const sources = new Map();
function source(name) {
  if (sources.has(name)) return sources.get(name);
  const folder = `assets-source/${name}/`;
  const json = JSON.parse(readFileSync(folder + readdirSync(folder).find((file) => file.endsWith('.gltf')), 'utf8'));
  const buffers = json.buffers.map((b) => { const f = readFileSync(folder + b.uri); return f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength); });
  const read = (index) => {
    const a = json.accessors[index], view = json.bufferViews[a.bufferView], T = TYPES[a.componentType], n = WIDTH[a.type];
    const out = new T(a.count * n), start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const stride = view.byteStride ?? n * T.BYTES_PER_ELEMENT;
    for (let i = 0; i < a.count; i++) out.set(new T(buffers[view.buffer].slice(start + i * stride, start + i * stride + n * T.BYTES_PER_ELEMENT)), i * n);
    return out;
  };
  const world = new Map();
  const visit = (index, parent) => {
    const node = json.nodes[index];
    const local = node.matrix ? new THREE.Matrix4().fromArray(node.matrix) : new THREE.Matrix4().compose(
      new THREE.Vector3(...(node.translation ?? [0, 0, 0])), new THREE.Quaternion(...(node.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(node.scale ?? [1, 1, 1])));
    world.set(index, parent.clone().multiply(local));
    for (const child of node.children ?? []) visit(child, world.get(index));
  };
  json.scenes[json.scene ?? 0].nodes.forEach((n) => visit(n, new THREE.Matrix4()));
  const entry = { json, read, world, folder };
  sources.set(name, entry);
  return entry;
}

let chunks = [];
/** Neighbouring values are alike, so only differences are kept: one component after the other, low bytes before high bytes. */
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
const models = {}, materials = {}, textures = [];
/** Materials of one object often use the same picture. It is packed once. */
const pictures = new Map();
const round = (v) => Math.round(v * 1e4) / 1e4;
const files = {};
for (const [file, list] of [['models', MODELS], ['district', DISTRICT]]) {
chunks = [];
for (const [name, [src, budget, size, filter, without]] of Object.entries(list)) {
  const { json, read, world, folder } = source(src);
  /** One bucket per material. */
  const buckets = new Map();
  json.nodes.forEach((node, index) => {
    if (node.mesh === undefined || !world.has(index) || (filter && !filter.test(node.name))) return;
    const matrix = world.get(index), turn = new THREE.Matrix3().getNormalMatrix(matrix);
    for (const p of json.meshes[node.mesh].primitives) {
      const key = json.materials[p.material].name;
      if (without?.test(key)) continue;
      const bucket = buckets.get(key) ?? { material: json.materials[p.material], position: [], normal: [], uv: [], index: [] };
      const base = bucket.position.length / 3, v = new THREE.Vector3();
      const position = read(p.attributes.POSITION), normal = read(p.attributes.NORMAL), uv = read(p.attributes.TEXCOORD_0);
      for (let i = 0; i < position.length; i += 3) {
        bucket.position.push(...v.fromArray(position, i).applyMatrix4(matrix));
        bucket.normal.push(...v.fromArray(normal, i).applyMatrix3(turn).normalize());
      }
      for (const n of uv) bucket.uv.push(n);
      for (const i of read(p.indices)) bucket.index.push(i + base);
      buckets.set(key, bucket);
    }
  });
  // Pictures repeat, so a whole island that lies beside its picture can be moved back onto it.
  for (const b of buckets.values()) if (b.uv.some((v) => v < 0 || v > 1)) {
    const parent = b.uv.map((_, i) => i).slice(0, b.uv.length / 2), find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    for (let i = 0; i < b.index.length; i += 3) for (const j of [1, 2]) parent[find(b.index[i + j])] = find(b.index[i]);
    const low = new Map();
    for (let i = 0; i < parent.length; i++) for (const k of [0, 1]) { const id = find(i) * 2 + k; low.set(id, Math.min(low.get(id) ?? Infinity, b.uv[i * 2 + k])); }
    b.moved = b.uv.map((_, i) => Math.floor(low.get(find(i >> 1) * 2 + (i & 1)) + 1e-4));
  }
  const total = [...buckets.values()].reduce((n, b) => n + b.index.length / 3, 0);
  const share = Math.min(1, budget / total);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const b of buckets.values()) b.position.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3], v); max[i % 3] = Math.max(max[i % 3], v); });
  // Parts of one object keep their shared origin. Everything else is centred on the floor.
  const shift = /stove|tv-|basket|cabinet-|bureau-|iron-gate/.test(name) ? [0, 0, 0] : [-(min[0] + max[0]) / 2, -min[1], -(min[2] + max[2]) / 2];
  const meshes = [];
  let kept = 0;
  for (const [key, b] of buckets) {
    const position = new Float32Array(b.position), attributes = new Float32Array((position.length / 3) * 5);
    for (let i = 0; i < position.length / 3; i++) attributes.set([b.normal[i * 3], b.normal[i * 3 + 1], b.normal[i * 3 + 2], b.uv[i * 2], b.uv[i * 2 + 1]], i * 5);
    const target = Math.max(3, Math.floor((b.index.length / 3) * share) * 3);
    let index = new Uint32Array(b.index);
    if (target < index.length) [index] = MeshoptSimplifier.simplifyWithAttributes(index, position, 3, attributes, 5, [0.4, 0.4, 0.4, 0.6, 0.6], null, target, 0.03, ['Prune']);
    kept += index.length / 3;
    // Keep only used vertices.
    const remap = new Map(), order = [];
    const packed = index.map((i) => { if (!remap.has(i)) { remap.set(i, order.length); order.push(i); } return remap.get(i); });
    const n = order.length;
    const P = new Int16Array(n * 3), N = new Int8Array(n * 3), U = new Uint16Array(n * 2);
    order.forEach((from, to) => {
      for (let k = 0; k < 3; k++) {
        P[to * 3 + k] = Math.round(((position[from * 3 + k] - min[k]) / (max[k] - min[k] || 1)) * 65534 - 32767);
        N[to * 3 + k] = Math.round(b.normal[from * 3 + k] * 127);
      }
      for (let k = 0; k < 2; k++) {
        const at = b.uv[from * 2 + k] - (b.moved?.[from * 2 + k] ?? 0);
        if (at < -0.01 || at > 1.01) throw new Error(`${name}: a texture position lies outside the picture: ${at}`);
        U[to * 2 + k] = Math.round(Math.min(1, Math.max(0, at)) * 65535);
      }
    });
    const id = `${src}/${key}`;
    if (n > 65535) throw new Error(`${name}: too many vertices.`);
    store(P, 3); store(N, 3); store(U, 2); store(new Uint16Array(packed), 1);
    meshes.push({ material: id, vertices: n, count: packed.length });
    if (!materials[id]) {
      const m = b.material, pbr = m.pbrMetallicRoughness ?? {};
      const image = (t, kind) => {
        if (!t) return undefined;
        const from = folder + json.images[json.textures[t.index].source].uri, known = `${from} ${kind}`;
        if (!pictures.has(known)) {
          pictures.set(known, `${key}_${kind}`);
          textures.push({ from, to: `${key}_${kind}.webp`, size, kind });
        }
        return pictures.get(known);
      };
      materials[id] = {
        colour: image(pbr.baseColorTexture, 'c'), normal: image(m.normalTexture, 'n'), rough: image(pbr.metallicRoughnessTexture, 'r'),
        // The first channel of these is empty. As a map of shade it would leave them black.
        ao: (!/fire_escape|aircon_unit|metal_trash_can/.test(m.name) && /_arm_/.test(json.images[json.textures[(pbr.metallicRoughnessTexture ?? m.normalTexture)?.index]?.source]?.uri)) || undefined,
        metal: pbr.metallicFactor ?? 1, glass: m.alphaMode === 'BLEND' && /glass/.test(key) || undefined, cut: m.alphaMode === 'MASK' || undefined,
      };
    }
  }
  models[name] = { ...(file === 'district' && { district: true }), min: min.map((v, i) => round(v + shift[i])), max: max.map((v, i) => round(v + shift[i])), meshes };
  console.log(name.padEnd(18), `${Math.round(total)} -> ${Math.round(kept)}`, models[name].min.join(' '), '|', models[name].max.join(' '));
}
files[file] = gzipSync(Buffer.concat(chunks), { level: 9 });
}
mkdirSync('public/world', { recursive: true });
// Not named .bin: download managers such as IDM take those away from the browser, and the game gets an empty file.
for (const [file, packed] of Object.entries(files)) writeFileSync(`public/world/${file}.mesh`, packed);
writeFileSync('src/world/apartment/models.json', JSON.stringify({ models, materials }));
writeFileSync('tools/textures.json', JSON.stringify(textures, null, 1));
for (const [file, packed] of Object.entries(files)) console.log(file, (packed.length / 1e6).toFixed(2), 'MB');
