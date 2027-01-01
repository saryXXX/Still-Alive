import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAR_LOCKS } from '../../balance/weapons';
import { seeded } from '../../core/random';
import { en } from '../../i18n/en';
import type { Vec3 } from '../../physics/Physics';
import { Reply } from '../apartment/interactables';
import type { MaterialName } from '../apartment/materials';
import { Site } from '../apartment/Site';
import { picture } from '../apartment/textures';
import { markSolid } from '../solid';
import { CASTS } from '../sun';
import { across } from './barrier';
import { BLOCK_LAMPS, LAST, TREES, buildShell, lastBlocks } from './blockShell';
import { BLOCK, BLOCK_EDGE, BLOCK_SECTORS, FRONT, HOUSES, KERB, SHED, SHELTER, WEST_HOUSE, YARD, LAUNDRY, type BlockSector } from './layout';
import { createPlaceLight, placeLit, type PlaceLight } from './light';
import { OpenPlace } from './OpenPlace';
import { letters, weather, type PlaceParts } from './Place';

/** The same sky as over the first street, and lamps of its own. */
function beside(street: PlaceLight): PlaceLight {
  const own = createPlaceLight([BLOCK.west, KERB, YARD.z[0]], [BLOCK.seam, 40, FRONT], { outdoor: true }), { uMin, uMax, uLampAt, uLampLight, uContact, uContactArea } = own;
  return { ...own, ...street, uMin, uMax, uLampAt, uLampLight, uContact, uContactArea };
}

/** The street behind the west barrier. Its plain shapes come from a file, a part at a time; everything else stands here. */
export class Block extends OpenPlace {
  private readonly halves: Record<BlockSector, THREE.Group> = { 's:0:0': new THREE.Group(), 's:-1:0': new THREE.Group() };

  constructor(parts: PlaceParts, street: PlaceLight) {
    super(parts, beside(street), [0, 0, 0]);
    const { b } = this;
    b.drawn = false;
    b.grouped = true;
    for (const sector of BLOCK_SECTORS) buildShell({ b, board: this.board.bind(this), bulb: this.lantern }, sector);
    b.grouped = false;
    b.drawn = true;
    this.fence();
    this.trees();
    this.lastLine();
    this.furniture();
    this.cars();
    this.settle([BLOCK.west, YARD.z[0], BLOCK.seam, FRONT + 0.05], 16);
    this.castShadows();
    // What stands here is only seen together with the ground below it.
    const box = new THREE.Box3(), middle = new THREE.Vector3();
    for (const child of [...this.root.children]) { box.setFromObject(child).getCenter(middle); if (!box.isEmpty()) this.halves[middle.x < BLOCK_EDGE ? 's:-1:0' : 's:0:0'].add(child); }
    this.root.add(...Object.values(this.halves));
    this.halves['s:0:0'].add(this.farWash, this.farShed);
  }

  /** What stands in front of the launderette and the shed while nobody is close enough to look inside. */
  readonly farWash = this.b.detached(() => {
    const { windows, door, top } = LAUNDRY, { b } = this, quiet = { touch: false } as const, z = -0.1;
    for (const [x0, x1] of [...windows, door]) {
      b.box('gloss', '#11181a', [x0, KERB, z], [x1, top, z + 0.03], quiet);
      for (const [a, p, c, q] of [[x0, 2.56, x1, 2.61], [x0, 0.54, x1, 0.6], [x0, KERB, x0 + 0.06, 3.1], [x1 - 0.06, KERB, x1, 3.1], [(x0 + x1) / 2 - 0.03, KERB, (x0 + x1) / 2 + 0.03, 2.56]] as const) b.box('gloss', '#23566b', [a, p, z - 0.03], [c, q, z], quiet);
    }
  });
  readonly farShed = this.b.detached(() => {
    const { door: [d0, d1], window: [w0, w1], sill: [s0, s1], z: [, face] } = SHED, { b } = this, quiet = { touch: false } as const;
    b.box('wood', '#5d6c60', [d0, KERB, face + 0.03], [d1, KERB + 2.05, face + 0.07], { ...quiet, grain: 1 }); b.box('wood', '#171a18', [w0, KERB + s0, face + 0.04], [w1, KERB + s1, face + 0.06], quiet);
  });

  /** Puts the shapes of one part where they belong, still unseen. */
  mount(sector: BlockSector, material: MaterialName, geometry: THREE.BufferGeometry): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, this.materials[material]);
    mesh.name = `shell-${sector}`;
    if (material !== 'glass') mesh.layers.enable(CASTS);
    markSolid(mesh);
    mesh.visible = false;
    this.root.add(mesh);
    return mesh;
  }
  /** Shows or hides everything that stands in one part. */
  show(sector: BlockSector, on: boolean): void { this.halves[sector].visible = on; }

  /** Wire between posts, with the gate to the courtyard in it. */
  private fence(): void {
    const { b } = this, from = HOUSES[22].x[1] + 0.05, to = WEST_HOUSE.x[0] - 0.05, z = -28.6, n = Math.round((to - from) / 0.935), wide = (to - from) / n, scale = wide / 0.934;
    const [g0, g1] = YARD.gate, free = (x: number) => x < g0 || x > g1;
    b.many('fence-panel', Array.from({ length: n }, (_, i) => from + (i + 0.5) * wide).filter(free).map((x) => ({ at: [x, KERB, z] as Vec3, scale })));
    b.many('fence-post', Array.from({ length: Math.floor(n / 3) + 1 }, (_, i) => ({ at: [from + i * 3 * wide, KERB, z] as Vec3 })));
    let wire: THREE.Material | null = null;
    const mesh = (x0: number, x1: number, low: number, high: number) => { if (!wire) return; const sheet = new THREE.PlaneGeometry(x1 - x0, high - low), uv = sheet.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (x1 - x0)) / 0.075, (uv.getY(i) * (high - low)) / 0.075); b.mesh(sheet, wire, [(x0 + x1) / 2, KERB + (low + high) / 2, z]); };
    if (Site.canDraw) {
      const map = picture(128, 128, (c) => {
        c.clearRect(0, 0, 128, 128);
        for (const [colour, width, off] of [['#3f403d', 11, 2], ['#8f918c', 7, 0]] as const) { c.strokeStyle = colour; c.lineWidth = width; c.beginPath(); for (const k of [-128, 0, 128]) { c.moveTo(k + off, 0); c.lineTo(k + 128 + off, 128); c.moveTo(k + 128 + off, 0); c.lineTo(k + off, 128); } c.stroke(); }
      });
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      wire = placeLit(new THREE.MeshStandardMaterial({ map, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide, transparent: true, alphaTest: 0.05 }), this.light);
      mesh(from, g0, 0.05, 2.25); mesh(g1, to, 0.05, 2.25);
    }
    for (const [a, c] of [[from, g0], [g1, to]] as const) { b.solid([a, KERB, z - 0.06], [c, 5, z + 0.06]); b.touch([a, KERB, z - 0.05], [c, KERB + 2.4, z + 0.05]); }
    // The gate in it: two strong posts, a bar above, and a leaf that was never locked from this side.
    const steel = '#6f7873', no = { touch: false } as const;
    for (const x of [g0 - 0.03, g1 + 0.03]) { b.box('metal', steel, [x - 0.035, KERB, z - 0.035], [x + 0.035, KERB + 2.36, z + 0.035], { round: 0.006 }); b.box('metal', steel, [x - 0.042, KERB + 2.36, z - 0.042], [x + 0.042, KERB + 2.385, z + 0.042], { ...no, round: 0.006 }); }
    b.box('metal', steel, [g0, KERB + 2.08, z - 0.025], [g1, KERB + 2.14, z + 0.025], { round: 0.006 }); b.solid([g0, KERB + 2.08, z - 0.05], [g1, 5, z + 0.05]);
    const gate = this.door('courtyard-gate', 'x', z, g0, g1, ['block', 'block'], { floor: KERB, into: -1, name: 'gate', leaf: (a0, a1, top) => {
      const bar = (x0: number, y0: number, x1: number, y1: number) => b.box('metal', steel, [x0, KERB + y0, z - 0.018], [x1, KERB + y1, z + 0.018], { ...no, round: 0.008 });
      bar(a0, 0.06, a0 + 0.036, top); bar(a1 - 0.036, 0.06, a1, top); bar(a0 + 0.036, 0.06, a1 - 0.036, 0.096); bar(a0 + 0.036, top - 0.036, a1 - 0.036, top); bar(a0 + 0.036, 1.0, a1 - 0.036, 1.03);
      b.box('metal', '#59605c', [a0 + 0.02, KERB + 0.95, z - 0.03], [a0 + 0.13, KERB + 1.1, z + 0.03], { ...no, round: 0.008 });
      for (const s of [-1, 1]) b.box('metal', '#a19a8c', [a0 + 0.04, KERB + 1.02, z + s * 0.06 - 0.008], [a0 + 0.17, KERB + 1.04, z + s * 0.06 + 0.008], { ...no, round: 0.006 });
      b.tube('metal', '#a19a8c', [a0 + 0.05, KERB + 1.03, z], 0.12, 0.007, 0.007, { ...no, turn: [Math.PI / 2, 0, 0], segments: 8 });
      mesh(a0 + 0.036, a1 - 0.036, 0.096, top - 0.036);
      b.touch([a0, KERB + 0.06, z - 0.03], [a1, KERB + top, z + 0.03]);
    } });
    gate.title = en.yard.gate;
    this.board([YARD.x[0] + 0.012, KERB + 1.6, -31.9], Math.PI / 2, 0.72, 0.5, (c, w, h) => {
      c.fillStyle = '#d9d3bf'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2f4a44'; c.lineWidth = h * 0.03; c.strokeRect(h * 0.04, h * 0.04, w - h * 0.08, h * 0.92);
      en.yard.rules.forEach((line, i) => letters(c, line, w / 2, h * (0.19 + i * 0.215), h * (i ? 0.1 : 0.14), i ? '#37403c' : '#2f4a44', { fit: w * 0.86 })); weather(c, w, h, 0.8, 17);
    }, { pixels: 320 });
  }

  /** Limes in autumn: a trunk that forks, and clouds of single leaves. */
  private trees(): void {
    const { b } = this, bark = this.materials.wood, leaves = Site.canDraw ? this.foliage() : null, cards = new THREE.BufferGeometry(), up = new THREE.Vector3(0, 1, 0);
    cards.copy(new THREE.PlaneGeometry(1, 1));
    // Lit as part of a round crown, not as single sheets.
    for (const [n, { at: [x, y, z], high, turn }] of TREES.entries()) {
      const random = seeded(977 + n), tips: THREE.Vector3[] = [], wood: THREE.BufferGeometry[] = [];
      const limb = (from: THREE.Vector3, way: THREE.Vector3, long: number, thick: number, depth: number): void => {
        const to = from.clone().addScaledVector(way, long), bend = from.clone().lerp(to, 0.5).add(new THREE.Vector3((random() - 0.5) * long * 0.16, 0, (random() - 0.5) * long * 0.16)), geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, bend, to), depth ? 5 : 8, thick, depth > 1 ? 5 : 9), p = geometry.getAttribute('position'), v = new THREE.Vector3(), rings = depth ? 5 : 8, round = depth > 1 ? 6 : 10;
        const curve = new THREE.QuadraticBezierCurve3(from, bend, to);
        for (let i = 0; i < p.count; i++) { const t = Math.floor(i / round) / rings, c = curve.getPoint(t), flare = depth ? 1 : 1 + 0.55 * Math.exp(-t * 14); v.fromBufferAttribute(p, i).sub(c).multiplyScalar((1 - 0.38 * t) * flare).add(c); p.setXYZ(i, v.x, v.y, v.z); }
        geometry.computeVertexNormals();
        geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(0.13), 3));
        wood.push(geometry);
        if (depth >= 3) { tips.push(to); return; }
        if (depth === 2) tips.push(from.clone().lerp(to, 0.55));
        // From the trunk they leave at different heights, and one goes on upwards.
        const many = depth ? 3 : 7;
        for (let i = 0; i < many; i++) {
          const around = turn + i * 2.4 + random() * 0.6, leader = !depth && i === many - 1, lean = leader ? 0.12 : depth ? 0.5 + 0.4 * random() : 0.62 + 0.35 * random(), start = depth || leader ? to : curve.getPoint(0.62 + (0.38 * i) / many);
          limb(start, new THREE.Vector3(Math.cos(around) * lean, 1 - lean * 0.6, Math.sin(around) * lean).addScaledVector(way, depth ? 0.45 : 0.1).normalize(), long * (depth ? 0.66 : leader ? 0.62 : 0.5 - 0.02 * i) * (0.85 + 0.3 * random()), thick * (leader ? 0.72 : 0.5), depth + 1);
        }
      };
      limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.03, 1, 0.02).normalize(), high * 0.4, 0.13, 0);
      b.mesh(mergeGeometries(wood), bark, [x, y, z]);
      for (const geometry of wood) geometry.dispose();
      b.solid([x - 0.17, KERB, z - 0.17], [x + 0.17, 4, z + 0.17]); b.touch([x - 0.14, KERB, z - 0.14], [x + 0.14, 2.6, z + 0.14]);
      if (!leaves) continue;
      const middle = tips.reduce((sum, tip) => sum.add(tip), new THREE.Vector3()).divideScalar(tips.length), each = 4, mesh = new THREE.InstancedMesh(cards, leaves, tips.length * each), matrix = new THREE.Matrix4(), q = new THREE.Quaternion(), tint = new THREE.Color();
      tips.forEach((tip, i) => {
        for (let k = 0; k < each; k++) {
          const s = 0.5 + 0.42 * random(), at = tip.clone().add(new THREE.Vector3(random() - 0.5, (random() - 0.5) * 0.7, random() - 0.5).multiplyScalar(0.6)), away = at.clone().sub(middle).normalize().addScaledVector(up, 0.35).add(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5)).normalize();
          q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), away).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), random() * 6.28));
          mesh.setMatrixAt(i * each + k, matrix.compose(at, q, new THREE.Vector3(s, s, s)));
          mesh.setColorAt(i * each + k, tint.setHSL(0.075 + 0.06 * random(), 0.6 + 0.2 * random(), 0.34 + 0.16 * random()));
        }
      });
      mesh.position.set(x, y, z);
      mesh.computeBoundingSphere();
      b.root.add(mesh);
    }
  }

  /** A sprig with some leaves missing. */
  private foliage(): THREE.Material {
    const map = picture(256, 256, (c) => {
      const random = seeded(31);
      c.clearRect(0, 0, 256, 256);
      c.strokeStyle = '#4a3a22'; c.lineWidth = 3;
      for (let i = 0; i < 9; i++) { const a = random() * 6.28; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104); c.stroke(); }
      for (let i = 0; i < 74; i++) {
        const a = random() * 6.28, r = 12 + 98 * Math.sqrt(random()), s = 9 + 7 * random();
        c.save(); c.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); c.rotate(random() * 6.28);
        c.fillStyle = `hsl(${40 + random() * 14} 20% ${62 + random() * 34}%)`;
        c.beginPath(); c.moveTo(0, -s); c.bezierCurveTo(s * 1.1, -s * 0.7, s * 0.8, s * 0.7, 0, s); c.bezierCurveTo(-s * 0.8, s * 0.7, -s * 1.1, -s * 0.7, 0, -s); c.fill();
        c.strokeStyle = 'rgb(70 50 20 / 0.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -s); c.lineTo(0, s); c.stroke();
        c.restore();
      }
    });
    return placeLit(new THREE.MeshStandardMaterial({ map, roughness: 0.8, side: THREE.DoubleSide, alphaTest: 0.45 }), this.light);
  }

  /** Concrete, wire and orders where the second street ends. */
  private lastLine(): void {
    const { b } = this, place = across('z', BLOCK.end), thing = this.add(new Reply('barrier-far', 'barrier', en.farBarrier));
    b.many('barrier', lastBlocks());
    thing.at = [BLOCK.end, 1, (LAST.from + LAST.to) / 2];
    b.owned({ thing }, () => { b.touch(place(LAST.from, 0, -0.3), place(LAST.to, 2.3, 0.4)); });
    this.board([BLOCK.end + 0.42, 1.55, -14.2], Math.PI / 2, 1.5, 0.75, (c, w, h) => {
      c.fillStyle = '#c9b23c'; c.fillRect(0, 0, w, h);
      for (let i = -2; i < 16; i++) { c.fillStyle = '#26231f'; c.beginPath(); c.moveTo(i * 44, 0); c.lineTo(i * 44 + 22, 0); c.lineTo(i * 44 - 14, h * 0.14); c.lineTo(i * 44 - 36, h * 0.14); c.fill(); }
      letters(c, en.signs.line[0]!, w / 2, h * 0.42, h * 0.27, '#26231f', { fit: w * 0.9 }); letters(c, en.signs.line[1]!, w / 2, h * 0.72, h * 0.16, '#26231f', { fit: w * 0.9 }); weather(c, w, h, 0.8, 9);
    });
  }

  private furniture(): void {
    const { b } = this, { x: [, s1], z: [back, front] } = SHELTER;
    const put = (name: 'trash-can' | 'trash-can-rusted' | 'utility-box' | 'hydrant' | 'tyre' | 'trashbag' | 'wheelchair', at: Vec3, turn = 0, scale = 1, solid = true) => { b.model(name, at, turn, { scale }); if (solid) b.solid(...b.boxOf(name, at, turn, scale)); };
    this.lamps(BLOCK_LAMPS);
    put('trash-can', [s1 + 0.55, KERB, back - 0.3], 1.2); put('trash-can-rusted', [-36.2, KERB, FRONT - 0.42], 0.4); put('trash-can-rusted', [-61.6, KERB, FRONT - 0.42], 2.2); put('trash-can', [-54.4, KERB, -28.4], 0.9); put('trash-can', [-82.4, KERB, -27.3], 2.7);
    put('trashbag', [-35.6, KERB, FRONT - 0.5], 1.1); put('trashbag', [-36.7, KERB, FRONT - 0.8], 2.6, 0.9); put('trashbag', [-62.3, KERB, FRONT - 0.5], 0.3); put('trashbag', [-55.3, KERB, -26.7], 1.9); put('trashbag', [-55.9, KERB, -26.5], 0.2, 0.85); put('trashbag', [-83.2, KERB, -27.1], 4.1);
    // What the people of the courtyard threw away.
    put('trash-can', [-40.6, KERB, -30.4], 0.3); put('trash-can', [-39.8, KERB, -30.5], 1.9); put('trash-can-rusted', [-39.1, KERB, -30.3], 4); put('trashbag', [-40.3, KERB, -31.2], 0.6); put('trashbag', [-39.3, KERB, -31.0], 2.2, 0.9); put('tyre', [-29.6, KERB + 0.02, -31.5], 0.9);
    put('utility-box', [-45.75, KERB, FRONT - 0.35], Math.PI); put('utility-box', [-63.7, KERB, HOUSES[24].front + 0.45], 0);
    put('hydrant', [-33.2, KERB, -4.95], 1.1); put('hydrant', [-71.6, KERB, -22.75], 2.9); put('tyre', [-59.4, 0.02, -23.9], 1.2);
    for (const [x, z, turn] of [[-37.2, -9.6, 0.2], [-57.8, -19.4, 1.1], [-79.4, -10.8, 0.6]] as const) b.model('manhole', [x, -0.05, z], turn);
    b.model('plant-large', [-52.4, KERB, FRONT - 0.5], 1); 
    // Whoever wanted to leave by bus left this behind.
    for (const [id, name, at, turn, scale] of [
      ['luggage-w-1', 'suitcase', [-49.6, KERB, -3.75], 0.5, 1], ['luggage-w-2', 'box', [-51.9, KERB, -3.9], 1.3, 0.95], ['luggage-w-3', 'suitcase-stickers', [-72.6, KERB, -1.1], 2.6, 1], ['luggage-w-4', 'crate', [-46.9, KERB, -28.0], 0.2, 1], ['luggage-w-5', 'suitcase', [-85.2, 0, -8.8], 1.8, 1],
      ['luggage-w-6', 'crate', [-27.3, KERB, -42.1], 0.25, 1], ['luggage-w-7', 'box', [-40.7, KERB, -48.9], 0.9, 1],
    ] as const) { this.luggage(id, name, at, turn, scale); b.solid(...b.boxOf(name, at, turn, scale)); }
    // A timetable and a poster, in the frame at the end of the shelter.
    const thing = this.add(new Reply('bus-stop', 'sign', en.shelter)), middle = (back + front) / 2;
    thing.at = [s1, 1.4, middle];
    for (const s of [-1, 1]) this.board([s1 + s * 0.064, KERB + 1.3, middle], s * (Math.PI / 2), 1.06, 1.6, (c, w, h) => {
      c.fillStyle = s > 0 ? '#25424d' : '#e4dfd0'; c.fillRect(0, 0, w, h);
      if (s > 0) { letters(c, en.signs.stayIn[1]!, w / 2, h * 0.36, h * 0.13, '#eadfb8', { fit: w * 0.84 }); letters(c, en.signs.stayIn[2]!, w / 2, h * 0.52, h * 0.09, '#eadfb8', { fit: w * 0.84 }); letters(c, en.signs.stayIn[3]!, w / 2, h * 0.66, h * 0.05, '#c9c2a4', { fit: w * 0.84 }); } else {
        c.fillStyle = '#8b2f26'; c.fillRect(0, 0, w, h * 0.13); letters(c, 'BUS 14', w / 2, h * 0.068, h * 0.08, '#f0ead9');
        for (let r = 0; r < 18; r++) for (let k = 0; k < 6; k++) letters(c, `${String(5 + r).padStart(2, '0')}:${String((k * 8 + r) % 60).padStart(2, '0')}`, w * (0.12 + k * 0.152), h * (0.18 + r * 0.044), h * 0.022, '#34302b', { weight: 400 });
      }
      weather(c, w, h, 0.7, 5 + s);
    }, { pixels: 384 });
    b.owned({ thing }, () => { b.touch([s1 - 0.08, KERB + 0.3, front], [s1 + 0.08, 2.4, back]); });
  }

  private cars(): void {
    const { park, b } = this;
    const S = Math.PI / 2;
    park('saloon', [-34.6, 0, -6.1], S - 0.05, { colour: '#7b8186' }, true, 'w-saloon');
    park('estate', [-58.6, 0, -6.2], -S + 0.06, { colour: '#2d3b33', flat: [1] }, true, 'w-estate');
    park('coupe', [-50.4, 0, -24.5], S + 0.04, { colour: '#8c3326' }, true, 'w-coupe');
    park('hatch', [-66.8, 0, -13.4], 2.2, { colour: '#c2b48a' }, true, 'w-hatch');
    park('van', [-77.6, 0, -7.6], S + 0.2, { colour: '#4b5f70', flat: [2] }, true, 'w-van');
    const covered: Vec3 = [-73.6, 0, -20.6];
    b.model('covered-car', covered, -S, { touch: false }); b.block(covered, [1.78, 1.4, 4.36], -S);
  }

  /** Decides which cars are locked. One of them never is. */
  lockCars(seed: number): void {
    const random = seeded((seed ^ 0x71c3a2e5) >>> 0);
    for (const { lock, boot } of this.parked) {
      const [held, shut, armed] = [random(), random(), random()], easy = boot.id === 'boot-w-saloon';
      lock.held = !easy && held < CAR_LOCKS.locked;
      lock.armed = lock.held && armed < CAR_LOCKS.alarm;
      boot.locked = !easy && shut < CAR_LOCKS.bootLocked;
    }
  }
}
