import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { seeded } from '../../core/random';
import { en } from '../../i18n/en';
import type { CarName } from '../district/cars';
import { actor, filmCar, filmCars, glint, halo, lorry, painted, rough, serviceCar, sleeper, type Actor, type Role } from './props';

/** A small film set with its own camera. `play` moves what moves. */
export interface FilmSet { scene: THREE.Scene; camera: THREE.PerspectiveCamera; play(seconds: number): void; }
type V = readonly [number, number, number];
const matt = (color: string, roughness = 0.9, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
const glow = (color: string, strength = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) });

function builder(scene: THREE.Object3D) {
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, at: V, turn: V = [0, 0, 0]) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at);
    mesh.rotation.set(...turn);
    scene.add(mesh);
    return mesh;
  };
  return {
    add,
    box: (size: V, material: THREE.Material, at: V, turn?: V) => add(new THREE.BoxGeometry(...size), material, at, turn),
    pole: (radius: number, height: number, material: THREE.Material, at: V, turn?: V) => add(new THREE.CylinderGeometry(radius, radius, height, 10), material, at, turn),
  };
}

/** Someone lying under a blanket: a surface raised by the head, chest, hips, knees and feet. */
function blanket(random: () => number): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(0.78, 1.62, 22, 44).rotateX(-Math.PI / 2), p = geometry.attributes.position as THREE.BufferAttribute;
  const bumps = [[0, -0.56, 0.19, 0.26, 0.21], [0, -0.2, 0.17, 0.3, 0.17], [0, 0.12, 0.17, 0.22, 0.15], [-0.1, 0.42, 0.09, 0.2, 0.15 + random() * 0.1], [0.1, 0.42, 0.09, 0.2, 0.13], [-0.08, 0.72, 0.08, 0.09, 0.17], [0.08, 0.72, 0.08, 0.09, 0.17]] as const;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let y = 0;
    for (const [bx, bz, w, l, h] of bumps) y = Math.max(y, h * Math.exp(-(((x - bx) / w) ** 2) - ((z - bz) / l) ** 2));
    y += 0.008 * Math.sin(x * 31 + z * 13) + 0.006 * Math.sin(z * 37 - x * 17);
    // It hangs over the sides.
    const over = Math.max(0, Math.abs(x) - 0.31);
    p.setXYZ(i, x - Math.sign(x) * over * 0.75, y - over * 2.4, z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Ward corridor seen by a security camera under the ceiling. Every bed is taken. */
function hospital(): FilmSet {
  const scene = new THREE.Scene(), random = seeded(41), { add, box, pole } = builder(scene);
  scene.background = new THREE.Color('#05080a');
  scene.fog = new THREE.Fog('#0c1413', 9, 30);
  const wall = matt('#a9b8ae'), low = matt('#5f7d74', 0.6), floor = matt('#8b938e', 0.28, { metalness: 0.05 }), ceiling = matt('#b9beb8'), steel = matt('#aeb4b6', 0.35, { metalness: 0.7 }), cloth = matt('#c6d0d2'), blue = matt('#6d8c9d'), white = matt('#e2e3dd'), dark = matt('#2a3331', 0.7);
  box([2.9, 0.1, 34], floor, [0, -0.05, -15]);
  box([2.9, 0.1, 34], ceiling, [0, 2.65, -15]);
  for (const side of [-1, 1]) {
    box([0.1, 2.7, 34], wall, [side * 1.5, 1.3, -15]);
    box([0.03, 0.95, 34], low, [side * 1.44, 0.48, -15]);
    box([0.06, 0.12, 34], matt('#8a6f55', 0.5), [side * 1.41, 0.94, -15]);
    for (let i = 0; i < 7; i++) {
      const z = -2.6 - i * 4.4 - (side > 0 ? 1.8 : 0);
      box([0.05, 2.12, 1.1], matt('#7d8f88', 0.5), [side * 1.45, 1.06, z]);
      box([0.06, 0.55, 0.26], dark, [side * 1.44, 1.5, z + 0.24]);
      pole(0.014, 0.16, steel, [side * 1.4, 1, z - 0.42], [Math.PI / 2, 0, 0]);
    }
  }
  box([2.9, 2.7, 0.1], wall, [0, 1.3, -31]);
  const lamps: { panel: THREE.MeshBasicMaterial; light?: THREE.PointLight; on: number; fails: boolean }[] = [];
  for (let i = 0; i < 9; i++) {
    const z = -1 - i * 3.3, on = [1, 1, 0, 1, 0.9, 0, 1, 0, 0.8][i]!, panel = glow('#e9f5ea', on * 1.6 + 0.03);
    box([0.62, 0.02, 1.22], panel, [0, 2.59, z]);
    let light: THREE.PointLight | undefined;
    if (on && i < 7) { light = new THREE.PointLight('#dcefe2', 5 * on, 9, 1.8); light.position.set(0, 2.35, z); scene.add(light); }
    lamps.push({ panel, on, fails: i === 3, ...(light && { light }) });
  }
  scene.add(new THREE.HemisphereLight('#a8c4ba', '#38433f', 0.55));
  const breathing: { mesh: THREE.Object3D; pace: number }[] = [];
  // Beds stand along both walls, a little crooked, as if pushed there in a hurry.
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1, z = -2.7 - i * 2.05, bed = new THREE.Group(), b = builder(bed);
    b.box([0.76, 0.06, 1.98], steel, [0, 0.56, 0]);
    b.box([0.72, 0.13, 1.94], white, [0, 0.65, 0]);
    b.add(new THREE.SphereGeometry(1, 16, 10).scale(0.27, 0.075, 0.17), white, [0, 0.74, -0.78]);
    const head = sleeper((['m2', 'f1', 'm4', 'f2'] as const)[i % 4]!); head.position.set(0.02, 0.72, -0.98); head.rotation.z = (random() - 0.5) * 0.5; bed.add(head);
    const cover = b.add(blanket(random), i % 3 === 1 ? blue : cloth, [0, 0.72, 0.16]);
    breathing.push({ mesh: cover, pace: 1.3 + random() * 1.2 });
    for (const x of [-0.39, 0.39]) { b.pole(0.012, 1.2, steel, [x, 0.86, 0], [Math.PI / 2, 0, 0]); for (const at of [-0.55, 0, 0.55]) b.pole(0.009, 0.28, steel, [x, 0.72, at]); }
    for (const x of [-0.3, 0.3]) for (const at of [-0.85, 0.85]) { b.pole(0.014, 0.5, steel, [x, 0.3, at]); b.add(new THREE.TorusGeometry(0.05, 0.017, 8, 14), dark, [x, 0.067, at], [0, Math.PI / 2, 0]); }
    if (i % 4 !== 2) { b.pole(0.011, 1.85, steel, [side * -0.44, 0.93, -0.86]); b.box([0.12, 0.19, 0.04], matt('#cfdde0', 0.2, { transparent: true, opacity: 0.8 }), [side * -0.44, 1.72, -0.86]); b.pole(0.003, 0.95, white, [side * -0.36, 1.2, -0.72], [0.28, 0, 0.2]); }
    b.add(new THREE.PlaneGeometry(1.1, 2.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0a100e', transparent: true, opacity: 0.42, depthWrite: false }), [0, 0.006, 0]);
    bed.position.set(side * 0.93, 0, z);
    bed.rotation.y = (random() - 0.5) * 0.14 + (i % 3 === 1 ? Math.PI : 0);
    scene.add(bed);
  }
  // Too few to look after them: two who hurry, one who bends over a bed, and somebody who waits.
  const staff = ([
    { body: 'f1', at: [0.05, 0, -5.4], yaw: 0.9, wears: 'gown', motion: { search: 1 } }, { body: 'm4', at: [0.1, 0, -16], yaw: 0.02, wears: 'scrubs', motion: { speed: 0.95 } }, { body: 'f2', at: [-0.2, 0, -12.4], yaw: Math.PI + 0.1, wears: 'gown', motion: { speed: 0.8 } }, { body: 'm2', at: [0.35, 0, -8.6], yaw: -1.2, motion: { weak: 0.8 } },
  ] satisfies Role[]).map(actor);
  for (const { object } of staff) scene.add(object);
  // Things left on the floor.
  for (let i = 0; i < 14; i++) box([0.12 + random() * 0.1, 0.004, 0.16 + random() * 0.08], i % 3 ? white : blue, [(random() - 0.5) * 1, 0.006, -1.6 - random() * 14], [0, random() * 3, 0]);
  add(new THREE.CylinderGeometry(0.17, 0.14, 0.42, 14), matt('#a08a3a'), [0.2, 0.21, -5.6], [0, 0, 1.45]);
  const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.05, 60);
  camera.position.set(0.62, 2.42, 0.5);
  return {
    scene, camera,
    play(t) {
      camera.rotation.set(-0.36, 0.13 + 0.05 * Math.sin(t * 0.35), 0, 'YXZ');
      for (const { panel, light, on, fails } of lamps) {
        if (!fails) continue;
        // One tube fails slowly. It never flickers faster than twice a second.
        const level = on * (0.55 + 0.45 * Math.tanh(4 * Math.sin(t * 2.1 + Math.sin(t * 0.9) * 2)));
        panel.color.set('#e9f5ea').multiplyScalar(0.06 + 1.5 * level);
        if (light) light.intensity = 5 * level;
      }
      for (const one of staff) one.play(t);
      for (const { mesh, pace } of breathing) mesh.scale.y = 1 + 0.045 * Math.sin(t * pace * 2 + pace * 9);
    },
  };
}

/** A closed road at night: an army lorry, police, soldiers, and cars as far as one can see. */
function road(): FilmSet {
  const scene = new THREE.Scene(), random = seeded(9), { add, box, pole } = builder(scene), cars = filmCars(), cast: Actor[] = [];
  scene.background = painted(16, 512, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#05070b'); g.addColorStop(0.42, '#0c1017'); g.addColorStop(0.52, '#251f1d'); g.addColorStop(1, '#0b0d11'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  scene.fog = new THREE.FogExp2('#171718', 0.014);
  const tar = rough('#26282a', 3, 0), wet = rough('#7d7d7d', 12, 0); tar.repeat.set(16, 34); wet.repeat.set(5, 11); wet.colorSpace = THREE.NoColorSpace;
  const grain = rough('#808080', 21, 0); grain.colorSpace = THREE.NoColorSpace; grain.repeat.set(16, 34);
  const concrete = matt('#ffffff', 0.86, { map: rough('#96948b', 14, 70), bumpMap: rough('#808080', 15, 20), bumpScale: 1.2 }), stripe = matt('#b3afa2', 0.55), black = matt('#101214', 0.5), steel = matt('#7d8386', 0.38, { metalness: 0.75 });
  box([90, 0.1, 190], new THREE.MeshStandardMaterial({ map: tar, roughnessMap: wet, roughness: 0.62, bumpMap: grain, bumpScale: 1.5, metalness: 0 }), [0, -0.05, -80]);
  for (let i = 0; i < 26; i++) for (const x of [-3.6, 3.6]) box([0.14, 0.012, 2.6], stripe, [x, 0.006, 4 - i * 6]);
  for (const side of [-1, 1]) {
    box([0.16, 0.012, 190], stripe, [side * 11, 0.006, -80]);
    // Crash rail with its two waves, on posts, and the bank behind it.
    for (const y of [0.56, 0.74]) add(new THREE.CylinderGeometry(0.075, 0.075, 180, 10, 1).rotateX(Math.PI / 2).scale(0.5, 1, 1), steel, [side * 12.1, y, -80]);
    for (let i = 0; i < 40; i++) box([0.1, 0.8, 0.12], steel, [side * 12.22, 0.4, 4 - i * 4]);
    add(new THREE.PlaneGeometry(30, 190).rotateX(-Math.PI / 2), matt('#1b2016', 1), [side * 27, 0.9, -80], [0, 0, side * 0.12]);
  }
  // Bare trees along the banks, and the lights of the city far behind.
  const bark = matt('#0c0d0b', 1), twig = new THREE.CylinderGeometry(0.012, 0.06, 1, 5).translate(0, 0.5, 0), grown: THREE.Matrix4[] = [];
  const grow = (at: THREE.Matrix4, long: number, left: number) => { grown.push(at.clone().multiply(new THREE.Matrix4().makeScale(long * 1.4, long, long * 1.4))); if (left) for (let i = 0; i < 3; i++) grow(at.clone().multiply(new THREE.Matrix4().makeTranslation(0, long * (0.55 + 0.2 * i), 0)).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((random() - 0.5) * 1.5, random() * 6, (random() - 0.5) * 1.5))), long * (0.55 + random() * 0.15), left - 1); };
  for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1; grow(new THREE.Matrix4().makeTranslation(side * (16 + random() * 9), 1.2, -8 - i * 5 - random() * 4), 3 + random() * 1.8, 3); }
  const wood = new THREE.InstancedMesh(twig, bark, grown.length); grown.forEach((m, i) => wood.setMatrixAt(i, m)); wood.frustumCulled = false; scene.add(wood);
  add(new THREE.PlaneGeometry(260, 34), new THREE.MeshBasicMaterial({ fog: false, transparent: true, map: painted(2048, 256, (c, w, h) => {
    const r = seeded(77); c.clearRect(0, 0, w, h);
    for (let x = 0; x < w;) { const wide = 24 + r() * 60, high = 40 + r() ** 2 * 170; c.fillStyle = '#0d0f13'; c.fillRect(x, h - high, wide, high); for (let y = h - high + 6; y < h - 8; y += 9) for (let u = x + 4; u < x + wide - 5; u += 8) if (r() < 0.16) { c.fillStyle = r() < 0.75 ? '#8a6436' : '#6f7f86'; c.fillRect(u, y, 3, 4); } x += wide + (r() < 0.3 ? 10 : -4); }
  }) }), [0, 12, -165]);
  // Lamps over the road, some of them out.
  for (let i = 0; i < 9; i++) for (const side of [-1, 1]) {
    const z = -6 - i * 17, on = (i * 3 + (side > 0 ? 1 : 0)) % 7 !== 2;
    add(new THREE.CylinderGeometry(0.06, 0.11, 8.6, 10), steel, [side * 13, 4.3, z]); add(new THREE.CylinderGeometry(0.045, 0.055, 2.6, 8).rotateZ(side * 1.42), steel, [side * 11.75, 8.72, z]); add(new RoundedBoxGeometry(0.75, 0.14, 0.3, 2, 0.05), black, [side * 10.4, 8.86, z]);
    if (on) { box([0.5, 0.02, 0.2], glow('#ffc887', 5), [side * 10.4, 8.78, z]); scene.add(halo('#ffb868', 4.6, [side * 10.4, 8.75, z], 0.42), glint('#ff9d4a', 3.2, 15, [side * 9.8, 0.02, z + 6], 0.09)); }
  }
  // A sign bridge with its last message.
  for (const x of [-12.4, 12.4]) box([0.3, 7.2, 0.3], steel, [x, 3.6, -27]);
  for (const y of [6.2, 7.1]) box([25, 0.14, 0.14], steel, [0, y, -27]); for (let i = 0; i < 25; i++) box([0.06, 1.24, 0.06], steel, [-12 + i, 6.65, -27], [0, 0, i % 2 ? 0.8 : -0.8]);
  const [ring, centre, closed] = en.news.gantry as [string, string, string];
  add(new THREE.PlaneGeometry(6.4, 2.5), new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.4, map: null, emissiveMap: painted(768, 300, (c, w, h) => { c.fillStyle = '#123f6e'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d9dde0'; c.lineWidth = 7; c.strokeRect(12, 12, w - 24, h - 24); c.fillStyle = '#e6e9ea'; c.font = '600 74px Bahnschrift, Arial, sans-serif'; c.fillText(ring, 46, 118); c.font = '700 88px Bahnschrift, Arial, sans-serif'; c.fillText(centre, 46, 228); c.font = '700 110px Arial'; c.fillText('↑', w - 110, 212); }), color: '#0a2036' }), [-5.4, 6.7, -26.8]);
  box([5.6, 1.7, 0.2], black, [4.6, 6.7, -26.9]);
  add(new THREE.PlaneGeometry(5.3, 1.4), new THREE.MeshBasicMaterial({ fog: false, map: painted(848, 224, (c, w, h) => {
    c.fillStyle = '#fff'; c.font = '700 40px Consolas, monospace'; c.textAlign = 'center'; c.fillText(closed, 212, 42);
    // One lamp for every point of the letters.
    const dots = c.getImageData(0, 0, 424, 56).data; c.fillStyle = '#080808'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < 28; y++) for (let x = 0; x < 106; x++) { const on = dots[(y * 2 * 424 + x * 4 + 2) * 4 + 3]! > 90 && y > 2; c.fillStyle = on ? '#ffae3a' : '#1b1712'; c.beginPath(); c.arc(x * 8 + 4, y * 8 + 4, on ? 3.6 : 1.6, 0, 7); c.fill(); }
  }) }), [4.6, 6.7, -26.78]);
  // Concrete blocks across all lanes, one pushed aside, with reflectors and a lamp on every second one.
  const profile = new THREE.Shape([[-0.32, 0], [0.32, 0], [0.32, 0.08], [0.12, 0.34], [0.09, 0.86], [-0.09, 0.86], [-0.12, 0.34], [-0.32, 0.08]].map(([x, y]) => new THREE.Vector2(x, y)));
  const block = new THREE.ExtrudeGeometry(profile, { depth: 2.7, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }).translate(0, 0, -1.35).rotateY(Math.PI / 2), uv = block.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.45, uv.getY(i) * 0.45);
  const signal = matt('#ffffff', 0.35, { map: painted(256, 48, (c, _, h) => { for (let i = -1; i < 9; i++) { c.fillStyle = i % 2 ? '#dcd8cc' : '#a92a20'; c.beginPath(); c.moveTo(i * 34, 0); c.lineTo(i * 34 + 34, 0); c.lineTo(i * 34 + 14, h); c.lineTo(i * 34 - 20, h); c.fill(); } }) });
  const ambers: THREE.Sprite[] = [];
  for (let i = 0; i < 8; i++) {
    const odd = i === 5, one = new THREE.Group(), b = builder(one);
    b.add(block, concrete, [0, 0, 0]); b.box([1.5, 0.2, 0.012], signal, [0, 0.62, 0.125], [-0.06, 0, 0]);
    for (const x of [-0.85, 0.85]) b.add(new THREE.TorusGeometry(0.06, 0.012, 6, 14, Math.PI), steel, [x, 0.87, 0]);
    if (i % 2) { b.box([0.16, 0.2, 0.07], black, [0, 0.98, 0]); b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.075, 20).rotateX(Math.PI / 2), glow('#ff9a2a', 2.4), [0, 1.16, 0]); const amber = halo('#ff9a2a', 1.3, [0, 1.16, 0.07], 0.9); one.add(amber); ambers.push(amber); }
    one.position.set(-10 + i * 2.85, 0, odd ? -7.1 : -8.2 + (random() - 0.5) * 0.2); one.rotation.y = odd ? 0.5 : (random() - 0.5) * 0.06;
    scene.add(one);
  }
  const truck = lorry(); truck.position.set(-6.3, 0, -13.4); truck.rotation.y = 0.95; scene.add(truck);
  const patrol = serviceCar('police', cars, true), ambulance = serviceCar('ambulance', cars), second = serviceCar('police', cars);
  patrol.object.position.set(3.3, 0, -12.6); patrol.object.rotation.y = -0.85; ambulance.object.position.set(8.4, 0, -16.4); ambulance.object.rotation.y = -1.05; second.object.position.set(-1.6, 0, -18.2); second.object.rotation.y = 0.5;
  const service = [patrol, ambulance, second]; for (const { object } of service) scene.add(object);
  // Those who wait on the other side, with their lights towards us.
  const NAMES: CarName[] = ['saloon', 'estate', 'hatch', 'van', 'coupe', 'limousine', 'sport'], PAINTS = ['#2b3238', '#5b2622', '#7d8082', '#22303f', '#9a9488', '#38423a', '#141618'];
  for (let i = 0; i < 24; i++) {
    const lane = [-7.3, 0.3, 7.3][i % 3]!, z = -25 - Math.floor(i / 3) * 7.4 - random() * 1.6, car = filmCar(NAMES[(i * 3 + 1) % 7]!, PAINTS[(i * 5) % 7]!, cars, i % 7 !== 4, 1.9);
    car.position.set(lane + (random() - 0.5) * 0.9, 0, z); car.rotation.y = (random() - 0.5) * 0.12;
    scene.add(car);
  }
  // Soldiers hold the line. One explains it to a driver who has walked up to it.
  for (const role of [
    { body: 'm4', at: [-2.2, 0, -10], yaw: 0.35, wears: 'soldier' }, { body: 'm2', at: [1.05, 0, -9.6], yaw: 2.6, wears: 'soldier', motion: { ask: 1, speak: 1 } }, { body: 'f2', at: [1.6, 0, -10.9], yaw: -0.5, motion: { ask: 1 } },
    { body: 'm4', at: [5.3, 0, -10.1], yaw: -0.4, wears: 'officer' }, { body: 'm2', at: [-4.3, 0, -10.6], yaw: 1.2, wears: 'soldier', motion: { look: 0.6 } }, { body: 'f1', at: [6.6, 0, -13.2], yaw: 0.6, wears: 'gown', motion: { search: 1 } },
    { body: 'm4', at: [-3.4, 0, -5.4], yaw: 2.9, wears: 'soldier', motion: { look: -0.5 } }, { body: 'm2', at: [-0.7, 0, -21], yaw: 0.1, far: true, motion: { speed: 0.7 } }, { body: 'f1', at: [3.9, 0, -23], yaw: -0.2, far: true },
  ] satisfies Role[]) { const one = actor(role); cast.push(one); scene.add(one.object); }
  // Working lights on a trailer.
  pole(0.05, 5, steel, [7.9, 2.6, -10.2]); box([1.1, 0.7, 1.7], matt('#a8791c', 0.5), [7.9, 0.75, -10.4]); for (const x of [-0.62, 0.62]) add(new THREE.TorusGeometry(0.22, 0.09, 10, 24), black, [7.9 + x, 0.31, -10.4], [0, Math.PI / 2, 0]);
  for (const x of [-0.5, 0.5]) for (const y of [4.75, 5.25]) { box([0.62, 0.4, 0.16], black, [7.9 + x, y, -10.2], [0.4, -0.3, 0]); box([0.54, 0.32, 0.02], glow('#fff6e0', 6), [7.88 + x, y - 0.03, -10.1], [0.4, -0.3, 0]); }
  scene.add(halo('#fff0d0', 4.4, [7.9, 5, -9.95], 0.6));
  const flood = new THREE.SpotLight('#ffeccb', 330, 46, 0.95, 0.7, 1.55); flood.position.set(7.9, 5, -9.6); flood.target.position.set(-2, 0.4, -9.6);
  const front = new THREE.PointLight('#c9d6e8', 30, 30, 1.45); front.position.set(-1.5, 4.6, 1);
  const behind = new THREE.PointLight('#ffb878', 60, 36, 1.5); behind.position.set(-3, 7, -20);
  scene.add(flood, flood.target, front, behind, new THREE.HemisphereLight('#53637a', '#1a1a1a', 0.75));
  for (let i = 0; i < 6; i++) {
    const at: V = [-9 + i * 3.4 + random(), 0, -5.9 - random() * 0.8], cone = new THREE.Group(), b = builder(cone);
    b.add(new THREE.CylinderGeometry(0.03, 0.155, 0.66, 20), matt('#d2511c', 0.55), [0, 0.35, 0]); for (const [y, r0, r1] of [[0.32, 0.092, 0.117], [0.5, 0.06, 0.08]] as const) b.add(new THREE.CylinderGeometry(r0, r1, 0.11, 20), stripe, [0, y, 0]); b.add(new RoundedBoxGeometry(0.4, 0.04, 0.4, 2, 0.015), black, [0, 0.02, 0]);
    cone.position.set(...at); if (i === 4) { cone.rotation.set(0, 0.7, 1.42); cone.position.y = 0.16; } scene.add(cone);
  }
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 260);
  return {
    scene, camera,
    play(t) {
      // Held by hand, from behind the line.
      camera.position.set(0.9 + 0.5 * Math.sin(t * 0.22) + 0.02 * Math.sin(t * 2.3), 1.9 + 0.018 * Math.sin(t * 3.1), 2.4 - t * 0.16);
      camera.rotation.set(-0.045 + 0.006 * Math.sin(t * 1.7), 0.05 + 0.008 * Math.sin(t * 1.1), 0.004 * Math.sin(t * 1.4), 'YXZ');
      service.forEach((one, i) => one.flash(t + i * 0.27));
      ambers.forEach((one, i) => { one.material.opacity = Math.max(0.08, Math.sin(t * 4 + i * 1.6)); });
      for (const one of cast) one.play(t);
    },
  };
}

/** The avenue below the roof camera: ambulances and police in the evening, and a closed crossing at night. Stands in the city itself. */
export function avenue(): { root: THREE.Group; play(seconds: number, late: boolean): void } {
  const root = new THREE.Group(), cars = filmCars(), evening = new THREE.Group(), night = new THREE.Group(), random = seeded(33), cast: Actor[] = [];
  const NAMES: CarName[] = ['saloon', 'estate', 'hatch', 'van', 'coupe', 'limousine', 'sport'], PAINTS = ['#2b3238', '#5b2622', '#8d9092', '#22303f', '#b0a99a', '#38423a', '#1b1d20'];
  // Parked along both pavements.
  for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1, car = filmCar(NAMES[(i * 5) % 7]!, PAINTS[(i * 3) % 7]!, cars, false); car.position.set(side * (9.4 + random() * 0.3), 0, -34 - Math.floor(i / 2) * 9.5 - random() * 2.4); car.rotation.y = side > 0 ? 0 : Math.PI; root.add(car); }
  const steel = matt('#3a3d3f', 0.6);
  for (let i = 0; i < 10; i++) for (const side of [-1, 1]) {
    const z = -30 - i * 22;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 7.4, 8), steel), arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.2, 6).rotateZ(1.45), steel); post.position.set(side * 11.6, 3.7, z); arm.position.set(side * 10.6, 7.4, z); root.add(post, arm);
    root.add(halo('#ffbf78', 5, [side * 9.6, 7.3, z], 0.6), glint('#ffa552', 9, 13, [side * 8.6, 0.06, z + 1], 0.13));
  }
  const drive = [
    ...([[2.6, -20, 9], [6, -48, 8], [2.4, -84, 10], [6, -118, 9], [2.6, -160, 10], [6, -205, 9]] as const).map(([x, z, v], i) => ({ object: filmCar(NAMES[(i * 3 + 2) % 7]!, PAINTS[(i * 2 + 1) % 7]!, cars, false), x, z, v: -v, flash: undefined })),
    ...([[-2.6, -150, 8], [-6, -190, 7], [-2.6, -240, 9]] as const).map(([x, z, v], i) => ({ object: filmCar(NAMES[(i * 4 + 3) % 7]!, PAINTS[(i * 3 + 2) % 7]!, cars), x, z, v, flash: undefined })),
    { ...serviceCar('ambulance', cars, false, 1.3), x: -4.2, z: -104, v: 8 }, { ...serviceCar('police', cars, false, 1.3), x: -4.6, z: -124, v: 8.4 },
  ];
  for (const { object, v } of drive) { object.rotation.y = v > 0 ? 0 : Math.PI; evening.add(object); }
  // Nobody drives any more. The crossing is shut.
  const closed = ([['police', -3.6, -53, 1.15], ['police', 3.4, -55, -1.2], ['ambulance', 7, -62, 0.25], ['ambulance', -7.4, -74, 0.05]] as const).map(([what, x, z, turn], i) => { const one = serviceCar(what, cars, i < 1, 1.5); one.object.position.set(x, 0, z); one.object.rotation.y = turn; night.add(one.object); return one; });
  const coming = serviceCar('ambulance', cars, false, 1.6); night.add(coming.object);
  for (const [i, [x, z, turn]] of ([[-1.2, -72, 0.5], [2.6, -78, -0.3], [-3.4, -88, 0.1], [4.6, -94, 2.2], [0.6, -104, 0.2], [-5.4, -112, -0.2]] as const).entries()) { const car = filmCar(NAMES[(i * 2 + 1) % 7]!, PAINTS[(i * 4 + 2) % 7]!, cars, i % 3 === 0); car.position.set(x, 0, z); car.rotation.y = turn; night.add(car); }
  const block = new THREE.BoxGeometry(2.6, 0.85, 0.42), concrete = matt('#8e8c84'); for (let i = 0; i < 7; i++) { const one = new THREE.Mesh(block, concrete); one.position.set(-9 + i * 3, 0.42, -48.5 + Math.sin(i * 5) * 0.3); one.rotation.y = Math.sin(i * 3) * 0.08; night.add(one); }
  for (const role of [{ body: 'm4', at: [-0.6, 0, -50.4], yaw: 0.2, wears: 'soldier', far: true }, { body: 'm2', at: [1.1, 0, -50.8], yaw: -0.5, wears: 'officer', far: true }, { body: 'm4', at: [5.2, 0, -51], yaw: 0.4, wears: 'soldier', far: true }, { body: 'f1', at: [5.4, 0, -58.6], yaw: 2, wears: 'gown', far: true, motion: { search: 1 } }, { body: 'f2', at: [4.2, 0, -62], yaw: 0.3, wears: 'gown', far: true, motion: { speed: 0.8 } }] satisfies Role[]) { const one = actor(role); cast.push(one); night.add(one.object); }
  root.add(evening, night, new THREE.HemisphereLight('#7a86a0', '#2a2623', 1.1));
  const sky = new THREE.DirectionalLight('#8c97b4', 0.7); sky.position.set(-0.4, 1, 0.5); root.add(sky);
  root.visible = false;
  return {
    root,
    play(t, late) {
      evening.visible = !late; night.visible = late;
      if (!late) for (const { object, x, z, v, flash } of drive) { object.position.set(x, 0, z + v * t); flash?.(t + x); }
      else { closed.forEach((one, i) => one.flash(t + i * 0.31)); coming.object.position.set(-9 + 5 * Math.min(1, t / 9), 0, -150 + 8 * t); coming.object.rotation.y = 0.05; coming.flash(t + 0.2); for (const one of cast) one.play(t); }
    },
  };
}

/** The newsroom after everybody has left. */
function studio(): FilmSet {
  const scene = new THREE.Scene(), { add, box, pole } = builder(scene);
  scene.background = new THREE.Color('#04070b');
  const dark = matt('#141c26', 0.4, { metalness: 0.2 }), top = matt('#2a3a4a', 0.12, { metalness: 0.3 }), black = matt('#0c0f13', 0.6), leather = matt('#23262b', 0.45), steel = matt('#9aa3aa', 0.3, { metalness: 0.8 }), paper = matt('#d9d6cc');
  box([16, 0.1, 12], matt('#10161e', 0.16, { metalness: 0.3 }), [0, -0.05, -2]);
  // Curved desk with a lit edge.
  add(new THREE.CylinderGeometry(2.3, 2.15, 0.92, 48, 1, true, -0.85, 1.7), dark, [0, 0.46, -2.6]).material = Object.assign(dark.clone(), { side: THREE.DoubleSide });
  add(new THREE.RingGeometry(1.45, 2.42, 48, 1, -Math.PI / 2 - 0.9, 1.8).rotateX(-Math.PI / 2), Object.assign(top, { side: THREE.DoubleSide }), [0, 0.94, -2.6]);
  add(new THREE.CylinderGeometry(2.325, 2.325, 0.025, 48, 1, true, -0.85, 1.7), glow('#ff9d4a', 1.3), [0, 0.84, -2.6]);
  // The wall behind: the station's sign, half of it dark.
  const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 384 }), c = canvas.getContext('2d')!;
  const back = c.createLinearGradient(0, 0, 1024, 384);
  back.addColorStop(0, '#0d2436'); back.addColorStop(0.6, '#16435c'); back.addColorStop(1, '#0a1a28');
  c.fillStyle = back; c.fillRect(0, 0, 1024, 384);
  c.strokeStyle = 'rgb(233 181 115 / 0.3)'; c.lineWidth = 3;
  for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(512, 190, 70 + i * 62, 0, 7); c.stroke(); }
  c.fillStyle = '#f0e6d2'; c.textAlign = 'center'; c.font = "700 150px Bahnschrift, 'Arial Narrow', sans-serif"; c.fillText('KESTREL', 512, 244);
  const sign = new THREE.CanvasTexture(canvas);
  sign.colorSpace = THREE.SRGBColorSpace;
  const screens = [-1, 0, 1].map((i) => {
    const part = sign.clone();
    part.repeat.set(1 / 3, 1); part.offset.set((i + 1) / 3, 0);
    const material = new THREE.MeshBasicMaterial({ map: part });
    material.color.setScalar(i === 1 ? 0.03 : 0.8);
    add(new THREE.PlaneGeometry(2.2, 2.4), material, [i * 2.24, 2.2, -5.9 + Math.abs(i) * 0.22], [0, -i * 0.2, 0]);
    box([2.3, 2.5, 0.08], black, [i * 2.24, 2.2, -5.96 + Math.abs(i) * 0.22], [0, -i * 0.2, 0]);
    return material;
  });
  // The chair stands turned away, as it was left.
  const chair = new THREE.Group(), s = builder(chair);
  s.add(new THREE.BoxGeometry(0.52, 0.09, 0.5), leather, [0, 0.52, 0]);
  s.add(new THREE.CylinderGeometry(0.62, 0.62, 0.68, 20, 1, true, Math.PI - 0.44, 0.88), Object.assign(leather.clone(), { side: THREE.DoubleSide }), [0, 0.98, 0.36]);
  s.pole(0.03, 0.4, steel, [0, 0.3, 0]);
  for (let i = 0; i < 5; i++) s.box([0.05, 0.03, 0.32], steel, [Math.sin(i * 1.257) * 0.15, 0.08, Math.cos(i * 1.257) * 0.15], [0, i * 1.257, 0]);
  chair.position.set(0.62, 0, -3.35); chair.rotation.y = 2.3;
  scene.add(chair);
  // Papers, a cup and a microphone nobody speaks into.
  for (const [x, z, a] of [[-0.5, -0.72, 0.2], [-0.44, -0.7, -0.15], [0.35, -0.68, 0.5], [0.9, -0.95, -0.7]] as const) box([0.21, 0.004, 0.3], paper, [x, 0.95 + Math.abs(a) * 0.006, z], [0, a, 0]);
  box([0.21, 0.003, 0.3], paper, [-1.5, 0.004, 0.7], [0, 0.8, 0]); box([0.21, 0.003, 0.3], paper, [1.1, 0.004, 0.5], [0, -0.4, 0]);
  add(new THREE.CylinderGeometry(0.042, 0.034, 0.1, 20), matt('#b9b2a4', 0.4), [1.05, 1, -1.15]);
  pole(0.006, 0.34, black, [0.02, 1.1, -0.66], [0.25, 0, 0.1]); add(new THREE.CapsuleGeometry(0.018, 0.05, 6, 12), black, [0, 1.27, -0.62], [0.6, 0, 0]);
  const key = new THREE.SpotLight('#ffe2bd', 32, 14, 0.5, 0.8, 1.6);
  key.position.set(-2.6, 4.4, 1.2); key.target.position.set(0.3, 0.7, -2.6);
  const cold = new THREE.PointLight('#4d8fb8', 9, 9, 1.6);
  cold.position.set(-1.2, 2.3, -4.9);
  scene.add(key, key.target, cold, new THREE.HemisphereLight('#5a7488', '#0c0f14', 0.5));
  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.05, 40);
  return {
    scene, camera,
    play(t) {
      // The camera was left running. Slowly it sinks on its stand.
      camera.position.set(0.15, 1.62 - 0.012 * t, 3.9);
      camera.rotation.set(-0.09 - 0.004 * t, 0.02, 0.012 + 0.002 * t, 'YXZ');
      screens[0]!.color.setScalar(0.62 + 0.16 * Math.sin(t * 2.2) * Math.sin(t * 0.7));
      key.intensity = 32 * (0.9 + 0.1 * Math.sin(t * 1.9));
    },
  };
}

export const buildSets = () => ({ hospital: hospital(), road: road(), studio: studio() });
