import * as THREE from 'three';
import { COVERED } from '../../people/Outfit';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { seeded } from '../../core/random';
import { JOINTS, PARTS, has, heightOf, pictures, ready, restOf, shapes, type BodyName } from '../../people/bodies';
import { dress } from '../../people/Crowd';
import { applyPose, groundOf, makePose, poseOf, stand, undoOf, type Motion } from '../../people/pose';
import { CARS, carShapes, makeCar, type CarName, type CarMaterials } from '../district/cars';

/** Nothing over their own clothes. */
const BARE = { value: COVERED.map(() => new THREE.Vector4()) };


type V = readonly [number, number, number];
/** Who can be seen in the news. Their pictures have to be there before it begins. */
export const CAST = ['m2', 'm4', 'f1', 'f2'] as const satisfies readonly BodyName[];

/** A picture painted once, with grain in it. */
export function painted(width: number, height: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, repeat = false): THREE.CanvasTexture {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  draw(canvas.getContext('2d')!, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
/** Grain, stains and streaks over a colour. */
export const rough = (colour: string, seed: number, streaks: number) => painted(512, 512, (c, w, h) => {
  const random = seeded(seed);
  c.fillStyle = colour; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { c.fillStyle = `rgb(${random() < 0.5 ? '0 0 0' : '255 255 255'} / ${0.03 + random() * 0.09})`; const s = 0.6 + random() * 2.4; c.fillRect(random() * w, random() * h, s, s); }
  for (let i = 0; i < 26; i++) { const x = random() * w, y = random() * h, r = 20 + random() * 80, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgb(0 0 0 / ${0.06 + random() * 0.12})`); g.addColorStop(1, 'rgb(0 0 0 / 0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < streaks; i++) { const x = random() * w, long = 60 + random() * 240, y = random() * h * 0.6, g = c.createLinearGradient(0, y, 0, y + long); g.addColorStop(0, `rgb(20 16 10 / ${0.1 + random() * 0.25})`); g.addColorStop(1, 'rgb(20 16 10 / 0)'); c.fillStyle = g; c.fillRect(x, y, 1 + random() * 7, long); }
}, true);

/** Soft round spot for lamps in fog. */
let spot: THREE.Texture | null = null;
function haloTexture(): THREE.Texture {
  return spot ??= painted(128, 128, (c) => {
    const light = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    light.addColorStop(0, '#fff'); light.addColorStop(0.08, 'rgb(255 255 255 / 0.7)'); light.addColorStop(0.3, 'rgb(255 255 255 / 0.16)'); light.addColorStop(1, 'transparent');
    c.fillStyle = light; c.fillRect(0, 0, 128, 128);
  });
}
export function halo(color: string, size: number, at: V, strength = 1): THREE.Sprite {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color: new THREE.Color(color).multiplyScalar(strength), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  sprite.scale.setScalar(size);
  sprite.position.set(...at);
  return sprite;
}
/** Light lying on a wet road, drawn out towards the camera. */
export function glint(color: string, wide: number, long: number, at: V, strength = 1): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, long).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: haloTexture(), color: new THREE.Color(color).multiplyScalar(strength), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  mesh.position.set(...at);
  return mesh;
}

// ------------------------------------------------------------------ cars
/** The cars of the street with plain materials, wet from the rain. */
export function filmCars(): CarMaterials {
  const known = new Map<string, THREE.MeshStandardMaterial>(), trim = new THREE.MeshStandardMaterial({ vertexColors: true });
  trim.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 finish;\nvarying vec2 vFinish;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFinish;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vFinish.x; roughnessFactor = max(vFinish.y, 0.16);');
  };
  trim.customProgramCacheKey = () => 'news-trim';
  return {
    trim, crumbs: trim,
    glass: new THREE.MeshStandardMaterial({ color: '#080b0d', roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.8, depthWrite: false }),
    lens: new THREE.MeshStandardMaterial({ color: '#c4ccd0', roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false }),
    paint(colour) {
      let one = known.get(colour);
      if (!one) known.set(colour, one = colour in LIVERIES ? livery(colour as Service) : new THREE.MeshStandardMaterial({ color: colour, roughness: 0.22, metalness: 0.25 }));
      return one;
    },
  };
}

export type Service = 'police' | 'ambulance';
/** What is painted on the sides and the roof: `z` runs from the tail (-1) to the nose (1), `y` from the road up in metres. */
const LIVERIES: Record<Service, { base: string; side(c: CanvasRenderingContext2D, x: (z: number) => number, y: (up: number) => number, m: number): void; word: string; at: readonly [z: number, up: number, size: number]; ink: string; roof: string }> = {
  police: {
    base: '#e6e8ea', word: 'POLICE', at: [-0.1, 0.63, 0.25], ink: '#f4f6f8', roof: '41',
    side(c, x, y, m) {
      const box = (z0: number, y0: number, z1: number, y1: number, colour: string) => { c.fillStyle = colour; c.fillRect(Math.min(x(z0), x(z1)), y(y1), Math.abs(x(z1) - x(z0)), (y1 - y0) * m); };
      box(-2.6, 0.48, 2.6, 0.86, '#12337c'); box(-2.6, 0.43, 2.6, 0.465, '#d9a321');
      // Checks along the shoulder.
      for (let i = 0; i < 40; i++) box(-2.6 + i * 0.13, i % 2 ? 0.865 : 0.915, -2.47 + i * 0.13, i % 2 ? 0.915 : 0.965, '#12337c');
    },
  },
  ambulance: {
    base: '#eceae2', word: 'AMBULANCE', at: [-0.55, 1.03, 0.27], ink: '#b3201a', roof: '+',
    side(c, x, y, m) {
      const box = (z0: number, y0: number, z1: number, y1: number, colour: string) => { c.fillStyle = colour; c.fillRect(Math.min(x(z0), x(z1)), y(y1), Math.abs(x(z1) - x(z0)), (y1 - y0) * m); };
      box(-2.6, 0.58, 2.6, 0.86, '#d3541a'); box(-2.6, 0.87, 2.6, 0.89, '#b3201a');
      for (let i = 0; i < 14; i++) box(-2.6 + i * 0.38, 0.4, -2.41 + i * 0.38, 0.57, i % 2 ? '#c8d43a' : '#2f7a4e');
    },
  },
};

/** Paint of a service car, laid on from the side and from above. */
function livery(service: Service): THREE.MeshStandardMaterial {
  const { base, side, word, at, ink, roof } = LIVERIES[service], long = 5.2, high = 2.6;
  const map = painted(1024, 1536, (c, w) => {
    const m = w / long;
    c.fillStyle = base; c.fillRect(0, 0, w, 1536);
    // Seen from the left the nose points to the left, and the other way round. Words are read the same way on both sides.
    for (const [row, way] of [[0, -1], [1, 1]] as const) {
      const x = (z: number) => w / 2 + way * z * m, y = (up: number) => (row + 1) * 512 - up * m;
      c.save(); c.beginPath(); c.rect(0, row * 512, w, 512); c.clip();
      side(c, x, y, m);
      c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${at[2] * m}px Bahnschrift, "Arial Narrow", sans-serif`; c.fillText(word, x(at[0]), y(at[1]));
      const g = c.createLinearGradient(0, y(0.6), 0, y(0.1)); g.addColorStop(0, 'rgb(40 32 22 / 0)'); g.addColorStop(1, 'rgb(40 32 22 / 0.6)'); c.fillStyle = g; c.fillRect(0, y(0.6), w, 0.6 * m);
      c.restore();
    }
    c.save(); c.translate(w / 2 - 1.55 * m, 1280); c.rotate(-Math.PI / 2); c.fillStyle = service === 'police' ? '#12337c' : '#b3201a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${(service === 'police' ? 0.75 : 1.1) * m}px Bahnschrift, sans-serif`; c.restore();
    c.save(); c.translate(w * 0.36, 1280); c.rotate(-Math.PI / 2); c.fillStyle = service === 'police' ? '#12337c' : '#b3201a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${(service === 'police' ? 0.7 : 1.2) * m}px Bahnschrift, sans-serif`; c.fillText(roof, 0, 0); c.restore();
  });
  const material = new THREE.MeshStandardMaterial({ roughness: 0.24, metalness: 0.08 });
  material.userData.livery = map;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLivery = { value: map };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOn, vOut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = position; vOut = normal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOn, vOut;\nuniform sampler2D uLivery;').replace('#include <map_fragment>', `
      vec2 at = abs(vOut.y) > 0.72 || abs(vOut.x) < 0.3 ? vec2(0.5 + vOn.z / ${long.toFixed(1)}, (0.5 + clamp(vOn.x, -1.2, 1.2) / ${high.toFixed(1)}) / 3.0)
        : vec2(0.5 - sign(vOut.x) * vOn.z / ${long.toFixed(1)}, (vOut.x > 0.0 ? 2.0 : 1.0) / 3.0 + clamp(vOn.y / ${high.toFixed(1)}, 0.004, 0.99) / 3.0);
      diffuseColor.rgb = texture2D(uLivery, at).rgb;`);
  };
  material.customProgramCacheKey = () => 'news-livery';
  return material;
}

/** Where the headlamps of a car sit, read from its glass. */
function lampsOf(name: CarName): V[] {
  const { length, height, middle } = CARS[name], p = carShapes(name)[0]!.lens.getAttribute('position');
  return [-1, 1].map((side): V => {
    const sum = [0, 0, 0]; let n = 0;
    for (let i = 0; i < (p?.count ?? 0); i++) if (p!.getZ(i) > middle + length * 0.36 && p!.getX(i) * side > 0.35) { sum[0]! += p!.getX(i); sum[1]! += p!.getY(i); sum[2]! += p!.getZ(i); n++; }
    return n ? [sum[0]! / n, sum[1]! / n, sum[2]! / n - middle + 0.02] : [side * 0.62, height * 0.45, length / 2 - 0.08];
  });
}

export interface FilmCar { object: THREE.Group; /** Turns the blue and red lights, by the seconds. */ flash(t: number): void; }
const shared = { black: null as THREE.MeshStandardMaterial | null };
const black = () => (shared.black ??= new THREE.MeshStandardMaterial({ color: '#0b0c0d', roughness: 0.5 }));

/** An ordinary car. `lit` gives it headlamps, and `glow` how far their light spreads in the rain. */
export function filmCar(name: CarName, colour: string, materials: CarMaterials, lit = true, glow = 1.6): THREE.Group {
  const car = makeCar(name, { colour }, materials);
  if (lit) for (const at of lampsOf(name)) {
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.075, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.5, 3.6), fog: false }));
    lens.position.set(at[0], at[1], at[2] + 0.02);
    car.add(lens, halo('#ffe6bd', glow, [at[0], at[1], at[2] + 0.12], 0.55), glint('#ffdfae', 0.8, 5, [at[0], 0.02, at[2] + 2.6], 0.16));
  }
  return car;
}

/** A police car or an ambulance, with a beacon on its roof. `lamp` adds a real light, of which a film set can only have a few. */
export function serviceCar(service: Service, materials: CarMaterials, lamp = false, glow = 1): FilmCar {
  const name: CarName = service === 'police' ? 'limousine' : 'van', object = filmCar(name, service, materials, true, 1.5 * glow), roof = CARS[name].height;
  const bar = new THREE.Group(), z = service === 'police' ? -0.12 : 0.62;
  const box = (w: number, h: number, d: number, at: V, material: THREE.Material, r = 0.02) => { const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), material); mesh.position.set(...at); bar.add(mesh); return mesh; };
  box(1.18, 0.045, 0.26, [0, 0.055, 0], black()); for (const x of [-0.42, 0.42]) box(0.07, 0.07, 0.2, [x, 0.01, 0], black());
  box(0.2, 0.1, 0.22, [0, 0.12, 0], new THREE.MeshStandardMaterial({ color: '#c9ced2', roughness: 0.3, metalness: 0.4 }));
  const sides = ([[-1, service === 'police' ? '#1d4dff' : '#1d4dff'], [1, service === 'police' ? '#ff1d14' : '#1d4dff']] as const).map(([side, colour], i) => {
    const dome = new THREE.MeshStandardMaterial({ color: new THREE.Color(colour).multiplyScalar(0.35), emissive: colour, emissiveIntensity: 0.1, roughness: 0.12, transparent: true, opacity: 0.86 });
    box(0.47, 0.125, 0.24, [side * 0.345, 0.135, 0], dome, 0.045);
    const bulb = box(0.3, 0.05, 0.08, [side * 0.345, 0.135, 0], new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }));
    const haze = halo(colour, 3.2 * glow, [side * 0.345, 0.16, 0.05]), wide = halo(colour, 1, [side * 0.345, 0.16, 0.06]), wet = glint(colour, 3.4, 8, [side * 0.9, 0.02 - roof, 3.4]);
    wide.scale.set(4.6 * glow, 0.32 * glow, 1);
    bar.add(haze, wide, wet);
    let light: THREE.PointLight | undefined;
    if (lamp) { light = new THREE.PointLight(colour, 0, 22, 1.5); light.position.set(side * 0.6, 0.55, 0.3); bar.add(light); }
    return { dome, bulb: bulb.material as THREE.MeshBasicMaterial, haze, wide, wet, light, i, tint: new THREE.Color(colour) };
  });
  bar.position.set(0, roof - 0.01, z);
  object.add(bar);
  return {
    object,
    flash(t) {
      for (const { dome, bulb, haze, wide, wet, light, i, tint } of sides) {
        // Left, then right, less than twice a second: strong enough to be seen and too slow to hurt.
        const on = Math.max(0, Math.sin(t * 7.4 + i * Math.PI)) ** 1.6;
        dome.emissiveIntensity = 0.12 + 4 * on;
        bulb.color.copy(tint).lerp(WHITE, 0.45).multiplyScalar(0.1 + 5 * on);
        haze.material.opacity = 0.62 * on; wide.material.opacity = 0.8 * on; wet.material.opacity = 0.34 * on;
        if (light) light.intensity = 30 * on;
      }
    },
  };
}
const WHITE = new THREE.Color('#ffffff');

// ------------------------------------------------------------------ an army lorry
/** Six wheels, a bonnet and a canvas over the bed. The nose points to positive Z. */
export function lorry(): THREE.Group {
  const truck = new THREE.Group(), green = new THREE.MeshStandardMaterial({ map: rough('#59613f', 5, 60), roughness: 0.62 }), dark = black(), rubber = new THREE.MeshStandardMaterial({ color: '#131313', roughness: 0.92 });
  const glass = new THREE.MeshStandardMaterial({ color: '#0a0e11', roughness: 0.06, metalness: 0.3 }), steel = new THREE.MeshStandardMaterial({ color: '#8b8f90', roughness: 0.35, metalness: 0.8 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, at: V, turn: V = [0, 0, 0]) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(...at); mesh.rotation.set(...turn); truck.add(mesh); return mesh; };
  const box = (w: number, h: number, d: number, at: V, material: THREE.Material = green, r = 0.03, turn?: V) => add(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), material, at, turn);
  // Frame, tank, bumper and hooks.
  for (const x of [-0.42, 0.42]) box(0.12, 0.24, 6.7, [x, 0.92, -0.05], dark);
  box(2.36, 0.24, 0.16, [0, 0.82, 3.42], green, 0.04); for (const x of [-0.7, 0.7]) add(new THREE.TorusGeometry(0.07, 0.022, 8, 16), steel, [x, 0.82, 3.54]);
  box(0.5, 0.48, 0.95, [0.95, 0.88, 0.25], green, 0.08); box(0.5, 0.42, 0.7, [-0.95, 0.86, 0.3], dark, 0.05); for (const z of [0.12, 0.42]) box(0.4, 0.03, 0.26, [-1.0, 0.62, z + 0.9], steel, 0.01);
  // Bonnet, grille and lamps.
  box(1.42, 0.72, 1.25, [0, 1.5, 2.66], green, 0.12); box(1.3, 0.06, 1.1, [0, 1.87, 2.66], green, 0.03);
  box(1.12, 0.56, 0.05, [0, 1.47, 3.28], dark, 0.02); for (let i = 0; i < 9; i++) box(0.035, 0.54, 0.05, [-0.48 + i * 0.12, 1.47, 3.32], green, 0.01);
  for (const x of [-0.92, 0.92]) {
    // Fenders bend over the front wheels.
    const arch = new THREE.Shape(); arch.absarc(0, 0, 0.72, 0.05, Math.PI - 0.05, false); arch.absarc(0, 0, 0.65, Math.PI - 0.05, 0.05, true);
    add(new THREE.ExtrudeGeometry(arch, { depth: 0.46, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 20 }).translate(0, 0, -0.23), green, [x, 0.58, 2.62], [0, Math.PI / 2, 0]);
    add(new THREE.CylinderGeometry(0.15, 0.12, 0.14, 24), dark, [x * 0.92, 1.34, 3.24], [Math.PI / 2, 0, 0]); add(new THREE.CylinderGeometry(0.128, 0.128, 0.02, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 3.7, 2.8) }), [x * 0.92, 1.34, 3.32], [Math.PI / 2, 0, 0]);
    truck.add(halo('#ffe4b4', 2.6, [x * 0.92, 1.34, 3.45], 0.6));
    // Mirrors on long arms.
    box(0.03, 0.03, 0.36, [x * 1.24, 2.2, 2.06], dark, 0.01); box(0.2, 0.32, 0.05, [x * 1.4, 2.12, 2.2], dark, 0.02);
  }
  // Cab with a parted windscreen and doors.
  box(2.12, 0.84, 1.2, [0, 1.52, 1.5], green, 0.08); box(2.06, 0.13, 1.28, [0, 2.63, 1.46], green, 0.06);
  for (const x of [-1, 1]) {
    for (const z of [0.95, 2.02]) box(0.09, 0.72, 0.1, [x * 0.98, 2.26, z], green, 0.02);
    box(0.02, 0.6, 0.92, [x * 0.985, 2.26, 1.48], glass, 0.005); box(0.02, 0.022, 0.16, [x * 1.075, 1.72, 1.12], steel, 0.005);
    for (const z of [0.98, 2.02]) box(0.012, 0.8, 0.014, [x * 1.062, 1.52, z], dark, 0.003);
    box(0.92, 0.56, 0.02, [x * 0.485, 2.26, 2.05], glass, 0.005, [-0.06, 0, 0]);
    box(0.5, 0.014, 0.014, [x * 0.45, 2.08, 2.08], dark, 0.004, [0, 0, x * 0.5]);
  }
  box(0.06, 0.66, 0.06, [0, 2.26, 2.05], green, 0.01); box(1.96, 0.62, 0.04, [0, 2.26, 0.94], green, 0.01);
  // The bed: ribbed steel sides, a tail board, lamps and mud flaps.
  box(2.36, 0.12, 4.15, [0, 1.2, -1.36], green, 0.02);
  for (const x of [-1.16, 1.16]) { box(0.05, 0.62, 4.15, [x, 1.55, -1.36], green, 0.01); for (let i = 0; i < 9; i++) box(0.05, 0.6, 0.07, [x * 1.028, 1.55, -3.32 + i * 0.49], green, 0.01); box(0.09, 0.07, 4.2, [x, 1.87, -1.36], green, 0.02); }
  box(2.3, 0.62, 0.05, [0, 1.55, -3.44], green, 0.01); box(2.3, 0.62, 0.05, [0, 1.55, 0.7], green, 0.01);
  for (const x of [-0.95, 0.95]) { box(0.16, 0.1, 0.04, [x, 1.12, -3.47], new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.06, 0.04) }), 0.01); box(0.5, 0.5, 0.02, [x, 0.55, -3.36], rubber, 0.005); }
  // Canvas over five hoops. It sags between them, and ropes pull its edge down.
  const across = 40, along = 72, cover = new THREE.PlaneGeometry(1, 1, across, along), p = cover.getAttribute('position');
  for (let i = 0; i <= along; i++) for (let k = 0; k <= across; k++) {
    const v = i / along, s = (k / across) * 2 - 1, hoop = Math.abs(Math.sin(v * Math.PI * 4)), a = s * 1.92, sag = 0.055 * hoop * (0.4 + 0.6 * Math.cos(a * 0.8));
    const flat = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.62, up = Math.max(-0.34, Math.cos(a)), fold = 0.012 * Math.sin(v * 61 + s * 9) + 0.009 * Math.sin(v * 23 - s * 21);
    p.setXYZ(i * (across + 1) + k, flat * (1.2 - sag + fold), 2.12 + (up > 0 ? up ** 0.7 * 0.98 : up * 0.9) - sag * (up > 0 ? 1 : 0) + fold, -3.45 + v * 4.18);
  }
  cover.computeVertexNormals();
  const canvas = new THREE.MeshStandardMaterial({ map: rough('#6b6a4c', 8, 90), roughness: 0.94, side: THREE.DoubleSide }); canvas.map!.repeat.set(1.5, 2);
  add(cover, canvas, [0, 0, 0]);
  // Its front is closed, and it hangs half open at the back.
  const end = new THREE.Shape(Array.from({ length: 31 }, (_, k) => { const a = (k / 15 - 1) * 1.92, c = Math.cos(a); return new THREE.Vector2(Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.62 * 1.18, 2.1 + (c > 0 ? c ** 0.7 * 0.97 : c * 0.9)); }));
  add(new THREE.ShapeGeometry(end), canvas, [0, 0, 0.72]); add(new THREE.ShapeGeometry(end), new THREE.MeshStandardMaterial({ color: '#0b0b08', roughness: 1, side: THREE.DoubleSide }), [0, 0, -3.4]);
  for (const x of [-1.21, 1.21]) for (let i = 0; i < 12; i++) box(0.008, 0.2, 0.012, [x, 1.75, -3.3 + i * 0.35], new THREE.MeshStandardMaterial({ color: '#b5a980', roughness: 1 }), 0.002);
  // Wheels with deep tread, doubled at the back.
  const tyre = new THREE.LatheGeometry([[0.3, -0.13], [0.46, -0.145], [0.55, -0.12], [0.57, -0.06], [0.57, 0.06], [0.55, 0.12], [0.46, 0.145], [0.3, 0.13]].map(([r, y]) => new THREE.Vector2(r!, y!)), 40).rotateZ(Math.PI / 2), lug = new THREE.BoxGeometry(0.24, 0.035, 0.05), rim = new THREE.LatheGeometry([[0, 0.02], [0.1, 0.05], [0.12, 0.01], [0.24, -0.02], [0.29, 0.09], [0.31, 0.12]].map(([r, y]) => new THREE.Vector2(r!, y!)), 28).rotateZ(-Math.PI / 2);
  for (const [z, x, double] of [[2.62, 0.95, false], [-1.55, 0.95, true], [-2.75, 0.95, true]] as const) for (const side of [-1, 1]) for (const back of double ? [0, 0.3] : [0]) {
    const wheel = new THREE.Group(); const hub = new THREE.Mesh(rim, green); hub.rotation.y = side < 0 ? Math.PI : 0; wheel.add(new THREE.Mesh(tyre, rubber), hub);
    const lugs = new THREE.InstancedMesh(lug, rubber, 34), m = new THREE.Matrix4();
    for (let i = 0; i < 34; i++) lugs.setMatrixAt(i, m.makeRotationX((i / 34) * Math.PI * 2).multiply(new THREE.Matrix4().makeTranslation(i % 2 ? 0.03 : -0.03, 0.575, 0)));
    wheel.add(lugs); wheel.position.set(side * (x - back), 0.58, z); wheel.rotation.x = z; truck.add(wheel);
  }
  // Its number, sprayed on the door and the canvas.
  for (const side of [-1, 1]) {
    const number = new THREE.MeshStandardMaterial({ map: painted(256, 96, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = 'rgb(216 210 188 / 0.85)'; c.font = '700 74px "Stencil", Bahnschrift, sans-serif'; c.textAlign = 'center'; c.fillText('K 417', w / 2, 74); }), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 });
    add(new THREE.PlaneGeometry(0.62, 0.23), number, [side * 1.068, 1.45, 1.52], [0, (side * Math.PI) / 2, 0]);
  }
  return truck;
}

// ------------------------------------------------------------------ people
export interface Role { body: (typeof CAST)[number]; at: V; yaw: number; wears?: 'soldier' | 'officer' | 'gown' | 'scrubs'; mask?: boolean; far?: boolean; motion?: Partial<Motion>; }
export interface Actor { object: THREE.Group; play(t: number): void; }
const CLOTHES = { soldier: '#3f4429', officer: '#141c2e', gown: '#9fc6cf', scrubs: '#5e9a90' } as const;

/** Somebody in front of the camera: one of the photographed people, in other clothes. */
export function actor({ body, at, yaw, wears, mask = true, far = false, motion = {} }: Role): Actor {
  const object = new THREE.Group(), joints = { value: JOINTS.map(() => new THREE.Matrix4()) };
  object.position.set(...at); object.rotation.y = yaw;
  if (!ready()) return { object, play() {} };
  const tint = new THREE.Color(wears ? CLOTHES[wears] : '#ffffff');
  for (const part of PARTS) {
    if (!has(body, part) || (part === 'mask' && !mask)) continue;
    const material = dress(body, part, '#a9c3cf', null, joints);
    if (part === 'body' && wears) {
      // Uniforms: the folds of the photographed clothes, in one colour. Skin and hair stay as they are.
      const before = material.onBeforeCompile;
      material.onBeforeCompile = (shader, renderer) => {
        before.call(material, shader, renderer);
        shader.uniforms.uTint = { value: tint };
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint;').replace('#include <map_fragment>', '#include <map_fragment>\nif (vMapUv.x < 0.5) diffuseColor.rgb = uTint * (0.45 + 1.3 * pow(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)), 0.6));');
      };
      material.customProgramCacheKey = () => `news-uniform-${part}`;
    }
    const mesh = new THREE.Mesh(shapes[body][far ? 1 : 0]![part], material);
    mesh.userData.shared = true; mesh.frustumCulled = false;
    object.add(mesh);
  }
  const extras: { mesh: THREE.Object3D; joint: number }[] = [], tall = heightOf(body);
  if (wears === 'soldier' || wears === 'officer') {
    const cloth = new THREE.MeshStandardMaterial({ color: wears === 'soldier' ? '#2a2e1d' : '#10141d', roughness: 0.9 }), head = new THREE.Group(), chest = new THREE.Group(), y = tall - 0.115;
    if (wears === 'soldier') {
      const shell = new THREE.LatheGeometry([[0.149, -0.045], [0.143, 0.0], [0.137, 0.045], [0.115, 0.093], [0.072, 0.126], [0, 0.138]].map(([r, h]) => new THREE.Vector2(r!, h!)), 28).scale(0.95, 1, 1.12);
      head.add(new THREE.Mesh(shell, cloth)); head.children[0]!.position.set(0, y + 0.015, 0.012); (cloth as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    } else {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.112, 0.062, 28), cloth), brim = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.012, 24, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 0.85), black());
      cap.position.set(0, y + 0.085, 0.01); brim.position.set(0, y + 0.05, 0.085); brim.rotation.x = 0.22; head.add(cap, brim);
    }
    const part = (w: number, h: number, d: number, px: number, py: number, pz: number) => { const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.4), cloth); mesh.position.set(px, py, pz); chest.add(mesh); };
    part(0.34, 0.4, 0.29, 0, tall * 0.715, 0); for (const x of [-0.1, 0, 0.1]) part(0.085, 0.13, 0.07, x, tall * 0.655, 0.15);
    extras.push({ mesh: head, joint: JOINTS.indexOf('Head') }, { mesh: chest, joint: JOINTS.indexOf('Spine1') });
    for (const { mesh } of extras) { mesh.matrixAutoUpdate = false; object.add(mesh); }
  }
  const under = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: haloTexture(), color: '#000000', alphaMap: haloTexture(), transparent: true, opacity: 0.9, depthWrite: false })); under.position.y = 0.012; object.add(under);
  const undo = undoOf(restOf(body)), ground = groundOf(undo), pose = makePose(), start = seeded(Math.round(Math.abs(at[0] * 91 + at[2] * 37)))() * 40;
  const m: Motion = { speed: 0, walked: 0, weak: 0.05, sit: 0, ask: 0, search: 0, cough: 0, speak: 0, sinceCough: 99, look: 0, nod: 0, time: 0, ...motion };
  return {
    object,
    play(t) {
      m.time = start + t; m.walked = m.speed * t;
      if (m.speed) object.position.set(at[0] + Math.sin(yaw) * m.speed * t, at[1], at[2] + Math.cos(yaw) * m.speed * t);
      applyPose(stand(poseOf(m, body[0] as 'm' | 'f', pose), restOf(body), m, ground), undo, joints.value);
      for (const { mesh, joint } of extras) { mesh.matrix.copy(joints.value[joint]!); mesh.matrixWorldNeedsUpdate = true; }
    },
  };
}
/** Only the head of somebody who lies in bed. The rest is under the blanket. */
export function sleeper(body: (typeof CAST)[number]): THREE.Group {
  const object = new THREE.Group();
  if (!ready()) return object;
  const joints = { value: JOINTS.map(() => new THREE.Matrix4()) }, hidden = { value: JOINTS.map((name) => (['Neck', 'Head', 'MJaw'].includes(name) ? 0 : 1)) };
  for (const part of PARTS) {
    if (!has(body, part)) continue;
    const mesh = new THREE.Mesh(shapes[body][0]![part], dress(body, part, '#c9d3d0', null, joints, { hidden, worn: BARE }));
    mesh.userData.shared = true; mesh.frustumCulled = false; mesh.position.y = -heightOf(body); object.add(mesh);
  }
  object.rotation.x = -Math.PI / 2;
  return object;
}

/** What shines and mirrors in paint and wet asphalt at night: a dark sky, lamps in a row, and a pale horizon. */
export function nightMirror(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene(), put = (w: number, h: number, d: number, at: V, r: number, g: number, b: number) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide })); mesh.position.set(...at); scene.add(mesh); };
  put(60, 40, 60, [0, 0, 0], 0.03, 0.036, 0.05); put(59, 3, 59, [0, 1, 0], 0.1, 0.1, 0.115); put(59, 0.2, 59, [0, -6, 0], 0.02, 0.02, 0.022);
  for (let i = 0; i < 6; i++) for (const x of [-9, 9]) put(1.6, 0.4, 1.6, [x, 12, -24 + i * 10], 9, 7.4, 5);
  const maker = new THREE.PMREMGenerator(renderer), made = maker.fromScene(scene, 0.03).texture;
  maker.dispose();
  scene.traverse((one) => { if (one instanceof THREE.Mesh) { one.geometry.dispose(); (one.material as THREE.Material).dispose(); } });
  return made;
}

/** Fetches the pictures of the people who act in the news. */
export const castFiles = (): string[] => { pictures(); return CAST.flatMap((name) => [`people_${name}_c`, `people_${name}_n`, ...(has(name, 'hair') ? [`people_${name}_h`] : [])]); };
