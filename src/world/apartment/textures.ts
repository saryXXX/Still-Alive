import * as THREE from 'three';

/** Surfaces painted by code. Every texture tiles, and also carries a height map for small relief. */
const lattice = new Float32Array(4096).map((_, i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
});
const mod = (n: number, m: number) => ((n % m) + m) % m;
const cell = (x: number, y: number, seed: number) => lattice[(x * 73 + y * 1259 + seed * 397) & 4095]!;

/** Smooth noise that repeats after `px` by `py` cells. */
function noise(x: number, y: number, px: number, py: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const x0 = mod(ix, px), x1 = mod(ix + 1, px), y0 = mod(iy, py), y1 = mod(iy + 1, py);
  const a = cell(x0, y0, seed), b = cell(x1, y0, seed), c = cell(x0, y1, seed), d = cell(x1, y1, seed);
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}

export function fbm(u: number, v: number, px: number, py: number, seed: number, octaves = 4): number {
  let sum = 0, scale = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += noise(u * px, v * py, px, py, seed + i * 7) * scale;
    px *= 2; py *= 2; scale /= 2;
  }
  return sum / (1 - scale * 2 + 1e-9);
}

export interface Surface { map: THREE.Texture; bump: THREE.Texture; }
/** Returns red, green, blue and height, each 0 to 1, for a point on the tile. */
type Paint = (u: number, v: number) => [number, number, number, number];

function surface(width: number, size: number, metresU: number, metresV: number, paint: Paint): Surface {
  const canvases = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width, height: size }));
  const contexts = canvases.map((canvas) => canvas.getContext('2d')!);
  const images = contexts.map((context) => context.createImageData(width, size));
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const [r, g, b, h] = paint((x + 0.5) / width, (y + 0.5) / size);
      images[0]!.data.set([r * 255, g * 255, b * 255, 255], i);
      images[1]!.data.set([h * 255, h * 255, h * 255, 255], i);
    }
  }
  const [map, bump] = canvases.map((canvas, i) => {
    contexts[i]!.putImageData(images[i]!, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1 / metresU, 1 / metresV);
    texture.anisotropy = 8;
    if (i === 0) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  });
  return { map: map!, bump: bump! };
}

const grey = (value: number, height = value): [number, number, number, number] => [value, value, value, height];

/** Square tiles of 15 cm with grout. */
export const tiles = () => surface(512, 512, 0.6, 0.6, (u, v) => {
  const x = u * 4 % 1, y = v * 4 % 1;
  const edge = Math.min(x, 1 - x, y, 1 - y);
  const tone = 0.93 + 0.06 * cell(Math.floor(u * 4), Math.floor(v * 4), 8) + (fbm(u, v, 5, 5, 2, 3) - 0.5) * 0.04;
  const grout = edge < 0.016;
  return grout ? grey(0.6, 0) : grey(tone, Math.min(1, 0.55 + edge * 6));
});

/** One picture drawn on a canvas, for paper, prints and rugs. */
export function picture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
