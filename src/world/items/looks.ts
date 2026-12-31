import { packed, standing } from './folding';
import { CAMP, FIREWOOD, campStoveShape, cartridge, firewood } from './campfire';
import { BOX, POT, boxShape, potShape } from './pot';
import { cutterHalf } from './cutters';
import * as THREE from 'three';
import type { ItemKind } from '../../balance/items';
import type { Vec3 } from '../../physics/Physics';
import { hollow, type Builder } from '../apartment/Builder';
import { boundsOf, type ModelName } from '../apartment/models';
import { picture } from '../apartment/textures';

interface Look {
  /** Width, height and depth in metres, standing on the middle of its base. The front faces positive Z. */
  size: Vec3;
  build: (b: Builder, label: Label, open: boolean) => void;
  /** Flat things are drawn from above in the inventory. */
  above?: boolean;
}
/** Printed front of a package. */
type Label = (id: string, w: number, h: number, at: Vec3, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, turn?: Vec3) => void;

function model(name: ModelName, scale = 1, turn = 0, above = false): Look {
  const { min, max } = boundsOf(name);
  const [w, h, d] = [0, 1, 2].map((i) => (i === 1 ? max[i]! : Math.max(-min[i]!, max[i]!) * 2) * scale) as [number, number, number];
  return { size: turn ? [d, h, w] : [w, h, d], above, build: (b) => b.model(name, [0, 0, 0], turn, { scale, touch: false }) };
}

const word = (c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, colour: string, fit = 1000) => {
  c.fillStyle = colour;
  c.font = `700 ${size}px Bahnschrift, "Arial Narrow", sans-serif`;
  c.textAlign = 'center';
  c.fillText(text, x, y, fit);
};
const fill = (c: CanvasRenderingContext2D, colour: string, x = 0, y = 0, w = c.canvas.width, h = c.canvas.height) => { c.fillStyle = colour; c.fillRect(x, y, w, h); };

/** A skin over rings that lie one behind the other, each with the same number of points. */
function loft(rings: readonly (readonly Vec3[])[]): THREE.BufferGeometry {
  const n = rings[0]!.length, geometry = new THREE.BufferGeometry(), index: number[] = [];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(rings.flat(2), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(rings.length * n * 2), 2));
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + ((k + 1) % n); index.push(a, b, a + n, b, b + n, a + n); }
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
/** The outline of goggles around both eyes, with a notch for the nose, bent around the face. `z` is how far in front of the skin it lies. */
const eyeline = (scale: number, z: number): Vec3[] => Array.from({ length: 72 }, (_, i) => {
  const a = (i * Math.PI) / 36, c = Math.cos(a), s = Math.sin(a), wide = 0.083 * Math.sign(c) * Math.abs(c) ** 0.62, high = 0.036 * Math.sign(s) * Math.abs(s) ** 0.62;
  const x = wide * scale, y = (high + (s < 0 ? 0.019 * Math.exp(-((wide / 0.02) ** 2)) : 0)) * scale - (1 - scale) * 0.002;
  return [x, y, z - (x * x) / 0.2];
});
/** Half a flat ring, as a strap lies when nobody wears it. */
function band(wide: number, deep: number, high: number): THREE.BufferGeometry {
  const row = (r: number, y: number): Vec3[] => Array.from({ length: 33 }, (_, i) => { const a = (i * Math.PI) / 32; return [Math.cos(a) * (wide + r), y, -Math.sin(a) * (deep + r)]; });
  // There along the outside and back along the inside, so it has two faces.
  return loft([high / 2, -high / 2].map((y) => [...row(0, y), ...row(-0.0014, y).reverse()]));
}

function carton(id: string, [w, h, d]: Vec3, colour: string, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void): Look {
  return {
    size: [w, h, d],
    build: (b, label) => {
      b.box('matte', colour, [-w / 2, 0, -d / 2], [w / 2, h, d / 2], { round: 0.002, touch: false });
      label(id, w * 0.985, h * 0.985, [0, h / 2, d / 2 + 0.0004], draw);
      label(id, w * 0.985, h * 0.985, [0, h / 2, -d / 2 - 0.0004], draw, [0, Math.PI, 0]);
    },
  };
}

/** A card with a recipe in handwriting, lying on its back. */
function card(title: string, colour: string): Look {
  const [w, d] = [0.115, 0.08];
  return { size: [w, 0.0022, d], above: true, build: (b, label) => {
    b.box('matte', '#eee5cd', [-w / 2, 0, -d / 2], [w / 2, 0.0016, d / 2], { touch: false });
    label(`card ${title}`, w * 0.99, d * 0.99, [0, 0.0021, 0], (c, cw, ch) => {
      fill(c, '#f1e8d2'); fill(c, colour, 0, 0, cw, ch * 0.045);
      c.font = `italic 700 ${ch * 0.17}px Georgia, serif`; c.fillStyle = colour; c.textAlign = 'left'; c.fillText(title, cw * 0.07, ch * 0.25, cw * 0.86);
      c.strokeStyle = 'rgb(90 100 120 / 0.35)'; c.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) { const y = ch * (0.4 + 0.12 * i); c.beginPath(); c.moveTo(cw * 0.07, y); c.lineTo(cw * 0.93, y); c.stroke(); }
      // Handwriting that nobody can read from here.
      c.strokeStyle = '#3b3a45'; c.lineWidth = Math.max(1.5, ch * 0.012);
      for (let i = 0; i < 5; i++) { const y = ch * (0.385 + 0.12 * i), end = 0.9 - 0.13 * ((i * 3) % 4); c.beginPath(); for (let x = 0.08; x < end; x += 0.012) { const gap = Math.sin(x * 40 + i * 5) > 0.88; (gap ? c.moveTo : c.lineTo).call(c, cw * x, y - ch * 0.022 * (1 + Math.sin(x * 210 + i * 7))); } c.stroke(); }
    }, [-Math.PI / 2, 0, 0]);
  } };
}

function fruit(colour: string, [x, y, z]: Vec3, stalk: boolean): Look {
  return {
    size: [x * 2, y * 2, z * 2],
    build: (b) => {
      b.ball('matte', colour, [0, y, 0], [x, y, z]);
      if (stalk) b.tube('matte', '#4b3a26', [0.002, y * 2 + 0.004, 0], 0.016, 0.0016, 0.0016, { touch: false, segments: 6, turn: [0, 0, 0.3] });
    },
  };
}

/** Cloth folded into a flat pile. */
function folded([w, h, d]: Vec3, colours: readonly string[], more: (b: Builder) => void = () => {}, material: 'cloth' | 'wool' | 'gloss' | 'matte' = 'cloth'): Look {
  const each = h / colours.length;
  return { size: [w, h, d], above: true, build: (b) => {
    colours.forEach((colour, i) => b.box(material, colour, [-w / 2 + i * 0.003, i * each, -d / 2 + i * 0.004], [w / 2 - (i % 2) * 0.004, i * each + each * 1.08, d / 2], { round: Math.min(0.014, each * 0.45), touch: false }));
    more(b);
  } };
}
const bar = (b: Builder, material: 'matte' | 'metal' | 'gloss' | 'wool' | 'cloth', colour: string, min: Vec3, max: Vec3, round = 0.003) => b.box(material, colour, min, max, { round, touch: false });
/** Rolls that lie along the ground, ahead or to the side. */
const along: Vec3 = [Math.PI / 2, 0, 0], across: Vec3 = [0, 0, -Math.PI / 2];
const roll = (b: Builder, material: 'wood' | 'matte' | 'metal' | 'gloss' | 'wool' | 'cloth', colour: string, at: Vec3, height: number, top: number, bottom = top, turn: Vec3 = [0, 0, 0]) => b.tube(material, colour, at, height, top, bottom, { turn, touch: false, segments: 24 });
const ring = (b: Builder, material: 'matte' | 'metal' | 'cloth', colour: string, at: Vec3, radius: number, thick: number, turn: Vec3 = [0, 0, 0], arc = Math.PI * 2) => b.shape(material, colour, new THREE.TorusGeometry(radius, thick, 8, 36, arc), at, turn);

/** A pack standing on its base: the body, a lid, pockets and straps. */
function bag([w, h, d]: Vec3, colour: string, dark: string, strap: string, extra: (b: Builder) => void = () => {}): Look {
  return { size: [w, h, d], build: (b) => {
    bar(b, 'wool', colour, [-w / 2, 0, -d * 0.36], [w / 2, h * 0.86, d * 0.26], Math.min(w, d) * 0.2);
    bar(b, 'wool', dark, [-w * 0.51, h * 0.7, -d * 0.38], [w * 0.51, h * 0.94, d * 0.31], Math.min(w, d) * 0.13);
    bar(b, 'wool', dark, [-w * 0.36, h * 0.1, d * 0.2], [w * 0.36, h * 0.52, d * 0.46], 0.025);
    for (const x of [-w * 0.22, w * 0.22]) { bar(b, 'matte', strap, [x - 0.011, h * 0.4, d * 0.46], [x + 0.011, h * 0.88, d * 0.475]); bar(b, 'metal', '#b9a679', [x - 0.015, h * 0.55, d * 0.465], [x + 0.015, h * 0.6, d * 0.49]); }
    ring(b, 'matte', strap, [0, h * 0.94, -d * 0.1], 0.034, 0.006, [0, 0, 0], Math.PI);
    extra(b);
  } };
}

export const LOOKS: Record<ItemKind, Look> = {
  beans: model('beans'), tomatoes: model('tomatoes'), sardines: model('sardines', 0.85, 0, true),
  milk: model('milk', 1, 0), canister: model('canister'), cleaner: model('cleaner', 0.95), bleach: model('bleach', 0.95), pan: model('pan', 1, 0, true),
  bread: {
    size: [0.24, 0.1, 0.125],
    build: (b) => {
      // A loaf with a flat base, and pale cuts where the crust opened in the oven.
      const crust = new THREE.SphereGeometry(1, 40, 24);
      const p = crust.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        const cut = y > 0.3 ? 0.05 * Math.max(0, Math.cos((x + z * 0.35) * 11)) ** 6 : 0;
        const full = Math.sign(x) * Math.abs(x) ** 0.86;
        p.setXYZ(i, full * 0.118, Math.max(0, 0.034 + y * 0.064 - cut * 0.12), z * 0.061);
      }
      crust.computeVertexNormals();
      b.shape('matte', '#a06a35', crust, [0, 0, 0]);
      for (const x of [-0.057, 0.004, 0.064]) b.ball('matte', '#d3aa70', [x, 0.0885, 0], [0.0085, 0.006, 0.034], [0, 0.34, 0]);
    },
  },
  crackers: carton('crackers', [0.085, 0.21, 0.05], '#b9812f', (c, w, h) => {
    fill(c, '#c8923a'); fill(c, '#7a2f28', 0, h * 0.08, w, h * 0.27);
    word(c, 'CRACKERS', w / 2, h * 0.25, h * 0.12, '#f3e6c8', w * 0.88);
    for (const [x, y] of [[0.36, 0.58], [0.64, 0.76]] as const) {
      fill(c, '#e8c88a', w * x - w * 0.24, h * y - h * 0.1, w * 0.48, h * 0.2);
      c.fillStyle = '#b98c48';
      for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(w * x + ((i % 3) - 1) * w * 0.14, h * y + (Math.floor(i / 3) - 1) * h * 0.06, 3, 0, 7); c.fill(); }
    }
  }),
  cereal: carton('cereal', [0.18, 0.27, 0.06], '#2f5a63', (c, w, h) => {
    fill(c, '#33626b'); word(c, 'OATS', w / 2, h * 0.28, h * 0.24, '#f3e6c8', w * 0.85); word(c, '& RAISINS', w / 2, h * 0.4, h * 0.085, '#e7b45a', w * 0.8);
    c.fillStyle = '#efe7d6'; c.beginPath(); c.ellipse(w / 2, h * 0.66, w * 0.38, h * 0.06, 0, 0, 7); c.fill();
    c.beginPath(); c.arc(w / 2, h * 0.67, w * 0.36, 0, Math.PI); c.fill();
    for (let i = 0; i < 70; i++) { c.fillStyle = i % 6 ? '#c99a55' : '#4a2c22'; c.beginPath(); c.ellipse(w * (0.5 + 0.33 * Math.sin(i * 2.4) * Math.sqrt(i / 70)), h * (0.655 + 0.04 * Math.cos(i * 2.4) * Math.sqrt(i / 70)), 7, 4, i, 0, 7); c.fill(); }
  }),
  painkillers: carton('painkillers', [0.085, 0.05, 0.022], '#e9ebe8', (c, w, h) => {
    fill(c, '#eef0ec'); fill(c, '#3f7f8c', 0, h * 0.62, w, h * 0.38); fill(c, '#b5533c', w * 0.05, h * 0.16, w * 0.05, h * 0.32);
    word(c, 'Paracetamol', w * 0.55, h * 0.45, h * 0.27, '#23343a', w * 0.8); word(c, '500 mg', w * 0.5, h * 0.87, h * 0.2, '#ffffff');
  }),
  peas: {
    size: [0.15, 0.2, 0.06],
    build: (b, label) => {
      b.shape('gloss', '#4f8a55', new THREE.SphereGeometry(1, 24, 18).scale(0.075, 0.1, 0.03), [0, 0.1, 0]);
      label('peas', 0.105, 0.12, [0, 0.1, 0.0302], (c, w, h) => {
        fill(c, '#e9efe2'); word(c, 'PEAS', w / 2, h * 0.36, h * 0.27, '#2d6a3b', w * 0.86);
        for (let i = 0; i < 26; i++) { c.fillStyle = i % 2 ? '#5fa14c' : '#7bbb5c'; c.beginPath(); c.arc(w * (0.15 + ((i * 37) % 70) / 100), h * (0.55 + ((i * 23) % 34) / 100), h * 0.055, 0, 7); c.fill(); }
      });
    },
  },
  carrot: {
    size: [0.19, 0.036, 0.036],
    build: (b) => {
      const root = [[0, -0.09], [0.003, -0.085], [0.007, -0.05], [0.012, 0.01], [0.016, 0.055], [0.0155, 0.066], [0.008, 0.072], [0, 0.072]].map(([x, y]) => new THREE.Vector2(x, y));
      b.shape('matte', '#c8641c', new THREE.LatheGeometry(new THREE.SplineCurve(root).getPoints(40), 24), [0, 0.0165, 0], [0, 0, -Math.PI / 2]);
      for (const a of [-0.35, 0, 0.35]) b.tube('matte', '#5f7f38', [0.081, 0.018, a * 0.014], 0.022, 0.0016, 0.002, { touch: false, segments: 6, turn: [a, 0, -Math.PI / 2] });
    },
  },
  tomato: {
    size: [0.072, 0.066, 0.072],
    build: (b) => {
      b.ball('gloss', '#b32c1c', [0, 0.029, 0], [0.036, 0.029, 0.036]);
      for (let i = 0; i < 5; i++) b.ball('matte', '#4f7a35', [Math.cos(i * 1.257) * 0.009, 0.0565, Math.sin(i * 1.257) * 0.009], [0.01, 0.0012, 0.003], [0, -i * 1.257, 0]);
      b.tube('matte', '#4f7a35', [0.001, 0.061, 0], 0.01, 0.0014, 0.0018, { touch: false, segments: 6 });
    },
  },
  pepper: {
    size: [0.076, 0.1, 0.076],
    build: (b) => {
      for (let i = 0; i < 4; i++) b.ball('gloss', '#c9a024', [Math.cos(i * 1.571) * 0.0125, 0.041, Math.sin(i * 1.571) * 0.0125], [0.0245, 0.041, 0.0245]);
      b.ball('matte', '#4f7a35', [0, 0.077, 0], [0.012, 0.005, 0.012]);
      b.tube('matte', '#4f7a35', [0.003, 0.088, 0], 0.022, 0.0035, 0.0045, { touch: false, segments: 10, turn: [0, 0, -0.25] });
    },
  },
  jerky: carton('jerky', [0.09, 0.13, 0.016], '#3a211b', (c, w, h) => {
    fill(c, '#40241c'); fill(c, '#c3502e', 0, h * 0.12, w, h * 0.3);
    word(c, 'BEEF', w / 2, h * 0.25, h * 0.12, '#f4e3c0', w * 0.8); word(c, 'JERKY', w / 2, h * 0.38, h * 0.13, '#f4e3c0', w * 0.86);
    for (let i = 0; i < 4; i++) { c.save(); c.translate(w * (0.3 + 0.13 * i), h * 0.67); c.rotate(0.25 - i * 0.12); c.fillStyle = i % 2 ? '#8a4530' : '#74341f'; c.beginPath(); c.roundRect(-w * 0.05, -h * 0.17, w * 0.1, h * 0.34, 10); c.fill(); c.restore(); }
  }),
  apricots: carton('apricots', [0.095, 0.12, 0.03], '#d9c7a0', (c, w, h) => {
    fill(c, '#e2d2ac'); fill(c, '#7b8a4a', 0, 0, w, h * 0.12); word(c, 'APRICOTS', w / 2, h * 0.32, h * 0.13, '#7a3d18', w * 0.84); word(c, 'sun dried', w / 2, h * 0.44, h * 0.08, '#7a3d18', w * 0.8);
    for (let i = 0; i < 11; i++) { c.fillStyle = i % 2 ? '#cf7a2a' : '#b8601e'; c.beginPath(); c.ellipse(w * (0.2 + ((i * 29) % 62) / 100), h * (0.6 + ((i * 17) % 30) / 100), w * 0.09, h * 0.055, i, 0, 7); c.fill(); }
  }),
  chocolate: {
    size: [0.075, 0.012, 0.15], above: true,
    build: (b, label) => {
      b.box('matte', '#3a2430', [-0.0375, 0, -0.075], [0.0375, 0.012, 0.075], { round: 0.002, touch: false });
      label('chocolate', 0.074, 0.12, [0, 0.0124, 0], (c, w, h) => {
        fill(c, '#46293a'); fill(c, '#c9a13c', w * 0.08, h * 0.2, w * 0.84, h * 0.02); fill(c, '#c9a13c', w * 0.08, h * 0.78, w * 0.84, h * 0.02);
        word(c, 'NOIR', w / 2, h * 0.52, h * 0.17, '#ecd9a8', w * 0.8); word(c, '70%', w / 2, h * 0.68, h * 0.09, '#ecd9a8');
      }, [-Math.PI / 2, 0, 0]);
      b.box('metal', '#c9c9c6', [-0.036, 0.001, 0.0605], [0.036, 0.0125, 0.0745], { touch: false });
    },
  },
  jam: {
    size: [0.074, 0.115, 0.074],
    build: (b, label) => {
      b.tube('gloss', '#a5531f', [0, 0.047, 0], 0.094, 0.036, 0.036, { touch: false, segments: 28 });
      b.tube('metal', '#c3a24c', [0, 0.104, 0], 0.02, 0.037, 0.037, { touch: false, segments: 28 });
      label('jam', 0.044, 0.044, [0, 0.048, 0.0372], (c, w, h) => { fill(c, '#efe6d0'); c.font = `italic 600 ${h * 0.3}px Georgia, serif`; c.fillStyle = '#4a3527'; c.textAlign = 'center'; c.fillText('Apricot', w / 2, h * 0.5, w * 0.86); c.fillText('June', w / 2, h * 0.82); });
    },
  },
  cheese: {
    size: [0.13, 0.05, 0.09],
    build: (b) => {
      const wedge = new THREE.Shape([[-0.065, -0.045], [0.065, 0], [-0.065, 0.045]].map(([x, y]) => new THREE.Vector2(x, y)));
      b.shape('matte', '#d8b04a', new THREE.ExtrudeGeometry(wedge, { depth: 0.044, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.003, bevelSegments: 2 }), [0, 0.003, 0], [-Math.PI / 2, 0, 0]);
      b.box('matte', '#b5533c', [-0.069, 0, -0.044], [-0.064, 0.05, 0.044], { round: 0.002, touch: false });
    },
  },
  campStove: { size: CAMP.size, build: campStoveShape },
  gas: { size: [0.11, 0.076, 0.11], build: cartridge },
  campfire: { size: FIREWOOD, build: (b) => firewood(b) },
  pot: { size: [0.265, POT.height + 0.003, POT.radius * 2], build: potShape },
  oats: carton('oats', [0.115, 0.185, 0.062], '#c9a978', (c, w, h) => {
    fill(c, '#d2b283'); fill(c, '#6b3f2a', 0, h * 0.14, w, h * 0.3); word(c, 'ROLLED', w / 2, h * 0.26, h * 0.1, '#f3e3c1', w * 0.8); word(c, 'OATS', w / 2, h * 0.41, h * 0.15, '#f3e3c1', w * 0.84);
    for (let i = 0; i < 34; i++) { c.fillStyle = i % 3 ? '#efdcb4' : '#c79f63'; c.beginPath(); c.ellipse(w * (0.16 + ((i * 37) % 68) / 100), h * (0.56 + ((i * 23) % 26) / 100), w * 0.045, h * 0.016, i, 0, 7); c.fill(); }
    word(c, '500 g', w * 0.5, h * 0.94, h * 0.06, '#5a3a24');
  }),
  rice: carton('rice', [0.1, 0.17, 0.055], '#e4e1d4', (c, w, h) => {
    fill(c, '#eceadf'); fill(c, '#2f5a74', 0, h * 0.12, w, h * 0.27); word(c, 'RICE', w / 2, h * 0.32, h * 0.18, '#f3f1e6', w * 0.8);
    for (let i = 0; i < 44; i++) { c.fillStyle = i % 3 ? '#cfc7ae' : '#fffdf2'; c.beginPath(); c.ellipse(w * (0.16 + ((i * 37) % 68) / 100), h * (0.52 + ((i * 23) % 30) / 100), w * 0.032, h * 0.007, i * 1.3, 0, 7); c.fill(); }
    word(c, '500 g', w * 0.5, h * 0.94, h * 0.06, '#2f4a58');
  }),
  pasta: carton('pasta', [0.1, 0.19, 0.055], '#2b3f73', (c, w, h) => {
    fill(c, '#2b3f73'); word(c, 'PASTA', w / 2, h * 0.24, h * 0.13, '#f2e6c4', w * 0.84); fill(c, '#f2e6c4', w * 0.14, h * 0.28, w * 0.72, h * 0.008);
    // A window in the packet, with the tubes behind it.
    c.fillStyle = '#6b4c23'; c.beginPath(); c.roundRect(w * 0.14, h * 0.38, w * 0.72, h * 0.42, 14); c.fill(); c.save(); c.clip();
    for (let i = 0; i < 30; i++) { c.save(); c.translate(w * (0.16 + ((i * 37) % 70) / 100), h * (0.4 + ((i * 23) % 40) / 100)); c.rotate(i * 1.9); c.fillStyle = i % 3 ? '#e2bd6c' : '#cfa551'; c.beginPath(); c.roundRect(-w * 0.09, -h * 0.013, w * 0.18, h * 0.026, 4); c.fill(); c.restore(); }
    c.restore(); word(c, '500 g', w * 0.5, h * 0.93, h * 0.06, '#f2e6c4');
  }),
  lentils: carton('lentils', [0.1, 0.16, 0.055], '#7c7a4a', (c, w, h) => {
    fill(c, '#8b8852'); fill(c, '#3f4526', 0, h * 0.12, w, h * 0.27); word(c, 'LENTILS', w / 2, h * 0.3, h * 0.13, '#efe7c6', w * 0.86);
    for (let i = 0; i < 50; i++) { c.fillStyle = i % 3 ? '#6d5230' : '#8d6c3f'; c.beginPath(); c.ellipse(w * (0.14 + ((i * 37) % 72) / 100), h * (0.5 + ((i * 23) % 33) / 100), w * 0.032, h * 0.018, i, 0, 7); c.fill(); }
    word(c, '500 g', w * 0.5, h * 0.94, h * 0.06, '#efe7c6');
  }),
  foodBox: { size: [BOX.wide + 0.012, BOX.height + 0.008, BOX.deep + 0.012], build: boxShape },
  cardTomatoSoup: card('Tomato soup', '#b5472f'), cardBeanStew: card('Bean stew', '#8a5a35'), cardRiceBeans: card('Rice and beans', '#3f6a7a'),
  cardLentilStew: card('Lentil stew', '#6c6b34'), cardPasta: card('Pasta', '#33457a'), cardFried: card('Fried potatoes', '#a9782c'),
  potato: {
    size: [0.1, 0.066, 0.072],
    build: (b) => {
      // Never quite round, with a few eyes in the skin.
      const skin = new THREE.SphereGeometry(1, 32, 20), p = skin.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], k = 1 + 0.05 * Math.sin(x * 3.1 + z * 2.3) + 0.03 * Math.sin(y * 5 + x * 4); p.setXYZ(i, x * k * 0.047, 0.032 + y * k * 0.0305, z * k * 0.0335); }
      skin.computeVertexNormals();
      b.shape('matte', '#a88654', skin, [0, 0, 0]);
      for (const [x, y, z] of [[0.02, 0.055, 0.016], [-0.024, 0.05, 0.02], [0.004, 0.034, 0.0335], [-0.012, 0.0625, -0.006]] as const) b.ball('matte', '#7d5f38', [x, y, z], [0.0032, 0.0018, 0.0022]);
    },
  },
  onion: {
    size: [0.074, 0.082, 0.074],
    build: (b) => {
      const outline = [[0, 0], [0.01, 0.001], [0.028, 0.012], [0.036, 0.03], [0.031, 0.049], [0.014, 0.062], [0.005, 0.072], [0.0035, 0.08], [0, 0.081]].map(([x, y]) => new THREE.Vector2(x, y));
      b.shape('gloss', '#b0702f', new THREE.LatheGeometry(new THREE.SplineCurve(outline).getPoints(36), 28), [0, 0, 0]);
      for (let i = 0; i < 6; i++) b.tube('matte', '#d8c9a3', [Math.cos(i) * 0.004, 0.0015, Math.sin(i) * 0.004], 0.003, 0.0004, 0.0006, { touch: false, segments: 5 });
    },
  },
  stock: {
    size: [0.03, 0.024, 0.03],
    build: (b, label) => {
      b.box('metal', '#c8a646', [-0.0145, 0, -0.0145], [0.0145, 0.023, 0.0145], { round: 0.002, touch: false });
      label('stock', 0.026, 0.02, [0, 0.0115, 0.0147], (c, w, h) => { fill(c, '#a83a24'); word(c, 'STOCK', w / 2, h * 0.62, h * 0.34, '#f6e7bd', w * 0.86); });
      label('stockTop', 0.026, 0.026, [0, 0.0232, 0], (c, w, h) => { fill(c, '#a83a24'); word(c, 'STOCK', w / 2, h * 0.6, h * 0.28, '#f6e7bd', w * 0.86); }, [-Math.PI / 2, 0, 0]);
    },
  },
  pear: {
    size: [0.074, 0.115, 0.074],
    build: (b) => {
      const outline = [[0, 0], [0.024, 0.002], [0.036, 0.022], [0.034, 0.045], [0.022, 0.068], [0.015, 0.086], [0.008, 0.097], [0, 0.099]].map(([x, y]) => new THREE.Vector2(x, y));
      b.shape('matte', '#9aa04a', new THREE.LatheGeometry(new THREE.SplineCurve(outline).getPoints(24), 24), [0, 0, 0]);
      b.tube('matte', '#4b3a26', [0.002, 0.105, 0], 0.018, 0.0015, 0.0018, { touch: false, segments: 6, turn: [0, 0, 0.25] });
    },
  },
  apple: fruit('#a8402f', [0.037, 0.034, 0.037], true), orange: fruit('#cf7d26', [0.038, 0.037, 0.038], false),
  jug: {
    size: [0.15, 0.255, 0.1],
    build: (b) => {
      const outline = [[0, 0], [0.04, 0], [0.044, 0.006], [0.046, 0.05], [0.043, 0.13], [0.039, 0.19], [0.043, 0.24], [0.04, 0.24], [0.036, 0.19]].map(([x, y]) => new THREE.Vector2(x, y));
      b.shape('gloss', '#8fb3a6', new THREE.LatheGeometry(outline, 36), [0, 0, 0]);
      b.tube('gloss', '#e9ece6', [0, 0.241, 0], 0.012, 0.0425, 0.0445, { touch: false, segments: 36 });
      b.box('gloss', '#e9ece6', [-0.01, 0.238, -0.056], [0.01, 0.247, -0.03], { round: 0.004, touch: false });
      const handle = new THREE.CatmullRomCurve3([[-0.036, 0.215, 0], [-0.075, 0.21, 0], [-0.084, 0.15, 0], [-0.07, 0.085, 0], [-0.04, 0.075, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      b.shape('gloss', '#8fb3a6', new THREE.TubeGeometry(handle, 28, 0.0065, 10), [0, 0, 0]);
      for (const y of [0.06, 0.1, 0.14]) b.tube('gloss', '#6f978a', [0, y, 0], 0.0015, 0.0462, 0.0466, { touch: false, segments: 36 });
    },
  },
  water: {
    size: [0.076, 0.26, 0.076],
    build: (b, label, open) => {
      const outline = [[0, 0], [0.034, 0], [0.037, 0.006], [0.037, 0.17], [0.03, 0.2], [0.014, 0.226], [0.013, 0.24]].map(([x, y]) => new THREE.Vector2(x, y));
      b.shape('gloss', '#9cc0cc', new THREE.LatheGeometry(outline, 28), [0, 0, 0]);
      if (!open) b.tube('matte', '#2f5f8a', [0, 0.25, 0], 0.02, 0.0145, 0.0145, { touch: false });
      b.tube('matte', '#e6ecec', [0, 0.11, 0], 0.062, 0.0375, 0.0375, { touch: false, segments: 28 });
      label('water', 0.045, 0.05, [0, 0.11, 0.0384], (c, w, h) => { fill(c, '#e6ecec'); word(c, 'WATER', w / 2, h * 0.48, h * 0.3, '#2f5f8a', w * 0.92); word(c, '1 L', w / 2, h * 0.82, h * 0.24, '#5d7f8f'); });
    },
  },
  opener: {
    size: [0.055, 0.02, 0.17], above: true,
    build: (b) => {
      for (const s of [-1, 1]) b.box('matte', '#a8382c', [s * 0.011 - 0.0065, 0.002, -0.01], [s * 0.011 + 0.0065, 0.015, 0.085], { round: 0.006, turn: [0, s * 0.06, 0], touch: false });
      b.box('metal', '#b9bab6', [-0.012, 0.004, -0.075], [0.012, 0.012, 0], { round: 0.003, touch: false });
      b.tube('metal', '#c9cac6', [0, 0.013, -0.06], 0.006, 0.015, 0.015, { touch: false });
      b.box('metal', '#8f908c', [-0.026, 0.013, -0.042], [0.026, 0.018, -0.03], { round: 0.003, touch: false });
    },
  },
  knife: {
    size: [0.036, 0.016, 0.3], above: true,
    build: (b) => {
      const blade = new THREE.Shape();
      blade.moveTo(-0.013, 0); blade.lineTo(0.015, 0); blade.lineTo(0.015, 0.11); blade.quadraticCurveTo(0.012, 0.155, -0.013, 0.175); blade.closePath();
      b.shape('metal', '#c6c8c6', new THREE.ExtrudeGeometry(blade, { depth: 0.0018, bevelEnabled: false }), [0, 0.007, 0.022], [-Math.PI / 2, 0, 0]);
      b.box('wood', '#6d4a33', [-0.012, 0, 0.02], [0.013, 0.016, 0.148], { round: 0.006, touch: false });
      for (const z of [0.05, 0.085, 0.12]) b.tube('metal', '#c3a24c', [0, 0.0162, z], 0.001, 0.0028, 0.0028, { touch: false, segments: 10 });
    },
  },
  bandage: {
    size: [0.075, 0.03, 0.09], above: true,
    build: (b, label) => {
      b.box('cloth', '#e8e4d8', [-0.0375, 0, -0.045], [0.0375, 0.03, 0.045], { round: 0.012, touch: false });
      label('bandage', 0.05, 0.036, [0, 0.0304, 0], (c, w, h) => { fill(c, '#dfe6e2'); word(c, 'STERILE', w * 0.6, h * 0.62, h * 0.3, '#3b5a60', w * 0.66); fill(c, '#b5423a', w * 0.08, h * 0.4, w * 0.18, h * 0.18); fill(c, '#b5423a', w * 0.13, h * 0.27, w * 0.08, h * 0.44); }, [-Math.PI / 2, 0, 0]);
    },
  },
  soap: { size: [0.09, 0.03, 0.06], build: (b) => { b.box('gloss', '#e6e3d6', [-0.045, 0, -0.03], [0.045, 0.03, 0.03], { round: 0.012, touch: false }); b.box('gloss', '#d8d5c6', [-0.027, 0.0292, -0.014], [0.027, 0.0306, 0.014], { round: 0.0006, touch: false }); } },
  toiletRoll: {
    size: [0.11, 0.1, 0.11],
    build: (b) => { b.shape('matte', '#ece9e0', hollow(0.055, 0.055, 0.1, 32, 0.033), [0, 0.05, 0]); b.shape('matte', '#ece9e0', new THREE.RingGeometry(0.021, 0.055, 32), [0, 0.1, 0], [-Math.PI / 2, 0, 0]); b.shape('matte', '#a98a62', hollow(0.0222, 0.0222, 0.099, 24, 0.0015), [0, 0.05, 0]); },
  },
  towel: { size: [0.2, 0.075, 0.24], build: (b) => { for (const [i, c] of ['#8fa3a3', '#87999a', '#93a6a5'].entries()) b.box('wool', c, [-0.1 + i * 0.002, i * 0.025, -0.12 + i * 0.003], [0.1, i * 0.025 + 0.026, 0.12], { round: 0.012, touch: false }); } },
  batteries: {
    size: [0.055, 0.02, 0.08], above: true,
    build: (b) => {
      b.box('matte', '#2b2f38', [-0.0275, 0, -0.04], [0.0275, 0.003, 0.04], { round: 0.001, touch: false });
      for (const x of [-0.012, 0.012]) {
        b.tube('gloss', '#23262b', [x, 0.011, 0.008], 0.034, 0.0075, 0.0075, { turn: [Math.PI / 2, 0, 0], touch: false });
        b.tube('metal', '#c98b3c', [x, 0.011, -0.018], 0.018, 0.0075, 0.0075, { turn: [Math.PI / 2, 0, 0], touch: false });
        b.tube('metal', '#c9c9c6', [x, 0.011, -0.028], 0.003, 0.003, 0.003, { turn: [Math.PI / 2, 0, 0], touch: false });
      }
    },
  },
  candle: { size: [0.06, 0.1, 0.06], build: (b) => { b.tube('gloss', '#e7dcc0', [0, 0.044, 0], 0.088, 0.027, 0.029, { touch: false, segments: 28 }); b.ball('gloss', '#e7dcc0', [0.02, 0.06, 0.018], [0.006, 0.022, 0.006]); b.tube('matte', '#201a16', [0, 0.094, 0], 0.012, 0.0012, 0.0012, { touch: false, segments: 6 }); } },
  matches: {
    size: [0.055, 0.017, 0.038], above: true,
    build: (b, label) => {
      b.box('matte', '#6a4a35', [-0.0275, 0, -0.019], [0.0275, 0.0165, 0.019], { touch: false });
      label('matches', 0.054, 0.037, [0, 0.0168, 0], (c, w, h) => { fill(c, '#c2a35d'); fill(c, '#8f2f28', w * 0.04, h * 0.06, w * 0.92, h * 0.88); word(c, 'MATCHES', w / 2, h * 0.6, h * 0.3, '#f0dfb4', w * 0.8); }, [-Math.PI / 2, 0, 0]);
    },
  },
  torch: {
    size: [0.052, 0.05, 0.21], above: true,
    build: (b) => {
      roll(b, 'matte', '#2a2d31', [0, 0.025, 0.03], 0.14, 0.0165, 0.0165, along);
      for (let i = 0; i < 6; i++) roll(b, 'matte', '#1c1e21', [0, 0.025, -0.01 + i * 0.016], 0.006, 0.0175, 0.0175, along);
      roll(b, 'matte', '#33373c', [0, 0.025, -0.06], 0.045, 0.0165, 0.0255, along);
      roll(b, 'metal', '#c9cac6', [0, 0.025, -0.0845], 0.006, 0.0258, 0.0258, along);
      roll(b, 'gloss', '#f2ecd6', [0, 0.025, -0.0882], 0.002, 0.0222, 0.0222, along);
      bar(b, 'gloss', '#a8382c', [-0.0055, 0.04, -0.035], [0.0055, 0.0445, -0.018], 0.002);
      roll(b, 'metal', '#8f908c', [0, 0.025, 0.102], 0.006, 0.0165, 0.0165, along);
    },
  },
  crowbar: {
    size: [0.1, 0.03, 0.5], above: true,
    build: (b) => {
      const path = new THREE.CatmullRomCurve3([[0.058, 0.012, -0.2], [0.045, 0.012, -0.226], [0.018, 0.012, -0.236], [-0.004, 0.012, -0.218], [-0.008, 0.012, -0.17], [-0.008, 0.012, 0.1], [-0.006, 0.013, 0.2], [0.006, 0.018, 0.238]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      b.shape('gloss', '#8d2a22', new THREE.TubeGeometry(path, 60, 0.0098, 6), [0, 0, 0]);
      bar(b, 'metal', '#a9aaa6', [0.047, 0.004, -0.203], [0.072, 0.02, -0.172], 0.004);
      b.box('metal', '#a9aaa6', [-0.006, 0.012, 0.222], [0.022, 0.021, 0.25], { round: 0.003, turn: [-0.2, 0, 0], touch: false });
    },
  },
  boltCutters: {
    size: [0.13, 0.03, 0.66], above: true,
    build: (b) => { b.shifted([0, 0.0145, -0.25], () => { cutterHalf(b, 1); cutterHalf(b, -1); }); },
  },
  wrench: {
    size: [0.062, 0.016, 0.3], above: true,
    build: (b) => {
      const jaw = new THREE.Shape();
      jaw.moveTo(-0.013, -0.02); jaw.lineTo(0.013, -0.02); jaw.lineTo(0.03, 0.004); jaw.lineTo(0.029, 0.034); jaw.lineTo(0.012, 0.043); jaw.lineTo(0.011, 0.014); jaw.lineTo(-0.009, 0.01); jaw.lineTo(-0.014, 0.038); jaw.lineTo(-0.029, 0.028); jaw.lineTo(-0.029, 0.002); jaw.closePath();
      b.shape('metal', '#a3a6a5', new THREE.ExtrudeGeometry(jaw, { depth: 0.011, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2 }), [0, 0.0015, -0.105], [-Math.PI / 2, 0, 0]);
      bar(b, 'metal', '#9a9d9c', [-0.012, 0.002, -0.09], [0.012, 0.013, 0.125], 0.004); bar(b, 'metal', '#7e8180', [-0.006, 0.011, -0.06], [0.006, 0.0138, 0.1], 0.001);
      ring(b, 'metal', '#a3a6a5', [0, 0.0075, 0.134], 0.013, 0.0055, [Math.PI / 2, 0, 0]);
    },
  },
  hammer: {
    size: [0.13, 0.034, 0.33], above: true,
    build: (b) => {
      roll(b, 'wood', '#a5763f', [0, 0.017, 0.02], 0.27, 0.0135, 0.0105, along); roll(b, 'wood', '#8a5f31', [0, 0.017, 0.12], 0.085, 0.0155, 0.0135, along);
      bar(b, 'metal', '#5c6062', [-0.02, 0.002, -0.156], [0.02, 0.032, -0.118], 0.006);
      roll(b, 'metal', '#6c7072', [0.038, 0.017, -0.137], 0.036, 0.0125, 0.0125, across); roll(b, 'metal', '#b9bcba', [0.058, 0.017, -0.137], 0.012, 0.0155, 0.0155, across);
      for (const s of [-1, 1]) b.box('metal', '#6c7072', [-0.066, 0.013, -0.137 + s * 0.008 - 0.006], [-0.014, 0.022, -0.137 + s * 0.008 + 0.006], { round: 0.003, turn: [0, s * 0.12, 0.16], touch: false });
    },
  },
  cleaver: {
    size: [0.1, 0.02, 0.33], above: true,
    build: (b) => {
      const blade = new THREE.Shape();
      blade.moveTo(-0.018, 0); blade.lineTo(0.05, 0); blade.quadraticCurveTo(0.063, 0.09, 0.055, 0.176); blade.lineTo(-0.02, 0.18); blade.closePath();
      const hole = new THREE.Path(); hole.absarc(-0.004, 0.158, 0.007, 0, Math.PI * 2); blade.holes.push(hole);
      b.shape('metal', '#bfc2c0', new THREE.ExtrudeGeometry(blade, { depth: 0.0026, bevelEnabled: false }), [0, 0.0085, 0.02], [-Math.PI / 2, 0, 0]);
      b.box('metal', '#e2e4e2', [0.047, 0.0088, -0.15], [0.058, 0.0108, 0.018], { round: 0.0008, touch: false });
      b.box('wood', '#4b3325', [-0.014, 0, 0.018], [0.014, 0.02, 0.15], { round: 0.007, touch: false });
      for (const z of [0.045, 0.084, 0.123]) b.tube('metal', '#c3a24c', [0, 0.0202, z], 0.001, 0.0035, 0.0035, { touch: false, segments: 12 });
    },
  },
  bat: {
    size: [0.07, 0.07, 0.82], above: true,
    build: (b) => {
      const side = ([[0, -0.41], [0.02, -0.409], [0.03, -0.4], [0.034, -0.38], [0.034, -0.2], [0.03, -0.06], [0.02, 0.09], [0.0135, 0.2], [0.0125, 0.37], [0.015, 0.385], [0.022, 0.393], [0.022, 0.404], [0.012, 0.41], [0, 0.41]] as const).map(([r, z]) => new THREE.Vector2(r, z));
      b.shape('wood', '#b98a52', new THREE.LatheGeometry(side, 28), [0, 0.035, 0], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 15; i++) roll(b, 'cloth', i % 2 ? '#2b2826' : '#34302d', [0, 0.035, 0.19 + i * 0.0125], 0.0128, 0.0152, 0.0146, along);
      ring(b, 'matte', '#5a3a1e', [0, 0.035, -0.13], 0.0322, 0.0012); ring(b, 'matte', '#5a3a1e', [0, 0.035, -0.12], 0.0319, 0.0012);
    },
  },
  huntingKnife: {
    size: [0.05, 0.026, 0.29], above: true,
    build: (b) => {
      const blade = new THREE.Shape();
      blade.moveTo(-0.014, 0); blade.lineTo(0.015, 0); blade.lineTo(0.016, 0.1); blade.quadraticCurveTo(0.013, 0.14, -0.008, 0.166); blade.quadraticCurveTo(-0.006, 0.13, -0.014, 0.108); blade.closePath();
      b.shape('metal', '#8f9496', new THREE.ExtrudeGeometry(blade, { depth: 0.0036, bevelEnabled: false }), [0, 0.0112, 0.022], [-Math.PI / 2, 0, 0]);
      b.box('metal', '#d5d8d7', [0.0105, 0.0114, -0.075], [0.0168, 0.0146, 0.02], { round: 0.0008, touch: false });
      bar(b, 'metal', '#55585a', [-0.025, 0.005, 0.02], [0.025, 0.021, 0.027], 0.003);
      b.box('matte', '#2c2a27', [-0.014, 0.001, 0.027], [0.014, 0.025, 0.138], { round: 0.009, touch: false });
      for (let i = 0; i < 7; i++) bar(b, 'matte', '#201e1c', [-0.0147, 0.0004, 0.038 + i * 0.013], [0.0147, 0.0256, 0.043 + i * 0.013], 0.009);
      bar(b, 'metal', '#55585a', [-0.0135, 0.003, 0.136], [0.0135, 0.023, 0.145], 0.004);
    },
  },
  axe: {
    size: [0.24, 0.036, 0.76], above: true,
    build: (b) => {
      const path = new THREE.CatmullRomCurve3([[0, 0.018, -0.36], [0, 0.018, -0.1], [-0.006, 0.018, 0.15], [0.006, 0.018, 0.31], [0.018, 0.018, 0.375]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const haft = new THREE.TubeGeometry(path, 60, 0.0155, 14); b.shape('gloss', '#a8322a', haft, [0, 0, 0]);
      for (let i = 0; i < 9; i++) roll(b, 'cloth', i % 2 ? '#26231f' : '#302c28', [-0.004 + i * 0.0013, 0.018, 0.19 + i * 0.0145], 0.0149, 0.0192, 0.0192, along);
      const face = new THREE.Shape();
      face.moveTo(-0.028, -0.028); face.lineTo(0.03, -0.028); face.quadraticCurveTo(0.075, -0.034, 0.122, -0.075); face.quadraticCurveTo(0.142, 0, 0.122, 0.062); face.quadraticCurveTo(0.075, 0.03, 0.03, 0.028); face.lineTo(-0.028, 0.026); face.lineTo(-0.09, 0.004); face.lineTo(-0.09, -0.008); face.closePath();
      const head = new THREE.ExtrudeGeometry(face, { depth: 0.034, bevelEnabled: false, curveSegments: 14 }), at = head.getAttribute('position');
      // Thin towards the edge and towards the spike.
      for (let i = 0; i < at.count; i++) { const x = at.getX(i), thick = x > 0.03 ? Math.max(0.05, 1 - (x - 0.03) / 0.1) : x < -0.028 ? Math.max(0.15, 1 + (x + 0.028) / 0.07) : 1; at.setZ(i, 0.017 + (at.getZ(i) - 0.017) * thick); }
      head.computeVertexNormals();
      b.shape('metal', '#8b8f90', head, [0, 0.001, -0.315], [-Math.PI / 2, 0, 0]);
      bar(b, 'metal', '#5e6264', [-0.02, 0.004, -0.375], [0.02, 0.032, -0.36], 0.003);
    },
  },
  cap: {
    size: [0.19, 0.12, 0.28],
    build: (b) => {
      b.ball('cloth', '#4a5568', [0, 0.03, -0.02], [0.094, 0.088, 0.1]); roll(b, 'cloth', '#414b5c', [0, 0.024, -0.02], 0.03, 0.0955, 0.0965);
      b.ball('cloth', '#3a4453', [0, 0.018, 0.075], [0.075, 0.008, 0.08]); b.ball('cloth', '#3a4453', [0, 0.119, -0.02], [0.01, 0.005, 0.01]);
      for (let i = 0; i < 3; i++) ring(b, 'cloth', '#3f495a', [0, 0.03, -0.02], 0.0945, 0.0012, [0, (i * Math.PI) / 3, 0], Math.PI);
    },
  },
  bikeHelmet: {
    size: [0.22, 0.16, 0.29],
    build: (b) => {
      const shell = (r: number, w: number, h: number, l: number) => new THREE.SphereGeometry(r, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2).scale(w, h, l);
      b.shape('gloss', '#d8dad6', shell(0.1, 1.04, 1.12, 1.36), [0, 0.036, 0]); roll(b, 'matte', '#24282c', [0, 0.012, 0], 0.024, 0.099, 0.094); b.shape('matte', '#2b2f33', new THREE.CylinderGeometry(0.1035, 0.1, 0.02, 40).scale(1, 1, 1.32), [0, 0.03, 0]);
      // Long openings from front to back, and two stripes between them.
      for (const x of [-0.066, -0.024, 0.024, 0.066]) for (const z of [-0.07, 0.005, 0.078]) b.ball('matte', '#17191b', [x, 0.036 + 0.112 * Math.sqrt(Math.max(0, 1 - (x / 0.104) ** 2 - (z / 0.136) ** 2)) - 0.003, z], [0.011, 0.0065, 0.029]);
      for (const x of [-0.045, 0.045]) b.shape('gloss', '#c2452f', shell(0.1, 0.05, 1.03, 1.27), [x, 0.036, 0]);
      for (const s of [-1, 1]) b.box('cloth', '#1c1f22', [s * 0.09 - 0.002, -0.002, -0.03], [s * 0.09 + 0.002, 0.03, 0.03], { touch: false });
    },
  },
  hoodie: folded([0.3, 0.08, 0.28], ['#5f636c', '#696d76', '#656972'], (b) => { b.ball('wool', '#5a5e67', [0, 0.085, -0.09], [0.1, 0.022, 0.05]); for (const x of [-0.02, 0.02]) bar(b, 'cloth', '#d6d3cb', [x - 0.002, 0.082, -0.05], [x + 0.002, 0.087, 0.04], 0.001); }, 'wool'),
  leatherJacket: folded([0.36, 0.085, 0.3], ['#33241d', '#3c2b22', '#38281f'], (b) => {
    for (const s of [-1, 1]) b.box('matte', '#453228', [s * 0.055 - 0.04, 0.083, -0.14], [s * 0.055 + 0.04, 0.096, -0.05], { round: 0.005, turn: [0, s * 0.35, 0], touch: false });
    bar(b, 'metal', '#c9cac6', [-0.003, 0.084, -0.06], [0.003, 0.09, 0.14], 0.001); for (const x of [-0.13, 0.05]) bar(b, 'metal', '#c9cac6', [x, 0.084, 0.05], [x + 0.08, 0.088, 0.054], 0.001);
  }, 'matte'),
  parka: folded([0.38, 0.17, 0.36], ['#414a37', '#4b553f', '#465039'], (b) => {
    for (const x of [-0.16, 0.05]) { bar(b, 'cloth', '#57614a', [x, 0.166, 0.03], [x + 0.11, 0.18, 0.14], 0.006); bar(b, 'cloth', '#3d4634', [x, 0.176, 0.03], [x + 0.11, 0.185, 0.065], 0.004); }
    for (let i = 0; i < 26; i++) { const a = (i / 25) * Math.PI; b.ball('wool', i % 2 ? '#b8a78c' : '#a4927a', [Math.cos(a) * 0.12, 0.185, -0.08 - Math.sin(a) * 0.075], [0.021, 0.018, 0.019]); }
    bar(b, 'metal', '#b9a679', [-0.004, 0.166, -0.05], [0.004, 0.178, 0.175], 0.002);
  }),
  downVest: folded([0.28, 0.09, 0.3], ['#7d372d', '#8c3f34'], (b) => { for (let i = 0; i < 5; i++) b.box('gloss', i % 2 ? '#8f4236' : '#97483b', [-0.134, 0.078, -0.145 + i * 0.058], [0.132, 0.104, -0.09 + i * 0.058], { round: 0.013, touch: false }); bar(b, 'metal', '#c9cac6', [-0.003, 0.1, -0.14], [0.003, 0.107, 0.14], 0.001); }, 'gloss'),
  jeans: folded([0.3, 0.06, 0.26], ['#38506e', '#3f5877', '#3b5371'], (b) => { bar(b, 'cloth', '#2f4460', [-0.15, 0.058, -0.13], [0.147, 0.07, -0.1], 0.005); bar(b, 'cloth', '#48628a', [0.02, 0.058, -0.07], [0.11, 0.066, 0.05], 0.004); bar(b, 'metal', '#b98a4a', [-0.006, 0.068, -0.12], [0.006, 0.073, -0.108], 0.002); for (const z of [-0.068, 0.046]) bar(b, 'cloth', '#c08f4e', [0.024, 0.0655, z], [0.106, 0.067, z + 0.002], 0.0005); }),
  linedTrousers: folded([0.3, 0.085, 0.27], ['#50443a', '#5b4e40', '#564a3d'], (b) => { bar(b, 'wool', '#c2b59f', [-0.15, 0.08, -0.135], [0.147, 0.095, -0.108], 0.006); bar(b, 'cloth', '#473c32', [0.03, 0.082, -0.03], [0.125, 0.094, 0.09], 0.005); }),
  snowTrousers: folded([0.32, 0.12, 0.3], ['#242d39', '#2b3542', '#27303c'], (b) => { for (const x of [-0.09, 0.09]) bar(b, 'cloth', '#8f959b', [x - 0.014, 0.118, -0.15], [x + 0.014, 0.125, 0.06], 0.003); bar(b, 'gloss', '#3b4756', [-0.13, 0.118, 0.07], [0.13, 0.13, 0.14], 0.008); }, 'gloss'),
  trainers: {
    size: [0.24, 0.11, 0.3],
    build: (b) => { for (const x of [-0.06, 0.06]) {
      bar(b, 'matte', '#e4e1d8', [x - 0.045, 0, -0.14], [x + 0.045, 0.026, 0.145], 0.011); bar(b, 'cloth', '#b9b5aa', [x - 0.041, 0.02, -0.135], [x + 0.041, 0.075, 0.04], 0.024);
      b.ball('cloth', '#c9c6bd', [x, 0.036, 0.085], [0.041, 0.03, 0.055]); ring(b, 'cloth', '#5f6f86', [x, 0.078, -0.082], 0.032, 0.011, [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 4; i++) bar(b, 'cloth', '#f0eee8', [x - 0.022, 0.071 - i * 0.004, -0.02 + i * 0.019], [x + 0.022, 0.0765 - i * 0.004, -0.013 + i * 0.019], 0.002);
      for (const s of [-1, 1]) b.box('matte', '#5f6f86', [x + s * 0.041 - 0.0015, 0.03, -0.05], [x + s * 0.041 + 0.0015, 0.044, 0.04], { round: 0.001, turn: [0.3, 0, 0], touch: false });
    } },
  },
  hikingBoots: {
    size: [0.26, 0.22, 0.32],
    build: (b) => { for (const x of [-0.067, 0.067]) {
      bar(b, 'matte', '#191817', [x - 0.051, 0, -0.15], [x + 0.051, 0.03, 0.155], 0.01); for (let i = 0; i < 6; i++) bar(b, 'matte', '#22201e', [x - 0.053, 0, -0.135 + i * 0.05], [x + 0.053, 0.014, -0.112 + i * 0.05], 0.003);
      bar(b, 'matte', '#4a3a2a', [x - 0.047, 0.024, -0.145], [x + 0.047, 0.1, 0.07], 0.027); b.ball('matte', '#2b2723', [x, 0.05, 0.092], [0.048, 0.038, 0.06]);
      roll(b, 'matte', '#55432f', [x, 0.14, -0.09], 0.15, 0.05, 0.052); roll(b, 'wool', '#8a3b33', [x, 0.21, -0.09], 0.026, 0.052, 0.052);
      for (let i = 0; i < 6; i++) b.box('cloth', '#a8322a', [x - 0.027, 0.104 + i * 0.018, -0.036 + (i === 0 ? 0.012 : 0)], [x + 0.027, 0.109 + i * 0.018, -0.03 + (i === 0 ? 0.012 : 0)], { round: 0.002, touch: false });
    } },
  },
  leatherGloves: {
    size: [0.24, 0.03, 0.24], above: true,
    build: (b) => { for (const s of [-1, 1]) {
      const x = s * 0.058;
      bar(b, 'matte', '#2e2520', [x - 0.042, 0, -0.03], [x + 0.042, 0.026, 0.09], 0.012); bar(b, 'wool', '#8d7a63', [x - 0.043, 0.001, 0.086], [x + 0.043, 0.027, 0.108], 0.01);
      for (let i = 0; i < 4; i++) b.box('matte', i % 2 ? '#35291f' : '#2a211c', [x - 0.042 + i * 0.0212, 0.002, -0.1 - (i === 1 || i === 2 ? 0.014 : 0)], [x - 0.0225 + i * 0.0212, 0.021, -0.02], { round: 0.009, touch: false });
      b.box('matte', '#2e2520', [x - s * 0.049 - 0.011, 0.002, -0.05], [x - s * 0.049 + 0.011, 0.021, 0.03], { round: 0.009, turn: [0, s * 0.5, 0], touch: false });
      for (const d of [-0.016, 0, 0.016]) bar(b, 'matte', '#3f3229', [x + d - 0.001, 0.0245, 0.0], [x + d + 0.001, 0.0275, 0.06], 0.0008);
    } },
  },
  woolHat: {
    size: [0.21, 0.17, 0.21],
    build: (b) => {
      b.ball('wool', '#4a5a66', [0, 0.06, 0], [0.098, 0.1, 0.098]);
      roll(b, 'wool', '#3d4b56', [0, 0.03, 0], 0.058, 0.1, 0.102);
      for (let i = 0; i < 20; i++) { const a = (i * Math.PI) / 10; bar(b, 'wool', '#465560', [Math.cos(a) * 0.101 - 0.004, 0.004, Math.sin(a) * 0.101 - 0.004], [Math.cos(a) * 0.101 + 0.004, 0.056, Math.sin(a) * 0.101 + 0.004], 0.003); }
      b.ball('wool', '#5b6c79', [0, 0.158, 0], [0.026, 0.022, 0.026]);
    },
  },
  goggles: {
    size: [0.19, 0.082, 0.14],
    build: (b) => {
      const at: Vec3 = [0, 0.041, 0.012];
      // Soft skirt against the face, a hard rim, and a clear lens that bulges forward.
      b.shape('matte', '#98a4a8', loft([eyeline(0.97, -0.012), eyeline(1.03, -0.006), eyeline(0.97, 0.006), eyeline(0.95, 0.022), eyeline(0.88, 0.022), eyeline(0.9, 0.004), eyeline(0.93, -0.012), eyeline(0.97, -0.012)]), at);
      b.shape('gloss', '#d9872b', loft([eyeline(0.99, 0.018), eyeline(1.045, 0.021), eyeline(1.05, 0.03), eyeline(1.02, 0.035), eyeline(0.93, 0.034), eyeline(0.91, 0.028), eyeline(0.93, 0.018), eyeline(0.99, 0.018)]), at);
      b.shape('glass', '#ffe9b8', loft([1, 0.8, 0.6, 0.4, 0.2, 0.001].map((s) => eyeline(0.925 * s, 0.031 + 0.0075 * (1 - s * s)))), at);
      // Air holes above and below, and the clips of the strap.
      for (const x of [-0.052, -0.026, 0.026, 0.052]) for (const y of [0.0375, -0.0325]) b.tube('matte', '#5d686d', [x, at[1] + y, at[2] + 0.012 - (x * x) / 0.2], 0.007, 0.006, 0.0068, { touch: false, segments: 16 });
      for (const s of [-1, 1]) { b.box('gloss', '#15181b', [s * 0.087 - 0.006, 0.026, -0.03], [s * 0.087 + 0.006, 0.056, 0.002], { round: 0.004, turn: [0, s * 0.35, 0], touch: false }); b.box('gloss', '#e8e4d8', [s * 0.0925 - 0.0015, 0.034, -0.022], [s * 0.0925 + 0.0015, 0.048, -0.008], { round: 0.001, turn: [0, s * 0.35, 0], touch: false }); }
      // A woven strap as wide as a thumb, with a buckle to shorten it.
      b.shape('cloth', '#4d5d68', band(0.0865, 0.052, 0.021), [0, 0.041, -0.026]); b.shape('cloth', '#e07a35', band(0.0868, 0.0523, 0.004), [0, 0.041, -0.026]);
      b.box('matte', '#15181b', [-0.012, 0.027, -0.0815], [0.012, 0.055, -0.0765], { round: 0.002, touch: false });
    },
  },
  mask: {
    size: [0.175, 0.012, 0.1], above: true,
    build: (b) => {
      b.box('cloth', '#a9c8d6', [-0.0875, 0.001, -0.046], [0.0875, 0.006, 0.046], { round: 0.004, touch: false });
      for (let i = 0; i < 4; i++) b.box('cloth', i % 2 ? '#b6d2de' : '#9dbdcc', [-0.082, 0.005, -0.034 + i * 0.018], [0.082, 0.0085, -0.018 + i * 0.018], { round: 0.0015, touch: false });
      bar(b, 'metal', '#dfe6e8', [-0.04, 0.006, -0.043], [0.04, 0.009, -0.038], 0.001);
      for (const s of [-1, 1]) ring(b, 'cloth', '#eef1f0', [s * 0.082, 0.004, 0], 0.036, 0.0014, [Math.PI / 2, 0, s < 0 ? Math.PI / 2 : -Math.PI / 2], Math.PI);
    },
  },
  respirator: {
    size: [0.21, 0.13, 0.15],
    build: (b) => {
      b.ball('matte', '#4a4f55', [0, 0.062, 0], [0.055, 0.06, 0.055]);
      b.ball('matte', '#3b4046', [0, 0.05, 0.034], [0.036, 0.034, 0.026]);
      for (const s of [-1, 1]) {
        roll(b, 'matte', '#33373c', [s * 0.058, 0.054, 0.03], 0.026, 0.026, 0.028, [0, 0, s * -1.2]);
        roll(b, 'cloth', '#c67a8e', [s * 0.074, 0.06, 0.036], 0.022, 0.041, 0.041, [0, 0, s * -1.2]);
        roll(b, 'matte', '#e2dedb', [s * 0.0855, 0.0645, 0.036], 0.002, 0.03, 0.03, [0, 0, s * -1.2]);
      }
      roll(b, 'gloss', '#22252a', [0, 0.046, 0.06], 0.008, 0.017, 0.017, [Math.PI / 2, 0, 0]);
      ring(b, 'cloth', '#2b2e33', [0, 0.075, -0.012], 0.06, 0.005, [Math.PI / 2, 0, Math.PI], Math.PI);
    },
  },
  scarf: {
    size: [0.3, 0.07, 0.15], above: true,
    build: (b) => {
      // Laid in a loose loop, with both ends and their fringes beside each other.
      const red = '#8a3b33', cream = '#d8c7a4', flat = 0.42;
      const strip = (points: Vec3[], radius: number, colour: string) => {
        const way = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y / flat, z)));
        const shape = new THREE.TubeGeometry(way, points.length * 8, radius, 12, false), p = shape.attributes.position as THREE.BufferAttribute;
        // Knitted ribs run along it.
        for (let i = 0; i < p.count; i++) { const rib = 1 + 0.05 * Math.sin((i % 13) * Math.PI); p.setXYZ(i, p.getX(i) * rib, p.getY(i) * flat, p.getZ(i)); }
        shape.computeVertexNormals();
        b.shape('wool', colour, shape, [0, 0, 0]);
      };
      const loop = Array.from({ length: 15 }, (_, i): Vec3 => { const a = 0.5 + (i / 14) * Math.PI * 2.05; return [-0.075 + 0.05 * Math.cos(a), 0.014 + i * 0.0016, 0.044 * Math.sin(a)]; });
      strip(loop, 0.027, red);
      for (const [z, y, long] of [[-0.036, 0.016, 0.128], [0.03, 0.02, 0.112]] as const) {
        const at = (u: number): Vec3 => [-0.03 + (long + 0.03) * u, y, z * (0.75 + 0.25 * u) + 0.004 * Math.sin(u * 5)];
        strip([at(0), at(0.25), at(0.5), at(0.75), at(1)], 0.026, red);
        for (const [from, to] of [[0.55, 0.62], [0.7, 0.77], [0.85, 0.92]] as const) strip([at(from), at((from + to) / 2), at(to)], 0.0272, cream);
        const [x, , w] = at(1);
        for (let i = 0; i < 9; i++) { const v = -0.022 + i * 0.0055; roll(b, 'wool', i % 2 ? cream : red, [x + 0.012, 0.006, w + v], 0.028, 0.0019, 0.0024, [0, 0.1 * Math.sin(i * 2.3), Math.PI / 2]); }
      }
    },
  },
  raincoat: folded([0.28, 0.06, 0.26], ['#c99a1e', '#d6a728', '#d9ac2e'], (b) => { bar(b, 'gloss', '#b98c18', [-0.07, 0.058, -0.125], [0.07, 0.076, -0.05], 0.012); bar(b, 'gloss', '#b98c18', [-0.008, 0.06, -0.05], [0.008, 0.065, 0.12]); for (let i = 0; i < 4; i++) roll(b, 'metal', '#c9cac6', [0, 0.0665, -0.03 + i * 0.042], 0.003, 0.006); }, 'gloss'),
  winterJacket: folded([0.36, 0.14, 0.34], ['#26344a', '#2a3950'], (b) => {
    for (let i = 0; i < 5; i++) b.box('wool', i % 2 ? '#2c3c55' : '#304059', [-0.172, 0.122, -0.16 + i * 0.066], [0.17, 0.153, -0.1 + i * 0.066], { round: 0.014, touch: false });
    bar(b, 'wool', '#8a7a63', [-0.1, 0.14, -0.175], [0.1, 0.18, -0.115], 0.02); bar(b, 'metal', '#b9a679', [-0.004, 0.15, -0.11], [0.004, 0.1575, 0.165], 0.002);
  }, 'wool'),
  utilityVest: folded([0.28, 0.05, 0.3], ['#7a704f', '#827856'], (b) => {
    for (const x of [-0.13, 0.025]) for (const z of [-0.08, 0.04]) { bar(b, 'wool', '#8a805d', [x, 0.048, z], [x + 0.105, 0.066, z + 0.095], 0.008); bar(b, 'wool', '#6c6345', [x, 0.06, z], [x + 0.105, 0.071, z + 0.03], 0.005); }
    bar(b, 'metal', '#b9a679', [-0.006, 0.049, -0.14], [0.006, 0.056, 0.145], 0.002);
  }),
  guardVest: folded([0.34, 0.075, 0.38], ['#1f2327', '#262b30'], (b) => {
    bar(b, 'matte', '#2d3338', [-0.13, 0.07, -0.13], [0.13, 0.092, 0.13], 0.014); for (let i = 0; i < 5; i++) bar(b, 'matte', '#1b1f23', [-0.125, 0.09, -0.1 + i * 0.048], [0.125, 0.0955, -0.086 + i * 0.048], 0.002);
    for (const s of [-1, 1]) { bar(b, 'cloth', '#33393f', [s * 0.115 - 0.028, 0.06, -0.185], [s * 0.115 + 0.028, 0.085, -0.11], 0.01); bar(b, 'cloth', '#33393f', [s * 0.158 - 0.012, 0.03, 0.0], [s * 0.158 + 0.012, 0.08, 0.11], 0.008); }
  }),
  gloves: {
    size: [0.24, 0.035, 0.24], above: true,
    build: (b) => { for (const s of [-1, 1]) {
      const x = s * 0.058;
      bar(b, 'cloth', '#8b6a42', [x - 0.044, 0, -0.03], [x + 0.044, 0.03, 0.06], 0.013); bar(b, 'cloth', '#5d6a6c', [x - 0.047, 0, 0.055], [x + 0.047, 0.032, 0.112], 0.012);
      for (let i = 0; i < 4; i++) b.box('cloth', i % 2 ? '#93714a' : '#876640', [x - 0.044 + i * 0.0222, 0.002, -0.098 - (i === 1 || i === 2 ? 0.014 : 0)], [x - 0.0235 + i * 0.0222, 0.024, -0.02], { round: 0.0095, touch: false });
      b.box('cloth', '#8b6a42', [x - s * 0.05 - 0.0115, 0.002, -0.05], [x - s * 0.05 + 0.0115, 0.024, 0.03], { round: 0.0095, turn: [0, s * 0.5, 0], touch: false });
    } },
  },
  workTrousers: folded([0.3, 0.07, 0.26], ['#4c4f45', '#54574c', '#50534a'], (b) => { bar(b, 'cloth', '#3d4038', [-0.15, 0.066, -0.13], [0.147, 0.079, -0.095], 0.005); bar(b, 'cloth', '#5e6155', [-0.12, 0.066, -0.05], [-0.01, 0.077, 0.08], 0.006); roll(b, 'metal', '#b9a679', [0.0, 0.08, -0.112], 0.003, 0.007); }),
  boots: {
    size: [0.25, 0.2, 0.31],
    build: (b) => { for (const x of [-0.065, 0.065]) {
      bar(b, 'matte', '#1d1b19', [x - 0.049, 0, -0.145], [x + 0.049, 0.024, 0.15], 0.011); bar(b, 'matte', '#5a3d28', [x - 0.045, 0.018, -0.14], [x + 0.045, 0.085, 0.07], 0.026);
      b.ball('matte', '#614330', [x, 0.045, 0.085], [0.046, 0.036, 0.06]); roll(b, 'matte', '#533722', [x, 0.125, -0.088], 0.14, 0.047, 0.05); roll(b, 'wool', '#3b2a1d', [x, 0.19, -0.088], 0.02, 0.049, 0.049);
      for (let i = 0; i < 5; i++) b.box('cloth', '#c9b384', [x - 0.026, 0.092 + i * 0.019, -0.04 + 0.018 * (i === 0 ? 1.6 : 0)], [x + 0.026, 0.0965 + i * 0.019, -0.034 + 0.018 * (i === 0 ? 1.6 : 0)], { round: 0.002, touch: false });
    } },
  },
  backpack: bag([0.31, 0.46, 0.25], '#4d5a4a', '#44503f', '#6b4a30'),
  hikingPack: bag([0.38, 0.66, 0.3], '#a5432c', '#33383c', '#1f2225', (b) => {
    roll(b, 'wool', '#3f6a78', [0, 0.69, -0.03], 0.4, 0.062, 0.062, [0, 0, Math.PI / 2]); for (const x of [-0.12, 0.12]) ring(b, 'matte', '#1f2225', [x, 0.69, -0.03], 0.064, 0.005, [0, Math.PI / 2, 0]);
    for (const s of [-1, 1]) bar(b, 'wool', '#33383c', [s * 0.19 - 0.035, 0.05, -0.05], [s * 0.19 + 0.035, 0.26, 0.05], 0.025);
  }),
  gymBag: { size: [0.3, 0.4, 0.18], build: (b) => {
    bar(b, 'cloth', '#2f5d8a', [-0.14, 0, -0.07], [0.14, 0.34, 0.07], 0.06); roll(b, 'cloth', '#274e75', [0, 0.355, 0], 0.06, 0.09, 0.055); bar(b, 'cloth', '#dfe3e6', [-0.07, 0.15, 0.069], [0.07, 0.156, 0.0715], 0.001); bar(b, 'cloth', '#dfe3e6', [-0.05, 0.17, 0.069], [0.05, 0.176, 0.0715], 0.001);
    for (const s of [-1, 1]) { roll(b, 'cloth', '#d8d4c8', [s * 0.105, 0.19, -0.078], 0.36, 0.004, 0.004, [0, 0, s * 0.16]); b.ball('metal', '#b9a679', [s * 0.12, 0.022, 0.05], [0.008, 0.008, 0.008]); }
  } },
  cityPack: bag([0.33, 0.5, 0.25], '#3b434c', '#2b3138', '#23282e', (b) => {
    bar(b, 'cloth', '#c9cac6', [-0.1, 0.262, 0.108], [0.1, 0.268, 0.118], 0.001); bar(b, 'cloth', '#c4702f', [0.05, 0.225, 0.112], [0.105, 0.245, 0.119], 0.002);
    for (const s of [-1, 1]) bar(b, 'wool', '#2b3138', [s * 0.165 - 0.025, 0.04, -0.045], [s * 0.165 + 0.025, 0.2, 0.045], 0.02);
  }),
  armyPack: bag([0.42, 0.7, 0.32], '#5b5f42', '#4b4f37', '#33372a', (b) => {
    for (const s of [-1, 1]) { bar(b, 'wool', '#535739', [s * 0.215 - 0.045, 0.06, -0.07], [s * 0.215 + 0.045, 0.32, 0.07], 0.022); bar(b, 'wool', '#474b33', [s * 0.215 - 0.047, 0.25, -0.072], [s * 0.215 + 0.047, 0.335, 0.074], 0.015); }
    for (let i = 0; i < 3; i++) bar(b, 'cloth', '#3f432e', [-0.13, 0.12 + i * 0.07, 0.143], [0.13, 0.142 + i * 0.07, 0.151], 0.002);
    roll(b, 'wool', '#6b6a4c', [0, 0.735, -0.03], 0.44, 0.068, 0.068, [0, 0, Math.PI / 2]); for (const x of [-0.13, 0.13]) ring(b, 'matte', '#33372a', [x, 0.735, -0.03], 0.07, 0.0055, [0, Math.PI / 2, 0]);
  }),
  satchel: { size: [0.36, 0.3, 0.12], build: (b) => {
    bar(b, 'wool', '#6a5237', [-0.17, 0, -0.045], [0.17, 0.22, 0.04], 0.026); bar(b, 'wool', '#5b452d', [-0.176, 0.075, 0.018], [0.176, 0.232, 0.054], 0.016);
    for (const x of [-0.09, 0.09]) { bar(b, 'matte', '#3a2a1b', [x - 0.012, 0.045, 0.05], [x + 0.012, 0.19, 0.057]); bar(b, 'metal', '#c3a24c', [x - 0.016, 0.07, 0.054], [x + 0.016, 0.092, 0.061]); }
    ring(b, 'matte', '#3a2a1b', [0, 0.15, -0.01], 0.155, 0.007, [0, 0, 0], Math.PI);
  } },
  pouch: { size: [0.26, 0.11, 0.08], build: (b) => {
    bar(b, 'wool', '#31404a', [-0.1, 0, -0.03], [0.1, 0.1, 0.035], 0.03); bar(b, 'wool', '#3a4b57', [-0.075, 0.01, 0.02], [0.075, 0.062, 0.05], 0.016); bar(b, 'metal', '#c9cac6', [-0.08, 0.078, 0.028], [0.08, 0.083, 0.038], 0.002);
    for (const s of [-1, 1]) bar(b, 'cloth', '#1f2225', [s * 0.112 - 0.02, 0.038, -0.018], [s * 0.112 + 0.02, 0.066, -0.01]);
  } },
  toolBelt: { size: [0.44, 0.17, 0.09], build: (b) => {
    bar(b, 'matte', '#5a3d25', [-0.22, 0.11, -0.012], [0.22, 0.155, 0.004], 0.004); bar(b, 'metal', '#b9a679', [-0.028, 0.102, 0], [0.028, 0.163, 0.012], 0.006);
    for (const x of [-0.145, 0.145]) { bar(b, 'matte', '#6d4a2e', [x - 0.06, 0, -0.005], [x + 0.06, 0.12, 0.05], 0.016); bar(b, 'matte', '#5a3d25', [x - 0.045, 0.012, 0.04], [x + 0.045, 0.076, 0.072], 0.012); }
    for (const x of [-0.055, 0.055]) ring(b, 'metal', '#a9aaa6', [x, 0.085, 0.006], 0.02, 0.003);
  } },
  planks: { size: [0.12, 0.022, 0.62], above: true, build: (b) => {
    b.box('wood', '#b08a5a', [-0.058, 0, -0.31], [0.058, 0.02, 0.31], { round: 0.002, touch: false, grain: 2 });
    for (const [x, z] of [[-0.03, -0.27], [0.03, -0.268], [-0.028, 0.272], [0.031, 0.27]] as const) b.ball('matte', '#4a3a2a', [x, 0.0199, z], [0.0032, 0.0008, 0.0032]);
  } },
  nails: { size: [0.1, 0.055, 0.075], build: (b) => {
    // An open tin with nails lying across each other.
    bar(b, 'metal', '#5d6b70', [-0.05, 0, -0.0375], [0.05, 0.004, 0.0375], 0.001);
    for (const s of [-1, 1]) { bar(b, 'metal', '#5d6b70', [-0.05, 0, s * 0.0365 - 0.001], [0.05, 0.036, s * 0.0365 + 0.001], 0.0008); bar(b, 'metal', '#5d6b70', [s * 0.049 - 0.001, 0, -0.0375], [s * 0.049 + 0.001, 0.036, 0.0375], 0.0008); }
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, x = Math.cos(i * 1.7) * 0.016, z = Math.sin(i * 2.9) * 0.012, y = 0.012 + (i % 6) * 0.0045, tilt = Math.PI / 2 + Math.sin(i * 3.1) * 0.16;
      b.tube('metal', i % 3 ? '#a3a6a5' : '#8b8e8d', [x, y, z], 0.05, 0.0013, 0.0011, { turn: [tilt, a, 0], touch: false, segments: 6 });
    }
    for (let i = 0; i < 9; i++) b.ball('metal', '#b9bcba', [Math.cos(i * 2.2) * 0.034, 0.034 + (i % 3) * 0.003, Math.sin(i * 2.2) * 0.024], [0.0034, 0.0011, 0.0034], [0.3 * Math.sin(i), 0, 0.3 * Math.cos(i)]);
  } },
  cloth: { size: [0.17, 0.03, 0.15], build: (b) => { for (const [i, c] of ['#b9b2a2', '#aca593', '#c2bbab'].entries()) b.box('cloth', c, [-0.083 + i * 0.004, i * 0.0095, -0.073 + (i % 2) * 0.004], [0.083 - (i % 2) * 0.005, i * 0.0095 + 0.0105, 0.073 - i * 0.003], { round: 0.005, touch: false }); } },
  tape: { size: [0.11, 0.05, 0.11], build: (b) => {
    const side = [[0.037, 0], [0.0545, 0], [0.055, 0.001], [0.055, 0.047], [0.0545, 0.048], [0.037, 0.048], [0.037, 0]].map(([r, y]) => new THREE.Vector2(r, y));
    b.shape('gloss', '#7f8588', new THREE.LatheGeometry(side, 48), [0, 0, 0]);
    const core = [[0.0345, 0.001], [0.0371, 0.001], [0.0371, 0.0485], [0.0345, 0.0485], [0.0345, 0.001]].map(([r, y]) => new THREE.Vector2(r, y));
    b.shape('matte', '#b08d62', new THREE.LatheGeometry(core, 40), [0, 0, 0]);
    for (const r of [0.042, 0.047, 0.051]) ring(b, 'matte', '#6c7275', [0, 0.0481, 0], r, 0.0004, [Math.PI / 2, 0, 0]);
    bar(b, 'gloss', '#8d9396', [0.0535, 0.0005, -0.002], [0.0562, 0.0475, 0.022], 0.0004);
  } },
  thread: { size: [0.13, 0.05, 0.07], build: (b) => {
    // Three spools and a card with needles.
    for (const [x, c] of [[-0.042, '#2f3a4a'], [-0.003, '#8a3b2f'], [0.036, '#d8cfbb']] as const) {
      for (const y of [0.002, 0.043]) b.tube('wood', '#c9a26b', [x, y, -0.012], 0.004, 0.0165, 0.0165, { touch: false });
      b.tube('cloth', c, [x, 0.0225, -0.012], 0.037, 0.0135, 0.0135, { touch: false });
      for (let i = 0; i < 7; i++) ring(b, 'cloth', c, [x, 0.007 + i * 0.0052, -0.012], 0.0134, 0.0009, [Math.PI / 2, 0, 0]);
    }
    bar(b, 'matte', '#e6dfcd', [-0.055, 0, 0.012], [0.05, 0.0018, 0.034], 0.0006);
    for (let i = 0; i < 4; i++) roll(b, 'metal', '#c4c7c5', [-0.002, 0.0028, 0.0155 + i * 0.005], 0.07 - i * 0.006, 0.0006, 0.0003, across);
  } },
  saw: { size: [0.14, 0.03, 0.56], above: true, build: (b) => {
    const blade = new THREE.Shape(), teeth = 46;
    blade.moveTo(0.052, 0.1); blade.lineTo(-0.052, 0.1);
    for (let i = 0; i <= teeth; i++) { const t = i / teeth, y = 0.1 - t * 0.38; blade.lineTo(-0.052 - 0.0045, y - 0.0035); blade.lineTo(-0.052, y - 0.0082); }
    blade.lineTo(-0.012, -0.288); blade.closePath();
    b.shape('metal', '#9fa4a5', new THREE.ExtrudeGeometry(blade, { depth: 0.0016, bevelEnabled: false }), [0, 0.0142, 0], [Math.PI / 2, 0, 0]);
    const grip = new THREE.Shape();
    grip.moveTo(-0.058, 0); grip.quadraticCurveTo(-0.066, 0.05, -0.05, 0.11); grip.quadraticCurveTo(-0.03, 0.142, 0.012, 0.136); grip.quadraticCurveTo(0.05, 0.13, 0.058, 0.08); grip.lineTo(0.056, 0); grip.closePath();
    const hole = new THREE.Path(); hole.moveTo(-0.034, 0.048); hole.quadraticCurveTo(-0.036, 0.1, -0.012, 0.11); hole.quadraticCurveTo(0.022, 0.112, 0.03, 0.082); hole.quadraticCurveTo(0.028, 0.05, 0.004, 0.044); hole.closePath(); grip.holes.push(hole);
    b.shape('wood', '#8a4f2a', new THREE.ExtrudeGeometry(grip, { depth: 0.016, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 3 }), [0, 0.0216, 0.13], [Math.PI / 2, 0, 0]);
    for (const [x, z] of [[-0.035, 0.155], [0.03, 0.155], [0, 0.148]] as const) b.tube('metal', '#c9a64f', [x, 0.0255, z], 0.002, 0.0055, 0.0055, { touch: false });
  } },
  crate: { size: [0.62, 0.36, 0.42], build: (b) => {
    // Boards nailed to four corner posts, open at the top, with a gap in each end to hold it by.
    const w = 0.31, d = 0.21, board = (i: number) => ['#b48c5a', '#a88152', '#bb9562'][i % 3]!;
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box('wood', '#8f6c43', [x * (w - 0.034) - 0.016, 0.012, z * (d - 0.034) - 0.016], [x * (w - 0.034) + 0.016, 0.35, z * (d - 0.034) + 0.016], { grain: 1, touch: false });
    for (let i = 0; i < 4; i++) b.box('wood', board(i), [-w + 0.004, 0, -d + 0.004 + i * 0.1035], [w - 0.004, 0.014, -d + 0.1035 + i * 0.1035], { grain: 0, touch: false, round: 0.002 });
    for (let i = 0; i < 3; i++) {
      const y0 = 0.016 + i * 0.116, y1 = y0 + 0.108;
      for (const s of [-1, 1]) {
        b.box('wood', board(i + (s > 0 ? 1 : 0)), [-w, y0, s * (d - 0.009) - 0.009], [w, y1, s * (d - 0.009) + 0.009], { grain: 0, touch: false, round: 0.002 });
        const [e0, e1] = [y0, i === 1 ? y0 + 0.07 : y1];
        b.box('wood', board(i + 2), [s * (w - 0.009) - 0.009, e0, -d + 0.018], [s * (w - 0.009) + 0.009, e1, d - 0.018], { grain: 2, touch: false, round: 0.002 });
        for (const x of [-1, 1]) for (const y of [y0 + 0.028, y1 - 0.028]) b.ball('metal', '#6e6f6c', [x * (w - 0.034), y, s * (d + 0.0002)], [0.0042, 0.0042, 0.0014]);
      }
    }
  } },
  // Both are shown piece by piece while they are packed up, see folding.ts.
  workbench: { size: [1.3, 0.86, 0.6], build: standing },
  benchKit: { size: [0.66, 0.2, 0.6], build: packed },
  nailBat: { size: [0.13, 0.13, 0.82], above: true, build: (b, label, open) => {
    LOOKS.bat.build(b, label, open);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, z = -0.37 + (i % 6) * 0.036 + (i > 5 ? 0.018 : 0), c = Math.cos(a), s = Math.sin(a), lie = -Math.atan2(c, s);
      b.tube('metal', '#9b9d9b', [c * 0.035, 0.035 + s * 0.035, z], 0.056, 0.0013, 0.0004, { turn: [0, 0, lie], touch: false, segments: 6 });
    }
  } },
};

const printed = new Map<string, THREE.Texture>();

/** Builds one item. `print` gives a label its room lighting. */
export function buildItem(b: Builder, kind: ItemKind, print: (map: THREE.Texture) => THREE.Material, open = false): THREE.Group {
  return b.detached(() => LOOKS[kind].build(b, (id, w, h, at, draw, turn) => {
    if (typeof document === 'undefined') return;
    const height = Math.round((256 * h) / w);
    const map = printed.get(id) ?? picture(256, height, (c) => draw(c, 256, height));
    printed.set(id, map);
    b.mesh(new THREE.PlaneGeometry(w, h), print(map), at, turn);
  }, open));
}
