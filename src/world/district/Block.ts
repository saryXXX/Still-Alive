import * as THREE from 'three';
import { CAR_LOCKS } from '../../balance/weapons';
import { seeded } from '../../core/random';
import { en } from '../../i18n/en';
import type { Vec3 } from '../../physics/Physics';
import { Chained, Reply, type Padlocked, type Walker } from '../apartment/interactables';
import { Site } from '../apartment/Site';
import { picture } from '../apartment/textures';
import { across } from './barrier';
import { BLOCK_LAMPS, LAST, TREES, buildShell, lastBlocks } from './blockShell';
import { BACK_GATE, BLOCK, BLOCK_EDGE, BLOCK_SECTORS, FRONT, HOUSES, KERB, SHED, SHELTER, WEST_HOUSE, YARD, LAUNDRY } from './layout';
import { beside, placeLit, type PlaceLight } from './light';
import { OpenPlace } from './OpenPlace';
import { letters, weather, type PlaceParts } from './Place';
import { plantTrees } from './trees';

/** The street behind the west barrier. Its plain shapes come from a file, a part at a time; everything else stands here. */
export class Block extends OpenPlace {
  constructor(parts: PlaceParts, street: PlaceLight) {
    super(parts, beside(street, [BLOCK.west, KERB, YARD.z[0]], [BLOCK.seam, 40, FRONT]), [0, 0, 0]);
    const { b } = this;
    this.shell(BLOCK_SECTORS, (kit, sector) => buildShell(kit, sector));
    this.fence();
    this.backGate = this.wayOut();
    plantTrees(b, this.materials.wood, this.light, TREES);
    this.lastLine();
    this.furniture();
    this.cars();
    this.settle([BLOCK.west, YARD.z[0], BLOCK.seam, FRONT + 0.05], 16);
    this.castShadows();
    this.divide(({ x }) => (x < BLOCK_EDGE ? 's:-1:0' : 's:0:0'));
    this.halves.get('s:0:0')!.add(this.farWash, this.farShed);
  }

  /** From the courtyard into the park. */
  readonly backGate: Padlocked;
  private readonly chain = new THREE.Group();
  private wayOut(): Padlocked {
    const { b } = this, { x: [x0, x1], z } = BACK_GATE, no = { touch: false } as const, iron = '#454b49';
    // Boards on a frame of angle iron, painted green once, and spikes above.
    const gate = this.door('park-gate', 'x', z, x0, x1, ['block', 'park'], { floor: KERB, into: -1, name: 'gate', make: (...all) => new Chained(en.yard.chained, en.yard.unchained, ...all), leaf: (a0, a1, top) => {
      const n = 7, w = (a1 - a0) / n;
      for (let i = 0; i < n; i++) b.box('wood', ['#4d5f4c', '#45563f', '#55684f'][(i * 5) % 3]!, [a0 + i * w + 0.003, KERB + 0.05, z - 0.011], [a0 + (i + 1) * w - 0.003, KERB + top - 0.03 * (i % 2), z + 0.011], { round: 0.003, grain: 1 });
      for (const s of [-1, 1]) for (const y of [0.22, 1.02, top - 0.2]) b.box('metal', iron, [a0, KERB + y, z + s * 0.015 - 0.004], [a1, KERB + y + 0.045, z + s * 0.015 + 0.004], { ...no, round: 0.002 });
      for (const s of [-1, 1]) for (const y of [0.24, top - 0.18]) for (const u of [0.12, 0.34, 0.56]) b.ball('metal', '#5a605d', [a1 - u, KERB + y, z + s * 0.021], [0.009, 0.009, 0.005]);
      for (const s of [-1, 1]) { b.tube('metal', '#8b8678', [a0 + 0.1, KERB + 0.98, z + s * 0.055], 0.15, 0.008, 0.008, { ...no, segments: 8 }); for (const y of [0.91, 1.05]) b.box('metal', '#8b8678', [a0 + 0.092, KERB + y - 0.006, Math.min(z, z + s * 0.055)], [a0 + 0.108, KERB + y + 0.006, Math.max(z, z + s * 0.055)], no); }
      b.touch([a0, KERB + 0.05, z - 0.03], [a1, KERB + top, z + 0.03]);
    } }) as Padlocked;
    gate.title = en.yard.back;
    // A chain from the handle around a ring in the post, on the side of the yard.
    this.chain.add(b.detached(() => {
      const from = new THREE.Vector3(x0 + 0.12, KERB + 0.93, z + 0.075), to = new THREE.Vector3(x0 - 0.05, KERB + 0.98, z + 0.17), line = new THREE.CatmullRomCurve3([from, new THREE.Vector3(x0 + 0.05, KERB + 0.84, z + 0.12), to, new THREE.Vector3(x0 + 0.03, KERB + 0.97, z + 0.16), new THREE.Vector3(x0 + 0.13, KERB + 0.99, z + 0.08)]), n = 17, up = new THREE.Vector3(0, 0, 1);
      for (let i = 0; i < n; i++) {
        const at = line.getPointAt((i + 0.5) / n), way = line.getTangentAt((i + 0.5) / n), link = new THREE.TorusGeometry(0.0125, 0.0036, 6, 12).scale(0.72, 1.28, 1).rotateY(i % 2 ? Math.PI / 2 : 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way));
        b.shape('metal', i % 3 ? '#9a9c97' : '#86796a', link, [at.x, at.y, at.z]);
      }
      b.shape('metal', '#6e706b', new THREE.TorusGeometry(0.03, 0.006, 8, 18).lookAt(up), [x0 - 0.05, KERB + 0.98, z + 0.16]);
      const [lx, ly, lz] = [x0 + 0.05, KERB + 0.79, z + 0.125];
      b.box('metal', '#9c8246', [lx - 0.03, ly - 0.055, lz - 0.014], [lx + 0.03, ly, lz + 0.014], { ...no, round: 0.007 }); b.box('metal', '#6a5a34', [lx - 0.006, ly - 0.042, lz + 0.0135], [lx + 0.006, ly - 0.016, lz + 0.0155], no);
      b.shape('metal', '#a9aca9', new THREE.TorusGeometry(0.02, 0.0055, 8, 20, Math.PI), [lx, ly + 0.02, lz]); for (const s of [-1, 1]) b.tube('metal', '#a9aca9', [lx + s * 0.02, ly + 0.009, lz], 0.024, 0.0055, 0.0055, { ...no, segments: 8 });
    }));
    this.root.add(this.chain);
    return gate;
  }
  override update(seconds: number, player: Walker): void { super.update(seconds, player); this.chain.visible = this.backGate.whole; }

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
