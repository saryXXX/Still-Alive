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

function fruit(colour: string, [x, y, z]: Vec3, stalk: boolean): Look {
  return {
    size: [x * 2, y * 2, z * 2],
    build: (b) => {
      b.ball('matte', colour, [0, y, 0], [x, y, z]);
      if (stalk) b.tube('matte', '#4b3a26', [0.002, y * 2 + 0.004, 0], 0.016, 0.0016, 0.0016, { touch: false, segments: 6, turn: [0, 0, 0.3] });
    },
  };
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
  pear: {
    size: [0.074, 0.115, 0.074],
    build: (b) => {
      const outline = [[0, 0], [0.024, 0.002], [0.036, 0.022], [0.034, 0.045], [0.022, 0.068], [0.015, 0.086], [0.008, 0.097], [0, 0.099]].map(([x, y]) => new THREE.Vector2(x, y));
      b.shape('matte', '#9aa04a', new THREE.LatheGeometry(new THREE.SplineCurve(outline).getPoints(24), 24), [0, 0, 0]);
      b.tube('matte', '#4b3a26', [0.002, 0.105, 0], 0.018, 0.0015, 0.0018, { touch: false, segments: 6, turn: [0, 0, 0.25] });
    },
  },
  apple: fruit('#a8402f', [0.037, 0.034, 0.037], true), orange: fruit('#cf7d26', [0.038, 0.037, 0.038], false),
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
