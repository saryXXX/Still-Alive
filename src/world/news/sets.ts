import * as THREE from 'three';
import { seeded } from '../../core/random';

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

/** Soft round spot for lamps in fog. */
let spot: THREE.Texture | null = null;
function haloTexture(): THREE.Texture {
  if (spot) return spot;
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), c = canvas.getContext('2d')!;
  const light = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  light.addColorStop(0, '#fff'); light.addColorStop(0.08, 'rgb(255 255 255 / 0.7)'); light.addColorStop(0.3, 'rgb(255 255 255 / 0.16)'); light.addColorStop(1, 'transparent');
  c.fillStyle = light; c.fillRect(0, 0, 128, 128);
  return (spot = new THREE.CanvasTexture(canvas));
}
export function halo(color: string, size: number, at: V, strength = 1): THREE.Sprite {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color: new THREE.Color(color).multiplyScalar(strength), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  sprite.scale.setScalar(size);
  sprite.position.set(...at);
  return sprite;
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
    // Only hair is to be seen of whoever lies there.
    b.add(new THREE.SphereGeometry(0.095, 16, 12), matt(['#2c221c', '#54402c', '#8b8780', '#1b1715'][i % 4]!, 1), [0.02, 0.81, -0.79]);
    const cover = b.add(blanket(random), i % 3 === 1 ? blue : cloth, [0, 0.72, 0.16]);
    breathing.push({ mesh: cover, pace: 1.3 + random() * 1.2 });
    for (const x of [-0.39, 0.39]) { b.pole(0.012, 1.2, steel, [x, 0.86, 0], [Math.PI / 2, 0, 0]); for (const at of [-0.55, 0, 0.55]) b.pole(0.009, 0.28, steel, [x, 0.72, at]); }
    for (const x of [-0.3, 0.3]) for (const at of [-0.85, 0.85]) { b.pole(0.014, 0.5, steel, [x, 0.3, at]); b.add(new THREE.TorusGeometry(0.05, 0.017, 8, 14), dark, [x, 0.067, at], [0, Math.PI / 2, 0]); }
    if (i % 4 !== 2) { b.pole(0.011, 1.85, steel, [side * -0.44, 0.93, -0.86]); b.box([0.12, 0.19, 0.04], matt('#cfdde0', 0.2, { transparent: true, opacity: 0.8 }), [side * -0.44, 1.72, -0.86]); b.pole(0.003, 0.95, white, [side * -0.36, 1.2, -0.72], [0.28, 0, 0.2]); }
    b.add(new THREE.PlaneGeometry(1.1, 2.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0a100e', transparent: true, opacity: 0.42, depthWrite: false }), [0, 0.006, 0]);
    bed.position.set(side * 0.93, 0, z);
    bed.rotation.y = (random() - 0.5) * 0.14;
    scene.add(bed);
  }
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
      for (const { mesh, pace } of breathing) mesh.scale.y = 1 + 0.045 * Math.sin(t * pace * 2 + pace * 9);
    },
  };
}

/** A closed road at night: barriers, blue lights, and cars as far as one can see. */
function road(): FilmSet {
  const scene = new THREE.Scene(), random = seeded(9), { add, box, pole } = builder(scene);
  scene.background = new THREE.Color('#0a0d12');
  scene.fog = new THREE.FogExp2('#10151c', 0.021);
  const asphalt = matt('#1a1d20', 0.42, { metalness: 0.1 }), concrete = matt('#8a8a84'), stripe = matt('#c8c4b4', 0.7), green = matt('#3a4334', 0.75), black = matt('#101214', 0.5), glassy = matt('#141a20', 0.08, { metalness: 0.4 });
  box([90, 0.1, 190], asphalt, [0, -0.05, -80]);
  for (let i = 0; i < 26; i++) for (const x of [-3.6, 3.6]) box([0.14, 0.012, 2.6], stripe, [x, 0.006, 4 - i * 6]);
  for (const x of [-11, 11]) { box([0.12, 0.012, 190], stripe, [x, 0.006, -80]); box([0.06, 0.32, 180], matt('#6d7376', 0.4, { metalness: 0.7 }), [x * 1.09, 0.7, -80]); }
  // Concrete blocks across all lanes, one pushed aside.
  const profile = new THREE.Shape([[-0.32, 0], [0.32, 0], [0.32, 0.08], [0.12, 0.34], [0.09, 0.86], [-0.09, 0.86], [-0.12, 0.34], [-0.32, 0.08]].map(([x, y]) => new THREE.Vector2(x, y)));
  const block = new THREE.ExtrudeGeometry(profile, { depth: 2.7, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }).translate(0, 0, -1.35).rotateY(Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const x = -10 + i * 2.85, odd = i === 5;
    add(block, concrete, [x, 0, odd ? -7.1 : -8.2 + (random() - 0.5) * 0.2], [0, odd ? 0.5 : (random() - 0.5) * 0.06, 0]);
    for (let k = 0; k < 4; k++) box([0.3, 0.16, 0.012], matt(k % 2 ? '#d5d0c4' : '#a8322a', 0.6), [x - 0.5 + k * 0.31, 0.66, odd ? -6.95 : -8.03], [-0.06, odd ? 0.5 : 0, 0]);
  }
  // An army lorry stands across the left lane.
  const lorry = new THREE.Group(), l = builder(lorry);
  l.box([2.4, 0.3, 6.6], black, [0, 0.95, 0]);
  l.box([2.4, 1.2, 1.8], green, [0, 1.75, -2.4]); l.box([2.2, 0.75, 1.3], green, [0, 2.65, -2.2]); l.box([2, 0.55, 0.05], glassy, [0, 2.65, -2.87]); l.box([0.05, 0.5, 0.9], glassy, [1.11, 2.65, -2.2]); l.box([0.05, 0.5, 0.9], glassy, [-1.11, 2.65, -2.2]);
  l.add(new THREE.CylinderGeometry(1.24, 1.24, 4.5, 20, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), matt('#4a5140', 0.95), [0, 2.1, 0.95]); l.box([2.46, 1, 4.5], matt('#434a3a', 0.95), [0, 1.62, 0.95]);
  for (const x of [-1.05, 1.05]) for (const z of [-2.3, 1.2, 2.5]) l.add(new THREE.CylinderGeometry(0.52, 0.52, 0.36, 20), black, [x, 0.52, z], [0, 0, Math.PI / 2]);
  lorry.position.set(-6.1, 0, -13);
  lorry.rotation.y = 1.25;
  scene.add(lorry);
  // Cars wait on the other side, with their lights towards us.
  for (let i = 0; i < 26; i++) {
    const lane = [-7.3, 0, 7.3][i % 3]!, z = -19 - Math.floor(i / 3) * 7.2 - random() * 1.6, car = new THREE.Group(), b = builder(car), paint = matt(['#2b3238', '#5b2622', '#6d7072', '#22303f', '#8a867a'][i % 5]!, 0.3, { metalness: 0.4 });
    b.box([1.78, 0.62, 4.3], paint, [0, 0.62, 0]); b.box([1.5, 0.56, 2.1], glassy, [0, 1.18, -0.25]); b.box([1.44, 0.05, 1.7], paint, [0, 1.47, -0.3]);
    if (i % 7 !== 4) for (const x of [-0.66, 0.66]) { b.add(new THREE.SphereGeometry(0.1, 10, 8), glow('#fff2d4', 3), [x, 0.68, 2.14]); car.add(halo('#ffe9c4', 2.3, [x, 0.68, 2.3], 0.5)); }
    car.position.set(lane + (random() - 0.5) * 0.9, 0, z);
    car.rotation.y = (random() - 0.5) * 0.12;
    scene.add(car);
  }
  const blue = [[-3.9, 3.5, -12.2], [8.6, 2.1, -10.5]].map((at) => { const s = halo('#3f7dff', 9, at as unknown as V, 0.9), light = new THREE.PointLight('#3f74ff', 0, 26, 1.5); light.position.copy(s.position); scene.add(s, light); return { s, light }; });
  // Working lights on a mast.
  pole(0.05, 5, black, [6.4, 2.5, -9.6]);
  for (const x of [-0.35, 0.35]) { box([0.5, 0.3, 0.1], glow('#fff6e0', 3), [6.4 + x, 5, -9.5], [0.5, 0, 0]); scene.add(halo('#fff0d0', 3.4, [6.4 + x, 5, -9.3], 0.8)); }
  const flood = new THREE.SpotLight('#ffeccb', 190, 40, 0.8, 0.7, 1.6);
  flood.position.set(6.4, 5, -9);
  flood.target.position.set(-1.5, 0, -8.5);
  const front = new THREE.PointLight('#c9d6e8', 24, 26, 1.5);
  front.position.set(-2, 4.2, 0.5);
  scene.add(flood, flood.target, front, new THREE.HemisphereLight('#4a5b74', '#15181c', 0.9));
  for (let i = 0; i < 6; i++) { const at: V = [-9 + i * 3.4 + random(), 0.24, -5.6 - random()]; add(new THREE.ConeGeometry(0.17, 0.5, 14), matt('#c4532a', 0.7), at); add(new THREE.CylinderGeometry(0.115, 0.14, 0.09, 14), stripe, [at[0], 0.25, at[2]]); box([0.42, 0.03, 0.42], black, [at[0], 0.015, at[2]]); }
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 260);
  return {
    scene, camera,
    play(t) {
      // Held by hand, from behind the line.
      camera.position.set(1.2 + 0.5 * Math.sin(t * 0.22) + 0.02 * Math.sin(t * 2.3), 1.95 + 0.018 * Math.sin(t * 3.1), 3.2 - t * 0.12);
      camera.rotation.set(-0.035 + 0.006 * Math.sin(t * 1.7), 0.09 + 0.008 * Math.sin(t * 1.1), 0.004 * Math.sin(t * 1.4), 'YXZ');
      blue.forEach(({ s, light }, i) => { const on = Math.max(0, Math.sin(t * 5.2 + i * 2.2)) ** 3; s.material.opacity = 0.12 + 0.88 * on; light.intensity = 60 * on; });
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
